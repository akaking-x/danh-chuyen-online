import * as THREE from 'three';

const skyVertexShader = /* glsl */ `
varying vec3 vWorldPosition;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const skyFragmentShader = /* glsl */ `
uniform vec3 uTopColor;
uniform vec3 uHorizonColor;
uniform vec3 uBottomColor;
uniform vec3 uSunColor;
uniform float uExponent;
uniform float uTime;

varying vec3 vWorldPosition;

// ─── Hash / noise helpers ──────────────────────────────────

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f); // smoothstep

  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));

  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// ─── FBM with domain rotation (reduces axis-aligned artifacts) ──

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  float frequency = 1.0;

  // Domain rotation matrix (cos/sin 1.6 rad)
  mat2 rot = mat2(cos(1.6), sin(1.6), -sin(1.6), cos(1.6));

  for (int i = 0; i < 5; i++) {
    value += amplitude * noise(p * frequency);
    p = rot * p;            // rotate domain each octave
    frequency *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  vec3 dir = normalize(vWorldPosition);
  float h = dir.y;

  // ─── Sky gradient ────────────────────────────────────────
  vec3 sky;
  if (h > 0.0) {
    float t = pow(h, uExponent);
    sky = mix(uHorizonColor, uTopColor, t);
  } else {
    float t = pow(-h, uExponent * 0.5);
    sky = mix(uHorizonColor, uBottomColor, t);
  }

  // ─── Sun disc + glow ────────────────────────────────────
  // Sun at fixed direction (matches directional light position)
  vec3 sunDir = normalize(vec3(0.4, 0.18, 0.6));
  float sunDot = max(dot(dir, sunDir), 0.0);

  // Sharp disc
  float sunDisc = smoothstep(0.997, 0.999, sunDot);
  // Soft halo (wide glow)
  float sunGlow = pow(sunDot, 8.0) * 0.3;
  // Tight corona
  float sunCorona = pow(sunDot, 64.0) * 0.6;

  vec3 sunContrib = uSunColor * (sunDisc + sunGlow + sunCorona);
  sky += sunContrib;

  // ─── Procedural FBM clouds ──────────────────────────────
  if (h > 0.0) {
    // Project onto hemisphere to get cloud UV
    vec2 cloudUV = dir.xz / (h + 0.15) * 1.8;

    // Animate cloud drift
    cloudUV += vec2(uTime * 0.015, uTime * 0.008);

    float cloud = fbm(cloudUV * 3.0);

    // Shape clouds: threshold + smooth edges
    cloud = smoothstep(0.35, 0.65, cloud);

    // Fade clouds near horizon (avoid hard edge)
    float horizonFade = smoothstep(0.0, 0.15, h);
    // Fade clouds at zenith (keep sky visible)
    float zenithFade = 1.0 - smoothstep(0.5, 0.9, h);

    cloud *= horizonFade * zenithFade;

    // Cloud color: bright white with slight warm tint near sun
    vec3 cloudColor = vec3(0.95, 0.95, 0.92);
    float cloudSunLight = pow(max(dot(dir, sunDir), 0.0), 4.0);
    cloudColor += uSunColor * cloudSunLight * 0.2;

    // Cloud shadow tint (darker underside)
    vec3 cloudShadow = vec3(0.6, 0.65, 0.75);
    float shadowMix = 1.0 - smoothstep(0.35, 0.55, fbm(cloudUV * 3.0 + 0.5));
    cloudColor = mix(cloudColor, cloudShadow, shadowMix * 0.3);

    sky = mix(sky, cloudColor, cloud * 0.7);
  }

  gl_FragColor = vec4(sky, 1.0);
}
`;

export class SkyDome {
  readonly mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;

  constructor() {
    const geometry = new THREE.SphereGeometry(80, 32, 24);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTopColor: { value: new THREE.Color(0x1e90ff) },      // Bright sky blue
        uHorizonColor: { value: new THREE.Color(0x87ceeb) },   // Light sky blue horizon
        uBottomColor: { value: new THREE.Color(0x4a9e5a) },    // Match brighter ground green
        uSunColor: { value: new THREE.Color(0xfffae0) },       // Warm white sun
        uExponent: { value: 0.6 },
        uTime: { value: 0 },
      },
      vertexShader: skyVertexShader,
      fragmentShader: skyFragmentShader,
      side: THREE.BackSide,
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
  }

  update(time: number): void {
    this.material.uniforms.uTime.value = time * 0.001; // ms → seconds
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
