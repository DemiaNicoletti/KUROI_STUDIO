import React, { useState } from 'react';
import {
  Camera,
  Copy,
  Download,
  FileUp,
  Flame,
  ImagePlus,
  Move,
  Pause,
  Play,
  RotateCw,
  Scaling,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  VFX2DGeometryMode,
  VFX3DItem,
  VFX3DKind,
  VFXMotionBehavior,
} from '../../engine/vfx3dEngine';
import type { FrameRangeSelection } from '../../types/studio';

interface VfxAndExportPanelProps {
  vfxItems: VFX3DItem[];
  selectedVfxId: string | null;
  onSelectVfx: (id: string) => void;
  vfxTransformMode: 'translate' | 'rotate' | 'scale';
  onChangeVfxTransformMode: (m: 'translate' | 'rotate' | 'scale') => void;
  attachableBones: { id: string; label: string }[];
  onSpawnProceduralVFX: (kind: Exclude<VFX3DKind, 'drawn_2d' | 'glb_vfx'>) => void;
  onPickGLBVFX: () => void;
  onPick2DVFX: () => void;
  onReplayVFX: (vfx: VFX3DItem) => void;
  onTogglePlayVFX: (vfx: VFX3DItem) => void;
  onUpdateVFXProp: (vfx: VFX3DItem, patch: Partial<VFX3DItem>) => void;
  onRebuild2DGeo: (vfx: VFX3DItem, mode: VFX2DGeometryMode) => void;
  onAttachVFXBone: (vfxId: string, boneId: string) => void;
  onDuplicateVFX: (id: string) => void;
  onRemoveVFX: (id: string) => void;
  onExportGodotVFX: (vfx: VFX3DItem) => void;
  // Character / Scene Exports
  frameRange: FrameRangeSelection;
  includeFantasyCycles: boolean;
  onToggleFantasyCycles: (v: boolean) => void;
  hasGlbRigActive: boolean;
  onExportGodot3DPackage: () => void;
  onExportFormat: (fmt: 'glb' | 'gltf' | 'obj') => void;
  onSaveCleanRenderPNG: () => void;
}

