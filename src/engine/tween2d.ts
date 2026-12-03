import { AnimCamera2D, EaseType, VectorPoint, VectorStroke } from '../types/studio';

export function applyEaseCurve(rawT: number, ease: EaseType = 'easeInOut'): number {
  const clamped = Math.max(0, Math.min(1, rawT));
  if (ease === 'step') return clamped >= 1 ? 1 : 0;
  if (ease === 'linear') return clamped;
  if (ease === 'easeIn') return clamped * clamped * clamped;
  if (ease === 'easeOut') return 1 - Math.pow(1 - clamped, 3);
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
  } else if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
  }
  return [17, 19, 24];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${clampByte(r)}${clampByte(g)}${clampByte(b)}`;
}

function lerpColorHex(hexA: string, hexB: string, t: number): string {
  if (t <= 0) return hexA;
  if (t >= 1) return hexB;
  const [r0, g0, b0] = parseHexToRgb(hexA);
  const [r1, g1, b1] = parseHexToRgb(hexB);
  return rgbToHex(r0 + (r1 - r0) * t, g0 + (g1 - g0) * t, b0 + (b1 - b0) * t);
}

/**
 * Resamples a polyline of VectorPoint evenly by arc length to an exact targetCount.
 */
export function resampleVectorPoints(points: VectorPoint[], targetCount: number): VectorPoint[] {
  const n = Math.max(2, Math.round(targetCount));
  if (!points || points.length === 0) return [];
  if (points.length === 1) {
    return Array.from({ length: n }, () => ({ ...points[0] }));
  }

  const cumDist: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    total += Math.hypot(dx, dy);
    cumDist.push(total);
  }

  if (total < 1e-5) {
    return Array.from({ length: n }, (_, idx) => {
      const src = points[Math.min(points.length - 1, Math.floor((idx / (n - 1)) * (points.length - 1)))];
      return { ...src };
    });
  }

  const out: VectorPoint[] = [];
  let segIdx = 0;
  for (let k = 0; k < n; k++) {
    const targetD = (k / (n - 1)) * total;
    while (segIdx < cumDist.length - 2 && cumDist[segIdx + 1] < targetD) {
      segIdx++;
    }
    const d0 = cumDist[segIdx];
    const d1 = cumDist[segIdx + 1];
    const span = Math.max(1e-6, d1 - d0);
    const localT = Math.max(0, Math.min(1, (targetD - d0) / span));
    const p0 = points[segIdx];
    const p1 = points[segIdx + 1];
    out.push({
      x: p0.x + (p1.x - p0.x) * localT,
      y: p0.y + (p1.y - p0.y) * localT,
      p: p0.p + (p1.p - p0.p) * localT,
    });
  }
  return out;
}

function strokeCentroid(st: VectorStroke): { x: number; y: number } {
  if (!st.points.length) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const pt of st.points) {
    sx += pt.x;
    sy += pt.y;
  }
  return { x: sx / st.points.length, y: sy / st.points.length };
}

/**
 * Morphs two frames' VectorStroke lists smoothly at normalized progress rawT in [0, 1].
 * Supports matching stroke counts directly and gracefully fades/collapses extra strokes if counts differ.
 */
export function interpolateVectorStrokes(
  strokesA: VectorStroke[],
  strokesB: VectorStroke[],
  rawT: number,
  ease: EaseType = 'easeInOut',
  idPrefix = 'tween'
): VectorStroke[] {
  const t = applyEaseCurve(rawT, ease);
  if (t <= 0) {
    return strokesA.map((s, idx) => ({
      ...s,
      id: `${idPrefix}_${idx}`,
      points: s.points.map((pt) => ({ ...pt })),
    }));
  }
  if (t >= 1) {
    return strokesB.map((s, idx) => ({
      ...s,
      id: `${idPrefix}_${idx}`,
      points: s.points.map((pt) => ({ ...pt })),
    }));
  }

  const count = Math.max(strokesA.length, strokesB.length);
  const result: VectorStroke[] = [];

  for (let i = 0; i < count; i++) {
    const sa = strokesA[i];
    const sb = strokesB[i];
    if (sa && sb) {
      const sampleCount = Math.max(8, Math.min(96, Math.max(sa.points.length, sb.points.length)));
      const ptsA = resampleVectorPoints(sa.points, sampleCount);
      const ptsB = resampleVectorPoints(sb.points, sampleCount);
      const morphedPts: VectorPoint[] = ptsA.map((pa, pi) => {
        const pb = ptsB[pi];
        return {
          x: pa.x + (pb.x - pa.x) * t,
          y: pa.y + (pb.y - pa.y) * t,
          p: pa.p + (pb.p - pa.p) * t,
        };
      });
      const base = t < 0.5 ? sa : sb;
      result.push({
        ...base,
        id: `${idPrefix}_${i}`,
        points: morphedPts,
        color: lerpColorHex(sa.color, sb.color, t),
        size: sa.size + (sb.size - sa.size) * t,
        opacity: Math.max(0.02, Math.min(1, sa.opacity + (sb.opacity - sa.opacity) * t)),
        grain: sa.grain + (sb.grain - sa.grain) * t,
      });
    } else if (sa && !sb) {
      // Fade out and shrink toward centroid
      const c = strokeCentroid(sa);
      const opacity = sa.opacity * (1 - t);
      if (opacity > 0.02) {
        result.push({
          ...sa,
          id: `${idPrefix}_${i}`,
          opacity,
          points: sa.points.map((pt) => ({
            x: pt.x + (c.x - pt.x) * (t * 0.35),
            y: pt.y + (c.y - pt.y) * (t * 0.35),
            p: pt.p * (1 - t * 0.5),
          })),
        });
      }
    } else if (!sa && sb) {
      // Fade in from centroid
      const c = strokeCentroid(sb);
      const opacity = sb.opacity * t;
      if (opacity > 0.02) {
        result.push({
          ...sb,
          id: `${idPrefix}_${i}`,
          opacity,
          points: sb.points.map((pt) => ({
            x: c.x + (pt.x - c.x) * (0.65 + t * 0.35),
            y: c.y + (pt.y - c.y) * (0.65 + t * 0.35),
            p: pt.p * (0.5 + t * 0.5),
          })),
        });
      }
    }
  }

  return result;
}

export interface LayerTransformTweenParams {
  dx: number;
  dy: number;
  rotDeg: number;
  scale: number;
  opacity: number;
}

export function interpolateLayerTransformParams(
  start: LayerTransformTweenParams,
  end: LayerTransformTweenParams,
  rawT: number,
  ease: EaseType = 'easeInOut'
): LayerTransformTweenParams {
  const t = applyEaseCurve(rawT, ease);
  return {
    dx: start.dx + (end.dx - start.dx) * t,
    dy: start.dy + (end.dy - start.dy) * t,
    rotDeg: start.rotDeg + (end.rotDeg - start.rotDeg) * t,
    scale: start.scale + (end.scale - start.scale) * t,
    opacity: Math.max(0, Math.min(1, start.opacity + (end.opacity - start.opacity) * t)),
  };
}

export function interpolateCamera2D(
  camA: AnimCamera2D,
  camB: AnimCamera2D,
  rawT: number,
  ease: EaseType = 'easeInOut'
): AnimCamera2D {
  const t = applyEaseCurve(rawT, ease);
  return {
    x: camA.x + (camB.x - camA.x) * t,
    y: camA.y + (camB.y - camA.y) * t,
    zoom: camA.zoom + (camB.zoom - camA.zoom) * t,
    rot: camA.rot + (camB.rot - camA.rot) * t,
  };
}
