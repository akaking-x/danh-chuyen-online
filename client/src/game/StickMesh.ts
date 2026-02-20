import * as THREE from 'three';
import { WORLD } from './SceneConfig';
import type { StickState } from '@shared/types';

// ─── Wood grain toon shader ────────────────────────────────

const woodGrainVertexShader = /* glsl */ `
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;

void main() {
  vPosition = position;
  vNormal = normal;
  vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const woodGrainFragmentShader = /* glsl */ `
uniform vec3 uBaseColor;
uniform vec3 uGrainColor;
uniform vec3 uLightDir;

varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;

// Simple hash noise
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  // Grain runs along X axis (stick length after geometry rotation)
  // Cross-section is in YZ plane

  // Concentric ring pattern in cross-section
  float crossDist = length(vPosition.yz) * 25.0;
  float rings = sin(crossDist + noise(vPosition.yz * 10.0) * 3.0) * 0.5 + 0.5;

  // Longitudinal grain lines along the stick
  float grain = sin(vPosition.x * 40.0 + noise(vPosition.xy * 8.0) * 4.0) * 0.5 + 0.5;
  grain *= sin(vPosition.x * 15.0 + noise(vPosition.xz * 5.0) * 6.0) * 0.3 + 0.7;

  // Combine rings and grain
  float woodPattern = mix(grain, rings, 0.3);

  // Wood color: mix base and grain colors
  vec3 woodColor = mix(uBaseColor, uGrainColor, woodPattern * 0.4);

  // Add subtle noise variation
  float microNoise = noise(vPosition.xy * 50.0) * 0.06;
  woodColor += microNoise;

  // ── Toon lighting (2-tone step) ──
  float NdotL = dot(normalize(vWorldNormal), normalize(uLightDir));
  float toon = NdotL > 0.1 ? 1.0 : 0.45;

  woodColor *= toon;

  // Slight rim highlight for depth
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  float rim = 1.0 - max(dot(normalize(vWorldNormal), viewDir), 0.0);
  rim = smoothstep(0.6, 1.0, rim);
  woodColor += vec3(0.06, 0.04, 0.02) * rim;

  gl_FragColor = vec4(woodColor, 1.0);
}
`;

// Create a 2-tone gradient map for toon sticks (used by highlight/ghost)
function createStickGradientMap(): THREE.DataTexture {
  const data = new Uint8Array([80, 255]);
  const texture = new THREE.DataTexture(data, 2, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

export class StickMesh {
  readonly group: THREE.Group;
  private cylinder: THREE.Mesh;
  private glowRing: THREE.Mesh;
  private glowRingMat: THREE.ShaderMaterial;
  private hitTarget: THREE.Mesh; // invisible wider target for raycasting
  private baseMaterial: THREE.ShaderMaterial;
  private highlightMaterial: THREE.MeshToonMaterial;
  private ghostMaterial: THREE.MeshToonMaterial;
  private _picked = false;
  private _pickAnimProgress = 0;
  private _pickPunchProgress = 0; // scale punch before float
  private _showTapTarget = false;
  private _isGhost = false;
  private _hidden = false; // for blindfold
  private _shrunk = false; // for SHRINK_STICKS
  private _drifting = false; // for RUNNING_STICKS
  private _driftAngle = 0;
  private _currentScale = 1.0;

  constructor(public readonly stickIndex: number) {
    this.group = new THREE.Group();

    const gradientMap = createStickGradientMap();

    const geometry = new THREE.CylinderGeometry(
      WORLD.STICK_RADIUS, WORLD.STICK_RADIUS * 0.85, WORLD.STICK_LENGTH,
      WORLD.STICK_SEGMENTS
    );
    geometry.rotateZ(Math.PI / 2);

    // Procedural wood grain shader with toon lighting
    this.baseMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uBaseColor: { value: new THREE.Color(0xb8860b) },    // Warm bamboo
        uGrainColor: { value: new THREE.Color(0x8b6914) },   // Darker grain
        uLightDir: { value: new THREE.Vector3(4, 12, 6).normalize() },
      },
      vertexShader: woodGrainVertexShader,
      fragmentShader: woodGrainFragmentShader,
    });

    this.highlightMaterial = new THREE.MeshToonMaterial({
      color: 0xffd700,
      gradientMap,
      emissive: 0x332200,
    });

    this.ghostMaterial = new THREE.MeshToonMaterial({
      color: 0xb8860b,
      gradientMap,
      transparent: true,
      opacity: 0.4,
    });

    this.cylinder = new THREE.Mesh(geometry, this.baseMaterial);
    this.cylinder.castShadow = true;
    this.group.add(this.cylinder);

    // Tip caps — darker nodes like real bamboo
    const capGeo = new THREE.SphereGeometry(WORLD.STICK_RADIUS * 1.15, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    const capMat = new THREE.MeshToonMaterial({ color: 0x8b6914, gradientMap });
    const capL = new THREE.Mesh(capGeo, capMat);
    capL.position.x = -WORLD.STICK_LENGTH / 2;
    capL.rotation.z = Math.PI / 2;
    this.cylinder.add(capL);
    const capR = new THREE.Mesh(capGeo, capMat);
    capR.position.x = WORLD.STICK_LENGTH / 2;
    capR.rotation.z = -Math.PI / 2;
    this.cylinder.add(capR);

    // Bamboo node rings — darker bands along the stick for realism
    const nodeRingGeo = new THREE.TorusGeometry(WORLD.STICK_RADIUS * 1.12, WORLD.STICK_RADIUS * 0.22, 6, 12);
    nodeRingGeo.rotateY(Math.PI / 2);
    const nodeRingMat = new THREE.MeshToonMaterial({ color: 0x7a5a10, gradientMap });
    const nodePositions = [-WORLD.STICK_LENGTH * 0.28, 0, WORLD.STICK_LENGTH * 0.28];
    for (const xPos of nodePositions) {
      const ring = new THREE.Mesh(nodeRingGeo, nodeRingMat);
      ring.position.x = xPos;
      this.cylinder.add(ring);
    }

    // Invisible wider cylinder for easier touch raycasting
    const hitGeo = new THREE.CylinderGeometry(0.25, 0.25, WORLD.STICK_LENGTH, 6);
    hitGeo.rotateZ(Math.PI / 2);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitTarget = new THREE.Mesh(hitGeo, hitMat);
    this.group.add(this.hitTarget);

    // Animated glow ring — shader-based for smooth pulse
    const ringGeo = new THREE.RingGeometry(0.22, 0.42, 32);
    this.glowRingMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffd700) },
        uColor2: { value: new THREE.Color(0xff8c00) },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform vec3 uColor2;
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float ring = smoothstep(0.4, 0.55, r) * (1.0 - smoothstep(0.85, 1.0, r));
          float pulse = 0.6 + sin(uTime * 4.0) * 0.4;
          float colorShift = sin(uTime * 2.0) * 0.5 + 0.5;
          vec3 color = mix(uColor, uColor2, colorShift);
          gl_FragColor = vec4(color, ring * pulse * uOpacity);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.glowRing = new THREE.Mesh(ringGeo, this.glowRingMat);
    this.glowRing.rotation.x = -Math.PI / 2;
    this.glowRing.position.y = 0.005;
    this.group.add(this.glowRing);
  }

  updateFromState(state: StickState): void {
    const worldPos = WORLD.normalizedToWorld(state.position.x, state.position.y);
    this.group.position.x = worldPos.x;
    this.group.position.z = worldPos.z;
    this.group.rotation.y = state.angle;

    if (state.picked && !this._picked) {
      this._picked = true;
      this._pickPunchProgress = 0;
      this.cylinder.material = this.highlightMaterial;
      // Golden glow flash: briefly boost emissive
      this.highlightMaterial.emissive.set(0xaa8800);
    }

    // Ghost stick: apply ghost material
    if (state.isGhost && !this._isGhost) {
      this._isGhost = true;
      this.cylinder.material = this.ghostMaterial;
    }

    if (!this._picked) {
      this.group.position.y = 0.04;
    }
  }

  setTapTargetVisible(visible: boolean): void {
    this._showTapTarget = visible;
  }

  update(deltaTime: number): void {
    const time = Date.now() * 0.001;

    // Pick animation: scale punch → float up with spiral → fade
    if (this._picked && this._pickAnimProgress < 1) {
      // Phase 1: Scale punch (first 80ms ≈ progress 0-0.2)
      this._pickPunchProgress = Math.min(1, this._pickPunchProgress + deltaTime * 12.5);
      if (this._pickPunchProgress < 1) {
        // Elastic punch: scale up to 1.3x then back to 1.0x
        const t = this._pickPunchProgress;
        const punch = t < 0.4
          ? 1.0 + 0.3 * (t / 0.4)
          : 1.0 + 0.3 * (1 - (t - 0.4) / 0.6);
        this.group.scale.setScalar(punch);
      } else {
        this.group.scale.setScalar(1.0);
      }

      // Phase 2: Float up with spiral rotation
      this._pickAnimProgress = Math.min(1, this._pickAnimProgress + deltaTime * 2.5);
      this.group.position.y = 0.04 + this._pickAnimProgress * 1.5;
      // Spiral rotation while floating
      this.group.rotation.z = this._pickAnimProgress * Math.PI * 3;

      // Fade emissive back to normal over time
      const emissiveFade = Math.max(0, 1 - this._pickAnimProgress * 3);
      const emR = 0.2 * emissiveFade + 0.2 * 0.13;
      const emG = 0.53 * emissiveFade + 0.13 * 0.13;
      this.highlightMaterial.emissive.setRGB(emR, emG, 0);

      // Fade out
      if (this._pickAnimProgress > 0.6) {
        this.group.visible = false;
      }
    }

    // Ghost stick opacity pulse
    if (this._isGhost && !this._picked) {
      const pulse = 0.25 + Math.sin(time * 8) * 0.15;
      this.ghostMaterial.opacity = pulse;
    }

    // Blindfold: hide/show
    if (this._hidden && !this._picked) {
      this.group.visible = false;
    }

    // Shrink: lerp scale toward target
    if (!this._picked) {
      const targetScale = this._shrunk ? 0.5 : 1.0;
      this._currentScale += (targetScale - this._currentScale) * Math.min(1, deltaTime * 5);
      this.group.scale.setScalar(this._currentScale);
    }

    // Running sticks: drift slowly in random direction
    if (this._drifting && !this._picked) {
      const speed = 0.3 * deltaTime;
      this.group.position.x += Math.cos(this._driftAngle) * speed;
      this.group.position.z += Math.sin(this._driftAngle) * speed;
    }

    // Tap target pulsing ring
    if (this._showTapTarget && !this._picked) {
      this.glowRingMat.uniforms.uOpacity.value = 1.0;
      this.glowRingMat.uniforms.uTime.value = time;
    } else {
      this.glowRingMat.uniforms.uOpacity.value = 0;
    }
  }

  getRaycastTarget(): THREE.Mesh {
    return this.hitTarget;
  }

  setGhost(isGhost: boolean): void {
    this._isGhost = isGhost;
    if (isGhost) {
      this.cylinder.material = this.ghostMaterial;
    } else {
      this.cylinder.material = this.baseMaterial;
    }
  }

  setHidden(hidden: boolean): void {
    this._hidden = hidden;
    if (!hidden && !this._picked) {
      this.group.visible = true;
    }
  }

  setShrunk(shrunk: boolean): void {
    this._shrunk = shrunk;
  }

  setDrifting(drifting: boolean): void {
    this._drifting = drifting;
    if (drifting) {
      this._driftAngle = Math.random() * Math.PI * 2;
    }
  }

  isPicked(): boolean {
    return this._picked;
  }

  isPickAnimating(): boolean {
    return this._picked && this._pickAnimProgress < 0.6;
  }

  getWorldPosition(): THREE.Vector3 {
    return this.group.position.clone();
  }

  // New augment methods
  setJitter(active: boolean, time: number): void {
    if (active) {
      const offset = 0.03;
      this.group.position.x += Math.sin(time * 30 + this.stickIndex * 7) * offset;
      this.group.position.z += Math.cos(time * 25 + this.stickIndex * 5) * offset;
    }
  }

  setPulseSize(active: boolean, time: number): void {
    if (active) {
      const scale = 0.7 + Math.sin(time * 4 + this.stickIndex) * 0.3;
      this.group.scale.setScalar(scale);
    }
  }

  setJumpy(active: boolean, time: number): void {
    if (active) {
      this.group.position.y = 0.04 + Math.abs(Math.sin(time * 5 + this.stickIndex * 2.3)) * 0.4;
    }
  }

  setMagnetTarget(centerX: number, centerZ: number, dt: number): void {
    const dx = centerX - this.group.position.x;
    const dz = centerZ - this.group.position.z;
    this.group.position.x += dx * 0.5 * dt;
    this.group.position.z += dz * 0.5 * dt;
  }

  animateToPosition(x: number, z: number, angle: number): void {
    // Instant for now — could be smoothed later
    this.group.position.x = x;
    this.group.position.z = z;
    this.group.rotation.y = angle;
  }

  reset(): void {
    this._picked = false;
    this._pickAnimProgress = 0;
    this._pickPunchProgress = 0;
    this._isGhost = false;
    this._hidden = false;
    this._shrunk = false;
    this._drifting = false;
    this._currentScale = 1.0;
    this.group.visible = true;
    this.group.position.y = 0.04;
    this.group.rotation.z = 0;
    this.group.scale.setScalar(1.0);
    this.cylinder.material = this.baseMaterial;
  }

  dispose(): void {
    this.cylinder.geometry.dispose();
    this.hitTarget.geometry.dispose();
    this.baseMaterial.dispose();
    this.highlightMaterial.dispose();
    this.ghostMaterial.dispose();
    this.glowRing.geometry.dispose();
    this.glowRingMat.dispose();
    (this.hitTarget.material as THREE.Material).dispose();
  }
}
