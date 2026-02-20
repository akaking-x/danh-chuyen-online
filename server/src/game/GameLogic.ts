import type {
  GameState, GameMode, GamePhase, PlayerGameState,
  BallState, TossResult, PickResult, PickDoneResult,
  CatchResult, GameResult, AugmentId,
} from '../../../shared/types';
import { getBanConfig, TOTAL_BANS, LANDING_AREA, AUGMENT_CONFIG } from '../../../shared/constants';
import { ScoreCalculator } from './ScoreCalculator';
import { StickGenerator } from './StickGenerator';
import { PhaseManager } from './PhaseManager';
import { AugmentManager } from './AugmentManager';

export class GameLogic {
  private scoreCalc = new ScoreCalculator();
  private stickGen = new StickGenerator();
  private phaseManager = new PhaseManager();
  readonly augmentManager = new AugmentManager();

  // Track per-ban scores for final calculation
  private banTossScores: Record<string, number> = {};
  private banPickScores: Record<string, number> = {};
  private banCatchScores: Record<string, number> = {};

  // Track timing ratings for final stats
  private ratingCounts: Record<string, { perfect: number; good: number; miss: number; maxCombo: number }> = {};

  initGame(p1Id: string, p2Id: string, mode: GameMode = 'classic'): GameState {
    const banConfig = getBanConfig(1);
    const sticks = this.stickGen.generateStickPositions();

    const makePlayerState = (id: string): PlayerGameState => ({
      playerId: id,
      currentBan: 1,
      totalScore: 0,
      banScores: [],
      failCount: 0,
      completedBans: [],
      comboCount: 0,
      comboMultiplier: 1.0,
      augmentCount: 0,
      cleanseCharges: 2,
    });

    this.ratingCounts[p1Id] = { perfect: 0, good: 0, miss: 0, maxCombo: 0 };
    this.ratingCounts[p2Id] = { perfect: 0, good: 0, miss: 0, maxCombo: 0 };

    const now = Date.now();
    return {
      roomId: '',
      mode,
      currentTurn: p1Id,
      phase: 'countdown' as GamePhase,
      turnNumber: 1,
      players: {
        [p1Id]: makePlayerState(p1Id),
        [p2Id]: makePlayerState(p2Id),
      },
      sticks,
      ball: {
        position: { x: 0.5, y: 0.4 },
        velocity: { x: 0, y: 0 },
        airTime: banConfig.airTime,
        launchTime: 0,
        state: 'held',
      },
      currentBanConfig: banConfig,
      phaseStartedAt: now,
      phaseDeadline: 0,
      startedAt: now,
      lastActionAt: now,
      sticksRemaining: 10,
      cycleInBan: 1,
      totalCyclesInBan: banConfig.cyclesNeeded,
      sticksPickedThisCycle: 0,

      // Augment system
      augments: { [p1Id]: [], [p2Id]: [] },
      activeEffects: {
        [p1Id]: this.augmentManager.createEmptyEffects(),
        [p2Id]: this.augmentManager.createEmptyEffects(),
      },
      bocLoiOffering: null,
      bocLoiPlayerId: null,
      bocLoiSelections: {},
      finishedPlayers: [],
    };
  }

