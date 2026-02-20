// ============================================================
// ĐÁNH CHUYỀN ONLINE — Shared Types
// Contract giữa Server, Game Logic, và Client
// ============================================================

// ─── Player ──────────────────────────────────────────────────

export interface Player {
  id: string;
  displayName: string;
  token: string;
  socketId: string | null;
  currentRoomId: string | null;
  stats: PlayerStats;
  createdAt: number;
  lastActiveAt: number;
}

export interface PlayerStats {
  wins: number;
  losses: number;
  gamesPlayed: number;
  highestBan: number;
  totalScore: number;
}

export interface PlayerPublic {
  id: string;
  displayName: string;
  stats: PlayerStats;
}

// ─── Room ────────────────────────────────────────────────────

export type RoomState = 'waiting' | 'ready' | 'playing' | 'finished';

export interface GameRoom {
  id: string;
  code: string;
  players: [string, string | null];
  readyState: [boolean, boolean];
  state: RoomState;
  gameState: GameState | null;
  createdAt: number;
  singlePlayer?: boolean;
  sandbox?: boolean;
}

// ─── Game State ──────────────────────────────────────────────

export type GamePhase =
  | 'countdown'
  | 'toss'
  | 'pick'
  | 'catch'
  | 'boc_loi'
  | 'ban_success'
  | 'turn_fail'
  | 'turn_switch'
  | 'game_over';

export type GameMode = 'classic' | 'sprint';

export interface GameState {
  roomId: string;
  mode: GameMode;
  currentTurn: string;        // playerId
  phase: GamePhase;
  turnNumber: number;

  players: Record<string, PlayerGameState>;

  sticks: StickState[];       // 10 que
  ball: BallState;

  currentBanConfig: BanConfig;
  phaseStartedAt: number;
  phaseDeadline: number;      // phaseStartedAt + timeout
  startedAt: number;
  lastActionAt: number;

  // Cycle tracking within a bàn
  sticksRemaining: number;        // How many sticks left to pick in this bàn
  cycleInBan: number;             // Current cycle number (1-based)
  totalCyclesInBan: number;       // Total cycles needed for this bàn
  sticksPickedThisCycle: number;  // Sticks picked so far in current cycle

  // Augment system (Bốc Lõi)
  augments: Record<string, AugmentInstance[]>;   // playerId → collected augments
  activeEffects: Record<string, ActiveEffects>;  // playerId → current active effects
  bocLoiOffering: BocLoiOffering | null;         // current offering during boc_loi phase
  bocLoiPlayerId: string | null;                 // who is choosing

  // Dual boc_loi: both players select augments
  bocLoiSelections: Record<string, boolean>;     // playerId → has selected

  // Track which players have completed all bàn
  finishedPlayers: string[];                     // playerIds who completed bàn 10
}

export interface PlayerGameState {
  playerId: string;
  currentBan: number;         // 1-10
  totalScore: number;
  banScores: number[];        // Điểm từng bàn
  failCount: number;
  completedBans: number[];
  comboCount: number;         // Liên tiếp thành công
  comboMultiplier: number;
  augmentCount: number;       // Number of augments collected
  cleanseCharges: number;     // De-buff cleanse charges (start with 2)
}

// ─── Sticks & Ball ───────────────────────────────────────────

export interface Point {
  x: number;
  y: number;
}

export interface StickState {
  index: number;
  position: Point;
  angle: number;              // Góc xoay (radians)
  picked: boolean;
  pickedBy: string | null;
  isGhost?: boolean;          // Ghost stick from GHOST_STICKS augment
}

export interface BallState {
  position: Point;
  velocity: Point;
  airTime: number;            // ms bóng trên không
  launchTime: number;         // timestamp khi tung
  state: 'held' | 'rising' | 'falling' | 'caught' | 'dropped';
  landingTarget?: { x: number; z: number };  // Random landing position on ground
  peakHeight?: number;                        // Peak height of arc
  handPosition?: { x: number; z: number };   // Hand position when caught
  phantomTargets?: { x: number; z: number }[];  // PHANTOM_BALL: fake landing targets
}

// ─── Phase Results ───────────────────────────────────────────

export interface TossResult {
  power: number;              // 0-100
  sweetSpotMin: number;
  sweetSpotMax: number;
  inSweetSpot: boolean;
  airTime: number;            // ms
  score: number;              // 0-100
  landingTarget?: { x: number; z: number };
  peakHeight?: number;
}

export interface PickResult {
  stickIndex: number;
  valid: boolean;             // Que chưa bị nhặt?
  totalPicked: number;
  required: number;
  timeRemaining: number;
}

export interface PickDoneResult {
  success: boolean;           // Nhặt đủ số que?
  pickedCount: number;
  required: number;
  speedScore: number;         // 0-100 based on time
}

export interface CatchResult {
  success: boolean;
  timingOffset: number;       // ms lệch so với perfect (legacy, still used for chant)
  distanceOffset?: number;    // Distance from hand to landing target
  handPosition?: { x: number; z: number };
  rating: TimingRating;
  score: number;
}

export type TimingRating = 'perfect' | 'good' | 'ok' | 'miss';

