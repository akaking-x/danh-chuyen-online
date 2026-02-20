import * as THREE from 'three';
import { WORLD } from './SceneConfig';

// ─── Shaders ────────────────────────────────────────────────

const GRASS_VERTEX = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uWindStrength;

  varying vec2 vUv;
  varying float vNoiseSeed;

  void main() {
    vUv = uv;

    // Taper blade toward tip in local space
    vec3 pos = position;
    float taper = 1.0 - pow(uv.y, 1.3);
    pos.x *= taper;

    // Apply instance transform to get world position
    #ifdef USE_INSTANCING
      vec4 worldPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
      // Extract a per-instance seed from the instance matrix translation
      vNoiseSeed = instanceMatrix[3][0] * 7.3 + instanceMatrix[3][2] * 13.1;
    #else
      vec4 worldPos = modelMatrix * vec4(pos, 1.0);
      vNoiseSeed = 0.0;
    #endif

    // Wind animation — stronger at blade tip (uv.y²)
    float windBend = pow(uv.y, 2.0);

    // Primary wind wave
    float phase1 = uTime * 1.4 + worldPos.x * 0.6 + worldPos.z * 0.4;
    float wind1 = sin(phase1) * uWindStrength * windBend;

    // Secondary cross-wind for organic feel
    float phase2 = uTime * 0.9 + worldPos.x * 0.3 - worldPos.z * 0.8;
    float wind2 = cos(phase2) * uWindStrength * 0.4 * windBend;

    // Gusty variation using low-freq noise-like modulation
    float gustPhase = uTime * 0.3 + worldPos.x * 0.1 + worldPos.z * 0.15;
    float gust = (sin(gustPhase) * 0.5 + 0.5) * 0.5 + 0.5; // 0.5 to 1.0

    worldPos.x += wind1 * gust;
    worldPos.z += wind2 * gust;

    // Slight vertical compression when bent (blades lean, don't stretch)
    worldPos.y -= abs(wind1 * gust) * 0.15 * windBend;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const GRASS_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform vec3 uBaseColor;
  uniform vec3 uTipColor;
  uniform vec3 uShadowColor;

  varying vec2 vUv;
  varying float vNoiseSeed;

  void main() {
    // ── Blade shape (procedural alpha cutout) ──
    // Full width at base, tapers to point at tip
    float taper = 1.0 - pow(vUv.y, 1.3);
    float bladeHalfWidth = taper * 0.48;
    float edgeDist = abs(vUv.x - 0.5);

    // Soft edge with anti-aliasing
    float alpha = 1.0 - smoothstep(bladeHalfWidth - 0.06, bladeHalfWidth + 0.01, edgeDist);

    // Soften the very tip to avoid hard pixel edge
    alpha *= smoothstep(1.0, 0.88, vUv.y);

    if (alpha < 0.1) discard;

    // ── Color ──
    // Gradient from base to tip
    float heightMix = pow(vUv.y, 0.7);
    vec3 grassColor = mix(uBaseColor, uTipColor, heightMix);

    // Per-instance color variation using seed
    float colorVar = fract(sin(vNoiseSeed * 43758.5453) * 0.5 + 0.5);
    grassColor = mix(grassColor, grassColor * (0.85 + colorVar * 0.3), 0.5);

    // Subtle hue shift per instance (some blades more yellow, some more blue-green)
    float hueShift = fract(sin(vNoiseSeed * 12.9898) * 43758.5453);
    grassColor.r += (hueShift - 0.5) * 0.04;
    grassColor.b += (0.5 - hueShift) * 0.03;

    // ── Fake ambient occlusion ──
    // Dark at very base, lightens as we go up
    float ao = smoothstep(0.0, 0.3, vUv.y);
    grassColor = mix(uShadowColor, grassColor, 0.4 + 0.6 * ao);

    // Slight center-line highlight (simulates translucency / light through blade)
    float centerHighlight = 1.0 - abs(vUv.x - 0.5) * 2.0;
    grassColor += vec3(0.02, 0.03, 0.01) * centerHighlight * vUv.y;

    gl_FragColor = vec4(grassColor, alpha);
  }
`;

// ─── Grass clump geometry builder ────────────────────────────

function createGrassClumpGeometry(
  width: number,
  height: number,
  heightSegments: number,
  planeCount: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let p = 0; p < planeCount; p++) {
    const angle = (p / planeCount) * Math.PI; // 0°, 60°, 120° for 3 planes
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const baseIndex = positions.length / 3;

    for (let iy = 0; iy <= heightSegments; iy++) {
      const v = iy / heightSegments;
      const y = v * height;
      for (let ix = 0; ix <= 1; ix++) {
        const u = ix;
        const localX = (u - 0.5) * width;
        // Rotate around Y axis
        const x = localX * cos;
        const z = localX * sin;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    // Triangles
    for (let iy = 0; iy < heightSegments; iy++) {
      const a = baseIndex + iy * 2;
      const b = baseIndex + iy * 2 + 1;
      const c = baseIndex + (iy + 1) * 2;
      const d = baseIndex + (iy + 1) * 2 + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  return geometry;
}

// ─── GrassSystem class ───────────────────────────────────────

export class GrassSystem {
  readonly mesh: THREE.InstancedMesh;
  private material: THREE.ShaderMaterial;

  constructor(count: number = 4000) {
    // 3 intersecting planes per clump, 5 height segments for smooth wind curve
    const geometry = createGrassClumpGeometry(0.14, 0.32, 5, 3);

    this.material = new THREE.ShaderMaterial({
      vertexShader: GRASS_VERTEX,
      fragmentShader: GRASS_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uWindStrength: { value: 0.1 },
        uBaseColor: { value: new THREE.Color(0x3a7530) },
        uTipColor: { value: new THREE.Color(0x7ec850) },
        uShadowColor: { value: new THREE.Color(0x1d3a15) },
      },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: true,
      alphaTest: 0.1,
    });

    this.mesh = new THREE.InstancedMesh(geometry, this.material, count);
    this.mesh.frustumCulled = false; // We cover the whole ground
    this.mesh.receiveShadow = false;
    this.mesh.castShadow = false;

    // Distribute grass instances
    this.scatter(count);
  }

  private scatter(count: number): void {
    const dummy = new THREE.Object3D();
    const spreadX = WORLD.WIDTH * 4;
    const spreadZ = WORLD.DEPTH * 4;

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * spreadX;
      const z = (Math.random() - 0.5) * spreadZ;
      const rotY = Math.random() * Math.PI * 2;
      const scaleXZ = 0.7 + Math.random() * 0.6;   // 0.7–1.3 width variation
      const scaleY = 0.6 + Math.random() * 0.8;     // 0.6–1.4 height variation

      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      dummy.updateMatrix();

      this.mesh.setMatrixAt(i, dummy.matrix);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(time: number): void {
    this.material.uniforms.uTime.value = time * 0.001; // convert ms → seconds
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
