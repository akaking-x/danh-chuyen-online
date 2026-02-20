// ============================================================
// ĐÁNH CHUYỀN ONLINE — Socket Event Definitions
// Tất cả event names dùng chung giữa Client ↔ Server
// ============================================================

// ─── Client → Server ─────────────────────────────────────────

export const CLIENT_EVENTS = {
  // Matchmaking
  QUICK_MATCH: 'quick_match',
  CANCEL_MATCH: 'cancel_match',
  CREATE_ROOM: 'create_room',
  JOIN_ROOM: 'join_room',
  LEAVE_ROOM: 'leave_room',
  PLAYER_READY: 'player_ready',
  PLAYER_UNREADY: 'player_unready',

  // Gameplay actions
  TOSS_SWIPE: 'toss_swipe',          // { swipeSpeed: number } (0-1 normalized)
  PICK_STICK: 'pick_stick',          // { stickIndex: number }
  CATCH_POSITION: 'catch_position',  // { handX: number; handZ: number }

  // Hand tracking (for spectating)
  HAND_MOVE: 'hand_move',            // { x: number; z: number }

  // Social
  EMOJI: 'emoji',                    // { type: string }

  // Reconnect
  RECONNECT_GAME: 'reconnect_game',  // { token: string }

  // Augment (Bốc Lõi)
  BOC_LOI_SELECT: 'boc_loi_select',     // { augmentId: AugmentId }
  BOC_LOI_REROLL: 'boc_loi_reroll',     // {}

  // Mini-game events (client → server)
  OAN_TU_TI_CHOICE: 'oan_tu_ti_choice',       // { choice: 'keo' | 'bua' | 'bao' }
  BOM_TAP: 'bom_tap',                          // {}
  MINI_MATH_ANSWER: 'mini_math_answer',        // { answer: number }
  ORDERED_PICK_ATTEMPT: 'ordered_pick_attempt', // { stickIndex: number }

  // De-buff cleanse
  CLEANSE_DEBUFF: 'cleanse_debuff',      // { augmentId: AugmentId }

  // Single player
  SINGLE_PLAYER_START: 'single_player_start',  // {}

  // Sandbox
  SANDBOX_START: 'sandbox_start',                        // {}
  SANDBOX_TOGGLE_AUGMENT: 'sandbox_toggle_augment',      // { augmentId: AugmentId }

  // Surrender
  SURRENDER: 'surrender',               // {}

  // Voice chat signaling
  VOICE_OFFER: 'voice_offer',           // { sdp: RTCSessionDescription }
  VOICE_ANSWER: 'voice_answer',         // { sdp: RTCSessionDescription }
  VOICE_ICE: 'voice_ice',              // { candidate: RTCIceCandidate }
} as const;

// ─── Server → Client ─────────────────────────────────────────

