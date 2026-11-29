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
 * Realistic urban gray stone sidewalk paving tiles with mortar joints & subtle speckle grain.
 */
export function createSidewalkTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#535B66';
      ctx.fillRect(0, 0, w, h);

      // Subtle deterministic paver blocks (4x4 grid)
      const cell = 64;
      for (let gx = 0; gx < 4; gx += 1) {
        for (let gy = 0; gy < 4; gy += 1) {
          const shade = 78 + ((gx * 7 + gy * 13) % 14);
          ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 12})`;
          ctx.fillRect(gx * cell + 2, gy * cell + 2, cell - 4, cell - 4);
        }
      }

      // Fine concrete grain
      for (let i = 0; i < 650; i += 1) {
        const px = (i * 97) % w;
        const py = (i * 53) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.09)';
        ctx.fillRect(px, py, 2, 2);
      }

      // Crisp dark mortar seams
      ctx.strokeStyle = 'rgba(18, 24, 34, 0.55)';
      ctx.lineWidth = 2;
      for (let k = 0; k <= 4; k += 1) {
        ctx.beginPath();
        ctx.moveTo(k * cell, 0);
        ctx.lineTo(k * cell, h);
        ctx.moveTo(0, k * cell);
        ctx.lineTo(w, k * cell);
        ctx.stroke();
      }
    },
    { repeatX, repeatY },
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
    ctx.fillStyle = isBump ? '#303030' : '#D99B16';
    ctx.fillRect(0, 0, w, h);

    // Tile seam outline
    ctx.strokeStyle = isBump ? '#141414' : '#9E6E0B';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    if (kind === 'line-h') {
      // 4 raised longitudinal directional bars running along X (east-west)
      const bars = 4;
      const gap = h / bars;
      for (let i = 0; i < bars; i += 1) {
        const y = i * gap + gap * 0.24;
        const bh = gap * 0.48;
        ctx.fillStyle = isBump ? '#F0F0F0' : '#FFD147';
        ctx.fillRect(10, y, w - 20, bh);
        if (!isBump) {
          ctx.fillStyle = '#B57F0C';
          ctx.fillRect(10, y + bh - 4, w - 20, 4);
        }
      }
    } else if (kind === 'line-v') {
      const bars = 4;
      const gap = w / bars;
      for (let i = 0; i < bars; i += 1) {
        const x = i * gap + gap * 0.24;
        const bw = gap * 0.48;
        ctx.fillStyle = isBump ? '#F0F0F0' : '#FFD147';
        ctx.fillRect(x, 10, bw, h - 20);
        if (!isBump) {
          ctx.fillStyle = '#B57F0C';
          ctx.fillRect(x + bw - 4, 10, 4, h - 20);
        }
      }
    } else {
      // 4x4 grid of raised circular warning domes (GB 50763 2.0.4)
      const step = w / 4;
      for (let gx = 0; gx < 4; gx += 1) {
        for (let gy = 0; gy < 4; gy += 1) {
          const cx = gx * step + step / 2;
          const cy = gy * step + step / 2;
          const grad = ctx.createRadialGradient(cx - 3, cy - 3, 2, cx, cy, step * 0.3);
          if (isBump) {
            grad.addColorStop(0, '#FFFFFF');
            grad.addColorStop(1, '#505050');
          } else {
            grad.addColorStop(0, '#FFE480');
            grad.addColorStop(0.7, '#F4B83A');
            grad.addColorStop(1, '#9E6E0B');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, step * 0.28, 0, Math.PI * 2);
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
    // Upper apartment/building masonry
    ctx.fillStyle = params.wallColor;
    ctx.fillRect(0, 0, w, h);

    // Subtle upper residential windows (evening warm/dark mix)
    for (let col = 0; col < 4; col += 1) {
      const wx = 34 + col * 116;
      ctx.fillStyle = col % 2 === 0 ? 'rgba(255, 224, 150, 0.34)' : 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(wx, 28, 76, 68);
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, 28, 76, 68);
    }

    // Illuminated Signboard Fascia
    ctx.fillStyle = params.signBg;
    ctx.fillRect(16, 134, w - 32, 82);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 134, w - 32, 82);

    ctx.fillStyle = params.signText;
    ctx.font = '800 36px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(params.signTitle, w / 2, 184);
    ctx.font = '600 16px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillText(params.signSub, w / 2, 206);
    ctx.textAlign = 'left';

    // Ground floor warm glowing glass storefront windows & door
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(16, 228, w - 32, 146);

    const winGrad = ctx.createLinearGradient(0, 236, 0, 368);
    winGrad.addColorStop(0, params.windowGlow);
    winGrad.addColorStop(1, 'rgba(30, 41, 59, 0.92)');
    ctx.fillStyle = winGrad;
    ctx.fillRect(28, 240, 210, 126);
    ctx.fillRect(264, 240, 218, 126);

    // Subtle interior silhouettes/shelves
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(48, 305, 170, 12);
    ctx.fillRect(48, 332, 170, 12);
    ctx.fillRect(284, 305, 178, 12);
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
