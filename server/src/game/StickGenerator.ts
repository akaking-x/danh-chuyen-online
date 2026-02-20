import { StickState } from '../../../shared/types';

export class StickGenerator {
  generateStickPositions(
    count: number = 10,
    areaWidth: number = 0.84,
    areaHeight: number = 0.40,
    areaLeft: number = 0.08,
    areaTop: number = 0.45
  ): StickState[] {
    const sticks: StickState[] = [];
    const minDistance = 0.08;

    for (let i = 0; i < count; i++) {
      let attempts = 0;
      let x: number, y: number;
      do {
        x = areaLeft + Math.random() * areaWidth;
        y = areaTop + Math.random() * areaHeight;
        attempts++;
      } while (attempts < 50 && this.tooClose(x, y, sticks, minDistance));

      sticks.push({
        index: i,
        position: { x, y },
        angle: Math.random() * Math.PI,
        picked: false,
        pickedBy: null,
      });
    }
    return sticks;
  }

  private tooClose(x: number, y: number, sticks: StickState[], minDist: number): boolean {
    return sticks.some(s => {
      const dx = s.position.x - x;
      const dy = s.position.y - y;
      return Math.sqrt(dx * dx + dy * dy) < minDist;
    });
  }
}
