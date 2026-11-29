import { ALL_BARRIER_IDS, BARRIER_CATALOG, BarrierId } from '../core/accessibilityFacts';
import { SimulationState } from '../core/simulation';
import { computeEchoAlpha } from '../core/sonar';
import {
  BARRIER_PIN_POSITIONS,
  countFixedBarriers,
  getActiveBlockingObstacles,
  getActiveTactileSegments,
  RAIN_PUDDLE_RECT,
  RemodelState,
  WORLD_CONFIG,
} from '../core/streetMap';

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export interface RenderViewportOptions {
  /** 0 = pitch-black acoustic sonar walk, 0..1 = theatrical dawn light-wipe reveal, 1 = full daylight street */
  revealProgress: number;
  /** Panoramic full-map fit mode (used during Reveal & Remodel screens) */
  panoramic: boolean;
  /** Optional highlighted barrier id in Reveal / Remodel mode */
  selectedBarrierId: BarrierId | null;
  /** Whether remodel interactive pins should pulse */
  remodelMode: boolean;
  /** Walk target ripple when user taps/clicks canvas */
  walkTarget: { x: number; y: number } | null;
}

/**
 * Draw the complete illuminated nocturnal urban survey diorama in world coordinates (1600 x 640).
 * Transitions dynamically from damp midnight slate concrete into warm sandstone granite & lantern glow
 * as barriers are remodeled to 100%!
 */
