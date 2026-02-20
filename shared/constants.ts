// ============================================================
// ĐÁNH CHUYỀN ONLINE — Game Constants & Configuration
// ============================================================

import type { BanConfig, TimingRating, AugmentDefinition, AugmentRarity, AugmentId } from './types';

// ─── Server Config ───────────────────────────────────────────

export const SERVER_CONFIG = {
  PORT: typeof process !== 'undefined' ? parseInt(process.env?.PORT || '3456') : 3456,
  CORS_ORIGINS: ['http://localhost:5173', 'http://localhost:3456'],
  SESSION_TTL: 2 * 60 * 60 * 1000,         // 2 giờ
  CLEANUP_INTERVAL: 5 * 60 * 1000,          // 5 phút
  MAX_ROOMS: 1000,
  ROOM_CODE_LENGTH: 6,
  ROOM_CODE_CHARS: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', // Bỏ O/0/I/1
  RATE_LIMIT_PER_SEC: 15,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 20,
} as const;

// ─── Timing Config ───────────────────────────────────────────

export const TIMING_CONFIG = {
  RECONNECT_TIMEOUT: 30_000,       // 30s cho reconnect
  AFK_TIMEOUT: 30_000,             // 30s không thao tác → fail
  COUNTDOWN_SECONDS: 3,
  PHASE_TRANSITION_DELAY: 1500,    // 1.5s giữa các phase
  BAN_SUCCESS_DELAY: 2000,         // 2s hiệu ứng thành công
  TURN_SWITCH_DELAY: 2000,         // 2s animation chuyển lượt
  GAME_OVER_DELAY: 3000,           // 3s trước màn kết quả
} as const;

// ─── Scoring Config ──────────────────────────────────────────

export const SCORE_CONFIG = {
  // Timing ratings (ms offset from perfect)
  TIMING_THRESHOLDS: {
    perfect: 50,       // ±50ms
    good: 150,         // ±150ms
    ok: 300,           // ±300ms (catch window dependent)
  } as Record<TimingRating, number>,

  // Điểm cho mỗi rating
  RATING_SCORES: {
    perfect: 100,
    good: 70,
    ok: 40,
    miss: 0,
  } as Record<TimingRating, number>,

  // Combo multiplier thresholds
  COMBO_MULTIPLIERS: [
    { minCombo: 0, multiplier: 1.0 },
    { minCombo: 3, multiplier: 1.2 },
    { minCombo: 5, multiplier: 1.5 },
    { minCombo: 8, multiplier: 1.8 },
    { minCombo: 10, multiplier: 2.0 },
  ],

  // Trọng số điểm mỗi phase
  PHASE_WEIGHTS: {
    toss: 0.25,
    pick: 0.35,
    catch: 0.40,
  },
} as const;

// ─── Catch Distance Config ───────────────────────────────────

export const CATCH_RADIUS = {
  perfect: 0.5,
  good: 0.9,
  ok: 1.4,
  miss: Infinity,
} as const;

// ─── Landing Area Bounds ─────────────────────────────────────
// Tightened so ball always lands within hand's reach
export const LANDING_AREA = {
  minX: -1.2,
  maxX: 1.2,
  minZ: 0.0,
  maxZ: 1.5,
} as const;

// ─── Swipe Config ────────────────────────────────────────────

export const SWIPE_CONFIG = {
  MIN_DISTANCE: 30,    // px minimum swipe distance
  MIN_SPEED: 0.1,      // minimum normalized speed
  MAX_SPEED: 2.0,      // maximum raw speed for normalization
} as const;

// ─── Difficulty Scaling ──────────────────────────────────────

