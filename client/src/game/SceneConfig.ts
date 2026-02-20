import { CANVAS_CONFIG, LANDING_AREA } from '@shared/constants';

export const WORLD = {
  WIDTH: 6,
  DEPTH: 8,

  normalizedToWorld(nx: number, ny: number): { x: number; z: number } {
    return {
      x: (nx - 0.5) * WORLD.WIDTH,
      z: (ny - 0.5) * WORLD.DEPTH,
    };
  },

  BALL_START_Y: 2.4,
  BALL_PEAK_Y: 7.6,

  STICK_AREA: {
    minX: (CANVAS_CONFIG.STICK_AREA.left - 0.5) * 6,
    maxX: (CANVAS_CONFIG.STICK_AREA.right - 0.5) * 6,
    minZ: (CANVAS_CONFIG.STICK_AREA.top - 0.5) * 8,
    maxZ: (CANVAS_CONFIG.STICK_AREA.bottom - 0.5) * 8,
  },

  LANDING_AREA: {
    minX: LANDING_AREA.minX,
    maxX: LANDING_AREA.maxX,
    minZ: LANDING_AREA.minZ,
    maxZ: LANDING_AREA.maxZ,
  },

  HAND_SPEED: 6.0, // World units per second

  STICK_LENGTH: 1.4,
  STICK_RADIUS: 0.04,
  STICK_SEGMENTS: 8,

  BALL_RADIUS: 0.15,
  BALL_SEGMENTS: 32,

  CAMERA_POSITION: [0, 14, 6] as const,
  CAMERA_LOOK_AT: [0, 0, -0.5] as const,
  CAMERA_FOV: 50,
} as const;
