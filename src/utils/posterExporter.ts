import qrcode from 'qrcode-generator';
import { drawDaylightStreetWorld } from '../canvas/streetRenderer';
import {
  BARRIER_CATALOG,
  BarrierId,
  HONEST_BOUNDARIES,
  LAW_ARTICLES,
  OFFICIAL_STATS,
} from '../core/accessibilityFacts';
import { WalkReport } from '../core/reportBuilder';
import { SimulationState } from '../core/simulation';
import { WORLD_CONFIG } from '../core/streetMap';
import { BLIND_ETIQUETTE_TIPS } from '../core/visionModes';

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxLines: number,
): number {
  let line = '';
  let curY = y;
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    const test = line + text[i];
    if (ctx.measureText(test).width > maxW && line.length > 0) {
      count += 1;
      if (count >= maxLines) {
        ctx.fillText(`${line.slice(0, -1)}…`, x, curY);
        return curY + lineH;
      }
      ctx.fillText(line, x, curY);
      line = text[i];
      curY += lineH;
    } else {
      line = test;
    }
  }
  if (line.length > 0) {
    ctx.fillText(line, x, curY);
    curY += lineH;
  }
  return curY;
}

/**
 * Render a high-DPI shareable PNG poster of the user's ACTUAL 300m dark-walk trajectory,
 * real detour ratio, bumped barriers, and 《无障碍环境建设法》 advocacy.
 */
export function renderTrajectoryPosterPng(state: SimulationState, report: WalkReport): string {
  const W = 1280;
  const H = 860;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Dark void backdrop
  ctx.fillStyle = '#03060C';
  ctx.fillRect(0, 0, W, H);

  // Tactile yellow top bar
  ctx.fillStyle = '#F4B83A';
  ctx.fillRect(0, 0, W, 6);

  // Header copy
  ctx.fillStyle = '#E8EEF5';
  ctx.font = '800 32px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('盲杖声呐：看不见的 300 米 · 真实行走轨迹战报', 44, 58);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 16px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(
    `全国约 ${OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_LABEL} 视障者 · 每一处占道共享单车与断头盲道，都是黑暗里的一道墙`,
    44,
    88,
  );

  // Headline verdict pill
  ctx.fillStyle = report.isRemodeledRun && report.totalBumps === 0 ? '#14532D' : '#451218';
  ctx.fillRect(44, 108, W - 88, 54);
  ctx.strokeStyle = report.isRemodeledRun && report.totalBumps === 0 ? '#38C98A' : '#EF5350';
  ctx.lineWidth = 2;
  ctx.strokeRect(44, 108, W - 88, 54);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(report.headline, 66, 142);

  // Full Panoramic Revealed Map Canvas embedded cleanly
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = WORLD_CONFIG.WIDTH;
  mapCanvas.height = WORLD_CONFIG.HEIGHT;
  const mctx = mapCanvas.getContext('2d');
  if (mctx) {
    drawDaylightStreetWorld(mctx, state, {
      revealProgress: 1,
      panoramic: true,
      selectedBarrierId: null,
      remodelMode: false,
      walkTarget: null,
    });
  }

  const mapX = 44;
  const mapY = 182;
  const mapW = W - 88;
  const mapH = Math.round((mapW / WORLD_CONFIG.WIDTH) * WORLD_CONFIG.HEIGHT); // ~476px
  ctx.drawImage(mapCanvas, mapX, mapY, mapW, mapH);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(mapX, mapY, mapW, mapH);

  // 4 Real Measured Metrics Strip
  const statY = mapY + mapH + 22;
  const statW = (W - 88 - 36) / 4;
  const stats = [
    {
      k: '实际摸索距离（直线 300m）',
      v: `${report.actualMeters} m (${report.detourRatio}×)`,
      c: '#3CD3E0',
    },
    {
      k: '黑暗中真实碰撞障碍',
      v: `${report.totalBumps} 次`,
      c: report.totalBumps > 0 ? '#EF5350' : '#38C98A',
    },
    {
      k: '被迫脱离盲道比例',
      v: `${report.offTactilePercent}%`,
      c: '#F4B83A',
    },
    {
      k: '盲杖声呐探路 / 连通度',
      v: `${report.sonarTaps} 次 · ${report.connectivityPercent}%`,
      c: '#38C98A',
    },
  ];

  stats.forEach((st, i) => {
    const sx = 44 + i * (statW + 12);
    ctx.fillStyle = '#0D1524';
    ctx.fillRect(sx, statY, statW, 82);
    ctx.strokeStyle = '#1E293B';
    ctx.strokeRect(sx, statY, statW, 82);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 13px "PingFang SC", sans-serif';
    ctx.fillText(st.k, sx + 16, statY + 28);
    ctx.fillStyle = st.c;
    ctx.font = '800 22px ui-monospace, "PingFang SC", sans-serif';
    ctx.fillText(st.v, sx + 16, statY + 62);
  });

  // Footer with law & honest disclaimer
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 13px "PingFang SC", sans-serif';
  ctx.fillText(
    `法规依据：${LAW_ARTICLES.LAW_ART_23.title}、${LAW_ARTICLES.LAW_ART_28.title} · GB 50763-2012`,
    44,
    H - 44,
  );
  ctx.fillStyle = '#64748B';
  ctx.font = '400 12px "PingFang SC", sans-serif';
  ctx.fillText(HONEST_BOUNDARIES.NOT_NAVIGATION, 44, H - 20);

  return canvas.toDataURL('image/png');
}

