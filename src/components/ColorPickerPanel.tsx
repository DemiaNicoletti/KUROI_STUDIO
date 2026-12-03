import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

interface ColorPickerPanelProps {
  color: string;
  onChange: (hex: string) => void;
  compact?: boolean;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? parseInt(m[1], 16) : 0x111318;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return { h: h * 360, s, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (val: number) =>
    Math.round(Math.max(0, Math.min(255, (val + m) * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const DEFAULT_SWATCHES = [
  '#111318',
  '#475569',
  '#94a3b8',
  '#ffffff',
  '#2563eb',
  '#38bdf8',
  '#dc2626',
  '#f59e0b',
  '#16a34a',
  '#e2cbbd',
];

export const ColorPickerPanel: React.FC<ColorPickerPanelProps> = ({
  color,
  onChange,
  compact = false,
}) => {
  const [hsv, setHsv] = useState(() => hexToHsv(color));
  const [hexInput, setHexInput] = useState(color);
  const [swatches, setSwatches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('kuroi_custom_swatches');
      return saved ? JSON.parse(saved) : DEFAULT_SWATCHES;
    } catch {
      return DEFAULT_SWATCHES;
    }
  });

  const svBoxRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    setHexInput(color);
    const next = hexToHsv(color);
    setHsv((prev) => ({
      h: next.s === 0 && next.v === 0 ? prev.h : next.h,
      s: next.s,
      v: next.v,
    }));
  }, [color]);

  // Draw Saturation/Value square
  useEffect(() => {
    const c = svBoxRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;

    ctx.fillStyle = hsvToHex(hsv.h, 1, 1);
    ctx.fillRect(0, 0, w, h);

    const whiteGrad = ctx.createLinearGradient(0, 0, w, 0);
    whiteGrad.addColorStop(0, '#ffffff');
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(0, 0, w, h);

    const blackGrad = ctx.createLinearGradient(0, 0, 0, h);
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    blackGrad.addColorStop(1, '#000000');
    ctx.fillStyle = blackGrad;
    ctx.fillRect(0, 0, w, h);
  }, [hsv.h]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const c = svBoxRef.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - r.top) / r.height));
    const nextHsv = { ...hsv, s, v };
    setHsv(nextHsv);
    onChange(hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v));
  };

  const saveSwatches = (next: string[]) => {
    setSwatches(next);
    try {
      localStorage.setItem('kuroi_custom_swatches', JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  };

  const addSwatch = () => {
    const norm = color.toLowerCase();
    if (!swatches.includes(norm)) {
      saveSwatches([...swatches, norm]);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Interactive Saturation / Value Square */}
      <div className="relative overflow-hidden rounded-lg border border-white/15">
        <canvas
          ref={svBoxRef}
          width={220}
          height={compact ? 96 : 124}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            draggingRef.current = true;
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          className="block w-full cursor-crosshair touch-none"
          style={{ height: compact ? 96 : 124 }}
        />
        <div
          style={{
            left: `${hsv.s * 100}%`,
            top: `${(1 - hsv.v) * 100}%`,
            backgroundColor: color,
          }}
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
        />
      </div>

      {/* Rainbow Hue Bar */}
      <input
        type="range"
        min={0}
        max={359}
        value={Math.round(hsv.h)}
        onChange={(e) => {
          const h = Number(e.target.value);
          const next = { ...hsv, h };
          setHsv(next);
          onChange(hsvToHex(next.h, next.s, next.v));
        }}
        className="h-3 w-full cursor-pointer appearance-none rounded-full"
        style={{
          background:
            'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
        }}
        aria-label="Matiz (Hue)"
      />

      {/* Preview + Hex + Native Picker + Add Swatch */}
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(color) ? color : '#111318'}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-9 shrink-0 cursor-pointer rounded border border-white/15 bg-transparent"
          title="Seletor completo do sistema"
        />
        <input
          type="text"
          value={hexInput}
          onChange={(e) => {
            const val = e.target.value;
            setHexInput(val);
            if (/^#[0-9a-f]{6}$/i.test(val)) onChange(val);
          }}
          className="font-mono-num h-8 min-w-0 flex-1 rounded border border-white/15 bg-[#12141a] px-2 text-xs text-white uppercase"
          aria-label="Código HEX"
        />
        <button
          onClick={addSwatch}
          className="flex h-8 items-center gap-1 rounded border border-white/15 bg-[#232734] px-2 text-[11px] text-slate-200 hover:border-[#4f8ff7]"
          title="Salvar cor atual na sua paleta"
        >
          <Plus className="h-3.5 w-3.5 text-[#38bdf8]" />
        </button>
      </div>

      {/* Customizable User Swatches */}
      <div className="flex flex-wrap gap-1.5">
        {swatches.map((sw, idx) => (
          <div key={`${sw}_${idx}`} className="group relative">
            <button
              onClick={() => onChange(sw)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (swatches.length > 2) saveSwatches(swatches.filter((_, i) => i !== idx));
              }}
              className={`h-6 w-6 rounded border transition-transform active:scale-95 ${
                color.toLowerCase() === sw.toLowerCase()
                  ? 'border-[#4f8ff7] ring-1 ring-[#4f8ff7]'
                  : 'border-white/20'
              }`}
              style={{ backgroundColor: sw }}
              title={`${sw} (clique direito para remover)`}
              aria-label={`Cor ${sw}`}
            />
          </div>
        ))}
        {swatches.length > DEFAULT_SWATCHES.length && (
          <button
            onClick={() => saveSwatches(DEFAULT_SWATCHES)}
            className="flex h-6 items-center px-1.5 text-[10px] text-slate-400 hover:text-red-300"
            title="Restaurar paleta padrão"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
};
