import React, { useMemo, useState } from 'react';
import * as THREE from 'three';
import {
  Bone,
  Crosshair,
  FileUp,
  FlipHorizontal2,
  Globe,
  Lock,
  Move,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Shield,
  Smile,
  Sword,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  type AnimPreset3DKind,
  type Articulated3DRig,
  type BoneId3D,
  type GLBBoneGroupId,
  type MorphTargetEntry,
  type PosePresetId,
  type Rig3DBodyStyle,
  type RigArchetypeId,
  classifyGLBBoneGroup,
} from '../../engine/rig3dSolver';
import type { FaceExpr3D } from '../../types/studio';
import {
  getGLBBoneRelativeEulerDeg,
  isCoreGLBBone,
  isGLBRootOrPelvisBone,
} from './poseHelpers';
import type { GLBTransformMode, HandPresetId, ImportedAssetItem, RigAttachmentItem } from './types';

interface PoseAndBonesPanelProps {
  activeGlbAsset: ImportedAssetItem | null;
  selectedGlbBoneName: string;
  onSelectGlbBone: (boneName: string) => void;
  showAllGlbBones: boolean;
  onToggleShowAllGlbBones: (val: boolean) => void;
  jointTick: number;
  glbPlaying: boolean;
  onToggleGlbPlaying: () => void;
  activeClipIdx: number;
  onSelectGlbClip: (idx: number) => void;
  gizmoSpace: 'local' | 'global';
  onChangeGizmoSpace: (s: 'local' | 'global') => void;
  glbTransformMode: GLBTransformMode;
  onChangeGlbTransformMode: (m: GLBTransformMode) => void;
  anatomicalLimits: boolean;
  onToggleAnatomicalLimits: (v: boolean) => void;
  onRotateSelectedBoneAxis: (axis: 'x' | 'y' | 'z', deg: number) => void;
  onResetSelectedBone: () => void;
  onResetAllPose: () => void;
  onMirrorPose: () => void;
  spineArcPitch: number;
  spineArcTwist: number;
  onApplySpineArc: (pitchDeg: number, twistDeg: number) => void;
  fingerSide: 'L' | 'R' | 'both';
  onChangeFingerSide: (side: 'L' | 'R' | 'both') => void;
  fingerCurl: number;
  onApplyFingerPreset: (preset: HandPresetId | number) => void;
  // Mannequin specific controls
  rig: Articulated3DRig | undefined;
  rigArchetype: RigArchetypeId;
  onSwitchArchetype: (a: RigArchetypeId) => void;
  rigControlMode: 'ik' | 'fk';
  onChangeRigControlMode: (m: 'ik' | 'fk') => void;
  selectedJointId: BoneId3D;
  onSelectJointId: (id: BoneId3D) => void;
  selectedIKKey: 'handL' | 'handR' | 'footL' | 'footR';
  onSelectIKKey: (k: 'handL' | 'handR' | 'footL' | 'footR') => void;
  bodyStyle: Rig3DBodyStyle;
  onChangeBodyStyle: (s: Rig3DBodyStyle) => void;
  showMannequinMesh: boolean;
  onToggleMannequinMesh: () => void;
  lockFeetOnGround: boolean;
  onToggleLockFeet: () => void;
  onGroundFeet: () => void;
  showCoM: boolean;
  onToggleCoM: () => void;
  onApplyPosePreset: (p: PosePresetId) => void;
  selectedCyclePreset: AnimPreset3DKind;
  onChangeCyclePreset: (c: AnimPreset3DKind) => void;
  onApplyCyclePreset: () => void;
  // Face / Morphs
  faceExpr3D: FaceExpr3D;
  onChangeFaceExpr: (expr: FaceExpr3D) => void;
  morphEntries: MorphTargetEntry[];
  morphValues: Record<string, number>;
  onChangeMorphValue: (key: string, val: number) => void;
  // Rigid Bone Attachments
  attachments: RigAttachmentItem[];
  selectedAttachmentId: string | null;
  onSelectAttachment: (id: string | null) => void;
  attachBoneId: string;
  onChangeAttachBoneId: (b: string) => void;
  onAddProceduralProp: (kind: 'sword' | 'shield' | 'aura' | 'block') => void;
  onPickGLBPropFile: () => void;
  onUpdateAttachmentScale: (id: string, scale: number) => void;
  onRemoveAttachment: (id: string) => void;
  propType: 'none' | 'katana' | 'staff';
  onChangePropType: (p: 'none' | 'katana' | 'staff') => void;
}