  processToss(state: GameState, playerId: string, power: number): { newState: GameState; result: TossResult; displayLandingTarget?: { x: number; z: number }; phantomTargets?: { x: number; z: number }[] } | { error: string } {
    if (!this.phaseManager.validateAction(state, playerId, 'toss')) {
      return { error: 'Invalid action: not your turn or wrong phase' };
    }

    power = Math.max(0, Math.min(100, power));

    const { sweetSpotMin, sweetSpotMax, airTime } = state.currentBanConfig;
    const score = this.scoreCalc.calculateToss(power, sweetSpotMin, sweetSpotMax);

    const effects = state.activeEffects[playerId];
    const baseLanding = this.generateLandingTarget();
    // Wind gust: actual vs display landing target
    const { actual: actualLanding, display: displayLanding } = this.augmentManager.getModifiedLandingTarget(baseLanding, effects);

    // Phantom ball: generate fake landing targets
    let phantomTargets: { x: number; z: number }[] | undefined;
    if (effects.activeDebuffs.includes('PHANTOM_BALL')) {
      phantomTargets = this.augmentManager.generatePhantomTargets(actualLanding);
    }

    const peakHeight = 2.4 + (7.6 - 2.4) * (0.3 + 0.7 * power / 100);

    const result: TossResult = {
      power,
      sweetSpotMin,
      sweetSpotMax,
      inSweetSpot: true,
      airTime,
      score,
      landingTarget: displayLanding, // Client sees display target
      peakHeight,
    };

    this.banTossScores[playerId] = (this.banTossScores[playerId] || 0) + score;

    const now = Date.now();
    const ball: BallState = {
      position: { x: 0.5, y: 0.4 },
      velocity: { x: 0, y: -1 },
      airTime,
      launchTime: now,
      state: 'rising',
      landingTarget: actualLanding, // Server stores actual target for catch calculation
      peakHeight,
      phantomTargets,
    };

    // Do NOT regenerate sticks — carry unpicked sticks across cycles
    const newState: GameState = {
      ...this.phaseManager.transitionPhase(state, 'pick'),
      ball,
      sticksPickedThisCycle: 0,
    };

    return { newState, result, displayLandingTarget: displayLanding, phantomTargets };
  }

  processPickStick(state: GameState, playerId: string, stickIndex: number): { newState: GameState; result: PickResult; autoTransitioned?: boolean; speedScore?: number; ghostHit?: boolean } | { error: string } {
    if (!this.phaseManager.validateAction(state, playerId, 'pick')) {
      return { error: 'Invalid action: not your turn or wrong phase' };
    }

    if (stickIndex < 0 || stickIndex >= state.sticks.length) {
      return { error: 'Invalid stick index' };
    }

    const stick = state.sticks[stickIndex];

    // Ghost stick: tapping wastes time but doesn't pick
    if (stick.isGhost) {
      return {
        newState: state,
        result: {
          stickIndex,
          valid: false,
          totalPicked: state.sticksPickedThisCycle,
          required: this.getRequiredPickCount(state),
          timeRemaining: Math.max(0, state.phaseDeadline - Date.now()),
        },
        ghostHit: true,
      };
    }

    if (stick.picked) {
      const totalPicked = state.sticksPickedThisCycle;
      return {
        newState: state,
        result: {
          stickIndex,
          valid: false,
          totalPicked,
          required: this.getRequiredPickCount(state),
          timeRemaining: Math.max(0, state.phaseDeadline - Date.now()),
        },
      };
    }

    const newSticks = state.sticks.map(s =>
      s.index === stickIndex ? { ...s, picked: true, pickedBy: playerId } : s
    );
    const sticksPickedThisCycle = state.sticksPickedThisCycle + 1;
    const required = this.getRequiredPickCount(state);

    const result: PickResult = {
      stickIndex,
      valid: true,
      totalPicked: sticksPickedThisCycle,
      required,
      timeRemaining: Math.max(0, state.phaseDeadline - Date.now()),
    };

    // Auto-transition to catch phase when enough sticks are picked
    if (sticksPickedThisCycle >= required) {
      const speedScore = 100;
      this.banPickScores[playerId] = (this.banPickScores[playerId] || 0) + speedScore;

      const ball: BallState = {
        ...state.ball,
        state: 'falling',
      };

      const sticksRemaining = state.sticksRemaining - sticksPickedThisCycle;

      const catchWindow = state.currentBanConfig.catchWindow;
      const newState: GameState = {
        ...this.phaseManager.transitionPhase({ ...state, sticks: newSticks }, 'catch', catchWindow + 5000),
        ball,
        sticksPickedThisCycle,
        sticksRemaining,
      };

      return { newState, result, autoTransitioned: true, speedScore };
    }

    return {
      newState: { ...state, sticks: newSticks, sticksPickedThisCycle, lastActionAt: Date.now() },
      result,
    };
  }

