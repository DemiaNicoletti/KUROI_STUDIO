import * as THREE from 'three';
import {
  type Articulated3DRig,
  type GLBBoneGroupId,
  clampBoneAnatomicalRotation,
  classifyGLBBoneGroup,
  detectGLBBoneSide,
  detectMirrorGLBBonePair,
  evalEase3DCurve,
  getGLBFingerChains,
  getGLBSpineNeckChain,
  mirrorRig3DPose,
  syncIKTargetsFromRig,
} from '../../engine/rig3dSolver';
import type { EaseType, FaceExpr3D, Pose3DKeyframe } from '../../types/studio';
import type { HandPresetId, ImportedAssetItem } from './types';

export function buildGLBRestPose(bones: { name: string; bone: THREE.Bone }[]): ImportedAssetItem['restPose'] {
  const rest: ImportedAssetItem['restPose'] = {};
  for (const b of bones) {
    rest[b.name] = {
      pos: [b.bone.position.x, b.bone.position.y, b.bone.position.z],
      quat: [b.bone.quaternion.x, b.bone.quaternion.y, b.bone.quaternion.z, b.bone.quaternion.w],
    };
  }
  return rest;
}

export function restoreGLBRestPose(asset: ImportedAssetItem): void {
  for (const b of asset.bones) {
    const r = asset.restPose[b.name];
    if (!r) continue;
    b.bone.position.set(r.pos[0], r.pos[1], r.pos[2]);
    b.bone.quaternion.set(r.quat[0], r.quat[1], r.quat[2], r.quat[3]);
  }
  asset.object.updateMatrixWorld(true);
}

export function captureGLBBonesEuler(asset: ImportedAssetItem | null): {
  glbBones?: Record<string, [number, number, number]>;
  glbPositions?: Record<string, [number, number, number]>;
} {
  if (!asset || asset.bones.length === 0) return {};
  const glbBones: Record<string, [number, number, number]> = {};
  const glbPositions: Record<string, [number, number, number]> = {};
  asset.bones.forEach((b, idx) => {
    glbBones[b.name] = [b.bone.rotation.x, b.bone.rotation.y, b.bone.rotation.z];
    if (idx === 0 || /(hips|pelvis|root|quadril)/i.test(b.name)) {
      glbPositions[b.name] = [b.bone.position.x, b.bone.position.y, b.bone.position.z];
    }
  });
  return { glbBones, glbPositions };
}

export function applyGLBPoseEuler(
  asset: ImportedAssetItem | null,
  glbBones?: Record<string, [number, number, number]>,
  glbPositions?: Record<string, [number, number, number]>
): void {
  if (!asset || asset.bones.length === 0) return;
  for (const b of asset.bones) {
    const rot = glbBones?.[b.name];
    if (rot) b.bone.rotation.set(rot[0], rot[1], rot[2]);
    const pos = glbPositions?.[b.name];
    if (pos) b.bone.position.set(pos[0], pos[1], pos[2]);
  }
  asset.object.updateMatrixWorld(true);
}

const _qRest = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _eDelta = new THREE.Euler();

export function getGLBBoneRelativeEulerDeg(
  asset: ImportedAssetItem | null,
  boneName: string
): [number, number, number] {
  if (!asset || asset.bones.length === 0) return [0, 0, 0];
  const entry = asset.bones.find((x) => x.name === boneName) || asset.bones[0];
  if (!entry) return [0, 0, 0];
  const rest = asset.restPose[entry.name];
  if (rest) {
    _qRest.set(rest.quat[0], rest.quat[1], rest.quat[2], rest.quat[3]);
    _qDelta.copy(_qRest).invert().multiply(entry.bone.quaternion);
    _eDelta.setFromQuaternion(_qDelta, entry.bone.rotation.order);
    return [
      Math.round(THREE.MathUtils.radToDeg(_eDelta.x)),
      Math.round(THREE.MathUtils.radToDeg(_eDelta.y)),
      Math.round(THREE.MathUtils.radToDeg(_eDelta.z)),
    ];
  }
  return [
    Math.round(THREE.MathUtils.radToDeg(entry.bone.rotation.x)),
    Math.round(THREE.MathUtils.radToDeg(entry.bone.rotation.y)),
    Math.round(THREE.MathUtils.radToDeg(entry.bone.rotation.z)),
  ];
}

