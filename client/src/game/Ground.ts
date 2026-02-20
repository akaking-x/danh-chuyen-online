import * as THREE from 'three';

// Procedural ground shader — noise-based color variation with dirt patches
const groundVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const groundFragmentShader = /* glsl */ `
  uniform vec3 uGrassColor;
  uniform vec3 uGrassDark;
  uniform vec3 uDirtColor;
  uniform vec3 uDirtDark;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  // Simple hash noise
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  // Value noise
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);

    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));

    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // FBM (fractal brownian motion)
  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * noise(p);
      p *= 2.1;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 wp = vWorldPos.xz;

    // Large-scale grass color variation
    float n1 = fbm(wp * 0.3);
    vec3 grass = mix(uGrassDark, uGrassColor, n1);

    // Dirt patches — larger noise scale
    float dirtNoise = fbm(wp * 0.12 + 42.0);
    float dirtMask = smoothstep(0.52, 0.62, dirtNoise);

    // Small dirt specks
    float specks = noise(wp * 2.5 + 17.0);
    dirtMask += smoothstep(0.72, 0.78, specks) * 0.3;
    dirtMask = clamp(dirtMask, 0.0, 1.0);

    vec3 dirt = mix(uDirtDark, uDirtColor, noise(wp * 0.8));

    // Mix grass and dirt
    vec3 color = mix(grass, dirt, dirtMask * 0.4);

    // Subtle micro-detail variation
    float micro = noise(wp * 8.0);
    color *= 0.92 + micro * 0.16;

    // Distance fade to fog-friendly color (avoid hard edges)
    float dist = length(wp);
    float fogFade = smoothstep(20.0, 60.0, dist);
    vec3 fogColor = mix(uGrassColor, vec3(0.40, 0.62, 0.38), 0.5);
    color = mix(color, fogColor, fogFade);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export class Ground {
  readonly mesh: THREE.Group;
  private groundMaterial: THREE.ShaderMaterial;

  constructor() {
    this.mesh = new THREE.Group();

    // Procedural textured ground plane
    const geometry = new THREE.PlaneGeometry(200, 200, 1, 1);
    this.groundMaterial = new THREE.ShaderMaterial({
      vertexShader: groundVertexShader,
      fragmentShader: groundFragmentShader,
      uniforms: {
        uGrassColor: { value: new THREE.Color(0x6aad4e) },
        uGrassDark: { value: new THREE.Color(0x3f7a2a) },
        uDirtColor: { value: new THREE.Color(0xa08865) },
        uDirtDark: { value: new THREE.Color(0x6e5a3a) },
        uTime: { value: 0 },
      },
    });

    const plane = new THREE.Mesh(geometry, this.groundMaterial);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = 0;
    plane.receiveShadow = true;
    this.mesh.add(plane);
  }

  update(_time: number): void {
    // Ground shader is static, no per-frame updates needed
  }

  dispose(): void {
    this.groundMaterial.dispose();
    this.mesh.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) child.material.dispose();
      }
    });
  }
}