// ─── Ban (Bàn chuyền) ───────────────────────────────────────

export interface BanConfig {
  ban: number;                // 1-10
  name: string;
  sticksToPickup: number;    // Số que nhặt mỗi chu kỳ
  cyclesNeeded: number;       // Số chu kỳ cần thiết
  remainderPick: number;      // Que nhặt ở chu kỳ cuối (0 = đủ đều)
  sweetSpotMin: number;
  sweetSpotMax: number;
  airTime: number;
  catchWindow: number;        // ms tolerance
}

// ─── Scoring ─────────────────────────────────────────────────

export interface BanScore {
  ban: number;
  tossScore: number;
  pickScore: number;
  catchScore: number;
  comboMultiplier: number;
  totalBanScore: number;
}

export interface GameResult {
  winnerId: string | null;    // null = hòa
  loserId: string | null;
  reason: WinReason;
  finalScores: Record<string, FinalScore>;
  duration: number;           // ms
}

export interface FinalScore {
  playerId: string;
  displayName: string;
  highestBan: number;
  totalScore: number;
  perfectCount: number;
  goodCount: number;
  missCount: number;
  maxCombo: number;
}

export type WinReason =
  | 'completed_all'           // Hoàn thành hết bàn
  | 'higher_ban'              // Đi xa hơn (sprint)
  | 'higher_score'            // Cùng bàn, điểm cao hơn
  | 'opponent_disconnected'
  | 'opponent_forfeit'
  | 'draw';

// ─── API ─────────────────────────────────────────────────────

export interface QuickJoinRequest {
  displayName: string;
}

export interface QuickJoinResponse {
  token: string;
  playerId: string;
  displayName: string;
}

export interface ErrorResponse {
  error: string;
  code: string;
}

// ─── Canvas / Render ─────────────────────────────────────────

export interface GameDimensions {
  width: number;
  height: number;
  stickAreaTop: number;
  stickAreaBottom: number;
  stickAreaLeft: number;
  stickAreaRight: number;
  ballStartY: number;
  ballPeakY: number;
}

export interface RenderState {
  phase: GamePhase;
  ball: BallState;
  sticks: StickState[];
  landingTarget?: { x: number; z: number };
  handPosition?: { x: number; z: number };
  particles: Particle[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

// ─── Augment System (Bốc Lõi) ─────────────────────────────

export type AugmentId =
  // Original 14
  | 'BLINDFOLD' | 'SHRINK_STICKS' | 'FOG' | 'FLASH_BANG'
  | 'GHOST_STICKS' | 'WIND_GUST' | 'INVERT_CONTROLS' | 'SHAKY_HAND' | 'RUNNING_STICKS'
  | 'SCRAMBLE' | 'PHANTOM_BALL' | 'MIRROR' | 'SCREEN_GLITCH' | 'EARTHQUAKE'
  // New Common (12)
  | 'DIM_LIGHT' | 'TINY_MARKER' | 'SLOW_HAND' | 'WOBBLE_CAMERA'
  | 'BLUR_VISION' | 'GRAYSCALE' | 'JITTER_STICKS' | 'PULSE_SIZE'
  | 'STICKY_STICKS' | 'NO_MARKER' | 'HAND_GRAVITY'
  // New Rare (19)
  | 'JUMPY_STICKS' | 'REVERSE_SWIPE' | 'DIZZY_SPIN' | 'SLIPPERY_HAND'
  | 'FREEZE_HAND' | 'BOUNCY_BALL' | 'STICKY_JOYSTICK' | 'MAGNET_STICKS'
  | 'SPINNING_BALL' | 'HEAVY_BALL' | 'SPEED_BALL' | 'SMALL_CATCH'
  | 'NARROW_SWEET' | 'DISAPPEARING_BALL' | 'TUNNEL_VISION'
  | 'ROTATING_FIELD' | 'EXTRA_GHOST' | 'TIME_WARP'
  // New Prismatic (19)
  | 'INVISIBLE_HAND' | 'WALL_MAZE' | 'BLACK_HOLE' | 'SHRINK_FIELD'
  | 'DOUBLE_PICK' | 'MIRROR_STICKS'
  | 'RESET_BAN' | 'SCORE_DRAIN' | 'TRIPLE_BALL'
  | 'ORDERED_PICK' | 'OAN_TU_TI' | 'BOM_NO' | 'MINI_MATH'
  | 'REVERSE_PHASE' | 'DOUBLE_CATCH' | 'MOVING_TARGET';

export type AugmentRarity = 'common' | 'rare' | 'prismatic';

export interface AugmentDefinition {
  id: AugmentId;
  name: string;               // Vietnamese display name
  description: string;         // Vietnamese description
  rarity: AugmentRarity;
}

export interface AugmentInstance {
  id: AugmentId;
  appliedAt: number;           // timestamp
}

export interface BocLoiOffering {
  augments: AugmentDefinition[];  // 3 choices
  rerollsLeft: number;
  deadline: number;               // auto-select timestamp
}

export interface ActiveEffects {
  activeDebuffs: AugmentId[];     // Currently active debuffs this turn
  pendingDebuffs: AugmentId[];    // Queued by opponent, activate on next turn
}