/**
 * Render a clean downloadable 12345 Civic Accessibility Feedback Card PNG.
 */
export function render12345CardPng(params: {
  cityOrDistrict: string;
  streetLocation: string;
  barrierId: BarrierId;
  feedbackText: string;
}): string {
  const W = 900;
  const H = 620;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const meta = BARRIER_CATALOG[params.barrierId];

  ctx.fillStyle = '#0B111E';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#F4B83A';
  ctx.fillRect(0, 0, W, 8);

  ctx.fillStyle = '#F4B83A';
  ctx.font = '800 15px "PingFang SC", sans-serif';
  ctx.fillText('12345 市民热线 / 市政无障碍随手拍反馈卡', 44, 54);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px "PingFang SC", sans-serif';
  ctx.fillText(meta.title, 44, 98);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 16px "PingFang SC", sans-serif';
  ctx.fillText(
    `位置：${params.cityOrDistrict || '待补充区域'} · ${params.streetLocation || '待补充道路/校门位置'}`,
    44,
    134,
  );

  // Content box
  ctx.fillStyle = '#131D31';
  ctx.fillRect(44, 162, W - 88, 360);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(44, 162, W - 88, 360);

  ctx.fillStyle = '#E8EEF5';
  ctx.font = '500 16px "PingFang SC", sans-serif';
  let curY = 202;
  for (const rawLine of params.feedbackText.split('\n')) {
    curY = drawWrappedText(ctx, rawLine, 68, curY, W - 136, 28, 3) + 6;
  }

  ctx.fillStyle = '#38C98A';
  ctx.font = '700 14px "PingFang SC", sans-serif';
  ctx.fillText('随手扶正一辆占道单车，或打一通 12345，都能为视障者照亮 300 米回家的路。', 44, H - 52);

  ctx.fillStyle = '#64748B';
  ctx.font = '400 12px "PingFang SC", sans-serif';
  ctx.fillText('由《盲杖声呐：看不见的 300 米》生成 · 2026 Qoder 高校创造力大赛 Hack4Good', 44, H - 24);

  return canvas.toDataURL('image/png');
}

/**
 * Render a warm, high-contrast shareable PNG poster of the 3 everyday blind-assistance habits.
 */
