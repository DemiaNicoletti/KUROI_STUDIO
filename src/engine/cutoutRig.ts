import {
  CutoutBone,
  CutoutIKKey,
  CutoutIKTarget,
  CutoutKeyframe,
  CutoutRigState,
  EaseType,
} from '../types/studio';

export interface WorldBoneTransform {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  worldAngleRad: number;
  bone: CutoutBone;
}

export function createDefaultCutoutRig(canvasW: number, canvasH: number): CutoutRigState {
  const cx = canvasW / 2;
  const cy = canvasH * 0.56;

  const bones: CutoutBone[] = [
    {
      id: 'pelvis',
      name: 'Pelve (Raiz)',
      parentId: null,
      x: cx,
      y: cy,
      length: 40,
      angle: -90,
      width: 54,
      color: '#34415e',
      shape: 'pelvis',
      zOrder: 5,
    },
    {
      id: 'torso',
      name: 'Tronco',
      parentId: 'pelvis',
      x: 40,
      y: 0,
      length: 92,
      angle: 0,
      width: 66,
      color: '#4f6ab3',
      shape: 'torso',
      zOrder: 6,
    },
    {
      id: 'head',
      name: 'Cabeça',
      parentId: 'torso',
      x: 102,
      y: 0,
      length: 68,
      angle: 0,
      width: 58,
      color: '#e2cbbd',
      shape: 'head',
      zOrder: 8,
    },
    // Left Arm (behind torso)
    {
      id: 'upperArmL',
      name: 'Braço Esq.',
      parentId: 'torso',
      x: 80,
      y: -36,
      length: 66,
      angle: 145,
      width: 22,
      color: '#637bc2',
      shape: 'limb',
      zOrder: 2,
    },
    {
      id: 'forearmL',
      name: 'Antebraço Esq.',
      parentId: 'upperArmL',
      x: 66,
      y: 0,
      length: 60,
      angle: 22,
      width: 19,
      color: '#e2cbbd',
      shape: 'limb',
      zOrder: 2,
    },
    {
      id: 'handL',
      name: 'Mão Esq.',
      parentId: 'forearmL',
      x: 60,
      y: 0,
      length: 22,
      angle: 8,
      width: 18,
      color: '#e2cbbd',
      shape: 'hand',
      zOrder: 2,
    },
    // Right Arm (in front)
    {
      id: 'upperArmR',
      name: 'Braço Dir.',
      parentId: 'torso',
      x: 80,
      y: 36,
      length: 66,
      angle: -145,
      width: 22,
      color: '#718be0',
      shape: 'limb',
      zOrder: 9,
    },
    {
      id: 'forearmR',
      name: 'Antebraço Dir.',
      parentId: 'upperArmR',
      x: 66,
      y: 0,
      length: 60,
      angle: -25,
      width: 19,
      color: '#e2cbbd',
      shape: 'limb',
      zOrder: 10,
    },
    {
      id: 'handR',
      name: 'Mão Dir.',
      parentId: 'forearmR',
      x: 60,
      y: 0,
      length: 22,
      angle: -10,
      width: 18,
      color: '#e2cbbd',
      shape: 'hand',
      zOrder: 11,
    },
    // Left Leg
    {
      id: 'thighL',
      name: 'Coxa Esq.',
      parentId: 'pelvis',
      x: -4,
      y: -18,
      length: 78,
      angle: 170,
      width: 28,
      color: '#283147',
      shape: 'limb',
      zOrder: 3,
    },
    {
      id: 'shinL',
      name: 'Canela Esq.',
      parentId: 'thighL',
      x: 78,
      y: 0,
      length: 76,
      angle: 8,
      width: 22,
      color: '#20283a',
      shape: 'limb',
      zOrder: 3,
    },
    {
      id: 'footL',
      name: 'Pé Esq.',
      parentId: 'shinL',
      x: 76,
      y: 0,
      length: 28,
      angle: -88,
      width: 18,
      color: '#181d2b',
      shape: 'foot',
      zOrder: 3,
    },
    // Right Leg
    {
      id: 'thighR',
      name: 'Coxa Dir.',
      parentId: 'pelvis',
      x: -4,
      y: 18,
      length: 78,
      angle: -170,
      width: 28,
      color: '#303b54',
      shape: 'limb',
      zOrder: 7,
    },
    {
      id: 'shinR',
      name: 'Canela Dir.',
      parentId: 'thighR',
      x: 78,
      y: 0,
      length: 76,
      angle: -8,
      width: 22,
      color: '#252e44',
      shape: 'limb',
      zOrder: 7,
    },
    {
      id: 'footR',
      name: 'Pé Dir.',
      parentId: 'shinR',
      x: 76,
      y: 0,
      length: 28,
      angle: -92,
      width: 18,
      color: '#1c2233',
      shape: 'foot',
      zOrder: 7,
    },
  ];

  const state: CutoutRigState = {
    enabled: false,
    showOverlay: true,
    bones,
    rootOffset: { x: 0, y: 0 },
    ikTargets: {
      handL: { x: cx - 78, y: cy - 12, enabled: false, flip: false },
      handR: { x: cx + 78, y: cy - 12, enabled: false, flip: true },
      footL: { x: cx - 28, y: cy + 160, enabled: false, flip: true },
      footR: { x: cx + 28, y: cy + 160, enabled: false, flip: false },
    },
    keyframes: [],
    selectedBoneId: 'torso',
  };

  return state;
}