export function setGLBBoneRelativeEulerAxis(
  asset: ImportedAssetItem,
  boneName: string,
  axis: 'x' | 'y' | 'z',
  deg: number,
  useLimits: boolean
): void {
  const entry = asset.bones.find((x) => x.name === boneName) || asset.bones[0];
  if (!entry) return;
  const rad = THREE.MathUtils.degToRad(deg);
  const rest = asset.restPose[entry.name];
  if (rest) {
    _qRest.set(rest.quat[0], rest.quat[1], rest.quat[2], rest.quat[3]);
    _qDelta.copy(_qRest).invert().multiply(entry.bone.quaternion);
    _eDelta.setFromQuaternion(_qDelta, entry.bone.rotation.order);
    _eDelta[axis] = rad;
    if (useLimits) clampBoneAnatomicalRotation(entry.name, _eDelta);
    _qDelta.setFromEuler(_eDelta);
    entry.bone.quaternion.copy(_qRest).multiply(_qDelta);
  } else {
    entry.bone.rotation[axis] = rad;
    if (useLimits) clampBoneAnatomicalRotation(entry.name, entry.bone.rotation);
  }
  asset.object.updateMatrixWorld(true);
}

export function clampGLBBoneRelativeToRest(
  asset: ImportedAssetItem,
  boneName: string,
  bone: THREE.Bone
): void {
  const rest = asset.restPose[boneName];
  if (rest) {
    _qRest.set(rest.quat[0], rest.quat[1], rest.quat[2], rest.quat[3]);
    _qDelta.copy(_qRest).invert().multiply(bone.quaternion);
    _eDelta.setFromQuaternion(_qDelta, bone.rotation.order);
    clampBoneAnatomicalRotation(boneName, _eDelta);
    _qDelta.setFromEuler(_eDelta);
    bone.quaternion.copy(_qRest).multiply(_qDelta);
  } else {
    clampBoneAnatomicalRotation(boneName, bone.rotation);
  }
}

export function isGLBRootOrPelvisBone(boneName: string, index = -1): boolean {
  if (index === 0) return true;
  return /(^root|rootjoint|pelvis|hips|quadril|center|armature|c_traj|c_pos)/i.test(boneName);
}

export function isCoreGLBBone(
  entry: { name: string; bone: THREE.Bone },
  totalBones: number,
  boneGroup?: string
): boolean {
  if (totalBones <= 65) return true;
  if (boneGroup === 'extras') return false;
  const n = entry.name.toLowerCase();
  if (/^(wgt_|mch_|org_|vis_|cs_|ik_)/.test(n)) return false;
  if (/(skirt|saia|hair|cabelo|ribbon|laco|frill|breast|bust|boob|sleeve|manga|cape|capa|cloth|phys|spring|jiggle|eye|lash|brow|pupil|tooth|tongue|lip|cheek)/.test(n)) {
    return false;
  }
  if (/(finger|thumb|index|middle|ring|pinky|little|phalan|metacarp|toe|dedo)/.test(n)) {
    return false;
  }
  // If name is corrupted (mojibake \ufffd), hide leaf tips without bone children
  if (n.includes('\ufffd')) {
    return entry.bone.children.some((c) => (c as THREE.Bone).isBone);
  }
  return true;
}

const GROUP_DISPLAY_NAMES: Record<GLBBoneGroupId, string> = {
  head_neck: 'Cabeça',
  torso_spine: 'Tronco',
  arm_l: 'Braço E',
  arm_r: 'Braço D',
  leg_l: 'Perna E',
  leg_r: 'Perna D',
  extras: 'Extra',
};