export function renderEtiquetteCardPng(): string {
  const W = 960;
  const H = 680;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#070C16';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#F4B83A';
  ctx.fillRect(0, 0, W, 8);

  ctx.fillStyle = '#F4B83A';
  ctx.font = '800 15px "PingFang SC", sans-serif';
  ctx.fillText('看不见的 300 米 · 科学助盲出行礼仪卡', 44, 54);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px "PingFang SC", sans-serif';
  ctx.fillText('每个人明天就能做到的 3 件助盲小事', 44, 98);

  let y = 136;
  BLIND_ETIQUETTE_TIPS.forEach((tip, idx) => {
    ctx.fillStyle = '#111A2B';
    ctx.fillRect(44, y, W - 88, 146);
    ctx.strokeStyle = '#24324A';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(44, y, W - 88, 146);

    ctx.fillStyle = '#F4B83A';
    ctx.font = '800 20px "PingFang SC", sans-serif';
    ctx.fillText(`${idx + 1}. ${tip.title}`, 68, y + 38);

    ctx.fillStyle = '#FCA5A5';
    ctx.font = '500 14px "PingFang SC", sans-serif';
    drawWrappedText(ctx, `✕ 避免：${tip.wrongWay}`, 68, y + 72, W - 136, 22, 2);

    ctx.fillStyle = '#6EE7B7';
    ctx.font = '600 14px "PingFang SC", sans-serif';
    drawWrappedText(ctx, `✓ 建议：${tip.rightWay}`, 68, y + 104, W - 136, 22, 2);

    y += 162;
  });

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 13px "PingFang SC", sans-serif';
  ctx.fillText(
    `全国约 ${OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_LABEL} 位视障者 · 随手把单车多推半米，就留出一条安全回家的路`,
    44,
    H - 34,
  );

  return canvas.toDataURL('image/png');
}

