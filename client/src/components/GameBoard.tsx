import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useGameStore } from '../stores/gameStore';
import { EMOJI_SET, AUGMENT_DEFINITIONS } from '@shared/constants';
import { GameScene } from '../game/GameScene';
import BocLoiScreen from './BocLoiScreen';
import OanTuTiOverlay from './OanTuTiOverlay';
import BomNoOverlay from './BomNoOverlay';
import MiniMathOverlay from './MiniMathOverlay';
import SandboxPanel from './SandboxPanel';
import PowerBar, { isDesktop } from './PowerBar';
import { AugmentIcon } from './AugmentIcons';
import { audioManager } from '../audio/AudioManager';
import type { AugmentId, AugmentRarity } from '@shared/types';

const RARITY_BORDER: Record<AugmentRarity, string> = {
  common: '#C0C0C0',
  rare: '#DAA520',
  prismatic: '#C41E3A',
};

const RARITY_BG: Record<AugmentRarity, string> = {
  common: 'rgba(255,255,255,0.95)',
  rare: 'rgba(255,248,220,0.95)',
  prismatic: 'rgba(255,240,240,0.95)',
};

export default function GameBoard() {
  const {
    auth, gameState, scores, currentPhaseData,
    tossSwipe, pickStick, catchPosition, sendEmoji, sendHandMove,
    augment, opponentHandPos, surrender, isSandbox,
  } = useGameStore();

  const sceneContainerRef = useRef<HTMLDivElement>(null);
  const gameSceneRef = useRef<GameScene | null>(null);
  const [showRating, setShowRating] = useState<{ text: string; color: string } | null>(null);
  const [cameraMode, setCameraMode] = useState(false);
  const [swipeHint, setSwipeHint] = useState(false);
  const [overlayDelay, setOverlayDelay] = useState(false);
  const [gameActive, setGameActive] = useState(false);
  const [enemyTurnTap, setEnemyTurnTap] = useState(false);
  const [showSurrenderConfirm, setShowSurrenderConfirm] = useState(false);
  const [selectedAugment, setSelectedAugment] = useState<typeof augment.myAugments[0] | null>(null);
  const [showCleansePopup, setShowCleansePopup] = useState(false);
  const catchSubmittedRef = useRef(false);
  const swipePickingRef = useRef(false);
  const swipePickedRef = useRef<Set<number>>(new Set());

  const isMyTurn = gameState?.currentTurn === auth?.playerId;
  const phase = gameState?.phase;
  const activeDebuffs = augment.activeDebuffs;
  const opponentDebuffs = augment.opponentDebuffs;

  // Helper: effect active when my turn + my debuff, or spectating + opponent debuff
  const effectActive = (id: AugmentId) =>
    (isMyTurn && activeDebuffs.includes(id)) || (!isMyTurn && opponentDebuffs.includes(id));

  // CSS-only augment flags
  const hasMirror = effectActive('MIRROR');

  // Initialize Three.js scene
  useEffect(() => {
    const container = sceneContainerRef.current;
    if (!container) return;

    const scene = new GameScene(container);
    gameSceneRef.current = scene;

    return () => {
      scene.dispose();
      gameSceneRef.current = null;
    };
  }, []);

  // Camera mode toggle
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setOrbitEnabled(cameraMode);
  }, [cameraMode]);

  // Sync game state to Three.js scene
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;

    const sticks = gameState?.sticks || currentPhaseData.sticks || [];
    if (sticks.length > 0) {
      scene.updateSticks(sticks, phase || 'countdown', isMyTurn || false);
    }

    if (gameState?.ball) {
      scene.updateBall(gameState.ball);
    }
  }, [gameState, phase, isMyTurn, currentPhaseData]);

  // Trigger particle effects + SFX on phase change
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    if (phase === 'ban_success') {
      scene.triggerConfetti();
      audioManager.sfx('success');
    } else if (phase === 'turn_fail') {
      audioManager.sfx('fail');
    }
  }, [phase]);

  // Trigger rating effects + SFX
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    const result = currentPhaseData.catchResult;
    if (result) {
      scene.triggerRatingEffect(result.rating);
      audioManager.sfx(result.rating === 'miss' ? 'drop' : 'catch');
    }
  }, [currentPhaseData.catchResult]);

  // Sync isMyTurn to scene so joystick is gated per-frame
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setIsMyTurn(isMyTurn || false);
  }, [isMyTurn]);

  // Activate hand + joystick when game starts (first toss phase), only for active player
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    if (phase === 'toss' && isMyTurn && !gameActive) {
      scene.setGameActive(true);
      setGameActive(true);
    }
    // Deactivate hand when it becomes opponent's turn
    if (gameActive && !isMyTurn && phase !== 'game_over') {
      scene.setGameActive(false);
      setGameActive(false);
    }
    // Re-activate when turn comes back
    if (!gameActive && isMyTurn && phase && phase !== 'countdown' && phase !== 'game_over') {
      scene.setGameActive(true);
      setGameActive(true);
    }
    if (phase === 'game_over' || !phase) {
      if (gameActive) {
        scene.setGameActive(false);
        setGameActive(false);
      }
    }
  }, [phase, gameActive, isMyTurn]);

  // Reset sticks on new toss phase + clear swipe state when leaving pick
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    if (phase === 'toss') {
      scene.resetSticks();
    }
    if (phase !== 'pick') {
      swipePickingRef.current = false;
      swipePickedRef.current.clear();
    }
  }, [phase]);

  // Pass toss power to scene for ball height
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    const tossResult = currentPhaseData.tossResult;
    if (tossResult && tossResult.inSweetSpot) {
      scene.setBallPower(tossResult.power);
    }
  }, [currentPhaseData.tossResult]);

  // === TOSS PHASE: Enable swipe detector (mobile) or power bar (desktop) ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;

    if (phase === 'toss' && isMyTurn) {
      if (!isDesktop()) {
        // Mobile: swipe-to-toss
        setSwipeHint(true);
        scene.enableSwipe((result) => {
          scene.triggerTossAnimation();
          audioManager.sfx('toss');
          tossSwipe(result.speed);
          scene.disableSwipe();
          setSwipeHint(false);
        });
      }
      // Desktop: PowerBar handles SPACE key (rendered in JSX below)
    } else {
      scene.disableSwipe();
      setSwipeHint(false);
    }

    return () => {
      scene.disableSwipe();
    };
  }, [phase, isMyTurn, tossSwipe]);

  // Desktop power bar stop handler
  const handlePowerBarStop = useCallback((power: number) => {
    const scene = gameSceneRef.current;
    if (scene) scene.triggerTossAnimation();
    audioManager.sfx('toss');
    tossSwipe(power);
  }, [tossSwipe]);

  // === PICK PHASE: Show X-marker where ball will land (both players) ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    if (phase === 'pick' || phase === 'catch') {
      if (currentPhaseData.hideLandingMarker) return;
      const lt = currentPhaseData.landingTarget || gameState?.ball?.landingTarget;
      if (lt) {
        scene.showLandingMarker(lt.x, lt.z);
      }
    }
  }, [phase, gameState?.ball?.landingTarget, currentPhaseData.landingTarget, currentPhaseData.hideLandingMarker]);

  // === CATCH PHASE: Auto-submit hand position when ball lands ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;

    if (phase === 'catch' && isMyTurn) {
      catchSubmittedRef.current = false;

      const ballState = currentPhaseData.ballState || gameState?.ball;
      if (ballState && ballState.launchTime > 0 && ballState.airTime > 0) {
        const timeUntilLanding = (ballState.launchTime + ballState.airTime) - Date.now();
        const delay = Math.max(100, timeUntilLanding);

        const timer = setTimeout(() => {
          if (catchSubmittedRef.current) return;
          catchSubmittedRef.current = true;
          const handPos = scene.getHandPosition();
          catchPosition(handPos.x, handPos.z);
        }, delay);

        return () => {
          clearTimeout(timer);
        };
      }
    }
  }, [phase, isMyTurn, currentPhaseData.landingTarget, currentPhaseData.ballState, currentPhaseData.hideLandingMarker, gameState?.ball, catchPosition]);

  // Hide landing marker when leaving pick/catch phases
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    if (phase !== 'pick' && phase !== 'catch') {
      scene.hideLandingMarker();
    }
  }, [phase]);

  // Catch result feedback on hand + overlay delay
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    const result = currentPhaseData.catchResult;
    if (result) {
      scene.setHandCatchFeedback(result.rating);
      setOverlayDelay(true);
      const delay = result.rating === 'miss' ? 2000 : 800;
      const timer = setTimeout(() => setOverlayDelay(false), delay);
      return () => clearTimeout(timer);
    }
  }, [currentPhaseData.catchResult]);

  // Reset overlayDelay when phase changes (prevent stuck state)
  useEffect(() => {
    if (phase !== 'ban_success' && phase !== 'turn_fail') {
      setOverlayDelay(false);
    }
  }, [phase]);

  // Show rating popup
  useEffect(() => {
    const result = currentPhaseData.catchResult;
    if (!result) return;
    const ratings: Record<string, { text: string; color: string }> = {
      perfect: { text: 'Tuyệt vời!', color: '#FFD700' },
      good: { text: 'Tốt lắm!', color: '#4CAF50' },
      ok: { text: 'Được!', color: '#FF9800' },
      miss: { text: 'Trượt!', color: '#F44336' },
    };
    const r = ratings[result.rating] || ratings.miss;
    setShowRating(r);
    setTimeout(() => setShowRating(null), 1500);
  }, [currentPhaseData.catchResult]);

  // === AUGMENT: Ghost sticks ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    const sticks = gameState?.sticks || [];
    const ghostIndices = sticks.filter(s => s.isGhost).map(s => s.index);
    if (ghostIndices.length > 0) {
      scene.setGhostSticks(ghostIndices);
    } else {
      scene.clearGhostSticks();
    }
  }, [gameState?.sticks]);

  // === AUGMENT: Blindfold ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setBlindfold(augment.blindfoldActive);
  }, [augment.blindfoldActive]);

  // === AUGMENT: Scramble stick animation ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    if (activeDebuffs.includes('SCRAMBLE') && gameState?.sticks) {
      scene.animateScramble(gameState.sticks);
    }
  }, [activeDebuffs, gameState?.sticks]);

  // === AUGMENT: SHRINK_STICKS ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setShrinkSticks(effectActive('SHRINK_STICKS') && phase === 'pick');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === AUGMENT: RUNNING_STICKS ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setRunningSticks(effectActive('RUNNING_STICKS') && phase === 'pick');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === AUGMENT: INVERT_CONTROLS ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setInvertControls(effectActive('INVERT_CONTROLS') && phase === 'catch');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === AUGMENT: SHAKY_HAND ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setShakyHand(effectActive('SHAKY_HAND') && phase === 'catch');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === AUGMENT: EARTHQUAKE ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setCameraShake(effectActive('EARTHQUAKE'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === AUGMENT: FLASH_BANG (shader, own turn only) ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    if (isMyTurn && activeDebuffs.includes('FLASH_BANG') && phase === 'catch') {
      scene.triggerFlashBangEffect();
    }
  }, [isMyTurn, activeDebuffs, phase]);

  // === NEW AUGMENT: SLOW_HAND ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setSlowHand(effectActive('SLOW_HAND'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === NEW AUGMENT: WOBBLE_CAMERA ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setWobbleCamera(effectActive('WOBBLE_CAMERA'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === NEW AUGMENT: JITTER_STICKS ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setJitterSticks(effectActive('JITTER_STICKS') && phase === 'pick');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: PULSE_SIZE ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setPulseSize(effectActive('PULSE_SIZE') && phase === 'pick');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: JUMPY_STICKS ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setJumpySticks(effectActive('JUMPY_STICKS') && phase === 'pick');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: REVERSE_SWIPE ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setReverseSwipe(effectActive('REVERSE_SWIPE'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === NEW AUGMENT: DIZZY_SPIN ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setDizzySpin(effectActive('DIZZY_SPIN') && phase === 'catch');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: SLIPPERY_HAND ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setSlipperyHand(effectActive('SLIPPERY_HAND') && phase === 'catch');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: FREEZE_HAND ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setFreezeHand(effectActive('FREEZE_HAND') && phase === 'catch');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: STICKY_JOYSTICK ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setStickyJoystick(effectActive('STICKY_JOYSTICK') && phase === 'catch');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: MAGNET_STICKS ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setMagnetSticks(effectActive('MAGNET_STICKS') && phase === 'pick');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: DISAPPEARING_BALL ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setDisappearingBall(effectActive('DISAPPEARING_BALL') && (phase === 'catch' || phase === 'pick'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: TIME_WARP ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setTimeWarp(effectActive('TIME_WARP'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === NEW AUGMENT: ROTATING_FIELD ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setRotatingField(effectActive('ROTATING_FIELD') && phase === 'pick');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: INVISIBLE_HAND ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setInvisibleHand(effectActive('INVISIBLE_HAND') && phase === 'catch');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: BOUNCY_BALL ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setBouncyBall(effectActive('BOUNCY_BALL'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === NEW AUGMENT: SPINNING_BALL ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setSpinningBall(effectActive('SPINNING_BALL'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === NEW AUGMENT: HAND_GRAVITY ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setHandGravity(effectActive('HAND_GRAVITY') && phase === 'catch');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: TINY_MARKER ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setTinyMarker(effectActive('TINY_MARKER'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === NEW AUGMENT: NO_MARKER ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setNoMarker(effectActive('NO_MARKER'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === NEW AUGMENT: SHRINK_FIELD ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setShrinkField(effectActive('SHRINK_FIELD'));
  }, [isMyTurn, activeDebuffs, opponentDebuffs]);

  // === NEW AUGMENT: BLACK_HOLE ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setBlackHole(effectActive('BLACK_HOLE') && phase === 'pick');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === NEW AUGMENT: WALL_MAZE ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setWallMaze(effectActive('WALL_MAZE') && phase === 'pick');
  }, [isMyTurn, activeDebuffs, opponentDebuffs, phase]);

  // === SHADER AUGMENTS: only apply full-screen effects during OWN turn ===
  // (don't apply during spectating — makes screen unreadable)
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    const myDebuff = (id: AugmentId) => isMyTurn && activeDebuffs.includes(id);
    scene.setFogEffect(myDebuff('FOG'));
    scene.setDimLightEffect(myDebuff('DIM_LIGHT'));
    scene.setBlurVisionEffect(myDebuff('BLUR_VISION'));
    scene.setGrayscaleEffect(myDebuff('GRAYSCALE'));
    scene.setTunnelVisionEffect(myDebuff('TUNNEL_VISION'));
    scene.setScreenGlitchEffect(myDebuff('SCREEN_GLITCH'));
  }, [isMyTurn, activeDebuffs, phase]);

  // === AUGMENT: PHANTOM_BALL ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    scene.setPhantomTargets(augment.phantomTargets);
  }, [augment.phantomTargets]);

  // === OPPONENT HAND ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene) return;
    const isGamePhase = !!phase && phase !== 'countdown' && phase !== 'game_over';
    const showOpponent = !isMyTurn && isGamePhase;
    scene.showOpponentHand(showOpponent);
    if (showOpponent) {
      if (opponentHandPos) {
        scene.setOpponentHandPosition(opponentHandPos.x, opponentHandPos.z);
      } else {
        scene.setOpponentHandPosition(0, 0.75);
      }
    }
  }, [isMyTurn, phase, opponentHandPos]);

  // === HAND MOVE: Send position to opponent ===
  useEffect(() => {
    const scene = gameSceneRef.current;
    if (!scene || !isMyTurn) return;
    const isGamePhase = !!phase && phase !== 'countdown' && phase !== 'game_over';
    if (!isGamePhase) return;

    const interval = setInterval(() => {
      const pos = scene.getHandPosition();
      sendHandMove(pos.x, pos.z);
    }, 50);

    return () => clearInterval(interval);
  }, [isMyTurn, phase, sendHandMove]);

  // Swipe-to-pick
  const tryPickAt = useCallback((clientX: number, clientY: number) => {
    if (phase !== 'pick' || !isMyTurn) return;
    const scene = gameSceneRef.current;
    if (!scene) return;

    const stickIndex = scene.pickStickAt(clientX, clientY);
    if (stickIndex >= 0 && !swipePickedRef.current.has(stickIndex)) {
      const sticks = gameState?.sticks || [];
      const stick = sticks.find(s => s.index === stickIndex);
      if (stick && !stick.picked) {
        swipePickedRef.current.add(stickIndex);
        audioManager.sfx('pick');
        pickStick(stickIndex);
        scene.triggerPickEffect(stickIndex);
      }
    }
  }, [phase, isMyTurn, gameState?.sticks, pickStick]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (phase === 'pick' && isMyTurn) {
      swipePickingRef.current = true;
      swipePickedRef.current.clear();
      tryPickAt(e.clientX, e.clientY);
    }
    // Enemy turn tap indicator
    const gamePhases = ['toss', 'pick', 'catch'];
    if (!isMyTurn && phase && gamePhases.includes(phase)) {
      setEnemyTurnTap(true);
      setTimeout(() => setEnemyTurnTap(false), 1500);
    }
  }, [phase, isMyTurn, tryPickAt]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (swipePickingRef.current) {
      tryPickAt(e.clientX, e.clientY);
    }
  }, [tryPickAt]);

  const handlePointerUp = useCallback(() => {
    swipePickingRef.current = false;
  }, []);

  // Player info
  const playerIds = gameState ? Object.keys(gameState.players) : [];
  const myId = auth?.playerId;
  const opponentId = playerIds.find(id => id !== myId);
  const myScore = myId ? scores[myId] : null;
  const opponentScore = opponentId ? scores[opponentId] : null;

  const currentBanConfig = gameState?.currentBanConfig;

  // Debuff name lookup
  const getDebuffName = (id: AugmentId) => {
    const def = AUGMENT_DEFINITIONS.find(a => a.id === id);
    return def?.name || id;
  };

  return (
    <div
      onContextMenu={e => e.preventDefault()}
      style={{
        display: 'flex', flexDirection: 'column',
        height: '100dvh', overflow: 'hidden',
        background: 'var(--c-bg)',
        paddingTop: 'env(safe-area-inset-top, 0px)',
      }}
    >
      {/* Score Header — Glassmorphism */}
      <div className="panel-glass" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: 'var(--sp-2) var(--sp-3)',
        borderRadius: 0,
        borderBottom: '1px solid rgba(224, 213, 197, 0.4)',
        flexShrink: 0,
      }}>
        {/* My score */}
        <div style={{
          textAlign: 'center', flex: 1,
          opacity: isMyTurn ? 1 : 0.5,
          transition: 'opacity 0.3s',
        }}>
          <p style={{ fontSize: '0.78rem', color: 'var(--c-text-light)', fontWeight: isMyTurn ? 'bold' : 'normal' }}>
            {auth?.displayName || 'Bạn'}
          </p>
          <p style={{
            fontSize: '1.3rem', fontWeight: 'bold',
            color: 'var(--c-primary)',
            textShadow: isMyTurn ? '0 0 8px rgba(196, 30, 58, 0.2)' : 'none',
          }}>
            {myScore?.totalScore || 0}
          </p>
          <p style={{ fontSize: '0.68rem', color: 'var(--c-text-light)' }}>
            Bàn {myScore?.currentBan || 1}
          </p>
        </div>

        {/* VS center */}
        <div style={{
          padding: '0 var(--sp-2)',
          textAlign: 'center',
        }}>
          <div style={{
            width: 30, height: 30, borderRadius: '50%',
            background: 'var(--c-surface-alt)',
            border: '1px solid var(--c-border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.65rem', fontWeight: 'bold', color: 'var(--c-text-light)',
            margin: '0 auto',
          }}>
            VS
          </div>
          <p style={{ fontSize: '0.6rem', color: 'var(--c-text-light)', marginTop: 2 }}>
            {currentBanConfig?.name || ''}
          </p>
        </div>

        {/* Opponent score */}
        <div style={{
          textAlign: 'center', flex: 1,
          opacity: !isMyTurn ? 1 : 0.5,
          transition: 'opacity 0.3s',
        }}>
          <p style={{ fontSize: '0.78rem', color: 'var(--c-text-light)', fontWeight: !isMyTurn ? 'bold' : 'normal' }}>
            Đối thủ
          </p>
          <p style={{
            fontSize: '1.3rem', fontWeight: 'bold',
            color: 'var(--c-secondary)',
            textShadow: !isMyTurn ? '0 0 8px rgba(218, 165, 32, 0.2)' : 'none',
          }}>
            {opponentScore?.totalScore || 0}
          </p>
          <p style={{ fontSize: '0.68rem', color: 'var(--c-text-light)' }}>
            Bàn {opponentScore?.currentBan || 1}
          </p>
        </div>
      </div>

      {/* Augment bar - collected augments with icons + cleanse button */}
      {augment.myAugments.length > 0 && (
        <div style={{
          display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 3,
          padding: '2px 8px',
          background: 'rgba(255,255,255,0.6)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          borderBottom: '1px solid rgba(224,213,197,0.3)',
          flexWrap: 'wrap',
          flexShrink: 0,
        }}>
          {augment.myAugments.map((aug, i) => (
            <span key={i} style={{
              fontSize: '0.58rem',
              padding: '1px 5px 1px 2px',
              borderRadius: 4,
              border: `1px solid ${RARITY_BORDER[aug.rarity]}`,
              background: RARITY_BG[aug.rarity],
              color: '#333',
              fontWeight: 'bold',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 2,
              cursor: 'pointer',
            }} onPointerDown={(e) => { e.stopPropagation(); setSelectedAugment(aug); }}>
              <AugmentIcon id={aug.id as AugmentId} size={14} />
              {aug.name}
            </span>
          ))}
          {/* Cleanse button */}
          {(() => {
            const charges = myScore?.cleanseCharges ?? 0;
            return charges > 0 && activeDebuffs.length > 0 ? (
              <span
                style={{
                  fontSize: '0.6rem', padding: '2px 6px', borderRadius: 4,
                  border: '1px solid #4CAF50', background: 'rgba(76,175,80,0.15)',
                  color: '#2E7D32', fontWeight: 'bold', cursor: 'pointer',
                  display: 'inline-flex', alignItems: 'center', gap: 2,
                }}
                onPointerDown={(e) => { e.stopPropagation(); setShowCleansePopup(true); }}
              >
                <span style={{ fontSize: '0.75rem' }}>&#x2716;</span>
                {charges}
              </span>
            ) : null;
          })()}
        </div>
      )}

      {/* 3D Game Area */}
      <div className="game-canvas-wrapper" style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        {/* Scene container */}
        <div
          ref={sceneContainerRef}
          style={{
            width: '100%', height: '100%', touchAction: 'none',
            transform: hasMirror ? 'scaleX(-1)' : 'none',
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        />

        {/* Spectating indicator — subtle top border glow instead of overlay */}
        {!isMyTurn && phase && !['countdown', 'turn_switch', 'boc_loi', 'game_over'].includes(phase) && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, height: 3,
            background: 'linear-gradient(90deg, transparent, rgba(218,165,32,0.6), transparent)',
            zIndex: 2, pointerEvents: 'none',
          }} />
        )}

        {/* Camera toggle button */}
        <button
          onPointerDown={() => setCameraMode(prev => !prev)}
          style={{
            position: 'absolute', top: 8, right: 8, zIndex: 20,
            width: 36, height: 36, borderRadius: '50%',
            border: cameraMode ? '2px solid var(--c-primary)' : '1px solid rgba(255,255,255,0.4)',
            background: cameraMode ? 'rgba(196,30,58,0.9)' : 'rgba(0,0,0,0.35)',
            backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
            color: '#fff', fontSize: '1rem', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          title={cameraMode ? 'Thoát xoay camera' : 'Xoay camera'}
        >
          {cameraMode ? '\u2715' : '\u21BB'}
        </button>

        {/* Phase overlays */}
        {/* Desktop: Power Bar during toss */}
        {phase === 'toss' && isMyTurn && isDesktop() && currentBanConfig && (
          <PowerBar
            sweetSpotMin={currentBanConfig.sweetSpotMin}
            sweetSpotMax={currentBanConfig.sweetSpotMax}
            ban={currentBanConfig?.ban || 1}
            onStop={handlePowerBarStop}
          />
        )}

        {phase === 'toss' && isMyTurn && swipeHint && !isDesktop() && (
          <div style={{
            position: 'absolute', bottom: 60, left: '50%',
            zIndex: 10, pointerEvents: 'none', textAlign: 'center',
            animation: 'swipeHintFadeIn 0.4s ease-out forwards',
          }}>
            <div style={{
              background: 'linear-gradient(135deg, rgba(45,27,14,0.8) 0%, rgba(139,0,0,0.75) 100%)',
              color: '#fff', fontSize: '0.92rem', fontWeight: '600',
              padding: '10px 24px 10px 20px',
              borderRadius: 16,
              border: '1.5px solid rgba(255,215,0,0.35)',
              backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
              display: 'flex', alignItems: 'center', gap: 10,
              animation: 'swipeHintGlow 2s ease-in-out infinite',
              whiteSpace: 'nowrap',
            }}>
              <svg width="28" height="28" viewBox="0 0 28 28" style={{
                flexShrink: 0,
                animation: 'swipeArrowBounce 1.2s ease-in-out infinite',
                filter: 'drop-shadow(0 2px 4px rgba(255,215,0,0.4))',
              }}>
                <circle cx="14" cy="14" r="12" fill="rgba(255,215,0,0.15)" stroke="#FFD700" strokeWidth="1.5"/>
                <polyline points="10,18 14,8 18,18" fill="none" stroke="#FFD700" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <span style={{ textShadow: '0 1px 4px rgba(0,0,0,0.4)' }}>
                Vuốt lên để tung bóng!
              </span>
            </div>
          </div>
        )}

        {phase === 'toss' && !isMyTurn && (
          <div style={spectateBannerStyle}>
            Đối thủ đang tung bóng...
            {gameState && (
              <span style={{ fontSize: '0.72rem', opacity: 0.7, marginLeft: 6 }}>
                (Bàn {gameState.currentBanConfig?.name || gameState.cycleInBan})
              </span>
            )}
          </div>
        )}

        {phase === 'pick' && isMyTurn && (
          <div style={{
            position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)',
            zIndex: 10,
          }}>
            <div className="phase-banner" style={{
              background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: '0.83rem',
              display: 'flex', alignItems: 'center', gap: 6,
            }}>
              <svg width="16" height="16" viewBox="0 0 16 16">
                <rect x="3" y="6" width="10" height="2.5" rx="1" fill="#FFD700"/>
                <circle cx="8" cy="12" r="2" fill="none" stroke="#FFD700" strokeWidth="1.5"/>
              </svg>
              Nhặt que! {currentPhaseData.pickResult
                ? `${currentPhaseData.pickResult.totalPicked}/${currentPhaseData.required || 0}`
                : `0/${currentPhaseData.required || 0}`}
              {gameState && (
                <span style={{ fontSize: '0.72rem', opacity: 0.7 }}>
                  (CK {gameState.cycleInBan}/{gameState.totalCyclesInBan})
                </span>
              )}
            </div>
          </div>
        )}

        {phase === 'pick' && !isMyTurn && (
          <div style={spectateBannerStyle}>
            Đối thủ đang nhặt que...
            {currentPhaseData.pickResult && (
              <span style={{ fontSize: '0.72rem', opacity: 0.7, marginLeft: 6 }}>
                ({currentPhaseData.pickResult.totalPicked}/{currentPhaseData.required || 0})
              </span>
            )}
          </div>
        )}

        {phase === 'catch' && isMyTurn && (
          <div style={{
            position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)',
            zIndex: 10, pointerEvents: 'none',
          }}>
            <div className="phase-banner" style={{
              background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: '0.83rem',
              display: 'flex', alignItems: 'center', gap: 6,
            }}>
              <svg width="16" height="16" viewBox="0 0 16 16">
                <path d="M5 12 L5 6 Q5 4 8 4 Q11 4 11 6 L11 8 L13 6" fill="none" stroke="#FFD700" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Di chuyển tay bắt bóng!
            </div>
          </div>
        )}

        {phase === 'catch' && !isMyTurn && (
          <div style={spectateBannerStyle}>
            Đối thủ đang bắt bóng...
          </div>
        )}

        {phase === 'ban_success' && !overlayDelay && (
          <div className="phase-overlay" style={{ background: 'rgba(46, 139, 87, 0.88)' }}>
            <svg width="40" height="40" viewBox="0 0 40 40" style={{ marginBottom: 8 }}>
              <circle cx="20" cy="20" r="16" fill="none" stroke="#fff" strokeWidth="2.5"/>
              <polyline points="12,20 18,26 28,14" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <p style={{ color: '#fff', fontSize: '1.5rem', fontWeight: 'bold' }}>
              Thành công!
            </p>
            {currentPhaseData.banSuccessInfo && (
              <p style={{ color: 'rgba(255,255,255,0.9)', fontSize: '1rem', marginTop: 4 }}>
                Bàn {currentPhaseData.banSuccessInfo.ban}: +{currentPhaseData.banSuccessInfo.score} điểm
              </p>
            )}
          </div>
        )}

        {phase === 'turn_fail' && !overlayDelay && (
          <div className="phase-overlay" style={{ background: 'rgba(196, 30, 58, 0.88)' }}>
            <svg width="40" height="40" viewBox="0 0 40 40" style={{ marginBottom: 8 }}>
              <circle cx="20" cy="20" r="16" fill="none" stroke="#fff" strokeWidth="2.5"/>
              <line x1="14" y1="14" x2="26" y2="26" stroke="#fff" strokeWidth="3" strokeLinecap="round"/>
              <line x1="26" y1="14" x2="14" y2="26" stroke="#fff" strokeWidth="3" strokeLinecap="round"/>
            </svg>
            <p style={{ color: '#fff', fontSize: '1.3rem', fontWeight: 'bold' }}>
              {currentPhaseData.turnFailReason || 'Thất bại!'}
            </p>
          </div>
        )}

        {phase === 'turn_switch' && (
          <div className="phase-overlay" style={{ background: 'rgba(0,0,0,0.8)' }}>
            <p style={{ color: '#fff', fontSize: '1.3rem', fontWeight: 'bold' }}>
              {isMyTurn ? 'Lượt của bạn!' : 'Lượt đối thủ...'}
            </p>
          </div>
        )}

        {/* Boc Loi overlay */}
        {phase === 'boc_loi' && <BocLoiScreen />}

        {/* Mini-game overlays */}
        {augment.miniGame?.type === 'oan_tu_ti' && <OanTuTiOverlay />}
        {augment.miniGame?.type === 'bom_no' && <BomNoOverlay />}
        {augment.miniGame?.type === 'mini_math' && <MiniMathOverlay />}

        {/* Sandbox augment panel */}
        {isSandbox && <SandboxPanel />}

        {/* Debuff toast notification */}
        {augment.debuffToast && isMyTurn && (
          <div className="debuff-toast">
            {augment.debuffToast.debuffs.map(id => (
              <span key={id} className="debuff-toast-item">
                <AugmentIcon id={id} size={14} />
                {getDebuffName(id)}
              </span>
            ))}
          </div>
        )}

        {/* Rating popup — 3D version renders in scene, CSS version as subtle backup */}
        {showRating && (
          <div style={{
            position: 'absolute', top: '18%', left: '50%',
            transform: 'translateX(-50%)',
            color: showRating.color,
            fontFamily: 'var(--font-heading)',
            fontSize: '1.1rem',
            fontWeight: 700,
            textShadow: `0 0 12px ${showRating.color}66, 0 1px 4px rgba(0,0,0,0.3)`,
            zIndex: 15, pointerEvents: 'none',
            opacity: 0.6,
            animation: 'ratingPop 1.2s ease-out forwards',
          }}>
            {showRating.text}
          </div>
        )}

        {/* Enemy turn tap indicator */}
        {enemyTurnTap && (
          <div style={{
            position: 'absolute', top: '45%', left: '50%',
            transform: 'translate(-50%, -50%)',
            background: 'rgba(0,0,0,0.7)', color: '#fff',
            padding: '8px 20px', borderRadius: 12,
            fontSize: '0.95rem', fontWeight: 'bold',
            zIndex: 20, pointerEvents: 'none',
            animation: 'fadeInOut 1.5s ease-out forwards',
          }}>
            Lượt đối thủ!
          </div>
        )}

        {/* Surrender button */}
        <button
          onPointerDown={() => setShowSurrenderConfirm(true)}
          style={{
            position: 'absolute', bottom: 8, right: 8, zIndex: 20,
            width: 36, height: 36, borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.4)',
            background: 'rgba(0,0,0,0.35)',
            backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
            color: '#fff', fontSize: '0.8rem', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          title="Đầu hàng"
        >
          {'\u{1F3F3}'}
        </button>

        {/* Surrender confirm dialog */}
        {showSurrenderConfirm && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 30,
            background: 'rgba(0,0,0,0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }} onPointerDown={() => setShowSurrenderConfirm(false)}>
            <div style={{
              background: '#fff', borderRadius: 12, padding: '20px 24px',
              textAlign: 'center', minWidth: 240,
              boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
            }} onPointerDown={e => e.stopPropagation()}>
              <p style={{ fontSize: '1rem', fontWeight: 'bold', marginBottom: 12, color: '#333' }}>
                Bạn có chắc muốn đầu hàng?
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button
                  onPointerDown={() => setShowSurrenderConfirm(false)}
                  style={{
                    padding: '8px 20px', borderRadius: 8, border: '1px solid #ccc',
                    background: '#f5f5f5', cursor: 'pointer', fontSize: '0.9rem',
                  }}
                >
                  Huỷ
                </button>
                <button
                  onPointerDown={() => { setShowSurrenderConfirm(false); surrender(); }}
                  style={{
                    padding: '8px 20px', borderRadius: 8, border: 'none',
                    background: 'var(--c-primary, #C41E3A)', color: '#fff',
                    cursor: 'pointer', fontSize: '0.9rem', fontWeight: 'bold',
                  }}
                >
                  Đầu hàng
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Cleanse popup — pick a debuff to remove */}
        {showCleansePopup && activeDebuffs.length > 0 && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 31,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }} onPointerDown={() => setShowCleansePopup(false)}>
            <div style={{
              background: '#fff', borderRadius: 12, padding: '16px 20px',
              textAlign: 'center', minWidth: 220, maxWidth: 300,
              boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
            }} onPointerDown={e => e.stopPropagation()}>
              <p style={{ fontSize: '0.9rem', fontWeight: 'bold', color: '#2E7D32', marginBottom: 12 }}>
                Chọn debuff để giải ({myScore?.cleanseCharges ?? 0} lần)
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {activeDebuffs.map(id => {
                  const def = AUGMENT_DEFINITIONS.find(a => a.id === id);
                  if (!def) return null;
                  return (
                    <button
                      key={id}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '8px 12px', borderRadius: 8,
                        border: '1px solid #C41E3A', background: 'rgba(196,30,58,0.08)',
                        cursor: 'pointer', textAlign: 'left',
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        useGameStore.getState().cleanseDebuff(id);
                        setShowCleansePopup(false);
                      }}
                    >
                      <AugmentIcon id={id} size={20} />
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#333' }}>{def.name}</div>
                        <div style={{ fontSize: '0.65rem', color: '#666' }}>{def.description}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Augment detail popup */}
        {selectedAugment && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 30,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }} onPointerDown={() => setSelectedAugment(null)}>
            <div style={{
              background: RARITY_BG[selectedAugment.rarity],
              border: `2px solid ${RARITY_BORDER[selectedAugment.rarity]}`,
              borderRadius: 12, padding: '16px 20px',
              textAlign: 'center', minWidth: 220, maxWidth: 280,
              boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
            }} onPointerDown={e => e.stopPropagation()}>
              <div style={{ marginBottom: 8 }}>
                <AugmentIcon id={selectedAugment.id as AugmentId} size={32} />
              </div>
              <p style={{ fontSize: '1rem', fontWeight: 'bold', color: '#333', marginBottom: 4 }}>
                {selectedAugment.name}
              </p>
              <p style={{
                fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase',
                color: RARITY_BORDER[selectedAugment.rarity], marginBottom: 8,
              }}>
                {selectedAugment.rarity}
              </p>
              <p style={{ fontSize: '0.85rem', color: '#555', lineHeight: 1.4 }}>
                {selectedAugment.description}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Emoji Bar */}
      <div style={{
        display: 'flex', justifyContent: 'center', gap: 'var(--sp-1)',
        padding: 'var(--sp-1) var(--sp-2)',
        paddingBottom: 'max(var(--sp-1), env(safe-area-inset-bottom, 0px))',
        background: 'var(--c-surface)',
        borderTop: '1px solid rgba(224,213,197,0.4)',
        flexShrink: 0,
      }}>
        {EMOJI_SET.map(e => (
          <button
            key={e.type}
            onPointerDown={() => { audioManager.sfx('click'); sendEmoji(e.type); }}
            style={{
              width: 44, height: 44, border: 'none', background: 'transparent',
              fontSize: '1.4rem', cursor: 'pointer', borderRadius: 8,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
            title={e.label}
          >
            {e.emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

const spectateBannerStyle: React.CSSProperties = {
  position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)',
  background: 'rgba(0,0,0,0.55)', color: '#fff', padding: '5px 14px',
  borderRadius: 12, fontSize: '0.83rem', zIndex: 10,
  pointerEvents: 'none', whiteSpace: 'nowrap',
  backdropFilter: 'blur(4px)',
  WebkitBackdropFilter: 'blur(4px)',
  border: '1px solid rgba(255,255,255,0.1)',
};
