import { SWIPE_CONFIG } from '@shared/constants';

export interface SwipeResult {
  speed: number; // 0-1 normalized
}

export class SwipeDetector {
  private canvas: HTMLCanvasElement;
  private enabled = false;
  private startX = 0;
  private startY = 0;
  private startTime = 0;
  private onSwipe: ((result: SwipeResult) => void) | null = null;
  private _reverse = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
  }

  enable(onSwipe: (result: SwipeResult) => void): void {
    this.onSwipe = onSwipe;
    if (this.enabled) return;
    this.enabled = true;
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
  }

  disable(): void {
    this.enabled = false;
    this.onSwipe = null;
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
  }

  setReverse(active: boolean): void {
    this._reverse = active;
  }

  dispose(): void {
    this.disable();
  }

  private handlePointerDown(e: PointerEvent): void {
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.startTime = Date.now();
  }

  private handlePointerMove(_e: PointerEvent): void {
    // Could add visual feedback here (arrow indicator)
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.onSwipe || this.startTime === 0) return;

    const dx = e.clientX - this.startX;
    // Normal: positive = upward. Reverse: positive = downward.
    const dy = this._reverse
      ? (e.clientY - this.startY)
      : (this.startY - e.clientY);
    const distance = Math.sqrt(dx * dx + dy * dy);
    const elapsed = Math.max(1, Date.now() - this.startTime);

    // Must swipe in correct direction with minimum distance
    if (dy < SWIPE_CONFIG.MIN_DISTANCE || distance < SWIPE_CONFIG.MIN_DISTANCE) {
      this.startTime = 0;
      return;
    }

    // Calculate speed: pixels per millisecond, normalized to 0-1
    const rawSpeed = distance / elapsed;
    const normalized = Math.min(1, Math.max(0,
      (rawSpeed - SWIPE_CONFIG.MIN_SPEED) / (SWIPE_CONFIG.MAX_SPEED - SWIPE_CONFIG.MIN_SPEED)
    ));

    this.onSwipe({ speed: normalized });
    this.startTime = 0;
  }
}
