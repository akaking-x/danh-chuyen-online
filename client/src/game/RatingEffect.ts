import * as THREE from 'three';

/**
 * 3D rating text effect — canvas-rendered text on a sprite with
 * glow shader, scale bounce, float-up, and fade-out animation.
 */

interface RatingConfig {
  text: string;
  color: string;
  glowColor: string;
}

const RATING_CONFIGS: Record<string, RatingConfig> = {
  perfect: { text: 'Tuyệt vời!', color: '#FFD700', glowColor: '#FFAA00' },
  good: { text: 'Tốt lắm!', color: '#4CAF50', glowColor: '#66FF66' },
  ok: { text: 'Được!', color: '#FF9800', glowColor: '#FFCC44' },
  miss: { text: 'Trượt!', color: '#F44336', glowColor: '#FF6644' },
};

const ANIM_DURATION = 1800; // ms

export class RatingEffect {
  private scene: THREE.Scene;
  private activeSprites: { mesh: THREE.Mesh; startTime: number; material: THREE.ShaderMaterial }[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  trigger(rating: string, position?: THREE.Vector3): void {
    const config = RATING_CONFIGS[rating];
    if (!config) return;

    // Render text to canvas
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 512;
    canvas.height = 128;

    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Text setup
    ctx.font = 'bold 64px "Baloo 2", "Quicksand", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Outer glow (multiple passes for thick glow)
    ctx.shadowColor = config.glowColor;
    ctx.shadowBlur = 20;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = config.glowColor;
    ctx.fillText(config.text, 256, 64);
    ctx.fillText(config.text, 256, 64);

    // Stroke (dark outline)
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 4;
    ctx.strokeText(config.text, 256, 64);

    // Main fill
    ctx.fillStyle = config.color;
    ctx.fillText(config.text, 256, 64);

    // Bright center highlight
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillText(config.text, 256, 64);

    // Create texture
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    // Parse CSS color to vec3
    const cssColor = new THREE.Color(config.color);
    const glowCol = new THREE.Color(config.glowColor);

    // Shader material for glow + animation
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: texture },
        uTime: { value: 0.0 },
        uProgress: { value: 0.0 },
        uGlowColor: { value: glowCol },
        uBaseColor: { value: cssColor },
      },
      vertexShader: /* glsl */ `
        uniform float uProgress;
        uniform float uTime;
        varying vec2 vUv;

        void main() {
          vUv = uv;

          // Scale bounce: quick enlarge then settle
          float t = uProgress;
          float scaleBounce = t < 0.15
            ? mix(0.3, 1.3, t / 0.15)
            : t < 0.3
              ? mix(1.3, 1.0, (t - 0.15) / 0.15)
              : 1.0 - (t - 0.3) * 0.15;
          scaleBounce = max(scaleBounce, 0.3);

          vec3 pos = position * scaleBounce;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexture;
        uniform float uProgress;
        uniform float uTime;
        uniform vec3 uGlowColor;
        uniform vec3 uBaseColor;
        varying vec2 vUv;

        void main() {
          vec4 texColor = texture2D(uTexture, vUv);

          // Early discard for transparent pixels
          if (texColor.a < 0.01) discard;

          // Add shimmer/sparkle wave across text
          float shimmer = sin(vUv.x * 20.0 - uTime * 8.0) * 0.15 + 0.85;
          texColor.rgb *= shimmer;

          // HDR boost for bloom (bright areas glow)
          float luminance = dot(texColor.rgb, vec3(0.299, 0.587, 0.114));
          texColor.rgb += uGlowColor * luminance * 0.6;

          // Fade out (last 40% of animation)
          float fadeStart = 0.6;
          float fade = uProgress > fadeStart
            ? 1.0 - (uProgress - fadeStart) / (1.0 - fadeStart)
            : 1.0;

          texColor.a *= fade;

          // Flash on entry (first 10%)
          if (uProgress < 0.1) {
            float flash = 1.0 - uProgress / 0.1;
            texColor.rgb += vec3(1.0) * flash * 0.5;
          }

          gl_FragColor = texColor;
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    // Create billboard plane
    const geo = new THREE.PlaneGeometry(3.2, 0.8);
    const mesh = new THREE.Mesh(geo, material);

    // Position: above playing area
    const pos = position || new THREE.Vector3(0, 4.5, 0);
    mesh.position.copy(pos);

    // Billboard: always face camera (handled via lookAt in update)
    mesh.renderOrder = 999;

    this.scene.add(mesh);
    this.activeSprites.push({
      mesh,
      startTime: Date.now(),
      material,
    });
  }

  update(camera: THREE.Camera): void {
    const now = Date.now();
    const toRemove: number[] = [];

    for (let i = 0; i < this.activeSprites.length; i++) {
      const sprite = this.activeSprites[i];
      const elapsed = now - sprite.startTime;
      const progress = Math.min(elapsed / ANIM_DURATION, 1.0);

      // Billboard: face camera
      sprite.mesh.lookAt(camera.position);

      // Float upward
      sprite.mesh.position.y += 0.003;

      // Update shader
      sprite.material.uniforms.uProgress.value = progress;
      sprite.material.uniforms.uTime.value = elapsed * 0.001;

      if (progress >= 1.0) {
        toRemove.push(i);
      }
    }

    // Clean up completed effects
    for (let i = toRemove.length - 1; i >= 0; i--) {
      const idx = toRemove[i];
      const sprite = this.activeSprites[idx];
      this.scene.remove(sprite.mesh);
      sprite.mesh.geometry.dispose();
      sprite.material.dispose();
      (sprite.material.uniforms.uTexture.value as THREE.Texture).dispose();
      this.activeSprites.splice(idx, 1);
    }
  }

  dispose(): void {
    for (const sprite of this.activeSprites) {
      this.scene.remove(sprite.mesh);
      sprite.mesh.geometry.dispose();
      sprite.material.dispose();
      (sprite.material.uniforms.uTexture.value as THREE.Texture).dispose();
    }
    this.activeSprites = [];
  }
}
