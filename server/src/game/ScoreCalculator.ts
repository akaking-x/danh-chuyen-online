import { TimingRating } from '../../../shared/types';
import { SCORE_CONFIG, CATCH_RADIUS } from '../../../shared/constants';

export class ScoreCalculator {
  calculateToss(power: number, sweetSpotMin: number, sweetSpotMax: number): number {
    if (power < sweetSpotMin || power > sweetSpotMax) return 0;
    const center = (sweetSpotMin + sweetSpotMax) / 2;
    const halfRange = (sweetSpotMax - sweetSpotMin) / 2;
    const distance = Math.abs(power - center);
    return Math.round(100 * (1 - distance / halfRange));
  }

  calculatePick(timeUsed: number, timeLimit: number): number {
    if (timeUsed >= timeLimit) return 0;
    return Math.round(100 * (1 - timeUsed / timeLimit));
  }

  calculateCatch(timingOffset: number, catchWindow: number): { score: number; rating: TimingRating } {
    const absOffset = Math.abs(timingOffset);
    const rating = this.getTimingRating(absOffset);
    const score = SCORE_CONFIG.RATING_SCORES[rating];
    if (absOffset > catchWindow) {
      return { score: 0, rating: 'miss' };
    }
    return { score, rating };
  }

  calculateCatchByDistance(distance: number): { score: number; rating: TimingRating } {
    let rating: TimingRating;
    if (distance <= CATCH_RADIUS.perfect) {
      rating = 'perfect';
    } else if (distance <= CATCH_RADIUS.good) {
      rating = 'good';
    } else if (distance <= CATCH_RADIUS.ok) {
      rating = 'ok';
    } else {
      rating = 'miss';
    }
    const score = SCORE_CONFIG.RATING_SCORES[rating];
    return { score, rating };
  }

  calculateCatchByDistanceWithModifier(distance: number, radiusMultiplier: number): { score: number; rating: TimingRating } {
    let rating: TimingRating;
    if (distance <= CATCH_RADIUS.perfect * radiusMultiplier) {
      rating = 'perfect';
    } else if (distance <= CATCH_RADIUS.good * radiusMultiplier) {
      rating = 'good';
    } else if (distance <= CATCH_RADIUS.ok * radiusMultiplier) {
      rating = 'ok';
    } else {
      rating = 'miss';
    }
    const score = SCORE_CONFIG.RATING_SCORES[rating];
    return { score, rating };
  }

  getComboMultiplier(comboCount: number): number {
    let multiplier = 1.0;
    for (const tier of SCORE_CONFIG.COMBO_MULTIPLIERS) {
      if (comboCount >= tier.minCombo) {
        multiplier = tier.multiplier;
      }
    }
    return multiplier;
  }

  calculateBanTotal(
    toss: number,
    pick: number,
    catchScore: number,
    combo: number
  ): number {
    const weights = SCORE_CONFIG.PHASE_WEIGHTS;
    const base = toss * weights.toss + pick * weights.pick + catchScore * weights.catch;
    const multiplier = this.getComboMultiplier(combo);
    return Math.round(base * multiplier);
  }

  private getTimingRating(absOffset: number): TimingRating {
    if (absOffset <= SCORE_CONFIG.TIMING_THRESHOLDS.perfect) return 'perfect';
    if (absOffset <= SCORE_CONFIG.TIMING_THRESHOLDS.good) return 'good';
    if (absOffset <= SCORE_CONFIG.TIMING_THRESHOLDS.ok) return 'ok';
    return 'miss';
  }
}
