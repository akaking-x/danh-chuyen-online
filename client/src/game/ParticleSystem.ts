import * as THREE from 'three';

// ─── Custom particle vertex shader ─────────────────────────

const particleVertexShader = /* glsl */ `
attribute float aSize;
attribute float aRotation;
attribute float aType; // 0 = confetti, 1 = sparkle
attribute float aLife;

varying vec3 vColor;
varying float vRotation;
varying float vType;
varying float vLife;

void main() {
  vColor = color;
  vRotation = aRotation;
  vType = aType;
  vLife = aLife;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (300.0 / -mvPosition.z);
  gl_PointSize = clamp(gl_PointSize, 1.0, 64.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

// ─── Custom particle fragment shader ────────────────────────

const particleFragmentShader = /* glsl */ `
varying vec3 vColor;
varying float vRotation;
varying float vType;
varying float vLife;

// Rotate UV around center
vec2 rotateUV(vec2 uv, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec2(
    c * (uv.x - 0.5) - s * (uv.y - 0.5) + 0.5,
    s * (uv.x - 0.5) + c * (uv.y - 0.5) + 0.5
  );
}

// Soft rounded rectangle SDF
float roundedRect(vec2 uv, vec2 size, float radius) {
  vec2 d = abs(uv - 0.5) - size * 0.5 + radius;
  return length(max(d, 0.0)) - radius;
}

// 4-pointed star shape
float star4(vec2 uv) {
  vec2 p = uv - 0.5;
  // Rotate 45 degrees for second cross
  float d1 = abs(p.x) + abs(p.y);
  float d2 = max(abs(p.x), abs(p.y));
  float star = min(d1 * 0.7, d2);
  return star;
}