export function addCustomBoneToRig(
  rig: CutoutRigState,
  parentId: string,
  label: string
): CutoutRigState {
  const parent = rig.bones.find((b) => b.id === parentId) || rig.bones[0];
  const newId = `bone_${Math.random().toString(36).slice(2, 7)}`;
  const newBone: CutoutBone = {
    id: newId,
    name: label || `Peça ${rig.bones.length + 1}`,
    parentId: parent.id,
    x: parent.length,
    y: 0,
    length: 56,
    angle: 15,
    width: 24,
    color: '#38bdf8',
    shape: 'prop',
    zOrder: parent.zOrder + 1,
    imageScale: 1,
  };
  return {
    ...rig,
    enabled: true,
    bones: [...rig.bones, newBone],
    selectedBoneId: newId,
  };
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function computeCutoutWorldTransforms(
  bones: CutoutBone[],
  rootOffset: { x: number; y: number }
): Map<string, WorldBoneTransform> {
  const map = new Map<string, WorldBoneTransform>();
  const boneById = new Map(bones.map((b) => [b.id, b]));

  const resolve = (bone: CutoutBone): WorldBoneTransform => {
    const existing = map.get(bone.id);
    if (existing) return existing;

    let startX = bone.x + rootOffset.x;
    let startY = bone.y + rootOffset.y;
    let worldAngleRad = bone.angle * DEG2RAD;

    if (bone.parentId) {
      const parentBone = boneById.get(bone.parentId);
      if (parentBone) {
        const p = resolve(parentBone);
        const cos = Math.cos(p.worldAngleRad);
        const sin = Math.sin(p.worldAngleRad);
        startX = p.startX + bone.x * cos - bone.y * sin;
        startY = p.startY + bone.x * sin + bone.y * cos;
        worldAngleRad = p.worldAngleRad + bone.angle * DEG2RAD;
      }
    }

    const endX = startX + Math.cos(worldAngleRad) * bone.length;
    const endY = startY + Math.sin(worldAngleRad) * bone.length;

    const tr: WorldBoneTransform = {
      id: bone.id,
      startX,
      startY,
      endX,
      endY,
      worldAngleRad,
      bone,
    };
    map.set(bone.id, tr);
    return tr;
  };

  for (const b of bones) resolve(b);
  return map;
}

/**
 * 2-Bone Analytic Inverse Kinematics in 2D
 * Computes local angles for upper & lower limb bones to reach (targetX, targetY)
 */
export function solve2BoneIK2D(
  rootX: number,
  rootY: number,
  parentWorldAngleRad: number,
  L1: number,
  L2: number,
  targetX: number,
  targetY: number,
  flip: boolean
): { angle1Deg: number; angle2Deg: number } {
  const dx = targetX - rootX;
  const dy = targetY - rootY;
  const maxReach = Math.max(2, L1 + L2 - 0.5);
  const minReach = Math.abs(L1 - L2) + 0.5;
  const dist = Math.max(minReach, Math.min(maxReach, Math.hypot(dx, dy)));

  const baseAngle = Math.atan2(dy, dx);

  const cosA1 = Math.max(
    -1,
    Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist))
  );
  const a1 = Math.acos(cosA1);

  const cosA2 = Math.max(
    -1,
    Math.min(1, (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2))
  );
  const interiorA2 = Math.acos(cosA2);

  const dir = flip ? -1 : 1;
  const worldUpper = baseAngle + dir * a1;
  const localUpper = worldUpper - parentWorldAngleRad;
  const localLower = dir * (interiorA2 - Math.PI);

  return {
    angle1Deg: normalizeAngleDeg(localUpper * RAD2DEG),
    angle2Deg: normalizeAngleDeg(localLower * RAD2DEG),
  };
}