  processPickDone(state: GameState, playerId: string): { newState: GameState; result: PickDoneResult } | { error: string } {
    if (!this.phaseManager.validateAction(state, playerId, 'pick')) {
      return { error: 'Invalid action: not your turn or wrong phase' };
    }

    const totalPicked = state.sticksPickedThisCycle;
    const required = this.getRequiredPickCount(state);
    const success = totalPicked >= required;

    const timeUsed = Date.now() - state.phaseStartedAt;
    const timeLimit = state.currentBanConfig.airTime;
    const speedScore = success ? this.scoreCalc.calculatePick(timeUsed, timeLimit) : 0;

    if (!success) {
      return {
        newState: this.handleTurnFail(state, playerId),
        result: { success, pickedCount: totalPicked, required, speedScore: 0 },
      };
    }

    this.banPickScores[playerId] = (this.banPickScores[playerId] || 0) + speedScore;

    const ball: BallState = {
      ...state.ball,
      state: 'falling',
    };

    const sticksRemaining = state.sticksRemaining - totalPicked;

    const catchWindow = state.currentBanConfig.catchWindow;
    const newState: GameState = {
      ...this.phaseManager.transitionPhase(state, 'catch', catchWindow + 2000),
      ball,
      sticksRemaining,
    };

    return {
      newState,
      result: { success, pickedCount: totalPicked, required, speedScore },
    };
  }

  processCatch(state: GameState, playerId: string, handX: number, handZ: number): { newState: GameState; result: CatchResult; cycleComplete?: boolean } | { error: string } {
    if (!this.phaseManager.validateAction(state, playerId, 'catch')) {
      return { error: 'Invalid action: not your turn or wrong phase' };
    }

    const landingTarget = state.ball.landingTarget || { x: 0, z: 0 };
    const dx = handX - landingTarget.x;
    const dz = handZ - landingTarget.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    const { score, rating } = this.scoreCalc.calculateCatchByDistance(distance);
    const success = rating !== 'miss';

    const result: CatchResult = {
      success,
      timingOffset: 0,
      distanceOffset: distance,
      handPosition: { x: handX, z: handZ },
      rating,
      score,
    };

    // Track rating stats
    if (this.ratingCounts[playerId]) {
      if (rating === 'perfect') this.ratingCounts[playerId].perfect++;
      else if (rating === 'good') this.ratingCounts[playerId].good++;
      else if (rating === 'miss') this.ratingCounts[playerId].miss++;
    }

    if (!success) {
      const newState = this.handleTurnFail(state, playerId);
      return { newState, result };
    }

    this.banCatchScores[playerId] = (this.banCatchScores[playerId] || 0) + score;

    const caughtBall: BallState = { ...state.ball, state: 'caught', handPosition: { x: handX, z: handZ } };

    // Check if more cycles remain in this bàn
    if (state.sticksRemaining > 0) {
      // More sticks to pick — start next cycle
      const newState = this.startNextCycle({ ...state, ball: caughtBall }, playerId);
      return { newState, result, cycleComplete: true };
    }

    // All sticks cleared — complete the bàn
    const newState = this.completeBan({ ...state, ball: caughtBall }, playerId);
    return {
      newState: { ...newState, ball: caughtBall },
      result,
    };
  }

  startNextCycle(state: GameState, playerId: string): GameState {
    const banConfig = state.currentBanConfig;
    return {
      ...state,
      phase: 'toss' as GamePhase,
      cycleInBan: state.cycleInBan + 1,
      sticksPickedThisCycle: 0,
      ball: {
        position: { x: 0.5, y: 0.4 },
        velocity: { x: 0, y: 0 },
        airTime: banConfig.airTime,
        launchTime: 0,
        state: 'held',
      },
      phaseStartedAt: Date.now(),
      phaseDeadline: 0, // No deadline — AFK handled by server-side timer
      lastActionAt: Date.now(),
    };
  }

