import React, { useState } from 'react';
import {
  Contrast,
  FlipHorizontal2,
  Focus,
  ImagePlus,
  Layers,
  Lock,
  RefreshCw,
  Sparkles,
  Unlock,
} from 'lucide-react';
import type { GameTextureKind } from '../../engine/sculpt3dEngine';
import type { CamViewId, RefOverlay3DState } from './types';

interface LookDevRefPanelProps {
  toonMode: boolean;
  onToggleToonMode: (v: boolean) => void;
  toonSteps: 2 | 3;
  onChangeToonSteps: (s: 2 | 3) => void;
  gameOutline: boolean;
  onToggleGameOutline: (v: boolean) => void;
  outlineWidth: number;
  onChangeOutlineWidth: (w: number) => void;
  outlineColor: string;
  onChangeOutlineColor: (c: string) => void;
  gameTexture: GameTextureKind;
  onChangeGameTexture: (t: GameTextureKind) => void;
  mangaLight: boolean;
  onToggleMangaLight: (v: boolean) => void;
  autoTurntable: boolean;
  onToggleAutoTurntable: (v: boolean) => void;
  camView: CamViewId;
  onGoToCameraView: (v: CamViewId) => void;
  fov: number;
  onChangeFov: (f: number) => void;
  onFrameScene: () => void;
  refOverlay: RefOverlay3DState;
  onUpdateRefOverlay: (updater: (prev: RefOverlay3DState) => RefOverlay3DState) => void;
  onPickRefFile: () => void;
  onLoadRefUrl: (url: string) => void;
  onPickFloatingRef: () => void;
  floatingRefCount: number;
  showFloatingRefs: boolean;
  onToggleShowFloatingRefs: (v: boolean) => void;
}