const GROUP_LABELS: { id: 'all' | GLBBoneGroupId; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'head_neck', label: 'Cabeça' },
  { id: 'torso_spine', label: 'Tronco' },
  { id: 'arm_l', label: 'Braço E' },
  { id: 'arm_r', label: 'Braço D' },
  { id: 'leg_l', label: 'Perna E' },
  { id: 'leg_r', label: 'Perna D' },
  { id: 'extras', label: 'Extras' },
];

export const PoseAndBonesPanel: React.FC<PoseAndBonesPanelProps> = ({
  activeGlbAsset,
  selectedGlbBoneName,
  onSelectGlbBone,
  showAllGlbBones,
  onToggleShowAllGlbBones,
  jointTick,
  glbPlaying,
  onToggleGlbPlaying,
  activeClipIdx,
  onSelectGlbClip,
  gizmoSpace,
  onChangeGizmoSpace,
  glbTransformMode,
  onChangeGlbTransformMode,
  anatomicalLimits,
  onToggleAnatomicalLimits,
  onRotateSelectedBoneAxis,
  onResetSelectedBone,
  onResetAllPose,
  onMirrorPose,
  spineArcPitch,
  spineArcTwist,
  onApplySpineArc,
  fingerSide,
  onChangeFingerSide,
  fingerCurl,
  onApplyFingerPreset,
  rig,
  rigArchetype,
  onSwitchArchetype,
  rigControlMode,
  onChangeRigControlMode,
  selectedJointId,
  onSelectJointId,
  selectedIKKey,
  onSelectIKKey,
  bodyStyle,
  onChangeBodyStyle,
  showMannequinMesh,
  onToggleMannequinMesh,
  lockFeetOnGround,
  onToggleLockFeet,
  onGroundFeet,
  showCoM,
  onToggleCoM,
  onApplyPosePreset,
  selectedCyclePreset,
  onChangeCyclePreset,
  onApplyCyclePreset,
  faceExpr3D,
  onChangeFaceExpr,
  morphEntries,
  morphValues,
  onChangeMorphValue,
  attachments,
  selectedAttachmentId,
  onSelectAttachment,
  attachBoneId,
  onChangeAttachBoneId,
  onAddProceduralProp,
  onPickGLBPropFile,
  onUpdateAttachmentScale,
  onRemoveAttachment,
  propType,
  onChangePropType,
}) => {
  const [sub, setSub] = useState<'pose' | 'hands_spine' | 'props_face'>('pose');
  const [boneFilter, setBoneFilter] = useState('');
  const [boneGroup, setBoneGroup] = useState<'all' | GLBBoneGroupId>('all');

  const usingGlbRig = Boolean(activeGlbAsset && activeGlbAsset.bones.length > 0);

  const groupedGlbBones = useMemo(() => {
    if (!activeGlbAsset) return [];
    const q = boneFilter.trim().toLowerCase();
    const total = activeGlbAsset.bones.length;
    return activeGlbAsset.bones.filter((b) => {
      if (!q && !showAllGlbBones && total > 65 && !isCoreGLBBone(b, total) && b.name !== selectedGlbBoneName) {
        return false;
      }
      const grp =
        (activeGlbAsset.boneGroups?.[b.name] as GLBBoneGroupId | undefined) ||
        classifyGLBBoneGroup(b.name);
      if (boneGroup !== 'all' && grp !== boneGroup) return false;
      if (q) {
        const lbl = (activeGlbAsset.boneLabels?.[b.name] || '').toLowerCase();
        if (!b.name.toLowerCase().includes(q) && !lbl.includes(q)) return false;
      }
      return true;
    });
  }, [activeGlbAsset, boneFilter, boneGroup, showAllGlbBones, selectedGlbBoneName]);

  const activeEulerDeg = useMemo((): [number, number, number] => {
    void jointTick;
    if (usingGlbRig && activeGlbAsset) {
      return getGLBBoneRelativeEulerDeg(activeGlbAsset, selectedGlbBoneName);
    }
    const j = rig?.joints[selectedJointId] || rig?.jointList[0];
    if (!j) return [0, 0, 0];
    return [
      Math.round(THREE.MathUtils.radToDeg(j.pivot.rotation.x)),
      Math.round(THREE.MathUtils.radToDeg(j.pivot.rotation.y)),
      Math.round(THREE.MathUtils.radToDeg(j.pivot.rotation.z)),
    ];
  }, [usingGlbRig, activeGlbAsset, selectedGlbBoneName, rig, selectedJointId, jointTick]);

  const attachableBonesList: { id: string; label: string }[] = usingGlbRig && activeGlbAsset
    ? activeGlbAsset.bones.map((b) => ({
        id: b.name,
        label: activeGlbAsset.boneLabels?.[b.name] || b.name,
      }))
    : (rig?.jointList || []).map((j) => ({ id: j.id, label: j.label }));

  return (
    <div className="space-y-3">
      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-[#12141a] p-1">
        {([
          ['pose', 'Esqueleto'],
          ['hands_spine', 'Mãos & Coluna'],
          ['props_face', 'Props & Rosto'],
        ] as const).map(([id, lbl]) => (
          <button
            key={id}
            onClick={() => setSub(id)}
            className={`rounded-md py-1 text-[10px] font-medium transition-colors ${
              sub === id ? 'bg-[#4f8ff7] text-white' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Common Transform Controls */}
      <div className="space-y-1.5 rounded-lg border border-white/10 bg-[#12141a] p-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            {(['local', 'global'] as const).map((sp) => (
              <button
                key={sp}
                onClick={() => onChangeGizmoSpace(sp)}
                className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium ${
                  gizmoSpace === sp
                    ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                    : 'border-white/10 bg-[#1a1e28] text-slate-300'
                }`}
              >
                <Globe className="h-3 w-3" /> {sp === 'local' ? 'Local' : 'Global'}
              </button>
            ))}
          </div>

          <button
            onClick={() => onToggleAnatomicalLimits(!anatomicalLimits)}
            className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium ${
              anatomicalLimits
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-[#1a1e28] text-slate-300'
            }`}
            title="Impedir giros que quebram joelhos, pescoço ou coluna"
          >
            <Lock className="h-3 w-3" /> Limites
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onMirrorPose}
            className="flex items-center justify-center gap-1 rounded border border-white/15 bg-[#1a1e28] py-1 text-[11px] text-sky-200 hover:border-[#4f8ff7]"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" /> Espelhar E↔D (M)
          </button>
          <button
            onClick={onResetAllPose}
            className="flex items-center justify-center gap-1 rounded border border-white/15 bg-[#1a1e28] py-1 text-[11px] text-slate-200 hover:border-amber-400"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Zerar Pose (A)
          </button>
        </div>
      </div>

      {sub === 'pose' && (
        <>
          {usingGlbRig && activeGlbAsset ? (
            <div className="space-y-2.5">
              {/* Embedded GLB Clips Player */}
              {activeGlbAsset.clips.length > 0 && (
                <div className="space-y-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-2">
                  <div className="flex items-center justify-between text-[11px] font-medium text-emerald-100">
                    <span>Clipes no .GLB ({activeGlbAsset.clips.length})</span>
                    <button
                      onClick={onToggleGlbPlaying}
                      className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
                        glbPlaying ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-slate-950'
                      }`}
                    >
                      {glbPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {glbPlaying ? 'Pausar p/ Posar' : 'Tocar Clipe'}
                    </button>
                  </div>
                  <select
                    value={activeClipIdx}
                    onChange={(e) => onSelectGlbClip(Number(e.target.value))}
                    className="w-full rounded border border-white/15 bg-[#12141a] px-2 py-1 text-[11px] text-white"
                  >
                    {activeGlbAsset.clips.map((c, idx) => (
                      <option key={idx} value={idx}>
                        {c.name || `Clipe ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Universal GLB Bone Controls */}
              <div className="space-y-2 rounded-lg border border-white/10 bg-[#12141a] p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-white">
                    Ossos ({activeGlbAsset.bones.length})
                  </span>
                  {activeGlbAsset.bones.length > 65 && (
                    <button
                      onClick={() => onToggleShowAllGlbBones(!showAllGlbBones)}
                      className={`rounded px-1.5 py-0.5 text-[10px] border ${
                        showAllGlbBones
                          ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-sky-200'
                          : 'border-white/10 bg-[#1a1e28] text-slate-300'
                      }`}
                      title="Alternar entre ossos principais e todos os ossos (saia/cabelo/dedos)"
                    >
                      {showAllGlbBones ? 'Mostrando Todos' : 'Só Principais'}
                    </button>
                  )}
                </div>

                <div className="rounded border border-white/10 bg-[#161a24] px-2 py-1 text-[10px] leading-snug text-slate-300">
                  Clique no <strong className="text-sky-300">braço, perna ou cabeça</strong> em 3D e use{' '}
                  <strong className="text-amber-300">Puxar IK (G)</strong> ou{' '}
                  <strong className="text-sky-300">Girar (R)</strong> na barra do visor.
                </div>

                {glbTransformMode === 'translate' &&
                  !isGLBRootOrPelvisBone(
                    selectedGlbBoneName,
                    activeGlbAsset.bones.findIndex((b) => b.name === selectedGlbBoneName)
                  ) && (
                    <div className="rounded border border-emerald-400/40 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-200">
                      Este osso é membro — usando <strong>Puxar IK / Girar</strong> ele não estica nem descola.
                    </div>
                  )}

                {/* Search + Group Pills */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-slate-400" />
                  <input
                    type="text"
                    value={boneFilter}
                    onChange={(e) => setBoneFilter(e.target.value)}
                    placeholder="Filtrar osso (ex: braço, L_94, spine)..."
                    className="w-full rounded border border-white/10 bg-[#1a1e28] py-1 pl-6 pr-2 text-[11px] text-white placeholder-slate-500 outline-none focus:border-[#4f8ff7]"
                  />
                </div>

                <div className="flex flex-wrap gap-1">
                  {GROUP_LABELS.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => setBoneGroup(g.id)}
                      className={`rounded px-1.5 py-0.5 text-[10px] ${
                        boneGroup === g.id
                          ? 'bg-[#4f8ff7] text-white'
                          : 'bg-[#1a1e28] text-slate-300 hover:text-white'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                  {groupedGlbBones.map((b) => {
                    const disp = activeGlbAsset.boneLabels?.[b.name] || b.name;
                    return (
                      <button
                        key={b.name}
                        onClick={() => onSelectGlbBone(b.name)}
                        title={b.name}
                        className={`flex w-full items-center justify-between gap-2 rounded border px-2 py-1 text-left text-[11px] ${
                          selectedGlbBoneName === b.name
                            ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                            : 'border-white/5 bg-[#1a1e28] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <span className="truncate font-mono-num">{disp}</span>
                        <Bone className="h-3 w-3 shrink-0 text-[#38bdf8]" />
                      </button>
                    );
                  })}
                  {groupedGlbBones.length === 0 && (
                    <div className="py-2 text-center text-[10px] text-slate-500">
                      Nenhum osso encontrado nesse filtro.
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Mannequin Rig Controls (IK + FK + Archetypes) */
            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#12141a] p-2">
                <div className="grid grid-cols-3 gap-1 flex-1">
                  {([
                    ['humanoid', 'Humano'],
                    ['quadruped', '4 Patas'],
                    ['monster', 'Monstro'],
                  ] as [RigArchetypeId, string][]).map(([aid, lbl]) => (
                    <button
                      key={aid}
                      onClick={() => onSwitchArchetype(aid)}
                      className={`rounded py-1 text-[10px] font-medium ${
                        rigArchetype === aid
                          ? 'bg-[#4f8ff7] text-white'
                          : 'bg-[#1a1e28] text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <button
                  onClick={onToggleMannequinMesh}
                  className="ml-1.5 rounded border border-white/15 bg-[#1a1e28] px-2 py-1 text-[10px] text-slate-200"
                >
                  {showMannequinMesh ? 'Ocultar' : 'Ver'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1">
                <button
                  onClick={() => onChangeRigControlMode('ik')}
                  className={`rounded border py-1.5 text-xs font-medium ${
                    rigControlMode === 'ik'
                      ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                      : 'border-white/10 bg-[#12141a] text-slate-300'
                  }`}
                >
                  IK Alvos (G)
                </button>
                <button
                  onClick={() => onChangeRigControlMode('fk')}
                  className={`rounded border py-1.5 text-xs font-medium ${
                    rigControlMode === 'fk'
                      ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                      : 'border-white/10 bg-[#12141a] text-slate-300'
                  }`}
                >
                  FK Ossos (R)
                </button>
              </div>

              {rigControlMode === 'ik' ? (
                <div className="grid grid-cols-2 gap-1">
                  {([
                    ['handL', 'Mão Esq.'],
                    ['handR', 'Mão Dir.'],
                    ['footL', 'Pé Esq.'],
                    ['footR', 'Pé Dir.'],
                  ] as const).map(([k, lbl]) => (
                    <button
                      key={k}
                      onClick={() => onSelectIKKey(k)}
                      className={`rounded border py-1.5 text-[11px] font-medium ${
                        selectedIKKey === k
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-white/10 bg-[#12141a] text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-white/10 bg-[#12141a] p-1.5">
                  {(rig?.jointList || []).map((j) => (
                    <button
                      key={j.id}
                      onClick={() => onSelectJointId(j.id)}
                      className={`flex w-full items-center justify-between rounded px-2 py-1 text-left text-[11px] ${
                        selectedJointId === j.id
                          ? 'bg-[#4f8ff7] text-white'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span>{j.label}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1">
                {(['anime', 'chibi', 'hero'] as Rig3DBodyStyle[]).map((bs) => (
                  <button
                    key={bs}
                    onClick={() => onChangeBodyStyle(bs)}
                    className={`rounded border py-1 text-[10px] capitalize ${
                      bodyStyle === bs
                        ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-white'
                        : 'border-white/10 bg-[#12141a] text-slate-300'
                    }`}
                  >
                    {bs}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-1">
                <button
                  onClick={onGroundFeet}
                  className="rounded border border-white/15 bg-[#12141a] py-1 text-[10px] text-emerald-200 hover:border-emerald-400"
                >
                  Pés no Chão
                </button>
                <button
                  onClick={onToggleLockFeet}
                  className={`rounded border py-1 text-[10px] ${
                    lockFeetOnGround
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-[#12141a] text-slate-300'
                  }`}
                >
                  {lockFeetOnGround ? 'Pés Travados' : 'Travar Pés'}
                </button>
                <button
                  onClick={onToggleCoM}
                  className={`flex items-center justify-center gap-1 rounded border py-1 text-[10px] ${
                    showCoM
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-[#12141a] text-slate-300'
                  }`}
                >
                  <Crosshair className="h-3 w-3" /> Equilíbrio
                </button>
              </div>

              <div className="space-y-1.5 rounded-lg border border-white/10 bg-[#12141a] p-2">
                <div className="text-[10px] font-semibold text-slate-300">Poses & Ciclos Prontos</div>
                <div className="grid grid-cols-4 gap-1">
                  {([
                    ['neutral', 'Neutra'],
                    ['guard', 'Guarda'],
                    ['slash', 'Golpe'],
                    ['run', 'Correr'],
                  ] as [PosePresetId, string][]).map(([pid, lbl]) => (
                    <button
                      key={pid}
                      onClick={() => onApplyPosePreset(pid)}
                      className="rounded border border-white/10 bg-[#1a1e28] py-1 text-[10px] text-slate-200 hover:border-[#4f8ff7]"
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  <select
                    value={selectedCyclePreset}
                    onChange={(e) => onChangeCyclePreset(e.target.value as AnimPreset3DKind)}
                    className="flex-1 rounded border border-white/15 bg-[#1a1e28] px-1.5 py-1 text-[10px] text-white"
                  >
                    <option value="idle">Ciclo Idle</option>
                    <option value="walk">Ciclo Andar</option>
                    <option value="run">Ciclo Correr</option>
                    <option value="attack">Golpe / Ataque</option>
                    <option value="jump">Salto</option>
                  </select>
                  <button
                    onClick={onApplyCyclePreset}
                    className="rounded bg-[#4f8ff7] px-2.5 py-1 text-[10px] font-medium text-white hover:bg-[#3b7be3]"
                  >
                    Gerar 3D
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Selected Bone Euler Fine Sliders (universal!) */}
          <div className="space-y-1.5 rounded-lg border border-white/10 bg-[#12141a] p-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="truncate font-semibold text-white">
                Ajuste Fino:{' '}
                <span className="text-[#38bdf8]">
                  {usingGlbRig
                    ? activeGlbAsset?.boneLabels?.[selectedGlbBoneName] ||
                      selectedGlbBoneName ||
                      activeGlbAsset?.bones[0]?.name
                    : rig?.joints[selectedJointId]?.label || selectedJointId}
                </span>
              </span>
              <button
                onClick={onResetSelectedBone}
                className="text-[10px] text-amber-300 hover:underline shrink-0"
              >
                Zerar Osso
              </button>
            </div>
            {(['x', 'y', 'z'] as const).map((axis, idx) => (
              <div key={axis} className="flex items-center gap-2 text-[10px]">
                <span className="w-4 font-mono-num uppercase text-slate-400">{axis}</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={activeEulerDeg[idx]}
                  onChange={(e) => onRotateSelectedBoneAxis(axis, Number(e.target.value))}
                  className="flex-1 accent-[#4f8ff7]"
                />
                <span className="w-9 text-right font-mono-num text-[#38bdf8]">
                  {activeEulerDeg[idx]}°
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {sub === 'hands_spine' && (
        <div className="space-y-3">
          {/* Spine & Neck Arc */}
          <div className="space-y-2 rounded-lg border border-white/10 bg-[#12141a] p-2.5">
            <div className="text-xs font-semibold text-white">Arco de Coluna & Pescoço</div>
            <p className="text-[10px] text-slate-400">
              Curva todos os ossos da coluna, peito e pescoço em conjunto (funciona tanto no .GLB quanto no Boneco Guia).
            </p>
            <div>
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>Inclinar Frente / Trás</span>
                <span className="font-mono-num text-[#38bdf8]">{spineArcPitch}°</span>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                value={spineArcPitch}
                onChange={(e) => onApplySpineArc(Number(e.target.value), spineArcTwist)}
                className="w-full accent-[#4f8ff7]"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>Torção de Quadril/Ombro (Twist)</span>
                <span className="font-mono-num text-[#38bdf8]">{spineArcTwist}°</span>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                value={spineArcTwist}
                onChange={(e) => onApplySpineArc(spineArcPitch, Number(e.target.value))}
                className="w-full accent-[#4f8ff7]"
              />
            </div>
          </div>

          {/* Hands & Fingers Quick Curl */}
          <div className="space-y-2 rounded-lg border border-white/10 bg-[#12141a] p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Controle Rápido de Mãos & Dedos</span>
              <div className="flex gap-1">
                {(['L', 'R', 'both'] as const).map((sd) => (
                  <button
                    key={sd}
                    onClick={() => onChangeFingerSide(sd)}
                    className={`rounded px-1.5 py-0.5 text-[10px] ${
                      fingerSide === sd
                        ? 'bg-[#4f8ff7] text-white'
                        : 'bg-[#1a1e28] text-slate-300'
                    }`}
                  >
                    {sd === 'L' ? 'Esq' : sd === 'R' ? 'Dir' : 'Ambas'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {([
                ['open', 'Mão Aberta'],
                ['relaxed', 'Relaxada'],
                ['fist', 'Punho Fechado'],
                ['point', 'Apontar'],
              ] as [HandPresetId, string][]).map(([pid, lbl]) => (
                <button
                  key={pid}
                  onClick={() => onApplyFingerPreset(pid)}
                  className="rounded border border-white/10 bg-[#1a1e28] py-1.5 text-[11px] text-slate-200 hover:border-[#4f8ff7]"
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>Fechar / Curvar Dedos</span>
                <span className="font-mono-num text-[#38bdf8]">{Math.round(fingerCurl * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(fingerCurl * 100)}
                onChange={(e) => onApplyFingerPreset(Number(e.target.value) / 100)}
                className="w-full accent-[#4f8ff7]"
              />
            </div>
          </div>
        </div>
      )}

      {sub === 'props_face' && (
        <div className="space-y-3">
          {/* Face Expressions & BlendShapes */}
          <div className="space-y-2 rounded-lg border border-white/10 bg-[#12141a] p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <Smile className="h-3.5 w-3.5 text-[#38bdf8]" /> Expressões & Shape Keys
            </div>

            {!usingGlbRig && (
              <div className="grid grid-cols-3 gap-1">
                {([
                  ['neutral', 'Neutro'],
                  ['happy', 'Feliz'],
                  ['angry', 'Bravo'],
                  ['surprised', 'Surpreso'],
                  ['blink', 'Piscar'],
                ] as [FaceExpr3D, string][]).map(([ex, lbl]) => (
                  <button
                    key={ex}
                    onClick={() => onChangeFaceExpr(ex)}
                    className={`rounded border py-1 text-[10px] ${
                      faceExpr3D === ex
                        ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                        : 'border-white/10 bg-[#1a1e28] text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            {morphEntries.length > 0 ? (
              <div className="max-h-36 space-y-1.5 overflow-y-auto pt-1">
                {morphEntries.map((mt) => {
                  const val = morphValues[mt.key] ?? 0;
                  return (
                    <div key={mt.key}>
                      <div className="flex justify-between text-[10px] text-slate-300">
                        <span className="truncate">{mt.targetName}</span>
                        <span className="font-mono-num text-[#38bdf8]">
                          {Math.round(val * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(val * 100)}
                        onChange={(e) => onChangeMorphValue(mt.key, Number(e.target.value) / 100)}
                        className="w-full accent-[#4f8ff7]"
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              usingGlbRig && (
                <div className="text-[10px] text-slate-400">
                  Nenhum Shape Key detectado neste .GLB (se criar Shape Keys no Blender, os controles aparecem aqui).
                </div>
              )
            )}
          </div>

          {/* Rigid Bone Attachments */}
          <div className="space-y-2 rounded-lg border border-white/10 bg-[#12141a] p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <UserCheck className="h-3.5 w-3.5 text-[#38bdf8]" /> Prender Acessório Rígido em Osso
            </div>
            <p className="text-[10px] text-slate-400">
              Anexa armas ou props direto no osso escolhido (sem deformar malha).
            </p>

            {!usingGlbRig && (
              <div className="grid grid-cols-3 gap-1">
                {(['none', 'katana', 'staff'] as const).map((pt) => (
                  <button
                    key={pt}
                    onClick={() => onChangePropType(pt)}
                    className={`rounded border py-1 text-[10px] ${
                      propType === pt
                        ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                        : 'border-white/10 bg-[#1a1e28] text-slate-300'
                    }`}
                  >
                    {pt === 'none' ? 'Sem Arma' : pt === 'katana' ? 'Katana' : 'Cajado'}
                  </button>
                ))}
              </div>
            )}

            <select
              value={attachBoneId}
              onChange={(e) => onChangeAttachBoneId(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#1a1e28] px-2 py-1 text-[11px] text-white"
            >
              {attachableBonesList.map((b) => (
                <option key={b.id} value={b.id}>
                  Osso: {b.label}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-3 gap-1">
              <button
                onClick={() => onAddProceduralProp('sword')}
                className="flex items-center justify-center gap-1 rounded border border-white/15 bg-[#1a1e28] py-1 text-[10px] text-slate-200 hover:border-[#4f8ff7]"
              >
                <Sword className="h-3 w-3" /> Espada
              </button>
              <button
                onClick={() => onAddProceduralProp('shield')}
                className="flex items-center justify-center gap-1 rounded border border-white/15 bg-[#1a1e28] py-1 text-[10px] text-slate-200 hover:border-[#4f8ff7]"
              >
                <Shield className="h-3 w-3" /> Escudo
              </button>
              <button
                onClick={onPickGLBPropFile}
                className="flex items-center justify-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 py-1 text-[10px] text-sky-200 hover:bg-sky-500/25"
              >
                <FileUp className="h-3 w-3" /> .GLB
              </button>
            </div>

            {attachments.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-white/10">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    onClick={() => onSelectAttachment(att.id)}
                    className={`cursor-pointer rounded border p-1.5 text-[11px] space-y-1 ${
                      selectedAttachmentId === att.id
                        ? 'border-[#38bdf8] bg-[#4f8ff7]/20'
                        : 'border-white/10 bg-[#1a1e28]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-medium text-white">
                        {att.label} ({att.boneId})
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveAttachment(att.id);
                        }}
                        className="text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={250}
                      value={Math.round(att.scale * 100)}
                      onChange={(e) => onUpdateAttachmentScale(att.id, Number(e.target.value) / 100)}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full accent-[#4f8ff7]"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
