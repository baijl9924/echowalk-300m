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
  /** 1.0 when cane tip physically struck an obstacle ahead, 0.0 when path is clear */
  uniform float uCaneStrike;
  /** Soft coral vignette on collision */
  uniform float uImpactAlpha;
  /** Cinematic radial motion-warp intensity [0..1] during chapter dive-in & scene fly-through transitions */
  uniform float uWarp;
  /** Optional continuous Title-screen cross-blend [0=low-vision .. 1=total-blind]; negative = discrete uVisionMode */
  uniform float uChapterBlindMix;

  varying vec2 vUv;

  // Soft Karis-style HDR firefly clamp so pinpoint wet-pavement specular glints bloom softly instead of stamping discrete tap dots!
  vec3 sampleSoftScene(vec2 uv) {
    vec3 c = texture(tScene, clamp(uv, vec2(0.002), vec2(0.998))).rgb;
    float peak = max(c.r, max(c.g, c.b));
    return c / (1.0 + peak * 0.42);
  }

  // True uniform flat-disc 12-tap Vogel aperture (NO center-pixel Dirac spike -> zero sharp ghost edges!)
  vec3 sampleOpticalBlurRot(vec2 uv, float radiusPx, mat2 rot) {
    vec2 px = radiusPx / max(uResolution, vec2(1.0));
    vec3 sum = vec3(0.0);
    sum += sampleSoftScene(uv + (rot * vec2( 0.220,  0.045)) * px);
    sum += sampleSoftScene(uv + (rot * vec2(-0.275,  0.255)) * px);
    sum += sampleSoftScene(uv + (rot * vec2( 0.055, -0.440)) * px);
    sum += sampleSoftScene(uv + (rot * vec2( 0.365,  0.410)) * px);
    sum += sampleSoftScene(uv + (rot * vec2(-0.585, -0.155)) * px);
    sum += sampleSoftScene(uv + (rot * vec2( 0.560, -0.380)) * px);
    sum += sampleSoftScene(uv + (rot * vec2(-0.250,  0.690)) * px);
    sum += sampleSoftScene(uv + (rot * vec2(-0.305, -0.735)) * px);
    sum += sampleSoftScene(uv + (rot * vec2( 0.770,  0.340)) * px);
    sum += sampleSoftScene(uv + (rot * vec2(-0.845,  0.295)) * px);
    sum += sampleSoftScene(uv + (rot * vec2( 0.445, -0.830)) * px);
    sum += sampleSoftScene(uv + (rot * vec2( 0.260,  0.945)) * px);
    return sum * 0.0833333;
  }

  vec3 sampleOpticalBlur(vec2 uv, float radiusPx) {
    return sampleOpticalBlurRot(uv, radiusPx, mat2(1.0, 0.0, 0.0, 1.0));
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

  vec3 computeLowVision(vec3 sharp, float aspect, float distCenter) {
    // True severe low vision (~0.02-0.04 acuity): uniform 3-scale rotated Circle-of-Confusion disc
    // with ZERO sharp center pixel! Signs, poles & bikes melt completely into unreadable blurred masses;
    // only a fuzzy muted yellow smear right underfoot & broad milky glare clouds remain.
    float resScale = max(uResolution.y, 360.0) / 720.0;
    mat2 rot120 = mat2(-0.5, 0.866025, -0.866025, -0.5);
    mat2 rot240 = mat2(-0.5, -0.866025, 0.866025, -0.5);

    vec3 nearBlur = sampleOpticalBlur(vUv, 30.0 * resScale);
    vec3 wideBokeh = sampleOpticalBlurRot(vUv, 62.0 * resScale, rot120);
    vec3 milkScatter = sampleOpticalBlurRot(vUv, 102.0 * resScale, rot240);
    vec3 melted = nearBlur * 0.16 + wideBokeh * 0.46 + milkScatter * 0.38;

    // Desaturated, milky cataract-like contrast compression
    float meltedLum = dot(melted, vec3(0.2126, 0.7152, 0.0722));
    melted = mix(vec3(meltedLum), melted, 0.72);

    // Steep distance veil: underfoot retains a dim fuzzy yellow hint; mid-to-far sinks into heavy dark mist
    float horizonDim = smoothstep(0.08, 0.44, vUv.y);
    float visibilityWeight = mix(0.56, 0.22, horizonDim);

    // Strong central haze/scotoma cloud across the forward gaze axis
    vec2 gazeDelta = (vUv - vec2(0.5, 0.48)) * vec2(aspect, 1.0);
    float centralCloud = 1.0 - smoothstep(0.04, 0.46, length(gazeDelta));

    // Heavy rainy-night photophobia & milky veil glare from headlights, streetlamps & neon
    float scatterLum = dot(milkScatter, vec3(0.2126, 0.7152, 0.0722));
    float glareStrength = smoothstep(0.14, 0.68, scatterLum);
    vec3 warmHaloBloom = mix(vec3(scatterLum), milkScatter, 0.36) * glareStrength * 1.18;
    vec3 milkyVeil = vec3(0.058, 0.065, 0.082) * (0.34 + glareStrength * 0.72);

    vec3 murkyBase = mix(vec3(0.015, 0.020, 0.032), melted, visibilityWeight);
    murkyBase = mix(murkyBase, vec3(0.026, 0.030, 0.040), centralCloud * 0.62);
    vec3 outCol = murkyBase + warmHaloBloom + milkyVeil * (0.35 + horizonDim * 0.65);

    // Subtle close-range mental tactile ripple ONLY on active cane sweep (softened, never sharp X-ray wireframe!)
    if (uCanePulse > 0.02) {
      float reachY = 1.0 - smoothstep(0.12, 0.54, vUv.y);
      float reachX = 1.0 - smoothstep(0.18, 0.48, abs(vUv.x - 0.5));
      float nearFieldMask = reachY * reachX;

      float sweepDist = length((vUv - vec2(0.5, 0.06)) * vec2(aspect, 1.0));
      float waveR = (1.0 - uCanePulse) * 0.60 + 0.06;
      float crest = 1.0 - smoothstep(0.0, 0.14, abs(sweepDist - waveR));
      float wake = (1.0 - smoothstep(waveR - 0.04, waveR + 0.06, sweepDist)) * pow(uCanePulse, 0.9);

      float edge = sampleTactileEdge(vUv);
      float softEdge = smoothstep(0.20, 0.68, edge);
      vec3 contourTint = mix(vec3(0.95, 0.85, 0.56), vec3(0.98, 0.56, 0.40), uCaneStrike);
      float pulseAlpha = uCanePulse * nearFieldMask;

      outCol += contourTint * softEdge * (crest * 0.72 + wake * 0.36) * pulseAlpha;
      outCol += contourTint * crest * 0.14 * pulseAlpha;
    }

    // Heavy peripheral visual-field constriction vignette
    outCol *= 1.0 - smoothstep(0.24, 0.86, distCenter) * 0.85;
    return outCol;
  }

  vec3 computeTotalBlind(vec3 sharp, float aspect) {
    float resScale = max(uResolution.y, 360.0) / 720.0;
    vec3 superBlur = sampleOpticalBlur(vUv, 42.0 * resScale);
    float lum = dot(superBlur, vec3(0.2126, 0.7152, 0.0722));
    float lightStrength = smoothstep(0.46, 1.15, lum);
    vec3 lightPerception = mix(vec3(lum), superBlur, 0.28) * lightStrength * 0.72;
    vec3 outCol = vec3(0.004, 0.0055, 0.009) + lightPerception;

    float caneRegion = smoothstep(0.56, 0.90, vUv.x) * (1.0 - smoothstep(0.0, 0.38, vUv.y));
    outCol += sharp * caneRegion * 0.16;

    if (uCanePulse > 0.01) {
      float reachMask = (1.0 - smoothstep(0.04, 0.42, vUv.y)) * (1.0 - smoothstep(0.18, 0.62, abs(vUv.x - 0.5)));
      float ringDist = length((vUv - vec2(0.5, 0.05)) * vec2(aspect, 1.0));
      float waveR = (1.0 - uCanePulse) * 0.56;
      float band = 1.0 - smoothstep(0.0, 0.10, abs(ringDist - waveR));
      float wake = step(ringDist, waveR) * pow(uCanePulse, 1.45) * 0.34;
      float edge = sampleTactileEdge(vUv);

      vec3 tactileHue = mix(vec3(0.84, 0.80, 0.68), vec3(0.96, 0.56, 0.40), uCaneStrike);
      outCol += tactileHue * edge * (band * 1.05 + wake * 0.54) * uCanePulse * reachMask;
      outCol += tactileHue * band * 0.11 * uCanePulse * reachMask;
    }
    return outCol;
  }

  void main() {
    vec3 sharp = texture(tScene, vUv).rgb;
    float clarity = clamp(uClarity, 0.0, 1.0);

    // Fast path: skip multi-tap optical blur entirely when in clear sighted / inspection / finale / role-swap view!
    if (clarity >= 0.995 && uImpactAlpha <= 0.005 && uWarp <= 0.005) {
      gl_FragColor = vec4(sharp, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 centered = (vUv - 0.5) * vec2(aspect, 1.0);
    float distCenter = length(centered);

    // Subtle organic eye-floaters / film grain (very restrained)
    float noise = fract(sin(dot(vUv * 412.0 + uTime * 0.15, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 impaired = sharp;

    if (uChapterBlindMix >= 0.0) {
      float m = clamp(uChapterBlindMix, 0.0, 1.0);
      if (m <= 0.005) {
        impaired = computeLowVision(sharp, aspect, distCenter);
      } else if (m >= 0.995) {
        impaired = computeTotalBlind(sharp, aspect);
      } else {
        vec3 lv = computeLowVision(sharp, aspect, distCenter);
        vec3 tb = computeTotalBlind(sharp, aspect);
        impaired = mix(lv, tb, smoothstep(0.0, 1.0, m));
      }
    } else if (uVisionMode == 0) {
      impaired = computeLowVision(sharp, aspect, distCenter);
    } else if (uVisionMode == 1) {
      // === MODE 1: 管状视野 (Tunnel Vision — Glaucoma / Retinitis Pigmentosa) ===
      float angle = atan(centered.y, centered.x);
      float wobble = sin(angle * 3.0 + 0.6) * 0.012 + cos(angle * 5.0) * 0.008;
      float tunnelRadius = 0.21 + wobble + uCanePulse * 0.035;
      float softBlurMask = smoothstep(tunnelRadius * 0.68, tunnelRadius * 1.15, distCenter);
      float tunnelMask = 1.0 - smoothstep(tunnelRadius * 0.82, tunnelRadius * 1.32, distCenter);

      vec3 midBlur = sampleOpticalBlur(vUv, 14.0);
      vec3 viewCol = mix(sharp, midBlur, softBlurMask * 0.85);
      impaired = viewCol * tunnelMask * 0.88 + vec3(0.006, 0.009, 0.015) * (1.0 - tunnelMask);
    } else if (uVisionMode == 2) {
      // === MODE 2: 中心暗点 (Central Scotoma — Macular Degeneration) ===
      float angle = atan(centered.y, centered.x);
      float scotomaR = 0.21 + sin(angle * 3.0 + uTime * 0.25) * 0.018 + cos(angle * 4.0) * 0.014;
      float warpAmt = (1.0 - smoothstep(0.0, scotomaR * 1.5, distCenter)) * 0.025;
      vec2 warpedUv = vUv + normalize(centered + vec2(0.0001)) * warpAmt * sin(distCenter * 28.0);
      vec3 periph = sampleOpticalBlur(warpedUv, 4.5);
      vec3 coreCloud = sampleOpticalBlur(vUv, 32.0) * 0.22 + vec3(0.04, 0.045, 0.055);

      float scotomaMask = 1.0 - smoothstep(scotomaR * 0.55, scotomaR * 1.18, distCenter);
      impaired = mix(periph, coreCloud, scotomaMask * 0.94);
    } else {
      impaired = computeTotalBlind(sharp, aspect);
    }

    // Subtle organic sensory texture
    impaired += (noise - 0.5) * 0.012;

    // Smooth clarity blend (0 = impaired blind vision, 1 = clear sighted street on Reveal!)
    vec3 finalCol = mix(impaired, sharp, clarity);

    // Cinematic radial "穿越" fly-through optical warp:
    // In clear/inspection views, uses radial speed-streaks + subtle refraction;
    // in impaired blind/low-vision modes, NEVER leaks raw sharp tScene — applies only subtle tunnel zoom-vignette & warm light smear!
    if (uWarp > 0.005) {
      vec2 toCenter = vec2(0.5) - vUv;
      float edgeMask = smoothstep(0.08, 0.72, distCenter);
      if (clarity > 0.35) {
        float streakScale = uWarp * edgeMask * 0.095;
        vec3 streak = finalCol * 0.34;
        streak += texture(tScene, clamp(vUv + toCenter * streakScale * 0.35, vec2(0.002), vec2(0.998))).rgb * 0.24;
        streak += texture(tScene, clamp(vUv + toCenter * streakScale * 0.72, vec2(0.002), vec2(0.998))).rgb * 0.22;
        streak += texture(tScene, clamp(vUv + toCenter * streakScale * 1.15, vec2(0.002), vec2(0.998))).rgb * 0.20;
        vec2 chromaOff = toCenter * uWarp * edgeMask * 0.014;
        float rCh = texture(tScene, clamp(vUv + chromaOff, vec2(0.002), vec2(0.998))).r;
        float bCh = texture(tScene, clamp(vUv - chromaOff, vec2(0.002), vec2(0.998))).b;
        vec3 warpedCol = mix(streak, vec3(rCh, streak.g, bCh), 0.38);
        float clearBlend = smoothstep(0.35, 0.85, clarity);
        finalCol = mix(finalCol, warpedCol, clamp(uWarp * 0.88 * clearBlend, 0.0, 0.88));
      } else {
        // Keep blind/low-vision blur 100% intact while still giving subtle radial speed-tunnel breath!
        float resScale = max(uResolution.y, 360.0) / 720.0;
        vec3 softStreak = sampleOpticalBlur(clamp(vUv + toCenter * uWarp * edgeMask * 0.08, vec2(0.002), vec2(0.998)), 34.0 * resScale);
        finalCol = mix(finalCol, finalCol * 0.65 + softStreak * 0.38, clamp(uWarp * edgeMask * 0.65, 0.0, 0.55));
      }
      finalCol *= 1.0 - edgeMask * uWarp * 0.36;
    }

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
        uCaneStrike: { value: 0 },
        uImpactAlpha: { value: 0 },
        uWarp: { value: 0 },
        uChapterBlindMix: { value: -1 },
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
      caneStrike?: number;
      impactAlpha: number;
      warp?: number;
      chapterBlindMix?: number;
    },
  ): void {
    this.material.uniforms.uTime.value = params.time;
    this.material.uniforms.uVisionMode.value = params.visionModeCode;
    this.material.uniforms.uClarity.value = params.clarity;
    this.material.uniforms.uCanePulse.value = params.canePulse;
    this.material.uniforms.uCaneStrike.value = params.caneStrike ?? 0;
    this.material.uniforms.uImpactAlpha.value = params.impactAlpha;
    this.material.uniforms.uWarp.value = params.warp ?? 0;
    this.material.uniforms.uChapterBlindMix.value = params.chapterBlindMix ?? -1;

    renderer.setRenderTarget(null);
    renderer.render(this.postScene, this.postCamera);
  }

  public dispose(): void {
    this.sceneRT.dispose();
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}