export function buildGLBSpatialBoneMeta(
  bones: { name: string; bone: THREE.Bone }[],
  rootObj: THREE.Object3D
): { boneGroups: Record<string, GLBBoneGroupId>; boneLabels: Record<string, string> } {
  const boneGroups: Record<string, GLBBoneGroupId> = {};
  const boneLabels: Record<string, string> = {};
  if (bones.length === 0) return { boneGroups, boneLabels };

  rootObj.updateMatrixWorld(true);
  const wp = new THREE.Vector3();
  const positions = new Map<string, THREE.Vector3>();
  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;

  for (const b of bones) {
    const p = b.bone.getWorldPosition(wp.clone());
    positions.set(b.name, p);
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
  }

  const height = Math.max(0.25, maxY - minY);
  const centerX = (minX + maxX) * 0.5;
  const spanX = Math.max(0.25, maxX - minX);

  // Calibrate whether character's anatomical Left is +X (standard +Z facing) or -X
  let sideVote = 0;
  for (const b of bones) {
    const side = detectGLBBoneSide(b.name);
    const p = positions.get(b.name);
    if (!side || !p) continue;
    const dx = p.x - centerX;
    if (Math.abs(dx) < spanX * 0.04) continue;
    if (side === 'L') sideVote += dx > 0 ? 1 : -1;
    else sideVote += dx < 0 ? 1 : -1;
  }
  const leftIsPositiveX = sideVote >= 0;

  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    const n = b.name.toLowerCase();
    const p = positions.get(b.name)!;
    const relY = (p.y - minY) / height;
    const dx = p.x - centerX;
    const absRelX = Math.abs(dx) / (spanX * 0.5);

    const namedGroup = classifyGLBBoneGroup(b.name);
    let finalGroup: GLBBoneGroupId = namedGroup;

    // Explicit secondary physics/cloth keywords belong to extras
    const isClothOrHair = /(skirt|saia|hair|cabelo|ribbon|laco|frill|cape|capa|cloth|phys|spring|jiggle|breast|bust)/.test(n);

    if (namedGroup === 'extras' && !isClothOrHair) {
      const explicitSide = detectGLBBoneSide(b.name);
      const isLeft = explicitSide ? explicitSide === 'L' : leftIsPositiveX ? dx >= 0 : dx < 0;

      if (isGLBRootOrPelvisBone(b.name, i)) {
        finalGroup = 'torso_spine';
      } else if (relY >= 0.77 && absRelX < 0.34) {
        finalGroup = 'head_neck';
      } else if (relY >= 0.45 && relY < 0.88 && absRelX >= 0.16) {
        finalGroup = isLeft ? 'arm_l' : 'arm_r';
      } else if (relY < 0.46 && absRelX >= 0.04 && absRelX < 0.45) {
        finalGroup = isLeft ? 'leg_l' : 'leg_r';
      } else if (absRelX < 0.18 && relY >= 0.42 && relY < 0.77) {
        finalGroup = 'torso_spine';
      } else if (explicitSide) {
        finalGroup = relY >= 0.46 ? (explicitSide === 'L' ? 'arm_l' : 'arm_r') : explicitSide === 'L' ? 'leg_l' : 'leg_r';
      }
    }

    boneGroups[b.name] = finalGroup;

    // Generate clean readable display label if bone name contains mojibake (\ufffd)
    if (b.name.includes('\ufffd')) {
      const suffixMatch = b.name.match(/([LR]_\d+|_\d+)$/i);
      const tag = suffixMatch ? ` #${suffixMatch[1].replace(/^_/, '')}` : '';
      boneLabels[b.name] = `${GROUP_DISPLAY_NAMES[finalGroup]}${tag}`;
    } else {
      boneLabels[b.name] = b.name;
    }
  }

  return { boneGroups, boneLabels };
}

export interface GLBIKChain {
  endEffector: THREE.Bone;
  chain: THREE.Bone[]; // from closest parent up to chain root
}

