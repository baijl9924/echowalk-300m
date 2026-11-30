import * as THREE from 'three';

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options?: { repeatX?: number; repeatY?: number; srgb?: boolean },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (options?.repeatX || options?.repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Realistic urban damp granite sidewalk paving tiles (512x512 staggered slabs,
 * subtle mineral variation, rain-darkened damp patches & crisp mortar joints).
 */
export function createSidewalkTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#333b47';
      ctx.fillRect(0, 0, w, h);

      // Staggered urban granite slabs (4 cols x 8 rows)
      const cols = 4;
      const rows = 8;
      const cellW = w / cols;
      const cellH = h / rows;
      for (let r = 0; r < rows; r += 1) {
        const offsetX = r % 2 === 0 ? 0 : cellW * 0.5;
        for (let c = -1; c <= cols; c += 1) {
          const x = c * cellW + offsetX;
          const y = r * cellH;
          const hash = Math.sin((r * 17.3 + c * 31.7) * 12.9898) * 43758.5453;
          const v = hash - Math.floor(hash);
          const shade = 52 + Math.floor(v * 20);
          ctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 14})`;
          ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

          // Subtle bevel highlight on top-left edge of each stone slab
          ctx.fillStyle = 'rgba(205, 222, 245, 0.06)';
          ctx.fillRect(x + 2, y + 2, cellW - 4, 2);
        }
      }

      // Organic damp rain darkening patches across the slabs
      for (let i = 0; i < 8; i += 1) {
        const cx = ((i * 157 + 43) % w);
        const cy = ((i * 211 + 89) % h);
        const rad = 55 + (i % 3) * 34;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
        g.addColorStop(0, 'rgba(12, 18, 28, 0.34)');
        g.addColorStop(1, 'rgba(12, 18, 28, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      // Fine granite mineral grain
      for (let i = 0; i < 1800; i += 1) {
        const px = (i * 131 + 17) % w;
        const py = (i * 79 + 31) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(8,12,20,0.11)';
        ctx.fillRect(px, py, 2, 2);
      }

      // Deep dark damp mortar seams
      ctx.strokeStyle = 'rgba(10, 14, 22, 0.72)';
      ctx.lineWidth = 2.5;
      for (let r = 0; r <= rows; r += 1) {
        ctx.beginPath();
        ctx.moveTo(0, r * cellH);
        ctx.lineTo(w, r * cellH);
        ctx.stroke();
      }
      for (let r = 0; r < rows; r += 1) {
        const offsetX = r % 2 === 0 ? 0 : cellW * 0.5;
        for (let c = 0; c <= cols; c += 1) {
          const x = (c * cellW + offsetX) % w;
          ctx.beginPath();
          ctx.moveTo(x, r * cellH);
          ctx.lineTo(x, (r + 1) * cellH);
          ctx.stroke();
        }
      }
    },
    { repeatX, repeatY },
  );
}

/**
 * Wet-rain roughness map for sidewalk & road: dark patches represent glossy rain films
 * (roughness ~0.12) that catch realistic warm streetlamp & neon reflections!
 */
export function createWetRoughnessTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      // Damp baseline (~0.48 roughness)
      ctx.fillStyle = '#7c7c7c';
      ctx.fillRect(0, 0, w, h);

      // Glossy rain film patches (darker = lower roughness = mirror-like wet sheen)
      for (let i = 0; i < 14; i += 1) {
        const cx = (i * 73 + 29) % w;
        const cy = (i * 113 + 51) % h;
        const rx = 28 + (i % 4) * 18;
        const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, rx);
        g.addColorStop(0, 'rgba(22, 22, 22, 0.92)');
        g.addColorStop(0.6, 'rgba(54, 54, 54, 0.55)');
        g.addColorStop(1, 'rgba(124, 124, 124, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      // Mortar lines remain rougher
      ctx.strokeStyle = 'rgba(215, 215, 215, 0.65)';
      ctx.lineWidth = 2;
      for (let y = 0; y <= h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    { repeatX, repeatY, srgb: false },
  );
}

/**
 * Matching stone bevel bump map for tactile depth under grazing streetlights.
 */
export function createSidewalkBumpTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i += 1) {
        const px = (i * 97) % w;
        const py = (i * 59) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(90,90,90,0.16)';
        ctx.fillRect(px, py, 2, 2);
      }
      ctx.strokeStyle = '#181818';
      ctx.lineWidth = 3;
      const cellW = w / 4;
      const cellH = h / 8;
      for (let r = 0; r <= 8; r += 1) {
        ctx.beginPath();
        ctx.moveTo(0, r * cellH);
        ctx.lineTo(w, r * cellH);
        ctx.stroke();
      }
      for (let r = 0; r < 8; r += 1) {
        const ox = r % 2 === 0 ? 0 : cellW * 0.5;
        for (let c = 0; c <= 4; c += 1) {
          const x = (c * cellW + ox) % w;
          ctx.beginPath();
          ctx.moveTo(x, r * cellH);
          ctx.lineTo(x, (r + 1) * cellH);
          ctx.stroke();
        }
      }
    },
    { repeatX, repeatY, srgb: false },
  );
}

/**
 * Freshly renovated, clean warm-sandstone municipal granite sidewalk pavers (post-remodel street!).
 */
export function createRenovatedSidewalkTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8F8A7F';
      ctx.fillRect(0, 0, w, h);

      // Clean warm sandstone staggered paving slabs
      const cellW = 64;
      const cellH = 32;
      for (let row = 0; row < 8; row += 1) {
        const offsetX = row % 2 === 0 ? 0 : cellW / 2;
        for (let col = -1; col < 5; col += 1) {
          const x = col * cellW + offsetX;
          const y = row * cellH;
          const tone = 148 + ((row * 11 + col * 17 + 40) % 16);
          ctx.fillStyle = `rgb(${tone + 10}, ${tone + 5}, ${tone - 5})`;
          ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
        }
      }

      // Fine granite mineral sparkle
      for (let i = 0; i < 420; i += 1) {
        const px = (i * 83) % w;
        const py = (i * 61) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,235,0.12)' : 'rgba(60,55,48,0.08)';
        ctx.fillRect(px, py, 2, 2);
      }

      // Clean subtle warm stone joints
      ctx.strokeStyle = 'rgba(72, 68, 60, 0.35)';
      ctx.lineWidth = 1.5;
      for (let r = 0; r <= 8; r += 1) {
        ctx.beginPath();
        ctx.moveTo(0, r * cellH);
        ctx.lineTo(w, r * cellH);
        ctx.stroke();
      }
    },
    { repeatX, repeatY },
  );
}

/**
 * Clean Chinese municipal street sign texture for renovated barrier-free facilities.
 */
export function createMunicipalSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  return makeCanvasTexture(384, 224, (ctx, w, h) => {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = accentHex;
    ctx.fillRect(22, 24, w - 44, 14);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 34px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, w / 2, 104);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(subtitle, w / 2, 162);
  });
}

/**
 * Authentic GB 50763-2012 Yellow Tactile Paving Tile texture + height bump map
 * (longitudinal 4mm bar ridges OR raised circular warning dots).
 */
export function createTactileTileTextures(
  kind: 'line-h' | 'line-v' | 'dot',
  repeatX: number,
  repeatY: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const drawTiles = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    isBump: boolean,
  ) => {
    ctx.fillStyle = isBump ? '#222222' : '#AE7E18';
    ctx.fillRect(0, 0, w, h);

    if (!isBump) {
      // Subtle real-world weathered stone/rubber micro-grain
      for (let i = 0; i < 420; i += 1) {
        const px = (i * 83 + 11) % w;
        const py = (i * 59 + 19) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,200,0.08)' : 'rgba(42,26,4,0.16)';
        ctx.fillRect(px, py, 2, 2);
      }
    }

    // Crisp recessed tile joint border
    ctx.strokeStyle = isBump ? '#0a0a0a' : '#5E4208';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    if (kind === 'line-h') {
      // 4 raised longitudinal directional bars running along X (east-west) with crisp 3D shading
      const bars = 4;
      const gap = h / bars;
      for (let i = 0; i < bars; i += 1) {
        const y = i * gap + gap * 0.25;
        const bh = gap * 0.46;
        if (isBump) {
          ctx.fillStyle = '#F5F5F5';
          ctx.fillRect(14, y, w - 28, bh);
        } else {
          const grad = ctx.createLinearGradient(0, y, 0, y + bh);
          grad.addColorStop(0, '#F6CA54');
          grad.addColorStop(0.28, '#E0A828');
          grad.addColorStop(0.82, '#C28A14');
          grad.addColorStop(1, '#755209');
          ctx.fillStyle = grad;
          ctx.fillRect(14, y, w - 28, bh);
          // Cast dark groove shadow just below each rib
          ctx.fillStyle = 'rgba(28, 18, 4, 0.42)';
          ctx.fillRect(14, y + bh, w - 28, 5);
        }
      }
    } else if (kind === 'line-v') {
      const bars = 4;
      const gap = w / bars;
      for (let i = 0; i < bars; i += 1) {
        const x = i * gap + gap * 0.25;
        const bw = gap * 0.46;
        if (isBump) {
          ctx.fillStyle = '#F5F5F5';
          ctx.fillRect(x, 14, bw, h - 28);
        } else {
          const grad = ctx.createLinearGradient(x, 0, x + bw, 0);
          grad.addColorStop(0, '#F6CA54');
          grad.addColorStop(0.28, '#E0A828');
          grad.addColorStop(0.82, '#C28A14');
          grad.addColorStop(1, '#755209');
          ctx.fillStyle = grad;
          ctx.fillRect(x, 14, bw, h - 28);
          ctx.fillStyle = 'rgba(28, 18, 4, 0.42)';
          ctx.fillRect(x + bw, 14, 5, h - 28);
        }
      }
    } else {
      // 4x4 grid of raised circular warning domes (GB 50763 2.0.4)
      const step = w / 4;
      for (let gx = 0; gx < 4; gx += 1) {
        for (let gy = 0; gy < 4; gy += 1) {
          const cx = gx * step + step / 2;
          const cy = gy * step + step / 2;
          if (!isBump) {
            ctx.fillStyle = 'rgba(30, 20, 5, 0.35)';
            ctx.beginPath();
            ctx.arc(cx + 3, cy + 4, step * 0.29, 0, Math.PI * 2);
            ctx.fill();
          }
          const grad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, step * 0.3);
          if (isBump) {
            grad.addColorStop(0, '#FFFFFF');
            grad.addColorStop(1, '#383838');
          } else {
            grad.addColorStop(0, '#FBE082');
            grad.addColorStop(0.65, '#DC9F1E');
            grad.addColorStop(1, '#7D580B');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, step * 0.27, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  };

  return {
    map: makeCanvasTexture(256, 256, (c, w, h) => drawTiles(c, w, h, false), {
      repeatX,
      repeatY,
      srgb: true,
    }),
    bumpMap: makeCanvasTexture(256, 256, (c, w, h) => drawTiles(c, w, h, true), {
      repeatX,
      repeatY,
      srgb: false,
    }),
  };
}

/**
 * Weathered dusk city asphalt with subtle dashed yellow lane divider.
 */
export function createAsphaltTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#1E242E';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1100; i += 1) {
        const x = (i * 89) % w;
        const y = (i * 137) % h;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, y, 2, 2);
      }
      // Subtle yellow road center stripe
      ctx.fillStyle = 'rgba(244, 184, 58, 0.72)';
      ctx.fillRect(24, h / 2 - 5, 110, 10);
    },
    { repeatX, repeatY },
  );
}

/**
 * Crisp zebra crosswalk painted over asphalt.
 */
export function createZebraTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1C232D';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E2E8F0';
    for (let y = 24; y < h - 20; y += 62) {
      ctx.fillRect(24, y, w - 48, 30);
    }
  });
}

/**
 * Weathered red & white diagonal construction hazard fence texture.
 */
export function createHazardFenceTexture(repeatX: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#D93829';
      for (let d = -h; d < w + h; d += 64) {
        ctx.beginPath();
        ctx.moveTo(d, 0);
        ctx.lineTo(d + 32, 0);
        ctx.lineTo(d + 32 - h, h);
        ctx.lineTo(d - h, h);
        ctx.closePath();
        ctx.fill();
      }
      // Metal frame bar top & bottom
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, w, 18);
      ctx.fillRect(0, h - 20, w, 20);
    },
    { repeatX, repeatY: 1 },
  );
}

/**
 * Authentic Chinese urban evening shopfront facade with glowing warm storefront windows
 * and crisp signboard text (e.g. 24h 便利店 / 早点铺 / 街角咖啡 / 24h 社区药店).
 */
export function createShopfrontTexture(params: {
  signTitle: string;
  signSub: string;
  signBg: string;
  signText: string;
  wallColor: string;
  windowGlow: string;
}): THREE.CanvasTexture {
  return makeCanvasTexture(512, 384, (ctx, w, h) => {
    // Upper apartment/building dark evening masonry with subtle vertical tile joints
    ctx.fillStyle = params.wallColor;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < 130; y += 26) {
      ctx.fillRect(0, y, w, 2);
    }

    // Subtle upper residential windows (deep warm-dim curtained depth, never flat bright squares)
    for (let col = 0; col < 4; col += 1) {
      const wx = 34 + col * 116;
      const lit = col % 2 === 0;
      const wg = ctx.createLinearGradient(wx, 26, wx, 96);
      if (lit) {
        wg.addColorStop(0, 'rgba(248, 212, 138, 0.42)');
        wg.addColorStop(0.65, 'rgba(130, 96, 56, 0.36)');
        wg.addColorStop(1, 'rgba(16, 22, 34, 0.88)');
      } else {
        wg.addColorStop(0, 'rgba(20, 30, 48, 0.85)');
        wg.addColorStop(1, 'rgba(8, 12, 22, 0.94)');
      }
      ctx.fillStyle = wg;
      ctx.fillRect(wx, 26, 76, 68);
      // Curtain fold & center mullion
      ctx.fillStyle = 'rgba(8, 12, 20, 0.45)';
      ctx.fillRect(wx, 26, 16, 68);
      ctx.fillRect(wx + 37, 26, 2, 68);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, 26, 76, 68);
    }

    // Illuminated Signboard Fascia with top light trim
    const signGrad = ctx.createLinearGradient(0, 132, 0, 214);
    signGrad.addColorStop(0, params.signBg);
    signGrad.addColorStop(1, '#0c1320');
    ctx.fillStyle = signGrad;
    ctx.fillRect(14, 132, w - 28, 84);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(14, 132, w - 28, 5);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(14, 132, w - 28, 84);

    ctx.fillStyle = params.signText;
    ctx.font = '800 36px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(params.signTitle, w / 2, 182);
    ctx.font = '600 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillText(params.signSub, w / 2, 205);
    ctx.textAlign = 'left';

    // Ground floor dark aluminum storefront framing
    ctx.fillStyle = '#070b13';
    ctx.fillRect(12, 222, w - 24, 158);

    // Rich deep-interior storefront glass bays (warm moody depth instead of blown-out flat cream!)
    const bays = [
      { x: 22, w: 196, isDoor: false },
      { x: 228, w: 140, isDoor: false },
      { x: 380, w: 108, isDoor: true },
    ];
    for (const bay of bays) {
      // Deep warm nocturnal interior gradient
      const bg = ctx.createLinearGradient(0, 232, 0, 372);
      bg.addColorStop(0, '#1e1915');
      bg.addColorStop(0.32, '#2d241b');
      bg.addColorStop(0.75, '#16161c');
      bg.addColorStop(1, '#090c14');
      ctx.fillStyle = bg;
      ctx.fillRect(bay.x, 232, bay.w, 140);

      // Soft warm colored ambient wash from shop interior tint
      ctx.save();
      ctx.globalAlpha = 0.28;
      const tint = ctx.createRadialGradient(
        bay.x + bay.w * 0.5,
        262,
        6,
        bay.x + bay.w * 0.5,
        295,
        bay.w * 0.72,
      );
      tint.addColorStop(0, params.windowGlow);
      tint.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tint;
      ctx.fillRect(bay.x, 232, bay.w, 140);
      ctx.restore();

      // Hanging Edison pendant lamp cords & glowing amber bulbs
      const bulbs = bay.isDoor ? [bay.x + bay.w * 0.5] : [bay.x + bay.w * 0.3, bay.x + bay.w * 0.72];
      for (const bx of bulbs) {
        ctx.strokeStyle = 'rgba(20, 20, 24, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, 232);
        ctx.lineTo(bx, 254);
        ctx.stroke();

        const halo = ctx.createRadialGradient(bx, 258, 2, bx, 258, 38);
        halo.addColorStop(0, 'rgba(255, 246, 214, 0.92)');
        halo.addColorStop(0.32, 'rgba(255, 204, 118, 0.42)');
        halo.addColorStop(1, 'rgba(255, 180, 90, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(bay.x, 232, bay.w, 140);

        ctx.fillStyle = '#fff9e6';
        ctx.beginPath();
        ctx.arc(bx, 258, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!bay.isDoor) {
        // Interior counter / display shelves + warm backlit bottles/steam silhouettes
        ctx.fillStyle = 'rgba(10, 13, 20, 0.72)';
        ctx.fillRect(bay.x + 8, 326, bay.w - 16, 46);
        ctx.fillStyle = 'rgba(255, 224, 168, 0.14)';
        ctx.fillRect(bay.x + 8, 324, bay.w - 16, 3);

        // Merchandise / menu board silhouettes on mid-shelf
        ctx.fillStyle = 'rgba(14, 18, 26, 0.62)';
        ctx.fillRect(bay.x + 14, 294, bay.w - 28, 7);
        for (let sx = bay.x + 20; sx < bay.x + bay.w - 24; sx += 20) {
          const itemH = 12 + ((sx * 7) % 10);
          ctx.fillStyle = 'rgba(255, 222, 173, 0.18)';
          ctx.fillRect(sx, 294 - itemH, 11, itemH);
        }
      } else {
        // Glass entrance door split + metallic push handle + subtle red "营业中" neon plaque
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bay.x + 5, 238, bay.w - 10, 130);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(bay.x + 16, 296, 4, 34);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
        ctx.fillRect(bay.x + 42, 274, 48, 18);
        ctx.fillStyle = '#fff5f5';
        ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
        ctx.fillText('营业中', bay.x + 49, 287);
      }

      // Subtle diagonal wet-glass sheen reflection + metallic window frame
      ctx.fillStyle = 'rgba(200, 224, 255, 0.06)';
      ctx.beginPath();
      ctx.moveTo(bay.x + 12, 232);
      ctx.lineTo(bay.x + 54, 232);
      ctx.lineTo(bay.x + 24, 372);
      ctx.lineTo(bay.x, 372);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bay.x, 232, bay.w, 140);
    }
  });
}

/**
 * Projecting vertical Chinese illuminated street signboard blade (hangs perpendicular to shopfront
 * so walking down the rainy street reveals layered glowing depth!).
 */
export function createVerticalSignTexture(
  chars: string,
  bgHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  return makeCanvasTexture(160, 448, (ctx, w, h) => {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    // Bright recessed neon frame
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Top accent bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(22, 22, w - 44, 10);

    const list = Array.from(chars);
    const step = (h - 76) / Math.max(1, list.length);
    ctx.fillStyle = '#FFFDF7';
    ctx.font = '800 54px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    list.forEach((ch, idx) => {
      ctx.fillText(ch, w / 2, 58 + step * (idx + 0.5));
    });
  });
}

/**
 * Silky soft radial glow sprite texture for evening streetlamps, shop halos & wet ground pools
 * (replaces flat hard-edged yellow circles!).
 */
export function createGlowSpriteTexture(
  coreRgba: string,
  midRgba: string,
  edgeRgba: string,
): THREE.CanvasTexture {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, coreRgba);
    g.addColorStop(0.28, midRgba);
    g.addColorStop(0.65, edgeRgba);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/**
 * Multi-story evening Chinese residential / commercial apartment tower facade
 * with organically lit warm amber & cool white apartment windows against dusk masonry.
 */
export function createApartmentTowerTexture(seed = 1): THREE.CanvasTexture {
  return makeCanvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#192230';
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal floor slabs
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < h; y += 36) {
      ctx.fillRect(0, y, w, 4);
    }

    // Multi-story apartment windows (mix of warm home lights, cool TV/LED lights, and dark unlit rooms)
    const cols = 6;
    const rows = 13;
    const padX = 14;
    const cellW = (w - padX * 2) / cols;
    const cellH = (h - 24) / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const hash = Math.sin((r * 19.3 + c * 7.7 + seed * 31.1) * 12.9898) * 43758.5453;
        const v = hash - Math.floor(hash);
        const wx = padX + c * cellW + 5;
        const wy = 14 + r * cellH + 6;
        const ww = cellW - 10;
        const wh = cellH - 12;

        if (v > 0.62) {
          ctx.fillStyle = v > 0.84 ? 'rgba(255, 214, 138, 0.85)' : 'rgba(253, 224, 165, 0.55)';
        } else if (v > 0.48) {
          ctx.fillStyle = 'rgba(186, 220, 255, 0.45)';
        } else {
          ctx.fillStyle = 'rgba(10, 15, 25, 0.82)';
        }
        ctx.fillRect(wx, wy, ww, wh);
      }
    }
  });
}