export const DIFFICULTY = {
  // Sweet spot size (% of power bar) — thu nhỏ dần
  SWEET_SPOT: [
    { ban: 1,  min: 25, max: 75 },  // 50% bar
    { ban: 2,  min: 28, max: 72 },  // 44%
    { ban: 3,  min: 30, max: 68 },  // 38%
    { ban: 4,  min: 32, max: 65 },  // 33%
    { ban: 5,  min: 33, max: 62 },  // 29%
    { ban: 6,  min: 35, max: 60 },  // 25%
    { ban: 7,  min: 36, max: 58 },  // 22%
    { ban: 8,  min: 37, max: 56 },  // 19%
    { ban: 9,  min: 38, max: 55 },  // 17%
    { ban: 10, min: 40, max: 55 },  // 15%
  ],

  // Air time (ms) — giảm dần = ít thời gian nhặt que hơn
  AIR_TIME: [
    { ban: 1,  ms: 3500 },
    { ban: 2,  ms: 3200 },
    { ban: 3,  ms: 3000 },
    { ban: 4,  ms: 2800 },
    { ban: 5,  ms: 2600 },
    { ban: 6,  ms: 2400 },
    { ban: 7,  ms: 2200 },
    { ban: 8,  ms: 2000 },
    { ban: 9,  ms: 1800 },
    { ban: 10, ms: 1600 },
  ],

  // Catch window (ms tolerance) — thu hẹp dần
  CATCH_WINDOW: [
    { ban: 1,  ms: 350 },
    { ban: 2,  ms: 320 },
    { ban: 3,  ms: 290 },
    { ban: 4,  ms: 260 },
    { ban: 5,  ms: 230 },
    { ban: 6,  ms: 200 },
    { ban: 7,  ms: 175 },
    { ban: 8,  ms: 150 },
    { ban: 9,  ms: 125 },
    { ban: 10, ms: 100 },
  ],
} as const;

// ─── Ban Names ──────────────────────────────────────────────

const BAN_NAMES = [
  'Bàn Một', 'Bàn Hai', 'Bàn Ba', 'Bàn Bốn', 'Bàn Năm',
  'Bàn Sáu', 'Bàn Bảy', 'Bàn Tám', 'Bàn Chín', 'Bàn Mười',
];

// ─── Helper: Lấy config cho từng bàn ────────────────────────

export function getBanConfig(ban: number): BanConfig {
  const idx = Math.min(ban, 10) - 1;
  const sweetSpot = DIFFICULTY.SWEET_SPOT[idx] || DIFFICULTY.SWEET_SPOT[0];
  const airTime = DIFFICULTY.AIR_TIME[idx] || DIFFICULTY.AIR_TIME[0];
  const catchWindow = DIFFICULTY.CATCH_WINDOW[idx] || DIFFICULTY.CATCH_WINDOW[0];

  const sticksToPickup = ban;
  const cyclesNeeded = Math.ceil(10 / ban);
  const remainder = 10 % ban;

  return {
    ban,
    name: BAN_NAMES[idx] || `Bàn ${ban}`,
    sticksToPickup,
    cyclesNeeded,
    remainderPick: remainder,
    sweetSpotMin: sweetSpot.min,
    sweetSpotMax: sweetSpot.max,
    airTime: airTime.ms,
    catchWindow: catchWindow.ms,
  };
}

// ─── Emoji Set ───────────────────────────────────────────────

export const EMOJI_SET = [
  { type: 'cheer', emoji: '👏', label: 'Tuyệt vời' },
  { type: 'laugh', emoji: '😂', label: 'Haha' },
  { type: 'shock', emoji: '😱', label: 'Ối' },
  { type: 'fire', emoji: '🔥', label: 'Quá đỉnh' },
  { type: 'cry', emoji: '😢', label: 'Buồn' },
  { type: 'heart', emoji: '❤️', label: 'Thương' },
] as const;

// ─── UI Theme ────────────────────────────────────────────────

export const THEME = {
  colors: {
    primary: '#C41E3A',       // Đỏ truyền thống
    primaryDark: '#8B0000',
    secondary: '#DAA520',     // Vàng gold
    secondaryLight: '#FFD700',
    background: '#FFF8F0',    // Kem nhạt
    backgroundDark: '#2D1B0E',// Nâu đất
    surface: '#FFFFFF',
    text: '#2D1B0E',
    textLight: '#8B7355',
    success: '#2E8B57',
    error: '#DC143C',
    warning: '#FF8C00',

    // Game specific
    sweetSpot: '#4CAF50',
    sweetSpotGlow: 'rgba(76, 175, 80, 0.3)',
    powerBar: '#FF6B35',
    powerBarBg: '#E0D5C5',
    stickColor: '#8B6914',    // Màu tre
    stickHighlight: '#FFD700',
    ballColor: '#C41E3A',
    catchZone: 'rgba(76, 175, 80, 0.4)',
  },

  fonts: {
    heading: "'Playfair Display', 'Noto Serif', serif",
    body: "'Inter', 'Noto Sans', sans-serif",
    mono: "'JetBrains Mono', monospace",
    dongdao: "'Dancing Script', 'Noto Serif', cursive",
  },

  // Responsive breakpoints
  breakpoints: {
    mobile: 480,
    tablet: 768,
    desktop: 1024,
  },

  // Touch targets
  touch: {
    minTarget: 44,  // px — minimum tap target
    stickTapRadius: 28,
    buttonHeight: 48,
  },
} as const;

