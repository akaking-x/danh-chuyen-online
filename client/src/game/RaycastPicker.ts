import * as THREE from 'three';
import type { StickMesh } from './StickMesh';

export class RaycastPicker {
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private camera: THREE.PerspectiveCamera;
  private sticks: StickMesh[] = [];

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  setSticks(sticks: StickMesh[]): void {
    this.sticks = sticks;
  }

  pick(clientX: number, clientY: number, domRect: DOMRect): number {
    this.pointer.x = ((clientX - domRect.left) / domRect.width) * 2 - 1;
    this.pointer.y = -((clientY - domRect.top) / domRect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);

    const targets = this.sticks.map(s => s.getRaycastTarget());
    const intersects = this.raycaster.intersectObjects(targets, false);

    if (intersects.length > 0) {
      const hitMesh = intersects[0].object;
      const hitStick = this.sticks.find(s => s.getRaycastTarget() === hitMesh);
      if (hitStick) {
        return hitStick.stickIndex;
      }
    }

    return -1;
  }
}