  checkWinCondition(state: GameState): GameResult | null {
    if (state.phase !== 'game_over') return null;

    const playerIds = Object.keys(state.players);
    const [p1Id, p2Id] = playerIds;
    const p1 = state.players[p1Id];
    const p2 = state.players[p2Id];
    if (!p1 || !p2) return null;

    let winnerId: string | null = null;
    let loserId: string | null = null;
    let reason: GameResult['reason'] = 'draw';

    // Both players have played — compare scores (primary) then highest ban
    if (p1.totalScore !== p2.totalScore) {
      if (p1.totalScore > p2.totalScore) {
        winnerId = p1Id; loserId = p2Id;
      } else {
        winnerId = p2Id; loserId = p1Id;
      }
      reason = 'higher_score';
    } else if (p1.currentBan !== p2.currentBan) {
      if (p1.currentBan > p2.currentBan) {
        winnerId = p1Id; loserId = p2Id;
      } else {
        winnerId = p2Id; loserId = p1Id;
      }
      reason = 'higher_ban';
    }

    const makeFinalScore = (id: string) => ({
      playerId: id,
      displayName: '',
      highestBan: state.players[id].currentBan - 1,
      totalScore: state.players[id].totalScore,
      perfectCount: this.ratingCounts[id]?.perfect ?? 0,
      goodCount: this.ratingCounts[id]?.good ?? 0,
      missCount: this.ratingCounts[id]?.miss ?? 0,
      maxCombo: this.ratingCounts[id]?.maxCombo ?? 0,
    });

    return {
      winnerId,
      loserId,
      reason,
      finalScores: {
        [p1Id]: makeFinalScore(p1Id),
        [p2Id]: makeFinalScore(p2Id),
      },
      duration: Date.now() - state.startedAt,
    };
  }

  processBocLoiSelect(state: GameState, playerId: string, augmentId: AugmentId): { newState: GameState; bothDone?: boolean } | { error: string } {
    if (state.phase !== 'boc_loi') {
      return { error: 'Not in boc_loi phase' };
    }
    // Check player hasn't already selected
    if (state.bocLoiSelections[playerId]) {
      return { error: 'Already selected' };
    }

    let newState = this.augmentManager.applyAugment(state, playerId, augmentId);
    const newSelections = { ...newState.bocLoiSelections, [playerId]: true };
    newState = { ...newState, bocLoiSelections: newSelections };

    // Check if both players have selected
    const playerIds = Object.keys(state.players);
    const bothDone = playerIds.every(id => newSelections[id]);

    if (bothDone) {
      newState = {
        ...newState,
        bocLoiOffering: null,
        bocLoiPlayerId: null,
        bocLoiSelections: {},
      };
      newState = this.phaseManager.transitionPhase(newState, 'ban_success', 2000);
    }

    return { newState, bothDone };
  }

  processBocLoiReroll(state: GameState, playerId: string): { newState: GameState; offering: import('../../../shared/types').BocLoiOffering } | { error: string } {
    if (state.phase !== 'boc_loi') {
      return { error: 'Not in boc_loi phase' };
    }
    if (state.bocLoiSelections[playerId]) {
      return { error: 'Already selected' };
    }
    // Each player has their own offering generated on demand; reroll generates a new one
    const currentOffering = state.bocLoiOffering;
    if (!currentOffering) {
      return { error: 'No offering available' };
    }
    const newOffering = this.augmentManager.rerollOffering(state, playerId, currentOffering);
    if (!newOffering) {
      return { error: 'No rerolls remaining' };
    }
    const newState = { ...state, bocLoiOffering: newOffering };
    return { newState, offering: newOffering };
  }

