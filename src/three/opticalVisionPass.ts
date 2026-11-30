import * as THREE from 'three';

/**
 * Full-Screen Post-Processing Optical Visual Impairment + Smooth Separable HDR Bloom Pipeline.
 *
 * Pass 1 (sceneRT): Linear HalfFloat full-res 3D Chinese rainy-night street.
 * Pass 2 (bloomBrightRT @ 1/4 res): Soft-knee HDR bright-pass extraction + 4-tap Kawase pre-filter.
 * Pass 3 (bloomBlurHRT @ 1/8 res): Separable 9-tap horizontal Gaussian blur.
 * Pass 4 (bloomBlurVRT @ 1/8 res): Separable 9-tap vertical Gaussian blur (zero ghosting / zero dotted artifacts!).
 * Pass 5 (screen): Composite buttery HDR bloom + nocturnal filmic split-tone for clear/opening/peek views,
 *   OR authentic 3-scale rotated zero-spike Vogel bokeh optical impairment shader for severe low-vision / blind modes,
 *   followed by ACESFilmic tonemapping + sRGB output.
 */

const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Quarter-res HDR bright-pass extraction with smooth soft-knee threshold & Karis average (zero firefly/ghosting!)
const BLOOM_BRIGHT_FRAGMENT = /* glsl */ `
  uniform sampler2D tScene;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  vec3 extractBright(vec2 uv) {
    vec3 c = texture(tScene, clamp(uv, vec2(0.002), vec2(0.998))).rgb;
    // Soft Karis firefly clamp before thresholding
    float peak = max(c.r, max(c.g, c.b));
    c = c / (1.0 + peak * 0.28);
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // Smooth knee starting at 0.78 -> catches glowing streetlamps, neon blades, headlights & pharmacy cross only
    float knee = smoothstep(0.76, 1.48, lum);
    return c * knee;
  }

  void main() {
    vec2 d = uTexelSize * 1.25;
    vec3 sum =
      extractBright(vUv + vec2(-d.x, -d.y)) +
      extractBright(vUv + vec2( d.x, -d.y)) +
      extractBright(vUv + vec2(-d.x,  d.y)) +
      extractBright(vUv + vec2( d.x,  d.y)) +
      extractBright(vUv) * 2.0;
    gl_FragColor = vec4(sum * 0.1666667, 1.0);
  }
`;