export const SERVER_EVENTS = {
  // Connection
  CONNECTED: 'connected',                    // { playerId }
  ERROR: 'error',                            // { message, code }

  // Matchmaking
  WAITING_MATCH: 'waiting_match',            // {}
  MATCH_FOUND: 'match_found',               // { roomId, opponent }
  MATCH_CANCELLED: 'match_cancelled',        // {}
  ROOM_CREATED: 'room_created',             // { roomId, code }
  PLAYER_JOINED: 'player_joined',           // { player: PlayerPublic }
  PLAYER_LEFT: 'player_left',              // { playerId }
  PLAYER_READY_UPDATE: 'player_ready_update', // { playerId, ready }

  // Game lifecycle
  GAME_COUNTDOWN: 'game_countdown',          // { seconds }
  GAME_START: 'game_start',                 // { gameState }
  GAME_STATE_SYNC: 'game_state_sync',       // { gameState } (reconnect)
  GAME_OVER: 'game_over',                   // { result: GameResult }

  // Phase transitions
  PHASE_TOSS: 'phase_toss',                 // { banConfig, sweetSpot, playerId }
  PHASE_PICK: 'phase_pick',                 // { sticks, required, timeLimit }
  PHASE_CATCH: 'phase_catch',               // { catchWindow, ballState, landingTarget, catchRadius }
  PHASE_BAN_SUCCESS: 'phase_ban_success',   // { ban, score, nextBan }
  CYCLE_COMPLETE: 'cycle_complete',         // { cycle, totalCycles, sticksRemaining }
  PHASE_TURN_FAIL: 'phase_turn_fail',       // { reason, failedAt }
  PHASE_TURN_SWITCH: 'phase_turn_switch',   // { nextPlayerId }

  // Action results
  TOSS_RESULT: 'toss_result',               // { result: TossResult }
  PICK_UPDATE: 'pick_update',               // { result: PickResult }
  CATCH_RESULT: 'catch_result',             // { result: CatchResult }

  // Score
  SCORE_UPDATE: 'score_update',             // { scores: Record<string, PlayerGameState> }

  // Hand tracking (spectating)
  OPPONENT_HAND_MOVE: 'opponent_hand_move', // { x: number; z: number }

  // Social
  OPPONENT_EMOJI: 'opponent_emoji',         // { type, fromPlayerId }

  // Connection
  OPPONENT_DISCONNECTED: 'opponent_disconnected',   // { reconnectTimeout }
  OPPONENT_RECONNECTED: 'opponent_reconnected',     // {}

  // Augment (Bốc Lõi)
  PHASE_BOC_LOI: 'phase_boc_loi',                         // { offering, playerId }
  BOC_LOI_RESULT: 'boc_loi_result',                        // { augment, playerId }
  BOC_LOI_REROLL_RESULT: 'boc_loi_reroll_result',          // { offering }
  AUGMENT_APPLIED: 'augment_applied',                      // { augmentId, playerId }
  DEBUFF_ACTIVE: 'debuff_active',                          // { playerId, debuffs }
  BLINDFOLD_LIFT: 'blindfold_lift',                        // { playerId }
  OPPONENT_CHOOSING_AUGMENT: 'opponent_choosing_augment',  // { playerId }
  STICKS_SCRAMBLED: 'sticks_scrambled',                    // { sticks }
  PHANTOM_REVEAL: 'phantom_reveal',                        // { playerId } — reveal which ball was real
  CLEANSE_RESULT: 'cleanse_result',                        // { playerId, removedDebuff, chargesLeft }

  // Mini-game events (server → client)
  OAN_TU_TI_START: 'oan_tu_ti_start',                    // { timeout } — sent to both players
  OAN_TU_TI_OPPONENT_CHOSEN: 'oan_tu_ti_opponent_chosen', // {} — opponent has chosen
  OAN_TU_TI_RESULT: 'oan_tu_ti_result',                  // { myChoice, opponentChoice, won, draw }
  BOM_START: 'bom_start',                                  // { timer }
  BOM_RESULT: 'bom_result',                                // { defused }
  MINI_MATH_START: 'mini_math_start',                      // { problem, choices, timeout }
  MINI_MATH_RESULT: 'mini_math_result',                    // { correct, answer }
  ORDERED_PICK_ORDER: 'ordered_pick_order',                // { order: number[] }
  MOVING_TARGET_UPDATE: 'moving_target_update',            // { x, z }
  REVERSE_PHASE_ACTIVE: 'reverse_phase_active',            // { playerId }
  DOUBLE_CATCH_BOUNCE: 'double_catch_bounce',              // { newTarget }

  // Voice chat signaling (relay to opponent)
  VOICE_OFFER: 'voice_offer',                              // { sdp }
  VOICE_ANSWER: 'voice_answer',                            // { sdp }
  VOICE_ICE: 'voice_ice',                                 // { candidate }
} as const;

// ─── Event Payload Types ─────────────────────────────────────

import type {
  PlayerPublic, GameState, GameResult, BanConfig,
  StickState, TossResult, PickResult,
  CatchResult, BallState,
  PlayerGameState,
  AugmentId, AugmentDefinition,
  BocLoiOffering,
} from './types';

export interface ServerToClientPayloads {
  [SERVER_EVENTS.CONNECTED]: { playerId: string };
  [SERVER_EVENTS.ERROR]: { message: string; code: string };
  [SERVER_EVENTS.WAITING_MATCH]: {};
  [SERVER_EVENTS.MATCH_FOUND]: { roomId: string; opponent: PlayerPublic };
  [SERVER_EVENTS.MATCH_CANCELLED]: {};
  [SERVER_EVENTS.ROOM_CREATED]: { roomId: string; code: string };
  [SERVER_EVENTS.PLAYER_JOINED]: { player: PlayerPublic };
  [SERVER_EVENTS.PLAYER_LEFT]: { playerId: string };
  [SERVER_EVENTS.PLAYER_READY_UPDATE]: { playerId: string; ready: boolean };
  [SERVER_EVENTS.GAME_COUNTDOWN]: { seconds: number };
  [SERVER_EVENTS.GAME_START]: { gameState: GameState };
  [SERVER_EVENTS.GAME_STATE_SYNC]: { gameState: GameState };
  [SERVER_EVENTS.GAME_OVER]: { result: GameResult };
  [SERVER_EVENTS.PHASE_TOSS]: {
    banConfig: BanConfig;
    playerId: string;
  };
  [SERVER_EVENTS.PHASE_PICK]: {
    sticks: StickState[];
    required: number;
    timeLimit: number;
  };
  [SERVER_EVENTS.PHASE_CATCH]: {
    catchWindow: number;
    ballState: BallState;
    landingTarget: { x: number; z: number };
    catchRadius: number;
  };
  [SERVER_EVENTS.CYCLE_COMPLETE]: {
    cycle: number;
    totalCycles: number;
    sticksRemaining: number;
  };
  [SERVER_EVENTS.PHASE_BAN_SUCCESS]: {
    ban: number;
    score: number;
    nextBan: number;
  };
  [SERVER_EVENTS.PHASE_TURN_FAIL]: {
    reason: string;
    failedAtPhase: string;
  };
  [SERVER_EVENTS.PHASE_TURN_SWITCH]: { nextPlayerId: string };
  [SERVER_EVENTS.TOSS_RESULT]: { result: TossResult };
  [SERVER_EVENTS.PICK_UPDATE]: { result: PickResult };
  [SERVER_EVENTS.CATCH_RESULT]: { result: CatchResult };
  [SERVER_EVENTS.SCORE_UPDATE]: { scores: Record<string, PlayerGameState> };
  [SERVER_EVENTS.OPPONENT_HAND_MOVE]: { x: number; z: number };
  [SERVER_EVENTS.OPPONENT_EMOJI]: { type: string; fromPlayerId: string };
  [SERVER_EVENTS.OPPONENT_DISCONNECTED]: { reconnectTimeout: number };
  [SERVER_EVENTS.OPPONENT_RECONNECTED]: {};

