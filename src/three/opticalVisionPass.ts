import * as THREE from 'three';

/**
 * Full-Screen Post-Processing Optical Visual Impairment Shader (GLSL ES 3.00).
 *
 * Transforms the rich, PBR-lit 3D twilight Chinese city street RenderTarget into
 * 4 authentic, medically grounded visual impairment perspectives:
 *   0 = Low Vision (heavy bokeh defocus blur + reduced contrast + headlight/neon photophobia glare)
 *   1 = Tunnel Vision (glaucoma / retinitis pigmentosa narrow ~14° organic central pinhole)
 *   2 = Central Scotoma (macular degeneration dark warping blind spot dead center of gaze)
 *   3 = Light Perception / Total Blindness (near-total darkness extracting only strong diffused light halos
 *       from car headlights, streetlamps & pharmacy neon + warm tactile cane tap echo pulse)
 *
 * Also supports smooth uClarity (0 -> 1) so clicking "摘下视障滤镜 / 拉亮现实"
 * literally clears the optical impairment right inside the live 3D camera!
 */

const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const OPTICAL_VISION_FRAGMENT = /* glsl */ `
  uniform sampler2D tScene;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform int uVisionMode;
  /** 0.0 = full impairment, 1.0 = crystal-clear sighted vision (for live 3D dawn reveal!) */
  uniform float uClarity;
  /** Decaying tactile focus pulse [0..1] emitted when white cane taps the ground */
  uniform float uCanePulse;
  /** Soft coral vignette on collision */
  uniform float uImpactAlpha;

  varying vec2 vUv;

  // 13-tap disc bokeh optical blur kernel (authentic defocus + glare scatter)
  vec3 sampleOpticalBlur(vec2 uv, float radiusPx) {
    vec2 px = radiusPx / max(uResolution, vec2(1.0));
    vec3 sum = texture(tScene, uv).rgb * 0.16;

    // Inner ring (6 taps)
    sum += texture(tScene, uv + vec2( 0.50,  0.00) * px).rgb * 0.08;
    sum += texture(tScene, uv + vec2(-0.50,  0.00) * px).rgb * 0.08;
    sum += texture(tScene, uv + vec2( 0.25,  0.43) * px).rgb * 0.08;
    sum += texture(tScene, uv + vec2(-0.25,  0.43) * px).rgb * 0.08;
    sum += texture(tScene, uv + vec2( 0.25, -0.43) * px).rgb * 0.08;
    sum += texture(tScene, uv + vec2(-0.25, -0.43) * px).rgb * 0.08;

    // Outer wide bokeh ring (6 taps)
    sum += texture(tScene, uv + vec2( 1.00,  0.00) * px).rgb * 0.06;
    sum += texture(tScene, uv + vec2(-1.00,  0.00) * px).rgb * 0.06;
    sum += texture(tScene, uv + vec2( 0.50,  0.86) * px).rgb * 0.06;
    sum += texture(tScene, uv + vec2(-0.50,  0.86) * px).rgb * 0.06;
    sum += texture(tScene, uv + vec2( 0.50, -0.86) * px).rgb * 0.06;
    sum += texture(tScene, uv + vec2(-0.50, -0.86) * px).rgb * 0.06;
    return sum;
  }

  // Sobel-like edge contrast detector on scene luminance (used for tactile cane echo contour in Mode 3)
  float sampleTactileEdge(vec2 uv) {
    vec2 texel = 2.0 / max(uResolution, vec2(1.0));
    float c  = dot(texture(tScene, uv).rgb, vec3(0.2126, 0.7152, 0.0722));
    float r  = dot(texture(tScene, uv + vec2(texel.x, 0.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float l  = dot(texture(tScene, uv - vec2(texel.x, 0.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float u  = dot(texture(tScene, uv + vec2(0.0, texel.y)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float d  = dot(texture(tScene, uv - vec2(0.0, texel.y)).rgb, vec3(0.2126, 0.7152, 0.0722));
    return clamp((abs(r - l) + abs(u - d)) * 4.5 + c * 0.08, 0.0, 1.0);
  }

  void main() {
    vec3 sharp = texture(tScene, vUv).rgb;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 centered = (vUv - 0.5) * vec2(aspect, 1.0);
    float distCenter = length(centered);

    // Subtle organic eye-floaters / film grain (very restrained)
    float noise = fract(sin(dot(vUv * 412.0 + uTime * 0.15, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 impaired = sharp;

    if (uVisionMode == 0) {
      // === MODE 0: 重度低视力 + 畏光眩光 (Low Vision + Cataract/Photophobia Glare) ===
      // Keep lower foreground slightly less blurred when cane taps (tactile confirmation!), heavily defocused ahead
      float caneFocusBoost = uCanePulse * (1.0 - smoothstep(0.15, 0.72, vUv.y));
      float blurRadius = mix(24.0, 11.0, caneFocusBoost * 0.65);
      vec3 heavyBlur = sampleOpticalBlur(vUv, blurRadius);
      vec3 wideGlare = sampleOpticalBlur(vUv, 48.0);

      // Photophobia glare scatter: bright headlights, streetlamps & neon bleed into milky haze!
      float brightLum = dot(wideGlare, vec3(0.2126, 0.7152, 0.0722));
      vec3 glareBloom = max(wideGlare - vec3(0.24), vec3(0.0)) * 1.45;

      // Reduced contrast & milky cataract veil
      vec3 lowContrast = mix(vec3(0.16, 0.17, 0.19), heavyBlur, 0.62);
      impaired = lowContrast + glareBloom + vec3(brightLum * 0.14);

      // Subtle tactile edge confirmation ripple from bottom-center when cane taps
      if (uCanePulse > 0.02) {
        float ringDist = length((vUv - vec2(0.5, 0.12)) * vec2(aspect, 1.0));
        float targetR = (1.0 - uCanePulse) * 1.15;
        float ring = (1.0 - smoothstep(0.0, 0.09, abs(ringDist - targetR))) * uCanePulse;
        float edge = sampleTactileEdge(vUv);
        impaired += vec3(0.95, 0.76, 0.30) * ring * (0.25 + edge * 0.75);
      }

      // Soft peripheral eye dimming
      impaired *= 1.0 - smoothstep(0.52, 1.18, distCenter) * 0.55;
    } else if (uVisionMode == 1) {
      // === MODE 1: 管状视野 (Tunnel Vision — Glaucoma / Retinitis Pigmentosa) ===
      // Organic slightly uneven ~14-degree central pinhole; periphery swallowed by darkness
      float angle = atan(centered.y, centered.x);
      float wobble = sin(angle * 3.0 + 0.6) * 0.012 + cos(angle * 5.0) * 0.008;
      float tunnelRadius = 0.21 + wobble + uCanePulse * 0.035;
      float softBlurMask = smoothstep(tunnelRadius * 0.68, tunnelRadius * 1.15, distCenter);
      float tunnelMask = 1.0 - smoothstep(tunnelRadius * 0.82, tunnelRadius * 1.32, distCenter);

      vec3 midBlur = sampleOpticalBlur(vUv, 14.0);
      vec3 viewCol = mix(sharp, midBlur, softBlurMask * 0.85);
      // Slight dimness in dusk night-blindness (nyctalopia common in RP!)
      impaired = viewCol * tunnelMask * 0.88 + vec3(0.006, 0.009, 0.015) * (1.0 - tunnelMask);
    } else if (uVisionMode == 2) {
      // === MODE 2: 中心暗点 (Central Scotoma — Macular Degeneration) ===
      // Organic warped dark cloudy blind spot dead-center of gaze; periphery remains usable!
      float angle = atan(centered.y, centered.x);
      float scotomaR = 0.21 + sin(angle * 3.0 + uTime * 0.25) * 0.018 + cos(angle * 4.0) * 0.014;
      float warpAmt = (1.0 - smoothstep(0.0, scotomaR * 1.5, distCenter)) * 0.025;
      vec2 warpedUv = vUv + normalize(centered + vec2(0.0001)) * warpAmt * sin(distCenter * 28.0);
      vec3 periph = sampleOpticalBlur(warpedUv, 4.5);
      vec3 coreCloud = sampleOpticalBlur(vUv, 32.0) * 0.22 + vec3(0.04, 0.045, 0.055);

      float scotomaMask = 1.0 - smoothstep(scotomaR * 0.55, scotomaR * 1.18, distCenter);
      impaired = mix(periph, coreCloud, scotomaMask * 0.94);
    } else {
      // === MODE 3: 全盲 · 仅存微弱光感 + 盲杖触觉声呐波纹 (Light Perception + Acoustic Tactile Echo) ===
      // Extract ONLY strong light halos (rushing car headlights, overhead streetlamps, pharmacy neon)
      vec3 superBlur = sampleOpticalBlur(vUv, 52.0);
      vec3 lightPerception = max(superBlur - vec3(0.28), vec3(0.0)) * 0.72;
      impaired = vec3(0.008, 0.012, 0.020) + lightPerception;

      // Keep foreground white cane subtly tangible at bottom-right so player stays grounded
      float caneRegion = smoothstep(0.54, 0.88, vUv.x) * (1.0 - smoothstep(0.0, 0.45, vUv.y));
      impaired += sharp * caneRegion * 0.22;

      // Tactile/acoustic echo wave expanding upward from cane tap on pavement!
      if (uCanePulse > 0.01) {
        float ringDist = length((vUv - vec2(0.5, 0.10)) * vec2(aspect, 1.0));
        float waveR = (1.0 - uCanePulse) * 1.28;
        float band = 1.0 - smoothstep(0.0, 0.14, abs(ringDist - waveR));
        float wake = step(ringDist, waveR) * pow(uCanePulse, 1.15) * 0.55;
        float edge = sampleTactileEdge(vUv);

        // Preserve real scene hue cues gently (gold tactile path / red hazard / green pharmacy) on echo edges!
        vec3 echoTint = mix(vec3(0.68, 0.86, 0.95), normalize(sharp + vec3(0.15)), 0.65);
        impaired += echoTint * edge * (band * 1.55 + wake * 0.85) * uCanePulse;
        impaired += vec3(0.24, 0.82, 0.88) * band * 0.18 * uCanePulse;
      }
    }

    // Subtle organic sensory texture
    impaired += (noise - 0.5) * 0.012;

    // Smooth clarity blend (0 = impaired blind vision, 1 = clear sighted street on Reveal!)
    vec3 finalCol = mix(impaired, sharp, clamp(uClarity, 0.0, 1.0));

    // Restrained breath-tightening muted slate-crimson vignette on stumble (melancholic, not arcade flash!)
    if (uImpactAlpha > 0.005) {
      float edgeVignette = smoothstep(0.32, 1.0, distCenter);
      finalCol = mix(finalCol, vec3(0.24, 0.09, 0.11), edgeVignette * clamp(uImpactAlpha * 1.4, 0.0, 0.48));
    }

    gl_FragColor = vec4(finalCol, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class OpticalVisionPass {
  private readonly sceneRT: THREE.WebGLRenderTarget;
  private readonly postScene: THREE.Scene;
  private readonly postCamera: THREE.OrthographicCamera;
  private readonly material: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;

  constructor(width: number, height: number) {
    this.sceneRT = new THREE.WebGLRenderTarget(Math.max(2, width), Math.max(2, height), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: true,
    });

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        uResolution: { value: new THREE.Vector2(Math.max(2, width), Math.max(2, height)) },
        uTime: { value: 0 },
        uVisionMode: { value: 0 },
        uClarity: { value: 0 },
        uCanePulse: { value: 0 },
        uImpactAlpha: { value: 0 },
      },
      vertexShader: QUAD_VERTEX,
      fragmentShader: OPTICAL_VISION_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.postScene.add(this.quad);
  }

  public getTarget(): THREE.WebGLRenderTarget {
    return this.sceneRT;
  }

  public resize(width: number, height: number): void {
    const w = Math.max(2, Math.floor(width));
    const h = Math.max(2, Math.floor(height));
    this.sceneRT.setSize(w, h);
    this.material.uniforms.uResolution.value.set(w, h);
  }

  public renderToScreen(
    renderer: THREE.WebGLRenderer,
    params: {
      time: number;
      visionModeCode: number;
      clarity: number;
      canePulse: number;
      impactAlpha: number;
    },
  ): void {
    this.material.uniforms.uTime.value = params.time;
    this.material.uniforms.uVisionMode.value = params.visionModeCode;
    this.material.uniforms.uClarity.value = params.clarity;
    this.material.uniforms.uCanePulse.value = params.canePulse;
    this.material.uniforms.uImpactAlpha.value = params.impactAlpha;

    renderer.setRenderTarget(null);
    renderer.render(this.postScene, this.postCamera);
  }

  public dispose(): void {
    this.sceneRT.dispose();
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}
