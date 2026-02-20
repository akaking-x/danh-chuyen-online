import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { WORLD } from './SceneConfig';
import { Ground } from './Ground';
import { StickMesh } from './StickMesh';
import { BallMesh } from './BallMesh';
import { ParticleSystem } from './ParticleSystem';
import { RaycastPicker } from './RaycastPicker';
import { SwipeDetector, SwipeResult } from './SwipeDetector';
import { HandModel } from './HandModel';
import { LandingMarker } from './LandingMarker';
import { VirtualJoystick } from './VirtualJoystick';
import { SkyDome } from './SkyDome';
import { PostProcessing } from './PostProcessing';
import { RatingEffect } from './RatingEffect';
import type { StickState, BallState, GamePhase, TimingRating } from '@shared/types';

export class GameScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private ground: Ground;
  private sticks: StickMesh[] = [];
  private ball: BallMesh;
  private particles: ParticleSystem;
  private raycastPicker: RaycastPicker;
  private animFrameId = 0;
  private clock = new THREE.Clock();
  private _disposed = false;

  // Gesture/3D modules
  private swipeDetector: SwipeDetector;
  private handModel: HandModel;
  private opponentHand: HandModel;
  private landingMarker: LandingMarker;
  private joystick: VirtualJoystick;
  private skyDome: SkyDome;
  private postProcessing: PostProcessing;
  private ratingEffect: RatingEffect;
  private _landingTarget = { x: 0, z: 0 };
  private _ballLaunchTime = 0;
  private _ballAirTime = 0;

  // Camera micro-punch for pick effect
  private _cameraPunchY = 0;

  // Ambient dust particles
  private _dustPoints: THREE.Points;
  private _dustPositions: Float32Array;
  private _dustVelocities: Float32Array;
  private _dustCount = 60;

  // Turn control
  private _isMyTurn = false;

  // Augment effect flags
  private _invertControls = false;
  private _shakyHand = false;
  private _cameraShake = false;
  private _phantomBalls: THREE.Mesh[] = [];
  private _phantomTargets: { x: number; z: number }[] = [];
  private _phantomMarkers: LandingMarker[] = [];

  // New augment flags
  private _slowHand = false;
  private _wobbleCamera = false;
  private _jitterSticks = false;
  private _pulseSize = false;
  private _jumpySticks = false;
  private _reverseSwipe = false;
  private _dizzySpin = false;
  private _dizzyAngle = 0;
  private _slipperyHand = false;
  private _slipperyVel = { x: 0, z: 0 };
  private _freezeHand = false;
  private _freezeActive = false;
  private _freezeTimer = 0;
  private _freezePos = { x: 0, z: 0 };
  private _stickyJoystick = false;
  private _magnetSticks = false;
  private _disappearingBall = false;
  private _timeWarp = false;
  private _rotatingField = false;
  private _rotatingAngle = 0;
  private _invisibleHand = false;
  private _bouncyBall = false;
  private _spinningBall = false;
  private _handGravity = false;
  private _tinyMarker = false;
  private _noMarker = false;
  private _shrinkField = false;
  private _blackHole = false;
  private _wallMaze = false;
  private _wallMeshes: THREE.Mesh[] = [];
  private _fakeRating = false;

  constructor(private container: HTMLDivElement) {
    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Tone mapping handled by OutputPass in post-processing pipeline
    // Setting NoToneMapping on renderer prevents double tone-mapping
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000); // Black fallback (sky dome covers it)
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene
    this.scene = new THREE.Scene();
    // Fog matches horizon color
    this.scene.fog = new THREE.Fog(0x87ceeb, 20, 60);

    // Camera
    this.camera = new THREE.PerspectiveCamera(WORLD.CAMERA_FOV, 3 / 4, 0.1, 200);
    this.camera.position.set(...WORLD.CAMERA_POSITION);
    this.camera.lookAt(new THREE.Vector3(...WORLD.CAMERA_LOOK_AT));

    // OrbitControls - right-click/two-finger to orbit, scroll/pinch to zoom
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...WORLD.CAMERA_LOOK_AT);
    this.controls.enablePan = false;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 30;
    this.controls.minPolarAngle = 0.15;          // Nearly top-down allowed
    this.controls.maxPolarAngle = Math.PI / 3;   // Max 60° from vertical (no near-horizontal)
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    // Reserve left-click/single-finger for game interactions (stick picking)
    this.controls.mouseButtons = {
      LEFT: undefined as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.touches = {
      ONE: undefined as unknown as THREE.TOUCH,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };

    // Lighting
    this.setupLighting();

    // Sky dome
    this.skyDome = new SkyDome();
    this.scene.add(this.skyDome.mesh);

    // Ground
    this.ground = new Ground();
    this.scene.add(this.ground.mesh);

    // Ball
    this.ball = new BallMesh(this.scene);
    this.scene.add(this.ball.mesh);

    // Particles
    this.particles = new ParticleSystem(this.scene);

    // Raycaster
    this.raycastPicker = new RaycastPicker(this.camera);

    // 10 stick meshes
    for (let i = 0; i < 10; i++) {
      const stick = new StickMesh(i);
      this.sticks.push(stick);
      this.scene.add(stick.group);
    }
    this.raycastPicker.setSticks(this.sticks);

    // New modules
    this.swipeDetector = new SwipeDetector(this.renderer.domElement);
    this.handModel = new HandModel('player');
    this.scene.add(this.handModel.group);
    this.opponentHand = new HandModel('opponent');
    this.scene.add(this.opponentHand.group);
    this.landingMarker = new LandingMarker();
    this.scene.add(this.landingMarker.mesh);
    this.joystick = new VirtualJoystick(container);

    // Ambient dust particles — floating pollen/dust motes
    {
      const count = this._dustCount;
      this._dustPositions = new Float32Array(count * 3);
      this._dustVelocities = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        this._dustPositions[i * 3] = (Math.random() - 0.5) * 12;
        this._dustPositions[i * 3 + 1] = 0.5 + Math.random() * 6;
        this._dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 12;
        this._dustVelocities[i * 3] = (Math.random() - 0.5) * 0.15;
        this._dustVelocities[i * 3 + 1] = 0.02 + Math.random() * 0.06;
        this._dustVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.15;
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(this._dustPositions, 3));
      const dustMat = new THREE.PointsMaterial({
        size: 0.06,
        color: 0xfff8dc,
        transparent: true,
        opacity: 0.45,
        sizeAttenuation: true,
        depthWrite: false,
      });
      this._dustPoints = new THREE.Points(dustGeo, dustMat);
      this.scene.add(this._dustPoints);
    }

    // 3D rating text effect system
    this.ratingEffect = new RatingEffect(this.scene);

    // Post-processing pipeline (bloom, color grading, vignette, FXAA)
    this.postProcessing = new PostProcessing(this.renderer, this.scene, this.camera);

    // Resize
    this.resize();
    window.addEventListener('resize', this.resize);

    // Start loop
    this.animate();
  }

  private setupLighting(): void {
    // Hemisphere light — sky/ground gradient for natural outdoor ambient
    const hemiLight = new THREE.HemisphereLight(
      0x87ceeb,  // Sky blue
      0x556b2f,  // Dark olive green (ground bounce)
      0.6
    );
    hemiLight.position.set(0, 50, 0);
    this.scene.add(hemiLight);

    // Key light (sun) with soft shadows
    const dirLight = new THREE.DirectionalLight(0xfff5e0, 1.0);
    dirLight.position.set(4, 12, 6);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 35;
    dirLight.shadow.camera.left = -8;
    dirLight.shadow.camera.right = 8;
    dirLight.shadow.camera.top = 12;
    dirLight.shadow.camera.bottom = -6;
    dirLight.shadow.bias = -0.0002;
    dirLight.shadow.normalBias = 0.02;
    dirLight.shadow.radius = 3; // Soft shadow blur
    this.scene.add(dirLight);

    // Fill light — warm side light, no shadow
    const fillLight = new THREE.DirectionalLight(0xffd7a8, 0.35);
    fillLight.position.set(-4, 5, -2);
    this.scene.add(fillLight);

    // Rim/back light — warm highlight from behind for depth
    const backLight = new THREE.DirectionalLight(0xffeedd, 0.3);
    backLight.position.set(-2, 8, -8);
    this.scene.add(backLight);
  }

  private resize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postProcessing.resize(w, h, this.renderer.getPixelRatio());
  };

  private animate = (): void => {
    if (this._disposed) return;
    this.animFrameId = requestAnimationFrame(this.animate);

    let dt = Math.min(this.clock.getDelta(), 0.1);
    const time = Date.now();

    // TIME_WARP: vary animation speed — oscillates between 0.4x and 1.8x
    if (this._timeWarp) {
      const warpT = time * 0.001;
      const warpFactor = 1.1 + Math.sin(warpT * 0.8) * 0.5 + Math.sin(warpT * 2.3) * 0.2;
      dt *= Math.max(0.4, Math.min(1.8, warpFactor));
    }

    this.controls.update();
    this.ground.update(time);
    const handPos = this.handModel.getPosition();
    this.ball.setHandPosition(handPos.x, handPos.z);
    this.ball.setPalmSurfaceY(this.handModel.getPalmSurfaceY());
    this.ball.update(dt);
    for (const stick of this.sticks) {
      stick.update(dt);
      // Emit trailing sparkles for sticks still animating their pick
      if (stick.isPickAnimating()) {
        this.particles.emitPickTrail(stick.getWorldPosition());
      }
    }
    this.particles.update(dt);

    // Camera micro-punch spring-back
    if (this._cameraPunchY !== 0) {
      this.camera.position.y += this._cameraPunchY;
      this._cameraPunchY *= Math.max(0, 1 - dt * 10); // fast spring back
      if (Math.abs(this._cameraPunchY) < 0.001) this._cameraPunchY = 0;
    }

    // Update hand position from joystick — only when it's my turn
    if (this._isMyTurn) {
      const joyVec = this.joystick.getVector();
      // INVERT_CONTROLS: reverse joystick direction
      if (this._invertControls) {
        joyVec.x = -joyVec.x;
        joyVec.y = -joyVec.y;
      }
      // DIZZY_SPIN: rotate joystick input by changing angle
      if (this._dizzySpin) {
        this._dizzyAngle += dt * 1.5;
        const cos = Math.cos(this._dizzyAngle);
        const sin = Math.sin(this._dizzyAngle);
        const rx = joyVec.x * cos - joyVec.y * sin;
        const ry = joyVec.x * sin + joyVec.y * cos;
        joyVec.x = rx;
        joyVec.y = ry;
      }
      if (joyVec.x !== 0 || joyVec.y !== 0) {
        const pos = this.handModel.getPosition();
        // SLOW_HAND: reduce speed by 50%
        const speedMul = this._slowHand ? 0.5 : 1.0;
        const speed = WORLD.HAND_SPEED * dt * speedMul;
        let newX = pos.x + joyVec.x * speed;
        let newZ = pos.z - joyVec.y * speed;
        // SLIPPERY_HAND: add inertia
        if (this._slipperyHand) {
          this._slipperyVel.x += joyVec.x * speed * 0.3;
          this._slipperyVel.z += -joyVec.y * speed * 0.3;
        }
        this.handModel.setPosition(newX, newZ);
      }
      // SLIPPERY_HAND: apply residual velocity
      if (this._slipperyHand) {
        const pos = this.handModel.getPosition();
        this.handModel.setPosition(pos.x + this._slipperyVel.x, pos.z + this._slipperyVel.z);
        this._slipperyVel.x *= 0.92;
        this._slipperyVel.z *= 0.92;
      }
      // STICKY_JOYSTICK: slow return to center
      if (this._stickyJoystick) {
        // Joystick already handles this via VirtualJoystick
      }

      // SHAKY_HAND: random noise jitter (unpredictable, not sine-wave)
      if (this._shakyHand) {
        const shakeX = (Math.random() - 0.5) * 0.2;
        const shakeZ = (Math.random() - 0.5) * 0.2;
        const hp = this.handModel.getPosition();
        this.handModel.setPosition(hp.x + shakeX, hp.z + shakeZ);
      }

      // FREEZE_HAND: randomly lock hand for 1s
      if (this._freezeHand) {
        this._freezeTimer -= dt;
        if (this._freezeTimer <= 0) {
          const wasFrozen = this._freezeActive;
          this._freezeActive = !this._freezeActive;
          this._freezeTimer = this._freezeActive ? 1.0 : 1.5 + Math.random();
          // Save position when freeze starts
          if (!wasFrozen && this._freezeActive) {
            const pos = this.handModel.getPosition();
            this._freezePos = { x: pos.x, z: pos.z };
          }
        }
        // When frozen, snap hand back to saved position (cancel all movement)
        if (this._freezeActive) {
          this.handModel.setPosition(this._freezePos.x, this._freezePos.z);
        }
      }

      // HAND_GRAVITY: pull hand toward bottom-right
      if (this._handGravity) {
        const hp = this.handModel.getPosition();
        this.handModel.setPosition(hp.x + 0.1 * dt, hp.z + 0.15 * dt);
      }
    }

    // EARTHQUAKE: strong camera shake (additive offset, doesn't fight orbit controls)
    if (this._cameraShake) {
      const t = time * 0.001;
      this.camera.position.x += Math.sin(t * 17) * 0.03;
      this.camera.position.y += Math.sin(t * 23) * 0.02;
    }

    // WOBBLE_CAMERA: gentle camera oscillation (additive offset)
    if (this._wobbleCamera && !this._cameraShake) {
      const t = time * 0.001;
      this.camera.position.x += Math.sin(t * 1.5) * 0.04;
      this.camera.position.y += Math.cos(t * 1.2) * 0.03;
    }

    // JITTER_STICKS: sticks vibrate in place
    if (this._jitterSticks) {
      const t = time * 0.001;
      for (const stick of this.sticks) {
        if (!stick.isPicked()) {
          stick.setJitter(true, t);
        }
      }
    }

    // PULSE_SIZE: sticks pulse scale
    if (this._pulseSize) {
      const t = time * 0.001;
      for (const stick of this.sticks) {
        if (!stick.isPicked()) {
          stick.setPulseSize(true, t);
        }
      }
    }

    // JUMPY_STICKS: sticks hop randomly
    if (this._jumpySticks) {
      const t = time * 0.001;
      for (const stick of this.sticks) {
        if (!stick.isPicked()) {
          stick.setJumpy(true, t);
        }
      }
    }

    // MAGNET_STICKS: sticks attract toward center
    if (this._magnetSticks) {
      for (const stick of this.sticks) {
        if (!stick.isPicked()) {
          stick.setMagnetTarget(0, 0.75, dt);
        }
      }
    }

    // SHRINK_FIELD: compress stick positions toward center (50% closer)
    if (this._shrinkField) {
      const cx = 0, cz = 0.75;
      for (const stick of this.sticks) {
        if (!stick.isPicked()) {
          const dx = stick.group.position.x - cx;
          const dz = stick.group.position.z - cz;
          // Lerp toward 50% closer to center
          const targetX = cx + dx * 0.5;
          const targetZ = cz + dz * 0.5;
          stick.group.position.x += (targetX - stick.group.position.x) * dt * 3;
          stick.group.position.z += (targetZ - stick.group.position.z) * dt * 3;
        }
      }
    }

    // ROTATING_FIELD: rotate unpicked sticks around center
    if (this._rotatingField) {
      this._rotatingAngle += dt * 0.3;
      const cos = Math.cos(dt * 0.3);
      const sin = Math.sin(dt * 0.3);
      const cx = 0, cz = 0.75; // center of stick area
      for (const stick of this.sticks) {
        if (!stick.isPicked()) {
          const dx = stick.group.position.x - cx;
          const dz = stick.group.position.z - cz;
          stick.group.position.x = cx + dx * cos - dz * sin;
          stick.group.position.z = cz + dx * sin + dz * cos;
          stick.group.rotation.y += dt * 0.3;
        }
      }
    }

    // DISAPPEARING_BALL: chaotic ball + landing marker flicker
    if (this._disappearingBall) {
      const t = time * 0.001;
      const flicker = Math.sin(t * 8) + Math.sin(t * 13.7) + Math.sin(t * 21.3);
      const visible = flicker > 0.3; // visible ~55% of the time, unpredictable
      this.ball.mesh.visible = visible;
      // Landing marker fades with ball — dim when ball hidden, bright when visible
      if (this.landingMarker.mesh.visible) {
        this.landingMarker.mesh.traverse(child => {
          if (child instanceof THREE.Mesh && child.material) {
            (child.material as THREE.ShaderMaterial).opacity = visible ? 1.0 : 0.12;
          }
        });
      }
    } else {
      this.ball.mesh.visible = true;
    }

    // SPINNING_BALL: ball spins
    if (this._spinningBall) {
      this.ball.mesh.rotation.y += dt * 8;
      this.ball.mesh.rotation.x += dt * 4;
    }

    // INVISIBLE_HAND: ghost spirit shader (semi-transparent, not fully hidden)
    // (setGhostMode is called in setter, animate just keeps hand visible)

    // BLACK_HOLE: strong vortex pull toward center + sticks spin
    if (this._blackHole) {
      const cx = 0, cz = 0.75;
      for (const stick of this.sticks) {
        if (!stick.isPicked()) {
          const dx = cx - stick.group.position.x;
          const dz = cz - stick.group.position.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          // Strong pull (stronger when closer — vortex feel)
          const pull = 0.6 + 0.4 / (1 + dist);
          stick.group.position.x += dx * pull * dt;
          stick.group.position.z += dz * pull * dt;
          // Spin sticks as they're pulled in
          stick.group.rotation.y += dt * (2.0 + 1.0 / (0.3 + dist));
        }
      }
    }

    // PHANTOM_BALL: animate phantom balls + their landing markers
    if (this._phantomBalls.length > 0) {
      const elapsed = time - this._ballLaunchTime;
      const t = this._ballAirTime > 0 ? Math.min(elapsed / this._ballAirTime, 1) : 1;
      const shaderTime = time * 0.001;
      for (let i = 0; i < this._phantomBalls.length; i++) {
        const mesh = this._phantomBalls[i];
        const target = this._phantomTargets[i];
        if (!mesh || !target) continue;
        // Parabolic arc from start to target
        const startX = 0, startZ = 0;
        mesh.position.x = startX + (target.x - startX) * t;
        mesh.position.z = startZ + (target.z - startZ) * t;
        mesh.position.y = WORLD.BALL_START_Y + (WORLD.BALL_PEAK_Y - WORLD.BALL_START_Y) * 4 * t * (1 - t);
        mesh.visible = t < 1;
        // Update shader time uniform
        const mat = mesh.material as THREE.ShaderMaterial;
        if (mat.uniforms?.uTime) {
          mat.uniforms.uTime.value = shaderTime + i * 1.7;
        }
        // Update phantom landing marker progress + animation
        const marker = this._phantomMarkers[i];
        if (marker) {
          marker.update(time);
          marker.setProgress(t);
          marker.mesh.visible = t < 1;
        }
      }
    }

    // Update landing marker progress + animation
    this.landingMarker.update(time);
    if (this.landingMarker.mesh.visible && this._ballAirTime > 0) {
      const elapsed = time - this._ballLaunchTime;
      const t = Math.min(elapsed / this._ballAirTime, 1);
      this.landingMarker.setProgress(t);
    }

    // Update ambient dust
    {
      const count = this._dustCount;
      const pos = this._dustPositions;
      const vel = this._dustVelocities;
      const t = time * 0.001;
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        // Drift with gentle sine wobble
        pos[i3] += vel[i3] * dt + Math.sin(t * 0.7 + i) * 0.003;
        pos[i3 + 1] += vel[i3 + 1] * dt;
        pos[i3 + 2] += vel[i3 + 2] * dt + Math.cos(t * 0.5 + i * 0.7) * 0.003;
        // Wrap around bounds
        if (pos[i3 + 1] > 7) { pos[i3 + 1] = 0.5; pos[i3] = (Math.random() - 0.5) * 12; pos[i3 + 2] = (Math.random() - 0.5) * 12; }
        if (pos[i3] > 6) pos[i3] = -6;
        if (pos[i3] < -6) pos[i3] = 6;
        if (pos[i3 + 2] > 6) pos[i3 + 2] = -6;
        if (pos[i3 + 2] < -6) pos[i3 + 2] = 6;
      }
      this._dustPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Update hand model animations
    this.handModel.update(time);
    this.opponentHand.update(time);

    // Update sky dome (animated clouds)
    this.skyDome.update(time);

    // Update 3D rating text billboards
    this.ratingEffect.update(this.camera);

    // Render through post-processing pipeline
    this.postProcessing.render();
  };

  // === Public API ===

  updateSticks(stickStates: StickState[], phase: GamePhase, isMyTurn: boolean): void {
    const showTargets = phase === 'pick' && isMyTurn;
    for (const state of stickStates) {
      const stickMesh = this.sticks[state.index];
      if (stickMesh) {
        stickMesh.updateFromState(state);
        stickMesh.setTapTargetVisible(showTargets && !state.picked);
      }
    }
  }

  updateBall(ball: BallState): void {
    this.ball.updateFromState(ball);
    if (ball.landingTarget) {
      this._landingTarget = ball.landingTarget;
    }
    this._ballLaunchTime = ball.launchTime;
    this._ballAirTime = ball.airTime;
  }

  setBallPower(power: number): void {
    this.ball.setPeakHeight(power);
  }

  pickStickAt(clientX: number, clientY: number): number {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return this.raycastPicker.pick(clientX, clientY, rect);
  }

  triggerTossAnimation(): void {
    this.handModel.triggerTossAnimation();
  }

  triggerPickEffect(stickIndex: number): void {
    const stick = this.sticks[stickIndex];
    if (stick) {
      const pos = stick.getWorldPosition();
      this.particles.emitPickBurst(pos);
      this._cameraPunchY = 0.02;
    }
  }

  triggerConfetti(): void {
    this.particles.emitConfetti(new THREE.Vector3(0, 3, 0));
  }

  triggerSparkle(): void {
    this.particles.emitSparkle(this.ball.getWorldPosition());
  }

  triggerRatingEffect(rating: TimingRating): void {
    // 3D floating text for all ratings
    this.ratingEffect.trigger(rating);

    if (rating === 'perfect') {
      this.triggerSparkle();
      this.postProcessing.triggerPulse();
    } else if (rating === 'good') {
      this.triggerSparkle();
    }
  }

  triggerPerfectPulse(): void {
    this.postProcessing.triggerPulse();
  }

  resetSticks(): void {
    for (const stick of this.sticks) {
      stick.reset();
    }
  }

  setOrbitEnabled(enabled: boolean): void {
    if (enabled) {
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      this.controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      };
    } else {
      this.controls.mouseButtons = {
        LEFT: undefined as unknown as THREE.MOUSE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      this.controls.touches = {
        ONE: undefined as unknown as THREE.TOUCH,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      };
    }
  }

  setIsMyTurn(isMyTurn: boolean): void {
    this._isMyTurn = isMyTurn;
  }

  // Show hand + joystick for the entire game (not just catch)
  setGameActive(active: boolean): void {
    if (active) {
      this.handModel.setVisible(true);
      this.handModel.setPosition(0, 0.75);
      this.joystick.enable();
    } else {
      this.handModel.setVisible(false);
      this.joystick.disable();
    }
  }

  // Swipe (toss phase)
  enableSwipe(onSwipe: (result: SwipeResult) => void): void {
    this.swipeDetector.enable(onSwipe);
  }

  disableSwipe(): void {
    this.swipeDetector.disable();
  }

  // Hand model (catch phase)
  showHand(visible: boolean): void {
    this.handModel.setVisible(visible);
    if (visible) {
      // Reset hand to center of landing area
      this.handModel.setPosition(0, 0.75);
    }
  }

  getHandPosition(): { x: number; z: number } {
    return this.handModel.getPosition();
  }

  setHandCatchFeedback(rating: TimingRating): void {
    this.handModel.setCatchFeedback(rating);
  }

  // Landing marker
  showLandingMarker(x: number, z: number): void {
    if (this._noMarker) return; // NO_MARKER: hide completely
    this.landingMarker.setTarget(x, z);
    this.landingMarker.setVisible(true);
    // MOVING_TARGET: also redirect ball trajectory mid-flight
    this._landingTarget = { x, z };
    this.ball.setLandingTarget(x, z);
  }

  hideLandingMarker(): void {
    this.landingMarker.setVisible(false);
  }

  // Joystick (catch phase)
  enableJoystick(): void {
    this.joystick.enable();
  }

  disableJoystick(): void {
    this.joystick.disable();
  }

  // Opponent hand (golden spirit)
  showOpponentHand(visible: boolean): void {
    this.opponentHand.setVisible(visible);
  }

  setOpponentHandPosition(x: number, z: number): void {
    this.opponentHand.setPosition(x, z);
  }

  // Ghost sticks
  setGhostSticks(indices: number[]): void {
    for (const stick of this.sticks) {
      stick.setGhost(indices.includes(stick.stickIndex));
    }
  }

  clearGhostSticks(): void {
    for (const stick of this.sticks) {
      stick.setGhost(false);
    }
  }

  // Blindfold: hide/show all unpicked sticks + shader overlay
  setBlindfold(active: boolean): void {
    for (const stick of this.sticks) {
      if (!stick.isPicked()) {
        stick.setHidden(active);
      }
    }
    this.postProcessing.setBlindfold(active ? 1.0 : 0.0);
  }

  // Scramble: animate sticks to new positions
  animateScramble(stickStates: import('@shared/types').StickState[]): void {
    for (const state of stickStates) {
      const stickMesh = this.sticks[state.index];
      if (stickMesh && !state.picked) {
        const worldPos = WORLD.normalizedToWorld(state.position.x, state.position.y);
        stickMesh.animateToPosition(worldPos.x, worldPos.z, state.angle);
      }
    }
  }

  // === Augment Effect Methods ===

  setInvertControls(invert: boolean): void {
    this._invertControls = invert;
  }

  setShakyHand(active: boolean): void {
    this._shakyHand = active;
  }

  setShrinkSticks(active: boolean): void {
    for (const stick of this.sticks) {
      stick.setShrunk(active);
    }
  }

  setRunningSticks(active: boolean): void {
    for (const stick of this.sticks) {
      stick.setDrifting(active);
    }
  }

  setCameraShake(active: boolean): void {
    this._cameraShake = active;
  }

  setPhantomTargets(targets: { x: number; z: number }[] | null): void {
    // Clear existing phantom balls + markers
    this.clearPhantomBalls();

    if (!targets || targets.length === 0) return;

    this._phantomTargets = targets;
    for (const target of targets) {
      const geo = new THREE.SphereGeometry(WORLD.BALL_RADIUS, 24, 24);
      // Ghostly phantom shader — translucent, pulsing, Fresnel rim glow
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(0xc41e3a) },
          uGlowColor: { value: new THREE.Color(0xff4466) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vWorldPos;
          void main() {
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uColor;
          uniform vec3 uGlowColor;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vWorldPos;
          void main() {
            // Fresnel rim
            float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.5);
            // Animated noise-like distortion
            float noise = sin(vWorldPos.x * 12.0 + uTime * 3.0)
                        * sin(vWorldPos.y * 15.0 - uTime * 2.5)
                        * sin(vWorldPos.z * 10.0 + uTime * 1.8);
            float flicker = 0.6 + noise * 0.25;
            // Pulse
            float pulse = 0.7 + sin(uTime * 5.0) * 0.3;
            // Core color fading toward transparent center
            vec3 color = mix(uColor, uGlowColor, fresnel);
            float alpha = (0.25 + fresnel * 0.6) * flicker * pulse;
            gl_FragColor = vec4(color, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, WORLD.BALL_START_Y, 0);
      this.scene.add(mesh);
      this._phantomBalls.push(mesh);

      // Create phantom landing marker at this target
      const marker = new LandingMarker();
      marker.setTarget(target.x, target.z);
      marker.setVisible(true);
      this.scene.add(marker.mesh);
      this._phantomMarkers.push(marker);
    }
  }

  // === New Augment Effect Setters ===

  setSlowHand(active: boolean): void { this._slowHand = active; }

  setWobbleCamera(active: boolean): void {
    this._wobbleCamera = active;
  }

  setJitterSticks(active: boolean): void {
    this._jitterSticks = active;
    if (!active) {
      for (const stick of this.sticks) stick.setJitter(false, 0);
    }
  }

  setPulseSize(active: boolean): void {
    this._pulseSize = active;
    if (!active) {
      for (const stick of this.sticks) stick.setPulseSize(false, 0);
    }
  }

  setJumpySticks(active: boolean): void {
    this._jumpySticks = active;
    if (!active) {
      for (const stick of this.sticks) stick.setJumpy(false, 0);
    }
  }

  setReverseSwipe(active: boolean): void {
    this._reverseSwipe = active;
    this.swipeDetector.setReverse(active);
  }

  setDizzySpin(active: boolean): void {
    this._dizzySpin = active;
    if (!active) this._dizzyAngle = 0;
  }

  setSlipperyHand(active: boolean): void {
    this._slipperyHand = active;
    if (!active) { this._slipperyVel.x = 0; this._slipperyVel.z = 0; }
  }

  setFreezeHand(active: boolean): void {
    this._freezeHand = active;
    if (!active) { this._freezeActive = false; this._freezeTimer = 0; }
  }

  setStickyJoystick(active: boolean): void {
    this._stickyJoystick = active;
    this.joystick.setSticky(active);
  }

  setMagnetSticks(active: boolean): void { this._magnetSticks = active; }

  setDisappearingBall(active: boolean): void {
    this._disappearingBall = active;
    if (!active) this.ball.mesh.visible = true;
  }

  setTimeWarp(active: boolean): void { this._timeWarp = active; }

  setRotatingField(active: boolean): void {
    this._rotatingField = active;
    if (!active) this._rotatingAngle = 0;
  }

  setInvisibleHand(active: boolean): void {
    this._invisibleHand = active;
    this.handModel.setGhostMode(active);
  }

  setBouncyBall(active: boolean): void {
    this._bouncyBall = active;
    this.ball.setBouncyCatch(active);
  }

  setSpinningBall(active: boolean): void { this._spinningBall = active; }

  setHandGravity(active: boolean): void { this._handGravity = active; }

  setTinyMarker(active: boolean): void {
    this._tinyMarker = active;
    this.landingMarker.mesh.scale.setScalar(active ? 0.5 : 1.0);
  }

  setNoMarker(active: boolean): void {
    this._noMarker = active;
  }

  setShrinkField(active: boolean): void {
    this._shrinkField = active;
    // Compression is applied per-frame in animate loop
  }

  setBlackHole(active: boolean): void { this._blackHole = active; }

  setWallMaze(active: boolean): void {
    this._wallMaze = active;
    // Clear existing walls
    for (const m of this._wallMeshes) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this._wallMeshes = [];
    if (active) {
      // Add random box walls between sticks
      const wallGeo = new THREE.BoxGeometry(0.15, 0.5, 1.5);
      const wallMat = new THREE.MeshToonMaterial({ color: 0x8b4513, transparent: true, opacity: 0.6 });
      for (let i = 0; i < 4; i++) {
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.position.set(
          (Math.random() - 0.5) * 3,
          0.25,
          Math.random() * 2
        );
        wall.rotation.y = Math.random() * Math.PI;
        this.scene.add(wall);
        this._wallMeshes.push(wall);
      }
    }
  }

  setFakeRating(active: boolean): void { this._fakeRating = active; }

  // === Shader-based augment effects (via PostProcessing) ===

  setFogEffect(active: boolean): void {
    this.postProcessing.setFog(active ? 1.0 : 0.0);
  }

  triggerFlashBangEffect(): void {
    this.postProcessing.triggerFlashBang();
  }

  setDimLightEffect(active: boolean): void {
    this.postProcessing.setDimLight(active ? 1.0 : 0.0);
  }

  setBlurVisionEffect(active: boolean): void {
    this.postProcessing.setBlurVision(active ? 1.0 : 0.0);
  }

  setGrayscaleEffect(active: boolean): void {
    this.postProcessing.setGrayscale(active ? 1.0 : 0.0);
  }

  setTunnelVisionEffect(active: boolean): void {
    this.postProcessing.setTunnelVision(active ? 1.0 : 0.0);
  }

  setScreenGlitchEffect(active: boolean): void {
    this.postProcessing.setScreenGlitch(active ? 1.0 : 0.0);
  }

  clearPhantomBalls(): void {
    for (const mesh of this._phantomBalls) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this._phantomBalls = [];
    this._phantomTargets = [];
    // Clean up phantom landing markers
    for (const marker of this._phantomMarkers) {
      this.scene.remove(marker.mesh);
      marker.dispose();
    }
    this._phantomMarkers = [];
  }

  getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  dispose(): void {
    this._disposed = true;
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.resize);

    this.clearPhantomBalls();
    this.setWallMaze(false); // Clean up wall meshes
    this._dustPoints.geometry.dispose();
    (this._dustPoints.material as THREE.Material).dispose();
    this.controls.dispose();
    this.ground.dispose();
    this.ball.dispose();
    for (const stick of this.sticks) {
      stick.dispose();
    }
    this.particles.dispose();
    this.swipeDetector.dispose();
    this.handModel.dispose();
    this.opponentHand.dispose();
    this.landingMarker.dispose();
    this.joystick.dispose();
    this.skyDome.dispose();
    this.ratingEffect.dispose();
    this.postProcessing.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
