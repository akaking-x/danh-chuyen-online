import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

// ─── Shared fullscreen vertex shader ─────────────────────

const fullscreenVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// ─── Color Grading + Vignette (combined single pass) ───────

const ColorGradingVignetteShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignetteStrength: { value: 0.3 },
    uWarmth: { value: 0.06 },
    uContrast: { value: 1.05 },
    uSaturation: { value: 1.08 },
  },
  vertexShader: fullscreenVert,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignetteStrength;
    uniform float uWarmth;
    uniform float uContrast;
    uniform float uSaturation;
    varying vec2 vUv;

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);

      // Warm color grading — slight orange tint lift
      color.r += uWarmth;
      color.g += uWarmth * 0.4;

      // Contrast
      color.rgb = (color.rgb - 0.5) * uContrast + 0.5;

      // Saturation
      float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
      color.rgb = mix(vec3(luma), color.rgb, uSaturation);

      // Vignette — darken edges
      vec2 uv = vUv - 0.5;
      float dist = length(uv);
      float vignette = 1.0 - smoothstep(0.3, 0.85, dist) * uVignetteStrength;
      color.rgb *= vignette;

      gl_FragColor = color;
    }
  `,
};

// ─── Radial Pulse Effect (triggered on perfect catch) ──────

const RadialPulseShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uProgress: { value: 0.0 },
    uActive: { value: 0.0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
  },
  vertexShader: fullscreenVert,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uProgress;
    uniform float uActive;
    uniform vec2 uCenter;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      vec2 dir = uv - uCenter;
      float dist = length(dir);

      float ringPos = uProgress * 1.2;
      float ringWidth = 0.08 + uProgress * 0.06;
      float ring = smoothstep(ringPos - ringWidth, ringPos, dist)
                 * (1.0 - smoothstep(ringPos, ringPos + ringWidth, dist));

      float fade = 1.0 - uProgress;
      float strength = ring * fade * uActive;

      vec2 distortedUv = uv + normalize(dir + 0.001) * strength * 0.02;
      vec4 color = texture2D(tDiffuse, distortedUv);
      color.rgb += vec3(0.15, 0.12, 0.05) * strength * 2.0;

      gl_FragColor = color;
    }
  `,
};

// ─── Augment Effects Shader (all debuff visuals in one pass) ──

const AugmentEffectsShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0.0 },

    // Effect intensities (0.0 = off, 1.0 = full)
    uBlindfold: { value: 0.0 },
    uFog: { value: 0.0 },
    uFlashBang: { value: 0.0 },
    uDimLight: { value: 0.0 },
    uBlurVision: { value: 0.0 },
    uGrayscale: { value: 0.0 },
    uTunnelVision: { value: 0.0 },
    uScreenGlitch: { value: 0.0 },
  },
  vertexShader: fullscreenVert,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;

    uniform float uBlindfold;
    uniform float uFog;
    uniform float uFlashBang;
    uniform float uDimLight;
    uniform float uBlurVision;
    uniform float uGrayscale;
    uniform float uTunnelVision;
    uniform float uScreenGlitch;

    varying vec2 vUv;

    // Simple hash for noise
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    // Value noise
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

    // FBM for fog
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = vUv;
      vec2 texel = 1.0 / uResolution;

      // ── SCREEN_GLITCH: dynamic animated glitch distortion ──
      if (uScreenGlitch > 0.0) {
        float t = uTime;

        // Animated scanline bands that shift over time
        float band = sin(vUv.y * 40.0 + t * 8.0) * sin(vUv.y * 17.0 - t * 3.0);
        float scanline = smoothstep(0.7, 1.0, band);
        uv.x += scanline * 0.04 * sin(t * 15.0) * uScreenGlitch;

        // Rolling wave distortion — continuous horizontal wobble
        float wave = sin(vUv.y * 12.0 + t * 6.0) * sin(t * 2.3) * 0.015;
        uv.x += wave * uScreenGlitch;

        // Periodic large glitch burst — smooth sine envelope
        float burstEnv = pow(max(0.0, sin(t * 1.7)), 12.0);
        uv.y += burstEnv * sin(t * 47.0) * 0.04 * uScreenGlitch;
        uv.x += burstEnv * sin(t * 31.0 + vUv.y * 5.0) * 0.06 * uScreenGlitch;

        // Horizontal tear slices — animated position
        float tearY = fract(t * 0.4) * 1.2 - 0.1;
        float tearBand = smoothstep(0.0, 0.02, abs(vUv.y - tearY) - 0.03);
        uv.x += (1.0 - tearBand) * sin(t * 20.0) * 0.08 * uScreenGlitch;

        // Pixelation stutter — brief moments of blockiness
        float stutterPulse = pow(max(0.0, sin(t * 3.5)), 20.0);
        if (stutterPulse > 0.5) {
          uv = floor(uv * 8.0) / 8.0;
        }
      }

      // ── BLUR_VISION: multi-sample box blur ──
      vec4 color;
      if (uBlurVision > 0.0) {
        // 13-tap blur kernel
        float radius = 4.0 * uBlurVision;
        vec4 sum = vec4(0.0);
        float total = 0.0;
        for (float x = -2.0; x <= 2.0; x += 1.0) {
          for (float y = -2.0; y <= 2.0; y += 1.0) {
            float w = 1.0 - length(vec2(x, y)) * 0.15;
            sum += texture2D(tDiffuse, uv + vec2(x, y) * texel * radius) * w;
            total += w;
          }
        }
        color = sum / total;
      } else {
        color = texture2D(tDiffuse, uv);
      }

      // ── SCREEN_GLITCH: animated chromatic aberration ──
      if (uScreenGlitch > 0.0) {
        // Pulsing chromatic aberration — oscillates in strength
        float abPulse = 3.0 + sin(uTime * 4.0) * 3.0 + pow(max(0.0, sin(uTime * 1.7)), 12.0) * 8.0;
        float aberration = abPulse * texel.x * uScreenGlitch;
        color.r = texture2D(tDiffuse, uv + vec2(aberration, 0.0)).r;
        color.b = texture2D(tDiffuse, uv - vec2(aberration, 0.0)).b;

        // Rolling scanlines
        float scanlinePattern = sin((vUv.y + uTime * 0.3) * uResolution.y * 1.5) * 0.5 + 0.5;
        color.rgb *= 0.85 + scanlinePattern * 0.15 * uScreenGlitch;

        // Animated color shift — smooth cycling
        float huePhase = sin(uTime * 2.5) * 0.5 + 0.5;
        color.r += huePhase * 0.15 * uScreenGlitch;
        color.g -= huePhase * 0.08 * uScreenGlitch;
        color.b += (1.0 - huePhase) * 0.1 * uScreenGlitch;

        // Smooth brightness flicker
        float brightnessFlicker = 0.9 + sin(uTime * 7.0) * 0.05 + sin(uTime * 13.0) * 0.05;
        color.rgb *= brightnessFlicker;
      }

      // ── GRAYSCALE ──
      if (uGrayscale > 0.0) {
        float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
        color.rgb = mix(color.rgb, vec3(luma), uGrayscale);
      }

      // ── DIM_LIGHT: darken everything ──
      if (uDimLight > 0.0) {
        color.rgb *= 1.0 - uDimLight * 0.6;
      }

      // ── FOG: animated procedural fog ──
      if (uFog > 0.0) {
        vec2 fogUv = vUv * 3.0 + vec2(uTime * 0.05, uTime * 0.03);
        float fogDensity = fbm(fogUv) * 0.7 + fbm(fogUv * 2.0 + 1.5) * 0.3;
        fogDensity = smoothstep(0.15, 0.85, fogDensity);

        // Distance from center — lighter at edges
        float centerDist = length(vUv - 0.5);
        float edgeFade = smoothstep(0.0, 0.5, centerDist);

        vec3 fogColor = vec3(0.85, 0.88, 0.92); // Cool white fog
        float fogAlpha = fogDensity * (0.55 + edgeFade * 0.2) * uFog;
        color.rgb = mix(color.rgb, fogColor, fogAlpha);
      }

      // ── TUNNEL_VISION: aggressive radial darkening ──
      if (uTunnelVision > 0.0) {
        float dist = length(vUv - 0.5);
        float tunnel = smoothstep(0.15, 0.4, dist) * uTunnelVision;
        color.rgb *= 1.0 - tunnel * 0.95;
      }

      // ── BLINDFOLD: near-black overlay ──
      if (uBlindfold > 0.0) {
        color.rgb *= 1.0 - uBlindfold * 0.92;
      }

      // ── FLASH_BANG: white flash (animated fade) ──
      if (uFlashBang > 0.0) {
        color.rgb = mix(color.rgb, vec3(1.0), uFlashBang);
      }

      gl_FragColor = color;
    }
  `,
};

// ─── PostProcessing class ─────────────────────────────────

export class PostProcessing {
  private composer: EffectComposer;
  private fxaaPass: ShaderPass;
  private radialPulsePass: ShaderPass;
  private augmentPass: ShaderPass;
  private _pulseActive = false;
  private _pulseStartTime = 0;
  private readonly PULSE_DURATION = 400; // ms

  // Flash bang animation
  private _flashBangActive = false;
  private _flashBangStart = 0;
  private readonly FLASH_DURATION = 1000;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
  ) {
    this.composer = new EffectComposer(renderer);

    // 1. Render pass
    const renderPass = new RenderPass(scene, camera);
    this.composer.addPass(renderPass);

    // 2. Bloom
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.35, 0.3, 0.85,
    );
    this.composer.addPass(bloomPass);

    // 3. Radial pulse (toggled on perfect catch)
    this.radialPulsePass = new ShaderPass(RadialPulseShader);
    this.radialPulsePass.enabled = false;
    this.composer.addPass(this.radialPulsePass);

    // 4. Augment effects (debuff visuals)
    this.augmentPass = new ShaderPass(AugmentEffectsShader);
    this.composer.addPass(this.augmentPass);

    // 5. Color grading + vignette
    const colorGradingPass = new ShaderPass(ColorGradingVignetteShader);
    this.composer.addPass(colorGradingPass);

    // 6. Output pass
    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);

    // 7. FXAA
    this.fxaaPass = new ShaderPass(FXAAShader);
    this.composer.addPass(this.fxaaPass);

    this.resize(renderer.domElement.width, renderer.domElement.height, renderer.getPixelRatio());
  }

  // ── Radial Pulse ──

  triggerPulse(): void {
    this._pulseActive = true;
    this._pulseStartTime = Date.now();
    this.radialPulsePass.enabled = true;
    this.radialPulsePass.uniforms.uActive.value = 1.0;
    this.radialPulsePass.uniforms.uProgress.value = 0.0;
  }

  // ── Augment Effect Controls ──

  setBlindfold(intensity: number): void {
    this.augmentPass.uniforms.uBlindfold.value = intensity;
  }

  setFog(intensity: number): void {
    this.augmentPass.uniforms.uFog.value = intensity;
  }

  triggerFlashBang(): void {
    this._flashBangActive = true;
    this._flashBangStart = Date.now();
    this.augmentPass.uniforms.uFlashBang.value = 1.0;
  }

  setDimLight(intensity: number): void {
    this.augmentPass.uniforms.uDimLight.value = intensity;
  }

  setBlurVision(intensity: number): void {
    this.augmentPass.uniforms.uBlurVision.value = intensity;
  }

  setGrayscale(intensity: number): void {
    this.augmentPass.uniforms.uGrayscale.value = intensity;
  }

  setTunnelVision(intensity: number): void {
    this.augmentPass.uniforms.uTunnelVision.value = intensity;
  }

  setScreenGlitch(intensity: number): void {
    this.augmentPass.uniforms.uScreenGlitch.value = intensity;
  }

  // ── Render ──

  render(): void {
    const time = Date.now() * 0.001;
    this.augmentPass.uniforms.uTime.value = time;

    // Pulse animation
    if (this._pulseActive) {
      const elapsed = Date.now() - this._pulseStartTime;
      const progress = Math.min(elapsed / this.PULSE_DURATION, 1.0);
      this.radialPulsePass.uniforms.uProgress.value = progress;

      if (progress >= 1.0) {
        this._pulseActive = false;
        this.radialPulsePass.enabled = false;
        this.radialPulsePass.uniforms.uActive.value = 0.0;
      }
    }

    // Flash bang fade animation
    if (this._flashBangActive) {
      const elapsed = Date.now() - this._flashBangStart;
      const t = Math.min(elapsed / this.FLASH_DURATION, 1.0);
      // Quick flash then fade: peak at 0.1, then ease out
      const intensity = t < 0.1 ? 1.0 : Math.max(0, 1.0 - (t - 0.1) / 0.9);
      this.augmentPass.uniforms.uFlashBang.value = intensity;

      if (t >= 1.0) {
        this._flashBangActive = false;
        this.augmentPass.uniforms.uFlashBang.value = 0.0;
      }
    }

    this.composer.render();
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.composer.setSize(width, height);

    if (this.fxaaPass.uniforms['resolution']) {
      this.fxaaPass.uniforms['resolution'].value.set(
        1 / (width * pixelRatio),
        1 / (height * pixelRatio),
      );
    }

    this.augmentPass.uniforms.uResolution.value.set(
      width * pixelRatio,
      height * pixelRatio,
    );
  }

  dispose(): void {
    this.composer.dispose();
  }
}
