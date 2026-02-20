import * as THREE from 'three';

/**
 * Holographic landing marker — small glowing reticle with animated rings,
 * light rays, and pulse effects. Bloom-friendly HDR output.
 */
export class LandingMarker {
  readonly mesh: THREE.Group;
  private material: THREE.ShaderMaterial;
  private progress = 0;
  private baseScale = 1.4;

  constructor() {
    this.mesh = new THREE.Group();
    this.mesh.visible = false;

    const planeGeo = new THREE.PlaneGeometry(1.8, 1.8);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uColor1: { value: new THREE.Color(0xff4444) },
        uColor2: { value: new THREE.Color(0xffcc00) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uProgress;
        uniform float uTime;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        varying vec2 vUv;

        #define PI 3.14159265

        // Smooth ring
        float ring(float r, float center, float width) {
          return smoothstep(center - width, center, r)
               * (1.0 - smoothstep(center, center + width, r));
        }

        void main() {
          vec2 uv = vUv - 0.5;
          float r = length(uv) * 2.0;
          float angle = atan(uv.y, uv.x);

          // === Outer glow ring (rotating) ===
          float outerRing = ring(r, 0.82, 0.05);
          // Rotating dash segments
          float rotAngle = angle + uTime * 1.5;
          float segments = mod(rotAngle, PI / 4.0) / (PI / 4.0);
          float dash = smoothstep(0.1, 0.2, segments) * (1.0 - smoothstep(0.7, 0.8, segments));
          outerRing *= dash;

          // === Middle ring (pulsing) ===
          float pulse = 0.8 + sin(uTime * 4.0) * 0.2;
          float midRing = ring(r, 0.55, 0.025) * pulse;

          // === Inner crosshair (small, crisp) ===
          float cross = 0.0;
          // Horizontal + vertical thin bars (only near center)
          float hBar = (1.0 - smoothstep(0.008, 0.018, abs(uv.y)))
                     * smoothstep(0.05, 0.08, abs(uv.x))
                     * (1.0 - smoothstep(0.18, 0.22, abs(uv.x)));
          float vBar = (1.0 - smoothstep(0.008, 0.018, abs(uv.x)))
                     * smoothstep(0.05, 0.08, abs(uv.y))
                     * (1.0 - smoothstep(0.18, 0.22, abs(uv.y)));
          cross = max(hBar, vBar);

          // === Center dot (small, bright) ===
          float centerDot = 1.0 - smoothstep(0.0, 0.035, r);

          // === Soft radial glow (bloom-friendly) ===
          float glow = exp(-r * r * 8.0) * 0.4;

          // === Light rays (rotating outward) ===
          float rayAngle = angle - uTime * 0.8;
          float rays = pow(abs(cos(rayAngle * 4.0)), 32.0);
          float rayMask = smoothstep(0.3, 0.5, r) * (1.0 - smoothstep(0.7, 0.9, r));
          float rayEffect = rays * rayMask * 0.25;

          // === Sonar pulse (expanding ring) ===
          float sonarT = fract(uTime * 0.6);
          float sonarR = sonarT * 1.0;
          float sonarRing = ring(r, sonarR, 0.02) * (1.0 - sonarT);

          // Combine all shapes
          float shape = outerRing + midRing + cross + centerDot + glow + rayEffect + sonarRing;

          // Progress: intensity ramps up as ball descends
          float intensity = 0.3 + uProgress * 0.7;

          // Color: animated gradient between red and gold
          float colorMix = sin(uTime * 2.5) * 0.5 + 0.5;
          vec3 color = mix(uColor1, uColor2, colorMix);

          // HDR output for bloom glow on center and rings
          float hdrBoost = centerDot * 1.5 + glow * 2.0;
          color += color * hdrBoost;

          float alpha = clamp(shape * intensity, 0.0, 1.0);
          if (alpha < 0.005) discard;

          gl_FragColor = vec4(color * (1.0 + hdrBoost * 0.3), alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const plane = new THREE.Mesh(planeGeo, this.material);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = 0.01;
    this.mesh.add(plane);
  }

  setTarget(x: number, z: number): void {
    this.mesh.position.x = x;
    this.mesh.position.z = z;
    this.progress = 0;
  }

  setProgress(t: number): void {
    this.progress = Math.max(0, Math.min(1, t));
    // Shrinks as ball descends — less dramatic than before
    const scale = this.baseScale * (1 - this.progress * 0.35);
    this.mesh.scale.set(scale, scale, scale);
    this.material.uniforms.uProgress.value = this.progress;
  }

  setVisible(visible: boolean): void {
    this.mesh.visible = visible;
    if (visible) {
      this.progress = 0;
      this.mesh.scale.set(this.baseScale, this.baseScale, this.baseScale);
      this.material.uniforms.uProgress.value = 0;
    }
  }

  update(time: number): void {
    if (!this.mesh.visible) return;
    this.material.uniforms.uTime.value = time * 0.001;
  }

  dispose(): void {
    this.mesh.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    });
    this.material.dispose();
  }
}
