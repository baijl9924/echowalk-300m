import { ALL_BARRIER_IDS, BARRIER_CATALOG, BarrierId } from '../core/accessibilityFacts';
import { SimulationState } from '../core/simulation';
import { computeEchoAlpha } from '../core/sonar';
import {
  BARRIER_PIN_POSITIONS,
  getActiveBlockingObstacles,
  getActiveTactileSegments,
  RemodelState,
  WORLD_CONFIG,
} from '../core/streetMap';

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
 * Draw the complete vibrant daylight street map in world coordinates (1600 x 640).
 * Used behind the dawn light-wipe curtain on Reveal and interactively during Remodel!
 */
export function drawDaylightStreetWorld(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  opts: RenderViewportOptions,
): void {
  const { remodel, trafficLight, cars, metrics } = state;

  // 1. Base Sidewalk Concrete
  ctx.fillStyle = '#1E2736';
  ctx.fillRect(0, 0, WORLD_CONFIG.WIDTH, WORLD_CONFIG.HEIGHT);

  ctx.fillStyle = '#2B3648';
  ctx.fillRect(0, WORLD_CONFIG.SIDEWALK_TOP, WORLD_CONFIG.WIDTH, WORLD_CONFIG.SIDEWALK_BOTTOM - WORLD_CONFIG.SIDEWALK_TOP);

  // Subtle paving stone joints on sidewalk
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < WORLD_CONFIG.WIDTH; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, WORLD_CONFIG.SIDEWALK_TOP);
    ctx.lineTo(gx, WORLD_CONFIG.SIDEWALK_BOTTOM);
    ctx.stroke();
  }

  // 2. Upper Shopfronts Block & Labels
  ctx.fillStyle = '#141B27';
  ctx.fillRect(0, 0, WORLD_CONFIG.CROSSWALK_X, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.fillRect(
    WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W,
    0,
    WORLD_CONFIG.WIDTH - (WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W),
    WORLD_CONFIG.SIDEWALK_TOP,
  );
  ctx.strokeStyle = '#3B4A62';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.lineTo(WORLD_CONFIG.CROSSWALK_X, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.moveTo(WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.lineTo(WORLD_CONFIG.WIDTH, WORLD_CONFIG.SIDEWALK_TOP);
  ctx.stroke();

  const shops = [
    { x: 54, w: 140, label: '小区大门 · 起点', accent: '#3CD3E0' },
    { x: 240, w: 180, label: '社区便利店', accent: '#64748B' },
    { x: 460, w: 170, label: '早餐铺 / 报刊亭', accent: '#64748B' },
    { x: 660, w: 140, label: '市政管网施工段', accent: '#EF5350' },
    { x: 1005, w: 165, label: '临街餐饮商铺', accent: '#64748B' },
    { x: 1190, w: 150, label: '街角咖啡外摆', accent: '#F4B83A' },
    { x: 1410, w: 150, label: '24h 社区药店 · 终点', accent: '#38C98A' },
  ];
  for (const s of shops) {
    ctx.fillStyle = '#1D2738';
    ctx.fillRect(s.x, 18, s.w, 76);
    ctx.fillStyle = s.accent;
    ctx.fillRect(s.x, 88, s.w, 6);
    ctx.fillStyle = '#E8EEF5';
    ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(s.label, s.x + 12, 62);
  }

  // 3. Main Motor Road (South) & Vertical Crosswalk Intersection
  ctx.fillStyle = '#111824';
  ctx.fillRect(0, WORLD_CONFIG.MAIN_ROAD_TOP, WORLD_CONFIG.WIDTH, WORLD_CONFIG.HEIGHT - WORLD_CONFIG.MAIN_ROAD_TOP);
  ctx.fillRect(WORLD_CONFIG.CROSSWALK_X, 0, WORLD_CONFIG.CROSSWALK_W, WORLD_CONFIG.HEIGHT);

  // Curb stone edge
  ctx.fillStyle = '#53627A';
  ctx.fillRect(0, WORLD_CONFIG.SIDEWALK_BOTTOM - 6, WORLD_CONFIG.CROSSWALK_X, 8);
  ctx.fillRect(
    WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W,
    WORLD_CONFIG.SIDEWALK_BOTTOM - 6,
    WORLD_CONFIG.WIDTH - (WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W),
    8,
  );

  // Dashed lane lines on main road
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 184, 58, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([24, 18]);
  ctx.beginPath();
  ctx.moveTo(0, 514);
  ctx.lineTo(WORLD_CONFIG.CROSSWALK_X - 10, 514);
  ctx.moveTo(WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W + 10, 514);
  ctx.lineTo(WORLD_CONFIG.WIDTH, 514);
  ctx.stroke();
  ctx.restore();

  // Zebra Crossing Stripes
  ctx.fillStyle = '#CBD5E1';
  for (let zy = WORLD_CONFIG.SIDEWALK_TOP + 20; zy < WORLD_CONFIG.SIDEWALK_BOTTOM - 16; zy += 32) {
    ctx.fillRect(WORLD_CONFIG.CROSSWALK_X + 14, zy, WORLD_CONFIG.CROSSWALK_W - 28, 16);
  }

  // Traffic Signal Post & Status
  const tlX = WORLD_CONFIG.CROSSWALK_X + WORLD_CONFIG.CROSSWALK_W + 10;
  const tlY = WORLD_CONFIG.SIDEWALK_TOP + 22;
  ctx.fillStyle = '#0B111C';
  ctx.fillRect(tlX, tlY, 26, 56);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tlX, tlY, 26, 56);
  ctx.fillStyle = trafficLight.phase === 'red' ? '#EF5350' : '#3F1D21';
  ctx.beginPath();
  ctx.arc(tlX + 13, tlY + 17, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = trafficLight.phase === 'green' ? '#38C98A' : '#163529';
  ctx.beginPath();
  ctx.arc(tlX + 13, tlY + 39, 7, 0, Math.PI * 2);
  ctx.fill();

  if (remodel['silent-crosswalk']) {
    // Audible speaker beacon badge!
    ctx.strokeStyle = '#38C98A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tlX + 13, tlY + 39, 16 + (Math.sin(state.timeSec * 5) + 1) * 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4. GB 50763 Yellow Tactile Paving Tiles (Line stripes + Warning dots!)
  const tactiles = getActiveTactileSegments(remodel);
  for (const seg of tactiles) {
    const r = seg.rect;
    ctx.fillStyle = '#F4B83A';
    ctx.fillRect(r.x, r.y, r.w, r.h);

    ctx.fillStyle = '#B88214';
    if (seg.kind === 'line') {
      if (seg.orientation === 'horizontal') {
        for (let ry = r.y + 4; ry < r.y + r.h - 2; ry += 6) {
          ctx.fillRect(r.x + 2, ry, r.w - 4, 2.5);
        }
      } else {
        for (let rx = r.x + 4; rx < r.x + r.w - 2; rx += 6) {
          ctx.fillRect(rx, r.y + 2, 2.5, r.h - 4);
        }
      }
    } else {
      // Warning dot bumps
      for (let dx = r.x + 6; dx < r.x + r.w - 3; dx += 8) {
        for (let dy = r.y + 6; dy < r.y + r.h - 3; dy += 8) {
          ctx.beginPath();
          ctx.arc(dx, dy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Remodeled neatly parked bike bay markers (visible when bikes are moved out of tactile path!)
  if (remodel['bike-cluster-1']) {
    ctx.strokeStyle = '#38C98A';
    ctx.lineWidth = 2;
    ctx.strokeRect(272, 126, 92, 48);
    ctx.fillStyle = '#38C98A';
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.fillText('规范单车框', 289, 154);
  }
  if (remodel['bike-cluster-2']) {
    ctx.strokeStyle = '#38C98A';
    ctx.lineWidth = 2;
    ctx.strokeRect(1352, 126, 86, 48);
    ctx.fillStyle = '#38C98A';
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.fillText('规范停车框', 1367, 154);
  }

  // 5. Detailed Street Obstacles
  const obstacles = getActiveBlockingObstacles(remodel);
  for (const obs of obstacles) {
    if (obs.kind === 'wall' || obs.kind === 'curb') continue;
    const r = obs.rect;

    if (obs.kind === 'bikes') {
      // Cluster of tangled shared bikes (yellow/blue/green frames blocking blind path!)
      ctx.fillStyle = 'rgba(239, 83, 80, 0.22)';
      ctx.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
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
        // Wheels
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(r.x + 12, by + 5, 7, 0, Math.PI * 2);
        ctx.arc(r.x + r.w - 12, by - 3, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (obs.kind === 'pole') {
      // Concrete utility pole + square tree pit
      ctx.fillStyle = '#475569';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = remodel['dead-end-pole'] ? '#38C98A' : '#EF5350';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(r.x + r.w / 2, r.y + r.h / 2, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === 'fence') {
      // Red/white hazard striped construction barrier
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
      // Yellow delivery boxes!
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
      // Round outdoor tables
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.arc(r.x + 30, r.y + 42, 16, 0, Math.PI * 2);
      ctx.arc(r.x + 72, r.y + 92, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 6. Goal Pharmacy Door Glow
  ctx.fillStyle = 'rgba(56, 201, 138, 0.22)';
  ctx.beginPath();
  ctx.arc(WORLD_CONFIG.GOAL_POS.x, WORLD_CONFIG.GOAL_POS.y, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#38C98A';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(WORLD_CONFIG.GOAL_POS.x, WORLD_CONFIG.GOAL_POS.y, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 14px "PingFang SC", sans-serif';
  ctx.fillText('药店', WORLD_CONFIG.GOAL_POS.x - 14, WORLD_CONFIG.GOAL_POS.y + 5);

  // 7. Moving Cars
  for (const car of cars) {
    ctx.fillStyle = car.axis === 'vertical' ? '#EF5350' : '#94A3B8';
    ctx.fillRect(car.x, car.y, car.w, car.h);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(car.x + 6, car.y + 6, car.w - 12, car.h - 12);
  }

  // 8. Reference Sighted Shortest Line vs Player's Actual Walk Trail!
  if (opts.revealProgress > 0.15) {
    // Sighted person's straight dashed 300m line
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 238, 245, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(WORLD_CONFIG.START_POS.x, WORLD_CONFIG.START_POS.y);
    ctx.lineTo(WORLD_CONFIG.GOAL_POS.x, WORLD_CONFIG.GOAL_POS.y);
    ctx.stroke();
    ctx.restore();

    // Actual player trail (Cyan on tactile paving, Coral when forced off!)
    if (metrics.trail.length > 1) {
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < metrics.trail.length; i += 1) {
        const prev = metrics.trail[i - 1];
        const curr = metrics.trail[i];
        ctx.strokeStyle = curr.onTactile ? '#3CD3E0' : '#EF5350';
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
      }
    }

    // Bump X markers along trail
    for (const bump of metrics.bumps) {
      ctx.fillStyle = '#EF5350';
      ctx.beginPath();
      ctx.arc(bump.x, bump.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // 9. Interactive Barrier Pins in Reveal / Remodel mode
  if (opts.panoramic) {
    ALL_BARRIER_IDS.forEach((id, idx) => {
      const pos = BARRIER_PIN_POSITIONS[id];
      const fixed = remodel[id];
      const selected = opts.selectedBarrierId === id;
      const hit = metrics.uniqueBarrierIdsHit.includes(id);

      const pulse = opts.remodelMode && !fixed ? 4 * Math.sin(state.timeSec * 5 + idx) : 0;

      // Halo ring
      ctx.strokeStyle = fixed ? '#38C98A' : selected ? '#3CD3E0' : '#EF5350';
      ctx.lineWidth = selected ? 3.5 : 2;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 24 + pulse, 0, Math.PI * 2);
      ctx.stroke();

      // Pin badge
      ctx.fillStyle = fixed ? '#14532D' : hit ? '#7F1D1D' : '#1E293B';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = fixed ? '#38C98A' : '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 13px ui-monospace, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fixed ? '✓' : `${idx + 1}`, pos.x, pos.y + 5);

      // Compact pill tag above pin
      const shortTag = BARRIER_CATALOG[id].shortTag;
      ctx.font = '700 12px "PingFang SC", sans-serif';
      const tw = ctx.measureText(shortTag).width + 16;
      const py = pos.y - 42;
      ctx.fillStyle = fixed ? 'rgba(20, 83, 45, 0.92)' : 'rgba(3, 6, 12, 0.88)';
      ctx.fillRect(pos.x - tw / 2, py, tw, 22);
      ctx.strokeStyle = fixed ? '#38C98A' : selected ? '#3CD3E0' : 'rgba(239, 83, 80, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pos.x - tw / 2, py, tw, 22);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(shortTag, pos.x, py + 15);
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
