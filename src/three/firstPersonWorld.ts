import * as THREE from 'three';
import { ALL_BARRIER_IDS, BarrierId } from '../core/accessibilityFacts';
import { SimulationState } from '../core/simulation';
import {
  BARRIER_PIN_POSITIONS,
  countFixedBarriers,
  getActiveBlockingObstacles,
  getActiveTactileSegments,
  RAIN_PUDDLE_RECT,
  RemodelState,
  WORLD_CONFIG,
} from '../core/streetMap';
import { RoleSwapPhase } from '../core/roleSwap';
import { VISION_MODES, VisionModeId } from '../core/visionModes';
import { OpticalVisionPass } from './opticalVisionPass';
import {
  createApartmentTowerTexture,
  createAsphaltTexture,
  createGlowSpriteTexture,
  createHazardFenceTexture,
  createMunicipalSignTexture,
  createRenovatedSidewalkTexture,
  createShopfrontTexture,
  createSidewalkBumpTexture,
  createSidewalkTexture,
  createTactileTileTextures,
  createVerticalSignTexture,
  createWetRoughnessTexture,
  createZebraTexture,
} from './proceduralTextures';

// Compact human-scale 3D street multiplier (condenses the 300m narrative journey into an authentic ~108m
// boulevard so player stride feels like grounded ~2.8 m/s human walking instead of 62 km/h flying,
// crosswalks span a real ~9.4m, and storefronts sit at real 11-13m street width!)
const STREET_SCALE = 0.36;
const PX_TO_M = (1 / WORLD_CONFIG.PIXELS_PER_METER) * STREET_SCALE;
const EYE_HEIGHT_M = 1.62;

function toM(px: number): number {
  return px * PX_TO_M;
}

function sM(legacyMeters: number): number {
  return legacyMeters * STREET_SCALE;
}

let cachedCoffeeCupTex: THREE.CanvasTexture | null = null;

function get0842CoffeeCupTexture(): THREE.CanvasTexture {
  if (cachedCoffeeCupTex) return cachedCoffeeCupTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Crisp matte warm-white takeaway paper cup body
    ctx.fillStyle = '#f8f5ee';
    ctx.fillRect(0, 0, 512, 256);

    // Kraft cardboard heat sleeve around the waist
    ctx.fillStyle = '#c9a06c';
    ctx.fillRect(0, 74, 512, 114);
    ctx.fillStyle = '#b48752';
    ctx.fillRect(0, 74, 512, 6);
    ctx.fillRect(0, 182, 512, 6);

    // Repeat "08:42" receipt print cleanly around cup so it is legible from any angle!
    for (const cx of [128, 384]) {
      ctx.fillStyle = '#221810';
      ctx.font = 'bold 46px "JetBrains Mono", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('08:42', cx, 134);
      ctx.fillStyle = '#4a331d';
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillText('美式 · 打包急走', cx, 166);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedCoffeeCupTex = tex;
  return tex;
}

/**
 * Sculpted takeaway paper coffee cup with kraft "08:42" sleeve & dark sip lid
 * left behind inside the front basket of the blocking blue shared bicycle.
 */
function build0842CoffeeCup(): THREE.Group {
  const cup = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    map: get0842CoffeeCupTexture(),
    emissive: 0xfff5e0,
    emissiveIntensity: 0.24,
    roughness: 0.55,
    metalness: 0.04,
  });
  const lidMat = new THREE.MeshStandardMaterial({
    color: 0x1e242d,
    roughness: 0.42,
    metalness: 0.12,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.064, 0.23, 18), bodyMat);
  body.position.set(0, 0.115, 0);
  const lidRim = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.094, 0.024, 18), lidMat);
  lidRim.position.set(0, 0.238, 0);
  const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.092, 0.022, 18), lidMat);
  lidTop.position.set(0, 0.258, 0);

  cup.add(body, lidRim, lidTop);
  return cup;
}

/**
 * Rich PBR 3D shared bicycle (realistic yellow/blue/green frames, tires, basket, pedals, seat).
 */
function buildRealisticBike(frameColorHex: number, with0842CoffeeCup = false): THREE.Group {
  const bike = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.9, metalness: 0.1 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 });
  const frameMat = new THREE.MeshStandardMaterial({
    color: frameColorHex,
    roughness: 0.28,
    metalness: 0.48,
    emissive: with0842CoffeeCup ? frameColorHex : 0x000000,
    emissiveIntensity: with0842CoffeeCup ? 0.14 : 0,
  });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

  // Wheels resting cleanly on y = 0 (outer radius = 0.35 + 0.048 = 0.398m -> zero ground clipping!)
  const wheelY = 0.398;
  const tireGeo = new THREE.TorusGeometry(0.35, 0.048, 10, 22);
  const hubGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.08, 10);
  for (const wx of [-0.56, 0.56]) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.position.set(wx, wheelY, 0);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(wx, wheelY, 0);
    bike.add(tire, hub);
  }

  // Clean joined diamond frame (no protruding tubes or clipping basket)
  const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.66, 8), frameMat);
  topTube.rotation.z = Math.PI / 2 - 0.06;
  topTube.position.set(0.04, 0.86, 0);

  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.72, 8), frameMat);
  downTube.rotation.z = 0.82;
  downTube.position.set(0.11, 0.65, 0);

  const chainStay = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.46, 8), frameMat);
  chainStay.rotation.z = Math.PI / 2;
  chainStay.position.set(-0.34, 0.41, 0);

  const seatStay = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.54, 8), frameMat);
  seatStay.rotation.z = -0.58;
  seatStay.position.set(-0.42, 0.64, 0);

  const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.66, 8), frameMat);
  seatPost.rotation.z = -0.22;
  seatPost.position.set(-0.23, 0.72, 0);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.15), seatMat);
  seat.position.set(-0.32, 1.05, 0);

  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.68, 8), frameMat);
  fork.rotation.z = 0.28;
  fork.position.set(0.46, 0.71, 0);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), rimMat);
  stem.position.set(0.36, 1.04, 0);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 8), rimMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0.36, 1.1, 0);

  // Basket mounted cleanly ahead of the headtube (zero fork intersection)
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.36), frameMat);
  basket.position.set(0.56, 0.93, 0);

  bike.add(topTube, downTube, chainStay, seatStay, seatPost, seat, fork, stem, handle, basket);

  if (with0842CoffeeCup) {
    const coffeeCup = build0842CoffeeCup();
    coffeeCup.position.set(0.56, 0.99, 0.02);
    coffeeCup.rotation.z = -0.08;
    coffeeCup.rotation.y = 0.55;
    bike.add(coffeeCup);
  }
  return bike;
}

/**
 * Rich PBR 3D delivery e-bike with glowing yellow/blue thermal food box & reflectors.
 */
function buildRealisticEbike(boxColorHex: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.45, metalness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x11141a, roughness: 0.92 });
  const boxMat = new THREE.MeshStandardMaterial({
    color: boxColorHex,
    roughness: 0.4,
    emissive: boxColorHex,
    emissiveIntensity: 0.12,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.66, 0.64), bodyMat);
  chassis.position.set(0, 0.56, 0);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.6), bodyMat);
  shield.position.set(0.66, 1.02, 0);
  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.26), lampMat);
  headlight.position.set(0.79, 1.08, 0);

  const wheelGeo = new THREE.TorusGeometry(0.28, 0.085, 8, 16);
  const w1 = new THREE.Mesh(wheelGeo, tireMat);
  w1.position.set(-0.62, 0.3, 0);
  const w2 = new THREE.Mesh(wheelGeo, tireMat);
  w2.position.set(0.62, 0.3, 0);

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.58, 0.58), boxMat);
  box.position.set(-0.52, 1.18, 0);

  g.add(chassis, shield, headlight, w1, w2, box);
  return g;
}

/**
 * Realistic evening 3D sedan with piercing twin headlight beams & glowing red taillights!
 * Creates intense photophobia glare in Low Vision & terrifying looming headlights at the silent crosswalk!
 */
