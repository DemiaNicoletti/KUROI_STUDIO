import {
  BrushPresetId,
  BrushSettings,
  CustomBrushTip,
  PerspectiveGuideState,
  PressureCurveMode,
  VectorStroke,
} from '../types/studio';

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
}

export interface DabOptions {
  angle?: number;
  speed?: number;
  alphaLock?: boolean;
  smudgeFrom?: { x: number; y: number } | null;
}

export interface BrushPresetConfig {
  id: BrushPresetId;
  label: string;
  shortDesc: string;
  spacing: number;
  hardness: number;
  textured: boolean;
  defaultSize: number;
  defaultOpacity: number;
  defaultGrain: number;
  defaultSmoothing: number;
  flowMultiplier: number;
  jitterPos: number;
  taperEnds: boolean;
}

export const BRUSH_PRESETS: Record<BrushPresetId, BrushPresetConfig> = {
  pencil_hb: {
    id: 'pencil_hb',
    label: 'Lápis HB',
    shortDesc: 'Grafite técnico fino com dente de papel realista sem bolinhas.',
    spacing: 0.055,
    hardness: 0.48,
    textured: true,
    defaultSize: 4,
    defaultOpacity: 0.85,
    defaultGrain: 58,
    defaultSmoothing: 35,
    flowMultiplier: 0.34,
    jitterPos: 0.06,
    taperEnds: true,
  },
  pencil_2b: {
    id: 'pencil_2b',
    label: 'Lápis 2B',
    shortDesc: 'Grafite macio estilo Krita reagindo ao dente do papel e pressão.',
    spacing: 0.05,
    hardness: 0.38,
    textured: true,
    defaultSize: 7,
    defaultOpacity: 0.94,
    defaultGrain: 66,
    defaultSmoothing: 42,
    flowMultiplier: 0.42,
    jitterPos: 0.09,
    taperEnds: true,
  },
  pencil_4b: {
    id: 'pencil_4b',
    label: 'Lápis 4B Largo',
    shortDesc: 'Lápis deitado macio para hachura, sombra rápida e volume.',
    spacing: 0.06,
    hardness: 0.26,
    textured: true,
    defaultSize: 16,
    defaultOpacity: 0.86,
    defaultGrain: 76,
    defaultSmoothing: 30,
    flowMultiplier: 0.32,
    jitterPos: 0.14,
    taperEnds: false,
  },
  charcoal: {
    id: 'charcoal',
    label: 'Carvão Krita',
    shortDesc: 'Carvão direcional com cerdas achatadas que beijam os picos do papel.',
    spacing: 0.065,
    hardness: 0.22,
    textured: true,
    defaultSize: 22,
    defaultOpacity: 0.84,
    defaultGrain: 88,
    defaultSmoothing: 24,
    flowMultiplier: 0.28,
    jitterPos: 0.2,
    taperEnds: false,
  },
  chalk: {
    id: 'chalk',
    label: 'Pastel / Giz',
    shortDesc: 'Traço seco em pó ideal para poeira, fumaça e textura fosca.',
    spacing: 0.075,
    hardness: 0.16,
    textured: true,
    defaultSize: 26,
    defaultOpacity: 0.74,
    defaultGrain: 92,
    defaultSmoothing: 22,
    flowMultiplier: 0.26,
    jitterPos: 0.24,
    taperEnds: false,
  },
  smudge: {
    id: 'smudge',
    label: 'Esfuminho',
    shortDesc: 'Arrasta e suaviza carvão, grafite ou tinta diretamente na camada.',
    spacing: 0.07,
    hardness: 0.18,
    textured: false,
    defaultSize: 26,
    defaultOpacity: 0.72,
    defaultGrain: 35,
    defaultSmoothing: 30,
    flowMultiplier: 0.54,
    jitterPos: 0,
    taperEnds: false,
  },
  gpen: {
    id: 'gpen',
    label: 'Nanquim G-Pen',
    shortDesc: 'Tinta nítida de mangá com variação caligráfica contínua de pressão.',
    spacing: 0.036,
    hardness: 0.96,
    textured: false,
    defaultSize: 5,
    defaultOpacity: 1,
    defaultGrain: 0,
    defaultSmoothing: 55,
    flowMultiplier: 1.0,
    jitterPos: 0,
    taperEnds: true,
  },
  fineliner: {
    id: 'fineliner',
    label: 'Nanquim Ponta Fina',
    shortDesc: 'Bico-de-pena japonês afiado para fios de cabelo, olhos e hachura fina.',
    spacing: 0.028,
    hardness: 0.99,
    textured: false,
    defaultSize: 3.5,
    defaultOpacity: 1,
    defaultGrain: 0,
    defaultSmoothing: 58,
    flowMultiplier: 1.0,
    jitterPos: 0,
    taperEnds: true,
  },
  sumi: {
    id: 'sumi',
    label: 'Pincel Sumi-e',
    shortDesc: 'Cerdas molhadas com falha seca nas pontas em baixa pressão.',
    spacing: 0.055,
    hardness: 0.72,
    textured: true,
    defaultSize: 14,
    defaultOpacity: 0.95,
    defaultGrain: 42,
    defaultSmoothing: 46,
    flowMultiplier: 0.62,
    jitterPos: 0.08,
    taperEnds: true,
  },
  marker: {
    id: 'marker',
    label: 'Marcador',
    shortDesc: 'Marcador translúcido acumulável para sombras e cores planas.',
    spacing: 0.06,
    hardness: 0.78,
    textured: false,
    defaultSize: 22,
    defaultOpacity: 0.45,
    defaultGrain: 0,
    defaultSmoothing: 30,
    flowMultiplier: 0.24,
    jitterPos: 0,
    taperEnds: false,
  },
  airbrush: {
    id: 'airbrush',
    label: 'Aerógrafo',
    shortDesc: 'Spray contínuo e macio para aura, brilho e gradientes.',
    spacing: 0.09,
    hardness: 0.06,
    textured: false,
    defaultSize: 44,
    defaultOpacity: 0.35,
    defaultGrain: 0,
    defaultSmoothing: 20,
    flowMultiplier: 0.12,
    jitterPos: 0,
    taperEnds: false,
  },
  splatter: {
    id: 'splatter',
    label: 'Respingo / FX',
    shortDesc: 'Gotas e partículas orgânicas para impacto, sangue e brilho.',
    spacing: 0.32,
    hardness: 0.88,
    textured: false,
    defaultSize: 24,
    defaultOpacity: 0.9,
    defaultGrain: 45,
    defaultSmoothing: 10,
    flowMultiplier: 0.85,
    jitterPos: 0.85,
    taperEnds: false,
  },
  screentone: {
    id: 'screentone',
    label: 'Pincel Retícula',
    shortDesc: 'Pinta diretamente com padrão de pontos de retícula de mangá.',
    spacing: 0.14,
    hardness: 0.9,
    textured: false,
    defaultSize: 32,
    defaultOpacity: 0.85,
    defaultGrain: 50,
    defaultSmoothing: 25,
    flowMultiplier: 1,
    jitterPos: 0,
    taperEnds: false,
  },
  eraser: {
    id: 'eraser',
    label: 'Borracha',
    shortDesc: 'Apaga suavemente respeitando a camada ativa.',
    spacing: 0.065,
    hardness: 0.65,
    textured: false,
    defaultSize: 24,
    defaultOpacity: 1,
    defaultGrain: 0,
    defaultSmoothing: 25,
    flowMultiplier: 0.85,
    jitterPos: 0,
    taperEnds: false,
  },
};

