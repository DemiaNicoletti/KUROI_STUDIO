import React from 'react';
import {
  Bone,
  Eye,
  EyeOff,
  FileUp,
  Focus,
  Move,
  RotateCcw,
  RotateCw,
  Scaling,
  Trash2,
} from 'lucide-react';
import { GODOT_MODULAR_SLOTS } from '../../engine/godotExportBridge';
import type { ModularSlotId } from '../../engine/sculpt3dEngine';
import type { ImportedAssetItem } from './types';

interface AssemblePanelProps {
  importedAssets: ImportedAssetItem[];
  selectedAssetId: string | null;
  onSelectAsset: (id: string) => void;
  assetTransformMode: 'translate' | 'rotate' | 'scale';
  onChangeTransformMode: (m: 'translate' | 'rotate' | 'scale') => void;
  preserveBlenderScale: boolean;
  onTogglePreserveBlenderScale: (val: boolean) => void;
  showMannequinMesh: boolean;
  onToggleMannequinMesh: () => void;
  showGlbSkeleton: boolean;
  onToggleGlbSkeleton: () => void;
  customSlots: string[];
  onImportGLBClick: () => void;
  onToggleAssetVisible: (id: string) => void;
  onUpdateAssetSlot: (id: string, slot: ModularSlotId) => void;
  onUpdateAssetScaleMult: (id: string, mult: number) => void;
  onResetAssetTransform: (id: string) => void;
  onRemoveAsset: (id: string) => void;
  onClearAllAssets: () => void;
  onFrameScene: () => void;
}