// ─── Canvas Config ───────────────────────────────────────────

export const CANVAS_CONFIG = {
  // Tỷ lệ canvas (responsive, scale theo viewport)
  ASPECT_RATIO: 3 / 4,       // Portrait cho mobile
  MIN_WIDTH: 320,
  MAX_WIDTH: 600,

  // Vùng chơi (% of canvas) — centered, avoids joystick (bottom-right)
  STICK_AREA: {
    top: 0.30,                // Closer to center of camera view
    bottom: 0.65,             // Avoid lower area (joystick zone)
    left: 0.10,
    right: 0.80,              // Avoid right side (joystick)
  },

  BALL_START_Y: 0.40,        // Bóng bắt đầu
  BALL_PEAK_Y: 0.05,         // Bóng bay cao nhất

  // Stick rendering
  STICK: {
    length: 60,               // px (at base resolution)
    width: 4,
    color: '#8B6914',
    highlightColor: '#FFD700',
    shadowBlur: 8,
  },

  BALL: {
    radius: 12,
    color: '#C41E3A',
    trailLength: 8,
  },
} as const;

// ─── Total Bans ──────────────────────────────────────────────

export const TOTAL_BANS = 10;
export const MAX_SPRINT_TURNS = 3;  // Sprint mode: mỗi người 3 lượt

// ─── Augment System (Bốc Lõi) ──────────────────────────────

export const AUGMENT_CONFIG = {
  TRIGGER_BANS: [1, 2, 3, 4, 5, 6, 7, 8, 9],  // Bốc lõi after every bàn (except 10)
  OFFERING_SIZE: 3,                // 3 cards per offering
  REROLLS_PER_OFFERING: 1,        // 1 free reroll
  SELECTION_TIMEOUT: 15_000,       // 15s to choose
  BLINDFOLD_DURATION: 800,         // 800ms sticks hidden
  GHOST_STICK_COUNT: 2,            // 2 ghost sticks added
  WIND_GUST_OFFSET: 0.20,         // 20% landing offset
  SHRINK_SCALE: 0.5,              // SHRINK_STICKS: scale to 50%
  FOG_OPACITY: 0.6,               // FOG: overlay opacity
  FLASH_DURATION: 1000,           // FLASH_BANG: 1s bright flash
  SHAKY_AMPLITUDE: 0.15,          // SHAKY_HAND: shake amount
  RUNNING_SPEED: 0.3,             // RUNNING_STICKS: drift speed
  EARTHQUAKE_INTENSITY: 0.08,     // EARTHQUAKE: camera shake amount
  PHANTOM_COUNT: 2,               // PHANTOM_BALL: 2 fake balls
  // New augment config params
  SLOW_HAND_FACTOR: 0.5,          // SLOW_HAND: joystick speed multiplier
  DIM_OPACITY: 0.4,               // DIM_LIGHT: overlay opacity
  BLUR_AMOUNT: 4,                 // BLUR_VISION: px blur
  HEAVY_BALL_HEIGHT_FACTOR: 0.7,  // HEAVY_BALL: peak height multiplier
  NARROW_SWEET_FACTOR: 0.7,       // NARROW_SWEET: sweet spot shrink
  SMALL_CATCH_FACTOR: 0.7,        // SMALL_CATCH: catch radius shrink
  SPEED_BALL_FACTOR: 0.75,        // SPEED_BALL: air time multiplier
  DOUBLE_PICK_MULTIPLIER: 2,      // DOUBLE_PICK: pick count multiplier
  EXTRA_GHOST_COUNT: 4,           // EXTRA_GHOST: additional ghost sticks
  SCORE_DRAIN_PER_SEC: 5,         // SCORE_DRAIN: points lost per second
  BOM_TIMER: 5000,                // BOM_NO: 5s timer
  FREEZE_DURATION: 1000,          // FREEZE_HAND: 1s freeze intervals
  MINI_MATH_TIMEOUT: 5000,        // MINI_MATH: 5s to answer
  OAN_TU_TI_TIMEOUT: 5000,        // OAN_TU_TI: 5s to choose
  MOVING_TARGET_SPEED: 0.5,       // MOVING_TARGET: target movement speed
  TUNNEL_VISION_RADIUS: 120,      // TUNNEL_VISION: visible radius px
} as const;

