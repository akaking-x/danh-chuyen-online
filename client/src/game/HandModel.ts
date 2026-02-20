import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LANDING_AREA } from '@shared/constants';
import type { TimingRating } from '@shared/types';

// ── Shared vertex shader ──
const handVertexShader = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

// ── Skin toon fragment ──
const skinFragmentShader = /* glsl */ `
uniform vec3 uSkinBase;
uniform vec3 uSkinShadow;
uniform vec3 uSkinHighlight;
uniform vec3 uLightDir;
uniform float uTime;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uLightDir);
  float NdotL = dot(N, L);

  float edge1 = smoothstep(0.35, 0.45, NdotL);
  float edge2 = smoothstep(-0.20, -0.10, NdotL);
  float toon = mix(0.3, mix(0.6, 1.0, edge1), edge2);

  vec3 color = mix(uSkinShadow, uSkinBase, toon);

  vec3 R = reflect(-L, N);
  float spec = pow(max(dot(R, vViewDir), 0.0), 24.0);
  color = mix(color, uSkinHighlight, spec * 0.35 * step(0.5, toon));

  float sss = smoothstep(-0.3, 0.2, NdotL) * (1.0 - smoothstep(0.2, 0.5, NdotL));
  color += vec3(0.15, 0.04, 0.02) * sss;

  float fresnel = pow(1.0 - max(dot(N, vViewDir), 0.0), 3.0);
  color += vec3(1.0, 0.85, 0.7) * fresnel * 0.18;

  gl_FragColor = vec4(color, 1.0);
}
`;

// ── Golden spirit fragment (for opponent) ──
const spiritFragmentShader = /* glsl */ `
uniform float uTime;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);

  // Fresnel rim glow
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);

  // Golden palette
  vec3 goldBright = vec3(1.0, 0.85, 0.2);
  vec3 goldCore = vec3(0.95, 0.7, 0.1);
  vec3 goldDark = vec3(0.6, 0.4, 0.05);

  // Shimmer wave
  float shimmer = sin(uTime * 4.0 + N.x * 8.0 + N.z * 6.0) * 0.12 + 0.88;

  // Body color: golden core with bright rim
  vec3 color = mix(goldCore, goldBright, rim) * shimmer;

  // Inner shadow
  float NdotUp = dot(N, vec3(0.0, 1.0, 0.0));
  color = mix(goldDark, color, smoothstep(-0.3, 0.3, NdotUp));

  // Transparency: semi-transparent core, opaque rim
  float alpha = 0.35 + rim * 0.55;

  // Sparkle flecks
  float sparkle = pow(sin(uTime * 15.0 + N.y * 20.0 + N.x * 30.0), 16.0);
  color += vec3(1.0, 1.0, 0.8) * sparkle * 0.4;

  gl_FragColor = vec4(color, alpha);
}
`;

// Hand container height above ground
const HAND_Y = 0.65;

/** Loads and manages the low-poly hand GLB. mode='player' or 'opponent' */
export class HandModel {
  readonly group: THREE.Group;
  private handContainer: THREE.Group;
  private catchRing: THREE.Mesh | null = null;
  private ringShader: THREE.ShaderMaterial | null = null;
  private shaderMaterial: THREE.ShaderMaterial;
  private ghostMaterial: THREE.ShaderMaterial | null = null;
  private _ghostMode = false;
  private _feedbackFade = 0;
  private feedbackTimeout: ReturnType<typeof setTimeout> | null = null;
  private _loaded = false;
  private _palmSurfaceY = HAND_Y + 0.2;
  private readonly _isOpponent: boolean;

  // Toss animation state
  private _tossAnimActive = false;
  private _tossAnimStart = 0;
  private _tossAnimY = 0;

