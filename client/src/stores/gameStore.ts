import { create } from 'zustand';
import { socketClient } from '../socket/SocketClient';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { AUGMENT_DEFINITIONS } from '@shared/constants';
import { audioManager } from '../audio/AudioManager';
import type {
  PlayerPublic, GameState, GameResult, BanConfig,
  StickState, TossResult, PickResult,
  CatchResult, BallState,
  PlayerGameState,
  AugmentId, AugmentDefinition,
  BocLoiOffering,
} from '@shared/types';

export type Screen = 'home' | 'waiting' | 'game' | 'result';

interface AuthState {
  token: string;
  playerId: string;
  displayName: string;
}

interface RoomState {
  id: string;
  code: string;
  opponent: PlayerPublic | null;
  myReady: boolean;
  opponentReady: boolean;
}

interface UIState {
  soundOn: boolean;
  connecting: boolean;
  error: string | null;
  countdown: number | null;
  floatingEmojis: { id: number; type: string; fromOpponent: boolean }[];
}

// Augment-related state
interface AugmentState {
  bocLoiOffering: BocLoiOffering | null;
  bocLoiPlayerId: string | null;
  opponentChoosing: boolean;
  myAugments: AugmentDefinition[];
  activeDebuffs: AugmentId[];
  opponentDebuffs: AugmentId[];  // Opponent's active debuffs (for spectating effects)
  blindfoldActive: boolean;
  ghostStickIndices: number[];
  debuffToast: { debuffs: AugmentId[]; timestamp: number } | null;
  phantomTargets: { x: number; z: number }[] | null;
  miniGame: { type: 'oan_tu_ti' | 'bom_no' | 'mini_math'; data: any; result: any } | null;
}

interface GameStore {
  auth: AuthState | null;
  screen: Screen;
  room: RoomState | null;
  gameState: GameState | null;
  gameResult: GameResult | null;
  ui: UIState;
  augment: AugmentState;
  opponentHandPos: { x: number; z: number } | null;
  isSandbox: boolean;

  // Phase-specific
  currentPhaseData: {
    banConfig?: BanConfig;
    sticks?: StickState[];
    required?: number;
    timeLimit?: number;
    catchWindow?: number;
    ballState?: BallState;
    landingTarget?: { x: number; z: number };
    catchRadius?: number;
    tossResult?: TossResult;
    pickResult?: PickResult;
    catchResult?: CatchResult;
    turnFailReason?: string;
    banSuccessInfo?: { ban: number; score: number; nextBan: number };
    cycleInfo?: { cycle: number; totalCycles: number; sticksRemaining: number };
    blindfoldUntil?: number;
    hideLandingMarker?: boolean;
  };
  scores: Record<string, PlayerGameState>;

  // Actions
  quickJoin: (displayName: string) => Promise<void>;
  createRoom: () => void;
  joinRoom: (code: string) => void;
  leaveRoom: () => void;
  setReady: (ready: boolean) => void;
  tossSwipe: (swipeSpeed: number) => void;
  pickStick: (stickIndex: number) => void;
  catchPosition: (handX: number, handZ: number) => void;
  sendEmoji: (type: string) => void;
  sendHandMove: (x: number, z: number) => void;
  goHome: () => void;
  quickMatch: () => void;
  cancelMatch: () => void;
  setError: (error: string | null) => void;
  bocLoiSelect: (augmentId: AugmentId) => void;
  bocLoiReroll: () => void;
  surrender: () => void;
  cleanseDebuff: (augmentId: AugmentId) => void;
  playSinglePlayer: () => void;
  playSandbox: () => void;
  sandboxToggleAugment: (augmentId: AugmentId) => void;
  tryReconnect: () => Promise<void>;
}

let emojiCounter = 0;
let lastHandMoveTime = 0;
const HAND_MOVE_THROTTLE = 50; // ms between hand move emits

const initialAugmentState: AugmentState = {
  bocLoiOffering: null,
  bocLoiPlayerId: null,
  opponentChoosing: false,
  myAugments: [],
  activeDebuffs: [],
  opponentDebuffs: [],
  blindfoldActive: false,
  ghostStickIndices: [],
  debuffToast: null,
  phantomTargets: null,
  miniGame: null,
};