export function normalizeAngleDeg(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  return a;
}

export function applyAllIK2D(rig: CutoutRigState): CutoutBone[] {
  const bones = rig.bones.map((b) => ({ ...b }));
  const chainMap: Record<
    CutoutIKKey,
    { upper: string; lower: string; end: string }
  > = {
    handL: { upper: 'upperArmL', lower: 'forearmL', end: 'handL' },
    handR: { upper: 'upperArmR', lower: 'forearmR', end: 'handR' },
    footL: { upper: 'thighL', lower: 'shinL', end: 'footL' },
    footR: { upper: 'thighR', lower: 'shinR', end: 'footR' },
  };

  for (const key of Object.keys(chainMap) as CutoutIKKey[]) {
    const target = rig.ikTargets[key];
    if (!target || !target.enabled) continue;
    const { upper, lower } = chainMap[key];
    const world = computeCutoutWorldTransforms(bones, rig.rootOffset);
    const upperW = world.get(upper);
    const upperB = bones.find((b) => b.id === upper);
    const lowerB = bones.find((b) => b.id === lower);
    if (!upperW || !upperB || !lowerB) continue;

    const parentWorld = upperB.parentId
      ? world.get(upperB.parentId)?.worldAngleRad ?? 0
      : 0;

    const solved = solve2BoneIK2D(
      upperW.startX,
      upperW.startY,
      parentWorld,
      upperB.length,
      lowerB.length,
      target.x,
      target.y,
      target.flip
    );
    upperB.angle = solved.angle1Deg;
    lowerB.angle = solved.angle2Deg;
  }

  return bones;
}