export const LookDevRefPanel: React.FC<LookDevRefPanelProps> = ({
  toonMode,
  onToggleToonMode,
  toonSteps,
  onChangeToonSteps,
  gameOutline,
  onToggleGameOutline,
  outlineWidth,
  onChangeOutlineWidth,
  outlineColor,
  onChangeOutlineColor,
  gameTexture,
  onChangeGameTexture,
  mangaLight,
  onToggleMangaLight,
  autoTurntable,
  onToggleAutoTurntable,
  camView,
  onGoToCameraView,
  fov,
  onChangeFov,
  onFrameScene,
  refOverlay,
  onUpdateRefOverlay,
  onPickRefFile,
  onLoadRefUrl,
  onPickFloatingRef,
  floatingRefCount,
  showFloatingRefs,
  onToggleShowFloatingRefs,
}) => {
  const [urlDraft, setUrlDraft] = useState('');

  return (
    <div className="space-y-3">
      {/* Animation Reference Sheet Section */}
      <div className="space-y-2 rounded-lg border border-sky-400/30 bg-[#12141a] p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-white">Folha de Referência 3D (Net ou 2D)</span>
          {refOverlay.frames.length > 1 && (
            <span className="font-mono-num text-[10px] text-[#38bdf8]">
              {refOverlay.frames.length} quadros
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onPickRefFile}
            className="flex items-center justify-center gap-1 rounded bg-[#4f8ff7] py-1.5 text-[11px] font-medium text-white hover:bg-[#3b7be3]"
          >
            <ImagePlus className="h-3.5 w-3.5" /> Imagem Local
          </button>
          <button
            onClick={onPickFloatingRef}
            className="flex items-center justify-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
          >
            <Layers className="h-3.5 w-3.5" /> + Quadro Solto ({floatingRefCount})
          </button>
        </div>

        <div className="flex gap-1">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="Colar link (URL) de sprite/ref da net..."
            className="min-w-0 flex-1 rounded border border-white/15 bg-[#1a1e28] px-2 py-1 text-[11px] text-white placeholder-slate-500 outline-none focus:border-[#4f8ff7]"
          />
          <button
            onClick={() => {
              const trimmed = urlDraft.trim();
              if (!trimmed) return;
              onLoadRefUrl(trimmed);
              setUrlDraft('');
            }}
            className="rounded border border-sky-400/40 bg-sky-500/20 px-2.5 py-1 text-[11px] font-medium text-sky-100 hover:bg-sky-500/30"
          >
            Abrir URL
          </button>
        </div>

        {floatingRefCount > 0 && (
          <label className="flex items-center justify-between text-[10px] text-slate-300 cursor-pointer">
            <span>Exibir quadros flutuantes</span>
            <input
              type="checkbox"
              checked={showFloatingRefs}
              onChange={(e) => onToggleShowFloatingRefs(e.target.checked)}
              className="accent-[#38bdf8]"
            />
          </label>
        )}

        {(refOverlay.src || refOverlay.frames.length > 0) && (
          <div className="space-y-2 border-t border-white/10 pt-2">
            {refOverlay.frames.length > 1 && (
              <label className="flex items-center justify-between text-[11px] text-emerald-200 cursor-pointer">
                <span>Sincronizar quadros 2D com a Timeline 3D</span>
                <input
                  type="checkbox"
                  checked={refOverlay.syncWithTimeline}
                  onChange={(e) =>
                    onUpdateRefOverlay((r) => ({ ...r, syncWithTimeline: e.target.checked }))
                  }
                  className="accent-emerald-400"
                />
              </label>
            )}

            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => onUpdateRefOverlay((r) => ({ ...r, mode: 'behind' }))}
                className={`rounded border py-1 text-[10px] ${
                  refOverlay.mode === 'behind'
                    ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                    : 'border-white/10 bg-[#1a1e28] text-slate-300'
                }`}
              >
                Atrás do 3D
              </button>
              <button
                onClick={() => onUpdateRefOverlay((r) => ({ ...r, mode: 'front' }))}
                className={`rounded border py-1 text-[10px] ${
                  refOverlay.mode === 'front'
                    ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                    : 'border-white/10 bg-[#1a1e28] text-slate-300'
                }`}
              >
                Frente Transparente
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => onUpdateRefOverlay((r) => ({ ...r, locked: !r.locked }))}
                className={`flex items-center justify-center gap-1 rounded border py-1 text-[10px] ${
                  !refOverlay.locked
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-[#1a1e28] text-slate-300'
                }`}
              >
                {refOverlay.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                {refOverlay.locked ? 'Travar Cliques' : 'Arrastar Guia'}
              </button>
              <button
                onClick={() => onUpdateRefOverlay((r) => ({ ...r, flipped: !r.flipped }))}
                className="flex items-center justify-center gap-1 rounded border border-white/10 bg-[#1a1e28] py-1 text-[10px] text-slate-300 hover:border-[#38bdf8]"
              >
                <FlipHorizontal2 className="h-3 w-3" /> Espelhar X
              </button>
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>Opacidade</span>
                <span className="font-mono-num text-[#38bdf8]">
                  {Math.round(refOverlay.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(refOverlay.opacity * 100)}
                onChange={(e) =>
                  onUpdateRefOverlay((r) => ({ ...r, opacity: Number(e.target.value) / 100 }))
                }
                className="w-full accent-[#4f8ff7]"
              />
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>Escala da Referência</span>
                <span className="font-mono-num text-[#38bdf8]">
                  {Math.round(refOverlay.scale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={25}
                max={250}
                value={Math.round(refOverlay.scale * 100)}
                onChange={(e) =>
                  onUpdateRefOverlay((r) => ({ ...r, scale: Number(e.target.value) / 100 }))
                }
                className="w-full accent-[#4f8ff7]"
              />
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => onUpdateRefOverlay((r) => ({ ...r, x: 0, y: 0, scale: 1 }))}
                className="rounded border border-white/10 bg-[#1a1e28] py-1 text-[10px] text-slate-200"
              >
                Centralizar
              </button>
              <button
                onClick={() =>
                  onUpdateRefOverlay((r) => ({ ...r, src: null, frames: [], name: '' }))
                }
                className="rounded border border-rose-400/40 bg-rose-500/15 py-1 text-[10px] text-rose-200"
              >
                Remover Guia
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Shader LookDev */}
      <div className="space-y-2 rounded-lg border border-white/10 bg-[#12141a] p-2.5">
        <div className="text-xs font-semibold text-white">Visual Anime / Cel-Shading</div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => onToggleToonMode(!toonMode)}
            className={`flex items-center justify-center gap-1 rounded border py-1.5 text-[11px] font-medium ${
              toonMode
                ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                : 'border-white/10 bg-[#1a1e28] text-slate-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#38bdf8]" /> Toon / Cel
          </button>
          <button
            onClick={() => onToggleMangaLight(!mangaLight)}
            className={`flex items-center justify-center gap-1 rounded border py-1.5 text-[11px] font-medium ${
              mangaLight
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-[#1a1e28] text-slate-300'
            }`}
          >
            <Contrast className="h-3.5 w-3.5" /> Luz Mangá
          </button>
        </div>

        {toonMode && (
          <div className="grid grid-cols-2 gap-1">
            {([2, 3] as const).map((st) => (
              <button
                key={st}
                onClick={() => onChangeToonSteps(st)}
                className={`rounded border py-1 text-[10px] ${
                  toonSteps === st
                    ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-white'
                    : 'border-white/10 bg-[#1a1e28] text-slate-300'
                }`}
              >
                {st} Tons de Sombra
              </button>
            ))}
          </div>
        )}

        <label className="flex items-center justify-between text-[11px] text-slate-200 cursor-pointer pt-1">
          <span>Borda Escura / Contorno (Alpha Safe)</span>
          <input
            type="checkbox"
            checked={gameOutline}
            onChange={(e) => onToggleGameOutline(e.target.checked)}
            className="accent-[#4f8ff7]"
          />
        </label>

        {gameOutline && (
          <div className="grid grid-cols-[1fr_auto] items-center gap-2">
            <div>
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Espessura</span>
                <span className="font-mono-num text-[#38bdf8]">
                  {(outlineWidth * 1000).toFixed(0)}
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={35}
                value={Math.round(outlineWidth * 1000)}
                onChange={(e) => onChangeOutlineWidth(Number(e.target.value) / 1000)}
                className="w-full accent-[#4f8ff7]"
              />
            </div>
            <input
              type="color"
              value={outlineColor}
              onChange={(e) => onChangeOutlineColor(e.target.value)}
              className="h-7 w-9 cursor-pointer rounded border border-white/15 bg-transparent"
            />
          </div>
        )}

        <div className="pt-1">
          <div className="mb-1 text-[10px] text-slate-400">Material de Superfície Extra</div>
          <select
            value={gameTexture}
            onChange={(e) => onChangeGameTexture(e.target.value as GameTextureKind)}
            className="w-full rounded border border-white/15 bg-[#1a1e28] px-2 py-1 text-[11px] text-white"
          >
            <option value="none">Original do .GLB</option>
            <option value="fabric">Tecido / Roupa Anime</option>
            <option value="metal">Metal Escovado</option>
            <option value="wood">Madeira</option>
            <option value="stone">Pedra</option>
            <option value="brick">Tijolos</option>
            <option value="foliage">Folhagem</option>
          </select>
        </div>
      </div>

      {/* Camera & Lens */}
      <div className="space-y-2 rounded-lg border border-white/10 bg-[#12141a] p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-white">Câmera & Lente</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => onToggleAutoTurntable(!autoTurntable)}
              className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] ${
                autoTurntable
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/15 bg-[#1a1e28] text-slate-300'
              }`}
            >
              <RefreshCw className="h-3 w-3" /> Girar
            </button>
            <button
              onClick={onFrameScene}
              className="flex items-center gap-1 rounded border border-white/15 bg-[#1a1e28] px-2 py-0.5 text-[10px] text-sky-200 hover:border-[#4f8ff7]"
            >
              <Focus className="h-3 w-3" /> (F)
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {([
            ['front', 'Frente (1)'],
            ['diag', '3/4 (0)'],
            ['side', 'Lado (3)'],
            ['back', 'Costas'],
            ['top', 'Topo (7)'],
            ['low', 'Dramática'],
          ] as [CamViewId, string][]).map(([cid, lbl]) => (
            <button
              key={cid}
              onClick={() => onGoToCameraView(cid)}
              className={`rounded border py-1 text-[10px] ${
                camView === cid
                  ? 'border-[#4f8ff7] bg-[#4f8ff7]/20 text-white'
                  : 'border-white/10 bg-[#1a1e28] text-slate-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div>
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>Lente / FOV</span>
            <span className="font-mono-num text-[#38bdf8]">{fov}°</span>
          </div>
          <input
            type="range"
            min={20}
            max={75}
            value={fov}
            onChange={(e) => onChangeFov(Number(e.target.value))}
            className="w-full accent-[#4f8ff7]"
          />
        </div>
      </div>
    </div>
  );
};