export const useGameStore = create<GameStore>((set, get) => {
  // Setup socket listeners once
  const setupListeners = () => {
    socketClient.on(SERVER_EVENTS.CONNECTED, (data: { playerId: string }) => {
      set(s => ({ ui: { ...s.ui, connecting: false } }));
    });

    socketClient.on(SERVER_EVENTS.ERROR, (data: { message: string; code: string }) => {
      set(s => ({ ui: { ...s.ui, error: data.message } }));
      // Auto-dismiss game errors (timing/phase errors) after 3 seconds
      if (data.code === 'GAME_ERROR') {
        setTimeout(() => {
          set(s => {
            if (s.ui.error === data.message) {
              return { ui: { ...s.ui, error: null } };
            }
            return s;
          });
        }, 3000);
      }
    });

    socketClient.on(SERVER_EVENTS.WAITING_MATCH, () => {
      // Don't overwrite room if we already have a match (opponent set)
      const current = get();
      if (current.room?.opponent) return;
      set({ screen: 'waiting', room: { id: '', code: '', opponent: null, myReady: false, opponentReady: false } });
    });

    socketClient.on(SERVER_EVENTS.MATCH_FOUND, (data: { roomId: string; opponent: PlayerPublic }) => {
      set(s => ({
        screen: 'waiting',
        room: { id: data.roomId, code: s.room?.code || '', opponent: data.opponent, myReady: false, opponentReady: false },
      }));
    });

    socketClient.on(SERVER_EVENTS.MATCH_CANCELLED, () => {
      set({ screen: 'home', room: null });
    });

    socketClient.on(SERVER_EVENTS.ROOM_CREATED, (data: { roomId: string; code: string }) => {
      set({
        screen: 'waiting',
        room: { id: data.roomId, code: data.code, opponent: null, myReady: false, opponentReady: false },
      });
    });

    socketClient.on(SERVER_EVENTS.PLAYER_JOINED, (data: { player: PlayerPublic }) => {
      set(s => ({
        room: s.room ? { ...s.room, opponent: data.player } : null,
      }));
    });

    socketClient.on(SERVER_EVENTS.PLAYER_LEFT, () => {
      set(s => ({
        room: s.room ? { ...s.room, opponent: null, opponentReady: false } : null,
      }));
    });

    socketClient.on(SERVER_EVENTS.PLAYER_READY_UPDATE, (data: { playerId: string; ready: boolean }) => {
      const state = get();
      if (!state.room || !state.auth) return;
      if (data.playerId === state.auth.playerId) {
        set(s => ({ room: s.room ? { ...s.room, myReady: data.ready } : null }));
      } else {
        set(s => ({ room: s.room ? { ...s.room, opponentReady: data.ready } : null }));
      }
    });

    socketClient.on(SERVER_EVENTS.GAME_COUNTDOWN, (data: { seconds: number }) => {
      if (data.seconds > 0) audioManager.sfx('countdown');
      set(s => ({ ui: { ...s.ui, countdown: data.seconds } }));
    });

    socketClient.on(SERVER_EVENTS.GAME_START, (data: { gameState: GameState }) => {
      set(s => ({
        screen: 'game',
        gameState: data.gameState,
        ui: { ...s.ui, countdown: null },
        scores: data.gameState.players,
        augment: { ...initialAugmentState },
        opponentHandPos: null,
      }));
    });

    socketClient.on(SERVER_EVENTS.GAME_STATE_SYNC, (data: { gameState: GameState }) => {
      set(s => {
        const myId = s.auth?.playerId;
        // Restore collected augments from server state
        const myInstances = myId ? (data.gameState.augments[myId] || []) : [];
        const myAugments: AugmentDefinition[] = myInstances
          .map(inst => AUGMENT_DEFINITIONS.find(d => d.id === inst.id))
          .filter((d): d is AugmentDefinition => !!d);

        return {
          screen: 'game',
          gameState: data.gameState,
          scores: data.gameState.players,
          augment: {
            ...s.augment,
            myAugments,
          },
        };
      });
    });

    socketClient.on(SERVER_EVENTS.PHASE_TOSS, (data: { banConfig: BanConfig; playerId: string }) => {
      set(s => {
        if (!s.gameState) return s;
        const resetBall: BallState = {
          position: { x: 0.5, y: 0.4 },
          velocity: { x: 0, y: 0 },
          airTime: data.banConfig.airTime,
          launchTime: 0,
          state: 'held',
        };
        return {
          gameState: {
            ...s.gameState,
            phase: 'toss' as const,
            currentTurn: data.playerId,
            currentBanConfig: data.banConfig,
            ball: resetBall,
          },
          currentPhaseData: { banConfig: data.banConfig },
        };
      });
    });

    socketClient.on(SERVER_EVENTS.TOSS_RESULT, (data: { result: TossResult; phantomTargets?: { x: number; z: number }[]; hideLandingMarker?: boolean }) => {
      set(s => {
        // Update ball to 'rising' so it becomes visible during toss animation
        const risingBall: BallState = {
          position: { x: 0.5, y: 0.4 },
          velocity: { x: 0, y: -1 },
          airTime: data.result.airTime,
          launchTime: Date.now(),
          state: 'rising',
          landingTarget: data.result.landingTarget,
          peakHeight: data.result.peakHeight,
          phantomTargets: data.phantomTargets,
        };
        return {
          gameState: s.gameState ? { ...s.gameState, ball: risingBall } : null,
          currentPhaseData: { ...s.currentPhaseData, tossResult: data.result, hideLandingMarker: data.hideLandingMarker },
          augment: {
            ...s.augment,
            phantomTargets: data.phantomTargets || null,
          },
        };
      });
    });

    socketClient.on(SERVER_EVENTS.PHASE_PICK, (data: { sticks: StickState[]; required: number; timeLimit: number; blindfoldUntil?: number }) => {
      set(s => ({
        gameState: s.gameState ? { ...s.gameState, phase: 'pick', sticks: data.sticks } : null,
        currentPhaseData: { ...s.currentPhaseData, sticks: data.sticks, required: data.required, timeLimit: data.timeLimit, blindfoldUntil: data.blindfoldUntil },
        augment: {
          ...s.augment,
          blindfoldActive: (data.blindfoldUntil || 0) > Date.now(),
        },
      }));
    });

    socketClient.on(SERVER_EVENTS.PICK_UPDATE, (data: { result: PickResult & { ghostHit?: boolean } }) => {
      set(s => {
        if (!s.gameState) return s;
        if (data.result.ghostHit) {
          // Ghost stick hit — don't update stick state, just show feedback
          return {
            currentPhaseData: { ...s.currentPhaseData, pickResult: data.result },
          };
        }
        const newSticks = s.gameState.sticks.map(st =>
          st.index === data.result.stickIndex && data.result.valid ? { ...st, picked: true } : st
        );
        return {
          gameState: { ...s.gameState, sticks: newSticks },
          currentPhaseData: { ...s.currentPhaseData, pickResult: data.result, sticks: newSticks },
        };
      });
    });

    socketClient.on(SERVER_EVENTS.PHASE_CATCH, (data: { catchWindow: number; ballState: BallState; landingTarget: { x: number; z: number }; catchRadius: number }) => {
      set(s => ({
        gameState: s.gameState ? { ...s.gameState, phase: 'catch', ball: data.ballState } : null,
        currentPhaseData: {
          ...s.currentPhaseData,
          catchWindow: data.catchWindow,
          ballState: data.ballState,
          landingTarget: data.landingTarget,
          catchRadius: data.catchRadius,
        },
      }));
    });

    socketClient.on(SERVER_EVENTS.CATCH_RESULT, (data: { result: CatchResult }) => {
      set(s => ({ currentPhaseData: { ...s.currentPhaseData, catchResult: data.result } }));
    });

    socketClient.on(SERVER_EVENTS.CYCLE_COMPLETE, (data: { cycle: number; totalCycles: number; sticksRemaining: number }) => {
      set(s => ({
        currentPhaseData: { ...s.currentPhaseData, cycleInfo: data },
      }));
    });

    socketClient.on(SERVER_EVENTS.PHASE_BAN_SUCCESS, (data: { ban: number; score: number; nextBan: number }) => {
      set(s => ({
        gameState: s.gameState ? { ...s.gameState, phase: 'ban_success' } : null,
        currentPhaseData: { ...s.currentPhaseData, banSuccessInfo: data },
      }));
    });

    socketClient.on(SERVER_EVENTS.PHASE_TURN_FAIL, (data: { reason: string; failedAtPhase: string }) => {
      set(s => {
        if (!s.gameState) {
          return { currentPhaseData: { ...s.currentPhaseData, turnFailReason: data.reason } };
        }
        // Set ball to 'dropped' if it was in-flight during pick/catch failure
        const shouldDropBall = ['pick', 'catch'].includes(data.failedAtPhase);
        const newBall = shouldDropBall
          ? { ...s.gameState.ball, state: 'dropped' as const }
          : s.gameState.ball;
        return {
          gameState: { ...s.gameState, phase: 'turn_fail' as const, ball: newBall },
          currentPhaseData: { ...s.currentPhaseData, turnFailReason: data.reason },
        };
      });
    });

    socketClient.on(SERVER_EVENTS.PHASE_TURN_SWITCH, (data: { nextPlayerId: string }) => {
      set(s => {
        if (!s.gameState) return s;
        return {
          gameState: {
            ...s.gameState,
            phase: 'turn_switch' as const,
            currentTurn: data.nextPlayerId,
            ball: { ...s.gameState.ball, state: 'held' as const },
          },
          currentPhaseData: {},
          augment: {
            ...s.augment,
            blindfoldActive: false,
            ghostStickIndices: [],
            phantomTargets: null,
            // opponentDebuffs persists — debuffs last all game
          },
        };
      });
    });

    socketClient.on(SERVER_EVENTS.SCORE_UPDATE, (data: { scores: Record<string, PlayerGameState> }) => {
      set({ scores: data.scores });
    });

    socketClient.on(SERVER_EVENTS.GAME_OVER, (data: { result: GameResult }) => {
      set({ screen: 'result', gameResult: data.result });
    });

    socketClient.on(SERVER_EVENTS.OPPONENT_EMOJI, (data: { type: string }) => {
      const id = ++emojiCounter;
      set(s => ({
        ui: { ...s.ui, floatingEmojis: [...s.ui.floatingEmojis, { id, type: data.type, fromOpponent: true }] },
      }));
      setTimeout(() => {
        set(s => ({
          ui: { ...s.ui, floatingEmojis: s.ui.floatingEmojis.filter(e => e.id !== id) },
        }));
      }, 2000);
    });

    socketClient.on(SERVER_EVENTS.OPPONENT_DISCONNECTED, () => {
      set(s => ({ ui: { ...s.ui, error: 'Đối thủ mất kết nối. Đang chờ kết nối lại...' } }));
    });

    socketClient.on(SERVER_EVENTS.OPPONENT_RECONNECTED, () => {
      set(s => ({ ui: { ...s.ui, error: null } }));
    });

    socketClient.on(SERVER_EVENTS.OPPONENT_HAND_MOVE, (data: { x: number; z: number }) => {
      set({ opponentHandPos: { x: data.x, z: data.z } });
    });

    socketClient.on('connection_state', (state: string) => {
      set(s => ({ ui: { ...s.ui, connecting: state === 'connecting' } }));
    });

    // ── Augment (Bốc Lõi) Listeners ──

    socketClient.on(SERVER_EVENTS.PHASE_BOC_LOI, (data: { offering: BocLoiOffering; playerId: string }) => {
      set(s => ({
        gameState: s.gameState ? { ...s.gameState, phase: 'boc_loi' as const } : null,
        augment: {
          ...s.augment,
          bocLoiOffering: data.offering,
          bocLoiPlayerId: data.playerId,
          opponentChoosing: false,
        },
      }));
    });

    socketClient.on(SERVER_EVENTS.BOC_LOI_RESULT, (data: { augment: AugmentDefinition; playerId: string }) => {
      set(s => {
        const isMe = data.playerId === s.auth?.playerId;
        if (isMe) {
          // My selection confirmed — clear my offering, show waiting if still in boc_loi
          return {
            augment: {
              ...s.augment,
              bocLoiOffering: null,
              bocLoiPlayerId: null,
              opponentChoosing: s.gameState?.phase === 'boc_loi', // Opponent may still be choosing
              myAugments: [...s.augment.myAugments, data.augment],
            },
          };
        } else {
          // Opponent selected — they're no longer choosing
          return {
            augment: {
              ...s.augment,
              opponentChoosing: false,
              myAugments: s.augment.myAugments,
            },
          };
        }
      });
    });

    socketClient.on(SERVER_EVENTS.BOC_LOI_REROLL_RESULT, (data: { offering: BocLoiOffering }) => {
      set(s => ({
        augment: { ...s.augment, bocLoiOffering: data.offering },
      }));
    });

    socketClient.on(SERVER_EVENTS.OPPONENT_CHOOSING_AUGMENT, (data: { playerId: string }) => {
      set(s => ({
        gameState: s.gameState ? { ...s.gameState, phase: 'boc_loi' as const } : null,
        augment: {
          ...s.augment,
          opponentChoosing: true,
          bocLoiPlayerId: data.playerId,
        },
      }));
    });

    socketClient.on(SERVER_EVENTS.AUGMENT_APPLIED, (_data: { augmentId: AugmentId; playerId: string }) => {
      // Just informational — the BOC_LOI_RESULT already updates myAugments
    });

    socketClient.on(SERVER_EVENTS.DEBUFF_ACTIVE, (data: { playerId: string; debuffs: AugmentId[] }) => {
      const myId = get().auth?.playerId;
      const isMe = data.playerId === myId;

      set(s => ({
        augment: {
          ...s.augment,
          ...(isMe ? {
            activeDebuffs: data.debuffs,
            blindfoldActive: data.debuffs.includes('BLINDFOLD'),
            debuffToast: { debuffs: data.debuffs, timestamp: Date.now() },
            ghostStickIndices: [],
          } : {
            opponentDebuffs: data.debuffs,
          }),
        },
      }));
      // Play augment SFX when debuffs are applied to me
      if (isMe && data.debuffs.length > 0) audioManager.sfx('augment');
      // Auto-clear debuff toast after 3s (only for my debuffs)
      if (isMe) {
        setTimeout(() => {
          set(s => ({
            augment: { ...s.augment, debuffToast: null },
          }));
        }, 3000);
      }
    });

    socketClient.on(SERVER_EVENTS.CLEANSE_RESULT, (data: { playerId: string; removedDebuff: AugmentId; chargesLeft: number }) => {
      // DEBUFF_ACTIVE is also emitted, which will update activeDebuffs/opponentDebuffs
      // This handler just provides a visual notification
    });

    socketClient.on(SERVER_EVENTS.BLINDFOLD_LIFT, (data: { playerId: string }) => {
      const myId = get().auth?.playerId;
      if (data.playerId !== myId) return;
      set(s => ({
        augment: { ...s.augment, blindfoldActive: false },
      }));
    });

    socketClient.on(SERVER_EVENTS.STICKS_SCRAMBLED, (data: { sticks: StickState[] }) => {
      set(s => ({
        gameState: s.gameState ? { ...s.gameState, sticks: data.sticks } : null,
      }));
    });

    socketClient.on(SERVER_EVENTS.PHANTOM_REVEAL, (data: { playerId: string }) => {
      const myId = get().auth?.playerId;
      if (data.playerId !== myId) return;
      set(s => ({
        augment: { ...s.augment, phantomTargets: null },
      }));
    });

    // ── Mini-game Listeners ──

    socketClient.on(SERVER_EVENTS.OAN_TU_TI_START, (data: { timeout: number }) => {
      set(s => ({
        augment: {
          ...s.augment,
          miniGame: { type: 'oan_tu_ti', data: { timeout: data.timeout }, result: null },
        },
      }));
      // Auto-clear after timeout + large buffer (PvP can have draws → restarts)
      setTimeout(() => {
        set(s => {
          if (s.augment.miniGame?.type === 'oan_tu_ti') {
            return { augment: { ...s.augment, miniGame: null } };
          }
          return s;
        });
      }, data.timeout + 8000);
    });

    socketClient.on(SERVER_EVENTS.OAN_TU_TI_RESULT, (data: { myChoice: string; opponentChoice: string; won: boolean; draw: boolean }) => {
      // If draw, overlay stays open — a new OAN_TU_TI_START will reset it
      if (!data.draw) {
        // Clear overlay after showing result
        setTimeout(() => {
          set(s => {
            if (s.augment.miniGame?.type === 'oan_tu_ti') {
              return { augment: { ...s.augment, miniGame: null } };
            }
            return s;
          });
        }, 2000);
      }
    });

    socketClient.on(SERVER_EVENTS.BOM_START, (data: { timer: number }) => {
      set(s => ({
        augment: {
          ...s.augment,
          miniGame: { type: 'bom_no', data: { timer: data.timer }, result: null },
        },
      }));
      setTimeout(() => {
        set(s => {
          if (s.augment.miniGame?.type === 'bom_no') {
            return { augment: { ...s.augment, miniGame: null } };
          }
          return s;
        });
      }, data.timer + 3000);
    });

    socketClient.on(SERVER_EVENTS.BOM_RESULT, (_data: { defused: boolean }) => {
      setTimeout(() => {
        set(s => {
          if (s.augment.miniGame?.type === 'bom_no') {
            return { augment: { ...s.augment, miniGame: null } };
          }
          return s;
        });
      }, 2000);
    });

    socketClient.on(SERVER_EVENTS.MINI_MATH_START, (data: { problem: string; choices: number[]; timeout: number; correctAnswer: number }) => {
      set(s => ({
        augment: {
          ...s.augment,
          miniGame: { type: 'mini_math', data, result: null },
        },
      }));
      setTimeout(() => {
        set(s => {
          if (s.augment.miniGame?.type === 'mini_math') {
            return { augment: { ...s.augment, miniGame: null } };
          }
          return s;
        });
      }, data.timeout + 3000);
    });

    socketClient.on(SERVER_EVENTS.MINI_MATH_RESULT, (_data: { correct: boolean; answer: number }) => {
      setTimeout(() => {
        set(s => {
          if (s.augment.miniGame?.type === 'mini_math') {
            return { augment: { ...s.augment, miniGame: null } };
          }
          return s;
        });
      }, 2000);
    });

    socketClient.on(SERVER_EVENTS.MOVING_TARGET_UPDATE, (data: { x: number; z: number }) => {
      // Update landing target in phase data
      set(s => ({
        currentPhaseData: {
          ...s.currentPhaseData,
          landingTarget: { x: data.x, z: data.z },
        },
      }));
    });
  };

  setupListeners();

  return {
    auth: null,
    screen: 'home',
    room: null,
    gameState: null,
    gameResult: null,
    currentPhaseData: {},
    scores: {},
    ui: { soundOn: true, connecting: false, error: null, countdown: null, floatingEmojis: [] },
    augment: { ...initialAugmentState },
    opponentHandPos: null,
    isSandbox: false,

    quickJoin: async (displayName: string) => {
      set(s => ({ ui: { ...s.ui, connecting: true, error: null } }));
      try {
        const res = await fetch('/api/quick-join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ displayName }),
        });
        const data = await res.json();
        if (!res.ok) {
          set(s => ({ ui: { ...s.ui, connecting: false, error: data.error } }));
          return;
        }
        localStorage.setItem('dc_token', data.token);
        localStorage.setItem('dc_name', data.displayName);
        set({
          auth: { token: data.token, playerId: data.playerId, displayName: data.displayName },
          ui: { soundOn: true, connecting: false, error: null, countdown: null, floatingEmojis: [] },
        });
        socketClient.connect(data.token);
      } catch {
        set(s => ({ ui: { ...s.ui, connecting: false, error: 'Không thể kết nối server' } }));
      }
    },

    quickMatch: () => {
      socketClient.emit(CLIENT_EVENTS.QUICK_MATCH);
    },

    cancelMatch: () => {
      socketClient.emit(CLIENT_EVENTS.CANCEL_MATCH);
    },

    createRoom: () => {
      socketClient.emit(CLIENT_EVENTS.CREATE_ROOM);
    },

    joinRoom: (code: string) => {
      socketClient.emit(CLIENT_EVENTS.JOIN_ROOM, { code: code.toUpperCase() });
    },

    leaveRoom: () => {
      socketClient.emit(CLIENT_EVENTS.LEAVE_ROOM);
      set({ screen: 'home', room: null });
    },

    setReady: (ready: boolean) => {
      socketClient.emit(ready ? CLIENT_EVENTS.PLAYER_READY : CLIENT_EVENTS.PLAYER_UNREADY);
    },

    tossSwipe: (swipeSpeed: number) => {
      socketClient.emit(CLIENT_EVENTS.TOSS_SWIPE, { swipeSpeed });
    },

    pickStick: (stickIndex: number) => {
      socketClient.emit(CLIENT_EVENTS.PICK_STICK, { stickIndex });
    },

    catchPosition: (handX: number, handZ: number) => {
      socketClient.emit(CLIENT_EVENTS.CATCH_POSITION, { handX, handZ });
    },

    sendHandMove: (x: number, z: number) => {
      const now = Date.now();
      if (now - lastHandMoveTime < HAND_MOVE_THROTTLE) return;
      lastHandMoveTime = now;
      socketClient.emit(CLIENT_EVENTS.HAND_MOVE, { x, z });
    },

    sendEmoji: (type: string) => {
      socketClient.emit(CLIENT_EVENTS.EMOJI, { type });
      const id = ++emojiCounter;
      set(s => ({
        ui: { ...s.ui, floatingEmojis: [...s.ui.floatingEmojis, { id, type, fromOpponent: false }] },
      }));
      setTimeout(() => {
        set(s => ({
          ui: { ...s.ui, floatingEmojis: s.ui.floatingEmojis.filter(e => e.id !== id) },
        }));
      }, 2000);
    },

    goHome: () => {
      socketClient.emit(CLIENT_EVENTS.LEAVE_ROOM);
      set({
        screen: 'home',
        room: null,
        gameState: null,
        gameResult: null,
        currentPhaseData: {},
        scores: {},
        ui: { soundOn: true, connecting: false, error: null, countdown: null, floatingEmojis: [] },
        augment: { ...initialAugmentState },
        isSandbox: false,
      });
    },

    setError: (error: string | null) => {
      set(s => ({ ui: { ...s.ui, error } }));
    },

    bocLoiSelect: (augmentId: AugmentId) => {
      socketClient.emit(CLIENT_EVENTS.BOC_LOI_SELECT, { augmentId });
    },

    bocLoiReroll: () => {
      socketClient.emit(CLIENT_EVENTS.BOC_LOI_REROLL);
    },

    surrender: () => {
      socketClient.emit(CLIENT_EVENTS.SURRENDER);
    },

    playSinglePlayer: () => {
      socketClient.emit(CLIENT_EVENTS.SINGLE_PLAYER_START);
    },

    playSandbox: () => {
      set({ isSandbox: true });
      socketClient.emit(CLIENT_EVENTS.SANDBOX_START);
    },

    sandboxToggleAugment: (augmentId: AugmentId) => {
      socketClient.emit(CLIENT_EVENTS.SANDBOX_TOGGLE_AUGMENT, { augmentId });
    },

    cleanseDebuff: (augmentId: AugmentId) => {
      socketClient.emit(CLIENT_EVENTS.CLEANSE_DEBUFF, { augmentId });
    },

    tryReconnect: async () => {
      const token = localStorage.getItem('dc_token');
      const name = localStorage.getItem('dc_name');
      if (!token || !name) return;

      try {
        const res = await fetch(`/api/validate-token?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!data.valid) {
          localStorage.removeItem('dc_token');
          localStorage.removeItem('dc_name');
          return;
        }

        set({
          auth: { token, playerId: data.playerId, displayName: data.displayName },
        });
        socketClient.connect(token);

        if (data.inGame) {
          // Wait for socket connection, then request game state
          const waitForConnect = () => new Promise<void>((resolve) => {
            const check = (state: string) => {
              if (state === 'connected') {
                socketClient.off('connection_state', check);
                resolve();
              }
            };
            if (socketClient.state === 'connected') {
              resolve();
            } else {
              socketClient.on('connection_state', check);
            }
          });
          await waitForConnect();
          socketClient.emit(CLIENT_EVENTS.RECONNECT_GAME, { token });
        }
      } catch {
        // Silent fail — user will see home screen
      }
    },
  };
});
