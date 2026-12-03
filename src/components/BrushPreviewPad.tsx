import React, { useEffect, useRef } from 'react';
import { BrushSettings, PressureCurveMode } from '../types/studio';
import { BRUSH_PRESETS, renderBrushPreviewToCanvas } from '../engine/brushEngine';

interface BrushPreviewPadProps {
  settings: BrushSettings;
  onChangeCurve: (curve: PressureCurveMode) => void;
}

export const BrushPreviewPad: React.FC<BrushPreviewPadProps> = ({
  settings,
  onChangeCurve,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const curve = settings.pressureCurve ?? 'linear';
  const presetInfo = BRUSH_PRESETS[settings.preset];

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    renderBrushPreviewToCanvas(c, settings);
  }, [settings]);

  return (
    <div className="space-y-2 rounded-lg border border-white/10 bg-[#13161e] p-2.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-slate-200">{presetInfo.label}</span>
        <span className="font-mono-num text-[#38bdf8]">
          {settings.preset === 'eraser' ? settings.eraserSize : settings.size}px · {settings.grain}% grão
        </span>
      </div>

      <canvas
        ref={canvasRef}
        width={260}
        height={58}
        className="w-full rounded-md border border-white/15 bg-slate-50 shadow-inner"
      />

      <div className="flex items-center justify-between gap-1.5 pt-0.5">
        <span className="text-[10px] text-slate-400">Curva Pressão:</span>
        <div className="grid grid-cols-3 gap-1 flex-1">
          {([
            ['soft', 'Leve'],
            ['linear', 'Padrão'],
            ['firm', 'Firme'],
          ] as [PressureCurveMode, string][]).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeCurve(id)}
              className={`rounded border py-0.5 text-[10px] font-medium transition-colors ${
                curve === id
                  ? 'border-[#4f8ff7] bg-[#4f8ff7]/25 text-white'
                  : 'border-white/10 bg-[#1e222d] text-slate-400 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