  // Augment (Bốc Lõi)
  [SERVER_EVENTS.PHASE_BOC_LOI]: { offering: BocLoiOffering; playerId: string };
  [SERVER_EVENTS.BOC_LOI_RESULT]: { augment: AugmentDefinition; playerId: string };
  [SERVER_EVENTS.BOC_LOI_REROLL_RESULT]: { offering: BocLoiOffering };
  [SERVER_EVENTS.AUGMENT_APPLIED]: { augmentId: AugmentId; playerId: string };
  [SERVER_EVENTS.DEBUFF_ACTIVE]: { playerId: string; debuffs: AugmentId[] };
  [SERVER_EVENTS.BLINDFOLD_LIFT]: { playerId: string };
  [SERVER_EVENTS.OPPONENT_CHOOSING_AUGMENT]: { playerId: string };
  [SERVER_EVENTS.STICKS_SCRAMBLED]: { sticks: StickState[] };
  [SERVER_EVENTS.PHANTOM_REVEAL]: { playerId: string };
  [SERVER_EVENTS.CLEANSE_RESULT]: { playerId: string; removedDebuff: AugmentId; chargesLeft: number };

  // Mini-game payloads
  [SERVER_EVENTS.OAN_TU_TI_START]: { timeout: number };
  [SERVER_EVENTS.OAN_TU_TI_OPPONENT_CHOSEN]: Record<string, never>;
  [SERVER_EVENTS.OAN_TU_TI_RESULT]: { myChoice: string; opponentChoice: string; won: boolean; draw: boolean };
  [SERVER_EVENTS.BOM_START]: { timer: number };
  [SERVER_EVENTS.BOM_RESULT]: { defused: boolean };
  [SERVER_EVENTS.MINI_MATH_START]: { problem: string; choices: number[]; timeout: number; correctAnswer: number };
  [SERVER_EVENTS.MINI_MATH_RESULT]: { correct: boolean; answer: number };
  [SERVER_EVENTS.ORDERED_PICK_ORDER]: { order: number[] };
  [SERVER_EVENTS.MOVING_TARGET_UPDATE]: { x: number; z: number };
  [SERVER_EVENTS.REVERSE_PHASE_ACTIVE]: { playerId: string };
  [SERVER_EVENTS.DOUBLE_CATCH_BOUNCE]: { newTarget: { x: number; z: number } };
}

export interface ClientToServerPayloads {
  [CLIENT_EVENTS.QUICK_MATCH]: {};
  [CLIENT_EVENTS.CANCEL_MATCH]: {};
  [CLIENT_EVENTS.CREATE_ROOM]: {};
  [CLIENT_EVENTS.JOIN_ROOM]: { code: string };
  [CLIENT_EVENTS.LEAVE_ROOM]: {};
  [CLIENT_EVENTS.PLAYER_READY]: {};
  [CLIENT_EVENTS.PLAYER_UNREADY]: {};
  [CLIENT_EVENTS.TOSS_SWIPE]: { swipeSpeed: number };
  [CLIENT_EVENTS.PICK_STICK]: { stickIndex: number };
  [CLIENT_EVENTS.CATCH_POSITION]: { handX: number; handZ: number };
  [CLIENT_EVENTS.HAND_MOVE]: { x: number; z: number };
  [CLIENT_EVENTS.EMOJI]: { type: string };
  [CLIENT_EVENTS.RECONNECT_GAME]: { token: string };

  // Single player
  [CLIENT_EVENTS.SINGLE_PLAYER_START]: {};

  // Sandbox
  [CLIENT_EVENTS.SANDBOX_START]: {};
  [CLIENT_EVENTS.SANDBOX_TOGGLE_AUGMENT]: { augmentId: AugmentId };

  // Surrender
  [CLIENT_EVENTS.SURRENDER]: {};

  // De-buff cleanse
  [CLIENT_EVENTS.CLEANSE_DEBUFF]: { augmentId: AugmentId };

  // Augment (Bốc Lõi)
  [CLIENT_EVENTS.BOC_LOI_SELECT]: { augmentId: AugmentId };
  [CLIENT_EVENTS.BOC_LOI_REROLL]: {};

  // Mini-game events
  [CLIENT_EVENTS.OAN_TU_TI_CHOICE]: { choice: 'keo' | 'bua' | 'bao' };
  [CLIENT_EVENTS.BOM_TAP]: {};
  [CLIENT_EVENTS.MINI_MATH_ANSWER]: { answer: number };
  [CLIENT_EVENTS.ORDERED_PICK_ATTEMPT]: { stickIndex: number };
}