export function resolveGLBIKChain(
  asset: ImportedAssetItem,
  selectedBoneName: string
): GLBIKChain | null {
  if (!asset || asset.bones.length === 0) return null;
  const idx = asset.bones.findIndex((b) => b.name === selectedBoneName);
  const selectedEntry = idx >= 0 ? asset.bones[idx] : asset.bones[0];
  if (!selectedEntry) return null;
  if (isGLBRootOrPelvisBone(selectedEntry.name, idx)) return null;

  const selGroup =
    (asset.boneGroups?.[selectedEntry.name] as GLBBoneGroupId | undefined) ||
    classifyGLBBoneGroup(selectedEntry.name);
  const isLimbGroup =
    selGroup === 'arm_l' || selGroup === 'arm_r' || selGroup === 'leg_l' || selGroup === 'leg_r';

  const chain: THREE.Bone[] = [];
  let cur: THREE.Object3D | null = selectedEntry.bone.parent;
  const maxParents = isLimbGroup ? 2 : 3;

  while (cur && (cur as THREE.Bone).isBone && chain.length < maxParents) {
    const curIdx = asset.bones.findIndex((b) => b.bone === cur);
    const curName = curIdx >= 0 ? asset.bones[curIdx].name : cur.name || '';
    if (isGLBRootOrPelvisBone(curName, curIdx)) break;
    const curGroup =
      (asset.boneGroups?.[curName] as GLBBoneGroupId | undefined) || classifyGLBBoneGroup(curName);
    if (isLimbGroup && curGroup === 'torso_spine') break;
    chain.push(cur as THREE.Bone);
    cur = cur.parent;
  }

  // If user selected upperArm / thigh directly (parent is torso/hips), bend toward first bone child!
  if (chain.length === 0) {
    const childBones = selectedEntry.bone.children.filter((c) => (c as THREE.Bone).isBone) as THREE.Bone[];
    if (childBones.length > 0) {
      return { endEffector: childBones[0], chain: [selectedEntry.bone] };
    }
    return null;
  }

  return { endEffector: selectedEntry.bone, chain };
}

const _ikBoneW = new THREE.Vector3();
const _ikEffW = new THREE.Vector3();
const _ikRootW = new THREE.Vector3();
const _ikTargetW = new THREE.Vector3();
const _ikDirEff = new THREE.Vector3();
const _ikDirTgt = new THREE.Vector3();
const _ikAxis = new THREE.Vector3();
const _ikDeltaW = new THREE.Quaternion();
const _ikBoneQ = new THREE.Quaternion();
const _ikParentQ = new THREE.Quaternion();
const _ikChildW = new THREE.Vector3();
const _ikPrevW = new THREE.Vector3();

export function solveUniversalGLBIK(
  asset: ImportedAssetItem,
  selectedBoneName: string,
  desiredWorldTarget: THREE.Vector3,
  useLimits: boolean
): boolean {
  const solved = resolveGLBIKChain(asset, selectedBoneName);
  if (!solved || solved.chain.length === 0) return false;

  asset.object.updateMatrixWorld(true);
  const { endEffector, chain } = solved;
  const chainRoot = chain[chain.length - 1];
  chainRoot.getWorldPosition(_ikRootW);

  // Compute exact rigid rest chain length so limbs NEVER stretch or detach
  let maxReach = 0;
  const ordered = [...chain].reverse().concat([endEffector]);
  for (let i = 0; i < ordered.length - 1; i++) {
    ordered[i].getWorldPosition(_ikPrevW);
    ordered[i + 1].getWorldPosition(_ikChildW);
    maxReach += _ikPrevW.distanceTo(_ikChildW);
  }

  _ikTargetW.copy(desiredWorldTarget);
  if (maxReach > 0.005) {
    const toTarget = _ikDirTgt.subVectors(_ikTargetW, _ikRootW);
    const dist = toTarget.length();
    const limitDist = maxReach * 0.995;
    if (dist > limitDist && dist > 1e-6) {
      _ikTargetW.copy(_ikRootW).addScaledVector(toTarget.normalize(), limitDist);
    }
  }

  const nameLookup = new Map<THREE.Bone, string>();
  asset.bones.forEach((b) => nameLookup.set(b.bone, b.name));

  for (let iter = 0; iter < 6; iter++) {
    for (let i = 0; i < chain.length; i++) {
      const bone = chain[i];
      bone.getWorldPosition(_ikBoneW);
      endEffector.getWorldPosition(_ikEffW);

      _ikDirEff.subVectors(_ikEffW, _ikBoneW);
      _ikDirTgt.subVectors(_ikTargetW, _ikBoneW);
      if (_ikDirEff.lengthSq() < 1e-8 || _ikDirTgt.lengthSq() < 1e-8) continue;

      _ikDirEff.normalize();
      _ikDirTgt.normalize();
      const dot = THREE.MathUtils.clamp(_ikDirEff.dot(_ikDirTgt), -1, 1);
      if (dot > 0.99995) continue;

      let angle = Math.acos(dot);
      if (angle > 0.45) angle = 0.45;
      _ikAxis.crossVectors(_ikDirEff, _ikDirTgt);
      if (_ikAxis.lengthSq() < 1e-8) continue;
      _ikAxis.normalize();

      _ikDeltaW.setFromAxisAngle(_ikAxis, angle);
      bone.getWorldQuaternion(_ikBoneQ);
      _ikBoneQ.premultiply(_ikDeltaW);
      if (bone.parent) {
        bone.parent.getWorldQuaternion(_ikParentQ);
        bone.quaternion.copy(_ikParentQ).invert().multiply(_ikBoneQ).normalize();
      } else {
        bone.quaternion.copy(_ikBoneQ).normalize();
      }

      if (useLimits) {
        const bName = nameLookup.get(bone) || bone.name;
        clampGLBBoneRelativeToRest(asset, bName, bone);
      }
      bone.updateMatrixWorld(true);
    }
  }

  asset.object.updateMatrixWorld(true);
  return true;
}