export const VfxAndExportPanel: React.FC<VfxAndExportPanelProps> = ({
  vfxItems,
  selectedVfxId,
  onSelectVfx,
  vfxTransformMode,
  onChangeVfxTransformMode,
  attachableBones,
  onSpawnProceduralVFX,
  onPickGLBVFX,
  onPick2DVFX,
  onReplayVFX,
  onTogglePlayVFX,
  onUpdateVFXProp,
  onRebuild2DGeo,
  onAttachVFXBone,
  onDuplicateVFX,
  onRemoveVFX,
  onExportGodotVFX,
  frameRange,
  includeFantasyCycles,
  onToggleFantasyCycles,
  hasGlbRigActive,
  onExportGodot3DPackage,
  onExportFormat,
  onSaveCleanRenderPNG,
}) => {
  const [sub, setSub] = useState<'vfx' | 'export'>('vfx');
  const selectedVfx = vfxItems.find((v) => v.id === selectedVfxId) || null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#12141a] p-1">
        <button
          onClick={() => setSub('vfx')}
          className={`rounded-md py-1 text-[11px] font-medium ${
            sub === 'vfx' ? 'bg-[#4f8ff7] text-white' : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          VFX 2D + 3D ({vfxItems.length})
        </button>
        <button
          onClick={() => setSub('export')}
          className={`rounded-md py-1 text-[11px] font-medium ${
            sub === 'export' ? 'bg-[#4f8ff7] text-white' : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          Exportar Godot / .GLB
        </button>
      </div>

      {sub === 'vfx' ? (
        <div className="space-y-2.5">
          {/* VFX Creation */}
          <div className="space-y-1.5 rounded-lg border border-white/10 bg-[#12141a] p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <Flame className="h-3.5 w-3.5 text-amber-400" /> Criar Efeito 2D / 3D
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => onSpawnProceduralVFX('slash_arc')}
                className="rounded border border-white/10 bg-[#1a1e28] py-1 text-[10px] text-sky-200 hover:border-[#4f8ff7]"
              >
                + Corte Anime
              </button>
              <button
                onClick={() => onSpawnProceduralVFX('falling_strike')}
                className="rounded border border-white/10 bg-[#1a1e28] py-1 text-[10px] text-rose-200 hover:border-rose-400"
              >
                + Espadão Caindo
              </button>
              <button
                onClick={() => onSpawnProceduralVFX('area_rune')}
                className="rounded border border-white/10 bg-[#1a1e28] py-1 text-[10px] text-purple-200 hover:border-purple-400"
              >
                + Runa AoE Chão
              </button>
              <button
                onClick={() => onSpawnProceduralVFX('lightning_burst')}
                className="rounded border border-white/10 bg-[#1a1e28] py-1 text-[10px] text-blue-200 hover:border-blue-400"
              >
                + Raios Mangá
              </button>
              <button
                onClick={() => onSpawnProceduralVFX('impact_ring')}
                className="rounded border border-white/10 bg-[#1a1e28] py-1 text-[10px] text-amber-200 hover:border-amber-400"
              >
                + Anel Impacto
              </button>
              <button
                onClick={() => onSpawnProceduralVFX('aura_flame')}
                className="rounded border border-white/10 bg-[#1a1e28] py-1 text-[10px] text-orange-200 hover:border-orange-400"
              >
                + Aura / Chama
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 pt-1">
              <button
                onClick={onPick2DVFX}
                className="flex items-center justify-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 py-1.5 text-[10px] font-medium text-sky-200 hover:bg-sky-500/25"
              >
                <ImagePlus className="h-3 w-3" /> + Flipbook 2D PNG
              </button>
              <button
                onClick={onPickGLBVFX}
                className="flex items-center justify-center gap-1 rounded border border-purple-400/40 bg-purple-500/15 py-1.5 text-[10px] font-medium text-purple-200 hover:bg-purple-500/25"
              >
                <FileUp className="h-3 w-3" /> + Skill .GLB 3D
              </button>
            </div>
          </div>

          {/* Active VFX List */}
          {vfxItems.length > 0 && (
            <div className="max-h-28 space-y-1 overflow-y-auto">
              {vfxItems.map((v) => (
                <div
                  key={v.id}
                  onClick={() => onSelectVfx(v.id)}
                  className={`flex cursor-pointer items-center justify-between rounded border px-2 py-1 text-[11px] ${
                    selectedVfxId === v.id
                      ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-white'
                      : 'border-white/10 bg-[#12141a] text-slate-300'
                  }`}
                >
                  <span className="truncate">{v.name}</span>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onDuplicateVFX(v.id)}
                      className="p-0.5 text-slate-400 hover:text-sky-300"
                      title="Duplicar VFX"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => onRemoveVFX(v.id)}
                      className="p-0.5 text-slate-400 hover:text-rose-300"
                      title="Excluir VFX"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Selected VFX Inspector */}
          {selectedVfx && (
            <div className="space-y-2 rounded-lg border border-white/10 bg-[#12141a] p-2.5">
              <div className="flex items-center justify-between gap-1">
                <button
                  onClick={() => onReplayVFX(selectedVfx)}
                  className="flex flex-1 items-center justify-center gap-1 rounded bg-amber-500 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Zap className="h-3.5 w-3.5" /> Testar Golpe
                </button>
                <button
                  onClick={() => onTogglePlayVFX(selectedVfx)}
                  className="flex items-center gap-1 rounded border border-white/15 bg-[#1a1e28] px-2.5 py-1.5 text-[11px] text-white"
                >
                  {selectedVfx.playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {([
                  ['translate', 'Mover', Move],
                  ['rotate', 'Girar', RotateCw],
                  ['scale', 'Escala', Scaling],
                ] as const).map(([m, lbl, Icon]) => (
                  <button
                    key={m}
                    onClick={() => onChangeVfxTransformMode(m)}
                    className={`flex items-center justify-center gap-1 rounded border py-1 text-[10px] ${
                      vfxTransformMode === m
                        ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                        : 'border-white/10 bg-[#1a1e28] text-slate-300'
                    }`}
                  >
                    <Icon className="h-3 w-3" /> {lbl}
                  </button>
                ))}
              </div>

              {selectedVfx.kind === 'drawn_2d' && (
                <div className="grid grid-cols-3 gap-1">
                  {([
                    ['plane', 'Plano'],
                    ['cross', 'Cruz 3D'],
                    ['curved', 'Arco'],
                  ] as [VFX2DGeometryMode, string][]).map(([gm, lbl]) => (
                    <button
                      key={gm}
                      onClick={() => onRebuild2DGeo(selectedVfx, gm)}
                      className={`rounded border py-1 text-[10px] ${
                        selectedVfx.geometry2DMode === gm
                          ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                          : 'border-white/10 bg-[#1a1e28] text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <div className="mb-1 text-[10px] text-slate-400">Comportamento & Osso</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={selectedVfx.motionBehavior}
                    onChange={(e) =>
                      onUpdateVFXProp(selectedVfx, {
                        motionBehavior: e.target.value as VFXMotionBehavior,
                      })
                    }
                    className="rounded border border-white/15 bg-[#1a1e28] px-1.5 py-1 text-[10px] text-white"
                  >
                    <option value="static">Parado (Loop)</option>
                    <option value="drop_impact">Cair & Impactar</option>
                    <option value="aoe_expand">Expandir AoE</option>
                    <option value="projectile_forward">Projétil</option>
                    <option value="orbit_spin">Girar em Órbita</option>
                  </select>
                  <select
                    value={selectedVfx.boneId}
                    onChange={(e) => onAttachVFXBone(selectedVfx.id, e.target.value)}
                    className="rounded border border-white/15 bg-[#1a1e28] px-1.5 py-1 text-[10px] text-white"
                  >
                    <option value="">Solto na Cena</option>
                    {attachableBones.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between text-[10px] text-slate-300">
                    <span>Velocidade</span>
                    <span className="font-mono-num text-[#38bdf8]">{selectedVfx.speed.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={40}
                    value={Math.round(selectedVfx.speed * 10)}
                    onChange={(e) =>
                      onUpdateVFXProp(selectedVfx, { speed: Number(e.target.value) / 10 })
                    }
                    className="w-full accent-[#4f8ff7]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[10px] text-slate-300">
                    <span>Escala</span>
                    <span className="font-mono-num text-[#38bdf8]">{selectedVfx.scale.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={40}
                    value={Math.round(selectedVfx.scale * 10)}
                    onChange={(e) =>
                      onUpdateVFXProp(selectedVfx, { scale: Number(e.target.value) / 10 })
                    }
                    className="w-full accent-[#4f8ff7]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[10px] text-slate-300">
                  <Sparkles className="h-3 w-3 text-[#38bdf8]" /> Brilho:
                  <input
                    type="color"
                    value={selectedVfx.emissiveColor}
                    onChange={(e) =>
                      onUpdateVFXProp(selectedVfx, { emissiveColor: e.target.value })
                    }
                    className="h-6 w-8 cursor-pointer rounded border border-white/15 bg-transparent"
                  />
                </label>
                <button
                  onClick={() => onExportGodotVFX(selectedVfx)}
                  className="rounded border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[10px] font-medium text-sky-200 hover:bg-sky-500/25"
                >
                  Prefab Godot Skill
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Export Section */
        <div className="space-y-3">
          {frameRange.enabled && (
            <div className="rounded-lg border border-amber-400/40 bg-amber-500/15 p-2 text-[10px] text-amber-100">
              Trecho ativo na Timeline: <strong>Q{frameRange.start} → Q{frameRange.end}</strong>. A exportação vai gerar apenas esse intervalo.
            </div>
          )}

          <div className="space-y-1.5 rounded-lg border border-sky-400/30 bg-[#4f8ff7]/10 p-2.5">
            <div className="text-xs font-semibold text-[#7fb2ff]">Para Jogos (Godot 4)</div>
            {!hasGlbRigActive && (
              <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeFantasyCycles}
                  onChange={(e) => onToggleFantasyCycles(e.target.checked)}
                  className="accent-[#4f8ff7]"
                />
                <span>Incluir 8 ciclos prontos no Boneco Guia</span>
              </label>
            )}
            <button
              onClick={onExportGodot3DPackage}
              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#4f8ff7] py-2 text-xs font-semibold text-white hover:bg-[#3b7be3]"
            >
              <Download className="h-3.5 w-3.5" /> Pacote Godot 4 (.GLB + .GD)
            </button>
          </div>

          <div className="space-y-2 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-2.5">
            <div className="text-xs font-semibold text-emerald-200">
              Exportação Direta (Blender / Unity / PNG)
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => onExportFormat('glb')}
                className="rounded border border-emerald-400/40 bg-[#12141a] py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
              >
                .GLB
              </button>
              <button
                onClick={() => onExportFormat('gltf')}
                className="rounded border border-emerald-400/40 bg-[#12141a] py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
              >
                .glTF
              </button>
              <button
                onClick={() => onExportFormat('obj')}
                className="rounded border border-emerald-400/40 bg-[#12141a] py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
              >
                .OBJ
              </button>
            </div>
            <button
              onClick={onSaveCleanRenderPNG}
              className="flex w-full items-center justify-center gap-1.5 rounded border border-white/15 bg-[#12141a] py-1.5 text-[11px] text-slate-200 hover:border-emerald-400"
            >
              <Camera className="h-3.5 w-3.5" /> Salvar Render Limpo (.PNG)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
