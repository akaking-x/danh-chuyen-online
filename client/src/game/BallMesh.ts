import * as THREE from 'three';
import { WORLD } from './SceneConfig';
import type { BallState } from '@shared/types';

// 3-tone toon gradient
function createToonGradientMap(): THREE.DataTexture {
  const data = new Uint8Array([40, 120, 255]);
  const texture = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

// Enhanced Fresnel glow with color shift
const fresnelVertexShader = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const fresnelFragmentShader = /* glsl */ `
uniform vec3 uGlowColor;
uniform vec3 uGlowColor2;
uniform float uGlowIntensity;
uniform float uTime;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  float fresnel = pow(1.0 - dot(vNormal, vViewDir), 2.5);

  // Shift between two glow colors over time
  float colorMix = sin(uTime * 2.0) * 0.5 + 0.5;
  vec3 glowColor = mix(uGlowColor, uGlowColor2, colorMix);

  // Chromatic edge shift — offset R/G/B channels at rim
  float chromaOffset = fresnel * 0.35;
  vec3 chromatic = vec3(
    glowColor.r + chromaOffset * 0.4,
    glowColor.g,
    glowColor.b + chromaOffset * 0.25
  );

  // Add sparkle-like flicker
  float sparkle = sin(uTime * 12.0 + fresnel * 8.0) * 0.15 + 0.85;

  // HDR output: values > 1.0 so bloom pass picks them up
  float hdrBoost = 1.0 + fresnel * 1.5;
  vec3 finalColor = chromatic * hdrBoost;

  gl_FragColor = vec4(finalColor, fresnel * uGlowIntensity * sparkle);
}
`;

// Stitching line shader for ball surface detail
const stitchVertexShader = /* glsl */ `
varying vec3 vPosition;
varying vec3 vNormal;
void main() {
  vPosition = position;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const stitchFragmentShader = /* glsl */ `
varying vec3 vPosition;
varying vec3 vNormal;

void main() {
  // Great circle stitching lines (like a volleyball)
  vec3 p = normalize(vPosition);

  // Two perpendicular great-circle seams
  float seam1 = abs(p.y * 0.8 + p.x * 0.6);
  float seam2 = abs(p.z * 0.8 - p.x * 0.6);

  float line1 = 1.0 - smoothstep(0.005, 0.02, seam1);
  float line2 = 1.0 - smoothstep(0.005, 0.02, seam2);

  float stitch = max(line1, line2);

  // Off-white stitch color, mostly transparent
  gl_FragColor = vec4(1.0, 0.95, 0.85, stitch * 0.5);
}
`;

export class BallMesh {
  readonly mesh: THREE.Mesh;
  private material: THREE.MeshToonMaterial;
  private glowMesh: THREE.Mesh;
  private glowMaterial: THREE.ShaderMaterial;
  private stitchMesh: THREE.Mesh;
  private stitchMaterial: THREE.ShaderMaterial;

  // Trail — line ribbon instead of points
  private trail: THREE.Line;
  private trailGeometry: THREE.BufferGeometry;
  private trailPositions: Float32Array;
  private trailColors: Float32Array;
  private trailIndex = 0;
  private trailLength = 20;

  private _state: BallState['state'] = 'held';
  private _launchTime = 0;
  private _airTime = 0;
  private _peakY: number = WORLD.BALL_PEAK_Y;
  private _landingTarget = { x: 0, z: 0 };
  private _dropStartY = 0;
  private _dropStartTime = 0;
  private _dropVelocityY = 0;
  private _dropPosX = 0;
  private _dropPosZ = 0;
  private _bounceCount = 0;
  private _bounceVelocityY = 0;
  private _bounceStartTime = 0;
  private _bounceStartY = 0;
  private _handPosition = { x: 0, z: 0 };
  private _palmSurfaceY = 0.35;
  private _catchSettleT = 1; // 0→1 settle animation progress (1 = done)
  private _catchStartY = 0;
  private _catchQuality: 'center' | 'edge' | 'miss' = 'center';
  private _bouncyCatch = false;
  private _deflectVx = 0;
  private _deflectVz = 0;
  private _handCollided = false; // prevent double collision per drop
  private _prevDropY = 0;
  private _prevVelocity = new THREE.Vector3();
  private _prevPosition = new THREE.Vector3();
  private _arcHandContact = false; // ball touched hand during arc descent
  private _launchX = 0;
  private _launchZ = 0;

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.SphereGeometry(
      WORLD.BALL_RADIUS, WORLD.BALL_SEGMENTS, WORLD.BALL_SEGMENTS
    );

    const gradientMap = createToonGradientMap();

    this.material = new THREE.MeshToonMaterial({
      color: 0xe63946,
      gradientMap,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.visible = false;

    // Stitching detail overlay
    const stitchGeo = new THREE.SphereGeometry(
      WORLD.BALL_RADIUS * 1.005, 32, 32
    );
    this.stitchMaterial = new THREE.ShaderMaterial({
      vertexShader: stitchVertexShader,
      fragmentShader: stitchFragmentShader,
      transparent: true,
      depthWrite: false,
    });
    this.stitchMesh = new THREE.Mesh(stitchGeo, this.stitchMaterial);
    this.mesh.add(this.stitchMesh);

    // Outer glow sphere with enhanced Fresnel shader
    const glowGeo = new THREE.SphereGeometry(
      WORLD.BALL_RADIUS * 1.6, 24, 24
    );
    this.glowMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uGlowColor: { value: new THREE.Color(0xff6b6b) },
        uGlowColor2: { value: new THREE.Color(0xffaa44) },
        uGlowIntensity: { value: 0.6 },
        uTime: { value: 0 },
      },
      vertexShader: fresnelVertexShader,
      fragmentShader: fresnelFragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    });
    this.glowMesh = new THREE.Mesh(glowGeo, this.glowMaterial);
    this.mesh.add(this.glowMesh);

    // Trail — gradient ribbon line
    this.trailPositions = new Float32Array(this.trailLength * 3);
    this.trailColors = new Float32Array(this.trailLength * 3);
    this.trailGeometry = new THREE.BufferGeometry();
    this.trailGeometry.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trailGeometry.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 3));

    // Initialize trail colors (fade from red-orange to transparent)
    for (let i = 0; i < this.trailLength; i++) {
      const t = i / this.trailLength;
      this.trailColors[i * 3] = 1.0;               // R
      this.trailColors[i * 3 + 1] = 0.3 + t * 0.3; // G (gets more orange)
      this.trailColors[i * 3 + 2] = 0.2 * t;       // B
    }
    this.trailGeometry.attributes.color.needsUpdate = true;

    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.7,
      linewidth: 1,
      depthWrite: false,
    });
    this.trail = new THREE.Line(this.trailGeometry, trailMat);
    scene.add(this.trail);
  }

  setBouncyCatch(active: boolean): void {
    this._bouncyCatch = active;
  }

  setPalmSurfaceY(y: number): void {
    this._palmSurfaceY = y;
  }

  setHandPosition(x: number, z: number): void {
    this._handPosition = { x, z };
  }

  setPeakHeight(power: number): void {
    const range = WORLD.BALL_PEAK_Y - WORLD.BALL_START_Y;
    this._peakY = WORLD.BALL_START_Y + range * (0.3 + 0.7 * power / 100);
  }

  setLandingTarget(x: number, z: number): void {
    this._landingTarget = { x, z };
  }

  updateFromState(ball: BallState): void {
    if (ball.landingTarget) {
      this._landingTarget = ball.landingTarget;
    }
    if (ball.peakHeight !== undefined) {
      this._peakY = ball.peakHeight;
    }

    if (ball.handPosition) {
      this._handPosition = ball.handPosition;
    }

    // Entering dropped state - record current position for drop animation
    if (ball.state === 'dropped' && this._state !== 'dropped') {
      this._dropStartTime = Date.now();
      this._bounceCount = 0;

      if (this._arcHandContact) {
        // Ball was resting on hand during arc — bounce off hand
        this._dropStartY = this._palmSurfaceY + WORLD.BALL_RADIUS;
        this._dropPosX = this._handPosition.x;
        this._dropPosZ = this._handPosition.z;
        this._dropVelocityY = 1.5; // Small upward bounce
        // Deflect sideways off the hand
        const angle = Math.random() * Math.PI * 2;
        this._deflectVx = Math.cos(angle) * 2.5;
        this._deflectVz = Math.sin(angle) * 2.5;
        this._handCollided = true; // Already hit hand, don't re-check
      } else {
        const currentY = this.mesh.position.y;
        this._dropStartY = currentY > WORLD.BALL_RADIUS + 0.1 ? currentY : this._peakY * 0.5;
        this._dropPosX = this.mesh.position.x;
        this._dropPosZ = this.mesh.position.z;
        this._deflectVx = 0;
        this._deflectVz = 0;
        this._handCollided = false;
        if (this._state === 'falling' || this._state === 'rising') {
          const elapsed = Date.now() - this._launchTime;
          const t = Math.min(elapsed / this._airTime, 1);
          const range = this._peakY - WORLD.BALL_START_Y;
          this._dropVelocityY = range * 4 * (1 - 2 * t) / (this._airTime / 1000);
        } else {
          this._dropVelocityY = 0;
        }
      }

      this._prevDropY = this._dropStartY;
      this._arcHandContact = false;
    }

    // Start catch settle animation when entering caught state
    if (ball.state === 'caught' && this._state !== 'caught') {
      this._catchSettleT = this._arcHandContact ? 0.5 : 0; // Already near hand if arc contact
      this._catchStartY = this._arcHandContact
        ? this._palmSurfaceY + WORLD.BALL_RADIUS
        : this.mesh.position.y;
      this._catchQuality = 'center';
      this._deflectVx = 0;
      this._deflectVz = 0;
      this._arcHandContact = false;
    }

    // Save hand position as launch origin on new toss
    if ((ball.state === 'rising') && this._state !== 'rising') {
      this._arcHandContact = false;
      this._launchX = this._handPosition.x;
      this._launchZ = this._handPosition.z;
    }

    this._state = ball.state;
    this._launchTime = ball.launchTime;
    this._airTime = ball.airTime;
    // Ball visible on palm during 'held' state (positioned in update())
    this.mesh.visible = true;
    this.trail.visible = ball.state === 'rising' || ball.state === 'falling';
  }

  update(_deltaTime: number): void {
    if (this._state === 'held') {
      // Ball rests on palm — visible but no glow/trail
      this.mesh.visible = true;
      this.trail.visible = false;
      const targetY = this._palmSurfaceY + WORLD.BALL_RADIUS;
      this.mesh.position.set(this._handPosition.x, targetY, this._handPosition.z);
      this.mesh.scale.set(1, 1, 1);
      this.mesh.quaternion.identity();
      this.glowMesh.visible = false;
      return;
    }

    this.mesh.visible = true;
    this.glowMesh.visible = true;

    const time = Date.now() * 0.001;
    this.glowMaterial.uniforms.uTime.value = time;

    // Animate glow intensity pulse
    this.glowMaterial.uniforms.uGlowIntensity.value = 0.4 + Math.sin(time * 3) * 0.25;

    if (this._state === 'rising' || this._state === 'falling') {
      const elapsed = Date.now() - this._launchTime;
      const t = Math.min(elapsed / this._airTime, 1);

      // 3D parabolic arc — launches from palm position
      const startY = WORLD.BALL_START_Y;
      const peakY = this._peakY;
      const endY = WORLD.BALL_RADIUS;
      const linearY = startY * (1 - t) + endY * t;
      const arcHeight = peakY - (startY + endY) / 2;
      const ballY = linearY + arcHeight * 4 * t * (1 - t);
      const ballX = this._launchX + (this._landingTarget.x - this._launchX) * t;
      const ballZ = this._launchZ + (this._landingTarget.z - this._launchZ) * t;

      // Check for hand contact during arc descent
      if (!this._arcHandContact && t > 0.4) {
        const handTopY = this._palmSurfaceY + WORLD.BALL_RADIUS;
        if (ballY <= handTopY) {
          const dx = ballX - this._handPosition.x;
          const dz = ballZ - this._handPosition.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist < 0.85) {
            this._arcHandContact = true;
          }
        }
      }

      if (this._arcHandContact) {
        // Ball sits on hand — follow hand position
        const handTopY = this._palmSurfaceY + WORLD.BALL_RADIUS;
        this.mesh.position.set(this._handPosition.x, handTopY, this._handPosition.z);
        this.mesh.scale.set(1, 1, 1);
        this.mesh.quaternion.identity();
        this.trail.visible = false;
      } else {
        const newPos = new THREE.Vector3(ballX, ballY, ballZ);

        // Calculate velocity for squash/stretch
        const velocity = newPos.clone().sub(this._prevPosition);
        this._prevVelocity.copy(velocity);
        this._prevPosition.copy(newPos);

        this.mesh.position.copy(newPos);

        // === Squash/Stretch ===
        const speed = velocity.length();
        const stretchFactor = 1 + Math.min(speed * 8, 0.35); // max 35% stretch
        const squashFactor = 1 / Math.sqrt(stretchFactor);    // preserve volume

        if (speed > 0.001) {
          // Align stretch direction with velocity
          const dir = velocity.normalize();
          const up = new THREE.Vector3(0, 1, 0);

          // Build rotation to align Y with velocity direction
          const quat = new THREE.Quaternion();
          quat.setFromUnitVectors(up, dir);

          this.mesh.quaternion.copy(quat);
          this.mesh.scale.set(squashFactor, stretchFactor, squashFactor);
        } else {
          this.mesh.scale.set(1, 1, 1);
        }

        // Spin (applied to stitch mesh to keep independent from squash rotation)
        this.stitchMesh.rotation.x += 0.12;
        this.stitchMesh.rotation.z += 0.06;

        // Update trail
        this.updateTrail(ballX, ballY, ballZ);
      }

    } else if (this._state === 'dropped') {
      // Apply horizontal deflection (ball bounced off hand)
      if (this._deflectVx !== 0 || this._deflectVz !== 0) {
        this._dropPosX += this._deflectVx * _deltaTime;
        this._dropPosZ += this._deflectVz * _deltaTime;
        const decay = Math.pow(0.02, _deltaTime);
        this._deflectVx *= decay;
        this._deflectVz *= decay;
        if (Math.abs(this._deflectVx) < 0.01) this._deflectVx = 0;
        if (Math.abs(this._deflectVz) < 0.01) this._deflectVz = 0;
      }

      // Gravity-based fall with bounce
      const elapsed = (Date.now() - this._dropStartTime) / 1000;
      const gravity = 9.8;
      const y = this._dropStartY + this._dropVelocityY * elapsed - 0.5 * gravity * elapsed * elapsed;

      // Per-frame collision: ball crosses hand palm level while falling
      const handTopY = this._palmSurfaceY + WORLD.BALL_RADIUS * 2;
      if (!this._handCollided && this._prevDropY > handTopY && y <= handTopY) {
        const dx = this._dropPosX - this._handPosition.x;
        const dz = this._dropPosZ - this._handPosition.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        // Hand collision radius (~0.8 = hand width)
        if (dist < 0.85) {
          this._handCollided = true;
          // Deflect away from hand center
          const angle = dist > 0.01 ? Math.atan2(dz, dx) : Math.random() * Math.PI * 2;
          const speed = 2.0 + (0.85 - dist) * 3.0;
          this._deflectVx = Math.cos(angle) * speed;
          this._deflectVz = Math.sin(angle) * speed;
          // Upward bounce off the hand
          const currentVelY = this._dropVelocityY - gravity * elapsed;
          this._dropVelocityY = Math.abs(currentVelY) * 0.35 + 1.0;
          this._dropStartY = handTopY;
          this._dropStartTime = Date.now();
          this._bounceCount = 0;
        }
      }
      this._prevDropY = y;

      if (y <= WORLD.BALL_RADIUS) {
        if (this._bounceCount < 3) {
          this._bounceCount++;
          const bounceRatio = 0.3 / this._bounceCount;
          const impactVelocity = Math.abs(this._dropVelocityY - gravity * elapsed);
          this._bounceVelocityY = impactVelocity * bounceRatio;
          this._bounceStartTime = Date.now();
          this._bounceStartY = WORLD.BALL_RADIUS;
          this._dropStartTime = Date.now();
          this._dropStartY = WORLD.BALL_RADIUS;
          this._dropVelocityY = this._bounceVelocityY;

          // Squash on impact
          this.mesh.scale.set(1.3, 0.6, 1.3);
        }
        this.mesh.position.set(this._dropPosX, WORLD.BALL_RADIUS, this._dropPosZ);
      } else {
        this.mesh.position.set(this._dropPosX, y, this._dropPosZ);
        this.mesh.rotation.x += 0.15;
        this.mesh.rotation.z += 0.08;
      }

      // Recover from squash
      this.mesh.scale.lerp(new THREE.Vector3(1, 1, 1), 0.08);

      // Reset quaternion for dropped state
      this.mesh.quaternion.identity();
      this.trail.visible = false;

    } else {
      // Caught — settle onto palm surface
      const targetY = this._palmSurfaceY + WORLD.BALL_RADIUS;

      if (this._catchSettleT < 1) {
        // Settle speed: bouncy catch takes longer (ball bounces up first)
        const settleSpeed = this._bouncyCatch ? 2.0 : 4.0;
        this._catchSettleT = Math.min(this._catchSettleT + _deltaTime * settleSpeed, 1);
        const t = this._catchSettleT;

        let ease: number;
        if (this._bouncyCatch) {
          // Bouncy: ball hits palm, bounces up ~0.8 units, then settles
          if (t < 0.3) {
            ease = (t / 0.3) * (t / 0.3) * (3 - 2 * t / 0.3);
          } else if (t < 0.55) {
            // Bounce back up
            const bt = (t - 0.3) / 0.25;
            ease = 1 - Math.sin(bt * Math.PI) * 0.6;
          } else {
            // Final settle
            const st = (t - 0.55) / 0.45;
            ease = 1 - (1 - st) * (1 - st) * 0.12;
          }
        } else {
          // Normal: ease out with tiny bounce
          ease = t < 0.7
            ? (t / 0.7) * (t / 0.7) * (3 - 2 * t / 0.7)
            : 1 - Math.sin((t - 0.7) / 0.3 * Math.PI) * 0.08 * (1 - t);
        }
        const y = this._catchStartY + (targetY - this._catchStartY) * ease;

        this.mesh.position.set(this._handPosition.x, y, this._handPosition.z);

        // Squash on contact
        const squash = 1 - Math.max(0, 1 - t * 3) * 0.3;
        this.mesh.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      } else {
        this.mesh.position.set(this._handPosition.x, targetY, this._handPosition.z);
        this.mesh.scale.set(1, 1, 1);
      }

      this.mesh.quaternion.identity();
      this.trail.visible = false;
    }
  }

  private updateTrail(x: number, y: number, z: number): void {
    // Shift all positions back by one
    for (let i = this.trailLength - 1; i > 0; i--) {
      this.trailPositions[i * 3] = this.trailPositions[(i - 1) * 3];
      this.trailPositions[i * 3 + 1] = this.trailPositions[(i - 1) * 3 + 1];
      this.trailPositions[i * 3 + 2] = this.trailPositions[(i - 1) * 3 + 2];
    }
    // Current position at head
    this.trailPositions[0] = x;
    this.trailPositions[1] = y;
    this.trailPositions[2] = z;

    this.trailGeometry.attributes.position.needsUpdate = true;
    this.trailGeometry.computeBoundingSphere();
  }

  getWorldPosition(): THREE.Vector3 {
    return this.mesh.position.clone();
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.glowMesh.geometry.dispose();
    this.glowMaterial.dispose();
    this.stitchMesh.geometry.dispose();
    this.stitchMaterial.dispose();
    this.trailGeometry.dispose();
    (this.trail.material as THREE.Material).dispose();
  }
}