export function pickBestInitialGLBBone(bones: { name: string; bone: THREE.Bone }[]): string {
  if (bones.length === 0) return '';
  const preferred =
    bones.find((b) => /(chest|upper_?chest|spine2|spine1|spine|torso|torso_?bone|peito|coluna)/i.test(b.name)) ||
    bones.find((b) => /(hips|pelvis|quadril)/i.test(b.name)) ||
    bones.find((b) => !/rootjoint|armature/i.test(b.name) && b.bone.children.length > 0) ||
    bones[0];
  return preferred.name;
}

export function pickBoneFromMeshHit(
  hit: THREE.Intersection,
  asset: ImportedAssetItem,
  onlyCore = false
): string | null {
  const obj = hit.object as THREE.SkinnedMesh;
  const findAssetEntry = (skelBone: THREE.Bone) =>
    asset.bones.find((b) => b.bone === skelBone) ||
    asset.bones.find((b) => b.name === skelBone.name);

  if (obj && (obj as any).isSkinnedMesh && obj.skeleton && hit.face && obj.geometry) {
    const idxAttr = obj.geometry.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
    const wtAttr = obj.geometry.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
    if (idxAttr && wtAttr) {
      const totals = new Map<number, number>();
      const verts = [hit.face.a, hit.face.b, hit.face.c];
      for (const vi of verts) {
        const bIdx = [idxAttr.getX(vi), idxAttr.getY(vi), idxAttr.getZ(vi), idxAttr.getW(vi)];
        const bWt = [wtAttr.getX(vi), wtAttr.getY(vi), wtAttr.getZ(vi), wtAttr.getW(vi)];
        for (let k = 0; k < 4; k++) {
          const w = bWt[k];
          if (w > 0.001) {
            const bi = Math.round(bIdx[k]);
            totals.set(bi, (totals.get(bi) || 0) + w);
          }
        }
      }
      const ranked = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
      if (onlyCore) {
        for (const [bi] of ranked) {
          const skelBone = obj.skeleton.bones[bi];
          if (!skelBone) continue;
          const match = findAssetEntry(skelBone);
          if (match && isCoreGLBBone(match, asset.bones.length, asset.boneGroups?.[match.name])) {
            return match.name;
          }
        }
      }
      if (ranked.length > 0) {
        const skelBone = obj.skeleton.bones[ranked[0][0]];
        if (skelBone) {
          let match = findAssetEntry(skelBone);
          if (onlyCore && match && !isCoreGLBBone(match, asset.bones.length, asset.boneGroups?.[match.name])) {
            let cur: THREE.Object3D | null = match.bone.parent;
            while (cur && (cur as THREE.Bone).isBone) {
              const pMatch = findAssetEntry(cur as THREE.Bone);
              if (pMatch && isCoreGLBBone(pMatch, asset.bones.length, asset.boneGroups?.[pMatch.name])) {
                return pMatch.name;
              }
              cur = cur.parent;
            }
          }
          if (match) return match.name;
        }
      }
    }
  }

  let bestName: string | null = null;
  let bestDist = Infinity;
  const wp = new THREE.Vector3();
  for (const b of asset.bones) {
    if (/rootjoint|armature/i.test(b.name) && asset.bones.length > 3) continue;
    b.bone.getWorldPosition(wp);
    const d = wp.distanceTo(hit.point);
    if (d < bestDist) {
      bestDist = d;
      bestName = b.name;
    }
  }
  return bestName || asset.bones[0]?.name || null;
}