export const AUGMENT_DEFINITIONS: AugmentDefinition[] = [
  // Common (4) — Gây khó nhẹ
  {
    id: 'BLINDFOLD',
    name: 'Bịt Mắt',
    description: 'Que đối thủ biến mất 800ms đầu pick phase',
    rarity: 'common',
  },
  {
    id: 'SHRINK_STICKS',
    name: 'Que Tí Hon',
    description: 'Que đối thủ thu nhỏ 50% — khó chạm hơn',
    rarity: 'common',
  },
  {
    id: 'FOG',
    name: 'Sương Mù',
    description: 'Sương mù che tầm nhìn đối thủ suốt lượt',
    rarity: 'common',
  },
  {
    id: 'FLASH_BANG',
    name: 'Lóa Mắt',
    description: 'Chớp trắng 1s đầu catch phase đối thủ',
    rarity: 'common',
  },
  // Rare (5) — Disruption đáng kể
  {
    id: 'GHOST_STICKS',
    name: 'Que Ma',
    description: 'Đối thủ thấy 2 que ảo, chạm vào mất thời gian',
    rarity: 'rare',
  },
  {
    id: 'WIND_GUST',
    name: 'Gió Lừa',
    description: 'Bóng đối thủ rơi lệch 20% so với marker',
    rarity: 'rare',
  },
  {
    id: 'INVERT_CONTROLS',
    name: 'Đảo Tay',
    description: 'Joystick đối thủ bị đảo ngược khi bắt bóng',
    rarity: 'rare',
  },
  {
    id: 'SHAKY_HAND',
    name: 'Tay Run',
    description: 'Tay đối thủ rung lắc ngẫu nhiên khi bắt bóng',
    rarity: 'rare',
  },
  {
    id: 'RUNNING_STICKS',
    name: 'Que Chạy',
    description: 'Que đối thủ trôi dạt chậm khi đang nhặt',
    rarity: 'rare',
  },
  // Prismatic (5) — Thay đổi cục diện
  {
    id: 'SCRAMBLE',
    name: 'Xáo Trộn',
    description: 'Que đối thủ bị xáo trộn vị trí',
    rarity: 'prismatic',
  },
  {
    id: 'PHANTOM_BALL',
    name: 'Bóng Ảo',
    description: '3 bóng bay lên (1 thật + 2 giả), ẩn marker',
    rarity: 'prismatic',
  },
  {
    id: 'MIRROR',
    name: 'Gương Lật',
    description: 'Cảnh 3D đối thủ bị lật ngang hoàn toàn',
    rarity: 'prismatic',
  },
  {
    id: 'SCREEN_GLITCH',
    name: 'Nhiễu Sóng',
    description: 'Màn hình đối thủ méo/nhiễu khi bắt bóng',
    rarity: 'prismatic',
  },
  {
    id: 'EARTHQUAKE',
    name: 'Động Đất',
    description: 'Mặt đất rung, que nhảy, camera lắc',
    rarity: 'prismatic',
  },

  // ═══════════════════════════════════════════════════════════
  // NEW AUGMENTS (50) — Common (12) + Rare (19) + Prismatic (19)
  // ═══════════════════════════════════════════════════════════

  // ─── New Common (12) ─────────────────────────────────────
  {
    id: 'DIM_LIGHT',
    name: 'Tắt Đèn',
    description: 'Màn hình đối thủ tối 40% suốt lượt',
    rarity: 'common',
  },
  {
    id: 'TINY_MARKER',
    name: 'Dấu Bé',
    description: 'Landing marker đối thủ thu nhỏ 50%',
    rarity: 'common',
  },
  {
    id: 'SLOW_HAND',
    name: 'Tay Chậm',
    description: 'Joystick đối thủ di chuyển chậm 50%',
    rarity: 'common',
  },
  {
    id: 'WOBBLE_CAMERA',
    name: 'Chao Đảo',
    description: 'Camera đối thủ lắc nhẹ liên tục',
    rarity: 'common',
  },
  {
    id: 'BLUR_VISION',
    name: 'Mờ Mắt',
    description: 'Màn hình đối thủ bị blur nhẹ suốt lượt',
    rarity: 'common',
  },
  {
    id: 'GRAYSCALE',
    name: 'Trắng Đen',
    description: 'Màn hình đối thủ chuyển sang trắng đen',
    rarity: 'common',
  },
  {
    id: 'JITTER_STICKS',
    name: 'Que Rung',
    description: 'Que đối thủ rung nhẹ tại chỗ suốt lượt',
    rarity: 'common',
  },
  {
    id: 'PULSE_SIZE',
    name: 'Que Nhấp Nháy',
    description: 'Que đối thủ co giãn liên tục, khó chạm',
    rarity: 'common',
  },
  {
    id: 'STICKY_STICKS',
    name: 'Que Dính',
    description: 'Chạm que mất 300ms trước khi nhặt thành công',
    rarity: 'common',
  },
  {
    id: 'NO_MARKER',
    name: 'Ẩn Dấu',
    description: 'Ẩn landing marker đối thủ hoàn toàn',
    rarity: 'common',
  },
  {
    id: 'HAND_GRAVITY',
    name: 'Trọng Lực Tay',
    description: 'Tay đối thủ bị kéo dần về góc dưới',
    rarity: 'common',
  },

  // ─── New Rare (19) ───────────────────────────────────────
  {
    id: 'JUMPY_STICKS',
    name: 'Que Nhảy',
    description: 'Que đối thủ nhảy lên xuống ngẫu nhiên',
    rarity: 'rare',
  },
  {
    id: 'REVERSE_SWIPE',
    name: 'Vuốt Ngược',
    description: 'Đối thủ phải vuốt xuống để tung bóng',
    rarity: 'rare',
  },
  {
    id: 'DIZZY_SPIN',
    name: 'Xoay Vòng',
    description: 'Hướng joystick đối thủ xoay mỗi 2 giây',
    rarity: 'rare',
  },
  {
    id: 'SLIPPERY_HAND',
    name: 'Tay Trơn',
    description: 'Tay đối thủ trượt thêm quán tính khi dừng',
    rarity: 'rare',
  },
  {
    id: 'FREEZE_HAND',
    name: 'Đóng Băng',
    description: 'Tay đối thủ bị đông 1s ngẫu nhiên khi bắt bóng',
    rarity: 'rare',
  },
  {
    id: 'BOUNCY_BALL',
    name: 'Bóng Nảy',
    description: 'Bóng đối thủ nảy 1 lần trước khi dừng',
    rarity: 'rare',
  },
  {
    id: 'STICKY_JOYSTICK',
    name: 'Joystick Dính',
    description: 'Joystick đối thủ không reset về giữa ngay',
    rarity: 'rare',
  },
  {
    id: 'MAGNET_STICKS',
    name: 'Que Nam Châm',
    description: 'Que gần nhau hút lại, khó nhặt riêng',
    rarity: 'rare',
  },
  {
    id: 'SPINNING_BALL',
    name: 'Bóng Xoáy',
    description: 'Bóng đối thủ xoáy trên không, đổi hướng rơi',
    rarity: 'rare',
  },
  {
    id: 'HEAVY_BALL',
    name: 'Bóng Nặng',
    description: 'Bóng đối thủ bay thấp hơn 30%, ít thời gian nhặt',
    rarity: 'rare',
  },
  {
    id: 'SPEED_BALL',
    name: 'Bóng Tốc Độ',
    description: 'Bóng đối thủ bay nhanh hơn 25%',
    rarity: 'rare',
  },
  {
    id: 'SMALL_CATCH',
    name: 'Vùng Bắt Nhỏ',
    description: 'Vùng bắt bóng đối thủ thu nhỏ 30%',
    rarity: 'rare',
  },
  {
    id: 'NARROW_SWEET',
    name: 'Tung Khó',
    description: 'Vùng lực tung bóng đối thủ hẹp 30% — dễ trượt hơn',
    rarity: 'rare',
  },
  {
    id: 'DISAPPEARING_BALL',
    name: 'Bóng Ẩn Hiện',
    description: 'Bóng đối thủ nhấp nháy ẩn hiện khi rơi',
    rarity: 'rare',
  },
  {
    id: 'TUNNEL_VISION',
    name: 'Tầm Nhìn Hẹp',
    description: 'Đối thủ chỉ thấy vùng tròn nhỏ quanh tay',
    rarity: 'rare',
  },
  {
    id: 'ROTATING_FIELD',
    name: 'Sân Xoay',
    description: 'Khu vực que đối thủ xoay chậm liên tục',
    rarity: 'rare',
  },
  {
    id: 'EXTRA_GHOST',
    name: 'Ma Quái',
    description: 'Đối thủ gặp 4 que ảo thay vì 2',
    rarity: 'rare',
  },
  {
    id: 'TIME_WARP',
    name: 'Méo Thời Gian',
    description: 'Tốc độ animation đối thủ thay đổi ngẫu nhiên',
    rarity: 'rare',
  },

  // ─── New Prismatic (19) ──────────────────────────────────
  {
    id: 'INVISIBLE_HAND',
    name: 'Tay Tàng Hình',
    description: 'Tay đối thủ vô hình khi bắt bóng',
    rarity: 'prismatic',
  },
  {
    id: 'WALL_MAZE',
    name: 'Mê Cung',
    description: 'Tường chắn xuất hiện giữa các que đối thủ',
    rarity: 'prismatic',
  },
  {
    id: 'BLACK_HOLE',
    name: 'Hố Đen',
    description: 'Lực hút ở giữa sân kéo que và bóng đối thủ',
    rarity: 'prismatic',
  },
  {
    id: 'SHRINK_FIELD',
    name: 'Thu Nhỏ Sân',
    description: 'Khu vực chơi đối thủ co lại 50%',
    rarity: 'prismatic',
  },
  {
    id: 'DOUBLE_PICK',
    name: 'Nhặt Đôi',
    description: 'Đối thủ phải nhặt gấp đôi số que mỗi cycle',
    rarity: 'prismatic',
  },
  {
    id: 'MIRROR_STICKS',
    name: 'Que Gương',
    description: 'Vị trí que đối thủ bị đảo ngược qua trục',
    rarity: 'prismatic',
  },
  {
    id: 'RESET_BAN',
    name: 'Quay Về',
    description: 'Đối thủ lùi về bàn trước (tệ nhất!)',
    rarity: 'prismatic',
  },
  {
    id: 'SCORE_DRAIN',
    name: 'Hút Điểm',
    description: 'Đối thủ mất 5 điểm/giây trong catch phase',
    rarity: 'prismatic',
  },
  {
    id: 'TRIPLE_BALL',
    name: 'Ba Bóng',
    description: '3 bóng ảo bay lên (1 thật + 2 giả), nâng cấp Bóng Ảo',
    rarity: 'prismatic',
  },
  {
    id: 'ORDERED_PICK',
    name: 'Nhặt Theo Thứ Tự',
    description: 'Đối thủ phải nhặt que theo thứ tự chỉ định',
    rarity: 'prismatic',
  },
  {
    id: 'OAN_TU_TI',
    name: 'Oẳn Tù Tì',
    description: 'Đối thủ phải thắng oẳn tù tì trước khi chơi',
    rarity: 'prismatic',
  },
  {
    id: 'BOM_NO',
    name: 'Bom Nổ',
    description: 'Bom 5s — đối thủ phải tap gỡ, hết giờ mất lượt',
    rarity: 'prismatic',
  },
  {
    id: 'MINI_MATH',
    name: 'Toán Nhanh',
    description: 'Đối thủ giải phép tính 5s, sai thì bị phạt',
    rarity: 'prismatic',
  },
  {
    id: 'REVERSE_PHASE',
    name: 'Đảo Phase',
    description: 'Đối thủ phải bắt bóng trước, nhặt que sau',
    rarity: 'prismatic',
  },
  {
    id: 'DOUBLE_CATCH',
    name: 'Bắt Đôi',
    description: 'Bóng đối thủ nảy lên, phải bắt 2 lần',
    rarity: 'prismatic',
  },
  {
    id: 'MOVING_TARGET',
    name: 'Mục Tiêu Di Động',
    description: 'Điểm rơi bóng đối thủ di chuyển liên tục',
    rarity: 'prismatic',
  },
];

export const RARITY_WEIGHTS: Record<string, Record<AugmentRarity, number>> = {
  // Normal pool
  normal: { common: 50, rare: 35, prismatic: 15 },
  // Trailing by 2+ bans
  trailing: { common: 15, rare: 45, prismatic: 40 },
  // Leading player
  leading: { common: 70, rare: 25, prismatic: 5 },
};

export const RUBBER_BAND_CONFIG = {
  TRAILING_THRESHOLD: 2,          // Bans behind to get stronger pool
  GUARANTEED_PRISMATIC_THRESHOLD: 4, // Bans behind for guaranteed prismatic
} as const;
