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
      // === MODE 0 (DEFAULT): 极度低视力 + 重度白内障雾化 + 强畏光眩光 ===
      // Multi-scale stacked optical defocus (26px + 68px + 108px) completely melts crisp lines,
      // bike spokes, and shop signs into murky indistinguishable color blobs — genuinely hard to see,
      // while leaving a dim melted yellow smudge right underfoot so solo navigation remains playable!
      vec3 midBlur = sampleOpticalBlur(vUv, 30.0);
      vec3 heavyBlur = sampleOpticalBlur(vUv, 72.0);
      vec3 wideGlare = sampleOpticalBlur(vUv, 114.0);
      vec3 melted = midBlur * 0.24 + heavyBlur * 0.44 + wideGlare * 0.32;

      // Distance haze: only the nearest ~2-3m near bottom of screen retains dim tactile color;
      // mid-to-far street ahead sinks heavily into suffocating murky dusk haze!
      float horizonDim = smoothstep(0.16, 0.56, vUv.y);
      float visibilityWeight = mix(0.50, 0.24, horizonDim);

      // Subtle central retinal cloud right over the vanishing point (makes peering ahead strenuous)
      vec2 gazeDelta = (vUv - vec2(0.5, 0.48)) * vec2(aspect, 1.0);
      float centralCloud = 1.0 - smoothstep(0.06, 0.34, length(gazeDelta));

      // Photophobia glare washout: intense car headlights & streetlamps bloom into milky fog
      float wideLum = dot(wideGlare, vec3(0.2126, 0.7152, 0.0722));
      float glareStrength = smoothstep(0.28, 0.92, wideLum);
      vec3 milkyGlare = mix(vec3(wideLum), wideGlare, 0.35) * glareStrength * 0.78;

      vec3 murkyBase = mix(vec3(0.028, 0.033, 0.044), melted, visibilityWeight);
      murkyBase = mix(murkyBase, vec3(0.022, 0.025, 0.033), centralCloud * 0.52);
      impaired = murkyBase + milkyGlare;

      // Short-range mental tactile contour piercing through the low-vision blur ONLY on cane sweep!
      // Simulates touching an obstacle / yellow ridge with your white cane so its near-field silhouette
      // briefly crystallizes in your mind (~1.8s), then dissolves quietly back into murky fog.
      if (uCanePulse > 0.015) {
        float reachY = 1.0 - smoothstep(0.18, 0.66, vUv.y);
        float reachX = 1.0 - smoothstep(0.24, 0.56, abs(vUv.x - 0.5));
        float nearFieldMask = reachY * reachX;

        float sweepDist = length((vUv - vec2(0.5, 0.06)) * vec2(aspect, 1.0));
        float waveR = (1.0 - uCanePulse) * 0.72 + 0.08;
        float crest = 1.0 - smoothstep(0.0, 0.14, abs(sweepDist - waveR));
        float wake = (1.0 - smoothstep(waveR - 0.04, waveR + 0.06, sweepDist)) * pow(uCanePulse, 0.85);

        float edge = sampleTactileEdge(vUv);
        float sharpEdge = smoothstep(0.14, 0.62, edge);
        vec3 contourTint = mix(vec3(0.95, 0.85, 0.56), vec3(0.98, 0.56, 0.40), uCaneStrike);
        float pulseAlpha = uCanePulse * nearFieldMask;

        // Crisp restrained tactile outline + tiny hint of local contrast inside touched foreground
        impaired = mix(impaired, sharp * 0.72, wake * nearFieldMask * 0.22);
        impaired += contourTint * sharpEdge * (crest * 1.15 + wake * 0.68) * pulseAlpha;
        impaired += contourTint * crest * 0.10 * pulseAlpha;
      }

      // Heavy organic peripheral darkening (tunnel-like dusk visual fatigue)
      impaired *= 1.0 - smoothstep(0.30, 0.96, distCenter) * 0.80;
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
      // === MODE 3 (DEFAULT): 真实全盲 · 仅存极微弱光感与盲杖近身触觉 ===
      // Near-total oppressive darkness: you CANNOT see the yellow path, bikes, or pole ahead.
      // Threshold by scalar LUMINANCE (not per-channel RGB!) so yellow pavement never turns red,
      // and ONLY intense light sources (sweeping crosswalk headlights, streetlamps, pharmacy neon)
      // bleed through as ghostly pale desaturated light-perception halos!
      vec3 superBlur = sampleOpticalBlur(vUv, 64.0);
      float lum = dot(superBlur, vec3(0.2126, 0.7152, 0.0722));
      float lightStrength = smoothstep(0.46, 1.15, lum);
      vec3 lightPerception = mix(vec3(lum), superBlur, 0.28) * lightStrength * 0.72;
      impaired = vec3(0.004, 0.0055, 0.009) + lightPerception;

      // Subtle sense of your own white cane in your right hand so body orientation feels grounded
      float caneRegion = smoothstep(0.56, 0.90, vUv.x) * (1.0 - smoothstep(0.0, 0.38, vUv.y));
      impaired += sharp * caneRegion * 0.16;

      // Intimate SHORT-RANGE tactile cane tap feedback (only within ~2m cane reach at bottom foreground —
      // NEVER a full-screen radar! Soft silver-ivory & muted amber ridges fade quietly back to darkness.)
      if (uCanePulse > 0.01) {
        float reachMask = (1.0 - smoothstep(0.04, 0.42, vUv.y)) * (1.0 - smoothstep(0.18, 0.62, abs(vUv.x - 0.5)));
        float ringDist = length((vUv - vec2(0.5, 0.05)) * vec2(aspect, 1.0));
        float waveR = (1.0 - uCanePulse) * 0.56;
        float band = 1.0 - smoothstep(0.0, 0.10, abs(ringDist - waveR));
        float wake = step(ringDist, waveR) * pow(uCanePulse, 1.45) * 0.34;
        float edge = sampleTactileEdge(vUv);

        vec3 tactileHue = mix(vec3(0.84, 0.80, 0.68), vec3(0.96, 0.56, 0.40), uCaneStrike);
        impaired += tactileHue * edge * (band * 1.05 + wake * 0.54) * uCanePulse * reachMask;
        impaired += tactileHue * band * 0.11 * uCanePulse * reachMask;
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
        uCaneStrike: { value: 0 },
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
      caneStrike?: number;
      impactAlpha: number;
    },
  ): void {
    this.material.uniforms.uTime.value = params.time;
    this.material.uniforms.uVisionMode.value = params.visionModeCode;
    this.material.uniforms.uClarity.value = params.clarity;
    this.material.uniforms.uCanePulse.value = params.canePulse;
    this.material.uniforms.uCaneStrike.value = params.caneStrike ?? 0;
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