  switchTurn(state: GameState): { newState: GameState; activatedDebuffs: AugmentId[]; gameOver?: boolean } {
    const playerIds = Object.keys(state.players);
    const nextPlayer = playerIds.find(id => id !== state.currentTurn) || state.currentTurn;
    const prevPlayer = state.currentTurn;

    // If next player already finished all bàn, game is over
    const finishedPlayers = state.finishedPlayers || [];
    if (finishedPlayers.includes(nextPlayer)) {
      return {
        newState: this.phaseManager.transitionPhase(state, 'game_over'),
        activatedDebuffs: [],
        gameOver: true,
      };
    }

    // Debuffs persist all game (no clearing on turn switch)
    let updatedState = state;
    const activatedDebuffs: AugmentId[] = [];

    const effects = updatedState.activeEffects[nextPlayer];
    const banConfig = getBanConfig(updatedState.players[nextPlayer].currentBan);
    let sticks = this.stickGen.generateStickPositions();

    // Apply scramble if active
    if (effects.activeDebuffs.includes('SCRAMBLE')) {
      sticks = this.augmentManager.scrambleSticks(sticks);
    }

    // MIRROR_STICKS: mirror positions
    if (effects.activeDebuffs.includes('MIRROR_STICKS')) {
      sticks = this.augmentManager.mirrorStickPositions(sticks);
    }

    // Apply ghost sticks if active (EXTRA_GHOST increases count)
    if (effects.activeDebuffs.includes('GHOST_STICKS') || effects.activeDebuffs.includes('EXTRA_GHOST')) {
      const ghostCount = this.augmentManager.getExtraGhostCount(effects);
      const unpicked = sticks.filter(s => !s.picked && !s.isGhost);
      const count = Math.min(ghostCount, unpicked.length);
      if (count > 0) {
        const shuffled = [...unpicked].sort(() => Math.random() - 0.5);
        const ghostIndices = shuffled.slice(0, count).map(s => s.index);
        sticks = sticks.map(s => ghostIndices.includes(s.index) ? { ...s, isGhost: true } : s);
      }
    }

    // RESET_BAN: push player back one bàn
    if (effects.activeDebuffs.includes('RESET_BAN')) {
      updatedState = this.augmentManager.resetBanProgress(updatedState, nextPlayer);
    }

    const switchedState: GameState = {
      ...updatedState,
      currentTurn: nextPlayer,
      phase: 'toss' as GamePhase,
      turnNumber: updatedState.turnNumber + 1,
      sticks,
      ball: {
        position: { x: 0.5, y: 0.4 },
        velocity: { x: 0, y: 0 },
        airTime: banConfig.airTime,
        launchTime: 0,
        state: 'held',
      },
      currentBanConfig: banConfig,
      phaseStartedAt: Date.now(),
      phaseDeadline: 0, // No deadline — AFK handled by server-side timer
      lastActionAt: Date.now(),
      sticksRemaining: 10,
      cycleInBan: 1,
      totalCyclesInBan: banConfig.cyclesNeeded,
      sticksPickedThisCycle: 0,
    };

    return { newState: switchedState, activatedDebuffs };
  }

  /** Get the number of sticks to pick in the current cycle */
  private getRequiredPickCount(state: GameState): number {
    const { sticksToPickup, remainderPick, cyclesNeeded } = state.currentBanConfig;
    // Last cycle with remainder: pick the remainder instead
    if (remainderPick > 0 && state.cycleInBan === cyclesNeeded) {
      return remainderPick;
    }
    return sticksToPickup;
  }

  private generateLandingTarget(): { x: number; z: number } {
    const x = LANDING_AREA.minX + Math.random() * (LANDING_AREA.maxX - LANDING_AREA.minX);
    const z = LANDING_AREA.minZ + Math.random() * (LANDING_AREA.maxZ - LANDING_AREA.minZ);
    return { x, z };
  }