export function mirrorActivePose3D(
  rig: Articulated3DRig,
  activeGlbAsset: ImportedAssetItem | null
): void {
  if (activeGlbAsset && activeGlbAsset.bones.length > 0) {
    const allNames = activeGlbAsset.bones.map((b) => b.name);
    const done = new Set<string>();
    for (const b of activeGlbAsset.bones) {
      if (done.has(b.name)) continue;
      const pairName = detectMirrorGLBBonePair(b.name, allNames);
      if (pairName) {
        const pairBone = activeGlbAsset.bones.find((x) => x.name === pairName);
        if (pairBone) {
          const rx = b.bone.rotation.x;
          const ry = b.bone.rotation.y;
          const rz = b.bone.rotation.z;
          b.bone.rotation.set(pairBone.bone.rotation.x, -pairBone.bone.rotation.y, -pairBone.bone.rotation.z);
          pairBone.bone.rotation.set(rx, -ry, -rz);
          done.add(b.name);
          done.add(pairName);
        }
      } else {
        b.bone.rotation.y = -b.bone.rotation.y;
        b.bone.rotation.z = -b.bone.rotation.z;
        done.add(b.name);
      }
    }
    activeGlbAsset.object.updateMatrixWorld(true);
    return;
  }
  mirrorRig3DPose(rig);
  syncIKTargetsFromRig(rig);
}

export function applySpineNeckArc3D(
  rig: Articulated3DRig,
  activeGlbAsset: ImportedAssetItem | null,
  pitchDeg: number,
  twistDeg: number,
  useLimits: boolean
): void {
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
  const twistRad = THREE.MathUtils.degToRad(twistDeg);

  if (activeGlbAsset && activeGlbAsset.bones.length > 0) {
    const chain = getGLBSpineNeckChain(activeGlbAsset.bones);
    if (chain.length === 0) return;
    const perPitch = pitchRad / chain.length;
    const perTwist = twistRad / chain.length;
    for (const b of chain) {
      const rest = activeGlbAsset.restPose[b.name];
      if (rest) {
        b.bone.quaternion.set(rest.quat[0], rest.quat[1], rest.quat[2], rest.quat[3]);
      }
      b.bone.rotation.x += perPitch;
      b.bone.rotation.y += perTwist;
      if (useLimits) clampBoneAnatomicalRotation(b.name, b.bone.rotation);
    }
    activeGlbAsset.object.updateMatrixWorld(true);
    return;
  }

  const spineIds = ['spine', 'spine1', 'chest', 'neck', 'head'];
  const targets = spineIds.map((id) => rig.joints[id]).filter(Boolean);
  if (targets.length === 0) return;
  const perP = pitchRad / targets.length;
  const perT = twistRad / targets.length;
  for (const j of targets) {
    j!.pivot.rotation.x = j!.defaultEuler[0] + perP;
    j!.pivot.rotation.y = j!.defaultEuler[1] + perT;
    if (useLimits) clampBoneAnatomicalRotation(j!.id, j!.pivot.rotation);
  }
  syncIKTargetsFromRig(rig);
}

export function applyFingerCurlOrPreset3D(
  activeGlbAsset: ImportedAssetItem | null,
  side: 'L' | 'R' | 'both',
  presetOrCurl: HandPresetId | number,
  useLimits: boolean
): number {
  const curlVal =
    typeof presetOrCurl === 'number'
      ? THREE.MathUtils.clamp(presetOrCurl, 0, 1)
      : presetOrCurl === 'open'
      ? 0
      : presetOrCurl === 'relaxed'
      ? 0.28
      : presetOrCurl === 'fist'
      ? 0.92
      : 0.72;

  if (!activeGlbAsset || activeGlbAsset.bones.length === 0) return curlVal;
  const fingers = getGLBFingerChains(activeGlbAsset.bones, side);
  for (const f of fingers) {
    const rest = activeGlbAsset.restPose[f.name];
    if (rest) {
      f.bone.quaternion.set(rest.quat[0], rest.quat[1], rest.quat[2], rest.quat[3]);
    }
    const n = f.name.toLowerCase();
    let localCurl = curlVal;
    if (presetOrCurl === 'point' && /(index|indicador)/.test(n)) {
      localCurl = 0.05;
    } else if (/(thumb|polegar)/.test(n)) {
      localCurl = curlVal * 0.55;
    }
    f.bone.rotation.x += localCurl * 1.15;
    if (useLimits) clampBoneAnatomicalRotation(f.name, f.bone.rotation);
  }
  activeGlbAsset.object.updateMatrixWorld(true);
  return curlVal;
}