  constructor(mode: 'player' | 'opponent' = 'player') {
    this._isOpponent = mode === 'opponent';
    this.group = new THREE.Group();
    this.handContainer = new THREE.Group();
    this.group.add(this.handContainer);

    if (this._isOpponent) {
      // Golden spirit shader
      this.shaderMaterial = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: handVertexShader,
        fragmentShader: spiritFragmentShader,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
    } else {
      // Skin shader
      this.shaderMaterial = new THREE.ShaderMaterial({
        uniforms: {
          uSkinBase:      { value: new THREE.Color(0xf0b890) },
          uSkinShadow:    { value: new THREE.Color(0xc47a5a) },
          uSkinHighlight: { value: new THREE.Color(0xffeedd) },
          uLightDir:      { value: new THREE.Vector3(4, 12, 6).normalize() },
          uTime:          { value: 0 },
        },
        vertexShader: handVertexShader,
        fragmentShader: skinFragmentShader,
        side: THREE.DoubleSide,
      });

      // Ghost spirit material (for INVISIBLE_HAND augment)
      this.ghostMaterial = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: handVertexShader,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec3 N = normalize(vNormal);
            vec3 V = normalize(vViewDir);
            float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
            float flicker = 0.7 + sin(uTime * 6.0 + N.x * 10.0) * 0.15;
            vec3 ghostColor = vec3(0.7, 0.85, 1.0); // pale blue
            vec3 color = ghostColor * (0.3 + rim * 0.7) * flicker;
            float alpha = (0.08 + rim * 0.22) * flicker;
            gl_FragColor = vec4(color, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
    }

    // Load GLB model
    const loader = new GLTFLoader();
    loader.load(
      '/models/low-poly-hand.glb',
      (gltf) => {
        const model = gltf.scene;

        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.material = this.shaderMaterial;
            child.castShadow = !this._isOpponent;
            child.receiveShadow = false;
          }
        });

        // Reset embedded transforms
        model.position.set(0, 0, 0);
        model.rotation.set(0, 0, 0);
        model.scale.set(1, 1, 1);

        // Center geometry
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());

        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.translate(-center.x, -center.y, -center.z);
          }
        });

        // Scale — target width ~0.8
        const targetWidth = 0.8;
        const uniformScale = targetWidth / size.x;
        this.handContainer.scale.set(uniformScale, uniformScale, uniformScale);

        // Rotation: Z=PI flips palm face-up. No Y rotation = fingers point +Z (away from camera)
        this.handContainer.rotation.set(0, 0, Math.PI);
        this.handContainer.position.y = HAND_Y;

        const scaledHalfHeight = (size.y * uniformScale) / 2;
        this._palmSurfaceY = HAND_Y + scaledHalfHeight;

        this.handContainer.add(model);
        this._loaded = true;
      },
      undefined,
      (err) => console.error('[HAND] Failed to load:', err),
    );

    // Catch zone ring (player only) — shader-based glow ring
    if (!this._isOpponent) {
      const ringPlaneGeo = new THREE.PlaneGeometry(2.0, 2.0);
      this.ringShader = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(0x4caf50) },
          uOpacity: { value: 0.6 },
          uFeedback: { value: 0.0 },
          uFeedbackColor: { value: new THREE.Color(0xffd700) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uFeedback;
          uniform vec3 uFeedbackColor;
          varying vec2 vUv;

          #define PI 3.14159265

          float ring(float r, float center, float w) {
            return smoothstep(center - w, center, r)
                 * (1.0 - smoothstep(center, center + w, r));
          }

          void main() {
            vec2 uv = vUv - 0.5;
            float r = length(uv) * 2.0;
            float angle = atan(uv.y, uv.x);

            // Outer rotating dashed ring
            float outerR = ring(r, 0.78, 0.035);
            float rotAngle = angle + uTime * 2.0;
            float dash = smoothstep(0.15, 0.25, fract(rotAngle / (PI / 5.0)))
                       * (1.0 - smoothstep(0.65, 0.75, fract(rotAngle / (PI / 5.0))));
            float outer = outerR * dash;

            // Main ring with glow
            float mainR = ring(r, 0.58, 0.04);
            float pulse = 0.7 + sin(uTime * 3.5) * 0.3;
            mainR *= pulse;

            // Soft inner glow
            float innerGlow = exp(-pow((r - 0.55) * 4.0, 2.0)) * 0.35;

            // Center soft disc (very subtle)
            float centerGlow = exp(-r * r * 12.0) * 0.15;

            // Sonar expanding ring
            float sonarT = fract(uTime * 0.4);
            float sonarR = 0.3 + sonarT * 0.5;
            float sonar = ring(r, sonarR, 0.015) * (1.0 - sonarT) * 0.5;

            // 4 cardinal direction tick marks
            float ticks = 0.0;
            for (int i = 0; i < 4; i++) {
              float a = float(i) * PI / 2.0;
              float cosA = cos(a);
              float sinA = sin(a);
              float proj = uv.x * cosA + uv.y * sinA;
              float perp = abs(-uv.x * sinA + uv.y * cosA);
              float tick = step(0.28, proj) * step(proj, 0.38) * (1.0 - smoothstep(0.005, 0.015, perp));
              ticks = max(ticks, tick);
            }

            float shape = outer + mainR + innerGlow + centerGlow + sonar + ticks * 0.7;

            // Color: blend base with feedback color
            vec3 color = mix(uColor, uFeedbackColor, uFeedback);

            // HDR boost for bloom on the main ring
            float hdr = mainR * 1.5 + outer * 0.5;
            color += color * hdr;

            float alpha = clamp(shape * uOpacity, 0.0, 1.0);
            if (alpha < 0.005) discard;

            gl_FragColor = vec4(color, alpha);
          }
        `,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.catchRing = new THREE.Mesh(ringPlaneGeo, this.ringShader);
      this.catchRing.rotation.x = -Math.PI / 2;
      this.catchRing.position.y = 0.008;
      this.group.add(this.catchRing);
    }

    this.group.visible = false;
  }

  getPalmSurfaceY(): number {
    return this._palmSurfaceY + this.group.position.y;
  }

  setPosition(x: number, z: number): void {
    const margin = 2.0;
    this.group.position.x = Math.max(LANDING_AREA.minX - margin, Math.min(LANDING_AREA.maxX + margin, x));
    this.group.position.z = Math.max(LANDING_AREA.minZ - margin, Math.min(LANDING_AREA.maxZ + margin, z));
  }

  getPosition(): { x: number; z: number } {
    return { x: this.group.position.x, z: this.group.position.z };
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  setGhostMode(active: boolean): void {
    if (this._isOpponent || !this.ghostMaterial) return;
    if (active === this._ghostMode) return;
    this._ghostMode = active;
    const mat = active ? this.ghostMaterial : this.shaderMaterial;
    this.handContainer.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.material = mat;
      }
    });
  }

  triggerTossAnimation(): void {
    this._tossAnimActive = true;
    this._tossAnimStart = Date.now();
    this._tossAnimY = 0;
  }

  setCatchFeedback(rating: TimingRating): void {
    if (!this.ringShader) return;
    const colors: Record<string, number> = {
      perfect: 0xffd700, good: 0x4caf50, ok: 0xff9800, miss: 0xf44336,
    };
    (this.ringShader.uniforms.uFeedbackColor.value as THREE.Color).setHex(colors[rating] || 0x4caf50);
    this.ringShader.uniforms.uFeedback.value = 1.0;
    this.ringShader.uniforms.uOpacity.value = 0.9;
    this._feedbackFade = 1.0;

    if (this.feedbackTimeout) clearTimeout(this.feedbackTimeout);
    this.feedbackTimeout = setTimeout(() => {
      // Will fade back in update()
    }, 800);
  }

  update(time: number): void {
    if (!this.group.visible) return;

    const t = time * 0.001;

    // Update ghost material time
    if (this._ghostMode && this.ghostMaterial) {
      this.ghostMaterial.uniforms.uTime.value = t;
    }

    // Update ring shader time + fade feedback
    if (this.ringShader) {
      this.ringShader.uniforms.uTime.value = t;
      if (this._feedbackFade > 0) {
        this._feedbackFade = Math.max(0, this._feedbackFade - 0.015);
        this.ringShader.uniforms.uFeedback.value = this._feedbackFade;
        this.ringShader.uniforms.uOpacity.value = 0.6 + this._feedbackFade * 0.3;
      }
    }

    // Toss animation (overrides idle breathing while active)
    if (this._tossAnimActive) {
      const elapsed = Date.now() - this._tossAnimStart;
      if (elapsed < 150) {
        // Phase 1: quick upswing (ease-out)
        const t = elapsed / 150;
        this._tossAnimY = 0.8 * (1 - (1 - t) * (1 - t)); // ease-out quadratic
      } else if (elapsed < 400) {
        // Phase 2: ease back down (smoothstep)
        const t = (elapsed - 150) / 250;
        const s = t * t * (3 - 2 * t); // smoothstep
        this._tossAnimY = 0.8 * (1 - s);
      } else {
        this._tossAnimY = 0;
        this._tossAnimActive = false;
      }
      this.group.position.y = this._tossAnimY;
    } else {
      // Subtle idle breathing
      this.group.position.y = Math.sin(time * 0.002) * 0.015;
    }

    // Update shader time
    this.shaderMaterial.uniforms.uTime.value = t;
  }

  dispose(): void {
    if (this.feedbackTimeout) clearTimeout(this.feedbackTimeout);
    this.shaderMaterial.dispose();
    this.ringShader?.dispose();
    this.catchRing?.geometry.dispose();
    this.group.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) child.material.dispose();
      }
    });
  }
}
