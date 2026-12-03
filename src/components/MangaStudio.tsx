import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Brush,
  Compass,
  Download,
  Droplet,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Hand,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  MousePointer,
  PenTool,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BrushPresetId,
  BrushSettings,
  CustomBrushTip,
  FloatingRefBoardItem,
  LayerMeta,
  MangaBubble,
  MangaFormatId,
  MangaPageState,
  MangaPanel,
  MangaPanelArtwork,
  MangaPanelPoint,
  PerspectiveGuideState,
  ScreentoneType,
  VectorStroke,
} from '../types/studio';
import {
  BRUSH_PRESETS,
  OrganicBrushStroke,
  computePointerPressure,
  registerCustomBrushes,
  renderPerspectiveGuidesToCtx,
  renderVectorStrokesToCtx,
  snapPointToPerspective,
  snapStrokePointToRulers,
  stampAuraParticlesToCtx,
  stampFocusLinesToCtx,
  stampImpactFlashToCtx,
  stampSpeedLinesToCtx,
} from '../engine/brushEngine';
import {
  captureCanvasAsCustomBrush,
  importBrushFiles,
  loadStoredCustomBrushes,
  saveStoredCustomBrushes,
} from '../engine/brushImporter';
import {
  exportCanvasWithDpi,
  exportLayersToORA,
  exportLayersToPSD,
  ExportableLayerInput,
} from '../engine/layeredExporter';
import { BrushPreviewPad } from './BrushPreviewPad';
import { ColorPickerPanel } from './ColorPickerPanel';
import { FloatingRefBoard } from './FloatingRefBoard';

export interface MangaStudioHandle {
  exportProjectData: () => MangaPageState;
  importProjectData: (data: any) => Promise<void>;
  insertArtworkFromBridge: (
    dataUrl: string,
    label?: string,
    target?: 'panel' | 'background',
    panelIndex?: number
  ) => void;
}

interface MangaStudioProps {
  active: boolean;
  onSendPanelArtTo2D?: (src: string) => void;
  onPanelsSummaryChange?: (panels: { id: string; index: number; hasArt: boolean }[]) => void;
  notify: (msg: string) => void;
  studioRef: React.RefObject<MangaStudioHandle | null>;
}

interface MangaSnapshot {
  layerImages: { id: string; data: ImageData }[];
  layers: LayerMeta[];
  activeLayerId: string;
  vectors: VectorStroke[];
  panels: MangaPanel[];
  bubbles: MangaBubble[];
  backgroundArt: MangaPanelArtwork | null;
}

type MangaTool =
  | 'select'
  | 'knife'
  | 'guide'
  | 'line'
  | 'vector_pencil'
  | 'vector_ink'
  | 'vector_edit'
  | 'vector_move'
  | 'fx_focus'
  | 'fx_speed'
  | 'fx_impact'
  | 'fx_aura'
  | BrushPresetId;

function uid(p: string) {
  return `${p}_${Math.random().toString(36).slice(2, 9)}`;
}

function rectToPoints(x: number, y: number, w: number, h: number): MangaPanelPoint[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

function getPanelPoints(pn: MangaPanel): MangaPanelPoint[] {
  if (pn.points && pn.points.length >= 3) return pn.points;
  return rectToPoints(pn.x, pn.y, pn.w, pn.h);
}

function getPanelBounds(pts: MangaPanelPoint[]) {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, w: Math.max(0.02, maxX - minX), h: Math.max(0.02, maxY - minY) };
}

function polyPanel(
  pts: MangaPanelPoint[],
  borderWidth = 3,
  screentone: ScreentoneType = 'none'
): MangaPanel {
  const b = getPanelBounds(pts);
  return {
    id: uid('pn'),
    x: b.minX,
    y: b.minY,
    w: b.w,
    h: b.h,
    points: pts,
    borderWidth,
    screentone,
  };
}

/**
 * Splits an arbitrary N-vertex polygon against an infinite line through A -> B
 * only if the segment (A, B) actually crosses the polygon. Returns two clipped
 * polygons separated by a clean Japanese manga gutter gap.
 */
function splitPolygonBySegment(
  pts: MangaPanelPoint[],
  a: MangaPanelPoint,
  b: MangaPanelPoint,
  halfGap = 0.006
): [MangaPanelPoint[], MangaPanelPoint[]] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.02) return null;

  const side = (p: MangaPanelPoint) => (p.x - a.x) * dy - (p.y - a.y) * dx;

  // Check if line crosses polygon AND at least one crossing falls near the segment [0..1]
  let hasPos = false;
  let hasNeg = false;
  let hitInSegment = false;

  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const s1 = side(p1);
    const s2 = side(p2);
    if (s1 > 1e-5) hasPos = true;
    if (s1 < -1e-5) hasNeg = true;
    if ((s1 > 1e-5 && s2 < -1e-5) || (s1 < -1e-5 && s2 > 1e-5)) {
      const tEdge = s1 / (s1 - s2);
      const ix = p1.x + (p2.x - p1.x) * tEdge;
      const iy = p1.y + (p2.y - p1.y) * tEdge;
      const tSeg = ((ix - a.x) * dx + (iy - a.y) * dy) / (len * len);
      if (tSeg >= -0.08 && tSeg <= 1.08) {
        hitInSegment = true;
      }
    }
  }

  if (!hasPos || !hasNeg || !hitInSegment) return null;

  const clipHalf = (keepPositive: boolean): MangaPanelPoint[] => {
    const out: MangaPanelPoint[] = [];
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      const sc = side(curr);
      const sn = side(next);
      const inC = keepPositive ? sc >= 0 : sc <= 0;
      const inN = keepPositive ? sn >= 0 : sn <= 0;

      if (inC && inN) {
        out.push(next);
      } else if (inC && !inN) {
        const t = sc / (sc - sn || 1e-6);
        out.push({ x: curr.x + (next.x - curr.x) * t, y: curr.y + (next.y - curr.y) * t });
      } else if (!inC && inN) {
        const t = sc / (sc - sn || 1e-6);
        out.push({ x: curr.x + (next.x - curr.x) * t, y: curr.y + (next.y - curr.y) * t });
        out.push(next);
      }
    }
    return out;
  };

  // Normal unit vector perpendicular to cut line (points toward side > 0)
  const nx = dy / len;
  const ny = -dx / len;
  const polyA = clipHalf(true).map((pt) => ({
    x: Math.max(0, Math.min(1, pt.x + nx * halfGap)),
    y: Math.max(0, Math.min(1, pt.y + ny * halfGap)),
  }));
  const polyB = clipHalf(false).map((pt) => ({
    x: Math.max(0, Math.min(1, pt.x - nx * halfGap)),
    y: Math.max(0, Math.min(1, pt.y - ny * halfGap)),
  }));

  if (polyA.length < 3 || polyB.length < 3) return null;
  return [polyA, polyB];
}

function makeTemplatePanels(tpl: string): MangaPanel[] {
  if (tpl === 'jp_shonen') {
    return [
      polyPanel([{ x: 0.06, y: 0.06 }, { x: 0.94, y: 0.06 }, { x: 0.94, y: 0.28 }, { x: 0.06, y: 0.34 }], 3, 'none'),
      polyPanel([{ x: 0.06, y: 0.365 }, { x: 0.56, y: 0.315 }, { x: 0.44, y: 0.64 }, { x: 0.06, y: 0.64 }], 3.5, 'lines_speed'),
      polyPanel([{ x: 0.59, y: 0.31 }, { x: 0.94, y: 0.305 }, { x: 0.94, y: 0.64 }, { x: 0.47, y: 0.64 }], 3, 'dots_light'),
      polyPanel([{ x: 0.06, y: 0.665 }, { x: 0.31, y: 0.665 }, { x: 0.31, y: 0.94 }, { x: 0.06, y: 0.94 }], 3, 'none'),
      polyPanel([{ x: 0.34, y: 0.665 }, { x: 0.94, y: 0.665 }, { x: 0.94, y: 0.94 }, { x: 0.34, y: 0.94 }], 4, 'none'),
    ];
  }
  if (tpl === 'jp_seinen') {
    return [
      polyPanel([{ x: 0.05, y: 0.05 }, { x: 0.95, y: 0.05 }, { x: 0.95, y: 0.25 }, { x: 0.05, y: 0.25 }], 2.5, 'none'),
      polyPanel([{ x: 0.05, y: 0.27 }, { x: 0.28, y: 0.27 }, { x: 0.28, y: 0.72 }, { x: 0.05, y: 0.72 }], 2.5, 'dots_med'),
      polyPanel([{ x: 0.31, y: 0.27 }, { x: 0.95, y: 0.27 }, { x: 0.95, y: 0.66 }, { x: 0.31, y: 0.74 }], 3, 'none'),
      polyPanel([{ x: 0.05, y: 0.75 }, { x: 0.95, y: 0.69 }, { x: 0.95, y: 0.95 }, { x: 0.05, y: 0.95 }], 3, 'none'),
    ];
  }
  if (tpl === 'jp_shojo') {
    return [
      polyPanel([{ x: 0.07, y: 0.06 }, { x: 0.36, y: 0.06 }, { x: 0.36, y: 0.92 }, { x: 0.07, y: 0.92 }], 2, 'dots_light'),
      polyPanel([{ x: 0.39, y: 0.06 }, { x: 0.93, y: 0.06 }, { x: 0.93, y: 0.36 }, { x: 0.39, y: 0.32 }], 2, 'none'),
      polyPanel([{ x: 0.39, y: 0.35 }, { x: 0.93, y: 0.39 }, { x: 0.93, y: 0.67 }, { x: 0.39, y: 0.67 }], 2, 'none'),
      polyPanel([{ x: 0.39, y: 0.7 }, { x: 0.93, y: 0.7 }, { x: 0.93, y: 0.92 }, { x: 0.39, y: 0.92 }], 2, 'dots_light'),
    ];
  }
  if (tpl === 'jp_mihiraki') {
    return [
      polyPanel([{ x: 0.03, y: 0.06 }, { x: 0.74, y: 0.06 }, { x: 0.64, y: 0.94 }, { x: 0.03, y: 0.94 }], 4, 'lines_speed'),
      polyPanel([{ x: 0.77, y: 0.06 }, { x: 0.96, y: 0.06 }, { x: 0.96, y: 0.45 }, { x: 0.72, y: 0.45 }], 3, 'none'),
      polyPanel([{ x: 0.71, y: 0.48 }, { x: 0.96, y: 0.48 }, { x: 0.96, y: 0.94 }, { x: 0.67, y: 0.94 }], 3, 'dots_light'),
    ];
  }
  if (tpl === 'jp_4koma') {
    return [0, 1, 2, 3].map((i) =>
      polyPanel(rectToPoints(0.18, 0.08 + i * 0.22, 0.64, 0.19), 2.5, 'none')
    );
  }
  if (tpl === '2v') {
    return [
      polyPanel(rectToPoints(0.06, 0.06, 0.42, 0.88), 3),
      polyPanel(rectToPoints(0.52, 0.06, 0.42, 0.88), 3),
    ];
  }
  if (tpl === '3h') {
    return [
      polyPanel(rectToPoints(0.06, 0.06, 0.88, 0.27), 3),
      polyPanel(rectToPoints(0.06, 0.36, 0.88, 0.27), 3),
      polyPanel(rectToPoints(0.06, 0.66, 0.88, 0.28), 3),
    ];
  }
  if (tpl === 'grid4') {
    return [
      polyPanel(rectToPoints(0.06, 0.06, 0.42, 0.42), 3),
      polyPanel(rectToPoints(0.52, 0.06, 0.42, 0.42), 3),
      polyPanel(rectToPoints(0.06, 0.52, 0.42, 0.42), 3),
      polyPanel(rectToPoints(0.52, 0.52, 0.42, 0.42), 3),
    ];
  }
  if (tpl === 'full_bleed') {
    return [polyPanel(rectToPoints(0, 0, 1, 1), 0, 'none')];
  }
  return [];
}

function getMaxLiveCanvasEdge(): number {
  if (typeof window === 'undefined') return 3600;
  const isSmallOrTouch =
    window.innerWidth < 768 ||
    (navigator.maxTouchPoints > 1 && window.innerWidth < 1024);
  return isSmallOrTouch ? 2400 : 3840;
}

function computeWorkingPageDims(wMm: number, hMm: number, dpi: number) {
  const safeWmm = Math.max(40, wMm);
  const safeHmm = Math.max(40, hMm);
  const physW = Math.round((safeWmm / 25.4) * dpi);
  const physH = Math.round((safeHmm / 25.4) * dpi);
  const maxLive = getMaxLiveCanvasEdge();
  const maxSide = Math.max(physW, physH, 1);
  const clampRatio = maxSide > maxLive ? maxLive / maxSide : 1;
  return {
    w: Math.max(240, Math.round(physW * clampRatio)),
    h: Math.max(240, Math.round(physH * clampRatio)),
    physW,
    physH,
    capped: clampRatio < 1,
  };
}

function createDefaultMangaLayers(): LayerMeta[] {
  return [
    { id: 'ly_sketch', name: 'Rascunho', visible: true, locked: false, alphaLock: false, opacity: 0.75, blendMode: 'source-over' },
    { id: 'ly_ink', name: 'Arte-Final', visible: true, locked: false, alphaLock: false, opacity: 1, blendMode: 'source-over' },
    { id: 'ly_tone', name: 'Sombras / Retícula', visible: true, locked: false, alphaLock: false, opacity: 0.9, blendMode: 'multiply' },
  ];
}

function makeBlankCanvas(w: number, h: number, copy?: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  if (copy) c.getContext('2d')!.drawImage(copy, 0, 0, w, h);
  return c;
}

