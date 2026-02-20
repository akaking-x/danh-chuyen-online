import type {
  GameState, ActiveEffects, AugmentId, AugmentDefinition,
  AugmentInstance, AugmentRarity, BocLoiOffering, StickState,
} from '../../../shared/types';
import {
  AUGMENT_CONFIG, AUGMENT_DEFINITIONS, RARITY_WEIGHTS,
  RUBBER_BAND_CONFIG, LANDING_AREA,
} from '../../../shared/constants';

export class AugmentManager {
  createEmptyEffects(): ActiveEffects {
    return {
      activeDebuffs: [],
      pendingDebuffs: [],
    };
  }

  shouldTriggerBocLoi(completedBan: number): boolean {
    return (AUGMENT_CONFIG.TRIGGER_BANS as readonly number[]).includes(completedBan);
  }

  generateOffering(state: GameState, playerId: string): BocLoiOffering {
    const pool = this.getWeightedPool(state, playerId);
    const selected = this.pickRandom(pool, AUGMENT_CONFIG.OFFERING_SIZE);

    return {
      augments: selected,
      rerollsLeft: AUGMENT_CONFIG.REROLLS_PER_OFFERING,
      deadline: Date.now() + AUGMENT_CONFIG.SELECTION_TIMEOUT,
    };
  }

  rerollOffering(state: GameState, playerId: string, current: BocLoiOffering): BocLoiOffering | null {
    if (current.rerollsLeft <= 0) return null;

    const pool = this.getWeightedPool(state, playerId);
    const selected = this.pickRandom(pool, AUGMENT_CONFIG.OFFERING_SIZE);

    return {
      augments: selected,
      rerollsLeft: current.rerollsLeft - 1,
      deadline: current.deadline, // keep same deadline
    };
  }

  applyAugment(state: GameState, playerId: string, augmentId: AugmentId): GameState {
    const def = AUGMENT_DEFINITIONS.find(a => a.id === augmentId);
    if (!def) return state;

    const instance: AugmentInstance = { id: augmentId, appliedAt: Date.now() };
    const playerAugments = [...(state.augments[playerId] || []), instance];
    const augments = { ...state.augments, [playerId]: playerAugments };

    // Update augmentCount
    const playerState = state.players[playerId];
    const players = {
      ...state.players,
      [playerId]: { ...playerState, augmentCount: playerAugments.length },
    };

    // All augments are debuffs → activate IMMEDIATELY on opponent's activeDebuffs
    let activeEffects = { ...state.activeEffects };
    const opponentId = Object.keys(state.players).find(id => id !== playerId);
    if (opponentId) {
      const opEffects = { ...activeEffects[opponentId] };
      opEffects.activeDebuffs = [...opEffects.activeDebuffs, augmentId];
      activeEffects = { ...activeEffects, [opponentId]: opEffects };
    }

    return { ...state, augments, players, activeEffects };
  }

  activatePendingDebuffs(state: GameState, playerId: string): { newState: GameState; activatedDebuffs: AugmentId[] } {
    const effects = { ...state.activeEffects[playerId] };
    const pending = [...effects.pendingDebuffs];
    if (pending.length === 0) return { newState: state, activatedDebuffs: [] };

    // Move pending → active
    effects.activeDebuffs = [...effects.activeDebuffs, ...pending];
    effects.pendingDebuffs = [];

    const activeEffects = { ...state.activeEffects, [playerId]: effects };
    return { newState: { ...state, activeEffects }, activatedDebuffs: pending };
  }

  clearTurnDebuffs(state: GameState, playerId: string): GameState {
    const effects = { ...state.activeEffects[playerId] };
    effects.activeDebuffs = [];
    const activeEffects = { ...state.activeEffects, [playerId]: effects };
    return { ...state, activeEffects };
  }

  getModifiedLandingTarget(
    base: { x: number; z: number },
    effects: ActiveEffects
  ): { actual: { x: number; z: number }; display: { x: number; z: number } } {
    if (!effects.activeDebuffs.includes('WIND_GUST')) {
      return { actual: base, display: base };
    }
    // Wind gust: actual position offset from display by 20%
    const rangeX = LANDING_AREA.maxX - LANDING_AREA.minX;
    const rangeZ = LANDING_AREA.maxZ - LANDING_AREA.minZ;
    const angle = Math.random() * Math.PI * 2;
    const offsetX = Math.cos(angle) * rangeX * AUGMENT_CONFIG.WIND_GUST_OFFSET;
    const offsetZ = Math.sin(angle) * rangeZ * AUGMENT_CONFIG.WIND_GUST_OFFSET;

    const actualX = Math.max(LANDING_AREA.minX, Math.min(LANDING_AREA.maxX, base.x + offsetX));
    const actualZ = Math.max(LANDING_AREA.minZ, Math.min(LANDING_AREA.maxZ, base.z + offsetZ));

    return {
      actual: { x: actualX, z: actualZ },
      display: base, // client sees the original (misleading) position
    };
  }