export const AssemblePanel: React.FC<AssemblePanelProps> = ({
  importedAssets,
  selectedAssetId,
  onSelectAsset,
  assetTransformMode,
  onChangeTransformMode,
  preserveBlenderScale,
  onTogglePreserveBlenderScale,
  showMannequinMesh,
  onToggleMannequinMesh,
  showGlbSkeleton,
  onToggleGlbSkeleton,
  customSlots,
  onImportGLBClick,
  onToggleAssetVisible,
  onUpdateAssetSlot,
  onUpdateAssetScaleMult,
  onResetAssetTransform,
  onRemoveAsset,
  onClearAllAssets,
  onFrameScene,
}) => {
  const selectedAsset = importedAssets.find((a) => a.id === selectedAssetId) || null;
  const allSlots = [
    ...GODOT_MODULAR_SLOTS,
    ...customSlots
      .filter((cid) => !GODOT_MODULAR_SLOTS.some((s) => s.id === cid))
      .map((cid) => ({ id: cid as ModularSlotId, label: `${cid} (Custom)` })),
  ];

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-sky-400/25 bg-sky-500/10 p-2.5 text-[11px] leading-relaxed text-sky-100">
        <div className="font-semibold text-white">Pipeline Direto Blender → Kuroi</div>
        <p className="mt-0.5 text-[10px] text-sky-200/90">
          Modele, pinte texturas/dobras de peso e crie o esqueleto no Blender. Exporte em <strong>.GLB</strong> e traga aqui para posar ossos, usar Onion Skin 3D, combinar VFX e exportar para Godot 4.
        </p>
      </div>

      <button
        onClick={onImportGLBClick}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#4f8ff7] py-2 text-xs font-semibold text-white hover:bg-[#3b7be3]"
      >
        <FileUp className="h-4 w-4" /> + Importar .GLB / .glTF do Blender
      </button>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={onToggleMannequinMesh}
          className={`flex items-center justify-center gap-1 rounded border py-1.5 text-[11px] ${
            showMannequinMesh
              ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-white'
              : 'border-white/10 bg-[#12141a] text-slate-300'
          }`}
        >
          {showMannequinMesh ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          Boneco Guia
        </button>
        <button
          onClick={onToggleGlbSkeleton}
          className={`flex items-center justify-center gap-1 rounded border py-1.5 text-[11px] ${
            showGlbSkeleton
              ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-white'
              : 'border-white/10 bg-[#12141a] text-slate-300'
          }`}
        >
          <Bone className="h-3.5 w-3.5" /> Esqueleto .GLB
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#12141a] px-2.5 py-1.5">
        <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={preserveBlenderScale}
            onChange={(e) => onTogglePreserveBlenderScale(e.target.checked)}
            className="accent-[#4f8ff7]"
          />
          <span>Manter escala do Blender entre peças</span>
        </label>
        <button
          onClick={onFrameScene}
          className="flex shrink-0 items-center gap-1 rounded border border-white/15 bg-[#1e222d] px-2 py-1 text-[10px] text-sky-200 hover:border-[#4f8ff7]"
          title="Enquadrar modelos (F)"
        >
          <Focus className="h-3 w-3" /> (F)
        </button>
      </div>

      {/* Transform Mode */}
      {selectedAsset && (
        <div className="space-y-1.5 rounded-lg border border-white/10 bg-[#12141a] p-2">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Gizmo da Peça</span>
            <button
              onClick={() => onResetAssetTransform(selectedAsset.id)}
              className="flex items-center gap-1 text-[10px] text-[#38bdf8] hover:underline"
            >
              <RotateCcw className="h-3 w-3" /> Zerar Posição
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {([
              ['translate', 'Mover (G)', Move],
              ['rotate', 'Girar (R)', RotateCw],
              ['scale', 'Escala (S)', Scaling],
            ] as const).map(([m, lbl, Icon]) => (
              <button
                key={m}
                onClick={() => onChangeTransformMode(m)}
                className={`flex items-center justify-center gap-1 rounded border py-1 text-[10px] font-medium ${
                  assetTransformMode === m
                    ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                    : 'border-white/10 bg-[#1e222d] text-slate-300'
                }`}
              >
                <Icon className="h-3 w-3" /> {lbl}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Imported Assets List */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            Modelos na Cena ({importedAssets.length})
          </span>
          {importedAssets.length > 0 && (
            <button
              onClick={onClearAllAssets}
              className="text-[10px] text-rose-300 hover:text-rose-200"
            >
              Limpar Cena
            </button>
          )}
        </div>

        {importedAssets.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/15 bg-[#12141a] p-3 text-center text-[11px] text-slate-400">
            Nenhum .GLB importado ainda. Arraste um arquivo .GLB do Blender para a tela ou clique no botão acima.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
            {importedAssets.map((asset) => {
              const isSel = asset.id === selectedAssetId;
              return (
                <div
                  key={asset.id}
                  onClick={() => onSelectAsset(asset.id)}
                  className={`cursor-pointer rounded-lg border p-2 transition-colors space-y-1.5 ${
                    isSel
                      ? 'border-[#4f8ff7] bg-[#4f8ff7]/15'
                      : 'border-white/10 bg-[#12141a] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-white">{asset.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {asset.bones.length > 0
                          ? `${asset.bones.length} ossos${asset.clips.length > 0 ? ` · ${asset.clips.length} clipe(s)` : ''}`
                          : 'Malha sem ossos (Prop)'}{' '}
                        · {Math.round(asset.triangleCount / 100) / 10}k tris
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleAssetVisible(asset.id);
                      }}
                      className="rounded p-1 text-slate-300 hover:bg-white/10"
                      title={asset.visible ? 'Ocultar' : 'Mostrar'}
                    >
                      {asset.visible ? <Eye className="h-3.5 w-3.5 text-[#38bdf8]" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveAsset(asset.id);
                      }}
                      className="rounded p-1 text-slate-400 hover:text-rose-300"
                      title="Remover"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {isSel && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={asset.slot}
                        onChange={(e) => onUpdateAssetSlot(asset.id, e.target.value as ModularSlotId)}
                        className="rounded border border-white/15 bg-[#1a1e28] px-1.5 py-1 text-[10px] text-white"
                      >
                        {allSlots.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-400">Esc:</span>
                        <input
                          type="range"
                          min={20}
                          max={250}
                          value={Math.round(asset.scaleMult * 100)}
                          onChange={(e) => onUpdateAssetScaleMult(asset.id, Number(e.target.value) / 100)}
                          className="flex-1 accent-[#4f8ff7]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