export function rebuildGhostOnionSkins3D(
  ghostGroup: THREE.Group,
  rig: Articulated3DRig,
  activeGlbAsset: ImportedAssetItem | null,
  frameNum: number,
  kfs: Pose3DKeyframe[],
  enabled: boolean,
  prevCount: number,
  nextCount: number
): void {
  while (ghostGroup.children.length > 0) {
    const c = ghostGroup.children[0] as THREE.LineSegments;
    if (c.geometry) c.geometry.dispose();
    if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
    else if (c.material) c.material.dispose();
    ghostGroup.remove(c);
  }

  if (!enabled || kfs.length === 0) return;
  const sorted = [...kfs].sort((a, b) => a.frame - b.frame);

  // Independently collect previous (before frameNum) and posterior (after frameNum) keyframes
  // Works seamlessly even when ZERO previous frames exist and ONLY posterior frames exist!
  const prevKfs =
    prevCount > 0
      ? sorted.filter((k) => k.frame < frameNum).slice(-Math.min(5, prevCount)).reverse()
      : [];
  const nextKfs =
    nextCount > 0
      ? sorted.filter((k) => k.frame > frameNum).slice(0, Math.min(5, nextCount))
      : [];

  if (prevKfs.length === 0 && nextKfs.length === 0) return;

  const wpA = new THREE.Vector3();
  const wpB = new THREE.Vector3();
  const useGlb = Boolean(activeGlbAsset && activeGlbAsset.bones.length > 0);

  const renderGhostKey = (kf: Pose3DKeyframe, colorHex: number, opacity: number) => {
    const linePts: number[] = [];

    if (useGlb && activeGlbAsset) {
      const saved = activeGlbAsset.bones.map((b) => ({
        pos: b.bone.position.clone(),
        quat: b.bone.quaternion.clone(),
      }));
      for (const b of activeGlbAsset.bones) {
        const p = kf.glbPositions?.[b.name];
        if (p) b.bone.position.set(p[0], p[1], p[2]);
        const rot = kf.glbBones?.[b.name];
        if (rot) b.bone.rotation.set(rot[0], rot[1], rot[2]);
      }
      activeGlbAsset.object.updateMatrixWorld(true);

      for (const b of activeGlbAsset.bones) {
        const p = b.bone.parent;
        if (p && (p as THREE.Bone).isBone) {
          p.getWorldPosition(wpA);
          b.bone.getWorldPosition(wpB);
          linePts.push(wpA.x, wpA.y, wpA.z, wpB.x, wpB.y, wpB.z);
        }
      }

      activeGlbAsset.bones.forEach((b, idx) => {
        b.bone.position.copy(saved[idx].pos);
        b.bone.quaternion.copy(saved[idx].quat);
      });
      activeGlbAsset.object.updateMatrixWorld(true);
    } else {
      const saved = rig.jointList.map((j) => ({
        pos: j.pivot.position.clone(),
        rot: j.pivot.rotation.clone(),
      }));
      if (rig.joints.hips) {
        rig.joints.hips.pivot.position.set(...kf.hipsPos);
      }
      for (const j of rig.jointList) {
        const r = kf.bones[j.id] || j.defaultEuler;
        j.pivot.rotation.set(r[0], r[1], r[2]);
      }
      rig.root.updateMatrixWorld(true);

      for (const j of rig.jointList) {
        const p = j.pivot.parent;
        if (p && (p as THREE.Bone).isBone) {
          p.getWorldPosition(wpA);
          j.pivot.getWorldPosition(wpB);
          linePts.push(wpA.x, wpA.y, wpA.z, wpB.x, wpB.y, wpB.z);
        }
      }

      rig.jointList.forEach((j, idx) => {
        j.pivot.position.copy(saved[idx].pos);
        j.pivot.rotation.copy(saved[idx].rot);
      });
      rig.root.updateMatrixWorld(true);
    }

    if (linePts.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        depthTest: false,
      });
      const segs = new THREE.LineSegments(geo, mat);
      segs.renderOrder = 900;
      ghostGroup.add(segs);
    }
  };

  prevKfs.forEach((kf, i) => {
    const op = Math.max(0.16, 0.52 - i * 0.09);
    renderGhostKey(kf, 0x38bdf8, op);
  });
  nextKfs.forEach((kf, i) => {
    const op = Math.max(0.16, 0.52 - i * 0.09);
    renderGhostKey(kf, 0x34d399, op);
  });
}