function lerpAngleDeg(a: number, b: number, t: number): number {
  const diff = normalizeAngleDeg(b - a);
  return a + diff * t;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function evaluateCutoutRigAtFrame(
  rig: CutoutRigState,
  frameIndex: number
): CutoutRigState {
  if (!rig.keyframes.length) return rig;

  const sorted = [...rig.keyframes].sort((a, b) => a.frameIndex - b.frameIndex);
  const exact = sorted.find((k) => k.frameIndex === frameIndex);
  let baseAngles: Record<string, number> = {};
  let rootOffset = { ...rig.rootOffset };
  let ikTargets = { ...rig.ikTargets };

  if (exact) {
    baseAngles = exact.angles;
    rootOffset = { ...exact.rootOffset };
    ikTargets = JSON.parse(JSON.stringify(exact.ikTargets));
  } else if (frameIndex <= sorted[0].frameIndex) {
    baseAngles = sorted[0].angles;
    rootOffset = { ...sorted[0].rootOffset };
    ikTargets = JSON.parse(JSON.stringify(sorted[0].ikTargets));
  } else if (frameIndex >= sorted[sorted.length - 1].frameIndex) {
    const last = sorted[sorted.length - 1];
    baseAngles = last.angles;
    rootOffset = { ...last.rootOffset };
    ikTargets = JSON.parse(JSON.stringify(last.ikTargets));
  } else {
    let prev: CutoutKeyframe = sorted[0];
    let next: CutoutKeyframe = sorted[sorted.length - 1];
    for (let i = 0; i < sorted.length - 1; i++) {
      if (sorted[i].frameIndex <= frameIndex && sorted[i + 1].frameIndex >= frameIndex) {
        prev = sorted[i];
        next = sorted[i + 1];
        break;
      }
    }
    const span = Math.max(1, next.frameIndex - prev.frameIndex);
    const rawT = (frameIndex - prev.frameIndex) / span;
    const ease = prev.ease || 'easeInOut';
    const t =
      ease === 'step'
        ? 0
        : ease === 'linear'
        ? rawT
        : ease === 'easeIn'
        ? rawT * rawT * rawT
        : ease === 'easeOut'
        ? 1 - Math.pow(1 - rawT, 3)
        : easeInOutCubic(rawT);

    rootOffset = {
      x: prev.rootOffset.x + (next.rootOffset.x - prev.rootOffset.x) * t,
      y: prev.rootOffset.y + (next.rootOffset.y - prev.rootOffset.y) * t,
    };

    for (const b of rig.bones) {
      const a0 = prev.angles[b.id] ?? b.angle;
      const a1 = next.angles[b.id] ?? b.angle;
      baseAngles[b.id] = lerpAngleDeg(a0, a1, t);
    }

    const nextIk: Record<CutoutIKKey, CutoutIKTarget> = { ...rig.ikTargets };
    (['handL', 'handR', 'footL', 'footR'] as CutoutIKKey[]).forEach((k) => {
      const p0 = prev.ikTargets[k] ?? rig.ikTargets[k];
      const p1 = next.ikTargets[k] ?? rig.ikTargets[k];
      nextIk[k] = {
        x: p0.x + (p1.x - p0.x) * t,
        y: p0.y + (p1.y - p0.y) * t,
        enabled: p0.enabled && p1.enabled,
        flip: p0.flip,
      };
    });
    ikTargets = nextIk;
  }

  const nextRig: CutoutRigState = {
    ...rig,
    rootOffset,
    ikTargets,
    bones: rig.bones.map((b) => ({
      ...b,
      angle: baseAngles[b.id] ?? b.angle,
    })),
  };

  return {
    ...nextRig,
    bones: applyAllIK2D(nextRig),
  };
}

// Cache loaded custom bone images so rendering stays synchronous and 60fps
const imageCache = new Map<string, HTMLImageElement>();

export function getCachedBoneImage(src: string): HTMLImageElement | null {
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    imageCache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function renderCutoutRigToContext(
  ctx: CanvasRenderingContext2D,
  rig: CutoutRigState,
  drawOverlay: boolean
) {
  const solvedBones = applyAllIK2D(rig);
  const world = computeCutoutWorldTransforms(solvedBones, rig.rootOffset);

  const ordered = [...solvedBones].sort((a, b) => a.zOrder - b.zOrder);

  for (const b of ordered) {
    const w = world.get(b.id);
    if (!w) continue;

    ctx.save();
    ctx.translate(w.startX, w.startY);
    ctx.rotate(w.worldAngleRad);

    if (b.customImage) {
      const img = getCachedBoneImage(b.customImage);
      if (img) {
        const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
        const sc = b.imageScale ?? 1;
        const drawW = b.length * 1.15 * sc;
        const drawH = drawW * aspect;
        ctx.drawImage(img, -drawW * 0.08, -drawH / 2, drawW, drawH);
        ctx.restore();
        continue;
      }
    }

    ctx.fillStyle = b.color;
    ctx.strokeStyle = '#111520';
    ctx.lineWidth = 2;

    if (b.shape === 'head') {
      ctx.beginPath();
      ctx.ellipse(b.length * 0.52, 0, b.length * 0.52, b.width * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle manga face direction lines
      ctx.strokeStyle = 'rgba(17,21,32,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(b.length * 0.52, -b.width * 0.36);
      ctx.lineTo(b.length * 0.52, b.width * 0.36);
      ctx.moveTo(b.length * 0.2, 0);
      ctx.lineTo(b.length * 0.92, 0);
      ctx.stroke();
    } else if (b.shape === 'torso') {
      ctx.beginPath();
      ctx.roundRect(-4, -b.width / 2, b.length + 8, b.width, 16);
      ctx.fill();
      ctx.stroke();
    } else if (b.shape === 'pelvis') {
      ctx.beginPath();
      ctx.roundRect(-10, -b.width / 2, b.length + 14, b.width, 12);
      ctx.fill();
      ctx.stroke();
    } else if (b.shape === 'hand' || b.shape === 'foot') {
      ctx.beginPath();
      ctx.roundRect(0, -b.width / 2, b.length, b.width, 8);
      ctx.fill();
      ctx.stroke();
    } else {
      // Tapered capsule limb
      const r1 = b.width * 0.48;
      const r2 = b.width * 0.36;
      ctx.beginPath();
      ctx.moveTo(0, -r1);
      ctx.lineTo(b.length, -r2);
      ctx.arc(b.length, 0, r2, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(0, r1);
      ctx.arc(0, 0, r1, Math.PI / 2, -Math.PI / 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  if (drawOverlay && rig.showOverlay) {
    // Draw bone hierarchy & pivot joints
    for (const b of solvedBones) {
      const w = world.get(b.id);
      if (!w) continue;
      const isSel = rig.selectedBoneId === b.id;

      ctx.save();
      ctx.strokeStyle = isSel ? '#38bdf8' : 'rgba(255,255,255,0.65)';
      ctx.lineWidth = isSel ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(w.startX, w.startY);
      ctx.lineTo(w.endX, w.endY);
      ctx.stroke();

      // Joint pivot circle
      ctx.fillStyle = isSel ? '#38bdf8' : '#1b1e26';
      ctx.strokeStyle = isSel ? '#ffffff' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w.startX, w.startY, isSel ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Handle tip for FK dragging
      ctx.fillStyle = isSel ? '#f59e0b' : 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(w.endX, w.endY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw IK target crosshairs
    (['handL', 'handR', 'footL', 'footR'] as CutoutIKKey[]).forEach((k) => {
      const ik = rig.ikTargets[k];
      if (!ik.enabled) return;
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.fillStyle = 'rgba(245,158,11,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ik.x, ik.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ik.x - 15, ik.y);
      ctx.lineTo(ik.x + 15, ik.y);
      ctx.moveTo(ik.x, ik.y - 15);
      ctx.lineTo(ik.x, ik.y + 15);
      ctx.stroke();
      ctx.restore();
    });
  }
}

export function applyCutoutBodyStyle(
  rig: CutoutRigState,
  style: 'anime' | 'chibi' | 'hero'
): CutoutRigState {
  const scales: Record<string, { len: number; wid: number }> =
    style === 'chibi'
      ? {
          pelvis: { len: 28, wid: 52 },
          torso: { len: 56, wid: 58 },
          head: { len: 92, wid: 86 },
          upperArmL: { len: 42, wid: 22 },
          upperArmR: { len: 42, wid: 22 },
          forearmL: { len: 38, wid: 19 },
          forearmR: { len: 38, wid: 19 },
          thighL: { len: 44, wid: 28 },
          thighR: { len: 44, wid: 28 },
          shinL: { len: 42, wid: 24 },
          shinR: { len: 42, wid: 24 },
        }
      : style === 'hero'
      ? {
          pelvis: { len: 42, wid: 62 },
          torso: { len: 108, wid: 86 },
          head: { len: 64, wid: 54 },
          upperArmL: { len: 74, wid: 28 },
          upperArmR: { len: 74, wid: 28 },
          forearmL: { len: 66, wid: 24 },
          forearmR: { len: 66, wid: 24 },
          thighL: { len: 86, wid: 34 },
          thighR: { len: 86, wid: 34 },
          shinL: { len: 84, wid: 26 },
          shinR: { len: 84, wid: 26 },
        }
      : {
          pelvis: { len: 40, wid: 54 },
          torso: { len: 92, wid: 66 },
          head: { len: 68, wid: 58 },
          upperArmL: { len: 66, wid: 22 },
          upperArmR: { len: 66, wid: 22 },
          forearmL: { len: 60, wid: 19 },
          forearmR: { len: 60, wid: 19 },
          thighL: { len: 78, wid: 28 },
          thighR: { len: 78, wid: 28 },
          shinL: { len: 76, wid: 22 },
          shinR: { len: 76, wid: 22 },
        };

  const nextBones = rig.bones.map((b) => {
    const sc = scales[b.id];
    let nextX = b.x;
    if (b.parentId && scales[b.parentId]) {
      if (b.id === 'torso') nextX = scales[b.parentId].len;
      else if (b.id === 'head') nextX = scales[b.parentId].len + 10;
      else if (b.id === 'upperArmL' || b.id === 'upperArmR') nextX = scales[b.parentId].len * 0.85;
      else if (b.parentId !== 'pelvis') nextX = scales[b.parentId].len;
    }
    return sc ? { ...b, length: sc.len, width: sc.wid, x: nextX } : { ...b, x: nextX };
  });

  return { ...rig, enabled: true, bones: nextBones };
}

export function generateCutoutAnimPreset(
  rig: CutoutRigState,
  preset: 'idle' | 'walk' | 'attack' | 'jump',
  ease: EaseType = 'easeInOut'
): CutoutKeyframe[] {
  const baseAngles: Record<string, number> = {};
  rig.bones.forEach((b) => (baseAngles[b.id] = b.angle));
  const disabledIk = JSON.parse(JSON.stringify(rig.ikTargets));
  (['handL', 'handR', 'footL', 'footR'] as CutoutIKKey[]).forEach((k) => {
    disabledIk[k].enabled = false;
  });

  const makeKf = (
    frameIndex: number,
    rootOffset: { x: number; y: number },
    overrides: Record<string, number>
  ): CutoutKeyframe => ({
    frameIndex,
    ease,
    rootOffset,
    angles: { ...baseAngles, ...overrides },
    ikTargets: JSON.parse(JSON.stringify(disabledIk)),
  });

  if (preset === 'idle') {
    return [
      makeKf(0, { x: 0, y: 0 }, { torso: 0, head: 0, upperArmL: 148, upperArmR: -148 }),
      makeKf(3, { x: 0, y: 6 }, { torso: 3, head: -3, upperArmL: 142, upperArmR: -142 }),
      makeKf(6, { x: 0, y: 0 }, { torso: 0, head: 0, upperArmL: 148, upperArmR: -148 }),
    ];
  }
  if (preset === 'walk') {
    return [
      makeKf(0, { x: 0, y: 4 }, {
        torso: 6,
        thighL: 145, shinL: 24, thighR: -155, shinR: 15,
        upperArmL: 170, forearmL: 35, upperArmR: -125, forearmR: -35,
      }),
      makeKf(2, { x: 0, y: -6 }, {
        torso: 4,
        thighL: 175, shinL: 10, thighR: -175, shinR: -40,
        upperArmL: 148, forearmL: 25, upperArmR: -148, forearmR: -25,
      }),
      makeKf(4, { x: 0, y: 4 }, {
        torso: 6,
        thighL: -155, shinL: 15, thighR: 145, shinR: -24,
        upperArmL: 125, forearmL: 35, upperArmR: -170, forearmR: -35,
      }),
      makeKf(6, { x: 0, y: 4 }, {
        torso: 6,
        thighL: 145, shinL: 24, thighR: -155, shinR: 15,
        upperArmL: 170, forearmL: 35, upperArmR: -125, forearmR: -35,
      }),
    ];
  }
  if (preset === 'attack') {
    return [
      makeKf(0, { x: -12, y: 8 }, {
        pelvis: -98, torso: -12, head: 8,
        upperArmR: -45, forearmR: -65, upperArmL: 115, forearmL: 45,
        thighL: 142, shinL: 30, thighR: -145, shinR: -20,
      }),
      makeKf(2, { x: 26, y: 12 }, {
        pelvis: -74, torso: 18, head: -14,
        upperArmR: -115, forearmR: -12, handR: -20, upperArmL: 170, forearmL: 55,
        thighL: 132, shinL: 42, thighR: -135, shinR: -12,
      }),
      makeKf(5, { x: 0, y: 0 }, {
        pelvis: -90, torso: 0, head: 0,
        upperArmR: -145, forearmR: -25, upperArmL: 145, forearmL: 22,
      }),
    ];
  }
  // jump
  return [
    makeKf(0, { x: 0, y: 24 }, {
      torso: 16, head: -10,
      thighL: 125, shinL: 65, thighR: -130, shinR: -65,
      upperArmL: 115, upperArmR: -115,
    }),
    makeKf(3, { x: 0, y: -58 }, {
      torso: -10, head: 8,
      thighL: 162, shinL: 22, thighR: -145, shinR: -70,
      upperArmL: 45, forearmL: 20, upperArmR: -45, forearmR: -20,
    }),
    makeKf(6, { x: 0, y: 0 }, {
      torso: 0, head: 0,
      thighL: 170, shinL: 8, thighR: -170, shinR: -8,
      upperArmL: 145, upperArmR: -145,
    }),
  ];
}

export function mirrorCutoutPose(rig: CutoutRigState): CutoutRigState {
  const pairs: [string, string][] = [
    ['upperArmL', 'upperArmR'],
    ['forearmL', 'forearmR'],
    ['handL', 'handR'],
    ['thighL', 'thighR'],
    ['shinL', 'shinR'],
    ['footL', 'footR'],
  ];
  const byId = new Map(rig.bones.map((b) => [b.id, { ...b }]));

  for (const [lId, rId] of pairs) {
    const lB = byId.get(lId);
    const rB = byId.get(rId);
    if (!lB || !rB) continue;
    const origL = lB.angle;
    const origR = rB.angle;
    lB.angle = -origR;
    rB.angle = -origL;
  }

  for (const cid of ['torso', 'head']) {
    const b = byId.get(cid);
    if (b) b.angle = -b.angle;
  }

  return {
    ...rig,
    bones: rig.bones.map((b) => byId.get(b.id) || b),
  };
}

/**
 * 2D Auto-Rig Slicer:
 * Takes a full character drawing from a single layer or PNG, scans opaque pixels,
 * slices anatomical body regions automatically, rotates each piece to match
 * its bone's neutral +X orientation, and binds them onto the 15-bone Cut-Out Rig!
 */
export function autoSliceCanvasToCutoutRig(
  sourceCanvas: HTMLCanvasElement,
  rig: CutoutRigState
): { rig: CutoutRigState; attachedCount: number } {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const sCtx = sourceCanvas.getContext('2d');
  if (!sCtx) return { rig, attachedCount: 0 };

  const imgData = sCtx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const a = imgData[(y * w + x) * 4 + 3];
      if (a > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { rig, attachedCount: 0 };
  }

  const bw = maxX - minX;
  const bh = maxY - minY;

  // Neutral world angles in radians (computed from default pose)
  const worldMap = computeCutoutWorldTransforms(rig.bones, { x: 0, y: 0 });

  // Normalized crop boxes [x0, y0, x1, y1] inside character bounding box
  const zones: { boneId: string; box: [number, number, number, number]; scale: number }[] = [
    { boneId: 'head', box: [0.24, 0.0, 0.76, 0.27], scale: 1.35 },
    { boneId: 'torso', box: [0.28, 0.24, 0.72, 0.50], scale: 1.15 },
    { boneId: 'pelvis', box: [0.30, 0.46, 0.70, 0.60], scale: 1.25 },
    { boneId: 'upperArmL', box: [0.08, 0.24, 0.32, 0.42], scale: 1.05 },
    { boneId: 'forearmL', box: [0.0, 0.39, 0.28, 0.56], scale: 1.05 },
    { boneId: 'upperArmR', box: [0.68, 0.24, 0.92, 0.42], scale: 1.05 },
    { boneId: 'forearmR', box: [0.72, 0.39, 1.0, 0.56], scale: 1.05 },
    { boneId: 'thighL', box: [0.24, 0.56, 0.50, 0.78], scale: 1.1 },
    { boneId: 'shinL', box: [0.22, 0.75, 0.50, 1.0], scale: 1.1 },
    { boneId: 'thighR', box: [0.50, 0.56, 0.76, 0.78], scale: 1.1 },
    { boneId: 'shinR', box: [0.50, 0.75, 0.78, 1.0], scale: 1.1 },
  ];

  const slicedImages = new Map<string, { url: string; scale: number }>();

  for (const z of zones) {
    const sx = Math.max(0, Math.floor(minX + z.box[0] * bw));
    const sy = Math.max(0, Math.floor(minY + z.box[1] * bh));
    const sw = Math.max(8, Math.min(w - sx, Math.ceil((z.box[2] - z.box[0]) * bw)));
    const sh = Math.max(8, Math.min(h - sy, Math.ceil((z.box[3] - z.box[1]) * bh)));

    // Verify slice has visible pixels
    const sliceData = sCtx.getImageData(sx, sy, sw, sh).data;
    let opaqueCount = 0;
    for (let i = 3; i < sliceData.length; i += 16) {
      if (sliceData[i] > 20) opaqueCount++;
    }
    if (opaqueCount < 8) continue;

    // Rotate upright slice by -boneWorldAngle so it aligns along the bone's +X axis
    const boneWorldAngle = worldMap.get(z.boneId)?.worldAngleRad ?? -Math.PI / 2;
    const rot = -boneWorldAngle;
    const absCos = Math.abs(Math.cos(rot));
    const absSin = Math.abs(Math.sin(rot));
    const outW = Math.max(16, Math.ceil(sw * absCos + sh * absSin));
    const outH = Math.max(16, Math.ceil(sw * absSin + sh * absCos));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const oCtx = outCanvas.getContext('2d');
    if (!oCtx) continue;

    oCtx.save();
    oCtx.translate(outW / 2, outH / 2);
    oCtx.rotate(rot);
    oCtx.drawImage(sourceCanvas, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    oCtx.restore();

    slicedImages.set(z.boneId, { url: outCanvas.toDataURL('image/png'), scale: z.scale });
  }

  if (slicedImages.size === 0) return { rig, attachedCount: 0 };

  const nextBones = rig.bones.map((b) => {
    const hit = slicedImages.get(b.id);
    if (!hit) return b;
    return { ...b, customImage: hit.url, imageScale: hit.scale };
  });

  return {
    rig: { ...rig, enabled: true, bones: nextBones },
    attachedCount: slicedImages.size,
  };
}


