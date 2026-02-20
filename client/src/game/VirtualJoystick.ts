export class VirtualJoystick {
  private container: HTMLDivElement;
  private base: HTMLDivElement;
  private knob: HTMLDivElement;
  private enabled = false;
  private dragging = false;
  private baseRect = { x: 0, y: 0, radius: 50 };
  private touchVector = { x: 0, y: 0 };
  private _sticky = false;

  // Keyboard state
  private keysDown = new Set<string>();

  constructor(parentContainer: HTMLDivElement) {
    this.container = parentContainer;

    // Base circle — positioned with generous safe area for Safari
    this.base = document.createElement('div');
    this.base.style.cssText = `
      position: absolute;
      bottom: calc(44px + env(safe-area-inset-bottom, 0px));
      right: 16px;
      width: 100px;
      height: 100px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.15);
      border: 2px solid rgba(255, 255, 255, 0.35);
      pointer-events: auto;
      touch-action: none;
      z-index: 25;
      display: none;
      cursor: none;
      -webkit-user-select: none;
      user-select: none;
      -webkit-touch-callout: none;
    `;

    // Inner knob
    this.knob = document.createElement('div');
    this.knob.style.cssText = `
      position: absolute;
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.5);
      border: 2px solid rgba(255, 255, 255, 0.7);
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      pointer-events: none;
      cursor: none;
    `;

    this.base.appendChild(this.knob);
    this.container.appendChild(this.base);

    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
  }

  enable(): void {
    if (this.enabled) return;
    this.enabled = true;
    this.base.style.display = 'block';
    this.touchVector = { x: 0, y: 0 };
    this.keysDown.clear();
    this.resetKnob();

    this.base.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  disable(): void {
    this.enabled = false;
    this.dragging = false;
    this.base.style.display = 'none';
    this.touchVector = { x: 0, y: 0 };
    this.keysDown.clear();

    this.base.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }

  getVector(): { x: number; y: number } {
    // Keyboard input takes priority when active
    const kb = this.getKeyboardVector();
    if (kb.x !== 0 || kb.y !== 0) {
      return kb;
    }
    // Sticky: slowly decay touch vector when not dragging
    if (this._sticky && !this.dragging) {
      this.touchVector.x *= 0.96;
      this.touchVector.y *= 0.96;
      if (Math.abs(this.touchVector.x) < 0.01 && Math.abs(this.touchVector.y) < 0.01) {
        this.touchVector = { x: 0, y: 0 };
        this.resetKnob();
      } else {
        // Update knob visual to match decay
        const knobX = this.touchVector.x * this.baseRect.radius;
        const knobY = -this.touchVector.y * this.baseRect.radius;
        this.knob.style.left = `calc(50% + ${knobX}px)`;
        this.knob.style.top = `calc(50% + ${knobY}px)`;
      }
    }
    return { ...this.touchVector };
  }

  setSticky(active: boolean): void {
    this._sticky = active;
  }

  dispose(): void {
    this.disable();
    if (this.base.parentNode) {
      this.base.parentNode.removeChild(this.base);
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    e.preventDefault();
    e.stopPropagation();
    this.dragging = true;
    this.base.setPointerCapture(e.pointerId);
    const rect = this.base.getBoundingClientRect();
    this.baseRect = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      radius: rect.width / 2,
    };
    this.updateKnob(e.clientX, e.clientY);
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.dragging) return;
    e.preventDefault();
    this.updateKnob(e.clientX, e.clientY);
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (!this._sticky) {
      this.touchVector = { x: 0, y: 0 };
      this.resetKnob();
    }
    // Sticky: keep touchVector and knob position — they'll decay in getVector()
    try { this.base.releasePointerCapture(e.pointerId); } catch {}
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(e.key)) {
      e.preventDefault();
      this.keysDown.add(e.key);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysDown.delete(e.key);
  }

  private getKeyboardVector(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.keysDown.has('ArrowLeft') || this.keysDown.has('a')) x -= 1;
    if (this.keysDown.has('ArrowRight') || this.keysDown.has('d')) x += 1;
    if (this.keysDown.has('ArrowUp') || this.keysDown.has('w')) y += 1;
    if (this.keysDown.has('ArrowDown') || this.keysDown.has('s')) y -= 1;
    // Normalize diagonal
    if (x !== 0 && y !== 0) {
      const len = Math.sqrt(x * x + y * y);
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  private updateKnob(clientX: number, clientY: number): void {
    let dx = clientX - this.baseRect.x;
    let dy = clientY - this.baseRect.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = this.baseRect.radius;

    if (dist > maxDist) {
      dx = (dx / dist) * maxDist;
      dy = (dy / dist) * maxDist;
    }

    // Normalize to -1..1
    this.touchVector = {
      x: dx / maxDist,
      y: -dy / maxDist, // Invert Y: up = positive
    };

    // Position knob visually
    this.knob.style.left = `calc(50% + ${dx}px)`;
    this.knob.style.top = `calc(50% + ${dy}px)`;
  }

  private resetKnob(): void {
    this.knob.style.left = '50%';
    this.knob.style.top = '50%';
  }
}