export function evaluateInterpolatedPose3D(
  rig: Articulated3DRig,
  activeGlbAsset: ImportedAssetItem | null,
  frameNum: number,
  kfs: Pose3DKeyframe[],
  defaultEase: EaseType
): { targetExpr: FaceExpr3D; prev: Pose3DKeyframe; next: Pose3DKeyframe; t: number } | null {
  if (kfs.length === 0) return null;
  const sorted = [...kfs].sort((a, b) => a.frame - b.frame);
  let prev = sorted[0];
  let next = sorted[sorted.length - 1];
  if (frameNum <= prev.frame) next = prev;
  else if (frameNum >= next.frame) prev = next;
  else {
    for (let i = 0; i < sorted.length - 1; i++) {
      if (sorted[i].frame <= frameNum && sorted[i + 1].frame >= frameNum) {
        prev = sorted[i];
        next = sorted[i + 1];
        break;
      }
    }
  }
  const span = Math.max(1, next.frame - prev.frame);
  const rawT = prev === next ? 0 : (frameNum - prev.frame) / span;
  const t = evalEase3DCurve(rawT, next.ease ?? defaultEase);

  const qA = new THREE.Quaternion();
  const qB = new THREE.Quaternion();
  const eA = new THREE.Euler();
  const eB = new THREE.Euler();

  if (rig.joints.hips) {
    rig.joints.hips.pivot.position.set(
      THREE.MathUtils.lerp(prev.hipsPos[0], next.hipsPos[0], t),
      THREE.MathUtils.lerp(prev.hipsPos[1], next.hipsPos[1], t),
      THREE.MathUtils.lerp(prev.hipsPos[2], next.hipsPos[2], t)
    );
  }
  for (const j of rig.jointList) {
    const a = prev.bones[j.id] || j.defaultEuler;
    const b = next.bones[j.id] || j.defaultEuler;
    eA.set(a[0], a[1], a[2]);
    eB.set(b[0], b[1], b[2]);
    qA.setFromEuler(eA);
    qB.setFromEuler(eB);
    j.pivot.quaternion.copy(qA).slerp(qB, t);
  }

  if (activeGlbAsset && activeGlbAsset.bones.length > 0) {
    for (const b of activeGlbAsset.bones) {
      const pA = prev.glbPositions?.[b.name];
      const pB = next.glbPositions?.[b.name];
      if (pA && pB) {
        b.bone.position.set(
          THREE.MathUtils.lerp(pA[0], pB[0], t),
          THREE.MathUtils.lerp(pA[1], pB[1], t),
          THREE.MathUtils.lerp(pA[2], pB[2], t)
        );
      }
      const rA = prev.glbBones?.[b.name];
      const rB = next.glbBones?.[b.name];
      if (rA || rB) {
        const ra = rA || rB!;
        const rb = rB || rA!;
        eA.set(ra[0], ra[1], ra[2]);
        eB.set(rb[0], rb[1], rb[2]);
        qA.setFromEuler(eA);
        qB.setFromEuler(eB);
        b.bone.quaternion.copy(qA).slerp(qB, t);
      }
    }
    activeGlbAsset.object.updateMatrixWorld(true);
  }

  return {
    targetExpr: (t >= 0.5 ? next.faceExpr : prev.faceExpr) || 'neutral',
    prev,
    next,
    t,
  };
}