export const MangaStudio: React.FC<MangaStudioProps> = ({
  active,
  onSendPanelArtTo2D,
  onPanelsSummaryChange,
  notify,
  studioRef,
}) => {
  const defaultLayers = useRef<LayerMeta[]>(createDefaultMangaLayers());
  const [page, setPage] = useState<MangaPageState>({
    format: 'b4_jp',
    widthMm: 257,
    heightMm: 364,
    bleedMm: 20,
    safeMm: 38,
    gutterMm: 4,
    initialDpi: 300,
    isSpread: false,
    panels: makeTemplatePanels('jp_shonen'),
    bubbles: [
      {
        id: uid('bb'),
        type: 'speech',
        x: 0.78,
        y: 0.17,
        w: 0.18,
        h: 0.13,
        tailX: 0.69,
        tailY: 0.27,
        text: 'Essa é a minha técnica!',
        fontSize: 16,
      },
    ],
    refs: [],
    vectors: [],
    backgroundArt: null,
    layers: defaultLayers.current,
    activeLayerId: defaultLayers.current[1].id,
    clipToPanel: false,
    showPanels: true,
    showArtwork: true,
    showFreehand: true,
    showBubbles: true,
    showGuides: true,
    freehandDataUrl: null,
  });

  const [tool, setTool] = useState<MangaTool>('select');
  const [artMoveMode, setArtMoveMode] = useState(false);

  // Full brush parity + imported Krita/ABR/GBR tips
  const [brush, setBrush] = useState<BrushSettings>({
    preset: 'gpen',
    color: '#111318',
    size: 7,
    eraserSize: 28,
    opacity: 0.94,
    grain: 62,
    smoothing: 45,
    pressureSize: true,
    pressureOpacity: true,
    pressureCurve: 'linear',
    tipSharpness: 45,
  });
  const [vectorPreset, setVectorPreset] = useState<BrushPresetId>('pencil_2b');
  const [vectorInheritCustom, setVectorInheritCustom] = useState<boolean>(true);
  const [showManualBrushTuning, setShowManualBrushTuning] = useState<boolean>(false);
  const [exportDpi, setExportDpi] = useState<number>(300);
  const [newPageModalOpen, setNewPageModalOpen] = useState(false);
  const [draftFormat, setDraftFormat] = useState<MangaFormatId>('b4_jp');
  const [draftWidthMm, setDraftWidthMm] = useState<number>(257);
  const [draftHeightMm, setDraftHeightMm] = useState<number>(364);
  const [draftDpi, setDraftDpi] = useState<number>(600);
  const [pendingDpiConv, setPendingDpiConv] = useState<{ fromDpi: number; toDpi: number } | null>(null);
  const [lastDpiConfirmMsg, setLastDpiConfirmMsg] = useState<string | null>(null);
  const [customBrushes, setCustomBrushes] = useState<CustomBrushTip[]>(() => {
    const loaded = loadStoredCustomBrushes();
    registerCustomBrushes(loaded);
    return loaded;
  });

  // Loose movable/scalable Reference Boards
  const [floatingRefs, setFloatingRefs] = useState<FloatingRefBoardItem[]>([]);
  const [showFloatingRefs, setShowFloatingRefs] = useState(true);

  // Rulers & Perspective Guides (1pt, 2pt, 3pt + Locked Level + Free Parallel Angle)
  const [perspGuide, setPerspGuide] = useState<PerspectiveGuideState>({
    enabled: false,
    mode: '2pt',
    horizonY: 0.42,
    vp1: { x: 0.15, y: 0.42 },
    vp2: { x: 0.85, y: 0.42 },
    vp3: { x: 0.5, y: 0.92 },
    snapToGuide: true,
    showRuleOfThirds: false,
    levelRule: { enabled: false, axis: 'h' },
    parallelRule: { enabled: false, angleDeg: -35 },
    visualLevel: { enabled: false, x: 0.5, y: 0.5, angleDeg: 0 },
  });

  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(
    page.panels[0]?.id ?? null
  );
  const [selectedBubbleId, setSelectedBubbleId] = useState<string | null>(null);
  const [selectedVec, setSelectedVec] = useState<{ strokeIdx: number; nodeIdx: number } | null>(null);
  const [knifePreview, setKnifePreview] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [linePreview, setLinePreview] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  const [zoom, setZoom] = useState(0.56);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [pageRot, setPageRot] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<'page' | 'panel' | 'bubble' | 'draw' | 'layers'>('panel');
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [fxMenuOpen, setFxMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const spacePressedRef = useRef(false);
  const touchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    dist: number;
    cx: number;
    cy: number;
    origZoom: number;
    origPanX: number;
    origPanY: number;
    startTime: number;
    maxMove: number;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const freehandCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vectorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const guideCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const brushImportInputRef = useRef<HTMLInputElement | null>(null);
  const floatingRefInputRef = useRef<HTMLInputElement | null>(null);
  const layerBuffersRef = useRef<Map<string, HTMLCanvasElement>>(new Map());

  const strokeRef = useRef(new OrganicBrushStroke());
  const drawingRef = useRef(false);
  const strokeStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastPtrRef = useRef<{ x: number; y: number; t: number; p: number }>({ x: 0, y: 0, t: 0, p: 0.68 });
  const activeVectorStrokeRef = useRef<VectorStroke | null>(null);
  const vectorDragRef = useRef<
    | { kind: 'node'; strokeIdx: number; nodeIdx: number }
    | { kind: 'move'; strokeIdx: number; startX: number; startY: number; origPoints: { x: number; y: number; p: number }[] }
    | null
  >(null);
  const perspDragRef = useRef<'vp1' | 'vp2' | 'vp3' | 'horizon' | 'visualLevel' | null>(null);
  const lineStartRef = useRef<{ x: number; y: number } | null>(null);
  const knifeStartRef = useRef<{ nx: number; ny: number } | null>(null);

  const activeDpi = page.initialDpi ?? exportDpi;
  const workingDims = computeWorkingPageDims(page.widthMm, page.heightMm, activeDpi);
  const pageW = workingDims.w;
  const pageH = workingDims.h;
  const pxPerMm = pageW / Math.max(1, page.widthMm);
  const pageVisualScale = pxPerMm / 3.2;
  const prevPageDimsRef = useRef<{ w: number; h: number }>({ w: pageW, h: pageH });
  const skipNextDimRescaleRef = useRef(false);

  const mangaLayers = page.layers && page.layers.length > 0 ? page.layers : defaultLayers.current;
  const activeMangaLayerId = page.activeLayerId || mangaLayers[mangaLayers.length - 1].id;
  const activeMangaLayer = mangaLayers.find((l) => l.id === activeMangaLayerId) || mangaLayers[0];

  const getLayerCanvas = useCallback(
    (layerId: string): HTMLCanvasElement => {
      let c = layerBuffersRef.current.get(layerId);
      if (!c) {
        c = makeBlankCanvas(pageW, pageH);
        layerBuffersRef.current.set(layerId, c);
      } else if (c.width !== pageW || c.height !== pageH) {
        const resized = makeBlankCanvas(pageW, pageH, c);
        layerBuffersRef.current.set(layerId, resized);
        c = resized;
      }
      return c;
    },
    [pageW, pageH]
  );

  // Keep vector coordinates and artwork offsets proportional whenever working DPI/dimensions change
  useEffect(() => {
    const prev = prevPageDimsRef.current;
    if (prev.w === pageW && prev.h === pageH) return;
    const sx = pageW / Math.max(1, prev.w);
    const sy = pageH / Math.max(1, prev.h);
    prevPageDimsRef.current = { w: pageW, h: pageH };
    if (skipNextDimRescaleRef.current) {
      skipNextDimRescaleRef.current = false;
      return;
    }
    const sizeScale = (sx + sy) / 2;
    setBrush((b) => ({
      ...b,
      size: Math.max(1, Math.min(120, Number((b.size * sizeScale).toFixed(1)))),
      eraserSize: Math.max(2, Math.min(180, Math.round(b.eraserSize * sizeScale))),
    }));
    setPage((p) => ({
      ...p,
      vectors: (p.vectors || []).map((st) => ({
        ...st,
        size: Math.max(0.5, st.size * sizeScale),
        points: st.points.map((pt) => ({ ...pt, x: pt.x * sx, y: pt.y * sy })),
      })),
      backgroundArt: p.backgroundArt
        ? { ...p.backgroundArt, x: p.backgroundArt.x * sx, y: p.backgroundArt.y * sy }
        : null,
      panels: p.panels.map((pn) =>
        pn.artwork
          ? { ...pn, artwork: { ...pn.artwork, x: pn.artwork.x * sx, y: pn.artwork.y * sy } }
          : pn
      ),
    }));
  }, [pageW, pageH]);

  const compositeFreehandLayers = useCallback(() => {
    const fc = freehandCanvasRef.current;
    if (!fc) return;
    const ctx = fc.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, pageW, pageH);
    for (const ly of mangaLayers) {
      if (!ly.visible) continue;
      const buf = getLayerCanvas(ly.id);
      ctx.save();
      ctx.globalAlpha = ly.opacity;
      ctx.globalCompositeOperation = ly.blendMode;
      ctx.drawImage(buf, 0, 0);
      ctx.restore();
    }
  }, [mangaLayers, getLayerCanvas, pageW, pageH]);

  useEffect(() => {
    compositeFreehandLayers();
  }, [compositeFreehandLayers]);

  // Keep custom brush registry synced across tabs
  useEffect(() => {
    const sync = () => {
      const next = loadStoredCustomBrushes();
      registerCustomBrushes(next);
      setCustomBrushes(next);
    };
    window.addEventListener('kuroi-brushes-updated', sync);
    return () => window.removeEventListener('kuroi-brushes-updated', sync);
  }, []);

  const undoStackRef = useRef<MangaSnapshot[]>([]);
  const redoStackRef = useRef<MangaSnapshot[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);

  const captureSnapshot = useCallback((): MangaSnapshot => {
    const layerImages = mangaLayers.map((ly) => {
      const buf = getLayerCanvas(ly.id);
      const bctx = buf.getContext('2d')!;
      return { id: ly.id, data: bctx.getImageData(0, 0, buf.width, buf.height) };
    });
    return {
      layerImages,
      layers: JSON.parse(JSON.stringify(mangaLayers)),
      activeLayerId: activeMangaLayerId,
      vectors: JSON.parse(JSON.stringify(page.vectors || [])),
      panels: JSON.parse(JSON.stringify(page.panels)),
      bubbles: JSON.parse(JSON.stringify(page.bubbles)),
      backgroundArt: page.backgroundArt ? { ...page.backgroundArt } : null,
    };
  }, [mangaLayers, getLayerCanvas, activeMangaLayerId, page.vectors, page.panels, page.bubbles, page.backgroundArt]);

  const pushMangaSnapshot = useCallback(() => {
    const snap = captureSnapshot();
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 24) undoStackRef.current.shift();
    redoStackRef.current = [];
    setUndoCount(undoStackRef.current.length);
    setRedoCount(0);
  }, [captureSnapshot]);

  const applyMangaSnapshot = useCallback(
    (snap: MangaSnapshot) => {
      for (const item of snap.layerImages) {
        const buf = makeBlankCanvas(pageW, pageH);
        if (item.data.width === pageW && item.data.height === pageH) {
          buf.getContext('2d')!.putImageData(item.data, 0, 0);
        }
        layerBuffersRef.current.set(item.id, buf);
      }
      setPage((p) => ({
        ...p,
        layers: snap.layers,
        activeLayerId: snap.activeLayerId,
        vectors: snap.vectors,
        panels: snap.panels,
        bubbles: snap.bubbles,
        backgroundArt: snap.backgroundArt,
      }));
      setTimeout(compositeFreehandLayers, 0);
    },
    [pageW, pageH, compositeFreehandLayers]
  );

  const handleMangaUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current.push(captureSnapshot());
    applyMangaSnapshot(prev);
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
  }, [captureSnapshot, applyMangaSnapshot]);

  const handleMangaRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current.push(captureSnapshot());
    applyMangaSnapshot(next);
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
  }, [captureSnapshot, applyMangaSnapshot]);

  const dragRef = useRef<
    | { kind: 'panel_move'; id: string; sx: number; sy: number; origPts: MangaPanelPoint[] }
    | { kind: 'corner_move'; id: string; cornerIdx: number }
    | { kind: 'art_move'; id: string; sx: number; sy: number; ox: number; oy: number }
    | { kind: 'art_scale'; id: string; sx: number; sy: number; origScale: number }
    | { kind: 'art_rot'; id: string; cx: number; cy: number; startAng: number; origRot: number }
    | { kind: 'bg_move'; sx: number; sy: number; ox: number; oy: number }
    | { kind: 'bubble_move'; id: string; sx: number; sy: number; ox: number; oy: number }
    | { kind: 'tail_move'; id: string }
    | { kind: 'pan'; sx: number; sy: number; ox: number; oy: number }
    | null
  >(null);

  const fitPageToView = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const pad = window.innerWidth < 768 ? 24 : 56;
    const z = Math.min((vp.clientWidth - pad) / pageW, (vp.clientHeight - pad) / pageH, 1.05);
    setZoom(Math.max(0.16, Number(z.toFixed(2))));
    setPanX(0);
    setPanY(0);
    setPageRot(0);
  }, [pageW, pageH]);

  useEffect(() => {
    if (active) fitPageToView();
  }, [active, fitPageToView]);

  // One-time safe migration if a legacy project ever carried freehandDataUrl
  useEffect(() => {
    const legacyUrl = page.freehandDataUrl;
    if (!legacyUrl) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const buf = getLayerCanvas(activeMangaLayerId);
      buf.getContext('2d')?.drawImage(img, 0, 0, pageW, pageH);
      compositeFreehandLayers();
      setPage((p) => (p.freehandDataUrl ? { ...p, freehandDataUrl: null } : p));
    };
    img.src = legacyUrl;
    return () => {
      cancelled = true;
    };
  }, [page.freehandDataUrl, activeMangaLayerId, pageW, pageH, getLayerCanvas, compositeFreehandLayers]);

  // Render editable vectors + active vector draft stroke
  const renderVectors = useCallback(() => {
    const vc = vectorCanvasRef.current;
    if (!vc) return;
    const ctx = vc.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, pageW, pageH);
    const list = [...(page.vectors || [])];
    if (activeVectorStrokeRef.current) {
      list.push(activeVectorStrokeRef.current);
    }
    if (list.length > 0) {
      renderVectorStrokesToCtx(
        ctx,
        list,
        tool === 'vector_edit' || tool === 'vector_move',
        selectedVec?.strokeIdx ?? -1,
        selectedVec?.nodeIdx ?? -1
      );
    }
  }, [page.vectors, pageW, pageH, tool, selectedVec]);

  useEffect(() => {
    renderVectors();
  }, [renderVectors]);

  // Render perspective, level & parallel rulers + clip-to-panel indicator + line/knife preview on guide canvas
  useEffect(() => {
    const gc = guideCanvasRef.current;
    if (!gc) return;
    const ctx = gc.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, pageW, pageH);

    if (
      perspGuide.enabled ||
      perspGuide.showRuleOfThirds ||
      perspGuide.levelRule?.enabled ||
      perspGuide.parallelRule?.enabled ||
      perspGuide.visualLevel?.enabled
    ) {
      renderPerspectiveGuidesToCtx(ctx, pageW, pageH, perspGuide);
    }

    // Highlight active clipping panel when "Prender Arte no Quadro" is ON
    if (page.clipToPanel) {
      const targetPn = page.panels.find((p) => p.id === selectedPanelId) || page.panels[0];
      if (targetPn) {
        const pts = getPanelPoints(targetPn);
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(pts[0].x * pageW, pts[0].y * pageH);
        pts.slice(1).forEach((pt) => ctx.lineTo(pt.x * pageW, pt.y * pageH));
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }

    if (linePreview) {
      ctx.save();
      ctx.strokeStyle = tool === 'fx_speed' ? '#38bdf8' : brush.color;
      ctx.lineWidth = tool === 'fx_speed' ? 2 : Math.max(1.5, brush.size);
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(linePreview.x1, linePreview.y1);
      ctx.lineTo(linePreview.x2, linePreview.y2);
      ctx.stroke();
      ctx.restore();
    }

    if (knifePreview) {
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.setLineDash([9, 5]);
      ctx.beginPath();
      ctx.moveTo(knifePreview.x1 * pageW, knifePreview.y1 * pageH);
      ctx.lineTo(knifePreview.x2 * pageW, knifePreview.y2 * pageH);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(knifePreview.x1 * pageW, knifePreview.y1 * pageH, 6, 0, Math.PI * 2);
      ctx.arc(knifePreview.x2 * pageW, knifePreview.y2 * pageH, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, [perspGuide, page.clipToPanel, page.panels, selectedPanelId, pageW, pageH, linePreview, knifePreview, tool, brush.color, brush.size]);

  // Krita-aligned shortcuts, Space+drag pan, Undo/Redo, Brush size, Fit view
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        spacePressedRef.current = true;
        return;
      }
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleMangaRedo();
        else handleMangaUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        handleMangaRedo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && tool === 'vector_edit' && selectedVec) {
        e.preventDefault();
        pushMangaSnapshot();
        setPage((p) => {
          const next = (p.vectors || [])
            .map((st, si) => {
              if (si !== selectedVec.strokeIdx) return st;
              const pts = st.points.filter((_, pi) => pi !== selectedVec.nodeIdx);
              return { ...st, points: pts };
            })
            .filter((st) => st.points.length >= 2);
          return { ...p, vectors: next };
        });
        setSelectedVec(null);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedBubbleId) {
          e.preventDefault();
          pushMangaSnapshot();
          setPage((p) => ({
            ...p,
            bubbles: p.bubbles.filter((b) => b.id !== selectedBubbleId),
          }));
          setSelectedBubbleId(null);
          notify('Balão removido!');
          return;
        }
        if (selectedPanelId && page.panels.length > 1) {
          e.preventDefault();
          pushMangaSnapshot();
          setPage((p) => ({
            ...p,
            panels: p.panels.filter((x) => x.id !== selectedPanelId),
          }));
          setSelectedPanelId(null);
          notify('Quadro removido! (Ctrl+Z para desfazer)');
          return;
        }
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        setZenMode((z) => !z);
        return;
      }

      switch (k) {
        case 'b':
          selectBrushTool(brush.preset === 'eraser' ? 'gpen' : brush.preset);
          break;
        case 'v':
          setTool('vector_pencil');
          break;
        case 'e':
          if (tool === 'eraser' && lastBrushRef.current) {
            const prev = lastBrushRef.current;
            setTool(prev.tool);
            setBrush((b) => ({ ...b, preset: prev.preset, customBrushId: prev.customBrushId }));
          } else {
            lastBrushRef.current = {
              tool,
              preset: brush.preset === 'eraser' ? 'gpen' : brush.preset,
              customBrushId: brush.customBrushId,
            };
            selectBrushTool('eraser');
          }
          break;
        case 'l':
          setTool('line');
          break;
        case 'k':
          setTool('knife');
          break;
        case 's':
          setTool('screentone');
          break;
        case 'g':
          setTool('select');
          break;
        case '5':
          setPageRot(0);
          notify('Rotação da folha zerada (5)');
          break;
        case 'f':
          fitPageToView();
          break;
        case 'h':
          setZenMode((z) => !z);
          break;
        case '+':
        case '=':
          setZoom((z) => Math.min(2.5, Number((z + 0.1).toFixed(2))));
          break;
        case '-':
          setZoom((z) => Math.max(0.15, Number((z - 0.1).toFixed(2))));
          break;
        case 'r':
          setPageRot((r) => (e.shiftKey ? r - 15 : r + 15));
          break;
        case '[':
          setBrush((b) => ({
            ...b,
            size: Math.max(1, b.size - 2),
            eraserSize: Math.max(2, b.eraserSize - 4),
          }));
          break;
        case ']':
          setBrush((b) => ({
            ...b,
            size: Math.min(120, b.size + 2),
            eraserSize: Math.min(180, b.eraserSize + 4),
          }));
          break;
        case 'escape':
          lineStartRef.current = null;
          knifeStartRef.current = null;
          setLinePreview(null);
          setKnifePreview(null);
          setFxMenuOpen(false);
          break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spacePressedRef.current = false;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    active,
    tool,
    selectedVec,
    selectedBubbleId,
    selectedPanelId,
    page.panels.length,
    brush.preset,
    handleMangaUndo,
    handleMangaRedo,
    pushMangaSnapshot,
    fitPageToView,
    notify,
  ]);

  const computeCoverScale = (src: string, boxW: number, boxH: number, onDone: (sc: number) => void) => {
    const img = new Image();
    img.onload = () => {
      const imgRatio = img.width / Math.max(1, img.height);
      const boxRatio = boxW / Math.max(1, boxH);
      const cover = Math.max(boxRatio / imgRatio, imgRatio / boxRatio);
      onDone(Number(cover.toFixed(2)));
    };
    img.src = src;
  };

  const insertArtworkIntoPanel = useCallback(
    (src: string, targetPanelId?: string | null) => {
      pushMangaSnapshot();
      const pid = targetPanelId || selectedPanelId || page.panels[0]?.id;
      if (!pid) {
        const np = polyPanel(rectToPoints(0, 0, 1, 1), 0);
        np.artwork = { src, x: 0, y: 0, scale: 1, rotation: 0 };
        setPage((p) => ({ ...p, panels: [...p.panels, np] }));
        setSelectedPanelId(np.id);
        setArtMoveMode(true);
        setTool('select');
        setInspectorTab('panel');
        return;
      }
      setPage((p) => ({
        ...p,
        panels: p.panels.map((pn) =>
          pn.id === pid
            ? { ...pn, artwork: { src, x: 0, y: 0, scale: 1, rotation: 0 } }
            : pn
        ),
      }));
      setSelectedPanelId(pid);
      setArtMoveMode(true);
      setTool('select');
      setInspectorTab('panel');
    },
    [selectedPanelId, page.panels, pushMangaSnapshot]
  );

  useImperativeHandle(studioRef, () => ({
    exportProjectData: () => ({
      ...page,
      layers: mangaLayers.map((ly) => ({
        ...ly,
        dataUrl: getLayerCanvas(ly.id).toDataURL('image/png'),
      })),
      freehandDataUrl: null,
    }),
    importProjectData: async (data: any) => {
      if (!data) return;
      const impDpi = typeof data.initialDpi === 'number' && data.initialDpi > 0 ? data.initialDpi : 300;
      const impWmm = typeof data.widthMm === 'number' && data.widthMm > 0 ? data.widthMm : 257;
      const impHmm = typeof data.heightMm === 'number' && data.heightMm > 0 ? data.heightMm : 364;
      const impDims = computeWorkingPageDims(impWmm, impHmm, impDpi);
      if (impDims.w !== pageW || impDims.h !== pageH) {
        skipNextDimRescaleRef.current = true;
      }
      layerBuffersRef.current.clear();
      const incomingLayers: LayerMeta[] =
        data.layers && data.layers.length > 0 ? data.layers : createDefaultMangaLayers();
      for (const ly of incomingLayers as (LayerMeta & { dataUrl?: string | null })[]) {
        const buf = makeBlankCanvas(impDims.w, impDims.h);
        if (ly.dataUrl) {
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              buf.getContext('2d')?.drawImage(img, 0, 0, impDims.w, impDims.h);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = ly.dataUrl!;
          });
        }
        layerBuffersRef.current.set(ly.id, buf);
      }
      if (!data.layers && data.freehandDataUrl) {
        const targetId = incomingLayers[1]?.id || incomingLayers[0].id;
        let buf = layerBuffersRef.current.get(targetId);
        if (!buf) {
          buf = makeBlankCanvas(impDims.w, impDims.h);
          layerBuffersRef.current.set(targetId, buf);
        }
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            buf!.getContext('2d')?.drawImage(img, 0, 0, impDims.w, impDims.h);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = data.freehandDataUrl;
        });
      }
      setExportDpi(impDpi);
      setPage({
        ...data,
        initialDpi: impDpi,
        freehandDataUrl: null,
        layers: incomingLayers.map(({ dataUrl: _d, ...meta }: any) => meta),
        activeLayerId: data.activeLayerId || incomingLayers[incomingLayers.length - 1].id,
      });
      setTimeout(compositeFreehandLayers, 0);
    },
    insertArtworkFromBridge: (
      dataUrl: string,
      _label?: string,
      target: 'panel' | 'background' = 'panel',
      panelIndex?: number
    ) => {
      if (target === 'background') {
        pushMangaSnapshot();
        computeCoverScale(dataUrl, pageW, pageH, (sc) => {
          setPage((p) => ({ ...p, backgroundArt: { src: dataUrl, x: 0, y: 0, scale: sc, rotation: 0 } }));
          setInspectorTab('page');
        });
      } else {
        const targetId =
          typeof panelIndex === 'number' && page.panels[panelIndex]
            ? page.panels[panelIndex].id
            : undefined;
        insertArtworkIntoPanel(dataUrl, targetId);
      }
    },
  }));

  useEffect(() => {
    if (!onPanelsSummaryChange) return;
    onPanelsSummaryChange(
      page.panels.map((pn, idx) => ({
        id: pn.id,
        index: idx,
        hasArt: Boolean(pn.artwork?.src),
      }))
    );
  }, [page.panels, onPanelsSummaryChange]);

  const selectedPanel = page.panels.find((p) => p.id === selectedPanelId) || null;
  const selectedBubble = page.bubbles.find((b) => b.id === selectedBubbleId) || null;

  const clientToPageNorm = (clientX: number, clientY: number) => {
    const el = freehandCanvasRef.current;
    if (!el) return { nx: 0, ny: 0, px: 0, py: 0 };
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const rad = (-pageRot * Math.PI) / 180;
    const ux = (dx * Math.cos(rad) - dy * Math.sin(rad)) / zoom + pageW / 2;
    const uy = (dx * Math.sin(rad) + dy * Math.cos(rad)) / zoom + pageH / 2;
    return { nx: ux / pageW, ny: uy / pageH, px: ux, py: uy };
  };

  const lastBrushRef = useRef<{ tool: MangaTool; preset: BrushPresetId; customBrushId?: string } | null>(null);

  const selectBrushTool = (presetId: BrushPresetId) => {
    setTool(presetId);
    const p = BRUSH_PRESETS[presetId];
    const sizeFactor = Math.max(1, pageVisualScale * 0.72);
    setBrush((b) => ({
      ...b,
      preset: presetId,
      customBrushId: undefined,
      size: presetId === 'eraser' ? b.size : Math.max(1, Math.round(p.defaultSize * sizeFactor)),
      opacity: p.defaultOpacity,
      grain: p.defaultGrain,
      smoothing: p.defaultSmoothing,
      pressureOpacity: presetId !== 'gpen' && presetId !== 'fineliner' && presetId !== 'sumi',
      spacingOverride: undefined,
      hardnessOverride: undefined,
      taperStrength: undefined,
      minSizeRatio: undefined,
      tipSharpness: b.tipSharpness ?? 45,
      scatterOverride: undefined,
      jitterAngleOverride: undefined,
      followStrokeOverride: undefined,
    }));
  };

  const selectCustomBrushTip = (tip: CustomBrushTip) => {
    setTool('pencil_2b');
    setBrush((b) => ({
      ...b,
      preset: 'pencil_2b',
      customBrushId: tip.id,
      grain: tip.grain,
      pressureOpacity: tip.category !== 'screentone',
      spacingOverride: tip.spacing,
      hardnessOverride: tip.hardness,
      scatterOverride: tip.scatter,
      jitterAngleOverride: tip.jitterAngle,
      followStrokeOverride: tip.followStroke,
      taperStrength: b.taperStrength ?? 70,
      minSizeRatio: b.minSizeRatio ?? 0.05,
      tipSharpness: b.tipSharpness ?? 45,
    }));
    notify(
      tip.category === 'screentone'
        ? `Retícula "${tip.name}" ativa no pincel!`
        : `Pincel "${tip.name}" selecionado!`
    );
  };

  const handleImportBrushes = async (files: FileList) => {
    const imported = await importBrushFiles(files);
    if (imported.length === 0) {
      notify('Nenhum pincel válido encontrado (.kpp, .gbr, .abr, .bundle ou .png).');
      return;
    }
    const merged = [...customBrushes, ...imported];
    saveStoredCustomBrushes(merged);
    registerCustomBrushes(merged);
    setCustomBrushes(merged);
    selectCustomBrushTip(imported[0]);
    notify(`${imported.length} pincel(is) importado(s) e salvos para 2D e Mangá!`);
  };

  const captureActiveLayerAsCustomBrush = (category: 'brush' | 'screentone') => {
    const buf = getLayerCanvas(activeMangaLayerId);
    const labelPrefix = category === 'screentone' ? 'Retícula Mangá' : 'Traço Mangá';
    const captured = captureCanvasAsCustomBrush(
      buf,
      `${labelPrefix} ${customBrushes.length + 1}`,
      category
    );
    if (!captured) {
      notify('Desenhe algo na camada ativa do Mangá antes de capturar.');
      return;
    }
    const merged = [...customBrushes, captured];
    saveStoredCustomBrushes(merged);
    registerCustomBrushes(merged);
    setCustomBrushes(merged);
    selectCustomBrushTip(captured);
    notify(
      category === 'screentone'
        ? 'Retícula capturada na memória! Use no Pincel ou Vetor.'
        : 'Traço transformado em Pincel e salvo na memória!'
    );
  };

  const applyPanelClipIfEnabled = (ctx: CanvasRenderingContext2D) => {
    if (!page.clipToPanel) return false;
    const pn = page.panels.find((p) => p.id === selectedPanelId) || page.panels[0];
    if (!pn) return false;
    const pts = getPanelPoints(pn);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x * pageW, pts[0].y * pageH);
    pts.slice(1).forEach((pt) => ctx.lineTo(pt.x * pageW, pt.y * pageH));
    ctx.closePath();
    ctx.clip();
    return true;
  };

  const handleFreehandDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (spacePressedRef.current || e.button === 1) {
      e.stopPropagation();
      dragRef.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: panX, oy: panY };
      return;
    }
    if (tool === 'select') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { nx, ny, px, py } = clientToPageNorm(e.clientX, e.clientY);

    if (tool === 'guide') {
      if (perspGuide.visualLevel?.enabled) {
        const vx = perspGuide.visualLevel.x * pageW;
        const vy = perspGuide.visualLevel.y * pageH;
        if (Math.hypot(px - vx, py - vy) < 30) {
          perspDragRef.current = 'visualLevel';
          return;
        }
      }
      const checkPt = (vx: number, vy: number) =>
        Math.hypot(px - Math.max(12, Math.min(pageW - 12, vx * pageW)), py - Math.max(12, Math.min(pageH - 12, vy * pageH))) < 28;
      if (perspGuide.enabled && perspGuide.mode !== 'off') {
        if (checkPt(perspGuide.vp1.x, perspGuide.horizonY)) {
          perspDragRef.current = 'vp1';
          return;
        }
        if ((perspGuide.mode === '2pt' || perspGuide.mode === '3pt') && checkPt(perspGuide.vp2.x, perspGuide.horizonY)) {
          perspDragRef.current = 'vp2';
          return;
        }
        if (perspGuide.mode === '3pt' && checkPt(perspGuide.vp3.x, perspGuide.vp3.y)) {
          perspDragRef.current = 'vp3';
          return;
        }
        if (Math.abs(py - perspGuide.horizonY * pageH) < 18) {
          perspDragRef.current = 'horizon';
          return;
        }
      }
      perspDragRef.current = 'visualLevel';
      setPerspGuide((pg) => ({
        ...pg,
        visualLevel: {
          enabled: true,
          x: Math.max(0.02, Math.min(0.98, nx)),
          y: Math.max(0.02, Math.min(0.98, ny)),
          angleDeg: pg.visualLevel?.angleDeg ?? 0,
        },
      }));
      return;
    }

    if (tool === 'knife') {
      knifeStartRef.current = { nx, ny };
      setKnifePreview({ x1: nx, y1: ny, x2: nx, y2: ny });
      return;
    }

    if (tool === 'vector_edit') {
      const vecs = page.vectors || [];
      let best: { strokeIdx: number; nodeIdx: number } | null = null;
      let bestD = 20;
      vecs.forEach((st, si) => {
        st.points.forEach((pt, pi) => {
          const d = Math.hypot(pt.x - px, pt.y - py);
          if (d < bestD) {
            bestD = d;
            best = { strokeIdx: si, nodeIdx: pi };
          }
        });
      });
      setSelectedVec(best);
      if (best) {
        pushMangaSnapshot();
        vectorDragRef.current = { kind: 'node', ...(best as { strokeIdx: number; nodeIdx: number }) };
      }
      return;
    }

    if (tool === 'vector_move') {
      const vecs = page.vectors || [];
      let bestIdx = -1;
      let bestD = 24;
      vecs.forEach((st, si) => {
        st.points.forEach((pt) => {
          const d = Math.hypot(pt.x - px, pt.y - py);
          if (d < bestD) {
            bestD = d;
            bestIdx = si;
          }
        });
      });
      if (bestIdx >= 0) {
        pushMangaSnapshot();
        vectorDragRef.current = {
          kind: 'move',
          strokeIdx: bestIdx,
          startX: px,
          startY: py,
          origPoints: vecs[bestIdx].points.map((pt) => ({ ...pt })),
        };
        setSelectedVec({ strokeIdx: bestIdx, nodeIdx: 0 });
      }
      return;
    }

    const now = performance.now();
    const press = computePointerPressure(e, 0, 16, 0.72);
    strokeStartRef.current = { x: px, y: py };
    lastPtrRef.current = { x: px, y: py, t: now, p: press };

    if (tool === 'vector_pencil' || tool === 'vector_ink') {
      pushMangaSnapshot();
      drawingRef.current = true;
      const inheritTipId = vectorInheritCustom ? brush.customBrushId : undefined;
      activeVectorStrokeRef.current = {
        id: uid('vs'),
        points: [{ x: px, y: py, p: press }],
        color: brush.color,
        size: brush.size,
        opacity: brush.opacity,
        textured: tool === 'vector_pencil' || Boolean(inheritTipId),
        grain: brush.grain,
        preset: tool === 'vector_ink' ? 'fineliner' : vectorPreset,
        customBrushId: inheritTipId,
        spacingOverride: brush.spacingOverride,
        hardnessOverride: brush.hardnessOverride,
        taperStrength: brush.taperStrength ?? 82,
        minSizeRatio: brush.minSizeRatio ?? (tool === 'vector_ink' ? 0.015 : 0.04),
        tipSharpness: brush.tipSharpness ?? 45,
        scatterOverride: brush.scatterOverride,
        jitterAngleOverride: brush.jitterAngleOverride,
        followStrokeOverride: brush.followStrokeOverride,
      };
      renderVectors();
      return;
    }

    if (activeMangaLayer.locked) {
      notify(`A camada "${activeMangaLayer.name}" está bloqueada.`);
      return;
    }
    const layerBuf = getLayerCanvas(activeMangaLayerId);
    const lctx = layerBuf.getContext('2d')!;

    if (tool === 'fx_focus') {
      pushMangaSnapshot();
      const clipped = applyPanelClipIfEnabled(lctx);
      lctx.save();
      lctx.globalCompositeOperation = activeMangaLayer.alphaLock ? 'source-atop' : 'source-over';
      stampFocusLinesToCtx(lctx, px, py, brush.color, 110, 96);
      lctx.restore();
      if (clipped) lctx.restore();
      compositeFreehandLayers();
      notify('Linhas de foco aplicadas na camada!');
      return;
    }
    if (tool === 'fx_impact') {
      pushMangaSnapshot();
      const clipped = applyPanelClipIfEnabled(lctx);
      lctx.save();
      lctx.globalCompositeOperation = activeMangaLayer.alphaLock ? 'source-atop' : 'source-over';
      stampImpactFlashToCtx(lctx, px, py, brush.color, Math.max(70, brush.size * 12));
      lctx.restore();
      if (clipped) lctx.restore();
      compositeFreehandLayers();
      notify('Flash de impacto aplicado na camada!');
      return;
    }
    if (tool === 'fx_aura') {
      pushMangaSnapshot();
      const clipped = applyPanelClipIfEnabled(lctx);
      lctx.save();
      lctx.globalCompositeOperation = activeMangaLayer.alphaLock ? 'source-atop' : 'source-over';
      stampAuraParticlesToCtx(lctx, px, py, brush.color, Math.max(65, brush.size * 10));
      lctx.restore();
      if (clipped) lctx.restore();
      compositeFreehandLayers();
      notify('Aura / energia aplicada na camada!');
      return;
    }
    if (tool === 'fx_speed' || tool === 'line') {
      lineStartRef.current = { x: px, y: py };
      setLinePreview({ x1: px, y1: py, x2: px, y2: py });
      return;
    }

    pushMangaSnapshot();
    drawingRef.current = true;
    const isPenEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
    const activeSettings: BrushSettings = isPenEraser
      ? { ...brush, preset: 'eraser', customBrushId: undefined }
      : { ...brush, preset: tool as BrushPresetId };
    const clipped = applyPanelClipIfEnabled(lctx);
    strokeRef.current.begin(
      lctx,
      { x: px, y: py, pressure: press },
      activeSettings,
      Boolean(activeMangaLayer.alphaLock)
    );
    if (clipped) lctx.restore();
    compositeFreehandLayers();
  };

  const handleFreehandMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { nx, ny, px, py } = clientToPageNorm(e.clientX, e.clientY);

    if (perspDragRef.current) {
      const target = perspDragRef.current;
      const clampX = Math.max(-0.5, Math.min(1.5, nx));
      const clampY = Math.max(0.05, Math.min(0.95, ny));
      setPerspGuide((pg) => {
        if (target === 'visualLevel') {
          return {
            ...pg,
            visualLevel: {
              enabled: true,
              x: Math.max(0.02, Math.min(0.98, nx)),
              y: Math.max(0.02, Math.min(0.98, ny)),
              angleDeg: pg.visualLevel?.angleDeg ?? 0,
            },
          };
        }
        if (target === 'vp1') return { ...pg, vp1: { x: clampX, y: pg.horizonY } };
        if (target === 'vp2') return { ...pg, vp2: { x: clampX, y: pg.horizonY } };
        if (target === 'vp3') return { ...pg, vp3: { x: clampX, y: Math.max(-0.5, Math.min(1.8, ny)) } };
        return { ...pg, horizonY: clampY, vp1: { ...pg.vp1, y: clampY }, vp2: { ...pg.vp2, y: clampY } };
      });
      return;
    }

    if (knifeStartRef.current) {
      setKnifePreview({ x1: knifeStartRef.current.nx, y1: knifeStartRef.current.ny, x2: nx, y2: ny });
      return;
    }

    if (lineStartRef.current) {
      const endPt =
        tool === 'line'
          ? snapStrokePointToRulers(lineStartRef.current, { x: px, y: py }, pageW, pageH, perspGuide, true)
          : { x: px, y: py };
      setLinePreview({ x1: lineStartRef.current.x, y1: lineStartRef.current.y, x2: endPt.x, y2: endPt.y });
      return;
    }

    if (vectorDragRef.current) {
      const vd = vectorDragRef.current;
      setPage((p) => ({
        ...p,
        vectors: (p.vectors || []).map((st, si) => {
          if (si !== vd.strokeIdx) return st;
          if (vd.kind === 'node') {
            return {
              ...st,
              points: st.points.map((pt, pi) => (pi === vd.nodeIdx ? { ...pt, x: px, y: py } : pt)),
            };
          }
          const dx = px - vd.startX;
          const dy = py - vd.startY;
          return {
            ...st,
            points: vd.origPoints.map((pt) => ({ ...pt, x: pt.x + dx, y: pt.y + dy })),
          };
        }),
      }));
      return;
    }

    const now = performance.now();
    const rawPt = strokeStartRef.current
      ? snapStrokePointToRulers(strokeStartRef.current, { x: px, y: py }, pageW, pageH, perspGuide, false)
      : { x: px, y: py };
    const distMoved = Math.hypot(rawPt.x - lastPtrRef.current.x, rawPt.y - lastPtrRef.current.y);
    const press = computePointerPressure(e, distMoved, now - lastPtrRef.current.t, lastPtrRef.current.p);
    lastPtrRef.current = { x: rawPt.x, y: rawPt.y, t: now, p: press };

    if (drawingRef.current && activeVectorStrokeRef.current) {
      const pts = activeVectorStrokeRef.current.points;
      const last = pts[pts.length - 1];
      if (Math.hypot(rawPt.x - last.x, rawPt.y - last.y) >= 3.5 || Math.abs(press - last.p) >= 0.08) {
        if (pts.length < 900) {
          pts.push({ x: rawPt.x, y: rawPt.y, p: press });
          renderVectors();
        }
      }
      return;
    }

    if (!drawingRef.current) return;
    const layerBuf = getLayerCanvas(activeMangaLayerId);
    const lctx = layerBuf.getContext('2d')!;
    const isPenEraser = e.pointerType === 'pen' && (e.buttons & 32) !== 0;
    const activeSettings: BrushSettings = isPenEraser
      ? { ...brush, preset: 'eraser', customBrushId: undefined }
      : { ...brush, preset: tool as BrushPresetId };
    const clipped = applyPanelClipIfEnabled(lctx);
    strokeRef.current.move(lctx, { x: rawPt.x, y: rawPt.y, pressure: press }, activeSettings);
    if (clipped) lctx.restore();
    compositeFreehandLayers();
  };

  const handleFreehandUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    perspDragRef.current = null;
    vectorDragRef.current = null;

    if (knifeStartRef.current) {
      const { nx, ny } = clientToPageNorm(e.clientX, e.clientY);
      const a = { x: knifeStartRef.current.nx, y: knifeStartRef.current.ny };
      const b = { x: nx, y: ny };
      knifeStartRef.current = null;
      setKnifePreview(null);

      const gutterHalf = (((page.gutterMm ?? 4) * pxPerMm) / 2) / Math.max(pageW, pageH);
      let willCut = false;
      for (const pn of page.panels) {
        if (splitPolygonBySegment(getPanelPoints(pn), a, b, gutterHalf)) {
          willCut = true;
          break;
        }
      }
      if (willCut) {
        pushMangaSnapshot();
        let cutCount = 0;
        setPage((prev) => {
          const nextPanels: MangaPanel[] = [];
          for (const pn of prev.panels) {
            const pts = getPanelPoints(pn);
            const split = splitPolygonBySegment(pts, a, b, gutterHalf);
            if (split) {
              cutCount++;
              const pA = polyPanel(split[0], pn.borderWidth, pn.screentone);
              const pB = polyPanel(split[1], pn.borderWidth, 'none');
              if (pn.artwork) pA.artwork = pn.artwork;
              nextPanels.push(pA, pB);
            } else {
              nextPanels.push(pn);
            }
          }
          return { ...prev, panels: nextPanels };
        });
        notify(`${cutCount} quadro(s) fatiado(s) com espaçamento de ${page.gutterMm ?? 4}mm!`);
      }
      return;
    }

    const layerBuf = getLayerCanvas(activeMangaLayerId);
    const lctx = layerBuf.getContext('2d')!;
    if (lineStartRef.current && linePreview) {
      pushMangaSnapshot();
      const clipped = applyPanelClipIfEnabled(lctx);
      if (tool === 'fx_speed') {
        lctx.save();
        lctx.globalCompositeOperation = activeMangaLayer.alphaLock ? 'source-atop' : 'source-over';
        stampSpeedLinesToCtx(lctx, linePreview.x1, linePreview.y1, linePreview.x2, linePreview.y2, brush.color);
        lctx.restore();
        notify('Linhas de velocidade aplicadas!');
      } else if (tool === 'line') {
        lctx.save();
        lctx.globalCompositeOperation = activeMangaLayer.alphaLock ? 'source-atop' : 'source-over';
        lctx.strokeStyle = brush.color;
        lctx.lineWidth = brush.size;
        lctx.lineCap = 'round';
        lctx.globalAlpha = brush.opacity;
        lctx.beginPath();
        lctx.moveTo(linePreview.x1, linePreview.y1);
        lctx.lineTo(linePreview.x2, linePreview.y2);
        lctx.stroke();
        lctx.restore();
      }
      if (clipped) lctx.restore();
      compositeFreehandLayers();
      lineStartRef.current = null;
      strokeStartRef.current = null;
      setLinePreview(null);
      return;
    }

    if (drawingRef.current && activeVectorStrokeRef.current) {
      const committed = activeVectorStrokeRef.current;
      activeVectorStrokeRef.current = null;
      drawingRef.current = false;
      strokeStartRef.current = null;
      setPage((p) => ({ ...p, vectors: [...(p.vectors || []), committed] }));
      return;
    }

    if (!drawingRef.current) return;
    const { px, py } = clientToPageNorm(e.clientX, e.clientY);
    const endPt = strokeStartRef.current
      ? snapStrokePointToRulers(strokeStartRef.current, { x: px, y: py }, pageW, pageH, perspGuide, false)
      : { x: px, y: py };
    const isPenEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
    const activeSettings: BrushSettings = isPenEraser
      ? { ...brush, preset: 'eraser', customBrushId: undefined }
      : { ...brush, preset: tool as BrushPresetId };
    const clipped = applyPanelClipIfEnabled(lctx);
    strokeRef.current.end(
      lctx,
      { x: endPt.x, y: endPt.y, pressure: Math.min(0.42, lastPtrRef.current.p) },
      activeSettings
    );
    if (clipped) lctx.restore();
    compositeFreehandLayers();
    drawingRef.current = false;
    strokeStartRef.current = null;
  };

  // Double-click along a vector segment to insert a node
  const handleFreehandDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'vector_edit') return;
    const { px, py } = clientToPageNorm(e.clientX, e.clientY);
    const vecs = page.vectors || [];
    let best: { si: number; k: number; q: { x: number; y: number; p: number } } | null = null;
    let bestD = 22;
    for (let si = 0; si < vecs.length; si++) {
      const st = vecs[si];
      for (let k = 1; k < st.points.length; k++) {
        const a = st.points[k - 1];
        const b = st.points[k];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0.05, Math.min(0.95, ((px - a.x) * dx + (py - a.y) * dy) / l2));
        const qx = a.x + t * dx;
        const qy = a.y + t * dy;
        const d = Math.hypot(px - qx, py - qy);
        if (d < bestD) {
          bestD = d;
          best = { si, k, q: { x: qx, y: qy, p: (a.p + b.p) / 2 } };
        }
      }
    }
    if (best) {
      pushMangaSnapshot();
      const hit = best;
      setPage((p) => ({
        ...p,
        vectors: (p.vectors || []).map((st, si) => {
          if (si !== hit.si) return st;
          const pts = [...st.points];
          pts.splice(hit.k, 0, hit.q);
          return { ...st, points: pts };
        }),
      }));
      setSelectedVec({ strokeIdx: hit.si, nodeIdx: hit.k });
      notify('Nó inserido no traço vetor!');
    }
  };

  const rasterizeVectors = () => {
    const vecs = page.vectors || [];
    if (!vecs.length) return;
    pushMangaSnapshot();
    const lctx = getLayerCanvas(activeMangaLayerId).getContext('2d')!;
    const clipped = applyPanelClipIfEnabled(lctx);
    renderVectorStrokesToCtx(lctx, vecs, false);
    if (clipped) lctx.restore();
    compositeFreehandLayers();
    setPage((p) => ({ ...p, vectors: [] }));
    setSelectedVec(null);
    notify(`Vetores convertidos para a camada "${activeMangaLayer.name}"!`);
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (d.kind === 'pan') {
        setPanX(d.ox + (e.clientX - d.sx));
        setPanY(d.oy + (e.clientY - d.sy));
        return;
      }
      if (d.kind === 'tail_move') {
        const { nx, ny } = clientToPageNorm(e.clientX, e.clientY);
        setPage((p) => ({
          ...p,
          bubbles: p.bubbles.map((b) =>
            b.id === d.id
              ? { ...b, tailX: Math.max(0, Math.min(1, nx)), tailY: Math.max(0, Math.min(1, ny)) }
              : b
          ),
        }));
        return;
      }
      if (d.kind === 'corner_move') {
        const { nx, ny } = clientToPageNorm(e.clientX, e.clientY);
        const cx = Math.max(0, Math.min(1, nx));
        const cy = Math.max(0, Math.min(1, ny));
        setPage((p) => ({
          ...p,
          panels: p.panels.map((pn) => {
            if (pn.id !== d.id) return pn;
            const pts = [...getPanelPoints(pn)];
            pts[d.cornerIdx] = { x: cx, y: cy };
            const b = getPanelBounds(pts);
            return { ...pn, points: pts, x: b.minX, y: b.minY, w: b.w, h: b.h };
          }),
        }));
        return;
      }

      if (d.kind === 'art_rot') {
        const ang = (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) * 180) / Math.PI;
        let rot = Math.round(d.origRot + (ang - d.startAng));
        if (rot > 180) rot -= 360;
        if (rot < -180) rot += 360;
        setPage((p) => ({
          ...p,
          panels: p.panels.map((pn) =>
            pn.id === d.id && pn.artwork
              ? { ...pn, artwork: { ...pn.artwork, rotation: rot } }
              : pn
          ),
        }));
        return;
      }

      const dxNorm = (e.clientX - d.sx) / (pageW * zoom);
      const dyNorm = (e.clientY - d.sy) / (pageH * zoom);

      if (d.kind === 'panel_move') {
        setPage((p) => ({
          ...p,
          panels: p.panels.map((pn) => {
            if (pn.id !== d.id) return pn;
            const pts = d.origPts.map((pt) => ({
              x: Math.max(0, Math.min(1, pt.x + dxNorm)),
              y: Math.max(0, Math.min(1, pt.y + dyNorm)),
            }));
            const b = getPanelBounds(pts);
            return { ...pn, points: pts, x: b.minX, y: b.minY, w: b.w, h: b.h };
          }),
        }));
      } else if (d.kind === 'art_move') {
        const dxPx = (e.clientX - d.sx) / zoom;
        const dyPx = (e.clientY - d.sy) / zoom;
        setPage((p) => ({
          ...p,
          panels: p.panels.map((pn) =>
            pn.id === d.id && pn.artwork
              ? { ...pn, artwork: { ...pn.artwork, x: d.ox + dxPx, y: d.oy + dyPx } }
              : pn
          ),
        }));
      } else if (d.kind === 'art_scale') {
        const delta = ((e.clientX - d.sx) + (e.clientY - d.sy)) / (180 * zoom);
        const nextScale = Math.max(0.15, Math.min(5, Number((d.origScale + delta).toFixed(2))));
        setPage((p) => ({
          ...p,
          panels: p.panels.map((pn) =>
            pn.id === d.id && pn.artwork
              ? { ...pn, artwork: { ...pn.artwork, scale: nextScale } }
              : pn
          ),
        }));
      } else if (d.kind === 'bg_move') {
        const dxPx = (e.clientX - d.sx) / zoom;
        const dyPx = (e.clientY - d.sy) / zoom;
        setPage((p) =>
          p.backgroundArt ? { ...p, backgroundArt: { ...p.backgroundArt, x: d.ox + dxPx, y: d.oy + dyPx } } : p
        );
      } else if (d.kind === 'bubble_move') {
        setPage((p) => ({
          ...p,
          bubbles: p.bubbles.map((b) =>
            b.id === d.id
              ? {
                  ...b,
                  x: Math.max(0.05, Math.min(0.95, d.ox + dxNorm)),
                  y: Math.max(0.05, Math.min(0.95, d.oy + dyNorm)),
                }
              : b
          ),
        }));
      }
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [pageW, pageH, zoom]);

  // Split selected panel in half (horizontal, vertical, or diagonal) respecting gutterMm spacing
  const splitSelectedPanel = (mode: 'h' | 'v' | 'diag') => {
    if (!selectedPanel) return;
    const pts = getPanelPoints(selectedPanel);
    const b = getPanelBounds(pts);
    let a: MangaPanelPoint;
    let c: MangaPanelPoint;
    if (mode === 'v') {
      a = { x: (b.minX + b.maxX) / 2, y: b.minY - 0.05 };
      c = { x: (b.minX + b.maxX) / 2, y: b.maxY + 0.05 };
    } else if (mode === 'h') {
      a = { x: b.minX - 0.05, y: (b.minY + b.maxY) / 2 };
      c = { x: b.maxX + 0.05, y: (b.minY + b.maxY) / 2 };
    } else {
      a = { x: b.minX - 0.02, y: b.minY + b.h * 0.64 };
      c = { x: b.maxX + 0.02, y: b.minY + b.h * 0.32 };
    }

    const gutterHalf = (((page.gutterMm ?? 4) * pxPerMm) / 2) / Math.max(pageW, pageH);
    const split = splitPolygonBySegment(pts, a, c, gutterHalf);
    if (!split) return;
    pushMangaSnapshot();
    const pA = polyPanel(split[0], selectedPanel.borderWidth, selectedPanel.screentone);
    const pB = polyPanel(split[1], selectedPanel.borderWidth, 'none');
    if (selectedPanel.artwork) pA.artwork = selectedPanel.artwork;
    setPage((p) => ({
      ...p,
      panels: p.panels.flatMap((x) => (x.id === selectedPanel.id ? [pA, pB] : [x])),
    }));
    setSelectedPanelId(pA.id);
  };

  const renderPanelsBaseToCanvas = async (targetCanvas: HTMLCanvasElement, scaleFactor = 1) => {
    const ctx = targetCanvas.getContext('2d')!;
    ctx.save();
    ctx.scale(scaleFactor, scaleFactor);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);

    if (page.showArtwork && page.backgroundArt?.src) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const fit = Math.min(pageW / img.width, pageH / img.height) * page.backgroundArt!.scale;
          const dw = img.width * fit;
          const dh = img.height * fit;
          ctx.save();
          ctx.translate(pageW / 2 + page.backgroundArt!.x, pageH / 2 + page.backgroundArt!.y);
          ctx.rotate((page.backgroundArt!.rotation * Math.PI) / 180);
          if (page.backgroundArt!.flipped) ctx.scale(-1, 1);
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
          ctx.restore();
          resolve();
        };
        img.onerror = () => resolve();
        img.src = page.backgroundArt!.src;
      });
    }

    if (page.showPanels) {
      for (const pn of page.panels) {
        const pts = getPanelPoints(pn).map((pt) => ({ x: pt.x * pageW, y: pt.y * pageH }));
        const b = getPanelBounds(pts);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        pts.slice(1).forEach((pt) => ctx.lineTo(pt.x, pt.y));
        ctx.closePath();
        ctx.clip();

        if (!page.backgroundArt) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(b.minX, b.minY, b.w, b.h);
        }

        if (pn.screentone === 'dots_light' || pn.screentone === 'dots_med' || pn.screentone === 'dots_heavy') {
          const step = pn.screentone === 'dots_light' ? 8 : pn.screentone === 'dots_med' ? 6 : 5;
          const rad = pn.screentone === 'dots_light' ? 1.3 : pn.screentone === 'dots_med' ? 2.0 : 2.5;
          ctx.fillStyle = 'rgba(17,19,24,0.34)';
          for (let yy = b.minY; yy < b.maxY; yy += step) {
            for (let xx = b.minX; xx < b.maxX; xx += step) {
              ctx.beginPath();
              ctx.arc(xx + ((Math.floor(yy / step) % 2) === 0 ? 0 : step / 2), yy, rad, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (pn.screentone === 'lines_speed' || pn.screentone === 'crosshatch') {
          ctx.strokeStyle = 'rgba(17,19,24,0.24)';
          ctx.lineWidth = 1.2;
          for (let xx = b.minX - b.h; xx < b.maxX + b.h; xx += 7) {
            ctx.beginPath();
            ctx.moveTo(xx, b.minY);
            ctx.lineTo(xx + 55, b.maxY);
            ctx.stroke();
          }
          if (pn.screentone === 'crosshatch') {
            for (let xx = b.minX - b.h; xx < b.maxX + b.h; xx += 7) {
              ctx.beginPath();
              ctx.moveTo(xx + 55, b.minY);
              ctx.lineTo(xx, b.maxY);
              ctx.stroke();
            }
          }
        }

        if (page.showArtwork && pn.artwork?.src) {
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              const fit = Math.min(b.w / img.width, b.h / img.height) * pn.artwork!.scale;
              const dw = img.width * fit;
              const dh = img.height * fit;
              ctx.save();
              ctx.translate(b.minX + b.w / 2 + pn.artwork!.x, b.minY + b.h / 2 + pn.artwork!.y);
              ctx.rotate((pn.artwork!.rotation * Math.PI) / 180);
              if (pn.artwork!.flipped) ctx.scale(-1, 1);
              ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
              ctx.restore();
              resolve();
            };
            img.onerror = () => resolve();
            img.src = pn.artwork!.src;
          });
        }
        ctx.restore();

        if (pn.borderWidth > 0) {
          ctx.save();
          ctx.strokeStyle = '#111318';
          ctx.lineWidth = pn.borderWidth * pageVisualScale;
          ctx.lineJoin = 'miter';
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          pts.slice(1).forEach((pt) => ctx.lineTo(pt.x, pt.y));
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    ctx.restore();
  };

  const renderBubblesToCanvas = (targetCanvas: HTMLCanvasElement, scaleFactor = 1) => {
    const ctx = targetCanvas.getContext('2d')!;
    if (!page.showBubbles) return;
    ctx.save();
    ctx.scale(scaleFactor, scaleFactor);
    for (const b of page.bubbles) {
      const bx = b.x * pageW;
      const by = b.y * pageH;
      const bw = b.w * pageW;
      const bh = b.h * pageH;
      const tx = b.tailX * pageW;
      const ty = b.tailY * pageH;
      const hideFrame = b.type === 'text_only' || Boolean(b.noOutline);
      const scaledFontSize = b.fontSize * pageVisualScale;

      ctx.save();
      if (!hideFrame) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#111318';
        ctx.lineWidth = (b.type === 'shout' ? 2.8 : 2) * pageVisualScale;
        if (b.type === 'thought' || b.type === 'whisper') ctx.setLineDash([5 * pageVisualScale, 4 * pageVisualScale]);

        if (b.type === 'narration') {
          ctx.save();
          ctx.translate(bx, by);
          if (b.rot) ctx.rotate((b.rot * Math.PI) / 180);
          ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
          ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.moveTo(bx - 12 * pageVisualScale, by);
          ctx.lineTo(tx, ty);
          ctx.lineTo(bx + 12 * pageVisualScale, by);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.save();
          ctx.translate(bx, by);
          if (b.rot) ctx.rotate((b.rot * Math.PI) / 180);
          ctx.beginPath();
          if (b.type === 'shout') {
            const spikes = 16;
            for (let i = 0; i < spikes * 2; i++) {
              const ang = (i / (spikes * 2)) * Math.PI * 2;
              const mult = i % 2 === 0 ? 1.12 : 0.84;
              const px = Math.cos(ang) * (bw / 2) * mult;
              const py = Math.sin(ang) * (bh / 2) * mult;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
          } else {
            ctx.ellipse(0, 0, bw / 2, bh / 2, 0, 0, Math.PI * 2);
          }
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.setLineDash([]);
      ctx.translate(bx, by);
      if (b.rot) ctx.rotate((b.rot * Math.PI) / 180);
      ctx.fillStyle = b.textColor || '#111318';
      ctx.font = `700 ${scaledFontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const words = b.text.split(' ');
      const lines: string[] = [];
      let line = '';
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > bw * 0.82 && line) {
          lines.push(line);
          line = w;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      const lh = scaledFontSize * 1.24;
      const startY = -((lines.length - 1) * lh) / 2;
      lines.forEach((ln, li) => ctx.fillText(ln, 0, startY + li * lh));
      ctx.restore();
    }
    ctx.restore();
  };

  // Print/Contest DPI Export dimensions calculator
  const calcDimsForDpi = (wMm: number, hMm: number, dpi: number) => {
    const work = computeWorkingPageDims(wMm, hMm, dpi);
    const rawW = Math.round((wMm / 25.4) * dpi);
    const rawH = Math.round((hMm / 25.4) * dpi);
    const clampRatio = Math.max(rawW, rawH) > 7200 ? 7200 / Math.max(rawW, rawH) : 1;
    const targetW = Math.max(work.w, Math.round(rawW * clampRatio));
    const targetH = Math.round(targetW * (work.h / Math.max(1, work.w)));
    const scaleFactor = targetW / Math.max(1, work.w);
    return { targetW, targetH, scaleFactor, liveW: work.w, liveH: work.h };
  };

  const getContestExportDims = () => {
    const rawW = Math.round((page.widthMm / 25.4) * exportDpi);
    const rawH = Math.round((page.heightMm / 25.4) * exportDpi);
    const clampRatio = Math.max(rawW, rawH) > 7200 ? 7200 / Math.max(rawW, rawH) : 1;
    const targetW = Math.max(pageW, Math.round(rawW * clampRatio));
    const targetH = Math.round(targetW * (pageH / Math.max(1, pageW)));
    const scaleFactor = targetW / Math.max(1, pageW);
    return { targetW, targetH, scaleFactor };
  };

  const requestDpiConversion = (nextDpi: number) => {
    const curDpi = page.initialDpi ?? exportDpi;
    if (nextDpi === curDpi) {
      notify(`A folha já está operando em ${nextDpi} DPI (${pageW}×${pageH}px).`);
      return;
    }
    setExportMenuOpen(false);
    setPendingDpiConv({ fromDpi: curDpi, toDpi: nextDpi });
  };

  const confirmDpiConversion = () => {
    if (!pendingDpiConv) return;
    const { fromDpi, toDpi } = pendingDpiConv;
    const toD = calcDimsForDpi(page.widthMm, page.heightMm, toDpi);
    setExportDpi(toDpi);
    setPage((p) => ({ ...p, initialDpi: toDpi }));
    const msg = `Folha convertida de ${fromDpi} para ${toDpi} DPI · Canvas real: ${toD.liveW}×${toD.liveH}px (Saída ${toD.targetW}×${toD.targetH}px).`;
    setLastDpiConfirmMsg(msg);
    setPendingDpiConv(null);
    notify(msg);
  };

  const createFreshPageWithPreset = () => {
    const dims = calcDimsForDpi(draftWidthMm, draftHeightMm, draftDpi);
    const isSpread = draftFormat === 'spread_b4' || draftFormat === 'spread_a4';
    const bleed = draftFormat === 'b4_jp' || draftFormat === 'spread_b4' ? 20 : draftFormat === 'webtoon' ? 0 : 5;
    const safe = draftFormat === 'b4_jp' || draftFormat === 'spread_b4' ? 38 : draftFormat === 'webtoon' ? 8 : 16;

    layerBuffersRef.current.clear();
    undoStackRef.current = [];
    redoStackRef.current = [];
    setUndoCount(0);
    setRedoCount(0);
    const freshLayers = createDefaultMangaLayers();
    const freshPanels = makeTemplatePanels(isSpread ? 'jp_mihiraki' : 'jp_shonen');
    setExportDpi(draftDpi);
    setPage({
      format: draftFormat,
      widthMm: draftWidthMm,
      heightMm: draftHeightMm,
      bleedMm: bleed,
      safeMm: safe,
      gutterMm: 4,
      initialDpi: draftDpi,
      isSpread,
      panels: freshPanels,
      bubbles: [],
      refs: [],
      vectors: [],
      backgroundArt: null,
      layers: freshLayers,
      activeLayerId: freshLayers[1].id,
      clipToPanel: false,
      showPanels: true,
      showArtwork: true,
      showFreehand: true,
      showBubbles: true,
      showGuides: true,
      freehandDataUrl: null,
    });
    setSelectedPanelId(freshPanels[0]?.id ?? null);
    setSelectedBubbleId(null);
    const msg = `Nova folha criada: ${draftWidthMm}×${draftHeightMm}mm em ${draftDpi} DPI (${dims.targetW}×${dims.targetH}px)!`;
    setLastDpiConfirmMsg(msg);
    setNewPageModalOpen(false);
    notify(msg);
  };

  // High-res Contest/Print PNG / WebP / PSD / ORA Layered Export with embedded DPI metadata
  const exportMangaFormat = async (fmt: 'png' | 'webp' | 'psd' | 'ora') => {
    setExportMenuOpen(false);
    const { targetW, targetH, scaleFactor } = getContestExportDims();

    if (fmt === 'png' || fmt === 'webp') {
      const out = document.createElement('canvas');
      out.width = targetW;
      out.height = targetH;
      await renderPanelsBaseToCanvas(out, scaleFactor);
      const ctx = out.getContext('2d')!;
      ctx.save();
      ctx.scale(scaleFactor, scaleFactor);
      if (page.showFreehand) {
        if (freehandCanvasRef.current) ctx.drawImage(freehandCanvasRef.current, 0, 0, pageW, pageH);
        if (page.vectors && page.vectors.length > 0) renderVectorStrokesToCtx(ctx, page.vectors, false);
      }
      ctx.restore();
      renderBubblesToCanvas(out, scaleFactor);
      await exportCanvasWithDpi(
        out,
        fmt,
        exportDpi,
        `kuroi_manga_${page.format}_${exportDpi}dpi.${fmt}`
      );
      notify(
        `Mangá exportado em ${fmt.toUpperCase()} (${targetW}×${targetH}px · ${page.widthMm}×${page.heightMm}mm @ ${exportDpi} DPI)!`
      );
      return;
    }

    const exportLayers: ExportableLayerInput[] = [];
    const basePanelsCanvas = makeBlankCanvas(targetW, targetH);
    await renderPanelsBaseToCanvas(basePanelsCanvas, scaleFactor);
    exportLayers.push({
      name: 'Papel, Quadros & Arte Interna',
      canvas: basePanelsCanvas,
      opacity: 1,
      visible: true,
      blendMode: 'source-over',
    });

    for (const ly of mangaLayers) {
      const layerCanvas = getLayerCanvas(ly.id);
      exportLayers.push({
        name: ly.name,
        canvas:
          layerCanvas.width === targetW && layerCanvas.height === targetH
            ? layerCanvas
            : makeBlankCanvas(targetW, targetH, layerCanvas),
        opacity: ly.opacity,
        visible: ly.visible,
        blendMode: ly.blendMode,
      });
    }

    if (page.vectors && page.vectors.length > 0) {
      const vecCanvas = makeBlankCanvas(targetW, targetH);
      const vctx = vecCanvas.getContext('2d')!;
      vctx.save();
      vctx.scale(scaleFactor, scaleFactor);
      renderVectorStrokesToCtx(vctx, page.vectors, false);
      vctx.restore();
      exportLayers.push({
        name: 'Traços Vetoriais',
        canvas: vecCanvas,
        opacity: 1,
        visible: page.showFreehand,
        blendMode: 'source-over',
      });
    }

    if (page.bubbles.length > 0) {
      const bubbleCanvas = makeBlankCanvas(targetW, targetH);
      renderBubblesToCanvas(bubbleCanvas, scaleFactor);
      exportLayers.push({
        name: 'Balões & Textos',
        canvas: bubbleCanvas,
        opacity: 1,
        visible: page.showBubbles,
        blendMode: 'source-over',
      });
    }

    if (fmt === 'psd') {
      exportLayersToPSD(
        targetW,
        targetH,
        exportLayers,
        `kuroi_manga_${page.format}_${exportDpi}dpi.psd`,
        exportDpi
      );
      notify(`.PSD exportado (${targetW}×${targetH}px @ ${exportDpi} DPI · ${exportLayers.length} camadas)!`);
    } else {
      await exportLayersToORA(
        targetW,
        targetH,
        exportLayers,
        `kuroi_manga_${page.format}_${exportDpi}dpi.ora`,
        exportDpi
      );
      notify(`.ORA (Krita) exportado (${targetW}×${targetH}px @ ${exportDpi} DPI · ${exportLayers.length} camadas)!`);
    }
  };

  const addBubble = (type: MangaBubble['type']) => {
    pushMangaSnapshot();
    const nb: MangaBubble = {
      id: uid('bb'),
      type,
      x: 0.5,
      y: 0.25,
      w: 0.22,
      h: type === 'text_only' ? 0.08 : 0.13,
      tailX: 0.46,
      tailY: 0.37,
      text:
        type === 'shout'
          ? 'IMPOSSÍVEL!!'
          : type === 'narration'
          ? 'Enquanto isso...'
          : type === 'whisper'
          ? '(sussurro...)'
          : type === 'text_only'
          ? 'Texto / Onomatopeia'
          : 'Texto do balão',
      fontSize: type === 'shout' ? 17 : type === 'text_only' ? 20 : 15,
      noOutline: type === 'text_only',
      textColor: '#111318',
      rot: 0,
    };
    setPage((p) => ({ ...p, bubbles: [...p.bubbles, nb] }));
    setSelectedBubbleId(nb.id);
    setSelectedPanelId(null);
    setInspectorTab('bubble');
  };

  const applyFormatPreset = (fmt: MangaFormatId) => {
    pushMangaSnapshot();
    if (fmt === 'b4_jp') {
      setPage((p) => ({ ...p, format: fmt, widthMm: 257, heightMm: 364, bleedMm: 20, safeMm: 38, isSpread: false }));
    } else if (fmt === 'a4_doujin') {
      setPage((p) => ({ ...p, format: fmt, widthMm: 210, heightMm: 297, bleedMm: 5, safeMm: 16, isSpread: false }));
    } else if (fmt === 'tankobon') {
      setPage((p) => ({ ...p, format: fmt, widthMm: 128, heightMm: 182, bleedMm: 3, safeMm: 10, isSpread: false }));
    } else if (fmt === 'spread_b4') {
      setPage((p) => ({
        ...p,
        format: fmt,
        widthMm: 514,
        heightMm: 364,
        bleedMm: 20,
        safeMm: 38,
        isSpread: true,
        panels: makeTemplatePanels('jp_mihiraki'),
      }));
    } else if (fmt === 'spread_a4') {
      setPage((p) => ({
        ...p,
        format: fmt,
        widthMm: 420,
        heightMm: 297,
        bleedMm: 5,
        safeMm: 16,
        isSpread: true,
        panels: makeTemplatePanels('jp_mihiraki'),
      }));
    } else if (fmt === 'webtoon') {
      setPage((p) => ({ ...p, format: fmt, widthMm: 190, heightMm: 480, bleedMm: 0, safeMm: 8, isSpread: false }));
    } else {
      setPage((p) => ({ ...p, format: fmt }));
    }
  };

  const movePanelOrder = (id: string, dir: 'front' | 'back') => {
    pushMangaSnapshot();
    setPage((p) => {
      const idx = p.panels.findIndex((x) => x.id === id);
      if (idx < 0) return p;
      const copy = [...p.panels];
      const [item] = copy.splice(idx, 1);
      if (dir === 'front') copy.push(item);
      else copy.unshift(item);
      return { ...p, panels: copy };
    });
  };

  const addMangaLayer = () => {
    pushMangaSnapshot();
    const nl: LayerMeta = {
      id: uid('ly'),
      name: `Camada ${mangaLayers.length + 1}`,
      visible: true,
      locked: false,
      alphaLock: false,
      opacity: 1,
      blendMode: 'source-over',
    };
    layerBuffersRef.current.set(nl.id, makeBlankCanvas(pageW, pageH));
    setPage((p) => ({
      ...p,
      layers: [...mangaLayers, nl],
      activeLayerId: nl.id,
    }));
  };

  const deleteMangaLayer = (id: string) => {
    if (mangaLayers.length <= 1) return;
    pushMangaSnapshot();
    layerBuffersRef.current.delete(id);
    const next = mangaLayers.filter((l) => l.id !== id);
    setPage((p) => ({
      ...p,
      layers: next,
      activeLayerId: p.activeLayerId === id ? next[next.length - 1].id : p.activeLayerId,
    }));
  };

  const mergeMangaLayerDown = (idx: number) => {
    if (idx <= 0) return;
    pushMangaSnapshot();
    const topL = mangaLayers[idx];
    const botL = mangaLayers[idx - 1];
    const topBuf = getLayerCanvas(topL.id);
    const botBuf = getLayerCanvas(botL.id);
    const bctx = botBuf.getContext('2d')!;
    bctx.save();
    bctx.globalAlpha = topL.opacity;
    bctx.globalCompositeOperation = topL.blendMode;
    bctx.drawImage(topBuf, 0, 0);
    bctx.restore();
    layerBuffersRef.current.delete(topL.id);
    const next = mangaLayers.filter((l) => l.id !== topL.id);
    setPage((p) => ({ ...p, layers: next, activeLayerId: botL.id }));
    setTimeout(compositeFreehandLayers, 0);
  };

  const inspectorContent = (
    <div className="flex h-full flex-col">
      <div className="grid grid-cols-5 border-b border-white/10 bg-[#151820]">
        {[
          { id: 'panel', label: 'Quadro' },
          { id: 'draw', label: 'Pincéis' },
          { id: 'layers', label: 'Camadas' },
          { id: 'bubble', label: 'Texto' },
          { id: 'page', label: 'Folha JP' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setInspectorTab(t.id as any)}
            className={`py-2.5 text-[11px] font-medium whitespace-nowrap ${
              inspectorTab === t.id
                ? 'border-b-2 border-[#4f8ff7] bg-[#1e222d] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {inspectorTab === 'panel' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-xs font-semibold text-slate-200">Quadros Poligonais</span>
              <div className="flex gap-1">
                <button
                  onClick={() => {
                    pushMangaSnapshot();
                    const np = polyPanel(rectToPoints(0.14, 0.14, 0.34, 0.3), 3);
                    setPage((p) => ({ ...p, panels: [...p.panels, np] }));
                    setSelectedPanelId(np.id);
                    setTool('select');
                  }}
                  className="flex items-center gap-1 rounded-md bg-[#4f8ff7] px-2 py-1 text-xs font-medium text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Quadro
                </button>
                <button
                  onClick={() => setTool(tool === 'knife' ? 'select' : 'knife')}
                  className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium ${
                    tool === 'knife'
                      ? 'border-red-400 bg-red-500/20 text-red-200'
                      : 'border-white/10 bg-[#1e222d] text-slate-200'
                  }`}
                  title="Cortar qualquer quadro desenhando um risco na folha"
                >
                  <Scissors className="h-3.5 w-3.5" /> Faca
                </button>
              </div>
            </div>

            {page.panels.length > 0 && (
              <div className="space-y-1">
                <span className="text-[10px] text-slate-400">
                  Escolher quadro ativo ({page.panels.length} na folha):
                </span>
                <div className="flex flex-wrap gap-1">
                  {page.panels.map((pn, idx) => {
                    const isSel = pn.id === selectedPanelId;
                    return (
                      <button
                        key={pn.id}
                        onClick={() => {
                          setSelectedPanelId(pn.id);
                          setTool('select');
                        }}
                        className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
                          isSel
                            ? 'border-[#38bdf8] bg-[#4f8ff7] text-white'
                            : 'border-white/10 bg-[#1e222d] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <span>Q{idx + 1}</span>
                        {pn.artwork?.src && (
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isSel ? 'bg-white' : 'bg-emerald-400'
                            }`}
                            title="Já possui arte"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedPanel ? (
              <div className="space-y-3 rounded-lg border border-white/10 bg-[#1e222d] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-white">
                    Polígono ({getPanelPoints(selectedPanel).length} vértices)
                  </span>
                  <button
                    onClick={() => {
                      pushMangaSnapshot();
                      setPage((p) => ({
                        ...p,
                        panels: p.panels.filter((x) => x.id !== selectedPanel.id),
                      }));
                      setSelectedPanelId(null);
                    }}
                    className="text-red-300 hover:text-red-200"
                  >
                    Excluir
                  </button>
                </div>

                <p className="text-[11px] text-slate-400 leading-snug">
                  Arraste os <strong className="text-[#38bdf8]">pontos azuis</strong> para mudar a forma ou dê <strong className="text-white">duplo clique na borda</strong> para adicionar novos vértices (L, triângulo, zigue-zague).
                </p>

                {/* Quick Full-Page & Splitters */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => {
                      pushMangaSnapshot();
                      setPage((p) => ({
                        ...p,
                        panels: p.panels.map((x) =>
                          x.id === selectedPanel.id
                            ? { ...x, points: rectToPoints(0, 0, 1, 1), x: 0, y: 0, w: 1, h: 1 }
                            : x
                        ),
                      }));
                      notify('Quadro expandido para 100% da folha!');
                    }}
                    className="flex items-center justify-center gap-1 rounded border border-[#4f8ff7]/40 bg-[#4f8ff7]/15 py-1.5 text-[11px] font-medium text-[#7fb2ff]"
                  >
                    <Maximize2 className="h-3 w-3" /> Folha Inteira (100%)
                  </button>
                  <button
                    onClick={() => {
                      pushMangaSnapshot();
                      const pts = getPanelPoints(selectedPanel);
                      const b = getPanelBounds(pts);
                      setPage((p) => ({
                        ...p,
                        panels: p.panels.map((x) =>
                          x.id === selectedPanel.id
                            ? { ...x, points: rectToPoints(b.minX, b.minY, b.w, b.h), x: b.minX, y: b.minY, w: b.w, h: b.h }
                            : x
                        ),
                      }));
                    }}
                    className="rounded border border-white/10 bg-[#252a38] py-1.5 text-[11px] text-slate-200"
                  >
                    Simplificar 90°
                  </button>
                </div>

                {getPanelPoints(selectedPanel).length > 3 && (
                  <button
                    onClick={() => {
                      const pts = getPanelPoints(selectedPanel);
                      if (pts.length <= 3) return;
                      pushMangaSnapshot();
                      const nextPts = pts.slice(0, -1);
                      const nb = getPanelBounds(nextPts);
                      setPage((p) => ({
                        ...p,
                        panels: p.panels.map((x) =>
                          x.id === selectedPanel.id
                            ? { ...x, points: nextPts, x: nb.minX, y: nb.minY, w: nb.w, h: nb.h }
                            : x
                        ),
                      }));
                      notify('Último vértice removido!');
                    }}
                    className="w-full rounded border border-white/10 bg-[#252a38] py-1 text-[11px] text-amber-200 hover:border-amber-400/50"
                  >
                    Remover Último Vértice ({getPanelPoints(selectedPanel).length} → {getPanelPoints(selectedPanel).length - 1})
                  </button>
                )}

                <div className="grid grid-cols-3 gap-1">
                  <button
                    onClick={() => splitSelectedPanel('h')}
                    className="flex items-center justify-center gap-1 rounded border border-white/10 bg-[#252a38] py-1.5 text-[11px] text-white hover:border-[#4f8ff7]"
                  >
                    <Scissors className="h-3 w-3" /> Horiz.
                  </button>
                  <button
                    onClick={() => splitSelectedPanel('v')}
                    className="flex items-center justify-center gap-1 rounded border border-white/10 bg-[#252a38] py-1.5 text-[11px] text-white hover:border-[#4f8ff7]"
                  >
                    <Scissors className="h-3 w-3" /> Vert.
                  </button>
                  <button
                    onClick={() => splitSelectedPanel('diag')}
                    className="flex items-center justify-center gap-1 rounded border border-white/10 bg-[#252a38] py-1.5 text-[11px] text-[#38bdf8] hover:border-[#4f8ff7]"
                  >
                    <Scissors className="h-3 w-3" /> Diag.
                  </button>
                </div>

                {/* Z-order & Vertex Add/Remove */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => movePanelOrder(selectedPanel.id, 'front')}
                    className="flex items-center justify-center gap-1 rounded border border-white/10 bg-[#252a38] py-1 text-[11px] text-slate-200"
                  >
                    <ArrowUpToLine className="h-3 w-3" /> P/ Frente
                  </button>
                  <button
                    onClick={() => movePanelOrder(selectedPanel.id, 'back')}
                    className="flex items-center justify-center gap-1 rounded border border-white/10 bg-[#252a38] py-1 text-[11px] text-slate-200"
                  >
                    <ArrowDownToLine className="h-3 w-3" /> P/ Trás
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Espessura da Borda (0 = Sangria)</span>
                    <span className="font-mono-num text-[#38bdf8]">{selectedPanel.borderWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={0.5}
                    value={selectedPanel.borderWidth}
                    onChange={(e) => {
                      const bw = Number(e.target.value);
                      setPage((p) => ({
                        ...p,
                        panels: p.panels.map((x) =>
                          x.id === selectedPanel.id ? { ...x, borderWidth: bw } : x
                        ),
                      }));
                    }}
                    className="w-full accent-[#4f8ff7]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Retícula (Screentone)</label>
                  <select
                    value={selectedPanel.screentone}
                    onChange={(e) => {
                      const st = e.target.value as ScreentoneType;
                      setPage((p) => ({
                        ...p,
                        panels: p.panels.map((x) =>
                          x.id === selectedPanel.id ? { ...x, screentone: st } : x
                        ),
                      }));
                    }}
                    className="w-full rounded border border-white/15 bg-[#12141a] px-2 py-1.5 text-xs text-white"
                  >
                    <option value="none">Nenhuma (Branco)</option>
                    <option value="dots_light">Retícula Pontos Leve (10%)</option>
                    <option value="dots_med">Retícula Pontos Média (30%)</option>
                    <option value="dots_heavy">Retícula Pontos Escura (55%)</option>
                    <option value="lines_speed">Linhas de Velocidade</option>
                    <option value="crosshatch">Hachura Cruzada</option>
                  </select>
                </div>

                {/* Panel Artwork Import & Effortless Sizing */}
                <div className="border-t border-white/10 pt-2.5 space-y-2">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2a3040] py-2 text-xs font-medium text-white hover:bg-[#353d52]"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-[#38bdf8]" />
                    Importar Arte no Quadro
                  </button>

                  {selectedPanel.artwork && (
                    <>
                      <button
                        onClick={() => {
                          setTool('select');
                          setArtMoveMode((m) => !m);
                        }}
                        className={`flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium ${
                          artMoveMode
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-[#252a38] text-slate-200'
                        }`}
                      >
                        <Hand className="h-3.5 w-3.5" />
                        {artMoveMode ? 'Arrastando Arte Interna (Ativo)' : 'Ativar: Arrastar Arte Interna'}
                      </button>

                      <div className="grid grid-cols-3 gap-1">
                        <button
                          onClick={() => {
                            pushMangaSnapshot();
                            const b = getPanelBounds(getPanelPoints(selectedPanel));
                            computeCoverScale(selectedPanel.artwork!.src, b.w * pageW, b.h * pageH, (sc) => {
                              setPage((p) => ({
                                ...p,
                                panels: p.panels.map((x) =>
                                  x.id === selectedPanel.id && x.artwork
                                    ? { ...x, artwork: { ...x.artwork, scale: sc, x: 0, y: 0, rotation: 0 } }
                                    : x
                                ),
                              }));
                            });
                          }}
                          className="rounded border border-[#4f8ff7]/40 bg-[#4f8ff7]/15 py-1 text-[10px] font-medium text-[#7fb2ff]"
                          title="Cobre 100% do quadro sem bordas brancas"
                        >
                          Preencher (Cover)
                        </button>
                        <button
                          onClick={() => {
                            pushMangaSnapshot();
                            setPage((p) => ({
                              ...p,
                              panels: p.panels.map((x) =>
                                x.id === selectedPanel.id && x.artwork
                                  ? { ...x, artwork: { ...x.artwork, scale: 1, x: 0, y: 0, rotation: 0 } }
                                  : x
                              ),
                            }));
                          }}
                          className="rounded border border-white/10 bg-[#252a38] py-1 text-[10px] text-slate-200"
                        >
                          Ajustar (Fit)
                        </button>
                        <button
                          onClick={() => {
                            pushMangaSnapshot();
                            setPage((p) => ({
                              ...p,
                              backgroundArt: { ...selectedPanel.artwork! },
                            }));
                            notify('Arte enviada para o Fundo da Folha Inteira!');
                          }}
                          className="rounded border border-white/10 bg-[#252a38] py-1 text-[10px] text-slate-200"
                          title="Usa esta imagem ocupando a folha de mangá inteira atrás dos quadros"
                        >
                          Fundo Folha
                        </button>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs text-slate-300 mb-1">
                          <span>Zoom da Arte</span>
                          <span className="font-mono-num text-[#38bdf8]">
                            {Math.round(selectedPanel.artwork.scale * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={400}
                          value={Math.round(selectedPanel.artwork.scale * 100)}
                          onChange={(e) => {
                            const sc = Number(e.target.value) / 100;
                            setPage((p) => ({
                              ...p,
                              panels: p.panels.map((x) =>
                                x.id === selectedPanel.id && x.artwork
                                  ? { ...x, artwork: { ...x.artwork, scale: sc } }
                                  : x
                              ),
                            }));
                          }}
                          className="w-full accent-[#4f8ff7]"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-xs text-slate-300 mb-1">
                          <span>Rotação</span>
                          <span className="font-mono-num text-[#38bdf8]">
                            {selectedPanel.artwork.rotation}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={selectedPanel.artwork.rotation}
                          onChange={(e) => {
                            const rot = Number(e.target.value);
                            setPage((p) => ({
                              ...p,
                              panels: p.panels.map((x) =>
                                x.id === selectedPanel.id && x.artwork
                                  ? { ...x, artwork: { ...x.artwork, rotation: rot } }
                                  : x
                              ),
                            }));
                          }}
                          className="w-full accent-[#4f8ff7]"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            pushMangaSnapshot();
                            setPage((p) => ({
                              ...p,
                              panels: p.panels.map((x) =>
                                x.id === selectedPanel.id && x.artwork
                                  ? { ...x, artwork: { ...x.artwork, flipped: !x.artwork.flipped } }
                                  : x
                              ),
                            }));
                          }}
                          className="flex-1 flex items-center justify-center gap-1 rounded border border-white/15 bg-[#252a38] py-1 text-[11px] text-white hover:border-[#4f8ff7]"
                        >
                          <FlipHorizontal2 className="h-3.5 w-3.5" /> Espelhar X
                        </button>
                        {onSendPanelArtTo2D && (
                          <button
                            onClick={() => onSendPanelArtTo2D(selectedPanel.artwork!.src)}
                            className="flex-1 flex items-center justify-center gap-1 rounded border border-[#38bdf8]/40 bg-[#4f8ff7]/15 py-1 text-[11px] font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/25"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Editar no 2D
                          </button>
                        )}
                      </div>
                      <button
                        onClick={() => {
                          pushMangaSnapshot();
                          setPage((p) => ({
                            ...p,
                            panels: p.panels.map((x) =>
                              x.id === selectedPanel.id ? { ...x, artwork: undefined } : x
                            ),
                          }));
                        }}
                        className="w-full rounded border border-white/10 py-1.5 text-xs text-slate-300 hover:text-red-300"
                      >
                        Remover Arte do Quadro
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Clique em um quadro na página para distorcer seus cantos, dar duplo clique nas bordas ou usar a Faca Livre.
              </p>
            )}

            {/* Panel Gutter Spacing Control */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex justify-between text-xs text-slate-200">
                <span className="font-semibold">Espaço das Canaletas (Faca / Corte)</span>
                <span className="font-mono-num text-[#38bdf8]">{page.gutterMm ?? 4}mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={14}
                step={0.5}
                value={page.gutterMm ?? 4}
                onChange={(e) => setPage((p) => ({ ...p, gutterMm: Number(e.target.value) }))}
                className="w-full accent-[#4f8ff7]"
              />
              <div className="grid grid-cols-4 gap-1">
                {[
                  [0, '0mm'],
                  [2, 'Fino 2mm'],
                  [4, 'Padrão 4mm'],
                  [8, 'Largo 8mm'],
                ].map(([val, lbl]) => (
                  <button
                    key={String(val)}
                    onClick={() => setPage((p) => ({ ...p, gutterMm: Number(val) }))}
                    className={`rounded border py-1 text-[10px] ${
                      (page.gutterMm ?? 4) === Number(val)
                        ? 'border-[#4f8ff7] bg-[#4f8ff7]/20 text-white'
                        : 'border-white/10 bg-[#1e222d] text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {inspectorTab === 'draw' && (
          <div className="space-y-3.5">
            <BrushPreviewPad
              settings={brush}
              onChangeCurve={(curve) => setBrush((b) => ({ ...b, pressureCurve: curve }))}
            />

            <ColorPickerPanel
              color={brush.color}
              onChange={(hex) => setBrush((b) => ({ ...b, color: hex }))}
              compact
            />

            {/* Prender Arte no Quadro Toggle */}
            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#38bdf8]/35 bg-[#4f8ff7]/10 px-2.5 py-2 text-xs text-white cursor-pointer">
              <div>
                <div className="font-semibold text-[#7fb2ff]">Prender Arte no Quadro</div>
                <div className="text-[10px] text-slate-300">Nada vaza para fora do quadro selecionado</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(page.clipToPanel)}
                onChange={(e) => setPage((p) => ({ ...p, clipToPanel: e.target.checked }))}
                className="h-4 w-4 accent-[#38bdf8]"
              />
            </label>

            {/* Full 13-Brush Palette */}
            <div className="space-y-1.5 border-t border-white/10 pt-2.5">
              <div className="text-xs font-semibold text-slate-300">Pincéis Naturais, Carvão & Esfuminho</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(BRUSH_PRESETS) as BrushPresetId[]).map((pid) => {
                  const info = BRUSH_PRESETS[pid];
                  return (
                    <button
                      key={pid}
                      onClick={() => selectBrushTool(pid)}
                      className={`rounded-lg border px-2 py-1.5 text-left text-[11px] transition-colors ${
                        tool === pid && !brush.customBrushId
                          ? 'border-[#4f8ff7] bg-[#4f8ff7]/20 text-white font-medium'
                          : 'border-white/10 bg-[#1e222d] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {info.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Imported Krita (.kpp / .bundle) / GIMP (.gbr) / Photoshop (.abr) / PNG Brushes */}
            {/* Imported + Captured Brushes & Screentones */}
            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-emerald-300">
                  Pincéis & Retículas ({customBrushes.length})
                </span>
                <button
                  onClick={() => brushImportInputRef.current?.click()}
                  className="flex items-center gap-1 rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-1 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/30"
                >
                  <Upload className="h-3 w-3" /> Importar Krita/ABR
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => captureActiveLayerAsCustomBrush('brush')}
                  className="rounded border border-[#38bdf8]/40 bg-[#4f8ff7]/15 py-1.5 px-2 text-[10px] font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/25"
                  title="Transforma o desenho da camada ativa em pincel salvo na memória"
                >
                  + Traço → Pincel
                </button>
                <button
                  onClick={() => captureActiveLayerAsCustomBrush('screentone')}
                  className="rounded border border-emerald-400/40 bg-emerald-500/15 py-1.5 px-2 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                  title="Captura padrão/textura contínua como retícula para usar no pincel e no vetor"
                >
                  + Capturar Retícula
                </button>
              </div>
              {customBrushes.length > 0 ? (
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {customBrushes.map((cb) => (
                    <div
                      key={cb.id}
                      onClick={() => selectCustomBrushTip(cb)}
                      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 cursor-pointer text-[11px] ${
                        brush.customBrushId === cb.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-white'
                          : 'border-white/10 bg-[#1e222d] text-slate-300'
                      }`}
                    >
                      <img src={cb.tipDataUrl} alt={cb.name} className="h-5 w-5 rounded bg-black/50 object-contain shrink-0" />
                      <span className="truncate flex-1">
                        {cb.category === 'screentone' ? '▤ ' : ''}
                        {cb.name}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = customBrushes.filter((x) => x.id !== cb.id);
                          saveStoredCustomBrushes(next);
                          registerCustomBrushes(next);
                          setCustomBrushes(next);
                          if (brush.customBrushId === cb.id) {
                            setBrush((b) => ({ ...b, customBrushId: undefined }));
                          }
                        }}
                        className="text-slate-500 hover:text-red-300"
                        title="Remover pincel"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[10px] text-slate-400">
                  Capture qualquer traço/retícula da camada ou importe arquivos .kpp, .bundle, .gbr, .abr e .png.
                </p>
              )}
            </div>

            {/* Editable Vector Strokes with Customizable Brush Texture */}
            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <div className="text-xs font-semibold text-[#38bdf8]">Vetores Livres & Textura</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  ['vector_pencil', 'Vetor Texturizado'],
                  ['vector_ink', 'Nanquim Vetor'],
                  ['vector_edit', 'Editar Nós'],
                  ['vector_move', 'Mover Traço'],
                ].map(([vid, lbl]) => (
                  <button
                    key={vid}
                    onClick={() => setTool(vid as MangaTool)}
                    className={`rounded border py-1.5 text-[11px] ${
                      tool === vid
                        ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-white'
                        : 'border-white/10 bg-[#1e222d] text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-300">Textura do Vetor:</span>
                <select
                  value={vectorPreset}
                  onChange={(e) => setVectorPreset(e.target.value as BrushPresetId)}
                  className="flex-1 rounded border border-white/15 bg-[#12141a] px-2 py-1 text-[11px] text-white"
                >
                  <option value="pencil_hb">Lápis HB Realista</option>
                  <option value="pencil_2b">Lápis 2B Grafite</option>
                  <option value="pencil_4b">Lápis 4B Largo</option>
                  <option value="charcoal">Carvão Krita</option>
                  <option value="chalk">Pastel / Giz</option>
                  <option value="sumi">Pincel Sumi-e</option>
                  <option value="marker">Marcador</option>
                  <option value="gpen">Nanquim G-Pen</option>
                  <option value="fineliner">Nanquim Ponta Fina</option>
                </select>
              </div>
              <label className="flex items-center justify-between gap-2 text-[11px] text-sky-200 cursor-pointer">
                <span>Herdar pincel Krita/ABR selecionado</span>
                <input
                  type="checkbox"
                  checked={vectorInheritCustom}
                  onChange={(e) => setVectorInheritCustom(e.target.checked)}
                  className="accent-[#38bdf8]"
                />
              </label>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>{(page.vectors || []).length} traço(s) vetor</span>
                <button
                  onClick={rasterizeVectors}
                  disabled={!(page.vectors || []).length}
                  className="rounded bg-[#252b3b] px-2 py-1 text-white disabled:opacity-40"
                >
                  Converter p/ Camada
                </button>
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-2.5 border-t border-white/10 pt-2.5">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>{tool === 'eraser' ? 'Tamanho Borracha' : 'Tamanho do Pincel'}</span>
                  <span className="font-mono-num text-[#38bdf8]">
                    {tool === 'eraser' ? brush.eraserSize : brush.size}px
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={tool === 'eraser' ? 80 : 60}
                  value={tool === 'eraser' ? brush.eraserSize : brush.size}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setBrush((b) => (tool === 'eraser' ? { ...b, eraserSize: v } : { ...b, size: v }));
                  }}
                  className="w-full accent-[#4f8ff7]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Opacidade</span>
                  <span className="font-mono-num text-[#38bdf8]">{Math.round(brush.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={Math.round(brush.opacity * 100)}
                  onChange={(e) => setBrush((b) => ({ ...b, opacity: Number(e.target.value) / 100 }))}
                  className="w-full accent-[#4f8ff7]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Textura / Grão do Papel</span>
                  <span className="font-mono-num text-[#38bdf8]">{brush.grain}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={brush.grain}
                  onChange={(e) => setBrush((b) => ({ ...b, grain: Number(e.target.value) }))}
                  className="w-full accent-[#4f8ff7]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Estabilizador</span>
                  <span className="font-mono-num text-[#38bdf8]">{brush.smoothing}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={92}
                  value={brush.smoothing}
                  onChange={(e) => setBrush((b) => ({ ...b, smoothing: Number(e.target.value) }))}
                  className="w-full accent-[#4f8ff7]"
                />
              </div>

              {/* Manual Brush Fine-Tuning (Krita imports + native brushes) */}
              <div className="rounded-lg border border-white/10 bg-[#151820] p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => setShowManualBrushTuning((s) => !s)}
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300 hover:text-white"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    {showManualBrushTuning ? 'Ocultar Ajuste Manual (Krita/Ponta)' : 'Ajuste Manual do Pincel / Krita'}
                  </button>
                  <button
                    onClick={() =>
                      setBrush((b) => ({
                        ...b,
                        spacingOverride: undefined,
                        hardnessOverride: undefined,
                        taperStrength: undefined,
                        minSizeRatio: undefined,
                        tipSharpness: 45,
                        scatterOverride: undefined,
                        jitterAngleOverride: undefined,
                        followStrokeOverride: undefined,
                      }))
                    }
                    className="text-[10px] text-slate-400 hover:text-white"
                  >
                    Resetar
                  </button>
                </div>
                {showManualBrushTuning && (
                  <div className="space-y-2 pt-1 text-[11px] text-slate-300">
                    <div>
                      <div className="flex justify-between">
                        <span>Afunilamento (Ponta Fina)</span>
                        <span className="font-mono-num text-[#38bdf8]">
                          {brush.taperStrength ?? (BRUSH_PRESETS[brush.preset]?.taperEnds ? 80 : 0)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={brush.taperStrength ?? (BRUSH_PRESETS[brush.preset]?.taperEnds ? 80 : 0)}
                        onChange={(e) => setBrush((b) => ({ ...b, taperStrength: Number(e.target.value) }))}
                        className="w-full accent-[#4f8ff7]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Ponta Agulha (Afinamento Fino)</span>
                        <span className="font-mono-num text-[#38bdf8]">{brush.tipSharpness ?? 45}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={brush.tipSharpness ?? 45}
                        onChange={(e) => setBrush((b) => ({ ...b, tipSharpness: Number(e.target.value) }))}
                        className="w-full accent-[#4f8ff7]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Ponta Mínima (até 0.5%)</span>
                        <span className="font-mono-num text-[#38bdf8]">
                          {((brush.minSizeRatio ?? 0.04) * 100).toFixed(1)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={100}
                        step={0.5}
                        value={Number(((brush.minSizeRatio ?? 0.04) * 100).toFixed(1))}
                        onChange={(e) => setBrush((b) => ({ ...b, minSizeRatio: Number(e.target.value) / 100 }))}
                        className="w-full accent-[#4f8ff7]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Espaçamento</span>
                        <span className="font-mono-num text-[#38bdf8]">
                          {Math.round((brush.spacingOverride ?? BRUSH_PRESETS[brush.preset]?.spacing ?? 0.05) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={40}
                        value={Math.round((brush.spacingOverride ?? BRUSH_PRESETS[brush.preset]?.spacing ?? 0.05) * 100)}
                        onChange={(e) => setBrush((b) => ({ ...b, spacingOverride: Number(e.target.value) / 100 }))}
                        className="w-full accent-[#4f8ff7]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Dureza / Nitidez da Ponta</span>
                        <span className="font-mono-num text-[#38bdf8]">
                          {Math.round((brush.hardnessOverride ?? BRUSH_PRESETS[brush.preset]?.hardness ?? 0.7) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        value={Math.round((brush.hardnessOverride ?? BRUSH_PRESETS[brush.preset]?.hardness ?? 0.7) * 100)}
                        onChange={(e) => setBrush((b) => ({ ...b, hardnessOverride: Number(e.target.value) / 100 }))}
                        className="w-full accent-[#4f8ff7]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Espalhamento (Dispersão)</span>
                        <span className="font-mono-num text-[#38bdf8]">
                          {Math.round((brush.scatterOverride ?? 0) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round((brush.scatterOverride ?? 0) * 100)}
                        onChange={(e) => setBrush((b) => ({ ...b, scatterOverride: Number(e.target.value) / 100 }))}
                        className="w-full accent-[#4f8ff7]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Aleatoriedade de Ângulo</span>
                        <span className="font-mono-num text-[#38bdf8]">
                          {Math.round(((brush.jitterAngleOverride ?? 0) * 180) / Math.PI)}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={180}
                        value={Math.round(((brush.jitterAngleOverride ?? 0) * 180) / Math.PI)}
                        onChange={(e) =>
                          setBrush((b) => ({ ...b, jitterAngleOverride: (Number(e.target.value) * Math.PI) / 180 }))
                        }
                        className="w-full accent-[#4f8ff7]"
                      />
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer pt-0.5">
                      <input
                        type="checkbox"
                        checked={brush.followStrokeOverride ?? true}
                        onChange={(e) => setBrush((b) => ({ ...b, followStrokeOverride: e.target.checked }))}
                        className="accent-[#4f8ff7]"
                      />
                      Ponta gira seguindo a direção do traço
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* Perspective + Locked Level Ruler + Free Parallel Direction Ruler */}
            <div className="space-y-2.5 border-t border-white/10 pt-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5 text-[#38bdf8]" /> Réguas & Perspectiva
                </span>
                <button
                  onClick={() => setPerspGuide((pg) => ({ ...pg, enabled: !pg.enabled }))}
                  className={`rounded px-2 py-0.5 text-[10px] ${
                    perspGuide.enabled ? 'bg-[#4f8ff7] text-white' : 'bg-[#1e222d] text-slate-400'
                  }`}
                >
                  Persp: {perspGuide.enabled ? 'Ativa' : 'Off'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['off', '1pt', '2pt', '3pt'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() =>
                      setPerspGuide((pg) => ({ ...pg, mode: m, enabled: m !== 'off' }))
                    }
                    className={`rounded border py-1 text-[10px] ${
                      perspGuide.mode === m && perspGuide.enabled
                        ? 'border-[#4f8ff7] bg-[#4f8ff7]/20 text-white'
                        : 'border-white/10 bg-[#1e222d] text-slate-300'
                    }`}
                  >
                    {m === 'off' ? 'Off' : m.toUpperCase()}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => setPerspGuide((pg) => ({ ...pg, snapToGuide: !pg.snapToGuide }))}
                  className={`rounded border py-1 text-[10px] ${
                    perspGuide.snapToGuide
                      ? 'border-[#38bdf8] bg-[#4f8ff7]/15 text-[#7fb2ff]'
                      : 'border-white/10 bg-[#1e222d] text-slate-300'
                  }`}
                >
                  Imã Linha (L): {perspGuide.snapToGuide ? 'Sim' : 'Não'}
                </button>
                <button
                  onClick={() => setPerspGuide((pg) => ({ ...pg, showRuleOfThirds: !pg.showRuleOfThirds }))}
                  className={`rounded border py-1 text-[10px] ${
                    perspGuide.showRuleOfThirds
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-[#1e222d] text-slate-300'
                  }`}
                >
                  Regra dos Terços
                </button>
              </div>

              {/* Strictly Locked Level Ruler (0° / 90°) */}
              <div className="rounded-lg border border-white/10 bg-[#1e222d] p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-rose-300">Régua de Nível Travada (0° / 90°)</span>
                  <button
                    onClick={() =>
                      setPerspGuide((pg) => ({
                        ...pg,
                        levelRule: { enabled: !pg.levelRule?.enabled, axis: pg.levelRule?.axis || 'h' },
                        parallelRule: !pg.levelRule?.enabled ? { ...pg.parallelRule!, enabled: false } : pg.parallelRule,
                      }))
                    }
                    className={`rounded px-2 py-0.5 text-[10px] ${
                      perspGuide.levelRule?.enabled ? 'bg-rose-500 text-white' : 'bg-[#12141a] text-slate-400'
                    }`}
                  >
                    {perspGuide.levelRule?.enabled ? 'Ligada' : 'Desligada'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() =>
                      setPerspGuide((pg) => ({
                        ...pg,
                        levelRule: { enabled: true, axis: 'h' },
                        parallelRule: { enabled: false, angleDeg: pg.parallelRule?.angleDeg ?? -35 },
                      }))
                    }
                    className={`rounded border py-1 text-[10px] ${
                      perspGuide.levelRule?.enabled && perspGuide.levelRule.axis === 'h'
                        ? 'border-rose-400 bg-rose-500/25 text-white'
                        : 'border-white/10 bg-[#12141a] text-slate-300'
                    }`}
                  >
                    Horizontal Fixa (0°)
                  </button>
                  <button
                    onClick={() =>
                      setPerspGuide((pg) => ({
                        ...pg,
                        levelRule: { enabled: true, axis: 'v' },
                        parallelRule: { enabled: false, angleDeg: pg.parallelRule?.angleDeg ?? -35 },
                      }))
                    }
                    className={`rounded border py-1 text-[10px] ${
                      perspGuide.levelRule?.enabled && perspGuide.levelRule.axis === 'v'
                        ? 'border-rose-400 bg-rose-500/25 text-white'
                        : 'border-white/10 bg-[#12141a] text-slate-300'
                    }`}
                  >
                    Vertical Fixa (90°)
                  </button>
                </div>
              </div>

              {/* Free Parallel Direction Ruler */}
              <div className="rounded-lg border border-white/10 bg-[#1e222d] p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-emerald-300">Régua Paralela Livre</span>
                  <button
                    onClick={() =>
                      setPerspGuide((pg) => ({
                        ...pg,
                        parallelRule: {
                          enabled: !pg.parallelRule?.enabled,
                          angleDeg: pg.parallelRule?.angleDeg ?? -35,
                        },
                        levelRule: !pg.parallelRule?.enabled ? { ...pg.levelRule!, enabled: false } : pg.levelRule,
                      }))
                    }
                    className={`rounded px-2 py-0.5 text-[10px] ${
                      perspGuide.parallelRule?.enabled ? 'bg-emerald-500 text-slate-950 font-semibold' : 'bg-[#12141a] text-slate-400'
                    }`}
                  >
                    {perspGuide.parallelRule?.enabled ? 'Ligada' : 'Desligada'}
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-300">
                  <span>Inclinação Paralela</span>
                  <span className="font-mono-num text-emerald-300">{perspGuide.parallelRule?.angleDeg ?? -35}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={perspGuide.parallelRule?.angleDeg ?? -35}
                  onChange={(e) =>
                    setPerspGuide((pg) => ({
                      ...pg,
                      parallelRule: { enabled: true, angleDeg: Number(e.target.value) },
                      levelRule: { enabled: false, axis: pg.levelRule?.axis ?? 'h' },
                    }))
                  }
                  className="w-full accent-emerald-400"
                />
                <div className="grid grid-cols-4 gap-1">
                  {[-45, -30, 30, 45].map((ang) => (
                    <button
                      key={ang}
                      onClick={() =>
                        setPerspGuide((pg) => ({
                          ...pg,
                          parallelRule: { enabled: true, angleDeg: ang },
                          levelRule: { enabled: false, axis: pg.levelRule?.axis ?? 'h' },
                        }))
                      }
                      className="rounded border border-white/10 bg-[#12141a] py-0.5 text-[10px] text-slate-200 hover:border-emerald-400"
                    >
                      {ang}°
                    </button>
                  ))}
                </div>
              </div>

              {/* Static Non-Snapping Dashed Visual Level aligned to Sheet */}
              <div className="rounded-lg border border-orange-400/35 bg-orange-500/10 p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-orange-200">Tracejadinho Nível Visual</span>
                  <button
                    onClick={() =>
                      setPerspGuide((pg) => ({
                        ...pg,
                        visualLevel: {
                          enabled: !pg.visualLevel?.enabled,
                          x: pg.visualLevel?.x ?? 0.5,
                          y: pg.visualLevel?.y ?? 0.5,
                          angleDeg: pg.visualLevel?.angleDeg ?? 0,
                        },
                      }))
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      perspGuide.visualLevel?.enabled ? 'bg-orange-500 text-slate-950' : 'bg-[#12141a] text-slate-400'
                    }`}
                  >
                    {perspGuide.visualLevel?.enabled ? 'Ligado' : 'Desligado'}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  Linha tracejada livre que não trava o pincel. Fica alinhada à folha mesmo se você girar a página.
                </p>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() =>
                      setPerspGuide((pg) => ({
                        ...pg,
                        visualLevel: {
                          enabled: true,
                          x: pg.visualLevel?.x ?? 0.5,
                          y: pg.visualLevel?.y ?? 0.5,
                          angleDeg: 0,
                        },
                      }))
                    }
                    className={`rounded border py-1 text-[10px] ${
                      perspGuide.visualLevel?.enabled && (perspGuide.visualLevel.angleDeg ?? 0) === 0
                        ? 'border-orange-400 bg-orange-500/25 text-white'
                        : 'border-white/10 bg-[#12141a] text-slate-300'
                    }`}
                  >
                    Horizontal da Folha (0°)
                  </button>
                  <button
                    onClick={() =>
                      setPerspGuide((pg) => ({
                        ...pg,
                        visualLevel: {
                          enabled: true,
                          x: pg.visualLevel?.x ?? 0.5,
                          y: pg.visualLevel?.y ?? 0.5,
                          angleDeg: 90,
                        },
                      }))
                    }
                    className={`rounded border py-1 text-[10px] ${
                      perspGuide.visualLevel?.enabled && (perspGuide.visualLevel.angleDeg ?? 0) === 90
                        ? 'border-orange-400 bg-orange-500/25 text-white'
                        : 'border-white/10 bg-[#12141a] text-slate-300'
                    }`}
                  >
                    Vertical da Folha (90°)
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-300">
                  <span>Inclinação do Tracejado</span>
                  <span className="font-mono-num text-orange-300">{perspGuide.visualLevel?.angleDeg ?? 0}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={perspGuide.visualLevel?.angleDeg ?? 0}
                  onChange={(e) =>
                    setPerspGuide((pg) => ({
                      ...pg,
                      visualLevel: {
                        enabled: true,
                        x: pg.visualLevel?.x ?? 0.5,
                        y: pg.visualLevel?.y ?? 0.5,
                        angleDeg: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-orange-400"
                />
                <div className="grid grid-cols-4 gap-1">
                  {[-45, -30, 30, 45].map((ang) => (
                    <button
                      key={ang}
                      onClick={() =>
                        setPerspGuide((pg) => ({
                          ...pg,
                          visualLevel: {
                            enabled: true,
                            x: pg.visualLevel?.x ?? 0.5,
                            y: pg.visualLevel?.y ?? 0.5,
                            angleDeg: ang,
                          },
                        }))
                      }
                      className="rounded border border-white/10 bg-[#12141a] py-0.5 text-[10px] text-slate-200 hover:border-orange-400"
                    >
                      {ang}°
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                pushMangaSnapshot();
                const buf = getLayerCanvas(activeMangaLayerId);
                buf.getContext('2d')?.clearRect(0, 0, pageW, pageH);
                compositeFreehandLayers();
                setPage((p) => ({ ...p, vectors: [] }));
                notify(`Camada "${activeMangaLayer.name}" e vetores limpos.`);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#232734] py-2 text-xs text-slate-200 hover:bg-red-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" /> Limpar Camada Ativa
            </button>
          </div>
        )}

        {inspectorTab === 'layers' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Camadas da Folha ({mangaLayers.length})</span>
              <button
                onClick={addMangaLayer}
                className="flex items-center gap-1 rounded-md bg-[#4f8ff7] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#3b7be3]"
              >
                <Plus className="h-3.5 w-3.5" /> Nova
              </button>
            </div>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#38bdf8]/35 bg-[#4f8ff7]/10 px-2.5 py-2 text-xs text-white cursor-pointer">
              <div>
                <div className="font-semibold text-[#7fb2ff]">Prender Arte no Quadro</div>
                <div className="text-[10px] text-slate-300">Recorta o traço dentro do quadro selecionado</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(page.clipToPanel)}
                onChange={(e) => setPage((p) => ({ ...p, clipToPanel: e.target.checked }))}
                className="h-4 w-4 accent-[#38bdf8]"
              />
            </label>

            <div className="space-y-1.5">
              {[...mangaLayers].reverse().map((ly) => {
                const realIdx = mangaLayers.findIndex((x) => x.id === ly.id);
                const isSel = ly.id === activeMangaLayerId;
                return (
                  <div
                    key={ly.id}
                    onClick={() => setPage((p) => ({ ...p, activeLayerId: ly.id }))}
                    className={`flex items-center gap-2 rounded-lg border p-2 cursor-pointer transition-colors ${
                      isSel
                        ? 'border-[#4f8ff7] bg-[#4f8ff7]/15'
                        : 'border-white/10 bg-[#1e222d] hover:border-white/20'
                    }`}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setPage((p) => ({
                          ...p,
                          layers: mangaLayers.map((x) => (x.id === ly.id ? { ...x, visible: !x.visible } : x)),
                        }));
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-white/10"
                    >
                      {ly.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-slate-500" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-white">
                        {ly.name} {ly.alphaLock && <span className="text-[9px] text-[#38bdf8]">· α</span>}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono-num">
                        {Math.round(ly.opacity * 100)}% · {ly.blendMode === 'multiply' ? 'Multiply' : 'Normal'}
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setPage((p) => ({
                          ...p,
                          layers: mangaLayers.map((x) => (x.id === ly.id ? { ...x, alphaLock: !x.alphaLock } : x)),
                        }));
                      }}
                      title="Bloqueio Alfa (pinta só dentro do desenho existente)"
                      className={`flex h-7 w-7 items-center justify-center rounded hover:bg-white/10 ${
                        ly.alphaLock ? 'text-[#38bdf8]' : 'text-slate-400 opacity-65'
                      }`}
                    >
                      <Droplet className="h-3.5 w-3.5" />
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setPage((p) => ({
                          ...p,
                          layers: mangaLayers.map((x) => (x.id === ly.id ? { ...x, locked: !x.locked } : x)),
                        }));
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-white/10"
                    >
                      {ly.locked ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5 opacity-60" />}
                    </button>

                    {mangaLayers.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteMangaLayer(ly.id);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {activeMangaLayer && (
              <div className="space-y-3 border-t border-white/10 pt-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Opacidade ({activeMangaLayer.name})</span>
                    <span className="font-mono-num text-[#38bdf8]">{Math.round(activeMangaLayer.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(activeMangaLayer.opacity * 100)}
                    onChange={(e) => {
                      const val = Number(e.target.value) / 100;
                      setPage((p) => ({
                        ...p,
                        layers: mangaLayers.map((x) =>
                          x.id === activeMangaLayer.id ? { ...x, opacity: val } : x
                        ),
                      }));
                    }}
                    className="w-full accent-[#4f8ff7]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-300">Mesclagem</span>
                  <select
                    value={activeMangaLayer.blendMode}
                    onChange={(e) => {
                      const bm = e.target.value as 'source-over' | 'multiply';
                      setPage((p) => ({
                        ...p,
                        layers: mangaLayers.map((x) =>
                          x.id === activeMangaLayer.id ? { ...x, blendMode: bm } : x
                        ),
                      }));
                    }}
                    className="rounded border border-white/15 bg-[#12141a] px-2 py-1 text-xs text-white"
                  >
                    <option value="source-over">Normal</option>
                    <option value="multiply">Multiply (Sombra/Retícula)</option>
                  </select>
                </div>

                <div className="flex gap-1.5">
                  <button
                    onClick={() => mergeMangaLayerDown(mangaLayers.findIndex((l) => l.id === activeMangaLayerId))}
                    disabled={mangaLayers.findIndex((l) => l.id === activeMangaLayerId) <= 0}
                    className="flex-1 rounded-lg border border-white/15 bg-[#232734] py-1.5 text-xs text-white disabled:opacity-40"
                  >
                    Mesclar Abaixo
                  </button>
                  <button
                    onClick={() => {
                      pushMangaSnapshot();
                      getLayerCanvas(activeMangaLayerId).getContext('2d')!.clearRect(0, 0, pageW, pageH);
                      compositeFreehandLayers();
                    }}
                    className="flex-1 rounded-lg border border-white/15 bg-[#232734] py-1.5 text-xs text-white hover:bg-red-500/20"
                  >
                    Limpar Camada
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {inspectorTab === 'bubble' && (
          <div className="space-y-3">
            <div className="text-xs font-semibold text-slate-200">Texto Livre & Balões</div>
            <button
              onClick={() => addBubble('text_only')}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#38bdf8]/50 bg-[#4f8ff7]/20 py-2 text-xs font-semibold text-white hover:bg-[#4f8ff7]/30"
            >
              <Type className="h-3.5 w-3.5 text-[#38bdf8]" /> + Texto Livre (Sem Balão)
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button onClick={() => addBubble('speech')} className="rounded-lg border border-white/10 bg-[#1e222d] py-2 text-xs text-white hover:border-[#4f8ff7]">+ Fala Oval</button>
              <button onClick={() => addBubble('shout')} className="rounded-lg border border-white/10 bg-[#1e222d] py-2 text-xs text-white hover:border-[#4f8ff7]">+ Grito Espinho</button>
              <button onClick={() => addBubble('thought')} className="rounded-lg border border-white/10 bg-[#1e222d] py-2 text-xs text-white hover:border-[#4f8ff7]">+ Pensamento</button>
              <button onClick={() => addBubble('narration')} className="rounded-lg border border-white/10 bg-[#1e222d] py-2 text-xs text-white hover:border-[#4f8ff7]">+ Narração</button>
              <button onClick={() => addBubble('whisper')} className="col-span-2 rounded-lg border border-white/10 bg-[#1e222d] py-1.5 text-xs text-white hover:border-[#4f8ff7]">+ Sussurro Tracejado</button>
            </div>

            {selectedBubble && (
              <div className="space-y-3 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-white">Editar Texto / Balão</span>
                  <button
                    onClick={() => {
                      pushMangaSnapshot();
                      setPage((p) => ({
                        ...p,
                        bubbles: p.bubbles.filter((b) => b.id !== selectedBubble.id),
                      }));
                      setSelectedBubbleId(null);
                    }}
                    className="text-red-300 hover:text-red-200"
                  >
                    Excluir
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={selectedBubble.text}
                  onChange={(e) => {
                    const txt = e.target.value;
                    setPage((p) => ({
                      ...p,
                      bubbles: p.bubbles.map((b) =>
                        b.id === selectedBubble.id ? { ...b, text: txt } : b
                      ),
                    }));
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#12141a] p-2 text-xs text-white"
                />
                <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#1e222d] px-2.5 py-2 text-xs text-slate-200 cursor-pointer">
                  <span>Remover borda/balão (só texto)</span>
                  <input
                    type="checkbox"
                    checked={selectedBubble.type === 'text_only' || Boolean(selectedBubble.noOutline)}
                    onChange={(e) => {
                      const hide = e.target.checked;
                      setPage((p) => ({
                        ...p,
                        bubbles: p.bubbles.map((b) =>
                          b.id === selectedBubble.id ? { ...b, noOutline: hide } : b
                        ),
                      }));
                    }}
                    className="accent-[#38bdf8]"
                  />
                </label>
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Cor do Texto</span>
                  <input
                    type="color"
                    value={selectedBubble.textColor || '#111318'}
                    onChange={(e) => {
                      const tc = e.target.value;
                      setPage((p) => ({
                        ...p,
                        bubbles: p.bubbles.map((b) =>
                          b.id === selectedBubble.id ? { ...b, textColor: tc } : b
                        ),
                      }));
                    }}
                    className="h-7 w-12 cursor-pointer rounded border border-white/20 bg-transparent"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Fonte</span>
                    <span className="font-mono-num text-[#38bdf8]">{selectedBubble.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={48}
                    value={selectedBubble.fontSize}
                    onChange={(e) => {
                      const fs = Number(e.target.value);
                      setPage((p) => ({
                        ...p,
                        bubbles: p.bubbles.map((b) =>
                          b.id === selectedBubble.id ? { ...b, fontSize: fs } : b
                        ),
                      }));
                    }}
                    className="w-full accent-[#4f8ff7]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Inclinação / Giro</span>
                    <span className="font-mono-num text-[#38bdf8]">{selectedBubble.rot ?? 0}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={selectedBubble.rot ?? 0}
                    onChange={(e) => {
                      const rot = Number(e.target.value);
                      setPage((p) => ({
                        ...p,
                        bubbles: p.bubbles.map((b) =>
                          b.id === selectedBubble.id ? { ...b, rot } : b
                        ),
                      }));
                    }}
                    className="w-full accent-[#4f8ff7]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300">
                      <span>Largura</span>
                      <span className="font-mono-num">{Math.round(selectedBubble.w * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={65}
                      value={Math.round(selectedBubble.w * 100)}
                      onChange={(e) => {
                        const w = Number(e.target.value) / 100;
                        setPage((p) => ({
                          ...p,
                          bubbles: p.bubbles.map((b) => (b.id === selectedBubble.id ? { ...b, w } : b)),
                        }));
                      }}
                      className="w-full accent-[#4f8ff7]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300">
                      <span>Altura</span>
                      <span className="font-mono-num">{Math.round(selectedBubble.h * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={40}
                      value={Math.round(selectedBubble.h * 100)}
                      onChange={(e) => {
                        const h = Number(e.target.value) / 100;
                        setPage((p) => ({
                          ...p,
                          bubbles: p.bubbles.map((b) => (b.id === selectedBubble.id ? { ...b, h } : b)),
                        }));
                      }}
                      className="w-full accent-[#4f8ff7]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {inspectorTab === 'page' && (
          <div className="space-y-3">
            <button
              onClick={() => {
                setDraftFormat(page.format);
                setDraftWidthMm(page.widthMm);
                setDraftHeightMm(page.heightMm);
                setDraftDpi(page.initialDpi ?? exportDpi);
                setNewPageModalOpen(true);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#4f8ff7] py-2 text-xs font-semibold text-white hover:bg-[#3b7be3]"
            >
              <Plus className="h-3.5 w-3.5" /> Nova Folha (Definir Tamanho + DPI Antes)
            </button>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Padrão de Folha Japonesa / Mangá</label>
              <select
                value={page.format}
                onChange={(e) => applyFormatPreset(e.target.value as MangaFormatId)}
                className="w-full rounded border border-white/15 bg-[#12141a] px-2 py-1.5 text-xs text-white"
              >
                <option value="b4_jp">B4 Comercial Japonês (257×364mm)</option>
                <option value="a4_doujin">A4 Doujinshi / Indie (210×297mm)</option>
                <option value="tankobon">Tankōbon / Jump B6 (128×182mm)</option>
                <option value="spread_b4">Página Dupla Mihiraki B4 (514×364mm)</option>
                <option value="spread_a4">Página Dupla Mihiraki A4 (420×297mm)</option>
                <option value="webtoon">Webtoon Vertical (190×480mm)</option>
                <option value="custom">Personalizado</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Largura (mm)</label>
                <input
                  type="number"
                  value={page.widthMm}
                  onChange={(e) => setPage((p) => ({ ...p, format: 'custom', widthMm: Number(e.target.value) || 257 }))}
                  className="font-mono-num w-full rounded border border-white/15 bg-[#12141a] px-2 py-1 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Altura (mm)</label>
                <input
                  type="number"
                  value={page.heightMm}
                  onChange={(e) => setPage((p) => ({ ...p, format: 'custom', heightMm: Number(e.target.value) || 364 }))}
                  className="font-mono-num w-full rounded border border-white/15 bg-[#12141a] px-2 py-1 text-xs text-white"
                />
              </div>
            </div>

            {/* Initial Page DPI + Print & Contest Resolution Specs */}
            <div className="space-y-2 rounded-lg border border-[#4f8ff7]/40 bg-[#181b23] p-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>DPI da Folha / Impressão</span>
                <span className="rounded bg-[#4f8ff7]/25 px-1.5 py-0.5 font-mono-num text-[#38bdf8]">
                  {page.initialDpi ?? exportDpi} DPI
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  [150, '150 DPI Web'],
                  [300, '300 DPI Padrão'],
                  [600, '600 DPI Mangá'],
                ].map(([d, lbl]) => (
                  <button
                    key={d}
                    onClick={() => requestDpiConversion(Number(d))}
                    className={`rounded border py-1 text-[10px] font-medium ${
                      (page.initialDpi ?? exportDpi) === Number(d)
                        ? 'border-[#4f8ff7] bg-[#4f8ff7]/25 text-white'
                        : 'border-white/10 bg-[#12141a] text-slate-300 hover:border-[#4f8ff7]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              {lastDpiConfirmMsg && (
                <div className="rounded border border-emerald-400/45 bg-emerald-500/15 px-2 py-1.5 text-[10px] text-emerald-200 leading-snug">
                  ✓ {lastDpiConfirmMsg}
                </div>
              )}
              <div className="text-[10px] text-slate-300 font-mono-num space-y-0.5">
                <div>Canvas vivo: {pageW}×{pageH}px · Escala {pageVisualScale.toFixed(2)}×</div>
                <div>Exportação: {getContestExportDims().targetW}×{getContestExportDims().targetH}px · {page.widthMm}×{page.heightMm}mm @ {exportDpi} DPI</div>
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                {workingDims.capped
                  ? `A resolução interna está no limite seguro de memória (${pageW}×${pageH}px) e renderiza em ${getContestExportDims().targetW}×${getContestExportDims().targetH}px ao exportar.`
                  : `Resolução 1:1 nativa ativa (${pageW}×${pageH}px) sem perda de nitidez.`}
              </p>
            </div>

            {/* Loose Movable/Scalable Reference Images */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>Referências Soltas ({floatingRefs.length})</span>
                {floatingRefs.length > 0 && (
                  <button
                    onClick={() => setShowFloatingRefs((s) => !s)}
                    className="text-[10px] text-[#38bdf8] hover:underline"
                  >
                    {showFloatingRefs ? 'Ocultar' : 'Mostrar'}
                  </button>
                )}
              </div>
              <button
                onClick={() => floatingRefInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#38bdf8]/40 bg-[#4f8ff7]/15 py-2 text-xs font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/25"
              >
                <ImagePlus className="h-3.5 w-3.5" /> Abrir Imagem de Referência Solta
              </button>
            </div>

            {/* Full-Page Background Art */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="text-xs font-semibold text-slate-200">Imagem de Fundo (Folha Inteira)</div>
              <button
                onClick={() => bgFileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#252b3b] py-2 text-xs text-white hover:border-[#4f8ff7]"
              >
                <Layers className="h-3.5 w-3.5 text-[#38bdf8]" /> Carregar Fundo na Folha Inteira
              </button>
              {page.backgroundArt && (
                <div className="space-y-2 rounded-lg border border-white/10 bg-[#1e222d] p-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => {
                        pushMangaSnapshot();
                        computeCoverScale(page.backgroundArt!.src, pageW, pageH, (sc) => {
                          setPage((p) =>
                            p.backgroundArt ? { ...p, backgroundArt: { ...p.backgroundArt, scale: sc, x: 0, y: 0 } } : p
                          );
                        });
                      }}
                      className="rounded border border-[#4f8ff7]/40 bg-[#4f8ff7]/15 py-1 text-[11px] text-[#7fb2ff]"
                    >
                      Cobrir 100% (Cover)
                    </button>
                    <button
                      onClick={() => {
                        pushMangaSnapshot();
                        setPage((p) => ({ ...p, backgroundArt: null }));
                      }}
                      className="rounded border border-white/10 bg-[#12141a] py-1 text-[11px] text-red-300"
                    >
                      Remover Fundo
                    </button>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Escala Fundo</span>
                    <span className="font-mono-num">{Math.round(page.backgroundArt.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={400}
                    value={Math.round(page.backgroundArt.scale * 100)}
                    onChange={(e) => {
                      const sc = Number(e.target.value) / 100;
                      setPage((p) =>
                        p.backgroundArt ? { ...p, backgroundArt: { ...p.backgroundArt, scale: sc } } : p
                      );
                    }}
                    className="w-full accent-[#4f8ff7]"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="text-xs font-semibold text-slate-200">Modelos Originais do Japão</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  ['jp_shonen', 'Shōnen Diagonal'],
                  ['jp_seinen', 'Seinen Cinema'],
                  ['jp_shojo', 'Shōjo Vertical'],
                  ['jp_mihiraki', 'Mihiraki (2 Págs)'],
                  ['jp_4koma', '4-Koma Japonês'],
                  ['full_bleed', '1 Quadro Folha Toda'],
                  ['2v', '2 Verticais'],
                  ['3h', '3 Horizontais'],
                  ['grid4', 'Grade 2×2'],
                  ['blank', 'Folha Limpa'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => {
                      pushMangaSnapshot();
                      setPage((p) => ({ ...p, panels: makeTemplatePanels(id) }));
                    }}
                    className="rounded-lg border border-white/10 bg-[#1e222d] py-1.5 px-2 text-[11px] text-slate-200 hover:border-[#4f8ff7]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 border-t border-white/10 pt-3">
              <div className="text-xs font-semibold text-slate-200">Visibilidade & Marcas Tonbo</div>
              {[
                ['showBubbles', 'Balões & Textos'],
                ['showFreehand', 'Camadas de Desenho & Vetores'],
                ['showArtwork', 'Arte nos Quadros & Fundo'],
                ['showPanels', 'Bordas & Retículas'],
                ['showGuides', 'Marcas Japonesas (Tonbo + Lombada)'],
              ].map(([key, label]) => {
                const vis = Boolean((page as any)[key]);
                return (
                  <button
                    key={key}
                    onClick={() => setPage((p) => ({ ...p, [key]: !vis }))}
                    className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#1e222d] px-2.5 py-1.5 text-[11px] text-white"
                  >
                    <span>{label}</span>
                    {vis ? <Eye className="h-3.5 w-3.5 text-[#38bdf8]" /> : <EyeOff className="h-3.5 w-3.5 text-slate-500" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#12141a]">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => insertArtworkIntoPanel(String(reader.result));
          reader.readAsDataURL(f);
          e.target.value = '';
        }}
      />
      <input
        ref={bgFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            const src = String(reader.result);
            computeCoverScale(src, pageW, pageH, (sc) => {
              setPage((p) => ({ ...p, backgroundArt: { src, x: 0, y: 0, scale: sc, rotation: 0 } }));
              notify('Imagem de fundo aplicada na folha inteira!');
            });
          };
          reader.readAsDataURL(f);
          e.target.value = '';
        }}
      />
      <input
        ref={brushImportInputRef}
        type="file"
        accept=".kpp,.gbr,.abr,.bundle,.png,.jpg,.jpeg,.webp"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportBrushes(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={floatingRefInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (!e.target.files) return;
          Array.from(e.target.files).forEach((f, idx) => {
            const r = new FileReader();
            r.onload = () => {
              setFloatingRefs((prev) => [
                ...prev,
                {
                  id: uid('ref'),
                  name: f.name,
                  src: String(r.result),
                  x: 24 + idx * 24,
                  y: 24 + idx * 24,
                  w: 230,
                  h: 250,
                  zoom: 1,
                  rot: 0,
                  opacity: 0.96,
                },
              ]);
              setShowFloatingRefs(true);
            };
            r.readAsDataURL(f);
          });
          e.target.value = '';
        }}
      />

      {/* Top Manga Toolbar */}
      {!zenMode && (
      <div className="relative z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#181b23] px-2.5 py-1.5 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={handleMangaUndo}
            disabled={undoCount === 0}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#222632] text-slate-200 hover:bg-[#2c3140] disabled:opacity-35"
            title="Desfazer (Ctrl+Z)"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={handleMangaRedo}
            disabled={redoCount === 0}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#222632] text-slate-200 hover:bg-[#2c3140] disabled:opacity-35"
            title="Refazer (Ctrl+Y)"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <div className="mx-0.5 h-5 w-px bg-white/10" />
          {[
            { id: 'select', label: 'Quadros (G)', icon: <MousePointer className="h-4 w-4" /> },
            { id: 'knife', label: 'Faca (K)', icon: <Scissors className="h-4 w-4 text-rose-300" /> },
            { id: 'gpen', label: 'G-Pen (B)', icon: <PenTool className="h-4 w-4" /> },
            { id: 'fineliner', label: 'Ponta Fina', icon: <Pencil className="h-4 w-4 text-emerald-300" /> },
            { id: 'pencil_2b', label: 'Lápis', icon: <Pencil className="h-4 w-4" /> },
            { id: 'charcoal', label: 'Carvão', icon: <Brush className="h-4 w-4" /> },
            { id: 'smudge', label: 'Esfuminho', icon: <Droplet className="h-4 w-4 text-sky-300" /> },
            { id: 'vector_pencil', label: 'Vetor (V)', icon: <Wand2 className="h-4 w-4 text-sky-300" /> },
            { id: 'line', label: 'Linha (L)', icon: <Minus className="h-4 w-4" /> },
            { id: 'guide', label: 'Persp.', icon: <Compass className="h-4 w-4 text-emerald-300" /> },
            { id: 'screentone', label: 'Retícula', icon: <Sparkles className="h-4 w-4 text-[#38bdf8]" /> },
            { id: 'eraser', label: 'Borracha (E)', icon: <Eraser className="h-4 w-4" /> },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setFxMenuOpen(false);
                if (t.id in BRUSH_PRESETS) {
                  selectBrushTool(t.id as BrushPresetId);
                } else {
                  setTool(t.id as MangaTool);
                  if (t.id === 'guide') {
                    setPerspGuide((pg) => ({ ...pg, enabled: true }));
                  }
                }
              }}
              title={t.label}
              className={`flex h-9 items-center gap-1 rounded-lg border px-2 text-xs font-medium whitespace-nowrap ${
                tool === t.id
                  ? 'border-[#4f8ff7] bg-[#4f8ff7] text-white'
                  : 'border-white/10 bg-[#222632] text-slate-300'
              }`}
            >
              {t.icon}
              <span className="hidden xl:inline">{t.label.replace(/\s*\([A-Z]\)$/, '')}</span>
            </button>
          ))}

          {/* Consolidated Manga VFX Dropdown */}
          <div className="relative">
            <button
              onClick={() => setFxMenuOpen((o) => !o)}
              className={`flex h-9 items-center gap-1 rounded-lg border px-2 text-xs font-medium whitespace-nowrap ${
                tool.startsWith('fx_')
                  ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                  : 'border-white/10 bg-[#222632] text-slate-300'
              }`}
              title="Efeitos Mangá (Foco, Velocidade, Impacto, Aura)"
            >
              <Sparkles className="h-4 w-4 text-amber-300" />
              <span className="hidden sm:inline">VFX</span>
            </button>
            {fxMenuOpen && (
              <div className="fixed left-4 top-24 z-50 flex flex-wrap gap-1 rounded-xl border border-white/15 bg-[#1b1f29] p-1.5 shadow-2xl">
                {([
                  ['fx_focus', 'Linhas de Foco'],
                  ['fx_speed', 'Velocidade (Arraste)'],
                  ['fx_impact', 'Flash Impacto'],
                  ['fx_aura', 'Aura / Energia'],
                ] as const).map(([fid, flbl]) => (
                  <button
                    key={fid}
                    onClick={() => {
                      setTool(fid);
                      setFxMenuOpen(false);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                      tool === fid
                        ? 'bg-[#4f8ff7] text-white'
                        : 'bg-[#252a38] text-slate-200 hover:bg-[#2f3647]'
                    }`}
                  >
                    {flbl}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mx-0.5 h-5 w-px bg-white/10" />
          <button
            onClick={() => addBubble('text_only')}
            className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#222632] px-2 text-xs text-slate-200 hover:border-[#4f8ff7] whitespace-nowrap"
            title="Adicionar texto livre sem balão"
          >
            <Type className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span className="hidden md:inline">+ Texto</span>
          </button>
          <button
            onClick={() => addBubble('speech')}
            className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#222632] px-2 text-xs text-slate-200 hover:border-[#4f8ff7] whitespace-nowrap"
            title="Adicionar balão"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span className="hidden xl:inline">+ Balão</span>
          </button>
          <button
            onClick={() => floatingRefInputRef.current?.click()}
            className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#222632] px-2 text-xs text-slate-200 hover:border-[#38bdf8] whitespace-nowrap"
            title="Abrir referência solta na tela"
          >
            <ImagePlus className="h-3.5 w-3.5 text-emerald-300" />
            <span className="hidden xl:inline">+ Ref</span>
          </button>
          <div className="flex h-9 items-center rounded-lg border border-white/10 bg-[#222632] overflow-hidden shrink-0">
            <button
              onClick={() => setPageRot((r) => r - 15)}
              className="flex h-full items-center px-1.5 text-slate-300 hover:bg-white/10"
              title="Girar folha -15°"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setPageRot(0)}
              className="flex h-full items-center px-1.5 text-[11px] font-mono-num text-slate-200 hover:bg-white/10"
              title="Zerar rotação da folha (0°)"
            >
              {pageRot}°
            </button>
            <button
              onClick={() => setPageRot((r) => r + 15)}
              className="flex h-full items-center px-1.5 text-slate-300 hover:bg-white/10"
              title="Girar folha +15°"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex h-9 items-center rounded-lg border border-white/10 bg-[#222632] overflow-hidden shrink-0">
            <button
              onClick={() => setZoom((z) => Math.max(0.15, Number((z - 0.1).toFixed(2))))}
              className="flex h-full items-center px-1.5 text-slate-300 hover:bg-white/10"
              title="Diminuir Zoom (-)"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={fitPageToView}
              className="flex h-full items-center px-1.5 text-xs text-slate-200 hover:bg-white/10 whitespace-nowrap"
              title="Ajustar folha na tela (F)"
            >
              <span className="font-mono-num">{Math.round(zoom * 100)}%</span>
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.1).toFixed(2))))}
              className="flex h-full items-center px-1.5 text-slate-300 hover:bg-white/10"
              title="Aumentar Zoom (+)"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => {
              setDraftFormat(page.format);
              setDraftWidthMm(page.widthMm);
              setDraftHeightMm(page.heightMm);
              setDraftDpi(page.initialDpi ?? exportDpi);
              setNewPageModalOpen(true);
            }}
            className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#222632] px-2 text-xs text-slate-200 hover:border-[#4f8ff7] whitespace-nowrap"
            title="Criar Nova Folha definindo tamanho e DPI antes de desenhar"
          >
            <Plus className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span className="hidden md:inline font-mono-num">Folha · {exportDpi} DPI</span>
          </button>
          <button
            onClick={() => setZenMode(true)}
            className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#222632] px-2 text-xs text-slate-200 hover:text-white whitespace-nowrap"
            title="Tela Limpa (ocultar barras para economizar espaço)"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#38bdf8]" />
          </button>
          <div className="relative">
            <button
              onClick={() => setExportMenuOpen((o) => !o)}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#4f8ff7] px-2.5 text-xs font-medium text-white hover:bg-[#3b7be3] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exportar</span>
            </button>
            {exportMenuOpen && (
              <div className="fixed right-3 top-24 z-50 w-64 rounded-xl border border-white/15 bg-[#1b1f29] p-2 shadow-2xl space-y-1">
                <div className="px-1 pb-1.5 border-b border-white/10 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-300 font-mono-num">
                    <span>{getContestExportDims().targetW}×{getContestExportDims().targetH}px</span>
                    <span>{page.widthMm}×{page.heightMm}mm</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[150, 300, 600].map((d) => (
                      <button
                        key={d}
                        onClick={() => requestDpiConversion(d)}
                        className={`rounded py-0.5 text-[10px] font-mono-num ${
                          exportDpi === d ? 'bg-[#4f8ff7] text-white' : 'bg-[#252a38] text-slate-300'
                        }`}
                      >
                        {d} DPI
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  onClick={() => exportMangaFormat('psd')}
                  className="flex w-full items-center justify-between rounded-lg bg-emerald-500/20 px-2.5 py-2 text-left text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
                >
                  <span>.PSD (Com Camadas)</span>
                  <span className="text-[10px]">{exportDpi} DPI</span>
                </button>
                <button
                  onClick={() => exportMangaFormat('ora')}
                  className="flex w-full items-center justify-between rounded-lg bg-[#252a38] px-2.5 py-2 text-left text-xs text-white hover:bg-[#2f3647]"
                >
                  <span>.ORA (Krita / GIMP)</span>
                  <span className="text-[10px] text-[#38bdf8]">{exportDpi} DPI</span>
                </button>
                <button
                  onClick={() => exportMangaFormat('png')}
                  className="flex w-full items-center justify-between rounded-lg bg-[#252a38] px-2.5 py-2 text-left text-xs text-white hover:bg-[#2f3647]"
                >
                  <span>.PNG Alta Resolução</span>
                  <span className="text-[10px] text-slate-400">{exportDpi} DPI</span>
                </button>
                <button
                  onClick={() => exportMangaFormat('webp')}
                  className="flex w-full items-center justify-between rounded-lg bg-[#252a38] px-2.5 py-2 text-left text-xs text-white hover:bg-[#2f3647]"
                >
                  <span>.WebP Leve</span>
                  <span className="text-[10px] text-slate-400">Web</span>
                </button>
              </div>
            )}
          </div>
          <button
            onClick={() => setMobilePanelOpen((o) => !o)}
            className="flex lg:hidden h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#222632] px-2.5 text-xs text-white"
          >
            <Sliders className="h-3.5 w-3.5 text-[#4f8ff7]" />
          </button>
        </div>
      </div>
      )}

      {/* Main Manga Desk */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={viewportRef}
          onWheel={(e) => {
            e.preventDefault();
            setZoom((z) => Math.max(0.15, Math.min(2.5, Number((z * (e.deltaY < 0 ? 1.1 : 0.9)).toFixed(2)))));
          }}
          onPointerDownCapture={(e) => {
            if (e.pointerType !== 'touch') return;
            touchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touchesRef.current.size === 2) {
              e.stopPropagation();
              drawingRef.current = false;
              activeVectorStrokeRef.current = null;
              dragRef.current = null;
              knifeStartRef.current = null;
              lineStartRef.current = null;
              setKnifePreview(null);
              setLinePreview(null);
              const pts = Array.from(touchesRef.current.values());
              pinchRef.current = {
                dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
                cx: (pts[0].x + pts[1].x) / 2,
                cy: (pts[0].y + pts[1].y) / 2,
                origZoom: zoom,
                origPanX: panX,
                origPanY: panY,
                startTime: performance.now(),
                maxMove: 0,
              };
            }
          }}
          onPointerMoveCapture={(e) => {
            if (e.pointerType !== 'touch' || !touchesRef.current.has(e.pointerId)) return;
            touchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touchesRef.current.size >= 2 && pinchRef.current) {
              e.stopPropagation();
              const pts = Array.from(touchesRef.current.values());
              const newDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
              const newCx = (pts[0].x + pts[1].x) / 2;
              const newCy = (pts[0].y + pts[1].y) / 2;
              pinchRef.current.maxMove = Math.max(
                pinchRef.current.maxMove,
                Math.abs(newDist - pinchRef.current.dist),
                Math.hypot(newCx - pinchRef.current.cx, newCy - pinchRef.current.cy)
              );
              setZoom(
                Math.max(
                  0.15,
                  Math.min(2.5, Number((pinchRef.current.origZoom * (newDist / pinchRef.current.dist)).toFixed(2)))
                )
              );
              setPanX(pinchRef.current.origPanX + (newCx - pinchRef.current.cx));
              setPanY(pinchRef.current.origPanY + (newCy - pinchRef.current.cy));
            }
          }}
          onPointerUpCapture={(e) => {
            if (e.pointerType !== 'touch') return;
            touchesRef.current.delete(e.pointerId);
            if (touchesRef.current.size === 0 && pinchRef.current) {
              const dt = performance.now() - pinchRef.current.startTime;
              if (dt < 280 && pinchRef.current.maxMove < 14) {
                handleMangaUndo();
                notify('Desfazer (toque 2 dedos)');
              }
              pinchRef.current = null;
            }
          }}
          onPointerCancelCapture={(e) => {
            if (e.pointerType !== 'touch') return;
            touchesRef.current.delete(e.pointerId);
            if (touchesRef.current.size === 0) pinchRef.current = null;
          }}
          onPointerDown={(e) => {
            if (e.target === viewportRef.current || e.button === 1 || spacePressedRef.current) {
              dragRef.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: panX, oy: panY };
            }
          }}
          style={{ touchAction: 'none' }}
          className="studio-grid-bg relative flex flex-1 items-center justify-center overflow-hidden"
        >
          <div
            style={{
              width: pageW,
              height: pageH,
              transform: `translate(${panX}px, ${panY}px) scale(${zoom}) rotate(${pageRot}deg)`,
              transformOrigin: 'center center',
            }}
            className="relative shrink-0 bg-white shadow-2xl select-none"
          >
            {/* Full-Page Background Art Layer */}
            {page.showArtwork && page.backgroundArt?.src && (
              <div
                onPointerDown={(e) => {
                  if (tool !== 'select') return;
                  e.stopPropagation();
                  pushMangaSnapshot();
                  dragRef.current = {
                    kind: 'bg_move',
                    sx: e.clientX,
                    sy: e.clientY,
                    ox: page.backgroundArt!.x,
                    oy: page.backgroundArt!.y,
                  };
                }}
                className="absolute inset-0 z-[5] flex items-center justify-center overflow-hidden"
              >
                <img
                  src={page.backgroundArt.src}
                  alt="Fundo da Folha"
                  draggable={false}
                  style={{
                    transform: `translate(${page.backgroundArt.x}px, ${page.backgroundArt.y}px) rotate(${page.backgroundArt.rotation}deg) scale(${page.backgroundArt.scale})`,
                  }}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            )}

            {/* Japanese Genkouyoushi Bleed, Safe Frame, Center Spine */}
            {page.showGuides && (
              <>
                <div
                  style={{ inset: page.bleedMm * pxPerMm }}
                  className="pointer-events-none absolute z-30 border border-dashed border-rose-500/60"
                />
                <div
                  style={{ inset: page.safeMm * pxPerMm }}
                  className="pointer-events-none absolute z-30 border border-dashed border-sky-500/60"
                />
                {page.isSpread && (
                  <div
                    style={{ left: '50%', top: 0, bottom: 0, width: 12 * pageVisualScale, transform: 'translateX(-50%)' }}
                    className="pointer-events-none absolute z-30 border-x border-dashed border-amber-500/70 bg-amber-400/10"
                  />
                )}
              </>
            )}

            {/* Polygonal Manga Panels (N-Vertex support + Double-Click Edge to Add Vertex) */}
            {page.showPanels &&
              page.panels.map((pn) => {
                const isSel = pn.id === selectedPanelId;
                const pts = getPanelPoints(pn);
                const polyClip = `polygon(${pts.map((pt) => `${pt.x * 100}% ${pt.y * 100}%`).join(', ')})`;
                const b = getPanelBounds(pts);

                return (
                  <React.Fragment key={pn.id}>
                    <div
                      onPointerDown={(e) => {
                        if (tool !== 'select') return;
                        e.stopPropagation();
                        setSelectedPanelId(pn.id);
                        setSelectedBubbleId(null);
                        setInspectorTab('panel');
                        if ((e.altKey || artMoveMode) && pn.artwork) {
                          pushMangaSnapshot();
                          dragRef.current = {
                            kind: 'art_move',
                            id: pn.id,
                            sx: e.clientX,
                            sy: e.clientY,
                            ox: pn.artwork.x,
                            oy: pn.artwork.y,
                          };
                        } else {
                          pushMangaSnapshot();
                          dragRef.current = {
                            kind: 'panel_move',
                            id: pn.id,
                            sx: e.clientX,
                            sy: e.clientY,
                            origPts: pts,
                          };
                        }
                      }}
                      onDoubleClick={(e) => {
                        if (tool !== 'select' || !isSel) return;
                        e.stopPropagation();
                        const { nx, ny } = clientToPageNorm(e.clientX, e.clientY);
                        let bestEdgeIdx = -1;
                        let bestD = 0.035;
                        let insertPt: MangaPanelPoint = { x: nx, y: ny };
                        for (let i = 0; i < pts.length; i++) {
                          const pA = pts[i];
                          const pB = pts[(i + 1) % pts.length];
                          const dx = pB.x - pA.x;
                          const dy = pB.y - pA.y;
                          const l2 = dx * dx + dy * dy || 1;
                          const t = Math.max(0.08, Math.min(0.92, ((nx - pA.x) * dx + (ny - pA.y) * dy) / l2));
                          const qx = pA.x + t * dx;
                          const qy = pA.y + t * dy;
                          const d = Math.hypot(nx - qx, ny - qy);
                          if (d < bestD) {
                            bestD = d;
                            bestEdgeIdx = i + 1;
                            insertPt = { x: qx, y: qy };
                          }
                        }
                        if (bestEdgeIdx >= 0 && pts.length < 16) {
                          pushMangaSnapshot();
                          const nextPts = [...pts];
                          nextPts.splice(bestEdgeIdx, 0, insertPt);
                          const nb = getPanelBounds(nextPts);
                          setPage((p) => ({
                            ...p,
                            panels: p.panels.map((x) =>
                              x.id === pn.id ? { ...x, points: nextPts, x: nb.minX, y: nb.minY, w: nb.w, h: nb.h } : x
                            ),
                          }));
                          notify('Novo vértice adicionado ao quadro!');
                        }
                      }}
                      style={{
                        clipPath: polyClip,
                        backgroundColor: page.backgroundArt ? 'transparent' : '#ffffff',
                      }}
                      className="absolute inset-0 z-10 cursor-move"
                    >
                      {pn.screentone === 'dots_light' && (
                        <div
                          className="pointer-events-none absolute inset-0 opacity-30"
                          style={{
                            backgroundImage: 'radial-gradient(#111 1.3px, transparent 1.3px)',
                            backgroundSize: '8px 8px',
                          }}
                        />
                      )}
                      {pn.screentone === 'dots_med' && (
                        <div
                          className="pointer-events-none absolute inset-0 opacity-38"
                          style={{
                            backgroundImage: 'radial-gradient(#111 2px, transparent 2px)',
                            backgroundSize: '6px 6px',
                          }}
                        />
                      )}
                      {pn.screentone === 'dots_heavy' && (
                        <div
                          className="pointer-events-none absolute inset-0 opacity-50"
                          style={{
                            backgroundImage: 'radial-gradient(#111 2.5px, transparent 2.5px)',
                            backgroundSize: '5px 5px',
                          }}
                        />
                      )}
                      {(pn.screentone === 'lines_speed' || pn.screentone === 'crosshatch') && (
                        <div
                          className="pointer-events-none absolute inset-0 opacity-28"
                          style={{
                            backgroundImage:
                              pn.screentone === 'crosshatch'
                                ? 'repeating-linear-gradient(-75deg, #111 0 1px, transparent 1px 7px), repeating-linear-gradient(15deg, #111 0 1px, transparent 1px 7px)'
                                : 'repeating-linear-gradient(-75deg, #111 0 1px, transparent 1px 7px)',
                          }}
                        />
                      )}

                      {page.showArtwork && pn.artwork?.src && (
                        <div
                          style={{
                            left: `${b.minX * 100}%`,
                            top: `${b.minY * 100}%`,
                            width: `${b.w * 100}%`,
                            height: `${b.h * 100}%`,
                          }}
                          className="pointer-events-none absolute flex items-center justify-center"
                        >
                          <img
                            src={pn.artwork.src}
                            alt="Arte do quadro"
                            draggable={false}
                            style={{
                              transform: `translate(${pn.artwork.x}px, ${pn.artwork.y}px) rotate(${pn.artwork.rotation}deg) scale(${pn.artwork.flipped ? -pn.artwork.scale : pn.artwork.scale}, ${pn.artwork.scale})`,
                            }}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      )}
                    </div>

                    {/* Interactive On-Canvas Artwork Free-Transform Box (Scale & Rotate Handles) */}
                    {tool === 'select' && isSel && artMoveMode && pn.artwork?.src && (
                      <div
                        style={{
                          left: `${(b.minX + b.w / 2) * pageW + pn.artwork.x}px`,
                          top: `${(b.minY + b.h / 2) * pageH + pn.artwork.y}px`,
                          width: `${Math.max(90, b.w * pageW * 0.72 * pn.artwork.scale)}px`,
                          height: `${Math.max(90, b.h * pageH * 0.72 * pn.artwork.scale)}px`,
                          transform: `translate(-50%, -50%) rotate(${pn.artwork.rotation}deg)`,
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          pushMangaSnapshot();
                          dragRef.current = {
                            kind: 'art_move',
                            id: pn.id,
                            sx: e.clientX,
                            sy: e.clientY,
                            ox: pn.artwork!.x,
                            oy: pn.artwork!.y,
                          };
                        }}
                        className="absolute z-30 cursor-move border-2 border-dashed border-[#38bdf8] bg-[#38bdf8]/5"
                      >
                        {/* Top Rotation Handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            pushMangaSnapshot();
                            const box = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
                            const cx = box.left + box.width / 2;
                            const cy = box.top + box.height / 2;
                            const startAng = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
                            dragRef.current = {
                              kind: 'art_rot',
                              id: pn.id,
                              cx,
                              cy,
                              startAng,
                              origRot: pn.artwork!.rotation,
                            };
                          }}
                          className="absolute -top-8 left-1/2 flex h-5 w-5 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border-2 border-white bg-amber-400 shadow"
                          title="Arraste para girar a pose/arte"
                        />
                        {/* Bottom-Right Scale Handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            pushMangaSnapshot();
                            dragRef.current = {
                              kind: 'art_scale',
                              id: pn.id,
                              sx: e.clientX,
                              sy: e.clientY,
                              origScale: pn.artwork!.scale,
                            };
                          }}
                          className="absolute -bottom-2.5 -right-2.5 h-5 w-5 cursor-nwse-resize rounded border-2 border-white bg-[#38bdf8] shadow"
                          title="Arraste para ampliar ou diminuir a pose/arte"
                        />
                      </div>
                    )}

                    {/* Crisp SVG Polygon Border */}
                    <svg
                      viewBox={`0 0 ${pageW} ${pageH}`}
                      className="pointer-events-none absolute inset-0 z-[15] h-full w-full"
                    >
                      <polygon
                        points={pts.map((pt) => `${pt.x * pageW},${pt.y * pageH}`).join(' ')}
                        fill="none"
                        stroke={isSel ? '#2563eb' : '#111318'}
                        strokeWidth={pn.borderWidth * pageVisualScale}
                      />
                    </svg>

                    {/* Draggable N-Vertex Handles */}
                    {tool === 'select' &&
                      isSel &&
                      pts.map((pt, ci) => (
                        <div
                          key={ci}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            pushMangaSnapshot();
                            dragRef.current = { kind: 'corner_move', id: pn.id, cornerIdx: ci };
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            if (pts.length > 3) {
                              pushMangaSnapshot();
                              const nextPts = pts.filter((_, idx) => idx !== ci);
                              const nb = getPanelBounds(nextPts);
                              setPage((p) => ({
                                ...p,
                                panels: p.panels.map((x) =>
                                  x.id === pn.id ? { ...x, points: nextPts, x: nb.minX, y: nb.minY, w: nb.w, h: nb.h } : x
                                ),
                              }));
                            }
                          }}
                          style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                          className="absolute z-30 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-[#2563eb] shadow"
                          title={`Arrastar vértice ${ci + 1} (botão direito remove se > 3)`}
                        />
                      ))}
                  </React.Fragment>
                );
              })}

            {/* Vector Overlay Canvas */}
            <canvas
              ref={vectorCanvasRef}
              width={pageW}
              height={pageH}
              style={{ opacity: page.showFreehand ? 1 : 0 }}
              className="pointer-events-none absolute inset-0 z-[19] h-full w-full"
            />

            {/* Freehand Page Drawing + Knife + Vector + Perspective Canvas */}
            <canvas
              ref={freehandCanvasRef}
              width={pageW}
              height={pageH}
              onPointerDown={handleFreehandDown}
              onPointerMove={handleFreehandMove}
              onPointerUp={handleFreehandUp}
              onPointerCancel={handleFreehandUp}
              onDoubleClick={handleFreehandDoubleClick}
              style={{
                touchAction: 'none',
                pointerEvents: tool === 'select' ? 'none' : 'auto',
                opacity: page.showFreehand ? 1 : 0,
              }}
              className="absolute inset-0 z-20 h-full w-full cursor-crosshair"
            />

            {/* Non-destructive Guides + Line/Knife Preview Canvas */}
            <canvas
              ref={guideCanvasRef}
              width={pageW}
              height={pageH}
              className="pointer-events-none absolute inset-0 z-[22] h-full w-full"
            />

            {/* Speech Bubbles & Free Text */}
            {page.showBubbles &&
              page.bubbles.map((b) => {
                const isSel = b.id === selectedBubbleId;
                const hideFrame = b.type === 'text_only' || Boolean(b.noOutline);
                return (
                  <React.Fragment key={b.id}>
                    {!hideFrame && b.type !== 'narration' && (
                      <svg
                        viewBox={`0 0 ${pageW} ${pageH}`}
                        className="pointer-events-none absolute inset-0 z-[24] h-full w-full"
                      >
                        <polygon
                          points={`${b.x * pageW - 10 * pageVisualScale},${b.y * pageH} ${b.tailX * pageW},${b.tailY * pageH} ${b.x * pageW + 10 * pageVisualScale},${b.y * pageH}`}
                          fill="#ffffff"
                          stroke={isSel ? '#2563eb' : '#111318'}
                          strokeWidth={2 * pageVisualScale}
                        />
                      </svg>
                    )}

                    <div
                      onPointerDown={(e) => {
                        if (tool !== 'select') return;
                        e.stopPropagation();
                        setSelectedBubbleId(b.id);
                        setSelectedPanelId(null);
                        setInspectorTab('bubble');
                        pushMangaSnapshot();
                        dragRef.current = {
                          kind: 'bubble_move',
                          id: b.id,
                          sx: e.clientX,
                          sy: e.clientY,
                          ox: b.x,
                          oy: b.y,
                        };
                      }}
                      style={{
                        left: `${(b.x - b.w / 2) * 100}%`,
                        top: `${(b.y - b.h / 2) * 100}%`,
                        width: `${b.w * 100}%`,
                        height: `${b.h * 100}%`,
                        borderRadius: hideFrame ? '4px' : b.type === 'narration' ? '2px' : '9999px',
                        borderWidth: hideFrame ? (isSel ? 1 : 0) : (b.type === 'shout' ? 3 : 2) * pageVisualScale,
                        borderStyle: hideFrame
                          ? 'dashed'
                          : b.type === 'thought' || b.type === 'whisper'
                          ? 'dashed'
                          : 'solid',
                        borderColor: isSel ? '#2563eb' : hideFrame ? 'transparent' : '#111318',
                        backgroundColor: hideFrame ? 'transparent' : '#ffffff',
                        color: b.textColor || '#111318',
                        transform: b.rot ? `rotate(${b.rot}deg)` : undefined,
                        fontSize: b.fontSize * pageVisualScale,
                      }}
                      className={`absolute z-[25] flex cursor-move items-center justify-center p-2 text-center font-bold leading-tight ${
                        hideFrame ? '' : 'shadow-sm'
                      }`}
                    >
                      {b.text}
                    </div>

                    {isSel && tool === 'select' && !hideFrame && b.type !== 'narration' && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          pushMangaSnapshot();
                          dragRef.current = { kind: 'tail_move', id: b.id };
                        }}
                        style={{
                          left: `${b.tailX * 100}%`,
                          top: `${b.tailY * 100}%`,
                        }}
                        className="absolute z-30 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-[#f59e0b] shadow"
                        title="Arrastar ponta da cauda"
                      />
                    )}
                  </React.Fragment>
                );
              })}
          </div>

          {/* Loose Movable / Scalable Reference Boards */}
          <FloatingRefBoard
            items={floatingRefs}
            onChange={setFloatingRefs}
            onAddFiles={(files) => {
              Array.from(files).forEach((f, idx) => {
                const r = new FileReader();
                r.onload = () => {
                  setFloatingRefs((prev) => [
                    ...prev,
                    {
                      id: uid('ref'),
                      name: f.name,
                      src: String(r.result),
                      x: 24 + idx * 24,
                      y: 24 + idx * 24,
                      w: 230,
                      h: 250,
                      zoom: 1,
                      rot: 0,
                      opacity: 0.96,
                    },
                  ]);
                  setShowFloatingRefs(true);
                };
                r.readAsDataURL(f);
              });
            }}
            visible={showFloatingRefs}
          />

          {/* Mobile / Zen Quick HUD */}
          {zenMode && (
            <button
              onClick={() => setZenMode(false)}
              className="absolute left-2.5 top-2.5 z-30 flex h-9 items-center gap-1.5 rounded-lg border border-[#38bdf8] bg-[#4f8ff7] px-3 text-xs font-medium text-white shadow-lg"
            >
              <Minimize2 className="h-3.5 w-3.5" /> Mostrar Barras
            </button>
          )}

          {!zenMode && (
            <div className="lg:hidden absolute left-2.5 bottom-2.5 z-30 flex flex-wrap items-center gap-1 rounded-xl border border-white/15 bg-[#181b23]/95 p-1 shadow-xl">
              <button
                onClick={handleMangaUndo}
                disabled={undoCount === 0}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#232734] text-white disabled:opacity-35"
                title="Desfazer"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={handleMangaRedo}
                disabled={redoCount === 0}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#232734] text-white disabled:opacity-35"
                title="Refazer"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <div className="mx-0.5 h-4 w-px bg-white/10" />
              <button
                onClick={() =>
                  setBrush((b) => ({
                    ...b,
                    size: Math.max(1, b.size - 2),
                    eraserSize: Math.max(2, b.eraserSize - 4),
                  }))
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#232734] text-white"
                title="Diminuir pincel"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-num px-1 text-[10px] text-[#38bdf8]">
                {tool === 'eraser' ? brush.eraserSize : brush.size}px
              </span>
              <button
                onClick={() =>
                  setBrush((b) => ({
                    ...b,
                    size: Math.min(120, b.size + 2),
                    eraserSize: Math.min(180, b.eraserSize + 4),
                  }))
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#232734] text-white"
                title="Aumentar pincel"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <div className="mx-0.5 h-4 w-px bg-white/10" />
              <button
                onClick={() => setZoom((z) => Math.max(0.15, Number((z - 0.1).toFixed(2))))}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#232734] text-white"
                title="Diminuir Zoom"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={fitPageToView}
                className="flex h-8 items-center justify-center rounded-lg bg-[#232734] px-1.5 font-mono-num text-[10px] text-slate-200"
                title="Ajustar folha (Fit)"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.1).toFixed(2))))}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#232734] text-white"
                title="Aumentar Zoom"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setPageRot((r) => (r === 0 ? 15 : 0))}
                className="flex h-8 px-1.5 items-center justify-center rounded-lg bg-[#232734] text-[10px] text-slate-200"
                title="Girar / Zerar rotação (R / 5)"
              >
                {pageRot === 0 ? '↻' : '0°'}
              </button>
              <button
                onClick={() => setZenMode(true)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#232734] text-slate-200"
                title="Tela Limpa (Tab)"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Desktop Right Inspector */}
        {!zenMode && (
          <aside className="hidden lg:flex w-80 shrink-0 flex-col border-l border-white/10 bg-[#181b23]">
            {inspectorContent}
          </aside>
        )}

        {/* Mobile Bottom Sheet */}
        {mobilePanelOpen && (
          <div className="fixed inset-x-0 bottom-14 top-24 z-40 flex flex-col rounded-t-2xl border-t border-white/15 bg-[#181b23] shadow-2xl lg:hidden">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
              <span className="text-xs font-semibold text-white">Mangá — Quadros, Pincéis & Folha</span>
              <button
                onClick={() => setMobilePanelOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">{inspectorContent}</div>
          </div>
        )}
      </div>

      {/* New Page (Format + Initial DPI) Modal */}
      {newPageModalOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#181b23] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Nova Folha de Mangá (Tamanho + DPI Inicial)</h3>
              <button
                onClick={() => setNewPageModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Formato da Folha</label>
                <select
                  value={draftFormat}
                  onChange={(e) => {
                    const fmt = e.target.value as MangaFormatId;
                    setDraftFormat(fmt);
                    if (fmt === 'b4_jp') { setDraftWidthMm(257); setDraftHeightMm(364); }
                    else if (fmt === 'a4_doujin') { setDraftWidthMm(210); setDraftHeightMm(297); }
                    else if (fmt === 'tankobon') { setDraftWidthMm(128); setDraftHeightMm(182); }
                    else if (fmt === 'spread_b4') { setDraftWidthMm(514); setDraftHeightMm(364); }
                    else if (fmt === 'spread_a4') { setDraftWidthMm(420); setDraftHeightMm(297); }
                    else if (fmt === 'webtoon') { setDraftWidthMm(190); setDraftHeightMm(480); }
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#12141a] px-3 py-2 text-xs text-white"
                >
                  <option value="b4_jp">B4 Comercial Japonês (257×364mm)</option>
                  <option value="a4_doujin">A4 Doujinshi / Indie (210×297mm)</option>
                  <option value="tankobon">Tankōbon / Jump B6 (128×182mm)</option>
                  <option value="spread_b4">Página Dupla Mihiraki B4 (514×364mm)</option>
                  <option value="spread_a4">Página Dupla Mihiraki A4 (420×297mm)</option>
                  <option value="webtoon">Webtoon Vertical (190×480mm)</option>
                  <option value="custom">Personalizado</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Largura (mm)</label>
                  <input
                    type="number"
                    value={draftWidthMm}
                    onChange={(e) => {
                      setDraftFormat('custom');
                      setDraftWidthMm(Math.max(40, Number(e.target.value) || 257));
                    }}
                    className="font-mono-num w-full rounded-lg border border-white/15 bg-[#12141a] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Altura (mm)</label>
                  <input
                    type="number"
                    value={draftHeightMm}
                    onChange={(e) => {
                      setDraftFormat('custom');
                      setDraftHeightMm(Math.max(40, Number(e.target.value) || 364));
                    }}
                    className="font-mono-num w-full rounded-lg border border-white/15 bg-[#12141a] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Definir DPI Antes de Começar</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    [150, '150 DPI Web'],
                    [300, '300 DPI Cor'],
                    [600, '600 DPI Mangá'],
                  ].map(([val, lbl]) => (
                    <button
                      key={val}
                      onClick={() => setDraftDpi(Number(val))}
                      className={`rounded-lg border py-2 text-xs font-medium ${
                        draftDpi === Number(val)
                          ? 'border-[#4f8ff7] bg-[#4f8ff7]/25 text-white'
                          : 'border-white/10 bg-[#12141a] text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-[#38bdf8]/30 bg-[#12141a] p-3 text-xs text-slate-200 space-y-1">
                <div className="flex justify-between font-mono-num">
                  <span className="text-slate-400">Tamanho físico:</span>
                  <span>{draftWidthMm} × {draftHeightMm} mm</span>
                </div>
                <div className="flex justify-between font-mono-num">
                  <span className="text-slate-400">Resolução real de saída:</span>
                  <span className="text-[#38bdf8] font-semibold">
                    {calcDimsForDpi(draftWidthMm, draftHeightMm, draftDpi).targetW} × {calcDimsForDpi(draftWidthMm, draftHeightMm, draftDpi).targetH} px @ {draftDpi} DPI
                  </span>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setNewPageModalOpen(false)}
                className="flex-1 rounded-lg border border-white/15 bg-[#232734] py-2 text-xs text-slate-200 hover:bg-[#2c3142]"
              >
                Cancelar
              </button>
              <button
                onClick={createFreshPageWithPreset}
                className="flex-1 rounded-lg bg-[#4f8ff7] py-2 text-xs font-semibold text-white hover:bg-[#3b7be3]"
              >
                Criar Folha em {draftDpi} DPI
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit DPI Conversion Confirmation Modal */}
      {pendingDpiConv && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-[#181b23] p-5 shadow-2xl space-y-4">
            <h3 className="text-sm font-semibold text-white">Confirmar Alteração de DPI da Folha</h3>
            <div className="rounded-xl border border-white/10 bg-[#12141a] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-300">
                <span>DPI Atual do Desenho:</span>
                <span className="font-mono-num font-semibold text-slate-100">
                  {pendingDpiConv.fromDpi} DPI ({calcDimsForDpi(page.widthMm, page.heightMm, pendingDpiConv.fromDpi).targetW}×{calcDimsForDpi(page.widthMm, page.heightMm, pendingDpiConv.fromDpi).targetH}px)
                </span>
              </div>
              <div className="flex items-center justify-between text-[#38bdf8]">
                <span>Nova DPI Selecionada:</span>
                <span className="font-mono-num font-semibold">
                  {pendingDpiConv.toDpi} DPI ({calcDimsForDpi(page.widthMm, page.heightMm, pendingDpiConv.toDpi).targetW}×{calcDimsForDpi(page.widthMm, page.heightMm, pendingDpiConv.toDpi).targetH}px)
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              O tamanho físico do papel ({page.widthMm}×{page.heightMm}mm) na tela permanece igual, mas a resolução de impressão/exportação mudará de <strong>{pendingDpiConv.fromDpi} DPI</strong> para <strong>{pendingDpiConv.toDpi} DPI</strong>.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setPendingDpiConv(null)}
                className="flex-1 rounded-lg border border-white/15 bg-[#232734] py-2 text-xs text-slate-200 hover:bg-[#2c3142]"
              >
                Manter {pendingDpiConv.fromDpi} DPI
              </button>
              <button
                onClick={confirmDpiConversion}
                className="flex-1 rounded-lg bg-[#4f8ff7] py-2 text-xs font-semibold text-white hover:bg-[#3b7be3]"
              >
                Converter para {pendingDpiConv.toDpi} DPI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