void main() {
  vec2 uv = gl_PointCoord;
  float alpha = 0.0;

  if (vType < 0.5) {
    // ── Confetti: soft rounded rectangle ──
    vec2 rotUv = rotateUV(uv, vRotation);
    float d = roundedRect(rotUv, vec2(0.7, 0.45), 0.08);
    alpha = 1.0 - smoothstep(-0.02, 0.02, d);
  } else {
    // ── Sparkle: 4-pointed star ──
    vec2 rotUv = rotateUV(uv, vRotation);
    float d = star4(rotUv);
    alpha = 1.0 - smoothstep(0.05, 0.15, d);
    // Extra bright center
    float center = 1.0 - smoothstep(0.0, 0.08, length(uv - 0.5));
    alpha = max(alpha, center);
  }

  // Fade out with life
  alpha *= smoothstep(0.0, 0.15, vLife);

  if (alpha < 0.05) discard;

  gl_FragColor = vec4(vColor, alpha * 0.9);
}
`;

// ─── Particle data ─────────────────────────────────────────

interface ParticleData {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
  size: number;
  rotation: number;
  rotationSpeed: number;
  type: number; // 0 = confetti, 1 = sparkle
}

// ─── ParticleSystem class ──────────────────────────────────

export class ParticleSystem {
  private particles: ParticleData[] = [];
  private points: THREE.Points;
  private geometry: THREE.BufferGeometry;
  private maxParticles = 200;

  // Buffer arrays
  private positions: Float32Array;
  private colors: Float32Array;
  private sizes: Float32Array;
  private rotations: Float32Array;
  private types: Float32Array;
  private lives: Float32Array;

  constructor(scene: THREE.Scene) {
    this.positions = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);
    this.sizes = new Float32Array(this.maxParticles);
    this.rotations = new Float32Array(this.maxParticles);
    this.types = new Float32Array(this.maxParticles);
    this.lives = new Float32Array(this.maxParticles);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aRotation', new THREE.BufferAttribute(this.rotations, 1));
    this.geometry.setAttribute('aType', new THREE.BufferAttribute(this.types, 1));
    this.geometry.setAttribute('aLife', new THREE.BufferAttribute(this.lives, 1));

    const material = new THREE.ShaderMaterial({
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
    });

    this.points = new THREE.Points(this.geometry, material);
    scene.add(this.points);
  }

  emitConfetti(origin: THREE.Vector3): void {
    const confettiColors = [0xc41e3a, 0xffd700, 0x4caf50, 0xff6b35, 0xdaa520, 0x2196f3];
    for (let i = 0; i < 80; i++) {
      if (this.particles.length >= this.maxParticles) break;
      this.particles.push({
        position: origin.clone().add(new THREE.Vector3(
          (Math.random() - 0.5) * 0.5,
          Math.random() * 0.3,
          (Math.random() - 0.5) * 0.5,
        )),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 5,
          4 + Math.random() * 5,
          (Math.random() - 0.5) * 5,
        ),
        life: 2.5,
        maxLife: 2.5,
        color: new THREE.Color(confettiColors[Math.floor(Math.random() * confettiColors.length)]),
        size: 0.06 + Math.random() * 0.12,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 8,
        type: 0, // confetti
      });
    }
  }

  emitSparkle(origin: THREE.Vector3): void {
    for (let i = 0; i < 30; i++) {
      if (this.particles.length >= this.maxParticles) break;
      this.particles.push({
        position: origin.clone(),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 3,
          1.5 + Math.random() * 4,
          (Math.random() - 0.5) * 3,
        ),
        life: 1.2,
        maxLife: 1.2,
        color: new THREE.Color(Math.random() > 0.5 ? 0xffd700 : 0xffffff),
        size: 0.04 + Math.random() * 0.08,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 4,
        type: 1, // sparkle
      });
    }
  }

  emitPickBurst(origin: THREE.Vector3): void {
    const pickColors = [0xffd700, 0xffffff, 0xffec8b, 0xffc125];
    for (let i = 0; i < 12; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const angle = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const speed = 1.5 + Math.random() * 1.5;
      this.particles.push({
        position: origin.clone().add(new THREE.Vector3(
          (Math.random() - 0.5) * 0.1,
          Math.random() * 0.1,
          (Math.random() - 0.5) * 0.1,
        )),
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          0.8 + Math.random() * 1.2,
          Math.sin(angle) * speed,
        ),
        life: 0.6,
        maxLife: 0.6,
        color: new THREE.Color(pickColors[Math.floor(Math.random() * pickColors.length)]),
        size: 0.03 + Math.random() * 0.05,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 6,
        type: 1, // sparkle
      });
    }
  }

  emitPickTrail(origin: THREE.Vector3): void {
    for (let i = 0; i < 2; i++) {
      if (this.particles.length >= this.maxParticles) break;
      this.particles.push({
        position: origin.clone().add(new THREE.Vector3(
          (Math.random() - 0.5) * 0.15,
          -0.05,
          (Math.random() - 0.5) * 0.15,
        )),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.3,
          -0.2 + Math.random() * 0.3,
          (Math.random() - 0.5) * 0.3,
        ),
        life: 0.4,
        maxLife: 0.4,
        color: new THREE.Color(Math.random() > 0.5 ? 0xffd700 : 0xffffff),
        size: 0.02 + Math.random() * 0.03,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 3,
        type: 1, // sparkle
      });
    }
  }

  update(deltaTime: number): void {
    const gravity = -9.8;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= deltaTime;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.velocity.y += gravity * deltaTime;
      p.position.addScaledVector(p.velocity, deltaTime);
      p.rotation += p.rotationSpeed * deltaTime;
    }

    for (let i = 0; i < this.maxParticles; i++) {
      if (i < this.particles.length) {
        const p = this.particles[i];
        const lifeFrac = p.life / p.maxLife;
        this.positions[i * 3] = p.position.x;
        this.positions[i * 3 + 1] = p.position.y;
        this.positions[i * 3 + 2] = p.position.z;
        this.colors[i * 3] = p.color.r;
        this.colors[i * 3 + 1] = p.color.g;
        this.colors[i * 3 + 2] = p.color.b;
        this.sizes[i] = p.size * lifeFrac;
        this.rotations[i] = p.rotation;
        this.types[i] = p.type;
        this.lives[i] = lifeFrac;
      } else {
        this.sizes[i] = 0;
        this.lives[i] = 0;
      }
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    (this.geometry.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aRotation as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aType as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aLife as THREE.BufferAttribute).needsUpdate = true;
    this.geometry.setDrawRange(0, Math.min(this.particles.length, this.maxParticles));
  }

  dispose(): void {
    this.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