  generatePhantomTargets(realTarget: { x: number; z: number }): { x: number; z: number }[] {
    const targets: { x: number; z: number }[] = [];
    for (let i = 0; i < AUGMENT_CONFIG.PHANTOM_COUNT; i++) {
      const x = LANDING_AREA.minX + Math.random() * (LANDING_AREA.maxX - LANDING_AREA.minX);
      const z = LANDING_AREA.minZ + Math.random() * (LANDING_AREA.maxZ - LANDING_AREA.minZ);
      targets.push({ x, z });
    }
    return targets;
  }

  applyGhostSticks(sticks: StickState[]): { sticks: StickState[]; ghostIndices: number[] } {
    const unpicked = sticks.filter(s => !s.picked && !s.isGhost);
    if (unpicked.length < AUGMENT_CONFIG.GHOST_STICK_COUNT) {
      return { sticks, ghostIndices: [] };
    }

    // Pick random unpicked sticks to become ghosts
    const shuffled = [...unpicked].sort(() => Math.random() - 0.5);
    const ghostIndices = shuffled.slice(0, AUGMENT_CONFIG.GHOST_STICK_COUNT).map(s => s.index);

    const newSticks = sticks.map(s =>
      ghostIndices.includes(s.index) ? { ...s, isGhost: true } : s
    );

    return { sticks: newSticks, ghostIndices };
  }

  scrambleSticks(sticks: StickState[]): StickState[] {
    const unpicked = sticks.filter(s => !s.picked && !s.isGhost);
    if (unpicked.length <= 1) return sticks;

    // Shuffle positions among unpicked sticks
    const positions = unpicked.map(s => ({ position: { ...s.position }, angle: s.angle }));
    for (let i = positions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [positions[i], positions[j]] = [positions[j], positions[i]];
    }

    let posIdx = 0;
    return sticks.map(s => {
      if (!s.picked && !s.isGhost) {
        const newPos = positions[posIdx++];
        return { ...s, position: newPos.position, angle: newPos.angle };
      }
      return s;
    });
  }

  // === Type C: Server Parameter Modifications ===

  getModifiedAirTime(base: number, effects: ActiveEffects): number {
    let airTime = base;
    if (effects.activeDebuffs.includes('HEAVY_BALL')) {
      airTime *= AUGMENT_CONFIG.HEAVY_BALL_HEIGHT_FACTOR;
    }
    if (effects.activeDebuffs.includes('SPEED_BALL')) {
      airTime *= AUGMENT_CONFIG.SPEED_BALL_FACTOR;
    }
    return Math.round(airTime);
  }

  getModifiedCatchRadius(base: number, effects: ActiveEffects): number {
    if (effects.activeDebuffs.includes('SMALL_CATCH')) {
      return base * AUGMENT_CONFIG.SMALL_CATCH_FACTOR;
    }
    return base;
  }

  getModifiedSweetSpot(min: number, max: number, effects: ActiveEffects): { min: number; max: number } {
    if (effects.activeDebuffs.includes('NARROW_SWEET')) {
      const center = (min + max) / 2;
      const halfRange = (max - min) / 2 * AUGMENT_CONFIG.NARROW_SWEET_FACTOR;
      return { min: center - halfRange, max: center + halfRange };
    }
    return { min, max };
  }

  getModifiedPickCount(base: number, effects: ActiveEffects): number {
    if (effects.activeDebuffs.includes('DOUBLE_PICK')) {
      return Math.min(10, base * AUGMENT_CONFIG.DOUBLE_PICK_MULTIPLIER);
    }
    return base;
  }

  mirrorStickPositions(sticks: StickState[]): StickState[] {
    return sticks.map(s => ({
      ...s,
      position: { x: 1 - s.position.x, y: s.position.y },
    }));
  }

  resetBanProgress(state: GameState, playerId: string): GameState {
    const playerState = state.players[playerId];
    if (!playerState || playerState.currentBan <= 1) return state;
    const newBan = Math.max(1, playerState.currentBan - 1);
    return {
      ...state,
      players: {
        ...state.players,
        [playerId]: { ...playerState, currentBan: newBan },
      },
    };
  }

  applyScoreDrain(state: GameState, playerId: string, elapsedMs: number): GameState {
    const playerState = state.players[playerId];
    if (!playerState) return state;
    const drain = Math.floor(AUGMENT_CONFIG.SCORE_DRAIN_PER_SEC * (elapsedMs / 1000));
    const newScore = Math.max(0, playerState.totalScore - drain);
    return {
      ...state,
      players: {
        ...state.players,
        [playerId]: { ...playerState, totalScore: newScore },
      },
    };
  }