export function drawDaylightStreetWorld(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  opts: RenderViewportOptions,
): void {
  const { remodel, trafficLight, cars, metrics } = state;
  const fixedCount = countFixedBarriers(remodel);
  const allRemodeled = fixedCount === ALL_BARRIER_IDS.length;

  // 1. Base Backdrop & Sidewalk Surface (Rainy cool slate -> Warm sandstone granite on 4/4 remodel)
  ctx.fillStyle = allRemodeled ? '#121821' : '#0E141F';
  ctx.fillRect(0, 0, WORLD_CONFIG.WIDTH, WORLD_CONFIG.HEIGHT);

  const swGrad = ctx.createLinearGradient(0, WORLD_CONFIG.SIDEWALK_TOP, 0, WORLD_CONFIG.SIDEWALK_BOTTOM);
  if (allRemodeled) {
    swGrad.addColorStop(0, '#363028');
    swGrad.addColorStop(0.5, '#3E372E');
    swGrad.addColorStop(1, '#2F2A24');
  } else {
    swGrad.addColorStop(0, '#222D3E');
    swGrad.addColorStop(0.5, '#273447');
    swGrad.addColorStop(1, '#1E2838');
  }
  ctx.fillStyle = swGrad;
  ctx.fillRect(
    0,
    WORLD_CONFIG.SIDEWALK_TOP,
    WORLD_CONFIG.WIDTH,
    WORLD_CONFIG.SIDEWALK_BOTTOM - WORLD_CONFIG.SIDEWALK_TOP,
  );

  // Subtle architectural paving stone joints (staggered warm sandstone blocks when remodeled)
  ctx.strokeStyle = allRemodeled ? 'rgba(244, 214, 155, 0.085)' : 'rgba(203, 224, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < WORLD_CONFIG.WIDTH; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, WORLD_CONFIG.SIDEWALK_TOP);
    ctx.lineTo(gx, WORLD_CONFIG.SIDEWALK_BOTTOM);
    ctx.stroke();
  }
  for (let gy = WORLD_CONFIG.SIDEWALK_TOP + 40; gy < WORLD_CONFIG.SIDEWALK_BOTTOM; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(WORLD_CONFIG.WIDTH, gy);
    ctx.stroke();
  }

  // Subtle evening rainwater puddle (~95m breather) — dries out when all 4 barriers are remodeled!
  if (!allRemodeled) {
    const pr = RAIN_PUDDLE_RECT;
    const pGrad = ctx.createRadialGradient(
      pr.x + pr.w * 0.5,
      pr.y + pr.h * 0.5,
      4,
      pr.x + pr.w * 0.5,
      pr.y + pr.h * 0.5,
      pr.h * 0.68,
    );
    pGrad.addColorStop(0, 'rgba(60, 211, 224, 0.24)');
    pGrad.addColorStop(0.7, 'rgba(56, 146, 201, 0.14)');
    pGrad.addColorStop(1, 'rgba(56, 146, 201, 0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.ellipse(pr.x + pr.w * 0.5, pr.y + pr.h * 0.5, pr.w * 0.65, pr.h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft animated raindrop ripple
    const ripR = 6 + ((state.timeSec * 14) % 16);
    ctx.strokeStyle = `rgba(125, 229, 240, ${Math.max(0, 0.38 - ripR * 0.018)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(pr.x + pr.w * 0.5, pr.y + pr.h * 0.45, ripR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 2. Upper Building Facades, Lit Warm Shopfront Glows & Labels
  ctx.fillStyle = '#0D131E';
  ctx.fillRect(0, 0, WORLD_CONFIG.CROSSWALK_X, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.fillRect(
    WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W,
    0,
    WORLD_CONFIG.WIDTH - (WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W),
    WORLD_CONFIG.SIDEWALK_TOP,
  );

  const shops = [
    { x: 34, w: 148, label: '小区大门 · 起点', accent: '#3CD3E0', glow: 'rgba(60, 211, 224, 0.12)' },
    { x: 204, w: 162, label: '社区便利店', accent: '#D6BB80', glow: 'rgba(244, 184, 58, 0.11)' },
    { x: 392, w: 162, label: '早点铺 / 报刊亭', accent: '#64748B', glow: 'rgba(148, 163, 184, 0.06)' },
    { x: 580, w: 222, label: '老街行道树 / 电力井', accent: '#94A3B8', glow: 'rgba(148, 163, 184, 0.06)' },
    { x: 994, w: 178, label: '深夜面馆 · 暖光', accent: '#F59E0B', glow: 'rgba(245, 158, 11, 0.22)' },
    { x: 1196, w: 184, label: '社区街角绿带', accent: allRemodeled ? '#38C98A' : '#64748B', glow: allRemodeled ? 'rgba(56, 201, 138, 0.14)' : 'rgba(100, 116, 139, 0.06)' },
    { x: 1406, w: 174, label: '24h 社区药店 · 终点', accent: '#38C98A', glow: 'rgba(56, 201, 138, 0.28)' },
  ];

  for (const s of shops) {
    // Soft doorway light spill onto sidewalk
    const spillGrad = ctx.createLinearGradient(0, WORLD_CONFIG.SIDEWALK_TOP, 0, WORLD_CONFIG.SIDEWALK_TOP + 54);
    spillGrad.addColorStop(0, s.glow);
    spillGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spillGrad;
    ctx.fillRect(s.x, WORLD_CONFIG.SIDEWALK_TOP, s.w, 54);

    // Building rooftop card
    fillRoundedRect(ctx, s.x, 18, s.w, 78, 8);
    ctx.fillStyle = '#151E2E';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 220, 194, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Accent storefront awning strip
    ctx.fillStyle = s.accent;
    ctx.fillRect(s.x + 2, 90, s.w - 4, 5);

    ctx.fillStyle = '#E8EEF5';
    ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(s.label, s.x + 12, 62);
  }

  ctx.strokeStyle = allRemodeled ? 'rgba(214, 187, 128, 0.45)' : '#3B4A62';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.lineTo(WORLD_CONFIG.CROSSWALK_X, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.moveTo(WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.lineTo(WORLD_CONFIG.WIDTH, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.stroke();

  // 3. Main Motor Road (South) & Vertical Crosswalk Intersection
  const roadGrad = ctx.createLinearGradient(0, WORLD_CONFIG.MAIN_ROAD_TOP, 0, WORLD_CONFIG.HEIGHT);
  roadGrad.addColorStop(0, '#0D131E');
  roadGrad.addColorStop(0.5, '#111927');
  roadGrad.addColorStop(1, '#090D16');
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, WORLD_CONFIG.MAIN_ROAD_TOP, WORLD_CONFIG.WIDTH, WORLD_CONFIG.HEIGHT - WORLD_CONFIG.MAIN_ROAD_TOP);
  ctx.fillRect(WORLD_CONFIG.CROSSWALK_X, 0, WORLD_CONFIG.CROSSWALK_W, WORLD_CONFIG.HEIGHT);

  // Curb stone edge with subtle bevel
  ctx.fillStyle = allRemodeled ? '#8C7D65' : '#52627A';
  ctx.fillRect(0, WORLD_CONFIG.SIDEWALK_BOTTOM - 6, WORLD_CONFIG.CROSSWALK_X, 7);
  ctx.fillRect(
    WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W,
    WORLD_CONFIG.SIDEWALK_BOTTOM - 6,
    WORLD_CONFIG.WIDTH - (WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W),
    7,
  );

  // Dashed lane divider on main road
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 184, 58, 0.48)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([24, 18]);
  ctx.beginPath();
  ctx.moveTo(0, 514);
  ctx.lineTo(WORLD_CONFIG.CROSSWALK_X - 12, 514);
  ctx.moveTo(WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W + 12, 514);
  ctx.lineTo(WORLD_CONFIG.WIDTH, 514);
  ctx.stroke();
  ctx.restore();

  // Warm nocturnal streetlamp pools along the curb (brings immediate visual depth!)
  const lampXs = [150, 460, 740, 1050, 1340, 1540];
  for (const lx of lampXs) {
    const lampR = allRemodeled ? 118 : 88;
    const lampGrad = ctx.createRadialGradient(lx, WORLD_CONFIG.SIDEWALK_BOTTOM - 16, 4, lx, WORLD_CONFIG.SIDEWALK_BOTTOM - 16, lampR);
    lampGrad.addColorStop(0, allRemodeled ? 'rgba(248, 198, 92, 0.24)' : 'rgba(244, 184, 58, 0.14)');
    lampGrad.addColorStop(0.55, allRemodeled ? 'rgba(244, 184, 58, 0.08)' : 'rgba(244, 184, 58, 0.04)');
    lampGrad.addColorStop(1, 'rgba(244, 184, 58, 0)');
    ctx.fillStyle = lampGrad;
    ctx.beginPath();
    ctx.arc(lx, WORLD_CONFIG.SIDEWALK_BOTTOM - 16, lampR, 0, Math.PI * 2);
    ctx.fill();

    // Tiny streetlamp head dot
    ctx.fillStyle = allRemodeled ? '#FDE68A' : '#F4B83A';
    ctx.beginPath();
    ctx.arc(lx, WORLD_CONFIG.SIDEWALK_BOTTOM - 12, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Zebra Crossing Stripes + Side Stop Bars
  ctx.fillStyle = allRemodeled ? 'rgba(241, 245, 249, 0.92)' : 'rgba(203, 213, 225, 0.8)';
  for (let zy = WORLD_CONFIG.SIDEWALK_TOP + 20; zy < WORLD_CONFIG.SIDEWALK_BOTTOM - 16; zy += 32) {
    fillRoundedRect(ctx, WORLD_CONFIG.CROSSWALK_X + 14, zy, WORLD_CONFIG.CROSSWALK_W - 28, 15, 3);
    ctx.fill();
  }

  // Traffic Signal Post & Dual Acoustic Crosswalk Pillars when Remodeled
  const tlX = WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W + 10;
  const tlY = WORLD_CONFIG.SIDEWALK_TOP + 20;
  fillRoundedRect(ctx, tlX, tlY, 26, 56, 6);
  ctx.fillStyle = '#0B111C';
  ctx.fill();
  ctx.strokeStyle = remodel['silent-crosswalk'] ? '#38C98A' : '#64748B';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = trafficLight.phase === 'red' ? '#EF5350' : '#3F1D21';
  ctx.beginPath();
  ctx.arc(tlX + 13, tlY + 17, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = trafficLight.phase === 'green' ? '#38C98A' : '#163529';
  ctx.beginPath();
  ctx.arc(tlX + 13, tlY + 39, 6.5, 0, Math.PI * 2);
  ctx.fill();

  if (remodel['silent-crosswalk']) {
    // Dual emerald acoustic speaker pillars flanking zebra crossing
    const acousticPosts = [
      { x: WORLD_CONFIG.CROSSWALK_X - 16, y: 222 },
      { x: WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W + 16, y: 222 },
    ];
    for (const post of acousticPosts) {
      const waveR = 12 + ((state.timeSec * 22) % 24);
      const waveAlpha = Math.max(0, 0.72 - waveR * 0.02);
      ctx.strokeStyle = `rgba(56, 201, 138, ${waveAlpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(post.x, post.y, waveR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(post.x, post.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. GB 50763 Yellow Tactile Paving Tiles (Line stripes + Warning dots!)
  const tactiles = getActiveTactileSegments(remodel);
  for (const seg of tactiles) {
    const r = seg.rect;
    ctx.fillStyle = allRemodeled ? '#F5BE41' : '#EAB030';
    ctx.fillRect(r.x, r.y, r.w, r.h);

    ctx.fillStyle = '#A8740F';
    if (seg.kind === 'line') {
      if (seg.orientation === 'horizontal') {
        for (let ry = r.y + 4; ry < r.y + r.h - 2; ry += 6) {
          ctx.fillRect(r.x + 2, ry, r.w - 4, 2.2);
        }
      } else {
        for (let rx = r.x + 4; rx < r.x + r.w - 2; rx += 6) {
          ctx.fillRect(rx, r.y + 2, 2.2, r.h - 4);
        }
      }
    } else {
      for (let dx = r.x + 6; dx < r.x + r.w - 3; dx += 8) {
        for (let dy = r.y + 6; dy < r.y + r.h - 3; dy += 8) {
          ctx.beginPath();
          ctx.arc(dx, dy, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // 4b. Visibly Renovated Municipal Landmarks on the 2D Map!
  if (remodel['bike-cluster-1']) {
    fillRoundedRect(ctx, 336, 126, 114, 52, 6);
    ctx.fillStyle = 'rgba(56, 201, 138, 0.14)';
    ctx.fill();
    ctx.strokeStyle = '#38C98A';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 5 tidy aligned bicycles parked neatly inside the bay
    const tidyColors = ['#FACC15', '#38BDF8', '#4ADE80', '#FACC15', '#38BDF8'];
    for (let i = 0; i < tidyColors.length; i += 1) {
      const bx = 350 + i * 20;
      ctx.strokeStyle = tidyColors[i];
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(bx, 136);
      ctx.lineTo(bx, 162);
      ctx.stroke();
    }
    ctx.fillStyle = '#A7F3D0';
    ctx.font = '700 10px "PingFang SC", sans-serif';
    ctx.fillText('规范单车停放区', 356, 174);
  }

  if (remodel['construction-fence']) {
    // Warm wooden community benches + amber walkway bollards replacing the fence
    for (const bx of [1232, 1296]) {
      fillRoundedRect(ctx, bx, 136, 46, 18, 4);
      ctx.fillStyle = '#9A6B3F';
      ctx.fill();
      ctx.strokeStyle = '#D6BB80';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    for (const bollardX of [1222, 1272, 1324, 1356]) {
      const bGlow = ctx.createRadialGradient(bollardX, 172, 1, bollardX, 172, 18);
      bGlow.addColorStop(0, 'rgba(244, 184, 58, 0.55)');
      bGlow.addColorStop(1, 'rgba(244, 184, 58, 0)');
      ctx.fillStyle = bGlow;
      ctx.beginPath();
      ctx.arc(bollardX, 172, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(bollardX, 172, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Detailed Street Obstacles
  const obstacles = getActiveBlockingObstacles(remodel);
  for (const obs of obstacles) {
    if (obs.kind === 'wall' || obs.kind === 'curb') continue;
    const r = obs.rect;

    if (obs.kind === 'bikes') {
      fillRoundedRect(ctx, r.x - 4, r.y - 4, r.w + 8, r.h + 8, 8);
      ctx.fillStyle = 'rgba(239, 83, 80, 0.22)';
      ctx.fill();
      ctx.strokeStyle = '#EF5350';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      const bikeColors = ['#FACC15', '#38BDF8', '#4ADE80'];
      for (let b = 0; b < 3; b += 1) {
        const by = r.y + 18 + b * 34;
        ctx.strokeStyle = bikeColors[b];
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(r.x + 8, by + 6);
        ctx.lineTo(r.x + r.w - 8, by - 4);
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(r.x + 12, by + 5, 7, 0, Math.PI * 2);
        ctx.arc(r.x + r.w - 12, by - 3, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (obs.kind === 'pole') {
      if (remodel['dead-end-pole']) {
        // Landscaped timber & green shrub planter around the pole
        fillRoundedRect(ctx, r.x - 4, r.y - 4, r.w + 8, r.h + 8, 6);
        ctx.fillStyle = '#14532D';
        ctx.fill();
        ctx.strokeStyle = '#38C98A';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#475569';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = '#EF5350';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(r.x, r.y, r.w, r.h);
      }
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(r.x + r.w / 2, r.y + r.h / 2, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === 'fence') {
      ctx.fillStyle = '#331A1D';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      ctx.strokeStyle = '#EF5350';
      ctx.lineWidth = 9;
      for (let d = -r.h; d < r.w + r.h; d += 24) {
        ctx.beginPath();
        ctx.moveTo(r.x + d, r.y);
        ctx.lineTo(r.x + d + r.h, r.y + r.h);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    } else if (obs.kind === 'ebike') {
      ctx.fillStyle = 'rgba(239, 83, 80, 0.22)';
      ctx.fillRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(r.x + 6, r.y + 12, r.w - 12, 34);
      ctx.fillRect(r.x + 6, r.y + 56, r.w - 12, 34);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(r.x + 12, r.y + 18, 20, 22);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(r.x + 12, r.y + 62, 20, 22);
      ctx.strokeStyle = '#EF5350';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    } else if (obs.kind === 'cafe') {
      ctx.fillStyle = 'rgba(244, 184, 58, 0.16)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = '#EF5350';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.arc(r.x + 30, r.y + 42, 16, 0, Math.PI * 2);
      ctx.arc(r.x + 72, r.y + 92, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 6. Start Beacon & Goal 24h Pharmacy Warm Emerald Glow
  ctx.fillStyle = 'rgba(60, 211, 224, 0.18)';
  ctx.beginPath();
  ctx.arc(WORLD_CONFIG.START_POS.x, WORLD_CONFIG.START_POS.y, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3CD3E0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(WORLD_CONFIG.START_POS.x, WORLD_CONFIG.START_POS.y, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#E0F9FC';
  ctx.font = '700 11px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('起点', WORLD_CONFIG.START_POS.x, WORLD_CONFIG.START_POS.y + 4);

  const goalGrad = ctx.createRadialGradient(
    WORLD_CONFIG.GOAL_POS.x,
    WORLD_CONFIG.GOAL_POS.y,
    6,
    WORLD_CONFIG.GOAL_POS.x,
    WORLD_CONFIG.GOAL_POS.y,
    56,
  );
  goalGrad.addColorStop(0, 'rgba(56, 201, 138, 0.48)');
  goalGrad.addColorStop(0.55, 'rgba(56, 201, 138, 0.14)');
  goalGrad.addColorStop(1, 'rgba(56, 201, 138, 0)');
  ctx.fillStyle = goalGrad;
  ctx.beginPath();
  ctx.arc(WORLD_CONFIG.GOAL_POS.x, WORLD_CONFIG.GOAL_POS.y, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#38C98A';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(WORLD_CONFIG.GOAL_POS.x, WORLD_CONFIG.GOAL_POS.y, 25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 13px "PingFang SC", sans-serif';
  ctx.fillText('药店', WORLD_CONFIG.GOAL_POS.x, WORLD_CONFIG.GOAL_POS.y + 5);
  ctx.textAlign = 'left';

  // 7. Detailed Top-Down Moving Cars with Headlight Beams & Taillights
  for (const car of cars) {
    const isVert = car.axis === 'vertical';
    const cx = car.x + car.w * 0.5;
    const cy = car.y + car.h * 0.5;

    // Soft headlight cone pointing along travel velocity
    ctx.save();
    if (isVert) {
      const dirY = car.vy >= 0 ? 1 : -1;
      const frontY = dirY > 0 ? car.y + car.h : car.y;
      const beamGrad = ctx.createLinearGradient(cx, frontY, cx, frontY + dirY * 68);
      beamGrad.addColorStop(0, 'rgba(254, 240, 178, 0.36)');
      beamGrad.addColorStop(1, 'rgba(254, 240, 178, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(car.x + 5, frontY);
      ctx.lineTo(car.x + car.w - 5, frontY);
      ctx.lineTo(car.x + car.w + 18, frontY + dirY * 68);
      ctx.lineTo(car.x - 18, frontY + dirY * 68);
      ctx.closePath();
      ctx.fill();
    } else {
      const dirX = car.vx >= 0 ? 1 : -1;
      const frontX = dirX > 0 ? car.x + car.w : car.x;
      const beamGrad = ctx.createLinearGradient(frontX, cy, frontX + dirX * 72, cy);
      beamGrad.addColorStop(0, 'rgba(254, 240, 178, 0.3)');
      beamGrad.addColorStop(1, 'rgba(254, 240, 178, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(frontX, car.y + 4);
      ctx.lineTo(frontX, car.y + car.h - 4);
      ctx.lineTo(frontX + dirX * 72, car.y + car.h + 14);
      ctx.lineTo(frontX + dirX * 72, car.y - 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Rounded car chassis
    fillRoundedRect(ctx, car.x, car.y, car.w, car.h, 7);
    ctx.fillStyle = isVert ? '#B93838' : '#334155';
    ctx.fill();
    ctx.strokeStyle = isVert ? 'rgba(254, 202, 202, 0.55)' : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Tinted cabin roof / windshield
    fillRoundedRect(ctx, car.x + 6, car.y + 8, car.w - 12, car.h - 16, 4);
    ctx.fillStyle = '#0B1220';
    ctx.fill();

    // Subtle taillights + bright front lamps
    if (isVert) {
      const frontY = car.vy >= 0 ? car.y + car.h - 3 : car.y + 1;
      const rearY = car.vy >= 0 ? car.y + 1 : car.y + car.h - 3;
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(car.x + 5, frontY, 6, 2.5);
      ctx.fillRect(car.x + car.w - 11, frontY, 6, 2.5);
      ctx.fillStyle = '#FF5A5F';
      ctx.fillRect(car.x + 6, rearY, 6, 2.5);
      ctx.fillRect(car.x + car.w - 12, rearY, 6, 2.5);
    } else {
      const frontX = car.vx >= 0 ? car.x + car.w - 3 : car.x + 1;
      const rearX = car.vx >= 0 ? car.x + 1 : car.x + car.w - 3;
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(frontX, car.y + 4, 2.5, 5);
      ctx.fillRect(frontX, car.y + car.h - 9, 2.5, 5);
      ctx.fillStyle = '#FF5A5F';
      ctx.fillRect(rearX, car.y + 5, 2.5, 5);
      ctx.fillRect(rearX, car.y + car.h - 10, 2.5, 5);
    }
  }

  // 8. Sighted Reference L-Path vs Luminous Player Walk Trail!
  if (opts.revealProgress > 0.15) {
    // Sighted person's clean straight avenue + 90-degree left turn into Pharmacy
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 224, 200, 0.38)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(WORLD_CONFIG.START_POS.x, WORLD_CONFIG.START_POS.y);
    ctx.lineTo(WORLD_CONFIG.GOAL_POS.x, WORLD_CONFIG.START_POS.y);
    ctx.lineTo(WORLD_CONFIG.GOAL_POS.x, WORLD_CONFIG.GOAL_POS.y);
    ctx.stroke();
    ctx.restore();

    // Actual player trail with soft luminous bloom + crisp core
    if (metrics.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < metrics.trail.length; i += 1) {
        const prev = metrics.trail[i - 1];
        const curr = metrics.trail[i];
        ctx.strokeStyle = curr.onTactile ? 'rgba(60, 211, 224, 0.24)' : 'rgba(239, 83, 80, 0.28)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();

        ctx.strokeStyle = curr.onTactile ? '#3CD3E0' : '#FF6B6B';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Bump X markers along trail
    for (const bump of metrics.bumps) {
      ctx.fillStyle = 'rgba(239, 83, 80, 0.3)';
      ctx.beginPath();
      ctx.arc(bump.x, bump.y, 13, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#EF5350';
      ctx.beginPath();
      ctx.arc(bump.x, bump.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }

  // 8b. Architectural Bottom Distance Scale Ruler (0m — 300m)
  if (opts.panoramic) {
    const rulerY = 612;
    ctx.save();
    ctx.strokeStyle = 'rgba(214, 187, 128, 0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(WORLD_CONFIG.START_POS.x, rulerY);
    ctx.lineTo(WORLD_CONFIG.GOAL_POS.x, rulerY);
    ctx.stroke();

    const marks = [0, 60, 120, 170, 250, 300];
    ctx.font = '600 11px ui-monospace, "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const m of marks) {
      const mx = WORLD_CONFIG.START_POS.x + m * WORLD_CONFIG.PIXELS_PER_METER;
      ctx.strokeStyle = 'rgba(214, 187, 128, 0.55)';
      ctx.beginPath();
      ctx.moveTo(mx, rulerY - 5);
      ctx.lineTo(mx, rulerY + 5);
      ctx.stroke();
      ctx.fillStyle = m === 0 || m === 300 ? '#F4DFB0' : 'rgba(203, 213, 225, 0.72)';
      ctx.fillText(`${m}m`, mx, rulerY + 18);
    }
    ctx.restore();
  }

  // 9. Interactive Barrier Pins in Reveal / Remodel mode
  if (opts.panoramic) {
    ALL_BARRIER_IDS.forEach((id, idx) => {
      const pos = BARRIER_PIN_POSITIONS[id];
      const fixed = remodel[id];
      const selected = opts.selectedBarrierId === id;
      const hit = metrics.uniqueBarrierIdsHit.includes(id);

      const pulse = opts.remodelMode && !fixed ? 4 * Math.sin(state.timeSec * 5 + idx) : 0;

      // Soft outer glow halo
      const haloColor = fixed
        ? 'rgba(56, 201, 138, 0.2)'
        : selected
          ? 'rgba(60, 211, 224, 0.28)'
          : 'rgba(239, 83, 80, 0.22)';
      ctx.fillStyle = haloColor;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 28 + pulse, 0, Math.PI * 2);
      ctx.fill();

      // Halo ring
      ctx.strokeStyle = fixed ? '#38C98A' : selected ? '#3CD3E0' : '#EF5350';
      ctx.lineWidth = selected ? 3 : 1.8;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 22 + pulse * 0.7, 0, Math.PI * 2);
      ctx.stroke();

      // Pin badge
      ctx.fillStyle = fixed ? '#0F3D29' : hit ? '#7F1D1D' : '#182234';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = fixed ? '#38C98A' : selected ? '#3CD3E0' : '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 13px ui-monospace, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fixed ? '✓' : `${idx + 1}`, pos.x, pos.y + 5);

      // Rounded pill tag above pin
      const shortTag = BARRIER_CATALOG[id].shortTag;
      ctx.font = '700 12px "PingFang SC", sans-serif';
      const tw = ctx.measureText(shortTag).width + 20;
      const py = pos.y - 46;
      fillRoundedRect(ctx, pos.x - tw / 2, py, tw, 24, 12);
      ctx.fillStyle = fixed ? 'rgba(13, 52, 36, 0.94)' : 'rgba(8, 13, 24, 0.92)';
      ctx.fill();
      ctx.strokeStyle = fixed ? '#38C98A' : selected ? '#3CD3E0' : 'rgba(239, 83, 80, 0.85)';
      ctx.lineWidth = selected ? 2 : 1.3;
      ctx.stroke();
      ctx.fillStyle = fixed ? '#D1FAE5' : '#F8FAFC';
      ctx.fillText(shortTag, pos.x, py + 16);
      ctx.textAlign = 'left';
    });
  }
}

/**
 * Draw the pitch-black acoustic sonar world (Act I & Remodeled Re-walk).
 */
function drawDarkSonarWorld(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  opts: RenderViewportOptions,
): void {
  const { player, waves, echoes, juice, timeSec, remodel } = state;

  ctx.fillStyle = '#03060C';
  ctx.fillRect(0, 0, WORLD_CONFIG.WIDTH, WORLD_CONFIG.HEIGHT);

  // 1. Subtle underfoot tactile awareness ring (you can always feel the 4mm ridges directly beneath your shoes!)
  const footGlowColor =
    player.surface === 'tactile-line' || player.surface === 'tactile-dot'
      ? 'rgba(244, 184, 58, 0.24)'
      : player.surface === 'crosswalk'
        ? 'rgba(60, 211, 224, 0.2)'
        : 'rgba(148, 163, 184, 0.1)';
  const footGrad = ctx.createRadialGradient(player.x, player.y, 4, player.x, player.y, 56);
  footGrad.addColorStop(0, footGlowColor);
  footGrad.addColorStop(1, 'rgba(3, 6, 12, 0)');
  ctx.fillStyle = footGrad;
  ctx.beginPath();
  ctx.arc(player.x, player.y, 56, 0, Math.PI * 2);
  ctx.fill();

  // Draw crisp tiny underfoot GB 50763 tactile hint right beneath shoes when standing on tactile paving
  if (player.surface === 'tactile-line' || player.surface === 'tactile-dot') {
    ctx.fillStyle = 'rgba(244, 184, 58, 0.45)';
    if (player.surface === 'tactile-line') {
      for (let dy = -10; dy <= 10; dy += 6) {
        ctx.fillRect(player.x - 16, player.y + dy, 32, 2);
      }
    } else {
      for (let dx = -10; dx <= 10; dx += 7) {
        for (let dy = -10; dy <= 10; dy += 7) {
          ctx.beginPath();
          ctx.arc(player.x + dx, player.y + dy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // 2. Tap-to-walk target subtle ripple
  if (opts.walkTarget) {
    const pulseR = 10 + ((timeSec * 28) % 16);
    ctx.strokeStyle = 'rgba(60, 211, 224, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(opts.walkTarget.x, opts.walkTarget.y, pulseR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Expanding Sonar Wave Rings (layered acoustic glow!)
  for (const w of waves) {
    const progress = Math.min(1, w.radius / Math.max(1, w.maxRadius));
    const alpha = Math.pow(1 - progress, 1.35) * (w.isManual ? 0.85 : 0.48);
    if (alpha <= 0.01) continue;

    const strokeRgb =
      w.colorKind === 'hazard'
        ? '239, 83, 80'
        : w.colorKind === 'clear'
          ? '56, 201, 138'
          : '60, 211, 224';

    // Outer bloom ring
    ctx.strokeStyle = `rgba(${strokeRgb}, ${alpha * 0.28})`;
    ctx.lineWidth = w.isManual ? 8 : 4;
    ctx.beginPath();
    ctx.arc(w.originX, w.originY, w.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp leading wavefront
    ctx.strokeStyle = `rgba(${strokeRgb}, ${alpha})`;
    ctx.lineWidth = w.isManual ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.arc(w.originX, w.originY, w.radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4. Illuminated Acoustic Echo Points (the signature visual spectacle!)
  for (const echo of echoes) {
    const alpha = computeEchoAlpha(echo, timeSec, 430);
    if (alpha <= 0.02) continue;

    if (echo.kind === 'tactile-line') {
      ctx.fillStyle = `rgba(244, 184, 58, ${alpha * 0.92})`;
      ctx.fillRect(echo.x - 5, echo.y - 1.5, 10, 3);
    } else if (echo.kind === 'tactile-dot') {
      ctx.fillStyle = `rgba(244, 184, 58, ${alpha})`;
      ctx.beginPath();
      ctx.arc(echo.x, echo.y, echo.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (echo.kind === 'hazard' || echo.kind === 'car') {
      // Glowing danger coral halo + sharp diamond spark (shape + color dual encoding!)
      ctx.fillStyle = `rgba(239, 83, 80, ${alpha * 0.28})`;
      ctx.beginPath();
      ctx.arc(echo.x, echo.y, echo.size * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 122, 118, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(echo.x, echo.y - echo.size * 1.25);
      ctx.lineTo(echo.x + echo.size * 1.25, echo.y);
      ctx.lineTo(echo.x, echo.y + echo.size * 1.25);
      ctx.lineTo(echo.x - echo.size * 1.25, echo.y);
      ctx.closePath();
      ctx.fill();
    } else if (echo.kind === 'goal') {
      ctx.fillStyle = `rgba(56, 201, 138, ${alpha})`;
      ctx.beginPath();
      ctx.arc(echo.x, echo.y, echo.size * 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (echo.kind === 'crosswalk') {
      const cwColor = remodel['silent-crosswalk'] && state.trafficLight.phase === 'green'
        ? `rgba(56, 201, 138, ${alpha * 0.85})`
        : `rgba(232, 238, 245, ${alpha * 0.65})`;
      ctx.fillStyle = cwColor;
      ctx.fillRect(echo.x - 8, echo.y - 2, 16, 4);
    } else {
      // Wall / curb cyan silhouette
      ctx.fillStyle = `rgba(60, 211, 224, ${alpha * 0.65})`;
      ctx.beginPath();
      ctx.arc(echo.x, echo.y, echo.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Game-Feel Spark Particles
  for (const p of juice.particles) {
    const a = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 6. Player & Sweeping White Cane
  const sweepAngle = player.angle + Math.sin(player.caneSweepPhase) * 0.34;
  const caneLen = 30;
  const tipX = player.x + Math.cos(sweepAngle) * caneLen;
  const tipY = player.y + Math.sin(sweepAngle) * caneLen;

  // Cane glow shaft
  ctx.strokeStyle = '#E8EEF5';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  // Cane reflective red band + luminous white tip
  ctx.fillStyle = '#EF5350';
  ctx.beginPath();
  ctx.arc(
    player.x + Math.cos(sweepAngle) * (caneLen * 0.72),
    player.y + Math.sin(sweepAngle) * (caneLen * 0.72),
    2.4,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  ctx.fillStyle = '#3CD3E0';
  ctx.beginPath();
  ctx.arc(tipX, tipY, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Player body ring
  ctx.fillStyle = '#03060C';
  ctx.beginPath();
  ctx.arc(player.x, player.y, WORLD_CONFIG.PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#E8EEF5';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Subtle Pharmacy distant acoustic compass pulse (always gives subtle rightward spatial anchor)
  const goalPulse = 0.25 + 0.2 * Math.sin(timeSec * 3.2);
  ctx.strokeStyle = `rgba(56, 201, 138, ${goalPulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(WORLD_CONFIG.GOAL_POS.x, WORLD_CONFIG.GOAL_POS.y, 18 + (timeSec * 22) % 28, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * Compute camera transform (scale & pan) for either active walking or panoramic full-block reveal.
 */
export function computeCanvasTransform(
  canvasWidth: number,
  canvasHeight: number,
  playerX: number,
  panoramic: boolean,
): { scale: number; offsetX: number; offsetY: number } {
  if (panoramic) {
    const scale = Math.min(
      canvasWidth / WORLD_CONFIG.WIDTH,
      canvasHeight / WORLD_CONFIG.HEIGHT,
    );
    const offsetX = (canvasWidth - WORLD_CONFIG.WIDTH * scale) / 2;
    const offsetY = (canvasHeight - WORLD_CONFIG.HEIGHT * scale) / 2;
    return { scale, offsetX, offsetY };
  }

  // Active sonar walk: vertical fit to world height, horizontal smooth camera follow centered slightly ahead of player
  const scale = Math.max(canvasHeight / WORLD_CONFIG.HEIGHT, canvasWidth / 960);
  const viewWorldW = canvasWidth / scale;
  const targetCamX = playerX - viewWorldW * 0.36;
  const clampedCamX = Math.max(
    0,
    Math.min(Math.max(0, WORLD_CONFIG.WIDTH - viewWorldW), targetCamX),
  );
  const offsetX = -clampedCamX * scale;
  const offsetY = (canvasHeight - WORLD_CONFIG.HEIGHT * scale) / 2;
  return { scale, offsetX, offsetY };
}

/**
 * Convert client/canvas pixel point into world coordinates using exact inverse camera transform.
 */
export function canvasPointToWorld(
  canvasX: number,
  canvasY: number,
  canvasWidth: number,
  canvasHeight: number,
  playerX: number,
  panoramic: boolean,
): { x: number; y: number } {
  const { scale, offsetX, offsetY } = computeCanvasTransform(
    canvasWidth,
    canvasHeight,
    playerX,
    panoramic,
  );
  return {
    x: (canvasX - offsetX) / scale,
    y: (canvasY - offsetY) / scale,
  };
}

/**
 * Hit-test panoramic barrier pins for direct canvas clicking during Reveal / Remodel.
 */
export function hitTestBarrierPin(
  worldX: number,
  worldY: number,
  _remodel: RemodelState,
  hitRadius = 38,
): BarrierId | null {
  let closest: BarrierId | null = null;
  let minD = hitRadius;
  for (const id of ALL_BARRIER_IDS) {
    const p = BARRIER_PIN_POSITIONS[id];
    const d = Math.hypot(worldX - p.x, worldY - p.y);
    if (d <= minD) {
      minD = d;
      closest = id;
    }
  }
  return closest;
}

/**
 * Master 60fps Canvas Render function.
 */
export function renderEchoWalkFrame(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  state: SimulationState,
  opts: RenderViewportOptions,
): void {
  ctx.save();
  ctx.fillStyle = '#03060C';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  const { scale, offsetX, offsetY } = computeCanvasTransform(
    canvasWidth,
    canvasHeight,
    state.player.x,
    opts.panoramic,
  );

  // Apply trauma camera shake ONLY in active walk mode (never corrupts physics!)
  const shakeX = opts.panoramic ? 0 : state.juice.shakeOffsetX;
  const shakeY = opts.panoramic ? 0 : state.juice.shakeOffsetY;

  if (opts.revealProgress <= 0.001) {
    ctx.save();
    ctx.translate(offsetX + shakeX, offsetY + shakeY);
    ctx.scale(scale, scale);
    drawDarkSonarWorld(ctx, state, opts);
    ctx.restore();
  } else if (opts.revealProgress >= 0.999) {
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    drawDaylightStreetWorld(ctx, state, opts);
    ctx.restore();
  } else {
    // Theatrical Dawn Light-Sweep Wipe: Left of wipeX = Full Daylight Reveal, Right = Pitch-Black Sonar!
    const wipeX = canvasWidth * opts.revealProgress;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, wipeX, canvasHeight);
    ctx.clip();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    drawDaylightStreetWorld(ctx, state, opts);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(wipeX, 0, canvasWidth - wipeX, canvasHeight);
    ctx.clip();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    drawDarkSonarWorld(ctx, state, opts);
    ctx.restore();

    // Glowing Dawn Curtain Beam
    const beamGrad = ctx.createLinearGradient(wipeX - 36, 0, wipeX + 18, 0);
    beamGrad.addColorStop(0, 'rgba(60, 211, 224, 0)');
    beamGrad.addColorStop(0.75, 'rgba(244, 184, 58, 0.55)');
    beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(wipeX - 36, 0, 54, canvasHeight);
  }

  // Soft WCAG-safe coral impact vignette tint during obstacle collisions
  if (!opts.panoramic && state.juice.impactTintAlpha > 0.01) {
    const tint = Math.min(0.32, state.juice.impactTintAlpha);
    ctx.fillStyle = `rgba(239, 83, 80, ${tint})`;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }

  ctx.restore();
}