/** Public URL of the current deployment (no query / hash) for the share QR code. */
export function getShareUrl(): string {
  if (typeof window === 'undefined') return '';
  const { origin, pathname } = window.location;
  if (!origin || origin === 'null') return window.location.href.split(/[?#]/)[0];
  return `${origin}${pathname}`;
}

/** Draw a QR code for `text` into a square at (x, y) of side `size` with a white quiet zone. */
export function drawQrCode(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
): boolean {
  if (!text) return false;
  let qr: ReturnType<typeof qrcode>;
  try {
    qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
  } catch {
    return false;
  }
  const count = qr.getModuleCount();
  const quiet = 3;
  const cell = size / (count + quiet * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#05080F';
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (qr.isDark(r, c)) {
        // Slight overlap avoids hairline seams when cell is fractional
        ctx.fillRect(
          x + (c + quiet) * cell,
          y + (r + quiet) * cell,
          Math.ceil(cell + 0.5),
          Math.ceil(cell + 0.5),
        );
      }
    }
  }
  return true;
}

export interface ShareCardInput {
  /** First (un-remodeled) walk, if the player actually walked */
  baseline: WalkReport | null;
  /** Role-swap first-try correct answers (0-3), or null if skipped */
  roleSwapScore: number | null;
  url: string;
}

/**
 * Vertical 1080×1440 share card for WeChat Moments: the player's real numbers,
 * the role-swap result, one concrete action for tomorrow, and a QR code back to the site.
 */
export function renderShareCardPng(input: ShareCardInput): string {
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const serif = '"Noto Serif SC", "Songti SC", "STSong", "SimSun", serif';
  const sans = '"PingFang SC", "Microsoft YaHei", sans-serif';

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0A1220');
  bg.addColorStop(1, '#04070D');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Tactile paving stripe header
  ctx.fillStyle = '#F4B83A';
  for (let i = 0; i < 9; i += 1) {
    ctx.fillRect(72 + i * 22, 84, 12, 36);
  }
  ctx.fillStyle = '#C8A258';
  ctx.font = `600 26px ${sans}`;
  ctx.fillText('看不见的 300 米 · EchoWalk', 290, 112);

  const b = input.baseline;
  const walked = Boolean(b && b.actualMeters > 5);

  ctx.fillStyle = '#F6EFE0';
  ctx.font = `700 76px ${serif}`;
  ctx.fillText(walked ? '我在黑暗里' : '我亲手改好了', 72, 260);
  const line2 = !walked || !b
    ? '这条街的 4 处盲道'
    : b.arrived
      ? '走完了这 300 米'
      : `摸索了 ${Math.round(b.actualMeters)} 米`;
  ctx.fillText(line2, 72, 356);

  // Stat tiles
  const tiles: Array<{ k: string; v: string; c: string }> = walked && b
    ? [
        { k: '磕绊', v: `${b.totalBumps} 次`, c: b.totalBumps > 0 ? '#EF5350' : '#38C98A' },
        { k: '偏离盲道', v: `${b.offTactilePercent}%`, c: '#F4B83A' },
        { k: '向路人求助', v: `${b.helpRequests} 次`, c: '#3CD3E0' },
      ]
    : [
        { k: '违停单车', v: '已归位', c: '#38C98A' },
        { k: '断头盲道', v: '已绕行', c: '#38C98A' },
        { k: '无声路口', v: '有声了', c: '#38C98A' },
      ];
  const tileW = (W - 144 - 2 * 24) / 3;
  tiles.forEach((t, i) => {
    const tx = 72 + i * (tileW + 24);
    const ty = 420;
    ctx.fillStyle = '#0F1828';
    ctx.fillRect(tx, ty, tileW, 170);
    ctx.strokeStyle = '#26344D';
    ctx.lineWidth = 2;
    ctx.strokeRect(tx, ty, tileW, 170);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 28px ${sans}`;
    ctx.fillText(t.k, tx + 28, ty + 56);
    ctx.fillStyle = t.c;
    ctx.font = `800 56px ${sans}`;
    ctx.fillText(t.v, tx + 28, ty + 132);
  });

  // Role-swap line
  let y = 680;
  ctx.fillStyle = '#E8DFC9';
  ctx.font = `600 34px ${sans}`;
  const roleLine =
    input.roleSwapScore === null
      ? '换我当路人：记住了科学助盲的三件事'
      : `换我当路人：助盲三问，第一次就答对 ${input.roleSwapScore} / 3`;
  ctx.fillText(roleLine, 72, y);

  // Divider
  y += 50;
  ctx.strokeStyle = '#2A3850';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(72, y);
  ctx.lineTo(W - 72, y);
  ctx.stroke();

  // Tomorrow action
  y += 76;
  ctx.fillStyle = '#38C98A';
  ctx.font = `700 30px ${sans}`;
  ctx.fillText('明天就能做的一件事', 72, y);
  y += 70;
  ctx.fillStyle = '#F6EFE0';
  ctx.font = `700 50px ${serif}`;
  drawWrappedText(ctx, '停共享单车时，多往白线框里推半米。', 72, y, W - 144, 70, 2);

  // QR block
  const qrSize = 300;
  const qrX = 72;
  const qrY = H - 72 - qrSize - 60;
  const hasQr = drawQrCode(ctx, input.url, qrX, qrY, qrSize);
  const textX = hasQr ? qrX + qrSize + 48 : 72;
  ctx.fillStyle = '#F6EFE0';
  ctx.font = `700 40px ${sans}`;
  ctx.fillText('扫码，走一遍', textX, qrY + 90);
  ctx.fillText('看不见的 300 米', textX, qrY + 146);
  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 26px ${sans}`;
  ctx.fillText('浏览器直接打开 · 约 3 分钟 · 请戴耳机', textX, qrY + 206);

  ctx.fillStyle = '#64748B';
  ctx.font = `400 22px ${sans}`;
  ctx.fillText(
    `全国约 ${OFFICIAL_STATS.CHINA_VISUALLY_IMPAIRED_LABEL} 视障者 · 2026 Qoder 高校创造力大赛 Hack4Good`,
    72,
    H - 64,
  );

  return canvas.toDataURL('image/png');
}