// Separable 9-tap Gaussian blur (runs horizontally then vertically at 1/8 resolution for silky smooth velvet bloom!)
const BLOOM_BLUR_FRAGMENT = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uDirection;
  varying vec2 vUv;

  void main() {
    vec3 sum = texture(tInput, clamp(vUv, vec2(0.002), vec2(0.998))).rgb * 0.227027;
    sum += texture(tInput, clamp(vUv + uDirection * 1.384615, vec2(0.002), vec2(0.998))).rgb * 0.316216;
    sum += texture(tInput, clamp(vUv - uDirection * 1.384615, vec2(0.002), vec2(0.998))).rgb * 0.316216;
    sum += texture(tInput, clamp(vUv + uDirection * 3.230769, vec2(0.002), vec2(0.998))).rgb * 0.070270;
    sum += texture(tInput, clamp(vUv - uDirection * 3.230769, vec2(0.002), vec2(0.998))).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const OPTICAL_VISION_FRAGMENT = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform int uVisionMode;
  /** 0.0 = full impairment, 1.0 = crystal-clear HDR-bloomed sighted vision */
  uniform float uClarity;
  /** Decaying tactile focus pulse [0..1] emitted when white cane taps the ground */
  uniform float uCanePulse;
  /** 1.0 when cane tip physically struck an obstacle ahead, 0.0 when path is clear */
  uniform float uCaneStrike;
  /** Soft crimson vignette on collision */
  uniform float uImpactAlpha;
  /** Cinematic radial motion-warp intensity [0..1] during camera dive-in & transitions */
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

  // Sobel-like edge contrast detector on scene luminance (used for tactile cane echo contour)
  float sampleTactileEdge(vec2 uv) {
    vec2 texel = 2.0 / max(uResolution, vec2(1.0));
    float c  = dot(texture(tScene, uv).rgb, vec3(0.2126, 0.7152, 0.0722));
    float r  = dot(texture(tScene, uv + vec2(texel.x, 0.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float l  = dot(texture(tScene, uv - vec2(texel.x, 0.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float u  = dot(texture(tScene, uv + vec2(0.0, texel.y)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float d  = dot(texture(tScene, uv - vec2(0.0, texel.y)).rgb, vec3(0.2126, 0.7152, 0.0722));
    return clamp((abs(r - l) + abs(u - d)) * 4.5 + c * 0.08, 0.0, 1.0);
  }

  // Smooth hardware-bilinear Gaussian HDR bloom composite + subtle nocturnal filmic split-tone & lens vignette
  vec3 computeClearCinemaHDR(vec3 sharp, float distCenter) {
    vec3 bloom = texture(tBloom, vUv).rgb;
    vec3 col = sharp + bloom * 0.58;

    // Restrained nocturnal cinema split-tone (deep indigo shadows, warm amber highlights)
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col *= mix(vec3(0.95, 0.98, 1.05), vec3(1.04, 1.00, 0.94), smoothstep(0.18, 0.78, l));

    // Gentle gallery cinema vignette
    col *= 1.0 - smoothstep(0.45, 1.18, distCenter) * 0.30;
    return col;
  }

  vec3 computeLowVision(vec3 sharp, float aspect, float distCenter) {
    // True severe low vision (~0.02-0.04 acuity): uniform 3-scale rotated Circle-of-Confusion disc
    // with ZERO sharp center pixel!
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

    // Heavy rainy-night photophobia & smooth milky glare from headlights, streetlamps & neon
    vec3 smoothBloom = texture(tBloom, vUv).rgb;
    float scatterLum = dot(milkScatter, vec3(0.2126, 0.7152, 0.0722));
    float glareStrength = smoothstep(0.14, 0.68, scatterLum);
    vec3 warmHaloBloom = mix(vec3(scatterLum), milkScatter, 0.36) * glareStrength * 1.05 + smoothBloom * 0.36;
    vec3 milkyVeil = vec3(0.058, 0.065, 0.082) * (0.34 + glareStrength * 0.68);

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
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 centered = (vUv - 0.5) * vec2(aspect, 1.0);
    float distCenter = length(centered);

    // Subtle organic film grain (very restrained)
    float noise = fract(sin(dot(vUv * 412.0 + uTime * 0.15, vec2(12.9898, 78.233))) * 43758.5453);

    // Clear sighted / opening cinema / peek view: velvety separable HDR bloom + nocturnal filmic grading!
    if (clarity >= 0.995 && uImpactAlpha <= 0.005 && uWarp <= 0.005) {
      vec3 clearCol = computeClearCinemaHDR(sharp, distCenter) + (noise - 0.5) * 0.007;
      gl_FragColor = vec4(clearCol, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    vec3 clearCol = clarity > 0.02 ? computeClearCinemaHDR(sharp, distCenter) : sharp;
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
      float angle = atan(centered.y, centered.x);
      float wobble = sin(angle * 3.0 + 0.6) * 0.012 + cos(angle * 5.0) * 0.008;
      float tunnelRadius = 0.21 + wobble + uCanePulse * 0.035;
      float softBlurMask = smoothstep(tunnelRadius * 0.68, tunnelRadius * 1.15, distCenter);
      float tunnelMask = 1.0 - smoothstep(tunnelRadius * 0.82, tunnelRadius * 1.32, distCenter);

      vec3 midBlur = sampleOpticalBlur(vUv, 14.0);
      vec3 viewCol = mix(sharp, midBlur, softBlurMask * 0.85);
      impaired = viewCol * tunnelMask * 0.88 + vec3(0.006, 0.009, 0.015) * (1.0 - tunnelMask);
    } else if (uVisionMode == 2) {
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

    impaired += (noise - 0.5) * 0.012;

    // Smooth clarity blend (0 = impaired low vision, 1 = HDR-bloomed clear sighted street!)
    vec3 finalCol = mix(impaired, clearCol, clarity);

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
        float resScale = max(uResolution.y, 360.0) / 720.0;
        vec3 softStreak = sampleOpticalBlur(clamp(vUv + toCenter * uWarp * edgeMask * 0.08, vec2(0.002), vec2(0.998)), 34.0 * resScale);
        finalCol = mix(finalCol, finalCol * 0.65 + softStreak * 0.38, clamp(uWarp * edgeMask * 0.65, 0.0, 0.55));
      }
      finalCol *= 1.0 - edgeMask * uWarp * 0.36;
    }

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
  private readonly bloomBrightRT: THREE.WebGLRenderTarget;
  private readonly bloomBlurHRT: THREE.WebGLRenderTarget;
  private readonly bloomBlurVRT: THREE.WebGLRenderTarget;

  private readonly postScene: THREE.Scene;
  private readonly postCamera: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly quad: THREE.Mesh;

  private readonly brightMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly compositeMat: THREE.ShaderMaterial;

  private readonly bloomBlurDirH = new THREE.Vector2(1 / 160, 0);
  private readonly bloomBlurDirV = new THREE.Vector2(0, 1 / 90);

  constructor(width: number, height: number) {
    const w = Math.max(4, Math.floor(width));
    const h = Math.max(4, Math.floor(height));
    const qw = Math.max(2, Math.floor(w / 4));
    const qh = Math.max(2, Math.floor(h / 4));
    const ew = Math.max(2, Math.floor(w / 8));
    const eh = Math.max(2, Math.floor(h / 8));

    const rtOpts: THREE.RenderTargetOptions = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: false,
    };

    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      ...rtOpts,
      depthBuffer: true,
    });
    this.bloomBrightRT = new THREE.WebGLRenderTarget(qw, qh, rtOpts);
    this.bloomBlurHRT = new THREE.WebGLRenderTarget(ew, eh, rtOpts);
    this.bloomBlurVRT = new THREE.WebGLRenderTarget(ew, eh, rtOpts);

    this.bloomBlurDirH.set(1.35 / ew, 0);
    this.bloomBlurDirV.set(0, 1.35 / eh);

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        uTexelSize: { value: new THREE.Vector2(1 / w, 1 / h) },
      },
      vertexShader: QUAD_VERTEX,
      fragmentShader: BLOOM_BRIGHT_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: this.bloomBrightRT.texture },
        uDirection: { value: this.bloomBlurDirH.clone() },
      },
      vertexShader: QUAD_VERTEX,
      fragmentShader: BLOOM_BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        tBloom: { value: this.bloomBlurVRT.texture },
        uResolution: { value: new THREE.Vector2(w, h) },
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

    this.quad = new THREE.Mesh(this.quadGeo, this.compositeMat);
    this.postScene.add(this.quad);
  }

  public getTarget(): THREE.WebGLRenderTarget {
    return this.sceneRT;
  }

  public resize(width: number, height: number): void {
    const w = Math.max(4, Math.floor(width));
    const h = Math.max(4, Math.floor(height));
    const qw = Math.max(2, Math.floor(w / 4));
    const qh = Math.max(2, Math.floor(h / 4));
    const ew = Math.max(2, Math.floor(w / 8));
    const eh = Math.max(2, Math.floor(h / 8));

    this.sceneRT.setSize(w, h);
    this.bloomBrightRT.setSize(qw, qh);
    this.bloomBlurHRT.setSize(ew, eh);
    this.bloomBlurVRT.setSize(ew, eh);

    this.brightMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
    this.bloomBlurDirH.set(1.35 / ew, 0);
    this.bloomBlurDirV.set(0, 1.35 / eh);
    this.compositeMat.uniforms.uResolution.value.set(w, h);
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
    const prevTM = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;

    // Pass A: Quarter-res HDR bright-pass pre-filter
    this.quad.material = this.brightMat;
    renderer.setRenderTarget(this.bloomBrightRT);
    renderer.render(this.postScene, this.postCamera);

    // Pass B: Eighth-res horizontal Gaussian blur
    this.blurMat.uniforms.tInput.value = this.bloomBrightRT.texture;
    this.blurMat.uniforms.uDirection.value.copy(this.bloomBlurDirH);
    this.quad.material = this.blurMat;
    renderer.setRenderTarget(this.bloomBlurHRT);
    renderer.render(this.postScene, this.postCamera);

    // Pass C: Eighth-res vertical Gaussian blur (two-pass velvet Gaussian glow!)
    this.blurMat.uniforms.tInput.value = this.bloomBlurHRT.texture;
    this.blurMat.uniforms.uDirection.value.copy(this.bloomBlurDirV);
    renderer.setRenderTarget(this.bloomBlurVRT);
    renderer.render(this.postScene, this.postCamera);

    // Pass D: Final screen composite with ACESFilmic tonemapping + sRGB
    renderer.toneMapping = prevTM;
    this.compositeMat.uniforms.uTime.value = params.time;
    this.compositeMat.uniforms.uVisionMode.value = params.visionModeCode;
    this.compositeMat.uniforms.uClarity.value = params.clarity;
    this.compositeMat.uniforms.uCanePulse.value = params.canePulse;
    this.compositeMat.uniforms.uCaneStrike.value = params.caneStrike ?? 0;
    this.compositeMat.uniforms.uImpactAlpha.value = params.impactAlpha;
    this.compositeMat.uniforms.uWarp.value = params.warp ?? 0;
    this.compositeMat.uniforms.uChapterBlindMix.value = params.chapterBlindMix ?? -1;

    this.quad.material = this.compositeMat;
    renderer.setRenderTarget(null);
    renderer.render(this.postScene, this.postCamera);
  }

  public dispose(): void {
    this.sceneRT.dispose();
    this.bloomBrightRT.dispose();
    this.bloomBlurHRT.dispose();
    this.bloomBlurVRT.dispose();
    this.quadGeo.dispose();
    this.brightMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
  }
}