// Custom Imported Brush Tips Registry (Krita .kpp/.bundle, GIMP .gbr, Photoshop .abr, PNG)
const customBrushMap = new Map<string, CustomBrushTip>();
const customTipImgCache = new Map<string, HTMLImageElement>();
const customTintedCache = new Map<string, HTMLCanvasElement>();

export function registerCustomBrushes(tips: CustomBrushTip[]) {
  customBrushMap.clear();
  for (const tip of tips) {
    customBrushMap.set(tip.id, tip);
    if (!customTipImgCache.has(tip.id) && tip.tipDataUrl) {
      const img = new Image();
      img.src = tip.tipDataUrl;
      customTipImgCache.set(tip.id, img);
    }
  }
}

export function getCustomBrushTip(id?: string): CustomBrushTip | null {
  if (!id) return null;
  return customBrushMap.get(id) ?? null;
}

function getTintedCustomTipCanvas(
  tip: CustomBrushTip,
  color: string,
  isEraser: boolean
): HTMLCanvasElement | null {
  const img = customTipImgCache.get(tip.id);
  if (!img || !img.complete || img.naturalWidth === 0) {
    if (!img && tip.tipDataUrl) {
      const next = new Image();
      next.src = tip.tipDataUrl;
      customTipImgCache.set(tip.id, next);
    }
    return null;
  }

  const key = `${tip.id}:${isEraser ? 'E' : color}`;
  const cached = customTintedCache.get(key);
  if (cached) return cached;

  if (customTintedCache.size > 64) {
    const first = customTintedCache.keys().next().value;
    if (first) customTintedCache.delete(first);
  }

  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = isEraser ? '#000000' : color;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'source-over';
  customTintedCache.set(key, c);
  return c;
}

const customScreentonePatternCache = new Map<string, CanvasPattern>();
function getCustomScreentonePattern(
  ctx: CanvasRenderingContext2D,
  tip: CustomBrushTip,
  color: string
): CanvasPattern | null {
  const tinted = getTintedCustomTipCanvas(tip, color, false);
  if (!tinted) return null;
  const key = `${tip.id}:${color}`;
  const cached = customScreentonePatternCache.get(key);
  if (cached) return cached;
  if (customScreentonePatternCache.size > 48) {
    const first = customScreentonePatternCache.keys().next().value;
    if (first) customScreentonePatternCache.delete(first);
  }
  const pat = ctx.createPattern(tinted, 'repeat');
  if (pat) customScreentonePatternCache.set(key, pat);
  return pat;
}

/**
 * Hardware-aware + Velocity-tapered pointer pressure reader.
 * Uses real stylus pressure for pens and smooth speed-based calligraphic taper for mouse/touch fallback.
 */
export function computePointerPressure(
  e: { pointerType: string; pressure: number },
  distMoved: number,
  dtMs: number,
  prevPressure = 0.68
): number {
  if (e.pointerType === 'pen' && Number.isFinite(e.pressure) && e.pressure > 0.005) {
    return Math.max(0.02, Math.min(1, e.pressure));
  }
  const dt = Math.max(5, Math.min(120, dtMs));
  const speed = distMoved / dt; // px/ms
  // Expressive calligraphic velocity taper for mouse/trackpad: quick flicks narrow down cleanly
  const target = Math.max(0.14, Math.min(0.96, 0.95 - speed * 0.34));
  return Math.max(0.1, Math.min(0.98, prevPressure * 0.48 + target * 0.52));
}

const PAPER_SIZE = 256;
let paperToothData: Float32Array | null = null;

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function getPaperTooth(): Float32Array {
  if (paperToothData) return paperToothData;
  const data = new Float32Array(PAPER_SIZE * PAPER_SIZE);

  for (let y = 0; y < PAPER_SIZE; y++) {
    for (let x = 0; x < PAPER_SIZE; x++) {
      const gx = x / 8;
      const gy = y / 8;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const fx = gx - ix;
      const fy = gy - iy;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const wrap = PAPER_SIZE / 8;

      const n00 = hash2D(ix % wrap, iy % wrap);
      const n10 = hash2D((ix + 1) % wrap, iy % wrap);
      const n01 = hash2D(ix % wrap, (iy + 1) % wrap);
      const n11 = hash2D((ix + 1) % wrap, (iy + 1) % wrap);
      const coarse =
        (n00 * (1 - sx) + n10 * sx) * (1 - sy) +
        (n01 * (1 - sx) + n11 * sx) * sy;

      const fine = hash2D(x % PAPER_SIZE, y % PAPER_SIZE);
      const fiber = Math.sin((x * 0.45 + y * 0.25) * 0.8) * 0.5 + 0.5;

      data[y * PAPER_SIZE + x] = coarse * 0.46 + fine * 0.39 + fiber * 0.15;
    }
  }
  paperToothData = data;
  return data;
}

function samplePaperTooth(x: number, y: number): number {
  const tooth = getPaperTooth();
  const px = ((Math.floor(x) % PAPER_SIZE) + PAPER_SIZE) % PAPER_SIZE;
  const py = ((Math.floor(y) % PAPER_SIZE) + PAPER_SIZE) % PAPER_SIZE;
  return tooth[py * PAPER_SIZE + px];
}

function parseHexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return [20, 22, 28];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const dabCache = new Map<string, HTMLCanvasElement>();