  generateTripleBallTargets(realTarget: { x: number; z: number }): { x: number; z: number }[] {
    // 3 phantom targets (more than PHANTOM_BALL's 2)
    const targets: { x: number; z: number }[] = [];
    for (let i = 0; i < 3; i++) {
      targets.push({
        x: LANDING_AREA.minX + Math.random() * (LANDING_AREA.maxX - LANDING_AREA.minX),
        z: LANDING_AREA.minZ + Math.random() * (LANDING_AREA.maxZ - LANDING_AREA.minZ),
      });
    }
    return targets;
  }

  generatePickOrder(sticks: StickState[]): number[] {
    const unpicked = sticks.filter(s => !s.picked && !s.isGhost);
    const shuffled = [...unpicked].sort(() => Math.random() - 0.5);
    return shuffled.map(s => s.index);
  }

  getExtraGhostCount(effects: ActiveEffects): number {
    if (effects.activeDebuffs.includes('EXTRA_GHOST')) {
      return AUGMENT_CONFIG.EXTRA_GHOST_COUNT;
    }
    return AUGMENT_CONFIG.GHOST_STICK_COUNT;
  }

  generateMathProblem(): { problem: string; choices: number[]; correctAnswer: number } {
    const ops = ['+', '-', '*'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    let a: number, b: number, answer: number;
    if (op === '*') {
      a = 2 + Math.floor(Math.random() * 8);
      b = 2 + Math.floor(Math.random() * 8);
      answer = a * b;
    } else if (op === '+') {
      a = 10 + Math.floor(Math.random() * 40);
      b = 10 + Math.floor(Math.random() * 40);
      answer = a + b;
    } else {
      a = 20 + Math.floor(Math.random() * 50);
      b = 5 + Math.floor(Math.random() * (a - 5));
      answer = a - b;
    }
    // Generate 3 wrong answers
    const wrongSet = new Set<number>();
    while (wrongSet.size < 3) {
      const wrong = answer + (Math.floor(Math.random() * 10) - 5);
      if (wrong !== answer && wrong >= 0) wrongSet.add(wrong);
    }
    const choices = [answer, ...wrongSet].sort(() => Math.random() - 0.5);
    return { problem: `${a} ${op} ${b} = ?`, choices, correctAnswer: answer };
  }

  resolveOanTuTi(playerChoice: string): { serverChoice: string; won: boolean } {
    const options = ['keo', 'bua', 'bao'];
    const serverChoice = options[Math.floor(Math.random() * 3)];
    const winMap: Record<string, string> = { keo: 'bao', bua: 'keo', bao: 'bua' };
    const won = winMap[playerChoice] === serverChoice;
    return { serverChoice, won };
  }

  private getWeightedPool(state: GameState, playerId: string): AugmentDefinition[] {
    const playerState = state.players[playerId];
    const opponentId = Object.keys(state.players).find(id => id !== playerId);
    const opponentState = opponentId ? state.players[opponentId] : null;

    // Determine rubber-banding pool
    let poolKey = 'normal';
    if (opponentState) {
      const banDiff = opponentState.currentBan - playerState.currentBan;
      if (banDiff >= RUBBER_BAND_CONFIG.TRAILING_THRESHOLD) {
        poolKey = 'trailing';
      } else if (banDiff <= -RUBBER_BAND_CONFIG.TRAILING_THRESHOLD) {
        poolKey = 'leading';
      }
    }

    const weights = RARITY_WEIGHTS[poolKey];

    // Filter out augments already collected by this player
    const collected = new Set((state.augments[playerId] || []).map(a => a.id));

    // Build weighted pool
    const pool: AugmentDefinition[] = [];
    for (const def of AUGMENT_DEFINITIONS) {
      if (collected.has(def.id)) continue; // No duplicates
      const weight = weights[def.rarity] || 0;
      for (let i = 0; i < weight; i++) {
        pool.push(def);
      }
    }

    return pool;
  }

  private pickRandom(pool: AugmentDefinition[], count: number): AugmentDefinition[] {
    const result: AugmentDefinition[] = [];
    const usedIds = new Set<AugmentId>();

    for (let i = 0; i < count; i++) {
      // Filter out already-selected
      const available = pool.filter(a => !usedIds.has(a.id));
      if (available.length === 0) break;

      const idx = Math.floor(Math.random() * available.length);
      const pick = available[idx];
      result.push(pick);
      usedIds.add(pick.id);
    }

    return result;
  }
}
