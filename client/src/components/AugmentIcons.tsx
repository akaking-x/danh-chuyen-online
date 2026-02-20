import React from 'react';
import type { AugmentId } from '@shared/types';

const iconStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  height: '100%',
};

export const AUGMENT_ICONS: Record<AugmentId, React.ReactElement> = {
  // Common (4)
  BLINDFOLD: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Eye with diagonal slash */}
      <ellipse cx="20" cy="20" rx="12" ry="8" fill="none" stroke="#555" strokeWidth="2.5"/>
      <circle cx="20" cy="20" r="4" fill="#555"/>
      <line x1="8" y1="32" x2="32" y2="8" stroke="#C41E3A" strokeWidth="3" strokeLinecap="round"/>
    </svg>
  ),

  SHRINK_STICKS: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Small stick with inward arrows */}
      <rect x="12" y="18" width="16" height="4" rx="2" fill="#B8860B"/>
      <polyline points="8,14 12,20 8,26" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <polyline points="32,14 28,20 32,26" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  FOG: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Cloud/fog layers */}
      <path d="M8 22 Q12 18 16 22 Q20 18 24 22 Q28 18 32 22" fill="none" stroke="#8899AA" strokeWidth="2.5" strokeLinecap="round"/>
      <path d="M6 28 Q10 24 14 28 Q18 24 22 28 Q26 24 30 28 Q34 24 36 28" fill="none" stroke="#99AABB" strokeWidth="2" strokeLinecap="round"/>
      <path d="M10 16 Q14 12 18 16 Q22 12 26 16 Q30 12 34 16" fill="none" stroke="#AABBCC" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),

  FLASH_BANG: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Lightning bolt / flash */}
      <polygon points="22,4 14,20 20,20 16,36 30,18 23,18 28,4" fill="#FFD700" stroke="#DAA520" strokeWidth="1"/>
      <circle cx="20" cy="20" r="16" fill="none" stroke="#FFD700" strokeWidth="1" opacity="0.4"/>
    </svg>
  ),

  // Rare (5)
  GHOST_STICKS: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Transparent stick with question mark */}
      <rect x="8" y="18" width="24" height="4" rx="2" fill="#B8860B" opacity="0.35"/>
      <rect x="8" y="18" width="24" height="4" rx="2" fill="none" stroke="#B8860B" strokeWidth="1" strokeDasharray="3 2"/>
      <text x="20" y="15" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#8B7355">?</text>
    </svg>
  ),

  WIND_GUST: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Swirl wind */}
      <path d="M6 16 Q14 12 22 16 Q28 19 32 14 Q34 12 36 14" fill="none" stroke="#6699BB" strokeWidth="2.5" strokeLinecap="round"/>
      <path d="M4 22 Q10 18 18 22 Q24 25 30 20 Q33 18 36 20" fill="none" stroke="#5588AA" strokeWidth="2" strokeLinecap="round"/>
      <path d="M8 28 Q14 24 20 28 Q26 31 32 26" fill="none" stroke="#7799BB" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),

  INVERT_CONTROLS: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Crossed arrows (reversed directions) */}
      <line x1="10" y1="20" x2="30" y2="20" stroke="#555" strokeWidth="2"/>
      <polyline points="14,16 10,20 14,24" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      <line x1="20" y1="10" x2="20" y2="30" stroke="#555" strokeWidth="2"/>
      <polyline points="16,26 20,30 24,26" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      {/* X mark for "reversed" */}
      <circle cx="20" cy="20" r="14" fill="none" stroke="#C41E3A" strokeWidth="1.5" opacity="0.5"/>
    </svg>
  ),

  SHAKY_HAND: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Hand outline with shake lines */}
      <path d="M16 30 L16 18 Q16 14 20 14 Q24 14 24 18 L24 22 L26 18 Q27 16 28 18 L26 24 L24 30 Z" fill="none" stroke="#555" strokeWidth="2" strokeLinejoin="round"/>
      {/* Shake lines */}
      <line x1="8" y1="14" x2="12" y2="16" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <line x1="6" y1="20" x2="11" y2="20" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <line x1="8" y1="26" x2="12" y2="24" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <line x1="30" y1="12" x2="34" y2="10" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="31" y1="18" x2="35" y2="18" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),

  RUNNING_STICKS: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Stick with tiny legs running */}
      <rect x="10" y="14" width="20" height="3.5" rx="1.5" fill="#B8860B"/>
      {/* Legs */}
      <line x1="16" y1="17.5" x2="13" y2="26" stroke="#8B6914" strokeWidth="2" strokeLinecap="round"/>
      <line x1="24" y1="17.5" x2="28" y2="25" stroke="#8B6914" strokeWidth="2" strokeLinecap="round"/>
      {/* Feet */}
      <line x1="13" y1="26" x2="10" y2="26" stroke="#8B6914" strokeWidth="2" strokeLinecap="round"/>
      <line x1="28" y1="25" x2="31" y2="25" stroke="#8B6914" strokeWidth="2" strokeLinecap="round"/>
      {/* Speed lines */}
      <line x1="4" y1="14" x2="8" y2="14" stroke="#999" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="2" y1="18" x2="7" y2="18" stroke="#999" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="4" y1="22" x2="8" y2="22" stroke="#999" strokeWidth="1" strokeLinecap="round"/>
    </svg>
  ),

  // Prismatic (5)
  SCRAMBLE: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Crossed arrows in circle (shuffle) */}
      <path d="M10 14 L22 14 L18 10" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M30 26 L18 26 L22 30" fill="none" stroke="#DAA520" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      <line x1="10" y1="26" x2="30" y2="14" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <line x1="10" y1="14" x2="30" y2="26" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),

  PHANTOM_BALL: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* 3 balls: 1 solid, 2 ghostly */}
      <circle cx="20" cy="22" r="6" fill="#C41E3A"/>
      <circle cx="11" cy="16" r="5" fill="#C41E3A" opacity="0.3" strokeDasharray="2 2" stroke="#C41E3A" strokeWidth="1"/>
      <circle cx="29" cy="16" r="5" fill="#C41E3A" opacity="0.3" strokeDasharray="2 2" stroke="#C41E3A" strokeWidth="1"/>
      <text x="11" y="19" textAnchor="middle" fontSize="7" fill="#fff" opacity="0.6">?</text>
      <text x="29" y="19" textAnchor="middle" fontSize="7" fill="#fff" opacity="0.6">?</text>
    </svg>
  ),

  MIRROR: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Mirror / flip */}
      <rect x="14" y="6" width="12" height="28" rx="2" fill="none" stroke="#6699CC" strokeWidth="2"/>
      <rect x="16" y="8" width="8" height="18" rx="1" fill="#B8D4E8" opacity="0.5"/>
      {/* Reflection arrows */}
      <polyline points="8,16 12,20 8,24" fill="none" stroke="#DAA520" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <polyline points="32,16 28,20 32,24" fill="none" stroke="#DAA520" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  SCREEN_GLITCH: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Glitchy screen */}
      <rect x="8" y="8" width="24" height="20" rx="2" fill="none" stroke="#555" strokeWidth="2"/>
      {/* Glitch lines */}
      <rect x="8" y="14" width="24" height="3" fill="#C41E3A" opacity="0.4"/>
      <rect x="12" y="20" width="16" height="2" fill="#00AAFF" opacity="0.4"/>
      {/* Offset pieces */}
      <rect x="10" y="10" width="8" height="4" fill="#555" opacity="0.3" transform="translate(2, 0)"/>
      <rect x="22" y="18" width="6" height="3" fill="#555" opacity="0.3" transform="translate(-1, 1)"/>
      {/* Stand */}
      <line x1="20" y1="28" x2="20" y2="32" stroke="#555" strokeWidth="2"/>
      <line x1="14" y1="32" x2="26" y2="32" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),

  EARTHQUAKE: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Cracked ground with shake */}
      <path d="M4 26 L12 26 L16 22 L20 28 L24 20 L28 26 L36 26" fill="none" stroke="#8B4513" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
      {/* Ground line */}
      <line x1="2" y1="30" x2="38" y2="30" stroke="#A0826D" strokeWidth="2"/>
      {/* Shake indicators */}
      <path d="M8 12 L10 8 L12 14 L14 10" fill="none" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M26 10 L28 6 L30 12 L32 8" fill="none" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  // ─── New Common (12) ───

  DIM_LIGHT: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Half-sun with dark overlay */}
      <path d="M20 10 A10 10 0 0 1 20 30" fill="#FFD700" stroke="#DAA520" strokeWidth="2"/>
      <path d="M20 10 A10 10 0 0 0 20 30" fill="#555" stroke="#555" strokeWidth="2"/>
      <line x1="20" y1="4" x2="20" y2="8" stroke="#DAA520" strokeWidth="2" strokeLinecap="round"/>
      <line x1="30" y1="20" x2="34" y2="20" stroke="#DAA520" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),

  TINY_MARKER: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Small crosshair/target */}
      <circle cx="20" cy="20" r="4" fill="none" stroke="#C41E3A" strokeWidth="2"/>
      <line x1="20" y1="12" x2="20" y2="16" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <line x1="20" y1="24" x2="20" y2="28" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <line x1="12" y1="20" x2="16" y2="20" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <line x1="24" y1="20" x2="28" y2="20" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),

  SLOW_HAND: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Hand with slow-motion lines */}
      <path d="M16 30 L16 18 Q16 14 20 14 Q24 14 24 18 L24 30 Z" fill="none" stroke="#555" strokeWidth="2" strokeLinejoin="round"/>
      <line x1="6" y1="16" x2="12" y2="16" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="6" y1="20" x2="12" y2="20" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="6" y1="24" x2="12" y2="24" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),

  WOBBLE_CAMERA: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Tilted frame */}
      <rect x="8" y="10" width="24" height="20" rx="2" fill="none" stroke="#555" strokeWidth="2" transform="rotate(8, 20, 20)"/>
      <circle cx="20" cy="20" r="5" fill="none" stroke="#C41E3A" strokeWidth="2"/>
      <circle cx="20" cy="20" r="1.5" fill="#C41E3A"/>
    </svg>
  ),

  BLUR_VISION: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Blurred eye */}
      <ellipse cx="20" cy="20" rx="12" ry="8" fill="none" stroke="#555" strokeWidth="2" opacity="0.5"/>
      <ellipse cx="20" cy="20" rx="12" ry="8" fill="none" stroke="#555" strokeWidth="2" strokeDasharray="3 2"/>
      <circle cx="20" cy="20" r="4" fill="#555" opacity="0.4"/>
    </svg>
  ),

  GRAYSCALE: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Desaturated palette */}
      <circle cx="14" cy="16" r="5" fill="#999" stroke="#555" strokeWidth="1.5"/>
      <circle cx="26" cy="16" r="5" fill="#666" stroke="#555" strokeWidth="1.5"/>
      <circle cx="14" cy="28" r="5" fill="#BBB" stroke="#555" strokeWidth="1.5"/>
      <circle cx="26" cy="28" r="5" fill="#444" stroke="#555" strokeWidth="1.5"/>
    </svg>
  ),

  JITTER_STICKS: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Vibrating stick */}
      <rect x="10" y="18" width="20" height="4" rx="2" fill="#B8860B"/>
      <rect x="10" y="18" width="20" height="4" rx="2" fill="none" stroke="#C41E3A" strokeWidth="1" strokeDasharray="2 2" transform="translate(-2, -3)"/>
      <rect x="10" y="18" width="20" height="4" rx="2" fill="none" stroke="#C41E3A" strokeWidth="1" strokeDasharray="2 2" transform="translate(2, 3)"/>
    </svg>
  ),

  PULSE_SIZE: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Stick with expand/contract arrows */}
      <rect x="12" y="18" width="16" height="4" rx="2" fill="#B8860B"/>
      <polyline points="8,16 6,20 8,24" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <polyline points="32,16 34,20 32,24" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  STICKY_STICKS: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Stick with glue drops */}
      <rect x="10" y="16" width="20" height="4" rx="2" fill="#B8860B"/>
      <circle cx="15" cy="24" r="2.5" fill="#88CC44" opacity="0.7"/>
      <circle cx="22" cy="25" r="2" fill="#88CC44" opacity="0.7"/>
      <circle cx="28" cy="23" r="3" fill="#88CC44" opacity="0.7"/>
    </svg>
  ),

  NO_MARKER: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Crossed-out target */}
      <circle cx="20" cy="20" r="8" fill="none" stroke="#555" strokeWidth="2"/>
      <circle cx="20" cy="20" r="3" fill="none" stroke="#555" strokeWidth="1.5"/>
      <line x1="10" y1="30" x2="30" y2="10" stroke="#C41E3A" strokeWidth="3" strokeLinecap="round"/>
    </svg>
  ),

  HAND_GRAVITY: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Hand with downward arrow */}
      <path d="M16 26 L16 16 Q16 12 20 12 Q24 12 24 16 L24 26 Z" fill="none" stroke="#555" strokeWidth="2" strokeLinejoin="round"/>
      <line x1="20" y1="28" x2="20" y2="36" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round"/>
      <polyline points="16,33 20,37 24,33" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  // ─── New Rare (19) ───

  JUMPY_STICKS: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Stick bouncing up */}
      <rect x="10" y="14" width="20" height="4" rx="2" fill="#B8860B"/>
      <polyline points="16,28 20,22 24,28" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <line x1="20" y1="22" x2="20" y2="20" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="17,12 20,8 23,12" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  REVERSE_SWIPE: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Upside-down swipe arrow */}
      <line x1="20" y1="8" x2="20" y2="32" stroke="#555" strokeWidth="2.5" strokeLinecap="round"/>
      <polyline points="14,14 20,8 26,14" fill="none" stroke="#555" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      <polyline points="14,26 20,32 26,26" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  DIZZY_SPIN: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Spiral/dizzy swirl */}
      <path d="M20 20 Q20 14 26 14 Q32 14 32 20 Q32 28 22 28 Q12 28 12 18 Q12 8 24 8" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round"/>
      <circle cx="20" cy="20" r="2" fill="#555"/>
    </svg>
  ),

  SLIPPERY_HAND: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Hand on ice */}
      <path d="M16 28 L16 16 Q16 12 20 12 Q24 12 24 16 L24 28 Z" fill="none" stroke="#555" strokeWidth="2" strokeLinejoin="round"/>
      <path d="M10 32 Q20 30 30 32" fill="none" stroke="#6699CC" strokeWidth="2" strokeLinecap="round"/>
      <line x1="12" y1="35" x2="14" y2="33" stroke="#6699CC" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="26" y1="35" x2="28" y2="33" stroke="#6699CC" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),

  FREEZE_HAND: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Frozen hand / snowflake */}
      <path d="M16 30 L16 18 Q16 14 20 14 Q24 14 24 18 L24 30 Z" fill="none" stroke="#6699CC" strokeWidth="2" strokeLinejoin="round"/>
      <line x1="30" y1="8" x2="30" y2="20" stroke="#6699CC" strokeWidth="2" strokeLinecap="round"/>
      <line x1="24" y1="14" x2="36" y2="14" stroke="#6699CC" strokeWidth="2" strokeLinecap="round"/>
      <line x1="25" y1="10" x2="35" y2="18" stroke="#6699CC" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="25" y1="18" x2="35" y2="10" stroke="#6699CC" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),

  BOUNCY_BALL: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Ball with bounce arc */}
      <circle cx="28" cy="14" r="5" fill="#C41E3A"/>
      <path d="M8 30 Q12 10 20 24 Q26 30 28 20" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 2"/>
      <line x1="6" y1="32" x2="34" y2="32" stroke="#555" strokeWidth="1.5"/>
    </svg>
  ),

  STICKY_JOYSTICK: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Joystick with glue */}
      <circle cx="20" cy="28" r="8" fill="none" stroke="#555" strokeWidth="2"/>
      <line x1="20" y1="20" x2="20" y2="12" stroke="#555" strokeWidth="3" strokeLinecap="round"/>
      <circle cx="20" cy="10" r="3" fill="#555"/>
      <circle cx="14" cy="24" r="2" fill="#88CC44" opacity="0.7"/>
      <circle cx="26" cy="26" r="2.5" fill="#88CC44" opacity="0.7"/>
    </svg>
  ),

  MAGNET_STICKS: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Magnet pulling sticks */}
      <path d="M10 10 L10 22 Q10 30 20 30 Q30 30 30 22 L30 10" fill="none" stroke="#C41E3A" strokeWidth="3" strokeLinecap="round"/>
      <line x1="10" y1="10" x2="10" y2="14" stroke="#555" strokeWidth="5" strokeLinecap="round"/>
      <line x1="30" y1="10" x2="30" y2="14" stroke="#555" strokeWidth="5" strokeLinecap="round"/>
      <rect x="16" y="24" width="8" height="2.5" rx="1" fill="#B8860B"/>
    </svg>
  ),

  SPINNING_BALL: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Ball with rotation arrow */}
      <circle cx="20" cy="20" r="8" fill="#C41E3A"/>
      <path d="M12 10 A14 14 0 0 1 32 16" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="30,10 32,16 26,16" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  HEAVY_BALL: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Ball with weight */}
      <circle cx="20" cy="16" r="7" fill="#C41E3A"/>
      <line x1="20" y1="23" x2="20" y2="30" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <rect x="14" y="30" width="12" height="5" rx="1" fill="#555"/>
      <text x="20" y="34" textAnchor="middle" fontSize="6" fill="#fff" fontWeight="bold">KG</text>
    </svg>
  ),

  SPEED_BALL: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Ball with speed lines */}
      <circle cx="24" cy="20" r="7" fill="#C41E3A"/>
      <line x1="4" y1="14" x2="14" y2="14" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <line x1="2" y1="20" x2="14" y2="20" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <line x1="4" y1="26" x2="14" y2="26" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),

  SMALL_CATCH: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Small circle catch area */}
      <circle cx="20" cy="20" r="14" fill="none" stroke="#555" strokeWidth="1.5" strokeDasharray="3 2"/>
      <circle cx="20" cy="20" r="5" fill="none" stroke="#C41E3A" strokeWidth="2.5"/>
      <polyline points="14,14 16,16" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="26,14 24,16" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),

  NARROW_SWEET: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Thin bar / narrow sweet spot */}
      <rect x="6" y="16" width="28" height="8" rx="2" fill="none" stroke="#555" strokeWidth="2"/>
      <rect x="17" y="16" width="6" height="8" rx="1" fill="#C41E3A" opacity="0.6"/>
      <polyline points="15,12 17,16" fill="none" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
      <polyline points="25,12 23,16" fill="none" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),

  DISAPPEARING_BALL: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Semi-transparent ball */}
      <circle cx="20" cy="20" r="8" fill="#C41E3A" opacity="0.3"/>
      <circle cx="20" cy="20" r="8" fill="none" stroke="#C41E3A" strokeWidth="2" strokeDasharray="4 3"/>
      <line x1="14" y1="14" x2="26" y2="26" stroke="#555" strokeWidth="1.5" strokeLinecap="round" opacity="0.5"/>
    </svg>
  ),

  TUNNEL_VISION: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Circle vignette */}
      <rect x="2" y="2" width="36" height="36" rx="4" fill="#555" opacity="0.6"/>
      <circle cx="20" cy="20" r="10" fill="#fff" opacity="0.3"/>
      <circle cx="20" cy="20" r="6" fill="#fff" opacity="0.3"/>
    </svg>
  ),

  ROTATING_FIELD: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Rotating arrows around sticks */}
      <rect x="14" y="18" width="12" height="4" rx="2" fill="#B8860B"/>
      <path d="M8 12 A14 14 0 0 1 32 12" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="30,8 32,12 28,14" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M32 28 A14 14 0 0 1 8 28" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="10,32 8,28 12,26" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  EXTRA_GHOST: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Multiple ghost sticks */}
      <rect x="8" y="12" width="24" height="3" rx="1.5" fill="#B8860B" opacity="0.25"/>
      <rect x="8" y="18" width="24" height="3" rx="1.5" fill="#B8860B" opacity="0.25"/>
      <rect x="8" y="24" width="24" height="3" rx="1.5" fill="#B8860B" opacity="0.25"/>
      <text x="20" y="36" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#555">x3</text>
    </svg>
  ),

  TIME_WARP: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Clock with wavy hands */}
      <circle cx="20" cy="20" r="12" fill="none" stroke="#555" strokeWidth="2"/>
      <path d="M20 20 Q18 14 20 10" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <path d="M20 20 Q24 18 26 16" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="20" cy="20" r="1.5" fill="#555"/>
    </svg>
  ),

  // ─── New Prismatic (19) ───

  INVISIBLE_HAND: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Dotted hand outline */}
      <path d="M16 30 L16 18 Q16 14 20 14 Q24 14 24 18 L24 30 Z" fill="none" stroke="#555" strokeWidth="2" strokeDasharray="3 3" strokeLinejoin="round"/>
      <circle cx="20" cy="22" r="1.5" fill="#555" opacity="0.4"/>
    </svg>
  ),

  WALL_MAZE: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Maze walls */}
      <rect x="6" y="6" width="28" height="28" fill="none" stroke="#555" strokeWidth="2"/>
      <line x1="6" y1="14" x2="22" y2="14" stroke="#555" strokeWidth="2"/>
      <line x1="14" y1="14" x2="14" y2="22" stroke="#555" strokeWidth="2"/>
      <line x1="22" y1="22" x2="34" y2="22" stroke="#555" strokeWidth="2"/>
      <line x1="22" y1="22" x2="22" y2="34" stroke="#555" strokeWidth="2"/>
    </svg>
  ),

  BLACK_HOLE: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Spiral vortex */}
      <path d="M20 20 Q14 14 20 10 Q28 8 30 16 Q32 26 22 28 Q12 30 10 20 Q8 10 18 8" fill="none" stroke="#555" strokeWidth="2.5" strokeLinecap="round"/>
      <circle cx="20" cy="20" r="3" fill="#333"/>
    </svg>
  ),

  SHRINK_FIELD: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Field with inward arrows */}
      <rect x="10" y="10" width="20" height="20" fill="none" stroke="#555" strokeWidth="2"/>
      <polyline points="4,12 10,16" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="4,28 10,24" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="36,12 30,16" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="36,28 30,24" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),

  DOUBLE_PICK: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* 2x with sticks */}
      <rect x="6" y="20" width="14" height="3" rx="1.5" fill="#B8860B"/>
      <rect x="6" y="26" width="14" height="3" rx="1.5" fill="#B8860B"/>
      <text x="30" y="24" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#C41E3A">2x</text>
    </svg>
  ),

  MIRROR_STICKS: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Reflected sticks */}
      <line x1="20" y1="6" x2="20" y2="34" stroke="#6699CC" strokeWidth="1.5" strokeDasharray="3 2"/>
      <rect x="6" y="16" width="10" height="3" rx="1.5" fill="#B8860B"/>
      <rect x="6" y="22" width="10" height="3" rx="1.5" fill="#B8860B"/>
      <rect x="24" y="16" width="10" height="3" rx="1.5" fill="#B8860B" opacity="0.4"/>
      <rect x="24" y="22" width="10" height="3" rx="1.5" fill="#B8860B" opacity="0.4"/>
    </svg>
  ),

  RESET_BAN: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Backward arrow */}
      <path d="M28 14 A10 10 0 1 1 14 28" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round"/>
      <polyline points="18,24 14,28 18,32" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  SCORE_DRAIN: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Draining score */}
      <text x="20" y="18" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#555">-</text>
      <line x1="14" y1="22" x2="26" y2="22" stroke="#555" strokeWidth="2"/>
      <polyline points="17,26 20,32 23,26" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <line x1="20" y1="26" x2="20" y2="36" stroke="#C41E3A" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),

  TRIPLE_BALL: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* 3 balls */}
      <circle cx="12" cy="24" r="5" fill="#C41E3A"/>
      <circle cx="20" cy="14" r="5" fill="#C41E3A"/>
      <circle cx="28" cy="24" r="5" fill="#C41E3A"/>
    </svg>
  ),

  ORDERED_PICK: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Numbered sticks 1-2-3 */}
      <rect x="4" y="10" width="8" height="3" rx="1.5" fill="#B8860B"/>
      <text x="8" y="22" textAnchor="middle" fontSize="8" fill="#555" fontWeight="bold">1</text>
      <rect x="16" y="10" width="8" height="3" rx="1.5" fill="#B8860B"/>
      <text x="20" y="22" textAnchor="middle" fontSize="8" fill="#555" fontWeight="bold">2</text>
      <rect x="28" y="10" width="8" height="3" rx="1.5" fill="#B8860B"/>
      <text x="32" y="22" textAnchor="middle" fontSize="8" fill="#555" fontWeight="bold">3</text>
    </svg>
  ),

  OAN_TU_TI: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Rock-paper-scissors */}
      <circle cx="12" cy="14" r="6" fill="none" stroke="#555" strokeWidth="2"/>
      <rect x="22" y="8" width="12" height="12" rx="1" fill="none" stroke="#555" strokeWidth="2"/>
      <path d="M12 26 L8 36 L12 34 L16 36 Z" fill="none" stroke="#C41E3A" strokeWidth="2" strokeLinejoin="round"/>
    </svg>
  ),

  BOM_NO: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Bomb with fuse */}
      <circle cx="20" cy="24" r="10" fill="#333" stroke="#555" strokeWidth="2"/>
      <path d="M24 14 Q26 8 30 6" fill="none" stroke="#B8860B" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="31" cy="5" r="2.5" fill="#FFD700" opacity="0.8"/>
      <circle cx="31" cy="5" r="1" fill="#C41E3A"/>
    </svg>
  ),

  MINI_MATH: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Math equation */}
      <text x="8" y="24" fontSize="14" fill="#555" fontWeight="bold">2</text>
      <text x="16" y="24" fontSize="14" fill="#C41E3A" fontWeight="bold">+</text>
      <text x="24" y="24" fontSize="14" fill="#555" fontWeight="bold">?</text>
      <text x="32" y="24" fontSize="14" fill="#555" fontWeight="bold">=</text>
    </svg>
  ),

  REVERSE_PHASE: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Reversed arrows */}
      <line x1="10" y1="14" x2="30" y2="14" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="14,10 10,14 14,18" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      <line x1="10" y1="26" x2="30" y2="26" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="26,22 30,26 26,30" fill="none" stroke="#C41E3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),

  DOUBLE_CATCH: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Ball bouncing twice */}
      <circle cx="10" cy="12" r="4" fill="#C41E3A"/>
      <path d="M10 16 Q14 28 20 20" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 2"/>
      <circle cx="20" cy="20" r="4" fill="#C41E3A" opacity="0.5"/>
      <path d="M20 24 Q26 34 32 26" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 2"/>
      <line x1="4" y1="34" x2="36" y2="34" stroke="#555" strokeWidth="1.5"/>
    </svg>
  ),

  MOVING_TARGET: (
    <svg viewBox="0 0 40 40" style={iconStyle}>
      {/* Moving crosshair */}
      <circle cx="22" cy="18" r="7" fill="none" stroke="#C41E3A" strokeWidth="2"/>
      <line x1="22" y1="8" x2="22" y2="14" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="22" y1="22" x2="22" y2="28" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="12" y1="18" x2="18" y2="18" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="26" y1="18" x2="32" y2="18" stroke="#C41E3A" strokeWidth="1.5" strokeLinecap="round"/>
      <polyline points="8,28 14,26" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
      <polyline points="30,30 34,32" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  ),
};

interface AugmentIconProps {
  id: AugmentId;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

export function AugmentIcon({ id, size = 40, className, style }: AugmentIconProps) {
  const icon = AUGMENT_ICONS[id];
  if (!icon) return null;
  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        width: size,
        height: size,
        flexShrink: 0,
        ...style,
      }}
    >
      {icon}
    </span>
  );
}