function getDabSprite(
  color: string,
  diameter: number,
  hardness: number,
  isEraser: boolean
): HTMLCanvasElement {
  const roundedD = Math.max(0.5, Math.round(diameter * 4) / 4);
  const key = `${isEraser ? 'E' : color}:${roundedD}:${hardness.toFixed(2)}`;
  const cached = dabCache.get(key);
  if (cached) return cached;

  if (dabCache.size > 260) {
    const firstKey = dabCache.keys().next().value;
    if (firstKey) dabCache.delete(firstKey);
  }

  const size = Math.max(3, Math.ceil(roundedD + 2));
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const radius = Math.max(0.25, roundedD / 2);

  const [r, g, b] = isEraser ? [0, 0, 0] : parseHexRgb(color);
  const grad = ctx.createRadialGradient(half, half, 0, half, half, radius);
  const innerStop = Math.min(0.96, Math.max(0.05, hardness));
  grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
  grad.addColorStop(innerStop, `rgba(${r},${g},${b},0.88)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(half, half, radius, 0, Math.PI * 2);
  ctx.fill();

  dabCache.set(key, c);
  return c;
}

const screentonePatterns = new Map<string, CanvasPattern>();
function getScreentonePattern(ctx: CanvasRenderingContext2D, color: string): CanvasPattern | null {
  const key = color;
  const cached = screentonePatterns.get(key);
  if (cached) return cached;
  const tile = document.createElement('canvas');
  tile.width = 8;
  tile.height = 8;
  const tctx = tile.getContext('2d')!;
  tctx.fillStyle = color;
  tctx.beginPath();
  tctx.arc(2, 2, 1.4, 0, Math.PI * 2);
  tctx.arc(6, 6, 1.4, 0, Math.PI * 2);
  tctx.fill();
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) screentonePatterns.set(key, pat);
  return pat;
}

export function applyPressureCurve(pressure: number, mode: PressureCurveMode = 'linear'): number {
  const p = Math.max(0.04, Math.min(1, pressure));
  if (mode === 'soft') return Math.pow(p, 0.58);
  if (mode === 'firm') return Math.pow(p, 1.55);
  return p;
}

let smudgeBufferCanvas: HTMLCanvasElement | null = null;
function getSmudgeBuffer(size: number): HTMLCanvasElement {
  if (!smudgeBufferCanvas) {
    smudgeBufferCanvas = document.createElement('canvas');
  }
  const s = Math.max(4, Math.ceil(size));
  if (smudgeBufferCanvas.width !== s || smudgeBufferCanvas.height !== s) {
    smudgeBufferCanvas.width = s;
    smudgeBufferCanvas.height = s;
  }
  return smudgeBufferCanvas;
}

export function stampOrganicDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pressure: number,
  settings: BrushSettings,
  seedOffset = 0,
  opts?: DabOptions
) {
  const preset = BRUSH_PRESETS[settings.preset] ?? BRUSH_PRESETS.pencil_2b;
  const isEraser = settings.preset === 'eraser';
  const customTip = !isEraser ? getCustomBrushTip(settings.customBrushId) : null;
  const baseSize = isEraser ? settings.eraserSize : settings.size;
  const curvedP = applyPressureCurve(pressure, settings.pressureCurve ?? 'linear');
  const speed = opts?.speed ?? 0;
  const angle = opts?.angle ?? 0;
  const alphaLock = Boolean(opts?.alphaLock) && !isEraser;

  const isFineInk = preset.id === 'fineliner' || preset.id === 'gpen';
  const defaultMinRatio = preset.id === 'fineliner' ? 0.015 : preset.id === 'gpen' ? 0.018 : 0.06;
  const minSizeRatio = Math.max(0.004, Math.min(1, settings.minSizeRatio ?? defaultMinRatio));
  const taperPct = Math.max(0, Math.min(1, (settings.taperStrength ?? (preset.taperEnds ? 85 : 0)) / 100));
  const tipSharpPct = Math.max(0, Math.min(1, (settings.tipSharpness ?? (isFineInk ? 55 : 20)) / 100));
  const effHardness = Math.max(0.05, Math.min(1, settings.hardnessOverride ?? customTip?.hardness ?? preset.hardness));
  const effScatter = Math.max(0, Math.min(1, settings.scatterOverride ?? customTip?.scatter ?? 0));
  const effJitterAngle = Math.max(0, Math.min(Math.PI, settings.jitterAngleOverride ?? customTip?.jitterAngle ?? 0));
  const effFollowStroke = settings.followStrokeOverride ?? customTip?.followStroke ?? true;

  // Dynamic pressure + sharp needle-tip curve + velocity taper
  const sharpnessExp = (isFineInk ? 1.15 : 0.88) + tipSharpPct * 1.45;
  const speedTaper =
    taperPct > 0.02
      ? Math.max(1 - (0.58 + tipSharpPct * 0.34) * taperPct, 1 - Math.min(0.92 * taperPct, speed * 0.022 * taperPct))
      : 1;
  const pFactorSize = settings.pressureSize
    ? minSizeRatio + (1.04 - minSizeRatio) * Math.pow(curvedP, sharpnessExp)
    : Math.max(minSizeRatio, 1 - taperPct * 0.35 * (1 - curvedP));
  const dabSize = Math.max(isFineInk ? 0.16 : 0.35, baseSize * pFactorSize * speedTaper);

  const pFactorAlpha = settings.pressureOpacity ? 0.08 + 0.92 * Math.pow(curvedP, 0.95) : 1;
  let dabAlpha = settings.opacity * preset.flowMultiplier * pFactorAlpha;

  // Imported / Captured Krita / ABR / GBR / Screentone custom brush tip stamping
  if (customTip && !isEraser) {
    if (customTip.category === 'screentone') {
      const pat = getCustomScreentonePattern(ctx, customTip, settings.color);
      if (pat) {
        ctx.save();
        ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
        ctx.globalAlpha = Math.max(0.04, Math.min(0.95, settings.opacity * (settings.pressureOpacity ? curvedP : 1)));
        ctx.fillStyle = pat;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.5, dabSize / 2), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }
    }
    const tinted = getTintedCustomTipCanvas(customTip, settings.color, false);
    if (tinted) {
      let jx = x;
      let jy = y;
      const grainPct = settings.grain / 100;
      if (grainPct > 0.02) {
        const tooth = samplePaperTooth(x + seedOffset, y + seedOffset * 0.5);
        const toothThreshold = (1 - curvedP * 0.78) * grainPct * 0.62;
        dabAlpha *= Math.max(0.08, Math.min(1, (tooth - toothThreshold + 0.34) * 1.45));
      }
      if (effScatter > 0) {
        const sMag = dabSize * effScatter * 0.95;
        jx += (hash2D(x * 1.7 + seedOffset, y * 0.9) - 0.5) * sMag;
        jy += (hash2D(y * 1.3, x * 1.1 + seedOffset) - 0.5) * sMag;
      }
      const rot =
        (effFollowStroke ? angle : 0) +
        (effJitterAngle > 0
          ? (hash2D(jx + seedOffset, jy) - 0.5) * 2 * effJitterAngle
          : 0);

      ctx.save();
      ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
      const boost = 1.05 + effHardness * 0.45;
      ctx.globalAlpha = Math.max(0.02, Math.min(1, dabAlpha * boost));
      ctx.translate(jx, jy);
      if (rot !== 0) ctx.rotate(rot);
      ctx.drawImage(tinted, -dabSize / 2, -dabSize / 2, dabSize, dabSize);
      ctx.restore();
      return;
    }
  }

  // Esfuminho (Color / Charcoal Smudge Blending Stump)
  if (preset.id === 'smudge' && !isEraser) {
    const from = opts?.smudgeFrom;
    if (!from) return;
    const rad = Math.max(2, Math.ceil(dabSize / 2));
    const diam = rad * 2;
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const sx = Math.round(from.x - rad);
    const sy = Math.round(from.y - rad);
    if (sx + diam <= 0 || sy + diam <= 0 || sx >= cw || sy >= ch) return;

    const patch = getSmudgeBuffer(diam);
    const pctx = patch.getContext('2d')!;
    pctx.clearRect(0, 0, diam, diam);
    const srcX = Math.max(0, sx);
    const srcY = Math.max(0, sy);
    const dstX = srcX - sx;
    const dstY = srcY - sy;
    const copyW = Math.min(cw - srcX, diam - dstX);
    const copyH = Math.min(ch - srcY, diam - dstY);
    if (copyW <= 1 || copyH <= 1) return;

    pctx.globalCompositeOperation = 'source-over';
    pctx.globalAlpha = 1;
    pctx.drawImage(ctx.canvas, srcX, srcY, copyW, copyH, dstX, dstY, copyW, copyH);

    // Soft radial feather mask
    pctx.globalCompositeOperation = 'destination-in';
    const grad = pctx.createRadialGradient(rad, rad, rad * 0.1, rad, rad, rad);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.68, 'rgba(0,0,0,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    pctx.fillStyle = grad;
    pctx.fillRect(0, 0, diam, diam);
    pctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
    ctx.globalAlpha = Math.max(0.14, Math.min(0.75, settings.opacity * (0.35 + curvedP * 0.55)));
    ctx.drawImage(patch, x - rad, y - rad);
    ctx.restore();
    return;
  }

  if (preset.id === 'screentone' && !isEraser) {
    const pat = getScreentonePattern(ctx, settings.color);
    if (pat) {
      ctx.save();
      ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
      ctx.globalAlpha = Math.min(0.85, settings.opacity);
      ctx.fillStyle = pat;
      ctx.beginPath();
      ctx.arc(x, y, dabSize / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  if (preset.id === 'splatter' && !isEraser) {
    ctx.save();
    ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
    ctx.fillStyle = settings.color;
    const count = 4 + Math.floor(curvedP * 5);
    for (let i = 0; i < count; i++) {
      const rx = (hash2D(x + i * 7.3, y + seedOffset) - 0.5) * dabSize * 1.9;
      const ry = (hash2D(y + i * 11.1, x + seedOffset) - 0.5) * dabSize * 1.9;
      const rr = Math.max(0.7, hash2D(x + i, y - i) * (dabSize * 0.22));
      ctx.globalAlpha = dabAlpha * (0.45 + 0.55 * hash2D(i, x));
      ctx.beginPath();
      ctx.arc(x + rx, y + ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  let jx = x;
  let jy = y;

  if ((preset.textured || settings.grain > 0) && settings.grain > 0 && !isEraser) {
    const tooth = samplePaperTooth(x + seedOffset, y + seedOffset * 0.5);
    const grainStrength = settings.grain / 100;
    const toothThreshold = (1 - curvedP * 0.78) * grainStrength * 0.62;
    const rawRatio = (tooth - toothThreshold + 0.34) * 1.48;
    const toothFactor = Math.max(0.06, Math.min(1, rawRatio));
    dabAlpha *= toothFactor;

    if (preset.jitterPos > 0) {
      const jMag = dabSize * preset.jitterPos * grainStrength;
      jx += (hash2D(x * 1.3 + seedOffset, y * 0.7) - 0.5) * jMag;
      jy += (hash2D(y * 1.1, x * 0.9 + seedOffset) - 0.5) * jMag;
    }
  }

  if (effScatter > 0 && !isEraser) {
    const sMag = dabSize * effScatter * 0.95;
    jx += (hash2D(x * 1.7 + seedOffset, y * 0.9) - 0.5) * sMag;
    jy += (hash2D(y * 1.3, x * 1.1 + seedOffset) - 0.5) * sMag;
  }

  dabAlpha = Math.max(0.015, Math.min(1, dabAlpha));

  ctx.save();
  ctx.globalCompositeOperation = isEraser ? 'destination-out' : alphaLock ? 'source-atop' : 'source-over';
  ctx.globalAlpha = dabAlpha;

  if ((preset.id === 'gpen' || preset.id === 'fineliner') && !isEraser) {
    if (effJitterAngle > 0 && dabSize >= 1.5) {
      const nib = getDabSprite(settings.color, dabSize, effHardness, false);
      const rot = (effFollowStroke ? angle : 0) + (hash2D(jx + seedOffset, jy) - 0.5) * 2 * effJitterAngle;
      ctx.translate(jx, jy);
      ctx.rotate(rot);
      ctx.scale(1.18, 0.86);
      ctx.drawImage(nib, -nib.width / 2, -nib.height / 2);
    } else if (effHardness >= 0.88) {
      ctx.fillStyle = settings.color;
      ctx.beginPath();
      ctx.arc(jx, jy, dabSize / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const nib = getDabSprite(settings.color, dabSize, effHardness, false);
      ctx.drawImage(nib, jx - nib.width / 2, jy - nib.height / 2);
    }
  } else if ((preset.id === 'pencil_hb' || preset.id === 'pencil_2b') && !isEraser) {
    // True graphite pencil core + paper-tooth micro-fibers (zero round beading!)
    const core = getDabSprite(settings.color, Math.max(1.0, dabSize * 0.88), effHardness, false);
    ctx.translate(jx, jy);
    ctx.rotate((effFollowStroke ? angle : 0) + 0.38);
    ctx.scale(1.16, 0.74);
    ctx.drawImage(core, -core.width / 2, -core.height / 2);

    const grainRatio = settings.grain / 100;
    if (grainRatio > 0.08 && dabSize >= 1.6) {
      const micro = getDabSprite(settings.color, Math.max(1, dabSize * 0.42), Math.min(0.5, effHardness * 0.7), false);
      const count = preset.id === 'pencil_2b' ? 3 : 2;
      for (let k = 0; k < count; k++) {
        const ang = hash2D(x + k * 4.3 + seedOffset, y + k * 2.1) * Math.PI * 2;
        const dist = hash2D(y + k * 3.7, x + k * 6.1) * dabSize * 0.36;
        const ox = Math.cos(ang) * dist;
        const oy = Math.sin(ang) * dist;
        const subTooth = samplePaperTooth(jx + ox * 1.6, jy + oy * 1.6);
        ctx.globalAlpha = dabAlpha * (0.3 + 0.7 * subTooth) * (0.5 + 0.5 * grainRatio);
        ctx.drawImage(micro, ox - micro.width / 2, oy - micro.height / 2);
      }
    }
  } else if (
    (preset.id === 'charcoal' || preset.id === 'chalk' || preset.id === 'pencil_4b' || preset.id === 'sumi') &&
    !isEraser
  ) {
    // Anisotropic directional Krita charcoal / broad graphite / wet bristle cluster
    const isCharcoalLike = preset.id === 'charcoal' || preset.id === 'chalk';
    const isBroadPencil = preset.id === 'pencil_4b';
    const bristles = preset.id === 'sumi' ? 5 : isCharcoalLike ? 7 : 5;
    const subSize = Math.max(
      1.3,
      dabSize * (preset.id === 'sumi' ? 0.52 : isCharcoalLike ? 0.44 : 0.48)
    );
    const micro = getDabSprite(settings.color, subSize, effHardness, false);

    ctx.translate(jx, jy);
    const baseTilt = effFollowStroke ? angle : 0;
    const tiltAngle = isCharcoalLike || isBroadPencil ? baseTilt + 0.55 : baseTilt;
    ctx.rotate(tiltAngle);
    const scaleX = isCharcoalLike ? 1.32 : isBroadPencil ? 1.24 : 1.1;
    const scaleY = isCharcoalLike ? 0.62 : isBroadPencil ? 0.68 : 0.85;
    ctx.scale(scaleX, scaleY);

    for (let k = 0; k < bristles; k++) {
      const ang = hash2D(x + k * 3.1 + seedOffset, y + k * 5.7) * Math.PI * 2;
      const rad = hash2D(y + k * 2.3, x + k * 4.9 + seedOffset) * dabSize * (isCharcoalLike ? 0.46 : 0.34);
      const ox = Math.cos(ang) * rad;
      const oy = Math.sin(ang) * rad;
      const subTooth = samplePaperTooth(jx + ox * 1.4, jy + oy * 1.4);
      if (preset.id === 'sumi' && (curvedP < 0.28 || speed > 22) && subTooth < 0.44) continue;
      if (isCharcoalLike && curvedP < 0.35 && subTooth < 0.36) continue;
      ctx.globalAlpha = dabAlpha * (0.35 + 0.65 * subTooth);
      ctx.drawImage(micro, ox - micro.width / 2, oy - micro.height / 2);
    }
  } else {
    const sprite = getDabSprite(settings.color, dabSize, effHardness, isEraser);
    ctx.drawImage(sprite, jx - sprite.width / 2, jy - sprite.height / 2);
  }

  ctx.restore();
}

export class OrganicBrushStroke {
  private lastRaw: StrokePoint | null = null;
  private smoothed: StrokePoint | null = null;
  private lastStamped: StrokePoint | null = null;
  private residualDist = 0;
  private lastAngle = 0;
  private lastTime = 0;
  private smoothedSpeed = 0;
  private alphaLock = false;

  getPreviewState() {
    return {
      smoothed: this.smoothed,
      lastRaw: this.lastRaw,
    };
  }

  begin(ctx: CanvasRenderingContext2D, point: StrokePoint, settings: BrushSettings, alphaLock = false) {
    this.lastRaw = { ...point };
    this.smoothed = { ...point };
    this.lastStamped = { ...point };
    this.residualDist = 0;
    this.lastAngle = 0;
    this.lastTime = performance.now();
    this.smoothedSpeed = 0;
    this.alphaLock = alphaLock;
    stampOrganicDab(ctx, point.x, point.y, point.pressure, settings, 0, {
      angle: 0,
      speed: 0,
      alphaLock,
      smudgeFrom: null,
    });
  }

  move(ctx: CanvasRenderingContext2D, rawPoint: StrokePoint, settings: BrushSettings) {
    if (!this.smoothed || !this.lastStamped || !this.lastRaw) {
      this.begin(ctx, rawPoint, settings, this.alphaLock);
      return;
    }

    const now = performance.now();
    const dt = Math.max(4, now - this.lastTime);
    this.lastTime = now;

    const preset = BRUSH_PRESETS[settings.preset];
    const smoothNorm = Math.min(0.92, Math.max(0, settings.smoothing / 115));
    const alphaPos = 1 - smoothNorm * 0.86;
    const alphaPress = 0.28;

    const nextSmoothed: StrokePoint = {
      x: this.smoothed.x + (rawPoint.x - this.smoothed.x) * alphaPos,
      y: this.smoothed.y + (rawPoint.y - this.smoothed.y) * alphaPos,
      pressure: this.smoothed.pressure + (rawPoint.pressure - this.smoothed.pressure) * alphaPress,
    };

    const p0 = this.lastStamped;
    const p1 = nextSmoothed;
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 0.25) {
      this.smoothed = nextSmoothed;
      this.lastRaw = rawPoint;
      return;
    }

    const instantAngle = Math.atan2(dy, dx);
    // Smooth angle wrap-safe blend
    const da = Math.atan2(Math.sin(instantAngle - this.lastAngle), Math.cos(instantAngle - this.lastAngle));
    this.lastAngle += da * 0.45;
    const instSpeed = (dist / dt) * 16; // px per ~60fps tick
    this.smoothedSpeed = this.smoothedSpeed * 0.65 + instSpeed * 0.35;

    const baseSize = settings.preset === 'eraser' ? settings.eraserSize : settings.size;
    const customTip = settings.preset !== 'eraser' ? getCustomBrushTip(settings.customBrushId) : null;
    const effectiveSpacing = Math.max(
      0.02,
      Math.min(0.45, settings.spacingOverride ?? (customTip ? customTip.spacing : preset.spacing))
    );
    const step = Math.max(0.28, baseSize * effectiveSpacing);

    const traveled = this.residualDist;
    let d = step - traveled;
    let prevX = p0.x;
    let prevY = p0.y;

    while (d <= dist) {
      const t = d / dist;
      const sx = p0.x + dx * t;
      const sy = p0.y + dy * t;
      const sp = p0.pressure + (p1.pressure - p0.pressure) * t;
      stampOrganicDab(ctx, sx, sy, sp, settings, 0, {
        angle: this.lastAngle,
        speed: this.smoothedSpeed,
        alphaLock: this.alphaLock,
        smudgeFrom: { x: prevX, y: prevY },
      });
      prevX = sx;
      prevY = sy;
      d += step;
    }

    this.residualDist = dist - (d - step);
    this.lastStamped = nextSmoothed;
    this.smoothed = nextSmoothed;
    this.lastRaw = rawPoint;
  }

  end(ctx: CanvasRenderingContext2D, rawPoint: StrokePoint, settings: BrushSettings) {
    if (this.smoothed) {
      const preset = BRUSH_PRESETS[settings.preset] ?? BRUSH_PRESETS.pencil_2b;
      const taperAmt = settings.taperStrength ?? (preset.taperEnds ? 85 : 0);
      const hasTaper = taperAmt > 10;
      const pEnd = hasTaper ? Math.min(rawPoint.pressure, 0.45) : rawPoint.pressure;
      const midPt: StrokePoint = {
        x: this.smoothed.x + (rawPoint.x - this.smoothed.x) * 0.45,
        y: this.smoothed.y + (rawPoint.y - this.smoothed.y) * 0.45,
        pressure: hasTaper ? Math.max(0.04, pEnd * 0.52) : rawPoint.pressure,
      };
      this.move(ctx, midPt, settings);
      if (hasTaper) {
        const taperPt2: StrokePoint = {
          x: this.smoothed.x + (rawPoint.x - this.smoothed.x) * 0.78,
          y: this.smoothed.y + (rawPoint.y - this.smoothed.y) * 0.78,
          pressure: Math.max(0.015, pEnd * 0.22),
        };
        this.move(ctx, taperPt2, settings);
        const tailPt: StrokePoint = {
          x: rawPoint.x,
          y: rawPoint.y,
          pressure: Math.max(0.006, pEnd * 0.05),
        };
        this.move(ctx, tailPt, settings);
      }
    }
    this.lastRaw = null;
    this.smoothed = null;
    this.lastStamped = null;
    this.residualDist = 0;
  }
}

/**
 * Live Krita-style Brush Scratchpad Preview:
 * Renders an expressive tapered S-curve stroke on a crisp paper card whenever brush settings change.
 */
export function renderBrushPreviewToCanvas(
  canvas: HTMLCanvasElement,
  settings: BrushSettings
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h);

  // Subtle paper grid so eraser / smudge / marker opacity are clearly legible
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  for (let gx = 16; gx < w; gx += 16) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }

  // If eraser or smudge, pre-paint a soft charcoal/ink swatch underneath so user sees the effect!
  if (settings.preset === 'eraser' || settings.preset === 'smudge') {
    const baseSwatch: BrushSettings = {
      ...settings,
      preset: 'charcoal',
      color: '#1e293b',
      size: 16,
      opacity: 0.78,
      grain: 75,
      smoothing: 0,
    };
    const prep = new OrganicBrushStroke();
    prep.begin(ctx, { x: w * 0.14, y: h * 0.56, pressure: 0.75 }, baseSwatch);
    for (let i = 1; i <= 24; i++) {
      const t = i / 24;
      prep.move(
        ctx,
        {
          x: w * (0.14 + t * 0.72),
          y: h * (0.56 - Math.sin(t * Math.PI * 1.4) * 0.14),
          pressure: 0.8,
        },
        baseSwatch
      );
    }
    prep.end(ctx, { x: w * 0.86, y: h * 0.42, pressure: 0.5 }, baseSwatch);
  }

  // Clamp preview size slightly so huge 60px brushes still display their texture cleanly
  const previewSettings: BrushSettings = {
    ...settings,
    size: Math.min(26, settings.size),
    eraserSize: Math.min(24, settings.eraserSize),
    smoothing: Math.min(35, settings.smoothing),
  };

  const stroke = new OrganicBrushStroke();
  const steps = 38;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = w * (0.1 + t * 0.8);
    const y = h * 0.5 + Math.sin(t * Math.PI * 2) * (h * 0.26);
    // Smooth pressure swell: 0.14 -> 1.0 -> 0.12
    const pressure = 0.12 + Math.sin(t * Math.PI) * 0.88;
    const pt = { x, y, pressure };
    if (i === 0) stroke.begin(ctx, pt, previewSettings);
    else if (i === steps) stroke.end(ctx, pt, previewSettings);
    else stroke.move(ctx, pt, previewSettings);
  }
}

/**
 * Renders editable Vector Strokes:
 * Smooth quadratic splines with variable pressure, zero beading, tangent-aligned dabs,
 * full preset inheritance (pencil_2b, charcoal, gpen, sumi, etc.) AND imported Krita/ABR/GBR tips.
 */
export function renderVectorStrokesToCtx(
  ctx: CanvasRenderingContext2D,
  strokes: VectorStroke[],
  showNodes: boolean,
  activeStrokeIdx = -1,
  activeNodeIdx = -1
) {
  for (let si = 0; si < strokes.length; si++) {
    const st = strokes[si];
    if (!st.points.length) continue;

    const chosenPreset: BrushPresetId = st.preset ?? (st.textured ? 'pencil_2b' : 'gpen');
    const presetCfg = BRUSH_PRESETS[chosenPreset] ?? BRUSH_PRESETS.pencil_2b;
    const customTip = getCustomBrushTip(st.customBrushId);
    const settings: BrushSettings = {
      preset: chosenPreset,
      customBrushId: st.customBrushId,
      color: st.color,
      size: st.size,
      eraserSize: st.size,
      opacity: st.opacity,
      grain: st.textured || customTip ? st.grain : 0,
      smoothing: 0,
      pressureSize: true,
      pressureOpacity: st.textured || Boolean(customTip),
      spacingOverride: st.spacingOverride,
      hardnessOverride: st.hardnessOverride,
      taperStrength: st.taperStrength,
      minSizeRatio: st.minSizeRatio,
      tipSharpness: st.tipSharpness,
      scatterOverride: st.scatterOverride,
      jitterAngleOverride: st.jitterAngleOverride,
      followStrokeOverride: st.followStrokeOverride,
    };

    const taperPct = (st.taperStrength ?? (presetCfg.taperEnds ? 82 : 0)) / 100;

    if (st.points.length === 1) {
      stampOrganicDab(ctx, st.points[0].x, st.points[0].y, st.points[0].p, settings, si * 13);
    } else {
      const spacingMult = Math.max(
        0.015,
        Math.min(0.4, st.spacingOverride ?? (customTip ? customTip.spacing : presetCfg.spacing))
      );
      const step = Math.max(0.2, st.size * spacingMult);
      const pts = st.points;
      let residual = 0;
      let prevX = pts[0].x;
      let prevY = pts[0].y;

      for (let k = 0; k < pts.length; k++) {
        const a = k === 0 ? pts[0] : pts[k - 1];
        const b = pts[k];
        const c = k + 1 < pts.length ? pts[k + 1] : pts[k];
        const mx0 = k === 0 ? a.x : (a.x + b.x) / 2;
        const my0 = k === 0 ? a.y : (a.y + b.y) / 2;
        const mp0 = k === 0 ? a.p : (a.p + b.p) / 2;
        const mx1 = k + 1 < pts.length ? (b.x + c.x) / 2 : b.x;
        const my1 = k + 1 < pts.length ? (b.y + c.y) / 2 : b.y;
        const mp1 = k + 1 < pts.length ? (b.p + c.p) / 2 : b.p;

        const approxLen = Math.hypot(b.x - mx0, b.y - my0) + Math.hypot(mx1 - b.x, my1 - b.y);
        const samples = Math.max(2, Math.ceil(approxLen / step));

        for (let s = 0; s <= samples; s++) {
          if (k > 0 && s === 0) continue;
          const t = s / samples;
          const inv = 1 - t;
          const qx = inv * inv * mx0 + 2 * inv * t * b.x + t * t * mx1;
          const qy = inv * inv * my0 + 2 * inv * t * b.y + t * t * my1;
          let qp = inv * inv * mp0 + 2 * inv * t * b.p + t * t * mp1;

          // Calligraphic needle-tip vector tapering at stroke entry & exit
          if (taperPct > 0.04 && pts.length >= 2) {
            const globalU = (k + t) / pts.length;
            const headFade = globalU < 0.14 ? Math.max(0.02, globalU / 0.14) : 1;
            const tailFade = globalU > 0.82 ? Math.max(0.015, (1 - globalU) / 0.18) : 1;
            const endMul = 1 - taperPct + taperPct * Math.min(headFade, tailFade);
            qp = Math.max(0.01, qp * endMul);
          }

          if (residual <= 0 || s === samples) {
            const dx = qx - prevX;
            const dy = qy - prevY;
            const ang = Math.hypot(dx, dy) > 0.05 ? Math.atan2(dy, dx) : 0;
            stampOrganicDab(ctx, qx, qy, qp, settings, si * 13, { angle: ang });
            prevX = qx;
            prevY = qy;
            residual = step;
          }
          residual -= approxLen / samples;
        }
      }
    }

    if (showNodes) {
      ctx.save();
      for (let pi = 0; pi < st.points.length; pi++) {
        const q = st.points[pi];
        const isHot = si === activeStrokeIdx && pi === activeNodeIdx;
        ctx.fillStyle = isHot ? '#f59e0b' : '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(q.x, q.y, isHot ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

/**
 * Manga FX: Radial Focus Lines (Shuchu-sen) centered at (cx, cy)
 */
export function stampFocusLinesToCtx(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  innerRadius = 110,
  count = 90
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const outerR = Math.hypot(w, h) * 1.15;

  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const baseAng = (i / count) * Math.PI * 2;
    const jitterAng = baseAng + (hash2D(i * 1.7, cx) - 0.5) * 0.04;
    const r0 = innerRadius * (0.8 + hash2D(i * 3.1, cy) * 0.55);
    const halfSpread = (0.004 + hash2D(cx + i, cy) * 0.011);

    const x0 = cx + Math.cos(jitterAng) * r0;
    const y0 = cy + Math.sin(jitterAng) * r0;
    const x1 = cx + Math.cos(jitterAng - halfSpread) * outerR;
    const y1 = cy + Math.sin(jitterAng - halfSpread) * outerR;
    const x2 = cx + Math.cos(jitterAng + halfSpread) * outerR;
    const y2 = cy + Math.sin(jitterAng + halfSpread) * outerR;

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Manga FX: Directional Speed Lines (Koka-sen) along vector (x0,y0) -> (x1,y1)
 */
export function stampSpeedLinesToCtx(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  lineCount = 46
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(40, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const spread = Math.max(ctx.canvas.width, ctx.canvas.height) * 0.65;

  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < lineCount; i++) {
    const offset = ((i / (lineCount - 1)) - 0.5) * spread + (hash2D(i * 2.3, x0) - 0.5) * 18;
    const shift = (hash2D(y0, i * 4.1) - 0.5) * len * 0.45;
    const sx = x0 + nx * offset + ux * shift;
    const sy = y0 + ny * offset + uy * shift;
    const l = len * (0.65 + hash2D(i, y1) * 0.7);
    const ex = sx + ux * l;
    const ey = sy + uy * l;
    const thick = 0.8 + hash2D(x1, i * 5.3) * 2.6;

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex + nx * thick, ey + ny * thick);
    ctx.lineTo(ex - nx * thick, ey - ny * thick);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string,
  tolerance = 36,
  alphaLock = false
): boolean {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const idx0 = (sy * w + sx) * 4;
  const tr = data[idx0];
  const tg = data[idx0 + 1];
  const tb = data[idx0 + 2];
  const ta = data[idx0 + 3];

  if (alphaLock && ta <= 8) return false;

  const [fr, fg, fb] = parseHexRgb(fillHex);
  const fa = alphaLock ? ta : 255;

  if (
    Math.abs(tr - fr) < 4 &&
    Math.abs(tg - fg) < 4 &&
    Math.abs(tb - fb) < 4 &&
    Math.abs(ta - fa) < 4
  ) {
    return false;
  }

  const visited = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;
  stack[sp++] = sy * w + sx;

  const matches = (pos: number): boolean => {
    const i = pos * 4;
    if (alphaLock && data[i + 3] <= 8) return false;
    return (
      Math.abs(data[i] - tr) <= tolerance &&
      Math.abs(data[i + 1] - tg) <= tolerance &&
      Math.abs(data[i + 2] - tb) <= tolerance &&
      Math.abs(data[i + 3] - ta) <= tolerance
    );
  };

  while (sp > 0) {
    const pos = stack[--sp];
    if (visited[pos]) continue;
    visited[pos] = 1;
    if (!matches(pos)) continue;

    const i = pos * 4;
    data[i] = fr;
    data[i + 1] = fg;
    data[i + 2] = fb;
    data[i + 3] = fa;

    const x = pos % w;
    const y = (pos - x) / w;
    if (x > 0 && !visited[pos - 1]) stack[sp++] = pos - 1;
    if (x < w - 1 && !visited[pos + 1]) stack[sp++] = pos + 1;
    if (y > 0 && !visited[pos - w]) stack[sp++] = pos - w;
    if (y < h - 1 && !visited[pos + w]) stack[sp++] = pos + w;
  }

  ctx.putImageData(img, 0, 0);
  return true;
}

/**
 * Manga / Anime VFX: Jagged Impact Starburst Flash centered at (cx, cy)
 */
export function stampImpactFlashToCtx(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  radius = 120
) {
  ctx.save();
  const spikes = 22;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const ang = (i / (spikes * 2)) * Math.PI * 2;
    const jit = 0.72 + hash2D(i * 4.3, cx + cy) * 0.55;
    const r = (i % 2 === 0 ? radius : radius * 0.34) * jit;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner sharp energy sparks
  ctx.fillStyle = color;
  for (let i = 0; i < 12; i++) {
    const ang = hash2D(i * 7.1, cx) * Math.PI * 2;
    const dist = radius * (0.45 + hash2D(cy, i * 2.9) * 0.85);
    const sz = 2 + hash2D(i, cx) * 4;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, sz, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Anime / Manga VFX: Energy Sparks & Aura Cluster
 */
export function stampAuraParticlesToCtx(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  radius = 90
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  for (let i = 0; i < 28; i++) {
    const ang = hash2D(i * 2.7, cx) * Math.PI * 2;
    const dist = hash2D(cy, i * 5.1) * radius;
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist - hash2D(i, cx) * 28;
    const r = 1.5 + hash2D(cx, i * 3.3) * 5;

    ctx.globalAlpha = 0.25 + hash2D(i, cy) * 0.65;
    if (i % 3 === 0) {
      // Diamond sparkle
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.8);
      ctx.lineTo(x + r * 0.9, y);
      ctx.lineTo(x, y + r * 1.8);
      ctx.lineTo(x - r * 0.9, y);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Renders 1/2/3-Point Perspective Rays, Locked Level Ruler (0°/90°),
 * Free Parallel Direction Ruler, Horizon Line & Rule of Thirds
 */
export function renderPerspectiveGuidesToCtx(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  guide: PerspectiveGuideState
) {
  ctx.save();

  if (guide.showRuleOfThirds) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    for (const f of [1 / 3, 2 / 3]) {
      ctx.beginPath();
      ctx.moveTo(w * f, 0);
      ctx.lineTo(w * f, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, h * f);
      ctx.lineTo(w, h * f);
      ctx.stroke();
    }
  }

  // Strictly Locked Level Ruler (0° Horizontal / 90° Vertical — never tilts!)
  if (guide.levelRule?.enabled) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.42)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    const step = 96;
    if (guide.levelRule.axis === 'h') {
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else {
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.9)';
    ctx.fillRect(10, 10, 178, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(
      guide.levelRule.axis === 'h' ? 'NÍVEL TRAVADO · HORIZONTAL 0°' : 'NÍVEL TRAVADO · VERTICAL 90°',
      16,
      25
    );
    ctx.restore();
  }

  // Free Parallel Direction Ruler (fixed arbitrary angleDeg across whole sheet)
  if (guide.parallelRule?.enabled) {
    ctx.save();
    const rad = (guide.parallelRule.angleDeg * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const nx = -uy;
    const ny = ux;
    const cx = w / 2;
    const cy = h / 2;
    const diag = Math.hypot(w, h);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.44)';
    ctx.lineWidth = 1;
    ctx.setLineDash([7, 5]);
    for (let off = -diag; off <= diag; off += 92) {
      const mx = cx + nx * off;
      const my = cy + ny * off;
      ctx.beginPath();
      ctx.moveTo(mx - ux * diag, my - uy * diag);
      ctx.lineTo(mx + ux * diag, my + uy * diag);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const topY = guide.levelRule?.enabled ? 38 : 10;
    ctx.fillStyle = 'rgba(16, 185, 129, 0.92)';
    ctx.fillRect(10, topY, 176, 22);
    ctx.fillStyle = '#06281e';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`RÉGUA PARALELA · ${Math.round(guide.parallelRule.angleDeg)}°`, 16, topY + 15);
    ctx.restore();
  }

  // Static Visual Dashed Level Guide ("tracejadinho visual" — never locks/snaps brush strokes)
  if (guide.visualLevel?.enabled) {
    ctx.save();
    const px = Math.max(0.02, Math.min(0.98, guide.visualLevel.x)) * w;
    const py = Math.max(0.02, Math.min(0.98, guide.visualLevel.y)) * h;
    const rad = ((guide.visualLevel.angleDeg ?? 0) * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const diag = Math.hypot(w, h) * 1.3;

    ctx.strokeStyle = 'rgba(249, 115, 22, 0.88)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(px - ux * diag, py - uy * diag);
    ctx.lineTo(px + ux * diag, py + uy * diag);
    ctx.stroke();

    // Small perpendicular center tick & draggable handle ring
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px + uy * 10, py - ux * 10);
    ctx.lineTo(px - uy * 10, py + ux * 10);
    ctx.stroke();

    ctx.fillStyle = 'rgba(249, 115, 22, 0.95)';
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const ang = Math.round(guide.visualLevel.angleDeg ?? 0);
    const lbl = ang === 0 || Math.abs(ang) === 180 ? '0° Horiz.' : Math.abs(ang) === 90 ? '90° Vert.' : `${ang}°`;
    ctx.font = 'bold 10px sans-serif';
    ctx.fillStyle = 'rgba(18, 20, 26, 0.82)';
    ctx.fillRect(px + 10, py - 18, 56, 16);
    ctx.fillStyle = '#fdba74';
    ctx.fillText(lbl, px + 14, py - 6);
    ctx.restore();
  }

  if (!guide.enabled || guide.mode === 'off') {
    ctx.restore();
    return;
  }

  const hy = guide.horizonY * h;
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, hy);
  ctx.lineTo(w, hy);
  ctx.stroke();

  const drawRays = (vxNorm: number, vyNorm: number, stroke: string, label: string) => {
    const vx = vxNorm * w;
    const vy = vyNorm * h;
    const maxLen = Math.hypot(w, h) * 1.8;
    const rays = 18;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      ctx.lineTo(vx + Math.cos(ang) * maxLen, vy + Math.sin(ang) * maxLen);
      ctx.stroke();
    }

    const hx = Math.max(12, Math.min(w - 12, vx));
    const hyClamped = Math.max(12, Math.min(h - 12, vy));
    ctx.fillStyle = stroke.replace(/[\d.]+\)$/, '0.95)');
    ctx.beginPath();
    ctx.arc(hx, hyClamped, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(label, hx + 10, hyClamped + 3);
  };

  drawRays(guide.vp1.x, guide.horizonY, 'rgba(56, 189, 248, 0.32)', 'PF1');
  if (guide.mode === '2pt' || guide.mode === '3pt') {
    drawRays(guide.vp2.x, guide.horizonY, 'rgba(52, 211, 153, 0.32)', 'PF2');
  }
  if (guide.mode === '3pt') {
    drawRays(guide.vp3.x, guide.vp3.y, 'rgba(244, 114, 182, 0.28)', 'PF3');
  }

  ctx.restore();
}

/**
 * Snaps current pointer position along either Horizon, Vertical, or active Vanishing Point ray from start
 */
export function snapPointToPerspective(
  start: { x: number; y: number },
  cur: { x: number; y: number },
  w: number,
  h: number,
  guide: PerspectiveGuideState
): { x: number; y: number } {
  const dx = cur.x - start.x;
  const dy = cur.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len < 3) return cur;

  const candidates: { ux: number; uy: number }[] = [
    { ux: 1, uy: 0 },
    { ux: 0, uy: 1 },
  ];

  if (guide.enabled && guide.mode !== 'off') {
    const vps = [{ x: guide.vp1.x * w, y: guide.horizonY * h }];
    if (guide.mode === '2pt' || guide.mode === '3pt') {
      vps.push({ x: guide.vp2.x * w, y: guide.horizonY * h });
    }
    if (guide.mode === '3pt') {
      vps.push({ x: guide.vp3.x * w, y: guide.vp3.y * h });
    }
    for (const vp of vps) {
      const vx = vp.x - start.x;
      const vy = vp.y - start.y;
      const vl = Math.hypot(vx, vy);
      if (vl > 4) candidates.push({ ux: vx / vl, uy: vy / vl });
    }
  }

  let bestProj = cur;
  let bestScore = -1;
  for (const c of candidates) {
    const dot = dx * c.ux + dy * c.uy;
    const score = Math.abs(dot) / len;
    if (score > bestScore) {
      bestScore = score;
      bestProj = { x: start.x + c.ux * dot, y: start.y + c.uy * dot };
    }
  }
  return bestProj;
}

/**
 * Projects any brush / vector / line point against active Locked Level Ruler or Free Parallel Direction Ruler.
 */
export function snapStrokePointToRulers(
  start: { x: number; y: number },
  cur: { x: number; y: number },
  w: number,
  h: number,
  guide: PerspectiveGuideState,
  includePerspSnap = false
): { x: number; y: number } {
  if (guide.levelRule?.enabled) {
    return guide.levelRule.axis === 'h'
      ? { x: cur.x, y: start.y }
      : { x: start.x, y: cur.y };
  }
  if (guide.parallelRule?.enabled) {
    const rad = (guide.parallelRule.angleDeg * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const dot = (cur.x - start.x) * ux + (cur.y - start.y) * uy;
    return { x: start.x + ux * dot, y: start.y + uy * dot };
  }
  if (includePerspSnap && guide.enabled && guide.mode !== 'off' && guide.snapToGuide) {
    return snapPointToPerspective(start, cur, w, h, guide);
  }
  return cur;
}

