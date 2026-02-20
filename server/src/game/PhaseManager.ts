import { GameState, GamePhase } from '../../../shared/types';
import { TIMING_CONFIG } from '../../../shared/constants';

export class PhaseManager {
  validateAction(state: GameState, playerId: string, requiredPhase: GamePhase): boolean {
    if (state.currentTurn !== playerId) return false;
    if (state.phase !== requiredPhase) return false;
    if (state.phaseDeadline > 0 && Date.now() > state.phaseDeadline) return false;
    return true;
  }

  transitionPhase(state: GameState, nextPhase: GamePhase, deadlineMs?: number): GameState {
    const now = Date.now();
    return {
      ...state,
      phase: nextPhase,
      phaseStartedAt: now,
      phaseDeadline: deadlineMs ? now + deadlineMs : 0,
      lastActionAt: now,
    };
  }

  getNextPhase(state: GameState, success: boolean): GamePhase {
    switch (state.phase) {
      case 'countdown':
        return 'toss';
      case 'toss':
        return success ? 'pick' : 'turn_fail';
      case 'pick':
        return success ? 'catch' : 'turn_fail';
      case 'catch':
        return success ? 'ban_success' : 'turn_fail';
      case 'boc_loi':
        return 'ban_success';
      case 'ban_success': {
        const playerState = state.players[state.currentTurn];
        if (playerState && playerState.currentBan > 10) return 'game_over';
        return 'toss';
      }
      case 'turn_fail':
        return 'turn_switch';
      case 'turn_switch':
        return 'toss';
      default:
        return 'game_over';
    }
  }

  getPhaseTimeout(phase: GamePhase, airTime?: number): number {
    switch (phase) {
      case 'toss': return TIMING_CONFIG.AFK_TIMEOUT;
      case 'pick': return airTime || 3500;
      case 'catch': return TIMING_CONFIG.AFK_TIMEOUT;
      case 'boc_loi': return 30000;
      case 'ban_success': return TIMING_CONFIG.BAN_SUCCESS_DELAY;
      case 'turn_fail': return TIMING_CONFIG.PHASE_TRANSITION_DELAY;
      case 'turn_switch': return TIMING_CONFIG.TURN_SWITCH_DELAY;
      default: return 0;
    }
  }
}
