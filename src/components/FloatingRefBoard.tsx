import React, { useRef, useState } from 'react';
import {
  FlipHorizontal2,
  GripHorizontal,
  ImagePlus,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FloatingRefBoardItem } from '../types/studio';

interface FloatingRefBoardProps {
  items: FloatingRefBoardItem[];
  onChange: (next: FloatingRefBoardItem[]) => void;
  onAddFiles: (files: FileList) => void;
  visible: boolean;
}

export const FloatingRefBoard: React.FC<FloatingRefBoardProps> = ({
  items,
  onChange,
  onAddFiles,
  visible,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  if (!visible && items.length === 0) return null;

  const updateItem = (id: string, patch: Partial<FloatingRefBoardItem>) => {
    onChange(items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: string) => {
    onChange(items.filter((it) => it.id !== id));
  };

  const bringToFront = (id: string) => {
    setActiveId(id);
    const target = items.find((i) => i.id === id);
    if (!target) return;
    onChange([...items.filter((i) => i.id !== id), target]);
  };

  const startDrag = (e: React.PointerEvent, item: FloatingRefBoardItem, kind: 'move' | 'resize') => {
    e.stopPropagation();
    e.preventDefault();
    bringToFront(item.id);
    const sx = e.clientX;
    const sy = e.clientY;
    const ox = item.x;
    const oy = item.y;
    const ow = item.w;
    const oh = item.h;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (kind === 'move') {
        updateItem(item.id, {
          x: Math.max(4, ox + dx),
          y: Math.max(4, oy + dy),
        });
      } else {
        updateItem(item.id, {
          w: Math.max(130, Math.min(720, ow + dx)),
          h: Math.max(130, Math.min(720, oh + dy)),
        });
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {visible &&
        items.map((item) => {
          const isHot = item.id === activeId;
          return (
            <div
              key={item.id}
              onPointerDown={() => bringToFront(item.id)}
              style={{
                left: item.x,
                top: item.y,
                width: item.w,
                height: item.h,
                opacity: item.opacity,
              }}
              className={`pointer-events-auto absolute flex flex-col overflow-hidden rounded-xl border shadow-2xl backdrop-blur-sm transition-shadow ${
                isHot
                  ? 'border-[#38bdf8] ring-1 ring-[#38bdf8]/40 bg-[#141720]/95'
                  : 'border-white/20 bg-[#141720]/90'
              }`}
            >
              {/* Header: Drag Handle + Controls */}
              <div
                onPointerDown={(e) => startDrag(e, item, 'move')}
                className="flex h-7 shrink-0 cursor-move items-center justify-between gap-1 border-b border-white/10 bg-[#1c202c] px-2 text-[10px] text-slate-200 select-none"
              >
                <div className="flex min-w-0 items-center gap-1">
                  <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-[#38bdf8]" />
                  <span className="truncate font-medium">{item.name}</span>
                </div>
                <div
                  className="flex items-center gap-0.5"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => updateItem(item.id, { zoom: Math.max(0.3, Number((item.zoom - 0.15).toFixed(2))) })}
                    className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white"
                    title="Reduzir imagem"
                  >
                    <ZoomOut className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => updateItem(item.id, { zoom: Math.min(4, Number((item.zoom + 0.15).toFixed(2))) })}
                    className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white"
                    title="Ampliar imagem"
                  >
                    <ZoomIn className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => updateItem(item.id, { rot: (item.rot - 15) % 360 })}
                    className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white"
                    title="Girar -15°"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => updateItem(item.id, { rot: (item.rot + 15) % 360 })}
                    className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white"
                    title="Girar +15°"
                  >
                    <RotateCw className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => updateItem(item.id, { flipped: !item.flipped })}
                    className={`rounded p-0.5 hover:bg-white/10 ${
                      item.flipped ? 'text-[#38bdf8]' : 'text-slate-300 hover:text-white'
                    }`}
                    title="Espelhar horizontal"
                  >
                    <FlipHorizontal2 className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => removeItem(item.id)}
                    className="rounded p-0.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                    title="Fechar referência"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Image Body */}
              <div
                onWheel={(e) => {
                  e.stopPropagation();
                  const nextZoom = Math.max(0.3, Math.min(4, item.zoom * (e.deltaY < 0 ? 1.08 : 0.92)));
                  updateItem(item.id, { zoom: Number(nextZoom.toFixed(2)) });
                }}
                className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#0f1118]"
              >
                <img
                  src={item.src}
                  alt={item.name}
                  draggable={false}
                  style={{
                    transform: `rotate(${item.rot}deg) scale(${item.flipped ? -item.zoom : item.zoom}, ${item.zoom})`,
                  }}
                  className="max-h-full max-w-full object-contain select-none"
                />
              </div>

              {/* Footer: Opacity Slider + Add More + Resize Handle */}
              <div className="flex h-6 shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-[#181c26] px-2 text-[10px] text-slate-300">
                <label className="flex items-center gap-1.5">
                  <span className="text-[9px] text-slate-400">Opac.</span>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={Math.round(item.opacity * 100)}
                    onChange={(e) => updateItem(item.id, { opacity: Number(e.target.value) / 100 })}
                    className="w-16 accent-[#38bdf8]"
                  />
                </label>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => inputRef.current?.click()}
                    className="flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-[#7fb2ff] hover:bg-white/10"
                    title="Adicionar outra imagem solta"
                  >
                    <ImagePlus className="h-2.5 w-2.5" /> +Ref
                  </button>
                  <div
                    onPointerDown={(e) => startDrag(e, item, 'resize')}
                    className="flex h-4 w-4 cursor-nwse-resize items-center justify-center text-[#38bdf8]"
                    title="Arraste para ampliar ou diminuir a janela de referência"
                  >
                    <svg viewBox="0 0 12 12" className="h-3 w-3 stroke-current" strokeWidth="1.6" fill="none">
                      <path d="M3 11L11 3M7 11L11 7" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
    </div>
  );
};