  private completeBan(state: GameState, playerId: string): GameState {
    const playerState = state.players[playerId];
    if (!playerState) return state;

    const toss = this.banTossScores[playerId] || 0;
    const pick = this.banPickScores[playerId] || 0;
    const catchScore = this.banCatchScores[playerId] || 0;
    const combo = playerState.comboCount + 1;
    const multiplier = this.scoreCalc.getComboMultiplier(combo);
    const totalBanScore = this.scoreCalc.calculateBanTotal(toss, pick, catchScore, combo);

    // Track max combo
    if (this.ratingCounts[playerId] && combo > this.ratingCounts[playerId].maxCombo) {
      this.ratingCounts[playerId].maxCombo = combo;
    }

    const completedBanNumber = playerState.currentBan;
    const newBan = completedBanNumber + 1;
    const updatedPlayer: PlayerGameState = {
      ...playerState,
      currentBan: newBan,
      totalScore: playerState.totalScore + totalBanScore,
      banScores: [...playerState.banScores, totalBanScore],
      completedBans: [...playerState.completedBans, completedBanNumber],
      comboCount: combo,
      comboMultiplier: multiplier,
    };

    // Clear per-ban tracking
    this.banTossScores[playerId] = 0;
    this.banPickScores[playerId] = 0;
    this.banCatchScores[playerId] = 0;

    const newPlayers = { ...state.players, [playerId]: updatedPlayer };

    if (newBan > TOTAL_BANS) {
      // Player finished all bàn — check if opponent also finished
      const finishedPlayers = [...(state.finishedPlayers || []), playerId];
      const otherPlayerId = Object.keys(state.players).find(id => id !== playerId);

      if (!otherPlayerId || finishedPlayers.includes(otherPlayerId)) {
        // Both finished → game over
        return this.phaseManager.transitionPhase(
          { ...state, players: newPlayers, finishedPlayers },
          'game_over'
        );
      }

      // Only this player finished — mark and continue to boc_loi or ban_success
      // The opponent still needs to play their remaining bàn
      const stateWithFinished = { ...state, players: newPlayers, finishedPlayers };

      // Trigger bốc lõi for both players if applicable
      if (this.augmentManager.shouldTriggerBocLoi(completedBanNumber)) {
        return this.phaseManager.transitionPhase(
          { ...stateWithFinished, bocLoiPlayerId: null, bocLoiSelections: {} },
          'boc_loi',
          AUGMENT_CONFIG.SELECTION_TIMEOUT
        );
      }

      // Ban success → then turn switches to opponent
      return this.phaseManager.transitionPhase(
        stateWithFinished,
        'ban_success',
        2000
      );
    }

    // Check if bốc lõi should trigger after this bàn (both players choose)
    if (this.augmentManager.shouldTriggerBocLoi(completedBanNumber)) {
      return this.phaseManager.transitionPhase(
        { ...state, players: newPlayers, bocLoiPlayerId: null, bocLoiSelections: {} },
        'boc_loi',
        AUGMENT_CONFIG.SELECTION_TIMEOUT
      );
    }

    return this.phaseManager.transitionPhase(
      { ...state, players: newPlayers },
      'ban_success',
      2000
    );
  }

  private handleTurnFail(state: GameState, playerId: string): GameState {
    const playerState = state.players[playerId];
    if (!playerState) return state;

    const updatedPlayer: PlayerGameState = {
      ...playerState,
      failCount: playerState.failCount + 1,
      comboCount: 0,
      comboMultiplier: 1.0,
    };

    // Clear per-ban tracking
    this.banTossScores[playerId] = 0;
    this.banPickScores[playerId] = 0;
    this.banCatchScores[playerId] = 0;

    // Set ball to 'dropped' if it was in-flight
    const ballInFlight = state.ball.state === 'rising' || state.ball.state === 'falling' || state.ball.state === 'caught';
    const ball: BallState = ballInFlight
      ? { ...state.ball, state: 'dropped' }
      : state.ball;

    return {
      ...this.phaseManager.transitionPhase(
        { ...state, players: { ...state.players, [playerId]: updatedPlayer } },
        'turn_fail'
      ),
      ball,
    };
  }
}