function buildRealisticCar(axis: 'horizontal' | 'vertical', bodyColorHex: number): THREE.Group {
  const car = new THREE.Group();
  const paintMat = new THREE.MeshStandardMaterial({
    color: bodyColorHex,
    roughness: 0.28,
    metalness: 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.9 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(0xfff1cc) },
      uOpacity: { value: axis === 'vertical' ? 0.26 : 0.16 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
        float edgeSoft = pow(clamp(ndotv, 0.0, 1.0), 2.2);
        float lenFade = pow(smoothstep(0.0, 0.94, vUv.y), 1.8) * smoothstep(1.0, 0.90, vUv.y);
        gl_FragColor = vec4(uColor, edgeSoft * lenFade * uOpacity);
      }
    `,
  });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.78, 1.92), paintMat);
  lower.position.set(0, 0.62, 0);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.68, 1.66), glassMat);
  cabin.position.set(-0.18, 1.32, 0);

  // 4 rotating wheels with silver rims (exposed in userData.wheels for velocity-driven spin!)
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 });
  const spokeGeo = new THREE.BoxGeometry(0.46, 0.25, 0.08);
  const wheelGroups: THREE.Group[] = [];
  for (const wx of [-1.35, 1.35]) {
    for (const wz of [-0.94, 0.94]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.36, wz);
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.rotation.x = Math.PI / 2;
      const spoke = new THREE.Mesh(spokeGeo, spokeMat);
      spoke.rotation.x = Math.PI / 2;
      wg.add(wheel, spoke);
      car.add(wg);
      wheelGroups.push(wg);
    }
  }
  car.userData.wheels = wheelGroups;

  // Twin bright headlights (+X front) + volumetric headlight cones!
  const beamGeo = new THREE.ConeGeometry(1.75, 10.5, 14, 1, true);
  for (const lz of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.36), headMat);
    hl.position.set(2.22, 0.72, lz);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.38), tailMat);
    tl.position.set(-2.22, 0.74, lz);

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(7.45, 0.65, lz);
    car.add(hl, tl, beam);
  }

  // Bright headlight wash on crosswalk cars so their beams visibly sweep through blind light-perception!
  if (axis === 'vertical') {
    const headLightGlow = new THREE.PointLight(0xfff4d4, 48, 30, 1.35);
    headLightGlow.position.set(3.4, 1.1, 0);
    car.add(headLightGlow);
  }

  car.add(lower, cabin);
  car.scale.setScalar(0.92);

  // Horizontal cars travel West (-X); vertical crosswalk cars travel South (+Z)
  if (axis === 'horizontal') {
    car.rotation.y = Math.PI;
  } else {
    car.rotation.y = -Math.PI / 2;
  }
  return car;
}

/**
 * Evening passerby silhouette holding an umbrella & walking calmly past in the rain.
 */
function buildUmbrellaPedestrian(umbrellaHex: number, coatHex: number, hasPhoneGlow: boolean): THREE.Group {
  const person = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.88 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 });
  const umbMat = new THREE.MeshStandardMaterial({
    color: umbrellaHex,
    roughness: 0.45,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });

  // Hip-pivoted legs so pedestrians walk with natural alternating stride instead of gliding stiffly!
  const legLPivot = new THREE.Group();
  legLPivot.position.set(-0.085, 0.78, 0);
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.78, 8), pantsMat);
  legL.position.set(0, -0.39, 0);
  legLPivot.add(legL);

  const legRPivot = new THREE.Group();
  legRPivot.position.set(0.085, 0.78, 0);
  const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.78, 8), pantsMat);
  legR.position.set(0, -0.39, 0);
  legRPivot.add(legR);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.76, 10), coatMat);
  torso.position.set(0, 1.12, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), skinMat);
  head.position.set(0, 1.62, 0);

  // Umbrella shaft + dome canopy grouped so dry-night scenes can fold the umbrella away
  const umbrella = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.72, 6),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6 }),
  );
  shaft.position.set(0.14, 1.68, 0.06);
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
    umbMat,
  );
  canopy.position.set(0.12, 1.56, 0.04);
  umbrella.add(shaft, canopy);

  person.add(legLPivot, legRPivot, torso, head, umbrella);
  person.userData.umbrella = umbrella;
  person.userData.legL = legLPivot;
  person.userData.legR = legRPivot;
  person.userData.torso = torso;

  // Subtle glowing smartphone screen held by indifferent commuter
  if (hasPhoneGlow) {
    const phone = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.14, 0.015),
      new THREE.MeshBasicMaterial({ color: 0xdbeafe }),
    );
    phone.position.set(-0.14, 1.26, 0.24);
    phone.rotation.x = -0.5;
    person.add(phone);
  }
  return person;
}

/**
 * Visually impaired pedestrian for the role-swap scene: dark glasses, backpack and a sweeping white cane.
 * Local front is +Z (same convention as buildUmbrellaPedestrian). The cane pivot is exposed via userData.
 */
function buildBlindPedestrian(): THREE.Group {
  const person = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x3b4a63, roughness: 0.86 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc9a98a, roughness: 0.7 });
  const glassesMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.2, metalness: 0.6 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 });

  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.8, 8), pantsMat);
  legL.position.set(-0.09, 0.4, 0);
  const legR = legL.clone();
  legR.position.x = 0.09;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.78, 10), coatMat);
  torso.position.set(0, 1.15, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), skinMat);
  head.position.set(0, 1.66, 0);
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.05), glassesMat);
  glasses.position.set(0, 1.68, 0.12);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.14), packMat);
  pack.position.set(0, 1.18, -0.25);
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.6, 8), coatMat);
  armR.position.set(0.24, 1.08, 0.12);
  armR.rotation.x = -0.55;

  // Cane hinged at the right hand; tip rests ~1.1 m ahead on the ground.
  const canePivot = new THREE.Group();
  canePivot.position.set(0.26, 0.86, 0.3);
  const caneMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    emissive: 0x94a3b8,
    emissiveIntensity: 0.55,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.5,
  });
  const caneLen = 1.38;
  const tilt = Math.atan2(1.05, 0.86); // forward reach vs drop
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, caneLen, 8), caneMat);
  shaft.rotation.x = -tilt;
  shaft.position.set(0, -Math.cos(tilt) * caneLen * 0.5, Math.sin(tilt) * caneLen * 0.5);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 8), redMat);
  band.rotation.x = -tilt;
  band.position.set(0, -Math.cos(tilt) * caneLen * 0.82, Math.sin(tilt) * caneLen * 0.82);
  canePivot.add(shaft, band);

  person.add(legL, legR, torso, head, glasses, pack, armR, canePivot);
  person.userData.canePivot = canePivot;
  person.userData.legL = legL;
  person.userData.legR = legR;
  return person;
}

/**
 * Detailed 3D White Cane held in the bottom-right foreground of the first-person camera.
 */
function buildRealisticWhiteCane(): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(0.36, -0.43, -0.4);

  const shaftMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    metalness: 0.2,
    emissive: 0x334155,
    emissiveIntensity: 0.35,
  });
  const redBandMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.3,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
  });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const rollerMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.5,
    emissive: 0xf4b83a,
    emissiveIntensity: 0.45,
  });

  const tiltX = Math.PI / 2 - 0.42;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.015, 1.5, 12), shaftMat);
  shaft.rotation.x = tiltX;
  shaft.position.set(-0.08, -0.26, -0.66);

  const redBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0128, 0.0132, 0.25, 12), redBandMat);
  redBand.rotation.x = tiltX;
  redBand.position.set(-0.1, -0.47, -1.15);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.019, 0.24, 12), gripMat);
  grip.rotation.x = tiltX;
  grip.position.set(-0.06, -0.02, -0.08);

  // Rolling marshmallow cane tip
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 14), rollerMat);
  tip.position.set(-0.11, -0.57, -1.38);

  pivot.add(shaft, redBand, grip, tip);
  return pivot;
}

export interface ProjectedBarrierPin {
  id: BarrierId;
  xPct: number;
  yPct: number;
  visible: boolean;
}

export interface DioramaSurveyOptions {
  focusBarrierId: BarrierId | null;
  selectedBarrierId: BarrierId | null;
  orbitYawOffset: number;
  orbitPitchOffset: number;
  zoomFactor: number;
  panOffsetX: number;
  remodelMode: boolean;
}

interface DioramaMarkerRig {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  beam: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  crystal: THREE.Mesh;
  crystalMat: THREE.MeshBasicMaterial;
  worldX: number;
  worldZ: number;
}

interface ShockwaveFx {
  x: number;
  z: number;
  age: number;
  maxAge: number;
  ringOuter: THREE.Mesh;
  ringOuterMat: THREE.MeshBasicMaterial;
  ringInner: THREE.Mesh;
  ringInnerMat: THREE.MeshBasicMaterial;
  pillar: THREE.Mesh;
  pillarMat: THREE.MeshBasicMaterial;
  particles: THREE.Points;
  particleMat: THREE.PointsMaterial;
  particleVelocities: Float32Array;
  flashLight: THREE.PointLight;
}

export class FirstPersonSonarWorld {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  private readonly opticalPass: OpticalVisionPass;

  private readonly dynamicGroup = new THREE.Group();
  private readonly fxGroup = new THREE.Group();
  private readonly dioramaGroup = new THREE.Group();
  private readonly dioramaTrailGroup = new THREE.Group();
  private readonly dioramaMarkers = new Map<BarrierId, DioramaMarkerRig>();
  private readonly shockwaves: ShockwaveFx[] = [];
  private readonly bikeObstacleMeshes: THREE.Group[] = [];
  private readonly remodelPopGroups = new Map<BarrierId, THREE.Group>();
  private readonly activeRemodelPops: Array<{ id: BarrierId; age: number; duration: number }> = [];
  private bikeRattleTimer = 0;
  private bikeLiftProgress = 0;
  private impactRoll = 0;
  private impactPitch = 0;
  private impactFov = 0;
  private chapterFrom = 0;
  private chapterBlend = 0;
  private chapterTarget = 0;
  private chapterWarpAge = 99;
  private chapterWarpDuration = 2.0;
  private chapterWarpReduced = false;
  private readonly sceneBridge = {
    active: false,
    elapsed: 0,
    duration: 1.05,
    fromPos: new THREE.Vector3(),
    fromQuat: new THREE.Quaternion(),
    fromFov: 66,
    arcHeight: 1.8,
    fovKick: 12,
    warpPeak: 0.72,
  };
  private readonly prologueDiveFrom = {
    pos: new THREE.Vector3(62, 1.72, 65.5),
    quat: new THREE.Quaternion(),
    fov: 66,
  };
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private dioramaCamPos = new THREE.Vector3(175, 68, 148);
  private dioramaLookAt = new THREE.Vector3(175, 2, 52);
  private dioramaInitialized = false;
  private readonly inspectCamPos = new THREE.Vector3();
  private readonly inspectLook = new THREE.Vector3();
  private inspectInitialized = false;
  private lastTrailKey = '';
  private dioramaFogActive = false;
  private readonly carMeshes = new Map<number, THREE.Group>();
  private readonly ambientCars: Array<{ mesh: THREE.Group; speedMps: number; minX: number; maxX: number }> = [];
  private readonly pedestrians: Array<{
    mesh: THREE.Group;
    speedMps: number;
    minX: number;
    maxX: number;
    baseZ: number;
    phase: number;
  }> = [];
  private readonly canePivot: THREE.Group;
  private readonly helperStranger: THREE.Group;
  private readonly blindNpc: THREE.Group;
  private readonly roleSwapHelperPos = new THREE.Vector3();
  private readonly roleSwapCamPos = new THREE.Vector3();
  private readonly roleSwapLook = new THREE.Vector3();
  private roleSwapInitialized = false;
  private readonly homeboundBeacon: THREE.Group;
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private puddleMesh!: THREE.Mesh;
  private sidewalkMat!: THREE.MeshStandardMaterial;
  private oldSidewalkTex!: THREE.CanvasTexture;
  private newSidewalkTex!: THREE.CanvasTexture;
  private wetRoughnessTex!: THREE.CanvasTexture;
  private sidewalkBumpTex!: THREE.CanvasTexture;
  private skyDomeMat!: THREE.ShaderMaterial;
  private readonly lampGlowMat: THREE.SpriteMaterial;
  private readonly lampConeMat: THREE.ShaderMaterial;
  private readonly groundPoolMat: THREE.MeshBasicMaterial;
  private readonly bikeBaySignTex: THREE.CanvasTexture;
  private readonly audibleSignTex: THREE.CanvasTexture;
  private isWarmNight = false;
  private readonly trafficRedLamp: THREE.MeshBasicMaterial;
  private readonly trafficGreenLamp: THREE.MeshBasicMaterial;
  private readonly audibleBeaconRing: THREE.Mesh;
  private readonly blinkingCones: THREE.MeshBasicMaterial[] = [];
  private readonly groundEchoRing: THREE.Mesh;
  private readonly groundEchoMat: THREE.MeshBasicMaterial;
  private readonly drizzleLines: THREE.LineSegments;
  private readonly drizzleGeo: THREE.BufferGeometry;
  private readonly drizzleMat: THREE.LineBasicMaterial;
  private readonly drizzleOffsets: Float32Array;

  private readonly tactileH: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  private readonly tactileV: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  private readonly tactileDot: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  private readonly fenceTex: THREE.CanvasTexture;

  private caneTapAnim = 0;
  private canePulse = 0.65;
  private caneSweepDir = 1;
  private caneStruck = 0;
  private headBobPhase = 0;
  private currentRemodelKey = '';

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    // Damp, desaturated misty twilight evening sky (melancholic documentary atmosphere)
    this.scene.background = new THREE.Color(0x0c131d);
    this.scene.fog = new THREE.FogExp2(0x0d1520, 0.0155);

    this.camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.12, 520);
    this.opticalPass = new OpticalVisionPass(
      (canvas.clientWidth || window.innerWidth) * dpr,
      (canvas.clientHeight || window.innerHeight) * dpr,
    );

    // Pre-generate shared procedural tactile & fence textures
    this.tactileH = createTactileTileTextures('line-h', 1, 1);
    this.tactileV = createTactileTileTextures('line-v', 1, 1);
    this.tactileDot = createTactileTileTextures('dot', 1, 1);
    this.fenceTex = createHazardFenceTexture(4);
    this.lampGlowMat = new THREE.SpriteMaterial({
      map: createGlowSpriteTexture(
        'rgba(255, 248, 224, 0.95)',
        'rgba(255, 206, 118, 0.45)',
        'rgba(255, 168, 72, 0.08)',
      ),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.lampConeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0xffd48a) },
        uOpacity: { value: 0.28 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          // Soft Fresnel silhouette fade so rain-mist cones never show sharp triangular edges!
          float ndotv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
          float edgeSoft = pow(clamp(ndotv, 0.0, 1.0), 2.35);
          // Smooth vertical falloff from lantern top (vUv.y = 1) down to misty street floor (vUv.y = 0)
          float vertFade = pow(smoothstep(0.0, 0.96, vUv.y), 1.75) * smoothstep(1.0, 0.90, vUv.y);
          float alpha = edgeSoft * vertFade * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    this.groundPoolMat = new THREE.MeshBasicMaterial({
      map: createGlowSpriteTexture(
        'rgba(255, 214, 134, 0.24)',
        'rgba(255, 190, 96, 0.11)',
        'rgba(255, 170, 72, 0.02)',
      ),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.bikeBaySignTex = createMunicipalSignTexture(
      '非机动车规范停放区',
      '请勿占用黄色盲道 · 多推半米',
      '#12468A',
      '#38C98A',
    );
    this.audibleSignTex = createMunicipalSignTexture(
      '过街音响提示装置',
      '绿灯响起 · 安心直行过街',
      '#0E5B43',
      '#F4B83A',
    );

    this.trafficRedLamp = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    this.trafficGreenLamp = new THREE.MeshBasicMaterial({ color: 0x163827 });

    this.audibleBeaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38c98a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.audibleBeaconRing.visible = false;

    // Subtle organic tactile ring on pavement where cane strikes!
    this.groundEchoMat = new THREE.MeshBasicMaterial({
      color: 0xf4b83a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.groundEchoRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 48), this.groundEchoMat);
    this.groundEchoRing.rotation.x = -Math.PI / 2;
    this.groundEchoRing.position.y = 0.06;
    this.scene.add(this.groundEchoRing);

    // Subtle twilight mist / fine drizzle streaks orbiting around the player
    const dropCount = 260;
    this.drizzleOffsets = new Float32Array(dropCount * 3);
    const dropPositions = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i += 1) {
      const ox = (Math.random() - 0.5) * 34;
      const oy = Math.random() * 14;
      const oz = (Math.random() - 0.5) * 34;
      this.drizzleOffsets[i * 3] = ox;
      this.drizzleOffsets[i * 3 + 1] = oy;
      this.drizzleOffsets[i * 3 + 2] = oz;
      dropPositions[i * 6] = ox;
      dropPositions[i * 6 + 1] = oy;
      dropPositions[i * 6 + 2] = oz;
      dropPositions[i * 6 + 3] = ox - 0.05;
      dropPositions[i * 6 + 4] = oy - 0.42;
      dropPositions[i * 6 + 5] = oz;
    }
    this.drizzleGeo = new THREE.BufferGeometry();
    this.drizzleGeo.setAttribute('position', new THREE.BufferAttribute(dropPositions, 3));
    this.drizzleMat = new THREE.LineBasicMaterial({
      color: 0xa6bed4,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.drizzleLines = new THREE.LineSegments(this.drizzleGeo, this.drizzleMat);
    this.drizzleLines.frustumCulled = false;
    this.scene.add(this.drizzleLines);

    this.setupLighting();
    this.buildRealisticStreetArchitecture();
    this.scene.add(this.dynamicGroup);
    this.scene.add(this.fxGroup);
    this.initDioramaOverlayObjects();
    this.dioramaGroup.visible = false;
    this.dioramaTrailGroup.visible = false;
    this.scene.add(this.dioramaGroup);
    this.scene.add(this.dioramaTrailGroup);

    // Kind Stranger guiding you by the elbow during "向路人求助" (warm camel coat + amber umbrella in rain)
    this.helperStranger = buildUmbrellaPedestrian(0xd97706, 0xb4692c, false);
    const helperWarmLight = new THREE.PointLight(0xfde68a, 8, 6.5, 1.5);
    helperWarmLight.position.set(0, 1.5, 0);
    this.helperStranger.add(helperWarmLight);
    this.helperStranger.visible = false;
    this.scene.add(this.helperStranger);

    // Role-swap scene: a visually impaired pedestrian waiting at the audible crosswalk
    this.blindNpc = buildBlindPedestrian();
    const npcFill = new THREE.PointLight(0xfff1d6, 6, 7, 1.6);
    npcFill.position.set(0, 2.4, 1.2);
    this.blindNpc.add(npcFill);
    this.blindNpc.visible = false;
    this.scene.add(this.blindNpc);

    // Subtle glowing emerald homebound arrival beacon at west crosswalk curb (visible ONLY in Stage 2 blind-return!)
    this.homeboundBeacon = new THREE.Group();
    const hbRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.35, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38c98a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    hbRing.rotation.x = -Math.PI / 2;
    hbRing.position.y = 0.08;
    const hbLight = new THREE.PointLight(0x38c98a, 24, 24, 1.4);
    hbLight.position.set(0, 2.8, 0);
    this.homeboundBeacon.add(hbRing, hbLight);
    this.homeboundBeacon.position.set(toM(808), 0, toM(274));
    this.homeboundBeacon.visible = false;
    this.scene.add(this.homeboundBeacon);

    // First-person cane + gentle fill light attached to camera so cane is naturally lit
    this.canePivot = buildRealisticWhiteCane();
    const caneLight = new THREE.PointLight(0xeef6ff, 1.2, 4.5);
    caneLight.position.set(0.2, 0.1, -0.3);
    this.camera.add(this.canePivot, caneLight);
    this.scene.add(this.camera);
  }

  private setupLighting(): void {
    // Atmospheric twilight metropolitan sky dome (deep stormy indigo zenith -> misty urban horizon glow!)
    this.skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color(0x050912) },
        uMid: { value: new THREE.Color(0x111c2e) },
        uHorizon: { value: new THREE.Color(0x282732) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos - vec3(170.0, 0.0, 60.0)).y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
          col = mix(col, uZenith, smoothstep(0.18, 0.72, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(280, 24, 16), this.skyDomeMat);
    skyDome.position.set(60, 0, 22);
    this.scene.add(skyDome);

    // Restrained twilight ambient fill so warm streetlamp & storefront pools sculpt real 3D light/shadow contrast
    this.hemiLight = new THREE.HemisphereLight(0x6e98cc, 0x1a2230, 0.58);
    this.scene.add(this.hemiLight);

    // Cool rainy moon/sky key light grazing across wet pavement & bump maps
    this.dirLight = new THREE.DirectionalLight(0xa8c8f0, 0.52);
    this.dirLight.position.set(80, 65, 110);
    this.scene.add(this.dirLight);
  }

  private setAtmosphereMode(warmClearNight: boolean): void {
    this.dioramaGroup.visible = false;
    this.dioramaTrailGroup.visible = false;
    this.fxGroup.visible = false;
    this.blindNpc.visible = false;
    // Keep umbrellas aligned with the weather: open in rain, folded away on dry warm nights
    const helperUmbrella = this.helperStranger.userData.umbrella as THREE.Group | undefined;
    if (helperUmbrella) {
      helperUmbrella.visible = !warmClearNight;
    }
    for (const ped of this.pedestrians) {
      const u = ped.mesh.userData.umbrella as THREE.Group | undefined;
      if (u) u.visible = !warmClearNight;
    }
    if (this.isWarmNight === warmClearNight && !this.dioramaFogActive) return;
    this.dioramaFogActive = false;
    this.isWarmNight = warmClearNight;
    if (warmClearNight) {
      this.scene.background = new THREE.Color(0x131d2d);
      this.scene.fog = new THREE.FogExp2(0x162132, 0.0078);
      if (this.skyDomeMat) {
        this.skyDomeMat.uniforms.uZenith.value.setHex(0x0a1324);
        this.skyDomeMat.uniforms.uMid.value.setHex(0x1a2940);
        this.skyDomeMat.uniforms.uHorizon.value.setHex(0x3a322d);
      }
      this.hemiLight.color.setHex(0xffe5bc);
      this.hemiLight.groundColor.setHex(0x3c3227);
      this.hemiLight.intensity = 1.12;
      this.dirLight.color.setHex(0xffdfa3);
      this.dirLight.intensity = 1.05;
      this.drizzleLines.visible = false;
      this.lampConeMat.uniforms.uOpacity.value = 0.12;
      if (this.puddleMesh) this.puddleMesh.visible = false;
      if (this.sidewalkMat && this.newSidewalkTex) {
        this.sidewalkMat.map = this.newSidewalkTex;
        this.sidewalkMat.roughnessMap = null;
        this.sidewalkMat.roughness = 0.72;
        this.sidewalkMat.metalness = 0.05;
        this.sidewalkMat.needsUpdate = true;
      }
    } else {
      this.scene.background = new THREE.Color(0x0b121c);
      this.scene.fog = new THREE.FogExp2(0x0d1522, 0.0118);
      if (this.skyDomeMat) {
        this.skyDomeMat.uniforms.uZenith.value.setHex(0x050912);
        this.skyDomeMat.uniforms.uMid.value.setHex(0x111c2e);
        this.skyDomeMat.uniforms.uHorizon.value.setHex(0x282732);
      }
      this.hemiLight.color.setHex(0x6e98cc);
      this.hemiLight.groundColor.setHex(0x1a2230);
      this.hemiLight.intensity = 0.58;
      this.dirLight.color.setHex(0xa8c8f0);
      this.dirLight.intensity = 0.52;
      this.drizzleLines.visible = true;
      this.lampConeMat.uniforms.uOpacity.value = 0.28;
      if (this.puddleMesh) this.puddleMesh.visible = true;
      if (this.sidewalkMat && this.oldSidewalkTex) {
        this.sidewalkMat.map = this.oldSidewalkTex;
        this.sidewalkMat.roughnessMap = this.wetRoughnessTex;
        this.sidewalkMat.roughness = 0.54;
        this.sidewalkMat.metalness = 0.24;
        this.sidewalkMat.needsUpdate = true;
      }
    }
  }

  private buildRealisticStreetArchitecture(): void {
    const worldW = toM(WORLD_CONFIG.WIDTH);
    const worldD = toM(WORLD_CONFIG.HEIGHT);
    const swTop = toM(WORLD_CONFIG.SIDEWALK_TOP);
    const swBot = toM(WORLD_CONFIG.SIDEWALK_BOTTOM);
    const cwX = toM(WORLD_CONFIG.CROSSWALK_X);
    const cwW = toM(WORLD_CONFIG.CROSSWALK_W);

    // 1. Textured Wet Urban Granite Sidewalk (with specular puddle roughnessMap & bevel bumpMap!)
    this.oldSidewalkTex = createSidewalkTexture(22, 6);
    this.newSidewalkTex = createRenovatedSidewalkTexture(22, 6);
    this.wetRoughnessTex = createWetRoughnessTexture(12, 4);
    this.sidewalkBumpTex = createSidewalkBumpTexture(22, 6);
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.oldSidewalkTex,
      roughnessMap: this.wetRoughnessTex,
      bumpMap: this.sidewalkBumpTex,
      bumpScale: 0.055,
      roughness: 0.54,
      metalness: 0.24,
    });
    const swMesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, swBot - swTop), this.sidewalkMat);
    swMesh.rotation.x = -Math.PI / 2;
    swMesh.position.set(worldW / 2, 0, (swTop + swBot) / 2);
    this.scene.add(swMesh);

    // 2. Damp Evening Asphalt Road (lowered 14cm curb, subtle wet sheen catching streetlamps & headlights)
    // Also add a dark glistening rainwater puddle at ~95m (non-blocking atmospheric micro-moment!)
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x3b5370,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.42,
    });
    this.puddleMesh = new THREE.Mesh(
      new THREE.CircleGeometry(toM(RAIN_PUDDLE_RECT.h) * 0.52, 24),
      puddleMat,
    );
    this.puddleMesh.rotation.x = -Math.PI / 2;
    this.puddleMesh.scale.set(0.75, 1.15, 1);
    this.puddleMesh.position.set(
      toM(RAIN_PUDDLE_RECT.x + RAIN_PUDDLE_RECT.w / 2),
      0.048,
      toM(RAIN_PUDDLE_RECT.y + RAIN_PUDDLE_RECT.h / 2),
    );
    this.scene.add(this.puddleMesh);

    const roadTex = createAsphaltTexture(14, 2);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.36,
      metalness: 0.24,
    });
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldD - swBot + 12), roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(worldW / 2, -0.14, swBot + (worldD - swBot + 12) / 2);
    this.scene.add(roadMesh);

    // Cross-street asphalt running North-South through crosswalk
    const crossRoadMat = new THREE.MeshStandardMaterial({ color: 0x1a212b, roughness: 0.72 });
    const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(cwW, worldD + 26), crossRoadMat);
    crossRoad.rotation.x = -Math.PI / 2;
    crossRoad.position.set(cwX + cwW / 2, -0.02, worldD / 2);
    this.scene.add(crossRoad);

    // Painted Zebra Crossing
    const zebraMat = new THREE.MeshStandardMaterial({
      map: createZebraTexture(),
      roughness: 0.75,
    });
    const zebra = new THREE.Mesh(new THREE.PlaneGeometry(cwW, swBot - swTop), zebraMat);
    zebra.rotation.x = -Math.PI / 2;
    zebra.position.set(cwX + cwW / 2, 0.012, (swTop + swBot) / 2);
    this.scene.add(zebra);

    // Concrete curb edge along south sidewalk
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x7b8798, roughness: 0.82 });
    const curbWest = new THREE.Mesh(new THREE.BoxGeometry(cwX, 0.16, 0.3), curbMat);
    curbWest.position.set(cwX / 2, -0.06, swBot);
    const curbEast = new THREE.Mesh(new THREE.BoxGeometry(worldW - (cwX + cwW), 0.16, 0.3), curbMat);
    curbEast.position.set(cwX + cwW + (worldW - (cwX + cwW)) / 2, -0.06, swBot);
    this.scene.add(curbWest, curbEast);

    // 3. Authentic Lit Chinese Street Shopfront Buildings along North Side (real ~12-13m storefront width!)
    //    with 3D protruding rain awnings, fascia cornice trim, projecting vertical neon sign blades & warm wet-stone light spill!
    const shopConfigs = [
      { x: sM(18), w: sM(30), h: 7.4, title: '阳光社区大门', sub: '起点 · 距药店 300m', blade: '阳光社区', bg: '#1E3A5F', accent: '#60A5FA', glow: '#FDE68A', glowHex: 0xfde68a },
      { x: sM(54), w: sM(36), h: 8.2, title: '24H 便利超市', sub: '生鲜 · 日用 · 热饮', blade: '便利超市', bg: '#0F4C81', accent: '#38BDF8', glow: '#BAE6FD', glowHex: 0xbae6fd },
      { x: sM(96), w: sM(36), h: 7.4, title: '老街早点铺', sub: '豆浆 · 包子 · 面点', blade: '老街早点', bg: '#7C2D12', accent: '#FB923C', glow: '#FED7AA', glowHex: 0xfed7aa },
      { x: sM(140), w: sM(34), h: 7.8, title: '文具打印店', sub: '复印 · 论文装订', blade: '文具打印', bg: '#1E293B', accent: '#94A3B8', glow: '#E2E8F0', glowHex: 0xdbeafe },
      { x: sM(222), w: sM(36), h: 7.6, title: '巷口面馆', sub: '特色拌面 · 营业至23:00', blade: '巷口面馆', bg: '#881337', accent: '#FB7185', glow: '#FDE68A', glowHex: 0xfdba74 },
      { x: sM(264), w: sM(36), h: 7.2, title: '街角手冲咖啡', sub: 'CORNER COFFEE · 外摆区', blade: '手冲咖啡', bg: '#451A03', accent: '#F59E0B', glow: '#FDBA74', glowHex: 0xfdba74 },
      { x: sM(308), w: sM(36), h: 8.2, title: '24H 社区大药房', sub: '医保定点 · 夜间窗口', blade: '24H药房', bg: '#065F46', accent: '#34D399', glow: '#A7F3D0', glowHex: 0x6ee7b7 },
    ];
    const sideWallMat = new THREE.MeshStandardMaterial({ color: 0x222c3c, roughness: 0.9 });
    const awningMat = new THREE.MeshStandardMaterial({ color: 0x1b2534, roughness: 0.48, metalness: 0.55 });
    const strutMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.78 });

    for (const s of shopConfigs) {
      const facadeTex = createShopfrontTexture({
        signTitle: s.title,
        signSub: s.sub,
        signBg: s.bg,
        signText: '#FFFFFF',
        wallColor: '#2B3648',
        windowGlow: s.glow,
      });
      const frontMat = new THREE.MeshStandardMaterial({
        map: facadeTex,
        emissiveMap: facadeTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.72,
        roughness: 0.68,
      });
      // Box material order: +x, -x, +y, -y, +z (facing south onto sidewalk!), -z
      const mats = [sideWallMat, sideWallMat, sideWallMat, sideWallMat, frontMat, sideWallMat];
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, 8), mats);
      bldg.position.set(s.x, s.h / 2, swTop - 4.1);
      this.scene.add(bldg);

      // 3D protruding rain awning / storefront canopy with angled steel overhang & vertical pillars
      const awning = new THREE.Mesh(new THREE.BoxGeometry(s.w - 0.6, 0.18, 2.2), awningMat);
      awning.position.set(s.x, 3.65, swTop + 1.0);
      awning.rotation.x = 0.14;
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.3, 0.32, 0.5), sideWallMat);
      cornice.position.set(s.x, s.h - 0.12, swTop + 0.1);
      this.scene.add(awning, cornice);

      for (const sx of [-s.w * 0.44, s.w * 0.44]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.22), strutMat);
        col.position.set(s.x + sx, 1.8, swTop + 1.95);
        this.scene.add(col);
      }

      // Projecting 3D illuminated vertical Chinese neon sign blade (visible in layered depth down the street!)
      const bladeTex = createVerticalSignTexture(s.blade, s.bg, s.accent);
      const bladeFaceMat = new THREE.MeshStandardMaterial({
        map: bladeTex,
        emissiveMap: bladeTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 1.12,
        roughness: 0.28,
      });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.1, 1.1), [
        bladeFaceMat,
        bladeFaceMat,
        strutMat,
        strutMat,
        strutMat,
        strutMat,
      ]);
      blade.position.set(s.x + s.w * 0.34, 5.2, swTop + 0.88);
      const bracketTop = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.9), strutMat);
      bracketTop.position.set(s.x + s.w * 0.34, 6.2, swTop + 0.4);
      const bracketBot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.9), strutMat);
      bracketBot.position.set(s.x + s.w * 0.34, 4.2, swTop + 0.4);
      this.scene.add(blade, bracketTop, bracketBot);

      // Warm wet-pavement storefront reflection pool spilling out from the glowing glass windows
      const spillMat = new THREE.MeshBasicMaterial({
        map: createGlowSpriteTexture(
          'rgba(255, 240, 200, 0.24)',
          'rgba(255, 215, 145, 0.10)',
          'rgba(255, 195, 110, 0.01)',
        ),
        color: s.glowHex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const spill = new THREE.Mesh(new THREE.PlaneGeometry(s.w * 0.88, 6.8), spillMat);
      spill.rotation.x = -Math.PI / 2;
      spill.position.set(s.x, 0.016, swTop + 3.2);
      this.scene.add(spill);
    }

    // 3B. Complete 360° Chinese Evening City Skyline (human-scale residential towers around the compact avenue!)
    const towerTexA = createApartmentTowerTexture(1);
    const towerTexB = createApartmentTowerTexture(2);
    const towerMatA = new THREE.MeshStandardMaterial({
      map: towerTexA,
      emissiveMap: towerTexA,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.58,
      roughness: 0.85,
    });
    const towerMatB = new THREE.MeshStandardMaterial({
      map: towerTexB,
      emissiveMap: towerTexB,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.52,
      roughness: 0.85,
    });
    const roofBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    // North residential high-rises behind the street shops
    const northTowers = [
      { x: sM(24), w: 12, h: 24, z: swTop - 13 },
      { x: sM(64), w: 14, h: 30, z: swTop - 15 },
      { x: sM(108), w: 12, h: 26, z: swTop - 14 },
      { x: sM(150), w: 14, h: 32, z: swTop - 15 },
      { x: sM(218), w: 13, h: 28, z: swTop - 14 },
      { x: sM(262), w: 14, h: 34, z: swTop - 15 },
      { x: sM(308), w: 13, h: 28, z: swTop - 14 },
    ];
    northTowers.forEach((nt, idx) => {
      const m = idx % 2 === 0 ? towerMatA : towerMatB;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(nt.w, nt.h, 11), [
        m, m, sideWallMat, sideWallMat, m, m,
      ]);
      tower.position.set(nt.x, nt.h / 2, nt.z);
      this.scene.add(tower);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), roofBeaconMat);
      beacon.position.set(nt.x, nt.h + 0.35, nt.z);
      this.scene.add(beacon);
    });

    // Opposite south sidewalk + full row of evening buildings across the 14m 4-lane avenue!
    const southSwZ = swBot + 14;
    const southSw = new THREE.Mesh(new THREE.PlaneGeometry(worldW + 30, 8), this.sidewalkMat);
    southSw.rotation.x = -Math.PI / 2;
    southSw.position.set(worldW / 2, 0, southSwZ + 4);
    this.scene.add(southSw);

    for (let sx = -4; sx <= worldW + 10; sx += 14) {
      if (sx > cwX - 5 && sx < cwX + cwW + 5) continue;
      const idx = Math.abs(Math.round(sx / 14));
      const sh = 16 + (idx % 4) * 5;
      const sw = 11.5 + (idx % 2) * 1.5;
      const m = idx % 2 === 0 ? towerMatB : towerMatA;
      const sb = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 10), [
        m, m, sideWallMat, sideWallMat, m, m,
      ]);
      sb.position.set(sx, sh / 2, southSwZ + 9);
      this.scene.add(sb);
    }

    // Far East & West horizon city skyline towers fading naturally into dusk fog
    const horizonTowers = [
      { x: worldW + 12, z: swTop - 3, w: 12, h: 28 },
      { x: worldW + 14, z: (swTop + swBot) / 2, w: 11, h: 24 },
      { x: worldW + 13, z: swBot + 12, w: 13, h: 32 },
      { x: worldW + 26, z: swTop + 8, w: 14, h: 36 },
      { x: -12, z: swTop - 2, w: 12, h: 26 },
      { x: -14, z: (swTop + swBot) / 2, w: 11, h: 24 },
      { x: -12, z: swBot + 10, w: 13, h: 30 },
    ];
    horizonTowers.forEach((ht, idx) => {
      const m = idx % 2 === 0 ? towerMatA : towerMatB;
      const tb = new THREE.Mesh(new THREE.BoxGeometry(ht.w, ht.h, 12), [
        m, m, sideWallMat, sideWallMat, m, m,
      ]);
      tb.position.set(ht.x, ht.h / 2, ht.z);
      this.scene.add(tb);
    });

    // 4. Warm Evening Streetlamps with HDR Bloom Bulbs, Soft Additive Halo Sprites, Volumetric Rain Cones & Wet Ground Pools!
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.36, metalness: 0.78 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.95, 1.72, 1.28) });
    const coneGeo = new THREE.ConeGeometry(2.6, 5.1, 16, 1, true);
    const pedConeGeo = new THREE.ConeGeometry(2.0, 4.1, 14, 1, true);
    const poolGeo = new THREE.PlaneGeometry(9.5, 9.5);
    const pedPoolGeo = new THREE.PlaneGeometry(8.0, 8.0);

    const addStreetLamp = (
      lx: number,
      lz: number,
      armDz: number,
      height: number,
      withPointLight: boolean,
      lightIntensity = 36,
      lightDist = 26,
    ) => {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.11, height, 8),
        poleMat,
      );
      post.position.set(lx, height / 2, lz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.4, 8), poleMat);
      base.position.set(lx, 0.2, lz);
      const armLen = Math.abs(armDz);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, armLen), poleMat);
      arm.position.set(lx, height - 0.14, lz + armDz * 0.5);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.56), poleMat);
      const headZ = lz + armDz;
      hood.position.set(lx, height - 0.16, headZ);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), bulbMat);
      bulb.position.set(lx, height - 0.25, headZ);

      const glow = new THREE.Sprite(this.lampGlowMat);
      glow.position.set(lx, height - 0.25, headZ);
      glow.scale.set(2.3, 2.3, 1);

      const cone = new THREE.Mesh(height > 5.0 ? coneGeo : pedConeGeo, this.lampConeMat);
      const coneH = height > 5.0 ? 5.1 : 4.1;
      cone.position.set(lx, height - 0.28 - coneH / 2, headZ);

      const pool = new THREE.Mesh(height > 5.0 ? poolGeo : pedPoolGeo, this.groundPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lx, 0.018, headZ);

      this.scene.add(post, base, arm, hood, bulb, glow, cone, pool);

      if (withPointLight) {
        const ptLight = new THREE.PointLight(0xffcb78, lightIntensity, lightDist, 1.4);
        ptLight.position.set(lx, height - 0.5, headZ);
        this.scene.add(ptLight);
      }
    };

    // Outer avenue curb lamps
    const lampPositionsX = [10, 26, 44, 60, 78, 94, 110];
    for (const lx of lampPositionsX) {
      addStreetLamp(lx, swBot - 0.45, -1.25, 5.4, false);

      const oppPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 8), poleMat);
      oppPost.position.set(lx + 5, 2.7, swBot + 14.2);
      const oppBulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), bulbMat);
      oppBulb.position.set(lx + 5, 5.15, swBot + 13.1);
      const oppGlow = new THREE.Sprite(this.lampGlowMat);
      oppGlow.position.set(lx + 5, 5.15, swBot + 13.1);
      oppGlow.scale.set(2.5, 2.5, 1);
      this.scene.add(oppPost, oppBulb, oppGlow);
    }

    // Inner pedestrian promenade lamps safely clear of bike bay, pole detour, crosswalk, fence & pharmacy door!
    const northPromenadeLamps: Array<[number, number, boolean]> = [
      [10, 14.8, true],
      [25.2, 15.6, true], // hero golden pool illuminating #1 tangled bikes & opening shot!
      [41, 14.8, false],
      [55, 14.8, true],
      [81, 14.8, true],
      [105, 14.8, false],
    ];
    for (const [lx, lz, hasLight] of northPromenadeLamps) {
      addStreetLamp(lx, lz, 1.05, 4.5, hasLight, lx === 25.2 ? 44 : 36, 26);
    }

    const southPromenadeLamps: Array<[number, number, boolean]> = [
      [16, 28.6, false],
      [33, 28.6, true],
      [45, 28.6, false],
      [60, 28.6, false],
      [80, 28.6, false],
      [96, 28.6, true],
      [109, 28.6, false],
    ];
    for (const [lx, lz, hasLight] of southPromenadeLamps) {
      addStreetLamp(lx, lz, -1.05, 4.5, hasLight, 36, 26);
    }

    // 5. Multi-Tiered Urban Street Trees with Stone Tree-Pit Curbs + Bollards + Bus Stop
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.94 });
    const leafDarkMat = new THREE.MeshStandardMaterial({ color: 0x163326, roughness: 0.86 });
    const leafMidMat = new THREE.MeshStandardMaterial({ color: 0x204735, roughness: 0.82 });
    const treeCurbMat = new THREE.MeshStandardMaterial({ color: 0x525e6e, roughness: 0.84 });
    const treeSoilMat = new THREE.MeshStandardMaterial({ color: 0x28211b, roughness: 0.98 });

    const addLayeredTree = (tx: number, tz: number, scale = 0.85) => {
      const pit = new THREE.Mesh(new THREE.BoxGeometry(1.7 * scale, 0.14, 1.7 * scale), treeCurbMat);
      pit.position.set(tx, 0.07, tz);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(1.35 * scale, 0.16, 1.35 * scale), treeSoilMat);
      soil.position.set(tx, 0.07, tz);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12 * scale, 0.19 * scale, 2.7 * scale, 8),
        trunkMat,
      );
      trunk.position.set(tx, 1.35 * scale, tz);
      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35 * scale, 1), leafDarkMat);
      c1.position.set(tx, 3.45 * scale, tz);
      c1.scale.set(1.15, 0.85, 1.1);
      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05 * scale, 1), leafMidMat);
      c2.position.set(tx + 0.6 * scale, 3.0 * scale, tz - 0.38 * scale);
      const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.98 * scale, 1), leafDarkMat);
      c3.position.set(tx - 0.55 * scale, 3.1 * scale, tz + 0.44 * scale);
      this.scene.add(pit, soil, trunk, c1, c2, c3);
    };

    for (const tx of [14, 24, 35, 47, 57, 81, 92, 104]) {
      addLayeredTree(tx, swBot - 1.1, 0.9);
    }
    for (const [tx, tz] of [
      [18, 13.0],
      [46, 13.0],
      [86, 13.0],
      [21, 30.2],
      [38, 30.2],
      [88, 30.2],
    ]) {
      addLayeredTree(tx, tz, 0.78);
    }

    // Steel roadside bollards & dark-green trash bins along the sidewalk edge
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
    const bollardReflectMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.25,
    });
    const binMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.65 });
    for (let bx = 6; bx < worldW - 5; bx += 4.5) {
      if (bx > cwX - 2 && bx < cwX + cwW + 2) continue;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.78, 8), bollardMat);
      post.position.set(bx, 0.39, swBot - 0.3);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), bollardReflectMat);
      ring.position.set(bx, 0.64, swBot - 0.3);
      this.scene.add(post, ring);
    }
    for (const binX of [18, 42, 84, 106]) {
      const bin = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.48), binMat);
      bin.position.set(binX, 0.475, swBot - 1.15);
      this.scene.add(bin);
    }

    // Atmospheric Evening Community Bus-Stop Shelter (dark navy backlit route map — never a blank white box!)
    const busStopX = sM(122);
    const shelterFrameMat = new THREE.MeshStandardMaterial({ color: 0x182230, metalness: 0.65, roughness: 0.38 });
    const busCanvas = document.createElement('canvas');
    busCanvas.width = 512;
    busCanvas.height = 384;
    const bctx = busCanvas.getContext('2d');
    if (bctx) {
      const grad = bctx.createLinearGradient(0, 0, 0, 384);
      grad.addColorStop(0, '#0e1b2e');
      grad.addColorStop(1, '#09121f');
      bctx.fillStyle = grad;
      bctx.fillRect(0, 0, 512, 384);
      bctx.fillStyle = '#14304d';
      bctx.fillRect(0, 0, 512, 74);
      bctx.fillStyle = '#f4b83a';
      bctx.fillRect(24, 24, 10, 28);
      bctx.fillStyle = '#e2e8f0';
      bctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
      bctx.fillText('阳光社区公交站', 48, 49);
      bctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      bctx.lineWidth = 5;
      bctx.beginPath();
      bctx.moveTo(42, 165);
      bctx.lineTo(470, 165);
      bctx.stroke();
      for (let k = 0; k < 6; k += 1) {
        bctx.fillStyle = k === 2 ? '#f4b83a' : '#7dd3fc';
        bctx.beginPath();
        bctx.arc(62 + k * 78, 165, k === 2 ? 10 : 6, 0, Math.PI * 2);
        bctx.fill();
      }
      bctx.fillStyle = '#94a3b8';
      bctx.font = '20px "Microsoft YaHei", sans-serif';
      bctx.fillText('108路 · 316路  末班 23:00', 42, 232);
      bctx.fillStyle = '#64748b';
      bctx.font = '18px "Microsoft YaHei", sans-serif';
      bctx.fillText('请礼让无障碍通道与盲道通行', 42, 292);
      bctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      bctx.lineWidth = 4;
      bctx.strokeRect(8, 8, 496, 368);
    }
    const busTex = new THREE.CanvasTexture(busCanvas);
    busTex.colorSpace = THREE.SRGBColorSpace;
    const shelterAdMat = new THREE.MeshStandardMaterial({
      map: busTex,
      emissiveMap: busTex,
      emissive: new THREE.Color(0x93c5fd),
      emissiveIntensity: 0.42,
      roughness: 0.3,
    });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.14, 1.75), shelterFrameMat);
    roof.position.set(busStopX, 2.7, swBot - 1.6);
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.7, 0.12), shelterFrameMat);
    postL.position.set(busStopX - 2.1, 1.35, swBot - 2.25);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.7, 0.12), shelterFrameMat);
    postR.position.set(busStopX + 2.1, 1.35, swBot - 2.25);
    const adFrame = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.76, 0.16), shelterFrameMat);
    adFrame.position.set(busStopX, 1.48, swBot - 2.28);
    const adPanel = new THREE.Mesh(new THREE.BoxGeometry(2.16, 1.56, 0.18), shelterAdMat);
    adPanel.position.set(busStopX, 1.48, swBot - 2.28);
    this.scene.add(roof, postL, postR, adFrame, adPanel);

    // Decorative parked bicycles neatly perpendicular along north shopfront walls (zero pair overlap!)
    const wallBikeColors = [0xfacc15, 0x38bdf8, 0x22c55e, 0xe2e8f0];
    for (let i = 0; i < 10; i += 1) {
      const bx = 10 + i * 10.5;
      if (bx > cwX - 3.5 && bx < cwX + cwW + 3.5) continue;
      for (let j = 0; j < 2; j += 1) {
        const b = buildRealisticBike(wallBikeColors[(i + j) % wallBikeColors.length]);
        b.position.set(bx + j * 1.45, 0, swTop + 1.9 + (j % 2) * 0.14);
        b.rotation.y = Math.PI / 2 + (j === 0 ? 0.14 : -0.16);
        b.scale.setScalar(0.94);
        this.scene.add(b);
      }
    }

    // Curbside parked cars along the far road lane
    const parkedPaints = [0x334155, 0x475569, 0x1e3a5f, 0x3f3f46, 0x1f2937];
    [16, 34, 54, 86, 104].forEach((px, idx) => {
      const parked = buildRealisticCar('horizontal', parkedPaints[idx % parkedPaints.length]);
      parked.position.set(px, -0.14, swBot + 11.0);
      this.scene.add(parked);
    });

    // 4 Continuously Streaming Ambient Traffic Sedans on the Main 4-Lane Avenue (~38 km/h!)
    const trafficSpecs = [
      { x: 16, z: swBot + 3.2, speed: -10.5, paint: 0x94a3b8 },
      { x: 68, z: swBot + 3.2, speed: -11.6, paint: 0x475569 },
      { x: 36, z: swBot + 7.2, speed: 10.8, paint: 0x334155 },
      { x: 92, z: swBot + 7.2, speed: 9.8, paint: 0x64748b },
    ];
    for (const ts of trafficSpecs) {
      const car = buildRealisticCar('horizontal', ts.paint);
      if (ts.speed > 0) car.rotation.y = 0; // Eastbound lane
      car.position.set(ts.x, -0.14, ts.z);
      this.scene.add(car);
      this.ambientCars.push({ mesh: car, speedMps: ts.speed, minX: -8, maxX: worldW + 8 });
    }

    // 10 Living Evening Pedestrians Holding Umbrellas Striding Along Both Sidewalk Lanes!
    const umbColors = [0x1e293b, 0x334155, 0x1e3a5f, 0x4c1d3d, 0x475569, 0x0f172a];
    const coatColors = [0x18181b, 0x1e293b, 0x27272a, 0x292524, 0x172554];
    const pedSpecs = [
      { x: sM(28), z: swTop + 3.8, speed: 1.32, phone: true },
      { x: sM(74), z: swTop + 4.8, speed: -1.38, phone: false },
      { x: sM(118), z: swBot - 3.6, speed: 1.25, phone: true },
      { x: sM(156), z: swTop + 4.2, speed: -1.28, phone: false },
      { x: sM(196), z: swBot - 3.9, speed: -1.42, phone: true },
      { x: sM(230), z: swTop + 4.0, speed: 1.35, phone: false },
      { x: sM(266), z: swBot - 3.5, speed: -1.26, phone: true },
      { x: sM(298), z: swTop + 4.5, speed: -1.34, phone: false },
      { x: sM(52), z: swBot - 4.1, speed: 1.22, phone: false },
      { x: sM(138), z: swTop + 3.6, speed: 1.3, phone: true },
    ];
    pedSpecs.forEach((ps, idx) => {
      const ped = buildUmbrellaPedestrian(
        umbColors[idx % umbColors.length],
        coatColors[idx % coatColors.length],
        ps.phone,
      );
      ped.position.set(ps.x, 0, ps.z);
      ped.rotation.y = ps.speed > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(ped);
      this.pedestrians.push({
        mesh: ped,
        speedMps: ps.speed,
        minX: 6,
        maxX: worldW - 6,
        baseZ: ps.z,
        phase: idx * 1.1,
      });
    });

    // 6. Crosswalk Traffic Signal Gantry
    const gantryX = cwX + cwW + 0.8;
    const gantryZ = swTop + 2.0;
    const gPole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.9, 8), poleMat);
    gPole.position.set(gantryX, 2.45, gantryZ);
    const gArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 3.6), poleMat);
    gArm.position.set(gantryX, 4.65, gantryZ + 1.7);
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });
    const lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.08, 0.42), boxMat);
    lampBox.position.set(gantryX, 4.0, gantryZ + 2.6);

    const redBulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), this.trafficRedLamp);
    redBulb.position.set(gantryX - 0.22, 4.26, gantryZ + 2.6);
    const greenBulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), this.trafficGreenLamp);
    greenBulb.position.set(gantryX - 0.22, 3.74, gantryZ + 2.6);

    this.audibleBeaconRing.position.set(gantryX - 0.3, 3.55, gantryZ + 2.6);
    this.audibleBeaconRing.rotation.y = Math.PI / 2;
    this.scene.add(gPole, gArm, lampBox, redBulb, greenBulb, this.audibleBeaconRing);

    // 7. 24h Community Pharmacy Destination Arch & Bright HDR Glowing Emerald Cross Beacon
    const gx = toM(WORLD_CONFIG.GOAL_POS.x);
    const gz = toM(WORLD_CONFIG.GOAL_POS.y - 18);
    const neonGreenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.36, 1.85, 1.12) });
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const pLeft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.28), archMat);
    pLeft.position.set(gx - 1.9, 1.6, gz);
    const pRight = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.28), archMat);
    pRight.position.set(gx + 1.9, 1.6, gz);
    const pTop = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.34, 0.3), archMat);
    pTop.position.set(gx, 3.2, gz);

    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.36, 0.2), neonGreenMat);
    crossH.position.set(gx, 4.2, gz + 0.16);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.35, 0.2), neonGreenMat);
    crossV.position.set(gx, 4.2, gz + 0.16);

    const goalLight = new THREE.PointLight(0x38c98a, 28, 26, 1.4);
    goalLight.position.set(gx, 3.6, gz + 1.8);
    this.scene.add(pLeft, pRight, pTop, crossH, crossV, goalLight);
  }

  private rebuildDynamicStreet(remodel: RemodelState): void {
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.blinkingCones.length = 0;
    this.bikeObstacleMeshes.length = 0;
    this.remodelPopGroups.clear();
    if (remodel['bike-cluster-1']) {
      this.bikeLiftProgress = 0;
    }

    // Swap sidewalk surface dynamically to newly repaved warm sandstone granite once barriers are renovated!
    const allRenovated =
      remodel['bike-cluster-1'] &&
      remodel['dead-end-pole'] &&
      remodel['silent-crosswalk'] &&
      remodel['construction-fence'];
    if (this.sidewalkMat && this.newSidewalkTex && this.oldSidewalkTex) {
      const warmDry = allRenovated || this.isWarmNight;
      this.sidewalkMat.map = warmDry ? this.newSidewalkTex : this.oldSidewalkTex;
      this.sidewalkMat.roughnessMap = warmDry ? null : this.wetRoughnessTex;
      this.sidewalkMat.roughness = warmDry ? 0.72 : 0.54;
      this.sidewalkMat.metalness = warmDry ? 0.05 : 0.24;
      this.sidewalkMat.needsUpdate = true;
    }

    // 1. Sleek, Proportionate GB 50763 Yellow Tactile Paving Tiles embedded in dark wet granite kerb trim!
    //    (Narrowed visually from the 2D 5.07m collision band to realistic ~1.85m tactile ribbon so it never looks like a flat yellow highway!)
    const tactileTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1f2733,
      roughness: 0.45,
      metalness: 0.14,
    });
    for (const seg of getActiveTactileSegments(remodel)) {
      const fullW = toM(seg.rect.w);
      const fullD = toM(seg.rect.h);
      const cx = toM(seg.rect.x) + fullW / 2;
      const cz = toM(seg.rect.y) + fullD / 2;
      const visW =
        seg.kind === 'dot'
          ? Math.min(fullW, 1.48)
          : seg.orientation === 'vertical'
            ? Math.min(fullW, 1.08)
            : fullW;
      const visD =
        seg.kind === 'dot'
          ? Math.min(fullD, 1.48)
          : seg.orientation === 'horizontal'
            ? Math.min(fullD, 1.08)
            : fullD;
      const src =
        seg.kind === 'dot'
          ? this.tactileDot
          : seg.orientation === 'vertical'
            ? this.tactileV
            : this.tactileH;

      const mapClone = src.map.clone();
      mapClone.needsUpdate = true;
      mapClone.wrapS = THREE.RepeatWrapping;
      mapClone.wrapT = THREE.RepeatWrapping;
      mapClone.repeat.set(Math.max(1, Math.round(visW / 0.45)), Math.max(1, Math.round(visD / 0.45)));

      const bumpClone = src.bumpMap.clone();
      bumpClone.needsUpdate = true;
      bumpClone.wrapS = THREE.RepeatWrapping;
      bumpClone.wrapT = THREE.RepeatWrapping;
      bumpClone.repeat.copy(mapClone.repeat);

      const tileMat = new THREE.MeshStandardMaterial({
        map: mapClone,
        bumpMap: bumpClone,
        bumpScale: 0.14,
        roughness: 0.36,
        metalness: 0.14,
        emissive: 0xd99b16,
        emissiveIntensity: 0.13,
      });

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(visW + 0.28, 0.024, visD + 0.28),
        tactileTrimMat,
      );
      trim.position.set(cx, 0.012, cz);

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(visW, 0.044, visD), tileMat);
      mesh.position.set(cx, 0.024, cz);
      this.dynamicGroup.add(trim, mesh);
    }

    // 1b. Visible Municipal Renovations for each fixed barrier (so post-remodel looks unmistakably upgraded!)
    const metalPostMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.32,
      metalness: 0.65,
    });

    // #1 Remodeled Shared Bike Parking Bay + Municipal Signboard
    if (remodel['bike-cluster-1']) {
      const grp = new THREE.Group();
      const bayX = toM(388);
      const bayZ = toM(178);
      const bayW = toM(88);
      const bayD = toM(46);
      const bayFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(bayW - 0.3, bayD - 0.3),
        new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.14 }),
      );
      bayFloor.rotation.x = -Math.PI / 2;
      bayFloor.position.set(bayX, 0.02, bayZ);
      const bayBorderMat = new THREE.MeshBasicMaterial({
        color: 0x38c98a,
        transparent: true,
        opacity: 0.88,
      });
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(bayW, 0.035, 0.24), bayBorderMat);
      topBar.position.set(bayX, 0.025, bayZ - bayD / 2);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(bayW, 0.035, 0.24), bayBorderMat);
      botBar.position.set(bayX, 0.025, bayZ + bayD / 2);
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, bayD), bayBorderMat);
      leftBar.position.set(bayX - bayW / 2, 0.025, bayZ);
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, bayD), bayBorderMat);
      rightBar.position.set(bayX + bayW / 2, 0.025, bayZ);
      grp.add(bayFloor, topBar, botBar, leftBar, rightBar);

      // Standing illuminated municipal sign right beside the bike bay ("非机动车规范停放区")
      const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.55, 8), metalPostMat);
      signPost.position.set(bayX - bayW / 2 - 0.8, 1.28, bayZ + bayD / 2 - 0.3);
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 1.05, 1.8),
        new THREE.MeshStandardMaterial({
          map: this.bikeBaySignTex,
          emissive: 0x1e3a5f,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        }),
      );
      signBoard.position.set(bayX - bayW / 2 - 0.8, 2.35, bayZ + bayD / 2 - 0.3);
      signBoard.rotation.y = -0.35;
      grp.add(signPost, signBoard);

      const neatColors = [0xfacc15, 0x2563eb, 0x22c55e, 0xfacc15];
      for (let i = 0; i < neatColors.length; i += 1) {
        const bx = bayX - bayW * 0.36 + (i / (neatColors.length - 1)) * bayW * 0.72;
        const bike = buildRealisticBike(neatColors[i], i === 1);
        bike.position.set(bx, 0, bayZ);
        bike.rotation.y = Math.PI / 2;
        bike.scale.setScalar(0.92);
        grp.add(bike);
      }
      this.remodelPopGroups.set('bike-cluster-1', grp);
      this.dynamicGroup.add(grp);
    }

    // #2 Remodeled Utility Pole Landscaped Green Planter (matches tightened pole curb footprint cleanly)
    if (remodel['dead-end-pole']) {
      const grp = new THREE.Group();
      const px = toM(677);
      const pz = toM(274);
      const timberBorderMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.75 });
      const shrubMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 });
      const planterFrame = new THREE.Mesh(new THREE.BoxGeometry(toM(28), 0.34, toM(38)), timberBorderMat);
      planterFrame.position.set(px, 0.17, pz);
      grp.add(planterFrame);
      for (const [ox, oz] of [
        [-0.58, -0.88],
        [0.58, -0.88],
        [-0.58, 0.88],
        [0.58, 0.88],
      ]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), shrubMat);
        bush.position.set(px + ox, 0.54, pz + oz);
        grp.add(bush);
      }
      this.remodelPopGroups.set('dead-end-pole', grp);
      this.dynamicGroup.add(grp);
    }

    // #3 Remodeled Audible Crosswalk Tactile Acoustic Pillars on Both Curbs ("过街音响提示柱")
    if (remodel['silent-crosswalk']) {
      const grp = new THREE.Group();
      const emeraldGlowMat = new THREE.MeshBasicMaterial({ color: 0x38c98a });
      const darkHousingMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.55 });
      for (const postWorldX of [818, 978]) {
        const ax = toM(postWorldX);
        const az = toM(236);
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 2.35, 12), darkHousingMat);
        pillar.position.set(ax, 1.18, az);
        const speakerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 12), emeraldGlowMat);
        speakerCap.position.set(ax, 2.48, az);
        const plaque = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.78, 1.32),
          new THREE.MeshStandardMaterial({
            map: this.audibleSignTex,
            emissive: 0x065f46,
            emissiveIntensity: 0.5,
            roughness: 0.35,
          }),
        );
        plaque.position.set(ax, 1.72, az - 0.1);
        const wash = new THREE.PointLight(0x38c98a, 14, 16, 1.5);
        wash.position.set(ax, 2.6, az + 1.5);
        grp.add(pillar, speakerCap, plaque, wash);
      }
      this.remodelPopGroups.set('silent-crosswalk', grp);
      this.dynamicGroup.add(grp);
    }

    // #4 Remodeled Construction Zone: Warm Illuminated Walkway Bollards & Tidy Benches
    if (remodel['construction-fence']) {
      const grp = new THREE.Group();
      const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 });
      const bollardBodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.6 });
      const bollardGlowMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
      for (const bxWorld of [1222, 1258, 1294, 1330]) {
        const bx = toM(bxWorld);
        const bz = toM(208);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.92, 10), bollardBodyMat);
        body.position.set(bx, 0.46, bz);
        const lampHead = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 10), bollardGlowMat);
        lampHead.position.set(bx, 0.96, bz);
        grp.add(body, lampHead);
      }
      const warmStripLight = new THREE.PointLight(0xfde68a, 24, 24, 1.4);
      warmStripLight.position.set(toM(1276), 2.4, toM(226));
      grp.add(warmStripLight);

      for (const benchX of [1248, 1304]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 0.65), benchWoodMat);
        seat.position.set(toM(benchX), 0.5, toM(182));
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.46, 0.12), benchWoodMat);
        back.position.set(toM(benchX), 0.82, toM(178));
        grp.add(seat, back);
      }
      this.remodelPopGroups.set('construction-fence', grp);
      this.dynamicGroup.add(grp);
    }

    // 2. Realistic Sculpted 3D Street Obstacles
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8b95a5, roughness: 0.92 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.98 });
    const fenceMat = new THREE.MeshStandardMaterial({
      map: this.fenceTex,
      roughness: 0.55,
      emissive: 0x451212,
      emissiveIntensity: 0.25,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8c5a34, roughness: 0.78 });
    const umbrellaMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.7 });

    for (const obs of getActiveBlockingObstacles(remodel)) {
      if (obs.kind === 'wall' || obs.kind === 'curb') continue;
      const cx = toM(obs.rect.x + obs.rect.w / 2);
      const cz = toM(obs.rect.y + obs.rect.h / 2);
      const w = toM(obs.rect.w);
      const d = toM(obs.rect.h);

      if (obs.kind === 'bikes') {
        // Real human-scale non-overlapping shared bikes across the tightened ~2.9m x 8.2m collision footprint
        // Front-center hero cobalt-blue bike carries the white "08:42" takeaway coffee cup right in its basket!
        const bayX = toM(388);
        const bayZ = toM(178);
        const bayW = toM(88);
        const bikeSpecs: Array<{
          dx: number;
          dz: number;
          yaw: number;
          leanX: number;
          y: number;
          color: number;
          withCoffee?: boolean;
          baySlot: number;
        }> = [
          // Front row (west edge facing the approaching walker)
          { dx: -0.95, dz: -3.25, yaw: 1.42, leanX: 0.08, y: 0, color: 0xfacc15, baySlot: 0 },
          // HERO 08:42 Cobalt-Blue Shared Bike directly blocking the yellow blind path (front basket angled toward player!)
          { dx: -1.12, dz: 0.16, yaw: 2.38, leanX: -0.06, y: 0, color: 0x2563eb, withCoffee: true, baySlot: 1 },
          { dx: -0.90, dz: 3.35, yaw: 1.38, leanX: 0.08, y: 0, color: 0x22c55e, baySlot: 2 },
          // Back row (east edge offset cleanly between front bikes)
          { dx: 1.05, dz: -2.05, yaw: 1.66, leanX: -0.08, y: 0, color: 0x22c55e, baySlot: 2 },
          { dx: 1.00, dz: 1.95, yaw: 1.34, leanX: 0.07, y: 0, color: 0xfacc15, baySlot: 3 },
          // One knocked-over shared bike lying flat on its side cleanly across the yellow blind path!
          { dx: -0.05, dz: -1.45, yaw: 1.46, leanX: Math.PI / 2, y: 0.21, color: 0xfacc15, baySlot: 0 },
        ];
        for (const spec of bikeSpecs) {
          const bike = buildRealisticBike(spec.color, Boolean(spec.withCoffee));
          const bx0 = cx + spec.dx;
          const by0 = spec.y;
          const bz0 = cz + spec.dz;
          bike.position.set(bx0, by0, bz0);
          bike.rotation.y = spec.yaw;
          bike.rotation.x = spec.leanX;
          bike.scale.setScalar(0.92);
          bike.userData.baseX = bx0;
          bike.userData.baseY = by0;
          bike.userData.baseZ = bz0;
          bike.userData.baseLeanX = spec.leanX;
          bike.userData.baseYaw = spec.yaw;
          bike.userData.bayX = bayX - bayW * 0.36 + (spec.baySlot / 3) * bayW * 0.72;
          bike.userData.bayZ = bayZ;
          bike.userData.isHero0842 = Boolean(spec.withCoffee);
          bike.userData.isFallen = spec.leanX > 1.0;
          this.bikeObstacleMeshes.push(bike);
          this.dynamicGroup.add(bike);
        }
      } else if (obs.kind === 'pole') {
        // Real concrete street utility pole with square tree-pit curb & metal crossarms
        const curb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), concreteMat);
        curb.position.set(cx, 0.1, cz);
        const soil = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.22, d * 0.82), soilMat);
        soil.position.set(cx, 0.1, cz);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 7.2, 14), concreteMat);
        shaft.position.set(cx, 3.6, cz);
        const yellowWarnBand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.275, 0.285, 0.55, 14),
          new THREE.MeshStandardMaterial({ color: 0xf4b83a, roughness: 0.5 }),
        );
        yellowWarnBand.position.set(cx, 1.32, cz);
        const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.2), concreteMat);
        crossArm.position.set(cx, 6.2, cz);
        this.dynamicGroup.add(curb, soil, shaft, yellowWarnBand, crossArm);
      } else if (obs.kind === 'fence') {
        // Real 4-sided hollow municipal construction enclosure + excavated pit + steel posts + reflective cones
        const wallH = 1.92;
        const wallT = 0.22;
        const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
        const gravelMat = new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.96 });
        const pit = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.max(1, w - 0.5), Math.max(1, d - 0.5)),
          gravelMat,
        );
        pit.rotation.x = -Math.PI / 2;
        pit.position.set(cx, 0.04, cz);
        this.dynamicGroup.add(pit);

        // West & East upright hazard panels
        for (const sx of [-1, 1]) {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, d), fenceMat);
          panel.position.set(cx + sx * (w / 2 - wallT / 2), wallH / 2, cz);
          this.dynamicGroup.add(panel);
        }
        // North & South upright hazard panels
        for (const sz of [-1, 1]) {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, wallT), fenceMat);
          panel.position.set(cx, wallH / 2, cz + sz * (d / 2 - wallT / 2));
          this.dynamicGroup.add(panel);
        }
        // 4 corner metal posts + blinking amber beacons
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const px = cx + sx * (w / 2 - 0.1);
            const pz = cz + sz * (d / 2 - 0.1);
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, wallH + 0.2, 8), postMat);
            post.position.set(px, (wallH + 0.2) / 2, pz);
            const bMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
            this.blinkingCones.push(bMat);
            const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), bMat);
            beacon.position.set(px, wallH + 0.26, pz);
            this.dynamicGroup.add(post, beacon);
          }
        }
        // 2 reflective orange-white traffic cones guarding the west approach on the blind path
        const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
        for (const czOff of [-1.8, 1.8]) {
          const coneX = cx - w / 2 - 0.95;
          const coneZ = toM(274) + czOff;
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 10), coneMat);
          cone.position.set(coneX, 0.36, coneZ);
          const band = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.14, 10), stripeMat);
          band.position.set(coneX, 0.44, coneZ);
          this.dynamicGroup.add(cone, band);
        }
      } else if (obs.kind === 'ebike') {
        // Dense row of 5 delivery e-bikes parked across the crosswalk exit
        const colors = [0xfacc15, 0x38bdf8, 0xfacc15, 0x22c55e, 0x38bdf8];
        for (let idx = 0; idx < 5; idx += 1) {
          const frac = idx / 4 - 0.5;
          const eb = buildRealisticEbike(colors[idx]);
          eb.position.set(cx + ((idx % 2) - 0.5) * 1.1, 0, cz + frac * d * 0.88);
          eb.rotation.y = Math.PI / 2 + Math.sin(idx * 1.7) * 0.34;
          eb.scale.setScalar(1.42);
          this.dynamicGroup.add(eb);
        }
      } else if (obs.kind === 'cafe') {
        // Outdoor patio wooden planter fence + 3 patio tables & warm red umbrellas
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 1.05, d), woodMat);
        rail.position.set(cx, 0.525, cz);
        this.dynamicGroup.add(rail);
        for (const ox of [-w * 0.3, 0, w * 0.3]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.9, 8), concreteMat);
          pole.position.set(cx + ox, 1.45, cz);
          const top = new THREE.Mesh(new THREE.ConeGeometry(2.6, 0.85, 12), umbrellaMat);
          top.position.set(cx + ox, 2.95, cz);
          this.dynamicGroup.add(pole, top);
        }
      }
    }
  }

  public triggerCaneTapAnimation(struckObstacle = false): void {
    this.caneTapAnim = 1.0;
    this.canePulse = 1.0;
    this.caneSweepDir = -this.caneSweepDir;
    this.caneStruck = struckObstacle ? 1.0 : 0.0;
    this.groundEchoMat.color.setHex(struckObstacle ? 0xf97316 : 0xf4b83a);
  }

  /**
   * Drive the live 1.5s hold-to-lift muscle-memory animation for the blocking 08:42 shared bikes:
   * smoothly heaves the blue bike & neighbors off the yellow tactile bricks and glides them into the white roadside bay.
   */
  public setBikeLiftProgress(progress01: number): void {
    this.bikeLiftProgress = Math.max(0, Math.min(1, progress01));
  }

  /**
   * Title-screen chapter switch transition ("卷壹 ↔ 卷贰 2 秒丝滑渐切"):
   * smoothly glides camera framing, gentle dolly-zoom FOV breath, subtle optical warp, and continuous
   * low-vision <-> total-blind shader blend over exactly 2.0 seconds.
   */
  public triggerChapterWarp(mode: VisionModeId, reducedMotion = false): void {
    this.chapterFrom = this.chapterBlend;
    this.chapterTarget = mode === 'light-perception' ? 1 : 0;
    this.chapterWarpAge = 0;
    this.chapterWarpDuration = reducedMotion ? 0.65 : 2.0;
    this.chapterWarpReduced = reducedMotion;
  }

  /**
   * Snapshot the exact live 3D camera pose before a screen switch so the next scene
   * seamlessly flies in along an arched Steadicam path with subtle FOV surge & radial speed-warp ("穿越感").
   */
  public beginSceneWarp(opts?: {
    duration?: number;
    arcHeight?: number;
    fovKick?: number;
    warpPeak?: number;
    reducedMotion?: boolean;
  }): void {
    const reduced = opts?.reducedMotion ?? false;
    this.sceneBridge.active = true;
    this.sceneBridge.elapsed = 0;
    this.sceneBridge.duration = reduced ? 0.35 : (opts?.duration ?? 1.05);
    this.sceneBridge.fromPos.copy(this.camera.position);
    this.sceneBridge.fromQuat.copy(this.camera.quaternion);
    this.sceneBridge.fromFov = this.camera.fov;
    this.sceneBridge.arcHeight = reduced ? 0.2 : (opts?.arcHeight ?? 1.85);
    this.sceneBridge.fovKick = reduced ? 0 : (opts?.fovKick ?? 11);
    this.sceneBridge.warpPeak = reduced ? 0.15 : (opts?.warpPeak ?? 0.68);
  }

  /** Snapshot current Title Screen pose right as user clicks Start so Prologue flies smoothly into their eyes! */
  public capturePrologueStart(): void {
    this.sceneBridge.active = false;
    this.prologueDiveFrom.pos.copy(this.camera.position);
    this.prologueDiveFrom.quat.copy(this.camera.quaternion);
    this.prologueDiveFrom.fov = this.camera.fov;
  }

  /**
   * Game-feel Medium/Large-tier 3D physical impact feedback (camera roll kick, stumble pitch dip,
   * FOV recoil & shared-bike harmonic metal rattle; always damps cleanly back to exact 0).
   */
  public triggerObstacleImpact(
    kind: 'bike' | 'pole' | 'fence' | 'near-miss',
    shakeEnabled = true,
  ): void {
    if (kind === 'bike') {
      this.bikeRattleTimer = 0.72;
    }
    if (!shakeEnabled) return;
    const sign = this.caneSweepDir >= 0 ? 1 : -1;
    if (kind === 'near-miss') {
      this.impactRoll = sign * 0.068;
      this.impactPitch = -0.052;
      this.impactFov = 8.5;
    } else if (kind === 'bike') {
      this.impactRoll = sign * 0.036;
      this.impactPitch = -0.042;
      this.impactFov = 3.2;
    } else {
      this.impactRoll = sign * 0.044;
      this.impactPitch = -0.046;
      this.impactFov = 4.2;
    }
  }

  private animatePedestrianMesh(
    mesh: THREE.Group,
    timeSec: number,
    walking: boolean,
    phase: number,
  ): void {
    const legL = mesh.userData.legL as THREE.Object3D | undefined;
    const legR = mesh.userData.legR as THREE.Object3D | undefined;
    const torso = mesh.userData.torso as THREE.Object3D | undefined;
    const umb = mesh.userData.umbrella as THREE.Object3D | undefined;
    if (walking) {
      const cycle = timeSec * 5.6 + phase;
      const stride = Math.sin(cycle) * 0.44;
      if (legL) legL.rotation.x = stride;
      if (legR) legR.rotation.x = -stride;
      if (torso) torso.rotation.y = Math.sin(cycle) * 0.08;
      if (umb) umb.rotation.z = Math.sin(cycle * 0.5) * 0.045;
      mesh.position.y = Math.abs(Math.sin(cycle)) * 0.048;
    } else {
      if (legL) legL.rotation.x *= 0.85;
      if (legR) legR.rotation.x *= 0.85;
      if (torso) torso.rotation.y *= 0.85;
      mesh.position.y = 0;
    }
  }

  private spinCarWheels(mesh: THREE.Group, speedMps: number, dt: number): void {
    const wheels = mesh.userData.wheels as THREE.Group[] | undefined;
    if (!wheels) return;
    const dAngle = (Math.abs(speedMps) / 0.36) * dt;
    for (const w of wheels) {
      w.rotation.z -= dAngle;
    }
  }

  private animateLivingStreet(timeSec: number, dt: number, speedScale = 1): void {
    const sDt = dt * speedScale;
    for (const ac of this.ambientCars) {
      ac.mesh.position.x += ac.speedMps * sDt;
      if (ac.speedMps < 0 && ac.mesh.position.x < ac.minX) ac.mesh.position.x = ac.maxX;
      if (ac.speedMps > 0 && ac.mesh.position.x > ac.maxX) ac.mesh.position.x = ac.minX;
      ac.mesh.position.y = -0.14 + Math.sin(timeSec * 14 + ac.mesh.position.x * 0.4) * 0.012;
      this.spinCarWheels(ac.mesh, ac.speedMps, sDt);
    }
    for (const ped of this.pedestrians) {
      ped.mesh.position.x += ped.speedMps * sDt;
      if (ped.speedMps < 0 && ped.mesh.position.x < ped.minX) ped.mesh.position.x = ped.maxX;
      if (ped.speedMps > 0 && ped.mesh.position.x > ped.maxX) ped.mesh.position.x = ped.minX;
      this.animatePedestrianMesh(ped.mesh, timeSec * speedScale, true, ped.phase);
    }
  }

  /**
   * Step procedural juice animations (remodel easeOutBack spring pops, bike bump rattle, impact damping)
   * and blend any active 3D scene-switch Steadicam warp bridge cleanly onto `this.camera`.
   * Returns radial optical warp intensity [0..1] for `OpticalVisionPass`.
   */
  private lastBridgeWallMs = 0;

  private applySceneBridgeAndStepFx(realDt: number, baseFov = 66, extraWarp = 0): number {
    const dt = Math.min(0.05, Math.max(0.001, realDt));
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const bridgeWallDt =
      this.lastBridgeWallMs > 0 && nowMs > this.lastBridgeWallMs
        ? Math.min(0.4, (nowMs - this.lastBridgeWallMs) / 1000)
        : dt;
    this.lastBridgeWallMs = nowMs;

    // 1. Live Remodel easeOutBack pop-in (game-feel squash/stretch overshoot, snaps cleanly to (1,1,1)!)
    for (let i = this.activeRemodelPops.length - 1; i >= 0; i -= 1) {
      const pop = this.activeRemodelPops[i];
      pop.age += dt;
      const grp = this.remodelPopGroups.get(pop.id);
      if (pop.age >= pop.duration) {
        if (grp) grp.scale.set(1, 1, 1);
        this.activeRemodelPops.splice(i, 1);
        continue;
      }
      if (grp) {
        const p = Math.min(1, pop.age / pop.duration);
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const easeBack = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
        const sy = Math.max(0.05, easeBack);
        const sxz = 1 + (1 - sy) * 0.12;
        grp.scale.set(sxz, sy, sxz);
      }
    }

    // 2. Shared-bike live 1.5s hold-to-lift arc into the white bay (or bump rattle when idle)
    if (this.bikeLiftProgress > 0.001 && this.bikeObstacleMeshes.length > 0) {
      const p = this.bikeLiftProgress;
      const moveU = THREE.MathUtils.smoothstep(p, 0.22, 1.0);
      const liftArc = Math.sin(p * Math.PI) * 0.54;
      const heaveTremble = p < 0.38 ? Math.sin(nowMs * 0.042) * 0.025 * (1 - p / 0.38) : 0;

      for (let i = 0; i < this.bikeObstacleMeshes.length; i += 1) {
        const bike = this.bikeObstacleMeshes[i];
        const bx0 = (bike.userData.baseX as number) ?? bike.position.x;
        const by0 = (bike.userData.baseY as number) ?? 0;
        const bz0 = (bike.userData.baseZ as number) ?? bike.position.z;
        const bayX = (bike.userData.bayX as number) ?? bx0;
        const bayZ = (bike.userData.bayZ as number) ?? bz0 - 4.2;
        const baseLean = (bike.userData.baseLeanX as number) ?? 0;
        const baseYaw = (bike.userData.baseYaw as number) ?? Math.PI / 2;
        const isHero = Boolean(bike.userData.isHero0842);

        const stagger = isHero ? 0 : Math.min(0.18, i * 0.032);
        const localU = THREE.MathUtils.clamp((moveU - stagger) / Math.max(0.1, 1 - stagger), 0, 1);
        const smoothLocal = localU * localU * (3 - 2 * localU);

        bike.position.set(
          THREE.MathUtils.lerp(bx0, bayX, smoothLocal) + (isHero ? heaveTremble : 0),
          THREE.MathUtils.lerp(by0, 0, smoothLocal) + liftArc * (isHero ? 1.12 : 0.78),
          THREE.MathUtils.lerp(bz0, bayZ, smoothLocal),
        );
        bike.rotation.x = THREE.MathUtils.lerp(baseLean, 0, THREE.MathUtils.clamp(p * 2.2, 0, 1));
        bike.rotation.y = THREE.MathUtils.lerp(baseYaw, Math.PI / 2, smoothLocal);
      }
    } else if (this.bikeRattleTimer > 0) {
      this.bikeRattleTimer = Math.max(0, this.bikeRattleTimer - dt);
      const decay = this.bikeRattleTimer / 0.72;
      for (let i = 0; i < this.bikeObstacleMeshes.length; i += 1) {
        const bike = this.bikeObstacleMeshes[i];
        const baseLean = (bike.userData.baseLeanX as number) ?? 0;
        const isFallen = Boolean(bike.userData.isFallen);
        if (this.bikeRattleTimer === 0) {
          bike.rotation.x = baseLean;
        } else if (!isFallen) {
          bike.rotation.x = baseLean + Math.sin(this.bikeRattleTimer * 34 + i * 1.1) * decay * decay * 0.16;
        }
      }
    } else if (this.bikeObstacleMeshes.length > 0) {
      // Gently reset bikes to base rest pose if user released E early
      for (const bike of this.bikeObstacleMeshes) {
        const bx0 = bike.userData.baseX as number | undefined;
        const by0 = bike.userData.baseY as number | undefined;
        const bz0 = bike.userData.baseZ as number | undefined;
        if (bx0 !== undefined && by0 !== undefined && bz0 !== undefined) {
          bike.position.set(bx0, by0, bz0);
          bike.rotation.x = (bike.userData.baseLeanX as number) ?? 0;
          bike.rotation.y = (bike.userData.baseYaw as number) ?? Math.PI / 2;
        }
      }
    }

    // 3. Smooth frame-rate-independent damping of impact roll/pitch/FOV back to exact 0
    this.impactRoll = THREE.MathUtils.damp(this.impactRoll, 0, 9.5, dt);
    this.impactPitch = THREE.MathUtils.damp(this.impactPitch, 0, 9.0, dt);
    this.impactFov = THREE.MathUtils.damp(this.impactFov, 0, 8.5, dt);
    if (Math.abs(this.impactRoll) < 1e-4) this.impactRoll = 0;
    if (Math.abs(this.impactPitch) < 1e-4) this.impactPitch = 0;
    if (Math.abs(this.impactFov) < 1e-3) this.impactFov = 0;

    let desiredFov = baseFov + this.impactFov;
    let warpOut = extraWarp;

    // 4. Unified 3D Scene-Switch Steadicam Fly-Through Bridge ("穿越感")
    if (this.sceneBridge.active) {
      this.sceneBridge.elapsed += bridgeWallDt;
      const raw = Math.min(1, this.sceneBridge.elapsed / Math.max(0.1, this.sceneBridge.duration));
      // Smooth easeInOutCubic spline for cinematic acceleration + soft landing
      const t = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      const bell = Math.sin(raw * Math.PI);

      this.tmpPos.copy(this.camera.position);
      this.tmpQuat.copy(this.camera.quaternion);

      this.camera.position.lerpVectors(this.sceneBridge.fromPos, this.tmpPos, t);
      this.camera.position.y += bell * this.sceneBridge.arcHeight;
      this.camera.quaternion.slerpQuaternions(this.sceneBridge.fromQuat, this.tmpQuat, t);

      desiredFov =
        THREE.MathUtils.lerp(this.sceneBridge.fromFov, desiredFov, t) +
        bell * this.sceneBridge.fovKick;
      warpOut = Math.max(warpOut, Math.pow(bell, 1.35) * this.sceneBridge.warpPeak);

      if (raw >= 1) {
        this.sceneBridge.active = false;
      }
    }

    if (Math.abs(this.camera.fov - desiredFov) > 0.015) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }
    return Math.min(1, warpOut);
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.opticalPass.resize(width * dpr, height * dpr);
  }

  public render(
    state: SimulationState,
    pitchRad: number,
    realDt: number,
    visionMode: VisionModeId,
    clarityFactor = 0,
  ): void {
    this.setAtmosphereMode(false);
    this.canePivot.visible = true;
    this.homeboundBeacon.visible = state.challengeMode === 'blind-return';
    const remodelKey = Object.values(state.remodel)
      .map((v) => (v ? '1' : '0'))
      .join('');
    if (remodelKey !== this.currentRemodelKey) {
      this.currentRemodelKey = remodelKey;
      this.rebuildDynamicStreet(state.remodel);
    }

    // 1. Update First-Person Camera + Calm Human Walking Head-Bob + Trauma Shake
    const px = toM(state.player.x);
    const pz = toM(state.player.y);
    const speed = Math.hypot(state.player.vx, state.player.vy);
    if (speed > 6) {
      this.headBobPhase += realDt * 5.0;
    }
    const bobY = speed > 6 ? Math.sin(this.headBobPhase) * 0.032 : 0;
    const shakeLat = state.juice.shakeOffsetX * 0.016;
    const shakeVert = state.juice.shakeOffsetY * 0.016;
    const liftDip =
      this.bikeLiftProgress > 0.005 && this.bikeLiftProgress < 0.995
        ? -Math.sin(this.bikeLiftProgress * Math.PI) * 0.075
        : 0;
    const liftRoll =
      this.bikeLiftProgress > 0.005 && this.bikeLiftProgress < 0.995
        ? Math.sin(this.bikeLiftProgress * Math.PI * 2) * 0.018
        : 0;

    this.camera.position.set(px + shakeLat, EYE_HEIGHT_M + bobY + shakeVert + liftDip, pz);

    const lookDist = 12;
    const effPitch = pitchRad + this.impactPitch + liftDip * 0.45;
    const lx = px + Math.cos(state.player.angle) * lookDist;
    const lz = pz + Math.sin(state.player.angle) * lookDist;
    const ly = EYE_HEIGHT_M + bobY + liftDip + Math.sin(effPitch) * lookDist + shakeVert * 0.5;
    this.camera.lookAt(lx, ly, lz);
    if (this.impactRoll !== 0 || liftRoll !== 0) {
      this.camera.rotateZ(this.impactRoll + liftRoll);
    }

    // 2. Animate 3D White Cane with Realistic Left-Right Orientation & Mobility Arc Sweep + Contact Recoil
    if (this.caneTapAnim > 0) {
      this.caneTapAnim = Math.max(0, this.caneTapAnim - realDt * 2.45);
    }
    if (this.canePulse > 0) {
      this.canePulse = Math.max(0, this.canePulse - realDt * 0.54);
    }

    const walkSweepYaw = Math.sin(state.player.caneSweepPhase) * 0.14;
    if (this.caneTapAnim > 0.01) {
      const p = 1.0 - this.caneTapAnim; // 0 -> 1 over ~0.41s sweep
      // Smooth wide lateral left-right arc sweep (-0.36 -> +0.36 rad) with natural wrist roll & touch dip
      const arcYaw = Math.sin(p * Math.PI * 1.5 - Math.PI * 0.25) * 0.36 * this.caneSweepDir;
      const dip = Math.sin(p * Math.PI) * 0.22;
      // Crisp micro-recoil bounce mid-sweep when cane tip physically strikes an obstacle ahead!
      const recoil =
        this.caneStruck > 0.5 && p > 0.28 && p < 0.72
          ? Math.sin(((p - 0.28) / 0.44) * Math.PI) * 0.14
          : 0;
      const roll = arcYaw * 0.35;
      this.canePivot.rotation.set(-dip + recoil, walkSweepYaw * 0.3 + arcYaw, -roll);
    } else {
      this.canePivot.rotation.set(0, walkSweepYaw, -walkSweepYaw * 0.22);
    }

    // Subtle tactile pavement ring expanding from cane tip on tap (human-scale ~3.5m reach)
    if (this.canePulse > 0.02) {
      const ringScale = 0.35 + (1 - this.canePulse) * (this.caneStruck > 0.5 ? 2.8 : 4.0);
      const aheadDist = this.caneStruck > 0.5 ? 1.55 : 1.15;
      this.groundEchoRing.position.set(
        px + Math.cos(state.player.angle) * aheadDist,
        0.06,
        pz + Math.sin(state.player.angle) * aheadDist,
      );
      this.groundEchoRing.scale.setScalar(ringScale);
      this.groundEchoMat.opacity = this.canePulse * (this.caneStruck > 0.5 ? 0.72 : 0.52);
      this.groundEchoRing.visible = true;
    } else {
      this.groundEchoRing.visible = false;
    }

    // Blink construction beacons subtly (<= 2Hz, WCAG 2.3.1 compliant)
    const blinkOn = Math.sin(state.timeSec * 4.0) > 0;
    for (const m of this.blinkingCones) {
      m.color.setHex(blinkOn ? 0xffbb22 : 0x5c3700);
    }

    // Drift subtle fine drizzle streaks around the player in the twilight fog
    const posAttr = this.drizzleGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const dropCount = this.drizzleOffsets.length / 3;
    for (let i = 0; i < dropCount; i += 1) {
      let y = this.drizzleOffsets[i * 3 + 1] - realDt * 11.5;
      if (y < 0.1) y += 14.0;
      this.drizzleOffsets[i * 3 + 1] = y;
      const x = px + this.drizzleOffsets[i * 3];
      const z = pz + this.drizzleOffsets[i * 3 + 2];
      arr[i * 6] = x;
      arr[i * 6 + 1] = y;
      arr[i * 6 + 2] = z;
      arr[i * 6 + 3] = x - 0.06;
      arr[i * 6 + 4] = y - 0.44;
      arr[i * 6 + 5] = z;
    }
    posAttr.needsUpdate = true;

    // Animate continuously streaming ambient main-road cars (spinning wheels!) & striding umbrella pedestrians
    this.animateLivingStreet(state.timeSec, realDt, 1.0);

    // Sync Helpful Stranger guiding you half a step ahead during "向路人求助" with real leg stride
    if (state.guideAssist.active) {
      this.helperStranger.visible = true;
      const helperWalking = state.guideAssist.stage === 'escorting';
      this.helperStranger.position.set(
        toM(state.guideAssist.helperX),
        0,
        toM(state.guideAssist.helperY),
      );
      this.helperStranger.rotation.y = -state.player.angle + Math.PI / 2;
      this.animatePedestrianMesh(this.helperStranger, state.timeSec, helperWalking, 0.7);
    } else {
      this.helperStranger.visible = false;
    }

    // 3. Sync 3D Moving Sedans with Headlight Beams & Velocity-Driven Spinning Wheels
    const activeIds = new Set<number>();
    for (const car of state.cars) {
      activeIds.add(car.id);
      let mesh = this.carMeshes.get(car.id);
      if (!mesh) {
        const paint = car.axis === 'vertical' ? 0xe11d48 : 0x64748b;
        mesh = buildRealisticCar(car.axis, paint);
        this.scene.add(mesh);
        this.carMeshes.set(car.id, mesh);
      }
      mesh.position.set(toM(car.x + car.w / 2), 0, toM(car.y + car.h / 2));
      const carSpeedMps = Math.hypot(car.vx, car.vy) * PX_TO_M;
      this.spinCarWheels(mesh, carSpeedMps, realDt);
    }
    for (const [id, mesh] of this.carMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.carMeshes.delete(id);
      }
    }

    // 4. Sync Traffic Signal Lights
    const isGreen = state.trafficLight.phase === 'green';
    this.trafficRedLamp.color.setHex(isGreen ? 0x2b1214 : 0xff3b30);
    this.trafficGreenLamp.color.setHex(isGreen ? 0x38c98a : 0x10291e);
    if (state.remodel['silent-crosswalk'] && isGreen) {
      this.audibleBeaconRing.visible = true;
      const pulse = 1 + ((state.timeSec * 2.2) % 2.4);
      this.audibleBeaconRing.scale.setScalar(pulse);
    } else {
      this.audibleBeaconRing.visible = false;
    }

    const warp = this.applySceneBridgeAndStepFx(realDt, 66);

    // 5. Two-Pass Render:
    // Pass 1 -> Render rich PBR 3D Chinese street into linear HalfFloat offscreen RenderTarget
    const prevTM = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.opticalPass.getTarget());
    this.renderer.render(this.scene, this.camera);

    // Pass 2 -> Apply authentic medical optical vision impairment shader + ACESFilmic tonemapping + sRGB
    this.renderer.toneMapping = prevTM;
    this.opticalPass.renderToScreen(this.renderer, {
      time: state.timeSec,
      visionModeCode: VISION_MODES[visionMode].shaderCode,
      clarity: clarityFactor,
      canePulse: this.canePulse,
      caneStrike: this.caneStruck,
      impactAlpha: state.juice.impactTintAlpha,
      warp,
    });
  }

  /**
   * Full-bleed 100vw x 100vh opening cinema camera for the Title Screen:
   * smoothly sweeps between Chapter 1 (卷壹 · warm wet street & tangled bikes) and Chapter 2 (卷贰 · deeper
   * nocturnal silhouette corridor) with a tactile dolly-zoom FOV & radial warp pulse whenever you switch tabs!
   */
  public renderAttractCinema(
    remodel: RemodelState,
    timeSec: number,
    realDt: number,
    visionMode: VisionModeId,
    clarityFactor: number,
    introProgress01 = 1,
    wallDt = realDt,
  ): void {
    const remodelKey = Object.values(remodel)
      .map((v) => (v ? '1' : '0'))
      .join('');
    if (remodelKey !== this.currentRemodelKey) {
      this.currentRemodelKey = remodelKey;
      this.rebuildDynamicStreet(remodel);
    }

    this.setAtmosphereMode(false);
    this.canePivot.visible = false;
    this.helperStranger.visible = false;
    this.homeboundBeacon.visible = false;
    this.groundEchoRing.visible = false;

    const animDt = Math.min(0.5, Math.max(0.001, wallDt));

    // Deterministic 2.0s wall-clock cubic ease between Chapter 1 (0) and Chapter 2 (1) so camera + optical shader lock in unison
    let chapterFovKick = 0;
    let chapterWarp = 0;
    let chapterPush = 0;
    if (this.chapterWarpAge < this.chapterWarpDuration) {
      this.chapterWarpAge = Math.min(this.chapterWarpDuration, this.chapterWarpAge + animDt);
      const u = this.chapterWarpAge / Math.max(0.001, this.chapterWarpDuration);
      const cubic = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.chapterBlend = THREE.MathUtils.lerp(this.chapterFrom, this.chapterTarget, cubic);
      const bell = Math.sin(u * Math.PI);
      if (!this.chapterWarpReduced) {
        chapterFovKick = bell * 6.5;
        chapterWarp = Math.pow(bell, 1.45) * 0.38;
        chapterPush = bell * 2.2;
      } else {
        chapterWarp = bell * 0.14;
      }
    } else {
      this.chapterBlend = this.chapterTarget;
    }

    // Chapter 1 (卷壹): warm 3/4 street framing showing wet granite sheen, tactile strip, bikes & shopfronts.
    // Chapter 2 (卷贰): glides deeper along the corridor into the shadowy silent-crosswalk horizon.
    const cycle = (timeSec * 0.045) % 1;
    const drift = Math.sin(cycle * Math.PI);
    const ch1X = toM(274) + drift * 3.8;
    const ch1Z = toM(330) - drift * 0.75 + Math.sin(timeSec * 0.28) * 0.28;
    const ch1Y = 1.62 + Math.sin(timeSec * 0.45) * 0.04;
    const ch1LookX = toM(392) + drift * 2.2;
    const ch1LookY = 1.95;
    const ch1LookZ = toM(216) + Math.cos(timeSec * 0.22) * 0.35;

    const ch2X = toM(445) + drift * 4.8;
    const ch2Z = toM(310) + Math.sin(timeSec * 0.24) * 0.35;
    const ch2Y = 1.58 + Math.sin(timeSec * 0.4) * 0.035;
    const ch2LookX = toM(710) + drift * 3.0;
    const ch2LookY = 1.75;
    const ch2LookZ = toM(265) + Math.cos(timeSec * 0.2) * 0.3;

    const b = this.chapterBlend;
    let camX = THREE.MathUtils.lerp(ch1X, ch2X, b) + chapterPush * 0.45;
    let camY = THREE.MathUtils.lerp(ch1Y, ch2Y, b) + (chapterPush > 0 ? chapterPush * 0.06 : 0);
    let camZ = THREE.MathUtils.lerp(ch1Z, ch2Z, b);
    let lookX = THREE.MathUtils.lerp(ch1LookX, ch2LookX, b);
    let lookY = THREE.MathUtils.lerp(ch1LookY, ch2LookY, b);
    let lookZ = THREE.MathUtils.lerp(ch1LookZ, ch2LookZ, b);

    // Silky cubic ease-out deceleration so camera glides gently to rest right as the Title leaf settles into view!
    const introClamped = Math.max(0, Math.min(1, introProgress01));
    let introFovBoost = 0;
    if (introClamped < 0.999) {
      const ie = 1 - Math.pow(1 - introClamped, 3);
      const startX = toM(204);
      const startY = 1.98;
      const startZ = toM(322);
      const startLookX = toM(440);
      const startLookY = 1.82;
      const startLookZ = toM(244);
      camX = THREE.MathUtils.lerp(startX, camX, ie);
      camY = THREE.MathUtils.lerp(startY, camY, ie);
      camZ = THREE.MathUtils.lerp(startZ, camZ, ie);
      lookX = THREE.MathUtils.lerp(startLookX, lookX, ie);
      lookY = THREE.MathUtils.lerp(startLookY, lookY, ie);
      lookZ = THREE.MathUtils.lerp(startLookZ, lookZ, ie);
      introFovBoost = (1 - ie) * -6.0; // telephoto 60deg film crane easing naturally to 66deg
    }

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(lookX, lookY, lookZ);

    // Keep construction beacons, rain streaks, streaming cars & striding pedestrians alive at 60fps!
    const blinkOn = Math.sin(timeSec * 4.0) > 0;
    for (const m of this.blinkingCones) {
      m.color.setHex(blinkOn ? 0xffbb22 : 0x5c3700);
    }

    const posAttr = this.drizzleGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const dropCount = this.drizzleOffsets.length / 3;
    for (let i = 0; i < dropCount; i += 1) {
      let y = this.drizzleOffsets[i * 3 + 1] - realDt * 11.5;
      if (y < 0.1) y += 14.0;
      this.drizzleOffsets[i * 3 + 1] = y;
      const x = camX + this.drizzleOffsets[i * 3];
      const z = camZ + this.drizzleOffsets[i * 3 + 2];
      arr[i * 6] = x;
      arr[i * 6 + 1] = y;
      arr[i * 6 + 2] = z;
      arr[i * 6 + 3] = x - 0.06;
      arr[i * 6 + 4] = y - 0.44;
      arr[i * 6 + 5] = z;
    }
    posAttr.needsUpdate = true;

    this.animateLivingStreet(timeSec, realDt, 1.0);
    const warp = this.applySceneBridgeAndStepFx(realDt, 66 + chapterFovKick + introFovBoost, chapterWarp);
    const softPulse = Math.max(0, 1 - ((timeSec * 0.35) % 1) * 1.4);

    const prevTM = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.opticalPass.getTarget());
    this.renderer.render(this.scene, this.camera);

    this.renderer.toneMapping = prevTM;
    this.opticalPass.renderToScreen(this.renderer, {
      time: timeSec,
      visionModeCode: VISION_MODES[visionMode].shaderCode,
      clarity: clarityFactor,
      // Only emit gentle nocturnal cane-echo ring in total-blind chapter (keep low-vision purely blurred without sharp edge overlay!)
      canePulse: this.chapterBlend * softPulse * 0.55,
      impactAlpha: 0,
      warp,
      chapterBlindMix: this.chapterBlend,
    });
  }

  /**
   * Prologue First-Person "穿越入戏" Dive-In:
   * physically flies the camera from the Title Screen's establishing street shot along a sweeping
   * elevated rain-street arc with dynamic FOV surge & radial optical speed-warp straight into the
   * player's eyes at the start of the 300m blind path — ZERO hard cut into Walk!
   */
  public renderPrologueDiveIn(
    remodel: RemodelState,
    progress01: number,
    timeSec: number,
    realDt: number,
    visionMode: VisionModeId,
    reducedMotion = false,
  ): void {
    const remodelKey = Object.values(remodel)
      .map((v) => (v ? '1' : '0'))
      .join('');
    if (remodelKey !== this.currentRemodelKey) {
      this.currentRemodelKey = remodelKey;
      this.rebuildDynamicStreet(remodel);
    }

    this.setAtmosphereMode(false);
    this.canePivot.visible = progress01 > 0.72;
    this.helperStranger.visible = false;
    this.homeboundBeacon.visible = false;
    this.groundEchoRing.visible = false;

    const u = Math.max(0, Math.min(1, progress01));
    // EaseInOutCubic spatial flight curve
    const t = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const bell = Math.sin(u * Math.PI);

    // Exact landing pose matching frame 0 of Walk (START_POS facing east at natural eye pitch -0.055)
    const endX = toM(WORLD_CONFIG.START_POS.x);
    const endY = EYE_HEIGHT_M;
    const endZ = toM(WORLD_CONFIG.START_POS.y);
    this.camera.position.set(endX, endY, endZ);
    this.camera.lookAt(endX + 12, endY + Math.sin(-0.055) * 12, endZ);
    this.tmpQuat.copy(this.camera.quaternion);
    this.tmpPos.set(endX, endY, endZ);

    // Arc gracefully over the wet neon street and swoop straight into the walker's eyes!
    this.camera.position.lerpVectors(this.prologueDiveFrom.pos, this.tmpPos, t);
    if (!reducedMotion) {
      this.camera.position.y += bell * 2.4;
      this.camera.position.z += bell * 2.2;
    }
    this.camera.quaternion.slerpQuaternions(this.prologueDiveFrom.quat, this.tmpQuat, t);

    const fov = reducedMotion ? 66 : 66 + bell * 16.5;
    const warp = reducedMotion ? bell * 0.18 : Math.pow(bell, 1.2) * 0.85;
    // Stay crisp through the first 35% of the dive, then gently sink into the chosen visual perspective!
    const diveClarity = Math.max(0, Math.min(1, 1 - Math.max(0, (u - 0.34) / 0.56)));

    if (this.canePivot.visible) {
      const caneRise = Math.min(1, (u - 0.72) / 0.28);
      this.canePivot.rotation.set(-(1 - caneRise) * 0.45, 0, 0);
    }

    const posAttr = this.drizzleGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const dropCount = this.drizzleOffsets.length / 3;
    for (let i = 0; i < dropCount; i += 1) {
      let y = this.drizzleOffsets[i * 3 + 1] - realDt * 13.5;
      if (y < 0.1) y += 14.0;
      this.drizzleOffsets[i * 3 + 1] = y;
      const x = this.camera.position.x + this.drizzleOffsets[i * 3];
      const z = this.camera.position.z + this.drizzleOffsets[i * 3 + 2];
      arr[i * 6] = x;
      arr[i * 6 + 1] = y;
      arr[i * 6 + 2] = z;
      arr[i * 6 + 3] = x - 0.08;
      arr[i * 6 + 4] = y - 0.52;
      arr[i * 6 + 5] = z;
    }
    posAttr.needsUpdate = true;

    this.animateLivingStreet(timeSec, realDt, 1.0);
    const finalWarp = this.applySceneBridgeAndStepFx(realDt, fov, warp);

    const prevTM = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.opticalPass.getTarget());
    this.renderer.render(this.scene, this.camera);

    this.renderer.toneMapping = prevTM;
    this.opticalPass.renderToScreen(this.renderer, {
      time: timeSec,
      visionModeCode: VISION_MODES[visionMode].shaderCode,
      clarity: diveClarity,
      canePulse: u > 0.78 ? (u - 0.78) * 2.5 : 0,
      impactAlpha: 0,
      warp: finalWarp,
    });
  }

  /**
   * Post-remodel "雨停暖夜" (Warm Clear Night After Rain) 3D Auto-Cinema Cruise:
   * glides smoothly at eye level along the newly accessible 300m blind path — past the tidy white-boxed
   * shared bikes, around the compliant GB 50763 utility pole detour, across the glowing green audible
   * crosswalk, past the cleared sidewalk & kind warm-umbrella passerby, up to the glowing 24h Pharmacy!
   */
  public renderFinaleCruise(
    remodel: RemodelState,
    elapsedSec: number,
    totalDurationSec: number,
    realDt: number,
    startU = 0,
  ): void {
    const remodelKey = Object.values(remodel)
      .map((v) => (v ? '1' : '0'))
      .join('');
    if (remodelKey !== this.currentRemodelKey) {
      this.currentRemodelKey = remodelKey;
      this.rebuildDynamicStreet(remodel);
    }

    this.setAtmosphereMode(true);
    this.canePivot.visible = false;
    this.homeboundBeacon.visible = false;
    this.groundEchoRing.visible = false;

    // Clear vertical red-light cars so the repaired green crosswalk feels calm & welcoming
    for (const [id, mesh] of this.carMeshes.entries()) {
      this.scene.remove(mesh);
      this.carMeshes.delete(id);
    }

    // Green audible crosswalk signal warmly active & pulsing!
    this.trafficRedLamp.color.setHex(0x2b1214);
    this.trafficGreenLamp.color.setHex(0x38c98a);
    this.audibleBeaconRing.visible = remodel['silent-crosswalk'];
    if (this.audibleBeaconRing.visible) {
      this.audibleBeaconRing.scale.setScalar(1 + ((elapsedSec * 1.9) % 2.2));
    }

    // Keep the kind amber-umbrella passerby standing warmly aside near the cleared final stretch!
    this.helperStranger.visible = true;
    this.helperStranger.position.set(toM(1355), 0, toM(218));
    this.helperStranger.rotation.y = Math.PI * 0.15;

    // Piecewise smooth cruise path following the clean straight street + pole detour + ONE left turn into 24h Pharmacy!
    const rawU = Math.max(0, Math.min(1, elapsedSec / Math.max(1, totalDurationSec)));
    const u = startU + (1 - startU) * rawU;
    const waypoints: Array<{ t: number; x: number; y: number; lookDx: number; lookDz: number }> = [
      { t: 0.0, x: 112, y: 274, lookDx: 26, lookDz: 0 },
      { t: 0.2, x: 355, y: 274, lookDx: 24, lookDz: -6.5 }, // glance gently left toward tidy blue-sign bike bay
      { t: 0.3, x: 465, y: 274, lookDx: 26, lookDz: 0 },
      { t: 0.39, x: 616, y: 274, lookDx: 18, lookDz: 8 },
      { t: 0.46, x: 622, y: 360, lookDx: 24, lookDz: 0 }, // compliant GB 50763 south detour around pole
      { t: 0.54, x: 738, y: 360, lookDx: 16, lookDz: -8 },
      { t: 0.6, x: 756, y: 274, lookDx: 28, lookDz: 0 }, // back onto main line facing glowing emerald audible crosswalk
      { t: 0.72, x: 965, y: 274, lookDx: 28, lookDz: 0 }, // crossing green audible crosswalk
      { t: 0.85, x: 1290, y: 274, lookDx: 26, lookDz: -2 }, // cleared sidewalk with warm bollards & benches
      { t: 0.93, x: 1510, y: 274, lookDx: 2, lookDz: -22 }, // ONE clean 90° left turn toward glowing 24h Pharmacy door!
      { t: 1.0, x: 1510, y: 205, lookDx: 0, lookDz: -18 }, // warm stop facing glowing green pharmacy entrance
    ];

    let seg = 0;
    while (seg < waypoints.length - 2 && u > waypoints[seg + 1].t) {
      seg += 1;
    }
    const a = waypoints[seg];
    const b = waypoints[seg + 1];
    const localT = Math.max(0, Math.min(1, (u - a.t) / Math.max(0.001, b.t - a.t)));
    // Smoothstep easing inside each leg for silky cinema motion
    const s = localT * localT * (3 - 2 * localT);
    const wx = a.x + (b.x - a.x) * s;
    const wy = a.y + (b.y - a.y) * s;
    const ldx = a.lookDx + (b.lookDx - a.lookDx) * s;
    const ldz = a.lookDz + (b.lookDz - a.lookDz) * s;

    const camX = toM(wx);
    const camZ = toM(wy);
    const bob = u < 0.97 ? Math.sin(elapsedSec * 3.6) * 0.028 : 0;
    this.camera.position.set(camX, EYE_HEIGHT_M + 0.1 + bob, camZ);
    this.camera.lookAt(camX + ldx * 0.42, 1.52 + bob * 0.5, camZ + ldz * 0.42);

    // Keep distant main-road cars & evening pedestrians gently alive with spinning wheels & stride
    this.animateLivingStreet(elapsedSec, realDt, 0.72);
    const warp = this.applySceneBridgeAndStepFx(realDt, 66);

    const prevTM = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.opticalPass.getTarget());
    this.renderer.render(this.scene, this.camera);

    this.renderer.toneMapping = prevTM;
    this.opticalPass.renderToScreen(this.renderer, {
      time: elapsedSec,
      visionModeCode: 0,
      clarity: 1.0,
      canePulse: 0,
      impactAlpha: 0,
      warp,
    });
  }

  /**
   * Role-swap「换你当路人」: third-person scene at the repaired audible crosswalk.
   * The player (amber-umbrella passerby) offers help to a visually impaired pedestrian,
   * offers an elbow, crosses on the green chirp, then describes the way to the pharmacy.
   */
  public renderRoleSwap(
    params: {
      phase: RoleSwapPhase;
      solved: boolean;
      crossingProgress: number;
      timeSec: number;
    },
    realDt: number,
  ): void {
    const allFixed: RemodelState = {
      'bike-cluster-1': true,
      'dead-end-pole': true,
      'silent-crosswalk': true,
      'construction-fence': true,
    };
    const remodelKey = Object.values(allFixed)
      .map((v) => (v ? '1' : '0'))
      .join('');
    if (remodelKey !== this.currentRemodelKey) {
      this.currentRemodelKey = remodelKey;
      this.rebuildDynamicStreet(allFixed);
    }

    this.setAtmosphereMode(true);
    this.canePivot.visible = false;
    this.homeboundBeacon.visible = false;
    this.groundEchoRing.visible = false;
    for (const [id, mesh] of this.carMeshes.entries()) {
      this.scene.remove(mesh);
      this.carMeshes.delete(id);
    }

    const { phase, solved, timeSec } = params;
    const crossing = Math.max(0, Math.min(1, params.crossingProgress));
    const westX = toM(824);
    const eastX = toM(976);
    const lineZ = toM(274);

    // Where the visually impaired pedestrian stands / walks
    let npcX = westX;
    if (phase === 'crossing') {
      const e = crossing * crossing * (3 - 2 * crossing);
      npcX = westX + (eastX - westX) * e;
    } else if (phase === 'describe' || phase === 'thanks') {
      npcX = eastX;
    }
    const walking = phase === 'crossing' && crossing > 0.02 && crossing < 0.98;
    const npc = this.blindNpc;
    npc.visible = true;
    npc.position.set(npcX, walking ? Math.abs(Math.sin(timeSec * 6.4)) * 0.035 : 0, lineZ);
    npc.rotation.y = Math.PI / 2; // face +X (east) across the crosswalk
    const caneP = npc.userData.canePivot as THREE.Group | undefined;
    if (caneP) {
      const sweepRate = walking ? 3.2 : phase === 'ask' && !solved ? 2.4 : 0.6;
      const sweepAmp = walking ? 0.38 : phase === 'ask' && !solved ? 0.32 : 0.06;
      caneP.rotation.y = Math.sin(timeSec * sweepRate) * sweepAmp;
    }
    const legL = npc.userData.legL as THREE.Mesh | undefined;
    const legR = npc.userData.legR as THREE.Mesh | undefined;
    if (legL && legR) {
      const swing = walking ? Math.sin(timeSec * 6.4) * 0.32 : 0;
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
    }

    // Target position of the player's passerby avatar (amber umbrella).
    // The cane is in his left hand (north side), so the player stands on his right (south, +Z).
    const helperTarget = new THREE.Vector3();
    if (phase === 'ask' && !solved) {
      helperTarget.set(npcX - 3.4, 0, lineZ + 2.2); // hesitating a few steps behind
    } else if (phase === 'ask' || (phase === 'guide' && !solved)) {
      helperTarget.set(npcX + 0.9, 0, lineZ + 0.85); // side-front, speaking first
    } else {
      helperTarget.set(npcX + 0.45, 0, lineZ + 0.6); // half a step ahead, elbow offered
    }
    if (!this.roleSwapInitialized) {
      this.roleSwapHelperPos.copy(helperTarget);
    }
    const helperEase = phase === 'crossing' ? 1 : Math.min(1, realDt * 2.6);
    this.roleSwapHelperPos.lerp(helperTarget, helperEase);
    this.helperStranger.visible = true;
    this.helperStranger.position.copy(this.roleSwapHelperPos);
    const helperMoving = this.roleSwapHelperPos.distanceTo(helperTarget) > 0.08 || walking;
    this.animatePedestrianMesh(this.helperStranger, timeSec, helperMoving, 1.0);
    const faceTarget = phase === 'ask' || phase === 'describe' || phase === 'thanks' ? npc.position : null;
    if (faceTarget && !walking) {
      const dx = faceTarget.x - this.roleSwapHelperPos.x;
      const dz = faceTarget.z - this.roleSwapHelperPos.z;
      this.helperStranger.rotation.y = Math.atan2(dx, dz);
    } else {
      this.helperStranger.rotation.y = Math.PI / 2;
    }

    // Traffic light: red while waiting, green with audible beacon once guiding starts
    const green = phase !== 'ask';
    this.trafficRedLamp.color.setHex(green ? 0x2b1214 : 0xff3b30);
    this.trafficGreenLamp.color.setHex(green ? 0x38c98a : 0x10291e);
    this.audibleBeaconRing.visible = green;
    if (green) {
      this.audibleBeaconRing.scale.setScalar(1 + ((timeSec * 1.9) % 2.2));
    }

    // Front-quarter camera (north-east of the pair).
    // Landscape: the question card sits on the right, so frame the pair left of centre.
    // Portrait: the card sits at the bottom, so aim below their feet to lift them into the upper frame.
    const portrait = this.camera.aspect < 1;
    const wide = this.camera.aspect >= 1.25;
    const ahead = portrait ? 5.6 : 4.5;
    const side = portrait ? 4.4 : 3.5;
    const camTarget = new THREE.Vector3(npcX + ahead, portrait ? 2.6 : 2.0, lineZ - side);
    const lookTarget = new THREE.Vector3(
      npcX - (phase === 'ask' && !solved ? 1.2 : 0.1),
      portrait ? -1.6 : wide ? 0.55 : -0.9,
      lineZ + 0.5,
    );
    if (phase === 'thanks') {
      camTarget.set(npcX + (portrait ? 5.6 : 4.4), portrait ? 2.2 : 1.9, lineZ - (portrait ? 4.4 : 3.4));
      lookTarget.set(npcX + 0.1, portrait ? -1.0 : wide ? 0.9 : -0.1, lineZ + 0.4);
    }
    if (wide) {
      const fwd = new THREE.Vector3().subVectors(lookTarget, camTarget).setY(0).normalize();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      lookTarget.addScaledVector(right, 2.8);
    }
    if (!this.roleSwapInitialized) {
      this.roleSwapCamPos.copy(camTarget);
      this.roleSwapLook.copy(lookTarget);
      this.roleSwapInitialized = true;
    }
    const camEase = phase === 'crossing' ? Math.min(1, realDt * 6) : Math.min(1, realDt * 1.8);
    this.roleSwapCamPos.lerp(camTarget, camEase);
    this.roleSwapLook.lerp(lookTarget, camEase);
    this.camera.position.copy(this.roleSwapCamPos);
    this.camera.lookAt(this.roleSwapLook);

    this.animateLivingStreet(timeSec, realDt, 0.72);
    const warp = this.applySceneBridgeAndStepFx(realDt, 66);

    const prevTM = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.opticalPass.getTarget());
    this.renderer.render(this.scene, this.camera);
    this.renderer.toneMapping = prevTM;
    this.opticalPass.renderToScreen(this.renderer, {
      time: timeSec,
      visionModeCode: 0,
      clarity: 1.0,
      canePulse: 0,
      impactAlpha: 0,
      warp,
    });
  }

  /** Reset role-swap camera smoothing so the scene starts framed instantly next time. */
  public resetRoleSwapCamera(): void {
    this.roleSwapInitialized = false;
  }

  /**
   * Real-time 3D 4-cut Before -> After Remodel Transformation CG (7.2s total, 1.8s per landmark):
   * lets judges literally WATCH each of the 4 street barriers transform in 60fps PBR 3D right before
   * seamlessly cutting into the "雨停暖夜" warm-night finale cruise!
   */
  public renderTransformCG(elapsedSec: number, realDt: number): void {
    const SHOT_DUR = 1.8;
    const shotIdx = Math.min(3, Math.floor(Math.max(0, elapsedSec) / SHOT_DUR));
    const localT = Math.max(0, elapsedSec - shotIdx * SHOT_DUR);
    const isAfter = localT >= 0.82;
    const u = Math.min(1, localT / SHOT_DUR);

    // Progressive remodel state flips live right on the 0.82s golden light wipe of each cut!
    const stagedRemodel: RemodelState = {
      'bike-cluster-1': shotIdx > 0 || (shotIdx === 0 && isAfter),
      'dead-end-pole': shotIdx > 1 || (shotIdx === 1 && isAfter),
      'silent-crosswalk': shotIdx > 2 || (shotIdx === 2 && isAfter),
      'construction-fence': shotIdx === 3 && isAfter,
    };

    const remodelKey = Object.values(stagedRemodel)
      .map((v) => (v ? '1' : '0'))
      .join('');
    if (remodelKey !== this.currentRemodelKey) {
      this.currentRemodelKey = remodelKey;
      this.rebuildDynamicStreet(stagedRemodel);
    }

    // Rain clears and warm sandstone pavement illuminates right on Cut 4's climax!
    const rainCleared = shotIdx === 3 && isAfter;
    this.setAtmosphereMode(rainCleared);
    this.canePivot.visible = false;
    this.helperStranger.visible = rainCleared;
    if (rainCleared) {
      this.helperStranger.position.set(toM(1345), 0, toM(216));
      this.helperStranger.rotation.y = Math.PI * 0.15;
    }
    this.homeboundBeacon.visible = false;
    this.groundEchoRing.visible = false;

    for (const [id, mesh] of this.carMeshes.entries()) {
      this.scene.remove(mesh);
      this.carMeshes.delete(id);
    }

    // Traffic light switches red -> glowing emerald right on Cut 3 (silent crosswalk)!
    const greenActive = shotIdx > 2 || (shotIdx === 2 && isAfter);
    this.trafficRedLamp.color.setHex(greenActive ? 0x2b1214 : 0xff3b30);
    this.trafficGreenLamp.color.setHex(greenActive ? 0x38c98a : 0x10291e);
    this.audibleBeaconRing.visible = greenActive;
    if (greenActive) {
      this.audibleBeaconRing.scale.setScalar(1 + ((elapsedSec * 2.4) % 2.2));
    }

    // Hero camera dolly framing each of the 4 barriers cleanly before & after transformation
    const shots = [
      // #1 Shared Bikes -> Neat emerald parking bay + standing blue municipal sign
      {
        camFrom: [toM(296), 2.55, toM(306)],
        camTo: [toM(320), 2.35, toM(292)],
        lookAt: [toM(392), 1.05, toM(232)],
      },
      // #2 Dead-end Utility Pole -> Landscaped timber/shrub planter + yellow GB 50763 detour
      {
        camFrom: [toM(564), 3.05, toM(342)],
        camTo: [toM(588), 2.8, toM(332)],
        lookAt: [toM(678), 1.0, toM(302)],
      },
      // #3 Silent Crosswalk -> Glowing emerald acoustic crosswalk posts + green pulsing signal
      {
        camFrom: [toM(762), 2.65, toM(302)],
        camTo: [toM(786), 2.5, toM(292)],
        lookAt: [toM(896), 1.65, toM(252)],
      },
      // #4 Construction Fence -> Warm sandstone pavers + illuminated amber bollards + wooden benches
      {
        camFrom: [toM(1162), 2.55, toM(298)],
        camTo: [toM(1192), 2.35, toM(284)],
        lookAt: [toM(1288), 1.15, toM(235)],
      },
    ] as const;

    const shot = shots[shotIdx];
    const smoothU = u * u * (3 - 2 * u);
    const camX = shot.camFrom[0] + (shot.camTo[0] - shot.camFrom[0]) * smoothU;
    const camY = shot.camFrom[1] + (shot.camTo[1] - shot.camFrom[1]) * smoothU;
    const camZ = shot.camFrom[2] + (shot.camTo[2] - shot.camFrom[2]) * smoothU;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(shot.lookAt[0], shot.lookAt[1], shot.lookAt[2]);

    // Keep rain alive during cuts 1..3 & before Cut 4 clears!
    if (!rainCleared) {
      const posAttr = this.drizzleGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const dropCount = this.drizzleOffsets.length / 3;
      for (let i = 0; i < dropCount; i += 1) {
        let y = this.drizzleOffsets[i * 3 + 1] - realDt * 11.5;
        if (y < 0.1) y += 14.0;
        this.drizzleOffsets[i * 3 + 1] = y;
        const x = camX + this.drizzleOffsets[i * 3];
        const z = camZ + this.drizzleOffsets[i * 3 + 2];
        arr[i * 6] = x;
        arr[i * 6 + 1] = y;
        arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x - 0.06;
        arr[i * 6 + 4] = y - 0.44;
        arr[i * 6 + 5] = z;
      }
      posAttr.needsUpdate = true;
    }

    const blinkOn = Math.sin(elapsedSec * 5.0) > 0;
    for (const m of this.blinkingCones) {
      m.color.setHex(blinkOn ? 0xffbb22 : 0x5c3700);
    }

    const warp = this.applySceneBridgeAndStepFx(realDt, 66);

    const prevTM = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.opticalPass.getTarget());
    this.renderer.render(this.scene, this.camera);

    this.renderer.toneMapping = prevTM;
    this.opticalPass.renderToScreen(this.renderer, {
      time: elapsedSec,
      visionModeCode: 0,
      clarity: 1.0,
      canePulse: 0,
      impactAlpha: 0,
      warp,
    });
  }

  private initDioramaOverlayObjects(): void {
    // 1. Start Gate & 24h Pharmacy glowing 3D ground beacons for aerial orientation
    const startRing = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.8, 32),
      new THREE.MeshBasicMaterial({
        color: 0x3cd3e0,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    startRing.rotation.x = -Math.PI / 2;
    startRing.position.set(toM(WORLD_CONFIG.START_POS.x), 0.12, toM(WORLD_CONFIG.START_POS.y));
    this.dioramaGroup.add(startRing);

    const goalRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.6, 36),
      new THREE.MeshBasicMaterial({
        color: 0x38c98a,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(toM(WORLD_CONFIG.GOAL_POS.x), 0.12, toM(WORLD_CONFIG.GOAL_POS.y));
    this.dioramaGroup.add(goalRing);

    // 2. Holographic 3D Spatial Target Pillars above each of the 4 iconic barriers
    const ringGeo = new THREE.RingGeometry(2.4, 3.1, 36);
    const beamGeo = new THREE.CylinderGeometry(0.18, 0.95, 7.2, 16, 1, true);
    const crystalGeo = new THREE.OctahedronGeometry(0.75, 0);

    for (const id of ALL_BARRIER_IDS) {
      const pos = BARRIER_PIN_POSITIONS[id];
      const wx = toM(pos.x);
      const wz = toM(pos.y);

      const group = new THREE.Group();
      group.position.set(wx, 0, wz);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xef5350,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.14;

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xef5350,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 3.7;

      const crystalMat = new THREE.MeshBasicMaterial({
        color: 0xff8a80,
        transparent: true,
        opacity: 0.92,
      });
      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.position.y = 5.6;

      group.add(ring, beam, crystal);
      this.dioramaGroup.add(group);
      this.dioramaMarkers.set(id, {
        group,
        ring,
        ringMat,
        beam,
        beamMat,
        crystal,
        crystalMat,
        worldX: wx,
        worldZ: wz,
      });
    }

    // 3. Sighted straight L-shaped dashed reference path hovering subtly above pavement
    const refPts = [
      new THREE.Vector3(toM(WORLD_CONFIG.START_POS.x), 0.16, toM(WORLD_CONFIG.START_POS.y)),
      new THREE.Vector3(toM(WORLD_CONFIG.GOAL_POS.x), 0.16, toM(WORLD_CONFIG.START_POS.y)),
      new THREE.Vector3(toM(WORLD_CONFIG.GOAL_POS.x), 0.16, toM(WORLD_CONFIG.GOAL_POS.y)),
    ];
    const refGeo = new THREE.BufferGeometry().setFromPoints(refPts);
    const refLine = new THREE.Line(
      refGeo,
      new THREE.LineDashedMaterial({
        color: 0xe8e0c8,
        transparent: true,
        opacity: 0.36,
        dashSize: 2.2,
        gapSize: 1.8,
      }),
    );
    refLine.computeLineDistances();
    this.dioramaGroup.add(refLine);
  }

  private rebuildDioramaTrail(state: SimulationState): void {
    while (this.dioramaTrailGroup.children.length > 0) {
      const child = this.dioramaTrailGroup.children[0];
      this.dioramaTrailGroup.remove(child);
      if ((child as THREE.Mesh).geometry) {
        (child as THREE.Mesh).geometry.dispose();
      }
    }

    const trail = state.metrics.trail;
    if (trail.length > 1) {
      // Build glowing 3D elevated footpath ribbon directly along the 3D sidewalk (Cyan on tactile, Coral off tactile!)
      const step = Math.max(1, Math.floor(trail.length / 260));
      const cyanMat = new THREE.MeshBasicMaterial({
        color: 0x3cd3e0,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const coralMat = new THREE.MeshBasicMaterial({
        color: 0xff5a5f,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      const cyanPositions: number[] = [];
      const coralPositions: number[] = [];
      const halfW = 0.55;

      for (let i = step; i < trail.length; i += step) {
        const a = trail[i - step];
        const b = trail[i];
        const ax = toM(a.x);
        const az = toM(a.y);
        const bx = toM(b.x);
        const bz = toM(b.y);
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        const nx = (-dz / len) * halfW;
        const nz = (dx / len) * halfW;
        const targetArr = b.onTactile ? cyanPositions : coralPositions;
        const y = b.onTactile ? 0.24 : 0.28;
        // Two triangles forming a luminous ribbon quad
        targetArr.push(
          ax + nx, y, az + nz,
          ax - nx, y, az - nz,
          bx + nx, y, bz + nz,
          ax - nx, y, az - nz,
          bx - nx, y, bz - nz,
          bx + nx, y, bz + nz,
        );
      }

      if (cyanPositions.length > 0) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(cyanPositions, 3));
        this.dioramaTrailGroup.add(new THREE.Mesh(g, cyanMat));
      }
      if (coralPositions.length > 0) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(coralPositions, 3));
        this.dioramaTrailGroup.add(new THREE.Mesh(g, coralMat));
      }
    }

    // Glowing red 3D collision pins right where the player bumped obstacles!
    const bumpPinMat = new THREE.MeshBasicMaterial({
      color: 0xff4d4f,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const bumpRingMat = new THREE.MeshBasicMaterial({
      color: 0xff6b6b,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const bump of state.metrics.bumps) {
      const bx = toM(bump.x);
      const bz = toM(bump.y);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 3.2, 8), bumpPinMat);
      pin.position.set(bx, 1.6, bz);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.45, 20), bumpRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(bx, 0.16, bz);
      this.dioramaTrailGroup.add(pin, ring);
    }
  }

  /**
   * Launch a luminous golden-emerald 3D shockwave ring + rising light pillar + 48 additive firefly particles
   * right on the 3D landmark being remodeled!
   */
  public triggerRemodelShockwave(id: BarrierId): void {
    // Queue game-feel easeOutBack overshoot spring pop-in on the newly built street facility!
    const existingIdx = this.activeRemodelPops.findIndex((p) => p.id === id);
    if (existingIdx >= 0) {
      this.activeRemodelPops[existingIdx].age = 0;
    } else {
      this.activeRemodelPops.push({ id, age: 0, duration: 0.54 });
    }
    const popGrp = this.remodelPopGroups.get(id);
    if (popGrp) {
      popGrp.scale.set(1.12, 0.05, 1.12);
    }

    const pos = BARRIER_PIN_POSITIONS[id];
    const wx = toM(pos.x);
    const wz = toM(pos.y);

    const ringOuterMat = new THREE.MeshBasicMaterial({
      color: 0x38c98a,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringOuter = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.0, 48), ringOuterMat);
    ringOuter.rotation.x = -Math.PI / 2;
    ringOuter.position.set(wx, 0.22, wz);

    const ringInnerMat = new THREE.MeshBasicMaterial({
      color: 0xf4b83a,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringInner = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.85, 48), ringInnerMat);
    ringInner.rotation.x = -Math.PI / 2;
    ringInner.position.set(wx, 0.26, wz);

    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0x38c98a,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 8, 1, true), pillarMat);
    pillar.visible = false;

    // Soft circular glow sprite so particles look like delicate warm fireflies, not hard WebGL squares
    const dotCanvas = document.createElement('canvas');
    dotCanvas.width = 32;
    dotCanvas.height = 32;
    const dctx = dotCanvas.getContext('2d');
    if (dctx) {
      const g = dctx.createRadialGradient(16, 16, 1, 16, 16, 15);
      g.addColorStop(0, 'rgba(255,248,214,1)');
      g.addColorStop(0.45, 'rgba(110,231,183,0.7)');
      g.addColorStop(1, 'rgba(56,201,138,0)');
      dctx.fillStyle = g;
      dctx.fillRect(0, 0, 32, 32);
    }
    const dotTex = new THREE.CanvasTexture(dotCanvas);

    const count = 32;
    const pPos = new Float32Array(count * 3);
    const pVel = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const rad = 0.6 + Math.random() * 2.8;
      pPos[i * 3] = wx + Math.cos(ang) * rad;
      pPos[i * 3 + 1] = 0.25 + Math.random() * 1.1;
      pPos[i * 3 + 2] = wz + Math.sin(ang) * rad;
      pVel[i * 3] = Math.cos(ang) * (1.2 + Math.random() * 2.2);
      pVel[i * 3 + 1] = 1.6 + Math.random() * 2.6;
      pVel[i * 3 + 2] = Math.sin(ang) * (1.2 + Math.random() * 2.2);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      map: dotTex,
      size: 0.34,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(pGeo, particleMat);

    const flashLight = new THREE.PointLight(0x38c98a, 42, 26, 1.5);
    flashLight.position.set(wx, 2.8, wz);

    this.fxGroup.add(ringOuter, ringInner, pillar, particles, flashLight);
    this.shockwaves.push({
      x: wx,
      z: wz,
      age: 0,
      maxAge: 1.45,
      ringOuter,
      ringOuterMat,
      ringInner,
      ringInnerMat,
      pillar,
      pillarMat,
      particles,
      particleMat,
      particleVelocities: pVel,
      flashLight,
    });
  }

  private stepShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
      const fx = this.shockwaves[i];
      fx.age += dt;
      const p = Math.min(1, fx.age / fx.maxAge);
      const easeOut = 1 - Math.pow(1 - p, 3);

      fx.ringOuter.scale.setScalar(1.0 + easeOut * 9.5);
      fx.ringOuterMat.opacity = (1 - p) * 0.78;
      fx.ringInner.scale.setScalar(0.8 + easeOut * 6.5);
      fx.ringInnerMat.opacity = Math.max(0, 1 - p * 1.15) * 0.82;

      fx.flashLight.intensity = Math.max(0, 1 - p * 1.35) * 42;

      const attr = fx.particles.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let j = 0; j < arr.length; j += 3) {
        arr[j] += fx.particleVelocities[j] * dt * (1 - p * 0.55);
        arr[j + 1] += fx.particleVelocities[j + 1] * dt;
        arr[j + 2] += fx.particleVelocities[j + 2] * dt * (1 - p * 0.55);
      }
      attr.needsUpdate = true;
      fx.particleMat.opacity = Math.max(0, 1 - p * 1.05);

      if (fx.age >= fx.maxAge) {
        this.fxGroup.remove(
          fx.ringOuter,
          fx.ringInner,
          fx.pillar,
          fx.particles,
          fx.flashLight,
        );
        fx.ringOuter.geometry.dispose();
        fx.ringOuterMat.dispose();
        fx.ringInner.geometry.dispose();
        fx.ringInnerMat.dispose();
        fx.pillar.geometry.dispose();
        fx.pillarMat.dispose();
        fx.particles.geometry.dispose();
        fx.particleMat.map?.dispose();
        fx.particleMat.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }

  public resetInspectionCamera(barrierId: BarrierId = 'bike-cluster-1'): void {
    const startLookup: Record<BarrierId, [number, number, number]> = {
      'bike-cluster-1': [toM(255), 2.8, toM(316)],
      'dead-end-pole': [toM(525), 3.0, toM(342)],
      'silent-crosswalk': [toM(725), 2.8, toM(312)],
      'construction-fence': [toM(1125), 2.8, toM(306)],
    };
    const [sx, sy, sz] = startLookup[barrierId];
    this.inspectCamPos.set(sx, sy, sz);
    const pin = BARRIER_PIN_POSITIONS[barrierId];
    this.inspectLook.set(toM(pin.x), 1.15, toM(pin.y));
    this.inspectInitialized = true;
  }

  /**
   * Full-screen street-level "one-shot Steadicam" inspection & live remodel renderer:
   * keeps the exact same cinematic street-level 3D world as Walk / Finale / Role-Swap (zero aerial toy-model clash!),
   * smoothly gliding down the wet lit street between the 4 barriers while showing your glowing walk trail and
   * blooming live golden-emerald remodel shockwaves right in front of the camera.
   */
  public renderStreetInspection(
    state: SimulationState,
    activeBarrierId: BarrierId,
    dragYawRad: number,
    realDt: number,
  ): void {
    const dt = Math.min(0.05, Math.max(0.001, realDt));
    const allFixed = countFixedBarriers(state.remodel) === ALL_BARRIER_IDS.length;

    const remodelKey = Object.values(state.remodel)
      .map((v) => (v ? '1' : '0'))
      .join('');
    if (remodelKey !== this.currentRemodelKey) {
      this.currentRemodelKey = remodelKey;
      this.rebuildDynamicStreet(state.remodel);
    }

    // Rain clears and warm sandstone pavement illuminates as soon as all 4 barriers are fixed!
    this.setAtmosphereMode(allFixed);
    this.fxGroup.visible = true;
    this.canePivot.visible = false;
    this.homeboundBeacon.visible = false;
    this.groundEchoRing.visible = false;
    this.helperStranger.visible = allFixed;
    if (allFixed) {
      this.helperStranger.position.set(toM(1355), 0, toM(218));
      this.helperStranger.rotation.y = Math.PI * 0.15;
    }

    // Show your actual cyan/coral walk footpath glowing subtly right on the street pavement!
    const trailKey = `${state.metrics.trail.length}:${state.metrics.bumps.length}:${state.isRemodeledRun ? 1 : 0}`;
    if (trailKey !== this.lastTrailKey) {
      this.lastTrailKey = trailKey;
      this.rebuildDioramaTrail(state);
    }
    this.dioramaTrailGroup.visible = state.metrics.trail.length > 1;

    // Clear vertical crossing cars so the crosswalk inspection stays calm & crisp
    for (const [id, mesh] of this.carMeshes.entries()) {
      this.scene.remove(mesh);
      this.carMeshes.delete(id);
    }

    // Traffic signal turns green with pulsing acoustic ring once #3 is fixed
    const crosswalkFixed = state.remodel['silent-crosswalk'];
    this.trafficRedLamp.color.setHex(crosswalkFixed ? 0x2b1214 : 0xff3b30);
    this.trafficGreenLamp.color.setHex(crosswalkFixed ? 0x38c98a : 0x10291e);
    this.audibleBeaconRing.visible = crosswalkFixed;
    if (crosswalkFixed) {
      this.audibleBeaconRing.scale.setScalar(1 + ((state.timeSec * 2.0) % 2.2));
    }

    // Street-level cinematic 3/4 hero framing for each of the 4 barriers
    const portrait = this.camera.aspect < 1;
    const presets: Record<
      BarrierId,
      { cam: [number, number, number]; look: [number, number, number] }
    > = {
      'bike-cluster-1': {
        cam: [toM(portrait ? 290 : 308), portrait ? 2.85 : 2.35, toM(portrait ? 314 : 302)],
        look: [toM(392), portrait ? 0.55 : 0.95, toM(242)],
      },
      'dead-end-pole': {
        cam: [toM(portrait ? 556 : 578), portrait ? 3.2 : 2.65, toM(portrait ? 348 : 336)],
        look: [toM(678), portrait ? 0.65 : 1.05, toM(292)],
      },
      'silent-crosswalk': {
        cam: [toM(portrait ? 756 : 778), portrait ? 2.95 : 2.45, toM(portrait ? 312 : 298)],
        look: [toM(896), portrait ? 1.1 : 1.5, toM(254)],
      },
      'construction-fence': {
        cam: [toM(portrait ? 1152 : 1178), portrait ? 2.9 : 2.4, toM(portrait ? 308 : 292)],
        look: [toM(1284), portrait ? 0.7 : 1.08, toM(242)],
      },
    };
    const preset = presets[activeBarrierId];
    const swayX = Math.sin(state.timeSec * 0.45) * 0.35;
    const swayY = Math.cos(state.timeSec * 0.35) * 0.06;

    // Allow gentle horizontal look-around parallax when the user drags the 3D viewport
    const dx = preset.cam[0] - preset.look[0];
    const dz = preset.cam[2] - preset.look[2];
    const cosY = Math.cos(dragYawRad);
    const sinY = Math.sin(dragYawRad);
    const targetCam = new THREE.Vector3(
      preset.look[0] + dx * cosY - dz * sinY + swayX,
      preset.cam[1] + swayY,
      preset.look[2] + dx * sinY + dz * cosY,
    );
    const targetLook = new THREE.Vector3(preset.look[0], preset.look[1], preset.look[2]);

    if (!this.inspectInitialized) {
      this.resetInspectionCamera(activeBarrierId);
    }
    const ease = 1 - Math.exp(-3.4 * dt);
    this.inspectCamPos.lerp(targetCam, ease);
    this.inspectLook.lerp(targetLook, ease);
    this.camera.position.copy(this.inspectCamPos);
    this.camera.lookAt(this.inspectLook);

    // Keep rain, distant traffic, pedestrians, beacons, and shockwaves alive at 60fps
    if (!allFixed) {
      const posAttr = this.drizzleGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const dropCount = this.drizzleOffsets.length / 3;
      for (let i = 0; i < dropCount; i += 1) {
        let y = this.drizzleOffsets[i * 3 + 1] - dt * 11.2;
        if (y < 0.1) y += 14.0;
        this.drizzleOffsets[i * 3 + 1] = y;
        const x = this.inspectCamPos.x + this.drizzleOffsets[i * 3];
        const z = this.inspectCamPos.z + this.drizzleOffsets[i * 3 + 2];
        arr[i * 6] = x;
        arr[i * 6 + 1] = y;
        arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x - 0.06;
        arr[i * 6 + 4] = y - 0.44;
        arr[i * 6 + 5] = z;
      }
      posAttr.needsUpdate = true;
    }

    this.animateLivingStreet(state.timeSec, dt, 0.78);
    const blinkOn = Math.sin(state.timeSec * 4.6) > 0;
    for (const m of this.blinkingCones) {
      m.color.setHex(blinkOn ? 0xffbb22 : 0x5c3700);
    }
    this.stepShockwaves(dt);
    const warp = this.applySceneBridgeAndStepFx(dt, 66);

    const prevTM = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.opticalPass.getTarget());
    this.renderer.render(this.scene, this.camera);
    this.renderer.toneMapping = prevTM;
    this.opticalPass.renderToScreen(this.renderer, {
      time: state.timeSec,
      visionModeCode: 0,
      clarity: 1.0,
      canePulse: 0,
      impactAlpha: 0,
      warp,
    });
  }

  public resetDioramaCamera(): void {
    this.dioramaInitialized = false;
  }

  /**
   * Interactive 60fps 3D Aerial City-Twin Diorama & Live Remodel Survey Renderer!
   * Supports smooth cinematic drone swoop between full-street 300m panorama and close-up 360° barrier orbit,
   * glowing 3D walk trail ribbons, live 3D golden-emerald remodel shockwaves, and real-time 3D->screen pin projection.
   */
  public renderDioramaSurvey(
    state: SimulationState,
    realDt: number,
    opts: DioramaSurveyOptions,
  ): ProjectedBarrierPin[] {
    const dt = Math.min(0.05, Math.max(0.001, realDt));
    const allFixed = countFixedBarriers(state.remodel) === ALL_BARRIER_IDS.length;

    const remodelKey = Object.values(state.remodel)
      .map((v) => (v ? '1' : '0'))
      .join('');
    if (remodelKey !== this.currentRemodelKey) {
      this.currentRemodelKey = remodelKey;
      this.rebuildDynamicStreet(state.remodel);
    }

    // Atmosphere: crisp wide-sight twilight fog so the full 300m street glows cleanly from aerial drone height!
    this.dioramaFogActive = true;
    this.isWarmNight = allFixed;
    if (allFixed) {
      this.scene.background = new THREE.Color(0x111c2b);
      this.scene.fog = new THREE.FogExp2(0x132030, opts.focusBarrierId ? 0.0042 : 0.0021);
      this.hemiLight.color.setHex(0xffe7c2);
      this.hemiLight.groundColor.setHex(0x3e352a);
      this.hemiLight.intensity = 1.38;
      this.dirLight.color.setHex(0xffe1a8);
      this.dirLight.intensity = 1.25;
      this.drizzleLines.visible = false;
      if (this.puddleMesh) this.puddleMesh.visible = false;
    } else {
      this.scene.background = new THREE.Color(0x0b121d);
      this.scene.fog = new THREE.FogExp2(0x0c1420, opts.focusBarrierId ? 0.0052 : 0.0024);
      this.hemiLight.color.setHex(0x9ac2f0);
      this.hemiLight.groundColor.setHex(0x283244);
      this.hemiLight.intensity = 1.12;
      this.dirLight.color.setHex(0xd6e8ff);
      this.dirLight.intensity = 1.02;
      this.drizzleLines.visible = Boolean(opts.focusBarrierId);
      if (this.puddleMesh) this.puddleMesh.visible = true;
    }

    this.canePivot.visible = false;
    this.blindNpc.visible = false;
    this.helperStranger.visible = allFixed;
    const helperUmb = this.helperStranger.userData.umbrella as THREE.Group | undefined;
    if (helperUmb) helperUmb.visible = !allFixed;
    for (const ped of this.pedestrians) {
      const u = ped.mesh.userData.umbrella as THREE.Group | undefined;
      if (u) u.visible = !allFixed;
    }
    if (allFixed) {
      this.helperStranger.position.set(toM(1355), 0, toM(218));
      this.helperStranger.rotation.y = Math.PI * 0.15;
    }
    this.homeboundBeacon.visible = false;
    this.groundEchoRing.visible = false;
    this.dioramaGroup.visible = true;
    this.dioramaTrailGroup.visible = true;
    this.fxGroup.visible = true;

    // Rebuild 3D walk trail whenever trail length or bump count changes
    const trailKey = `${state.metrics.trail.length}:${state.metrics.bumps.length}:${state.isRemodeledRun ? 1 : 0}`;
    if (trailKey !== this.lastTrailKey) {
      this.lastTrailKey = trailKey;
      this.rebuildDioramaTrail(state);
    }

    // Update live traffic signal & acoustic pulsing rings
    const greenActive = allFixed || state.trafficLight.phase === 'green';
    this.trafficRedLamp.color.setHex(greenActive ? 0x2b1214 : 0xff3b30);
    this.trafficGreenLamp.color.setHex(greenActive ? 0x38c98a : 0x10291e);
    this.audibleBeaconRing.visible = state.remodel['silent-crosswalk'];
    if (this.audibleBeaconRing.visible) {
      this.audibleBeaconRing.scale.setScalar(1 + ((state.timeSec * 2.1) % 2.4));
    }

    // Sync moving cars gently
    for (const [id, mesh] of this.carMeshes.entries()) {
      this.scene.remove(mesh);
      this.carMeshes.delete(id);
    }
    for (const ac of this.ambientCars) {
      ac.mesh.position.x += ac.speedMps * dt * 0.85;
      if (ac.speedMps < 0 && ac.mesh.position.x < ac.minX) ac.mesh.position.x = ac.maxX;
      if (ac.speedMps > 0 && ac.mesh.position.x > ac.maxX) ac.mesh.position.x = ac.minX;
    }
    for (const ped of this.pedestrians) {
      ped.mesh.position.x += ped.speedMps * dt * 0.75;
      if (ped.speedMps < 0 && ped.mesh.position.x < ped.minX) ped.mesh.position.x = ped.maxX;
      if (ped.speedMps > 0 && ped.mesh.position.x > ped.maxX) ped.mesh.position.x = ped.minX;
      ped.mesh.position.y = Math.abs(Math.sin(state.timeSec * 4.5 + ped.phase)) * 0.04;
    }

    const blinkOn = Math.sin(state.timeSec * 4.2) > 0;
    for (const m of this.blinkingCones) {
      m.color.setHex(blinkOn ? 0xffbb22 : 0x5c3700);
    }

    // Animate 4 holographic 3D target pillars (color + floating diamond bob + sonar ring pulse!)
    ALL_BARRIER_IDS.forEach((id, idx) => {
      const rig = this.dioramaMarkers.get(id);
      if (!rig) return;
      const fixed = state.remodel[id];
      const selected = opts.selectedBarrierId === id || opts.focusBarrierId === id;
      const colorHex = fixed ? 0x38c98a : selected ? 0xf4b83a : 0xef5350;

      rig.ringMat.color.setHex(colorHex);
      rig.beamMat.color.setHex(colorHex);
      rig.crystalMat.color.setHex(fixed ? 0x6ee7b7 : selected ? 0xfde68a : 0xff7b7b);

      const pulse = 1 + 0.24 * Math.sin(state.timeSec * 3.4 + idx * 1.1);
      rig.ring.scale.setScalar(selected ? pulse * 1.25 : pulse);
      rig.ringMat.opacity = selected ? 0.92 : fixed ? 0.55 : 0.75;
      rig.beamMat.opacity = selected ? 0.34 : fixed ? 0.14 : 0.22;
      rig.crystal.position.y = 5.5 + Math.sin(state.timeSec * 2.4 + idx) * 0.55;
      rig.crystal.rotation.y = state.timeSec * 1.4 + idx;
      rig.crystal.scale.setScalar(selected ? 1.25 : 0.92);
    });

    // Advance active 3D Remodel Shockwaves & rising firefly particles!
    this.stepShockwaves(dt);

    // Compute desired target camera pose (Aerial Full-Street Panorama vs Dramatic Barrier Close-Up Orbit!)
    const targetCam = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    const zoom = Math.max(0.62, Math.min(1.45, opts.zoomFactor));

    if (!opts.focusBarrierId) {
      // Elevated architectural drone panorama viewing the entire glowing 300m street!
      const centerX = Math.max(70, Math.min(270, 174 + opts.panOffsetX));
      // Portrait / narrow canvases see far less street horizontally: pull the drone back so all 4 nodes fit.
      const narrowBoost = Math.max(1, Math.min(2.2, 1.75 / Math.max(0.3, this.camera.aspect)));
      const baseDist = 96 * zoom * narrowBoost;
      const yaw = opts.orbitYawOffset + Math.sin(state.timeSec * 0.16) * 0.045;
      const pitch = Math.max(0.42, Math.min(1.12, 0.62 + opts.orbitPitchOffset));
      targetLook.set(centerX, 2.0, 52);
      targetCam.set(
        centerX + Math.sin(yaw) * Math.cos(pitch) * baseDist,
        Math.max(24, Math.sin(pitch) * baseDist + 14),
        52 + Math.cos(yaw) * Math.cos(pitch) * baseDist,
      );
    } else {
      // Dramatic low-angle close-up orbit around the selected 3D obstacle & its renovation landmark!
      const focusPresets: Record<
        BarrierId,
        { look: [number, number, number]; radius: number; baseYaw: number; basePitch: number }
      > = {
        'bike-cluster-1': {
          look: [toM(388), 1.4, toM(232)],
          radius: 21,
          baseYaw: -0.44,
          basePitch: 0.38,
        },
        'dead-end-pole': {
          look: [toM(677), 1.4, toM(296)],
          radius: 22,
          baseYaw: -0.36,
          basePitch: 0.42,
        },
        'silent-crosswalk': {
          look: [toM(898), 1.8, toM(252)],
          radius: 26,
          baseYaw: -0.42,
          basePitch: 0.36,
        },
        'construction-fence': {
          look: [toM(1276), 1.5, toM(236)],
          radius: 23,
          baseYaw: -0.38,
          basePitch: 0.36,
        },
      };
      const preset = focusPresets[opts.focusBarrierId];
      const radius = preset.radius * zoom;
      const yaw = preset.baseYaw + opts.orbitYawOffset + Math.sin(state.timeSec * 0.35) * 0.08;
      const pitch = Math.max(0.18, Math.min(0.95, preset.basePitch + opts.orbitPitchOffset));
      targetLook.set(preset.look[0], preset.look[1], preset.look[2]);
      targetCam.set(
        targetLook.x + Math.sin(yaw) * Math.cos(pitch) * radius,
        Math.max(3.2, targetLook.y + Math.sin(pitch) * radius),
        targetLook.z + Math.cos(yaw) * Math.cos(pitch) * radius,
      );
    }

    if (!this.dioramaInitialized) {
      this.dioramaCamPos.copy(targetCam);
      this.dioramaLookAt.copy(targetLook);
      this.dioramaInitialized = true;
    } else {
      const alpha = 1 - Math.exp(-5.4 * dt);
      this.dioramaCamPos.lerp(targetCam, alpha);
      this.dioramaLookAt.lerp(targetLook, alpha);
    }

    this.camera.position.copy(this.dioramaCamPos);
    this.camera.lookAt(this.dioramaLookAt);
    this.camera.updateMatrixWorld();

    // Update subtle drizzle around focused close-up camera if rain hasn't stopped yet
    if (this.drizzleLines.visible) {
      const posAttr = this.drizzleGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const dropCount = this.drizzleOffsets.length / 3;
      for (let i = 0; i < dropCount; i += 1) {
        let y = this.drizzleOffsets[i * 3 + 1] - dt * 11.5;
        if (y < 0.1) y += 14.0;
        this.drizzleOffsets[i * 3 + 1] = y;
        const x = this.dioramaLookAt.x + this.drizzleOffsets[i * 3];
        const z = this.dioramaLookAt.z + this.drizzleOffsets[i * 3 + 2];
        arr[i * 6] = x;
        arr[i * 6 + 1] = y;
        arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x - 0.06;
        arr[i * 6 + 4] = y - 0.44;
        arr[i * 6 + 5] = z;
      }
      posAttr.needsUpdate = true;
    }

    // Crisp full-clarity cinema render straight through ACES filmic pass!
    const prevTM = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.opticalPass.getTarget());
    this.renderer.render(this.scene, this.camera);

    this.renderer.toneMapping = prevTM;
    this.opticalPass.renderToScreen(this.renderer, {
      time: state.timeSec,
      visionModeCode: 0,
      clarity: 1.0,
      canePulse: 0,
      impactAlpha: 0,
    });

    // Project all 4 barrier 3D anchors into screen percentages for crisp floating interactive callout pins!
    const projected: ProjectedBarrierPin[] = [];
    const projVec = new THREE.Vector3();
    for (const id of ALL_BARRIER_IDS) {
      const rig = this.dioramaMarkers.get(id);
      if (!rig) continue;
      projVec.set(rig.worldX, opts.focusBarrierId === id ? 4.4 : 6.4, rig.worldZ);
      projVec.project(this.camera);
      const inFront = projVec.z >= -1 && projVec.z <= 1;
      const xPct = (projVec.x * 0.5 + 0.5) * 100;
      const yPct = (-projVec.y * 0.5 + 0.5) * 100;
      const visible = inFront && xPct >= -4 && xPct <= 104 && yPct >= -4 && yPct <= 104;
      projected.push({ id, xPct, yPct, visible });
    }
    return projected;
  }

  public dispose(): void {
    this.opticalPass.dispose();
    this.tactileH.map.dispose();
    this.tactileH.bumpMap.dispose();
    this.tactileV.map.dispose();
    this.tactileV.bumpMap.dispose();
    this.tactileDot.map.dispose();
    this.tactileDot.bumpMap.dispose();
    this.fenceTex.dispose();
    this.oldSidewalkTex?.dispose();
    this.newSidewalkTex?.dispose();
    this.wetRoughnessTex?.dispose();
    this.sidewalkBumpTex?.dispose();
    this.lampGlowMat.map?.dispose();
    this.lampGlowMat.dispose();
    this.lampConeMat.dispose();
    this.groundPoolMat.map?.dispose();
    this.groundPoolMat.dispose();
    this.skyDomeMat?.dispose();
    this.bikeBaySignTex.dispose();
    this.audibleSignTex.dispose();
    this.drizzleGeo.dispose();
    this.drizzleMat.dispose();
    this.renderer.dispose();
  }
}
