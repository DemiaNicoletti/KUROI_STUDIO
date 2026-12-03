import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeftRight,
  Bone,
  Brush,
  Camera,
  Check,
  Compass,
  Copy,
  Download,
  Droplet,
  Eraser,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal2,
  GitCommitHorizontal,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Music,
  PaintBucket,
  Pause,
  Pencil,
  Pipette,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Send,
  Sliders,
  Sparkles,
  Spline,
  SquareDashed,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import {
  AnimCamera2D,
  AnimFrameMeta,
  BrushPresetId,
  BrushSettings,
  CustomBrushTip,
  CutoutIKKey,
  CutoutKeyframe,
  CutoutRigState,
  EaseType,
  FloatingRefBoardItem,
  LayerMeta,
  LightboxState,
  PerspectiveGuideState,
  Tool2D,
  VectorStroke,
} from '../types/studio';
import {
  BRUSH_PRESETS,
  OrganicBrushStroke,
  computePointerPressure,
  floodFillCanvas,
  registerCustomBrushes,
  renderPerspectiveGuidesToCtx,
  renderVectorStrokesToCtx,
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
  exportPngSequenceZip,
  ExportableLayerInput,
} from '../engine/layeredExporter';
import {
  addCustomBoneToRig,
  applyAllIK2D,
  applyCutoutBodyStyle,
  autoSliceCanvasToCutoutRig,
  computeCutoutWorldTransforms,
  createDefaultCutoutRig,
  evaluateCutoutRigAtFrame,
  generateCutoutAnimPreset,
  mirrorCutoutPose,
  normalizeAngleDeg,
  renderCutoutRigToContext,
} from '../engine/cutoutRig';
import { exportGodot2DPackage } from '../engine/godotExportBridge';
import {
  interpolateCamera2D,
  interpolateLayerTransformParams,
  interpolateVectorStrokes,
} from '../engine/tween2d';
import { BrushPreviewPad } from './BrushPreviewPad';
import { ColorPickerPanel } from './ColorPickerPanel';
import { FloatingRefBoard } from './FloatingRefBoard';

export interface Anim2DHandle {
  exportProjectData: () => {
    width: number;
    height: number;
    fps: number;
    activeFrameIndex: number;
    frames: {
      id: string;
      name: string;
      duration: number;
      vectors?: VectorStroke[];
      camera?: AnimCamera2D;
      layers: (LayerMeta & { dataUrl: string })[];
    }[];
    cutoutRig: CutoutRigState;
    audioDataUrl?: string | null;
  };
  importProjectData: (data: any) => Promise<void>;
  setLightboxImage: (src: string) => void;
  setLightboxSequence: (frames: string[], name?: string) => void;
  insertImageToActiveLayer: (src: string) => void;
}

interface Anim2DStudioProps {
  active: boolean;
  onSendToManga: (dataUrl: string, target?: 'panel' | 'background') => void;
  onSendFrameTo3D: (dataUrl: string) => void;
  onSendSequenceTo3D: (frames: string[]) => void;
  onSendVFXTo3D?: (frames: string[], name?: string) => void;
  onSendRefSequenceTo3D?: (frames: string[], name?: string) => void;
  notify: (msg: string) => void;
  studioRef: React.RefObject<Anim2DHandle | null>;
}

type HistoryEntry =
  | {
      kind: 'raster';
      frameId: string;
      layerId: string;
      imageData: ImageData;
    }
  | {
      kind: 'vectors';
      frameId: string;
      vectors: VectorStroke[];
    }
  | {
      kind: 'cutout';
      rig: CutoutRigState;
    }
  | {
      kind: 'raster_and_vectors';
      frameId: string;
      layerId: string;
      imageData: ImageData;
      vectors: VectorStroke[];
    };

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function makeBlankCanvas(w: number, h: number, copy?: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  if (copy) {
    c.getContext('2d')!.drawImage(copy, 0, 0, w, h);
  }
  return c;
}

export const Anim2DStudio: React.FC<Anim2DStudioProps> = ({
  active,
  onSendToManga,
  onSendFrameTo3D,
  onSendSequenceTo3D,
  onSendVFXTo3D,
  onSendRefSequenceTo3D,
  notify,
  studioRef,
}) => {
  const [canvasW, setCanvasW] = useState(640);
  const [canvasH, setCanvasH] = useState(800);
  const [inputW, setInputW] = useState(640);
  const [inputH, setInputH] = useState(800);

  const initialFrameId = useRef(uid('fr'));
  const initialSketchId = useRef(uid('ly'));
  const initialInkId = useRef(uid('ly'));

  const [frames, setFrames] = useState<AnimFrameMeta[]>(() => [
    {
      id: initialFrameId.current,
      name: 'Quadro 1',
      duration: 1,
      vectors: [],
      layers: [
        {
          id: initialSketchId.current,
          name: 'Rascunho',
          visible: true,
          locked: false,
          alphaLock: false,
          opacity: 0.75,
          blendMode: 'source-over',
        },
        {
          id: initialInkId.current,
          name: 'Arte-Final',
          visible: true,
          locked: false,
          alphaLock: false,
          opacity: 1,
          blendMode: 'source-over',
        },
      ],
    },
  ]);

  const [activeFrameIndex, setActiveFrameIndex] = useState(0);
  const [activeLayerIndex, setActiveLayerIndex] = useState(1);

  const layerBuffersRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const lightboxInputRef = useRef<HTMLInputElement | null>(null);
  const layerImgInputRef = useRef<HTMLInputElement | null>(null);
  const boneImgInputRef = useRef<HTMLInputElement | null>(null);
  const boneUploadTargetRef = useRef<string | null>(null);

  if (layerBuffersRef.current.size === 0) {
    layerBuffersRef.current.set(
      `${initialFrameId.current}:${initialSketchId.current}`,
      makeBlankCanvas(640, 800)
    );
    layerBuffersRef.current.set(
      `${initialFrameId.current}:${initialInkId.current}`,
      makeBlankCanvas(640, 800)
    );
  }

  const [tool, setTool] = useState<Tool2D>('pencil_2b');
  const [brush, setBrush] = useState<BrushSettings>({
    preset: 'pencil_2b',
    color: '#111318',
    size: 7,
    eraserSize: 24,
    opacity: 0.92,
    grain: 64,
    smoothing: 42,
    pressureSize: true,
    pressureOpacity: true,
    pressureCurve: 'linear',
  });
  const hoverCanvasPtRef = useRef<{ x: number; y: number } | null>(null);

  // View transform
  const [viewZoom, setViewZoom] = useState(0.85);
  const [viewX, setViewX] = useState(0);
  const [viewY, setViewY] = useState(0);
  const [viewRot, setViewRot] = useState(0);

  // Onion skin (independent N previous & N posterior frames), frame range selection, symmetry, timeline
  const [onionPrevCount, setOnionPrevCount] = useState(1);
  const [onionNextCount, setOnionNextCount] = useState(0);
  const [onionPanelOpen, setOnionPanelOpen] = useState(false);
  const [frameRange, setFrameRange] = useState<{ enabled: boolean; start: number; end: number }>({
    enabled: false,
    start: 0,
    end: 1,
  });
  const [captureBrushLabel, setCaptureBrushLabel] = useState('');
  const [symmetryX, setSymmetryX] = useState(false);
  const [fps, setFps] = useState(12);
  const [playing, setPlaying] = useState(false);
  const [pingPong, setPingPong] = useState(false);
  const [safeFrame16x9, setSafeFrame16x9] = useState(false);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState<boolean>(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 768 : true)
  );
  const [zenMode, setZenMode] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'brush' | 'layers' | 'lightbox' | 'cutout'>('brush');
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [liveSync3D, setLiveSync3D] = useState(false);
  const [previewAnimCamera, setPreviewAnimCamera] = useState(true);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [audioMuted, setAudioMuted] = useState(false);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const brushImportInputRef = useRef<HTMLInputElement | null>(null);
  const floatingRefInputRef = useRef<HTMLInputElement | null>(null);

  // Imported custom brushes (Krita .kpp/.bundle, GIMP .gbr, Photoshop .abr, PNG) + vector texture
  const [customBrushes, setCustomBrushes] = useState<CustomBrushTip[]>(() => loadStoredCustomBrushes());
  const [vectorPreset, setVectorPreset] = useState<BrushPresetId>('pencil_2b');
  const [vectorInheritCustom, setVectorInheritCustom] = useState<boolean>(true);
  const [showManualBrushTuning, setShowManualBrushTuning] = useState<boolean>(false);
  const [exportDpi, setExportDpi] = useState<number>(300);
  const [exportTransparentFrames, setExportTransparentFrames] = useState<boolean>(true);
  const [floatingRefs, setFloatingRefs] = useState<FloatingRefBoardItem[]>([]);
  const [showFloatingRefs, setShowFloatingRefs] = useState(true);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Interactive Free-Transform overlay for imported 3D poses, images, or active layer
  const [pendingTransform, setPendingTransform] = useState<{
    img: HTMLImageElement | HTMLCanvasElement;
    cx: number;
    cy: number;
    w: number;
    h: number;
    scale: number;
    rot: number;
    flipped: boolean;
    backupSnapshot?: { frameId: string; layerId: string; imageData: ImageData };
  } | null>(null);

  // Perspective 1/2/3-point + Locked Level + Free Parallel Angle + Static Dashed Visual Level
  const [perspGuide, setPerspGuide] = useState<PerspectiveGuideState>({
    enabled: false,
    mode: '2pt',
    horizonY: 0.42,
    vp1: { x: 0.14, y: 0.42 },
    vp2: { x: 0.86, y: 0.42 },
    vp3: { x: 0.5, y: 0.92 },
    snapToGuide: true,
    showRuleOfThirds: false,
    levelRule: { enabled: false, axis: 'h' },
    parallelRule: { enabled: false, angleDeg: -35 },
    visualLevel: { enabled: false, x: 0.5, y: 0.5, angleDeg: 0 },
  });
  const perspDragRef = useRef<'vp1' | 'vp2' | 'vp3' | 'horizon' | 'visualLevel' | null>(null);

  // Layer free transform / move / scale state
  const layerTransformDragRef = useRef<{
    startX: number;
    startY: number;
    dx: number;
    dy: number;
    snapshot: HTMLCanvasElement;
  } | null>(null);

  // Vector selection & node editing state
  const [selectedVec, setSelectedVec] = useState<{ strokeIdx: number; nodeIdx: number } | null>(null);
  const activeVectorStrokeRef = useRef<VectorStroke | null>(null);
  const vectorDragRef = useRef<
    | { kind: 'node'; strokeIdx: number; nodeIdx: number }
    | { kind: 'move'; strokeIdx: number; startX: number; startY: number; origPoints: { x: number; y: number; p: number }[] }
    | null
  >(null);

  const [lightbox, setLightbox] = useState<LightboxState>({
    src: null,
    frames: [],
    syncWithTimeline: false,
    name: '',
    opacity: 0.35,
    scale: 1,
    x: 0,
    y: 0,
    rotation: 0,
    visible: true,
  });
  const lightboxImgRef = useRef<HTMLImageElement | null>(null);
  const lightboxCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  // Cut-out Rig 2D
  const [cutoutRig, setCutoutRig] = useState<CutoutRigState>(() =>
    createDefaultCutoutRig(640, 800)
  );
  const [cutoutEase, setCutoutEase] = useState<EaseType>('easeInOut');
  const [newBoneName, setNewBoneName] = useState('Capa / Peça');
  const [cutoutWorkshopOpen, setCutoutWorkshopOpen] = useState(false);
  const [cutoutClearOnCapture, setCutoutClearOnCapture] = useState(true);
  const [hasSelectionRect, setHasSelectionRect] = useState(false);

  // 2D Frame Interpolation / Tweening Assistant
  const [tweenModalOpen, setTweenModalOpen] = useState(false);
  const [tweenMode, setTweenMode] = useState<'vectors' | 'layer' | 'cutout'>('vectors');
  const [tweenFromIdx, setTweenFromIdx] = useState(0);
  const [tweenToIdx, setTweenToIdx] = useState(1);
  const [tweenCount, setTweenCount] = useState(4);
  const [tweenEase, setTweenEase] = useState<EaseType>('easeInOut');
  const [tweenDx, setTweenDx] = useState(80);
  const [tweenDy, setTweenDy] = useState(0);
  const [tweenRot, setTweenRot] = useState(0);
  const [tweenScalePct, setTweenScalePct] = useState(100);
  const [tweenOpacityPct, setTweenOpacityPct] = useState(100);

  // Undo / Redo stacks
  const undoStackRef = useRef<HistoryEntry[]>([]);
  const redoStackRef = useRef<HistoryEntry[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);

  // Stroke & Interaction refs
  const strokeEngineRef = useRef(new OrganicBrushStroke());
  const mirrorEngineRef = useRef(new OrganicBrushStroke());
  const drawingRef = useRef(false);
  const activePenIdRef = useRef<number | null>(null);
  const spacePressedRef = useRef(false);
  const panDragRef = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const lineStartRef = useRef<{ x: number; y: number } | null>(null);
  const lineEndRef = useRef<{ x: number; y: number } | null>(null);
  const strokeStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPtrRef = useRef<{ x: number; y: number; t: number; p: number }>({
    x: 0,
    y: 0,
    t: 0,
    p: 0.72,
  });
  const selectionRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const selectStartRef = useRef<{ x: number; y: number } | null>(null);
  const movingSelRef = useRef<{
    startX: number;
    startY: number;
    origRect: { x: number; y: number; w: number; h: number };
    patch: HTMLCanvasElement;
  } | null>(null);

  const touchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureStartRef = useRef<{
    dist: number;
    angle: number;
    midX: number;
    midY: number;
    zoom: number;
    rot: number;
    vx: number;
    vy: number;
    time: number;
    moved: boolean;
  } | null>(null);

  const cutoutDragRef = useRef<
    | { kind: 'ik'; key: CutoutIKKey }
    | { kind: 'root'; startX: number; startY: number; origX: number; origY: number }
    | { kind: 'fk'; boneId: string; jointX: number; jointY: number; startPtrAngle: number; origBoneAngle: number }
    | null
  >(null);

  const [thumbTick, setThumbTick] = useState(0);

  const getLayerCanvas = useCallback(
    (frameId: string, layerId: string): HTMLCanvasElement => {
      const key = `${frameId}:${layerId}`;
      let c = layerBuffersRef.current.get(key);
      if (!c) {
        c = makeBlankCanvas(canvasW, canvasH);
        layerBuffersRef.current.set(key, c);
      }
      return c;
    },
    [canvasW, canvasH]
  );

  const evaluateCameraAtFrame = useCallback(
    (frameIdx: number): AnimCamera2D => {
      const def: AnimCamera2D = { x: 0, y: 0, zoom: 1, rot: 0 };
      if (!frames.length) return def;
      const cur = frames[frameIdx];
      if (cur?.camera) return cur.camera;

      const keys = frames
        .map((f, idx) => (f.camera ? { idx, cam: f.camera } : null))
        .filter((k): k is { idx: number; cam: AnimCamera2D } => k !== null);
      if (!keys.length) return def;

      let prev: { idx: number; cam: AnimCamera2D } | null = null;
      let next: { idx: number; cam: AnimCamera2D } | null = null;
      for (const k of keys) {
        if (k.idx <= frameIdx) prev = k;
        if (k.idx >= frameIdx && !next) next = k;
      }
      if (prev && next && prev.idx !== next.idx) {
        const t = (frameIdx - prev.idx) / (next.idx - prev.idx);
        const lerp = (a: number, b: number) => a + (b - a) * t;
        return {
          x: lerp(prev.cam.x, next.cam.x),
          y: lerp(prev.cam.y, next.cam.y),
          zoom: lerp(prev.cam.zoom, next.cam.zoom),
          rot: lerp(prev.cam.rot, next.cam.rot),
        };
      }
      return (prev || next)!.cam;
    },
    [frames]
  );

  const applyCameraCtx = (ctx: CanvasRenderingContext2D, cam: AnimCamera2D, w: number, h: number) => {
    ctx.translate(w / 2, h / 2);
    ctx.rotate((cam.rot * Math.PI) / 180);
    ctx.scale(Math.max(0.25, cam.zoom), Math.max(0.25, cam.zoom));
    ctx.translate(-w / 2 - cam.x, -h / 2 - cam.y);
  };

  const composeFrameToCtx = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      frameIdx: number,
      opts: { includePaper: boolean; includeCutout: boolean; drawRigOverlay: boolean; drawVectorNodes?: boolean }
    ) => {
      const fr = frames[frameIdx];
      if (!fr) return;
      if (opts.includePaper) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasW, canvasH);
      }
      for (const layer of fr.layers) {
        if (!layer.visible) continue;
        const buf = getLayerCanvas(fr.id, layer.id);
        ctx.save();
        ctx.globalAlpha = layer.opacity;
        ctx.globalCompositeOperation = layer.blendMode;
        ctx.drawImage(buf, 0, 0);
        ctx.restore();
      }
      // Render editable Vector Textured Strokes for this frame
      const vecs = fr.vectors || [];
      if (vecs.length > 0) {
        renderVectorStrokesToCtx(
          ctx,
          vecs,
          Boolean(opts.drawVectorNodes),
          selectedVec?.strokeIdx ?? -1,
          selectedVec?.nodeIdx ?? -1
        );
      }
      if (opts.includeCutout && cutoutRig.enabled) {
        const evaluated =
          cutoutRig.keyframes.length > 0 && !cutoutDragRef.current
            ? evaluateCutoutRigAtFrame(cutoutRig, frameIdx)
            : { ...cutoutRig, bones: applyAllIK2D(cutoutRig) };
        renderCutoutRigToContext(ctx, evaluated, opts.drawRigOverlay);
      }
    },
    [frames, canvasW, canvasH, getLayerCanvas, cutoutRig, selectedVec]
  );

  const renderStage = useCallback(() => {
    const stage = stageCanvasRef.current;
    if (!stage) return;
    const ctx = stage.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasW, canvasH);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);

    const activeCam = evaluateCameraAtFrame(activeFrameIndex);
    const hasCustomCam =
      Math.abs(activeCam.x) > 0.01 ||
      Math.abs(activeCam.y) > 0.01 ||
      Math.abs(activeCam.zoom - 1) > 0.001 ||
      Math.abs(activeCam.rot) > 0.01;
    const applyStageCam = (previewAnimCamera || playing) && hasCustomCam;

    ctx.save();
    if (applyStageCam) {
      applyCameraCtx(ctx, activeCam, canvasW, canvasH);
    }

    // Lightbox reference
    if (lightbox.visible && lightboxImgRef.current && lightboxImgRef.current.complete) {
      const img = lightboxImgRef.current;
      const sc = Math.min(canvasW / img.width, canvasH / img.height) * lightbox.scale;
      const rw = img.width * sc;
      const rh = img.height * sc;
      ctx.save();
      ctx.globalAlpha = lightbox.opacity;
      ctx.translate(canvasW / 2 + lightbox.x, canvasH / 2 + lightbox.y);
      ctx.rotate((lightbox.rotation * Math.PI) / 180);
      ctx.drawImage(img, -rw / 2, -rh / 2, rw, rh);
      ctx.restore();
    }

    // Onion skin previous (1..5 frames back with progressive falloff)
    if (onionPrevCount > 0 && activeFrameIndex > 0 && !playing) {
      for (let d = onionPrevCount; d >= 1; d--) {
        const targetIdx = activeFrameIndex - d;
        if (targetIdx < 0) continue;
        const off = makeBlankCanvas(canvasW, canvasH);
        const octx = off.getContext('2d')!;
        composeFrameToCtx(octx, targetIdx, {
          includePaper: false,
          includeCutout: true,
          drawRigOverlay: false,
        });
        octx.globalCompositeOperation = 'source-atop';
        octx.fillStyle = 'rgba(56, 189, 248, 0.72)';
        octx.fillRect(0, 0, canvasW, canvasH);
        ctx.save();
        ctx.globalAlpha = Math.max(0.08, 0.34 / (1 + (d - 1) * 0.75));
        ctx.drawImage(off, 0, 0);
        ctx.restore();
      }
    }

    // Onion skin next (1..5 posterior frames — works even when activeFrameIndex === 0!)
    if (onionNextCount > 0 && activeFrameIndex < frames.length - 1 && !playing) {
      for (let d = onionNextCount; d >= 1; d--) {
        const targetIdx = activeFrameIndex + d;
        if (targetIdx >= frames.length) continue;
        const off = makeBlankCanvas(canvasW, canvasH);
        const octx = off.getContext('2d')!;
        composeFrameToCtx(octx, targetIdx, {
          includePaper: false,
          includeCutout: true,
          drawRigOverlay: false,
        });
        octx.globalCompositeOperation = 'source-atop';
        octx.fillStyle = 'rgba(52, 211, 153, 0.72)';
        octx.fillRect(0, 0, canvasW, canvasH);
        ctx.save();
        ctx.globalAlpha = Math.max(0.08, 0.3 / (1 + (d - 1) * 0.75));
        ctx.drawImage(off, 0, 0);
        ctx.restore();
      }
    }

    composeFrameToCtx(ctx, activeFrameIndex, {
      includePaper: false,
      includeCutout: true,
      drawRigOverlay: tool === 'cutout' && !playing,
      drawVectorNodes: tool === 'vector_edit' && !playing,
    });

    // Live vector stroke currently being drawn
    if (activeVectorStrokeRef.current) {
      renderVectorStrokesToCtx(ctx, [activeVectorStrokeRef.current], false);
    }

    // Live interactive Free-Transform preview (3D poses / imported images / layer transform)
    if (pendingTransform) {
      ctx.save();
      ctx.translate(pendingTransform.cx, pendingTransform.cy);
      ctx.rotate((pendingTransform.rot * Math.PI) / 180);
      ctx.scale(
        pendingTransform.flipped ? -pendingTransform.scale : pendingTransform.scale,
        pendingTransform.scale
      );
      ctx.drawImage(
        pendingTransform.img,
        -pendingTransform.w / 2,
        -pendingTransform.h / 2,
        pendingTransform.w,
        pendingTransform.h
      );
      ctx.restore();
    }

    // Moving selection preview
    if (movingSelRef.current && selectionRef.current) {
      ctx.drawImage(
        movingSelRef.current.patch,
        selectionRef.current.x,
        selectionRef.current.y
      );
    }

    // Straight line / FX speed line preview
    if (lineStartRef.current && lineEndRef.current) {
      ctx.save();
      ctx.strokeStyle = tool === 'fx_speed' ? '#38bdf8' : brush.color;
      ctx.lineWidth = tool === 'fx_speed' ? 2 : brush.size;
      ctx.lineCap = 'round';
      ctx.globalAlpha = tool === 'fx_speed' ? 0.85 : brush.opacity;
      if (tool === 'fx_speed') ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.moveTo(lineStartRef.current.x, lineStartRef.current.y);
      ctx.lineTo(lineEndRef.current.x, lineEndRef.current.y);
      ctx.stroke();
      ctx.restore();
    }

    // Viewfinder box when camera is customized but live-preview is paused for off-screen drawing
    if (!playing && !previewAnimCamera && hasCustomCam) {
      ctx.save();
      ctx.translate(canvasW / 2 + activeCam.x, canvasH / 2 + activeCam.y);
      ctx.rotate((-activeCam.rot * Math.PI) / 180);
      const z = Math.max(0.25, activeCam.zoom);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 5]);
      ctx.strokeRect(-canvasW / (2 * z), -canvasH / (2 * z), canvasW / z, canvasH / z);
      ctx.restore();
    }

    // Hover brush cursor inside world camera coordinates when live preview is active
    if (!playing && applyStageCam && hoverCanvasPtRef.current && (tool in BRUSH_PRESETS || tool === 'vector_pencil' || tool === 'vector_ink')) {
      const hp = hoverCanvasPtRef.current;
      const diam = tool === 'eraser' ? brush.eraserSize : brush.size;
      ctx.save();
      ctx.strokeStyle = tool === 'eraser' ? 'rgba(239, 68, 68, 0.85)' : 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1.1 / Math.max(0.25, activeCam.zoom);
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, Math.max(2, diam / 2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Perspective 1/2/3 Point & Rule of Thirds overlay
    if (!playing) {
      renderPerspectiveGuidesToCtx(ctx, canvasW, canvasH, perspGuide);
    }

    // 16:9 Anime Camera Safe-Frame & Action Margins
    if (safeFrame16x9 && !playing) {
      ctx.save();
      const targetRatio = 16 / 9;
      let camW = canvasW * 0.9;
      let camH = camW / targetRatio;
      if (camH > canvasH * 0.9) {
        camH = canvasH * 0.9;
        camW = camH * targetRatio;
      }
      const cx = (canvasW - camW) / 2;
      const cy = (canvasH - camH) / 2;
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(cx, cy, camW, camH);
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.strokeRect(cx + camW * 0.05, cy + camH * 0.05, camW * 0.9, camH * 0.9);
      ctx.restore();
    }

    // Symmetry axis guide
    if (symmetryX && !playing) {
      ctx.save();
      ctx.strokeStyle = 'rgba(79, 143, 247, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(canvasW / 2, 0);
      ctx.lineTo(canvasW / 2, canvasH);
      ctx.stroke();
      ctx.restore();
    }

    // Selection marquee
    if (selectionRef.current && !playing) {
      const s = selectionRef.current;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(s.x, s.y, s.w, s.h);
      ctx.restore();
    }

    // Brush cursor ring & Krita Stabilizer Rope tether
    if (!playing && (tool in BRUSH_PRESETS || tool === 'vector_pencil' || tool === 'vector_ink')) {
      const diam = tool === 'eraser' ? brush.eraserSize : brush.size;
      const preview = strokeEngineRef.current.getPreviewState();
      if (drawingRef.current && preview.smoothed && preview.lastRaw) {
        const dist = Math.hypot(preview.lastRaw.x - preview.smoothed.x, preview.lastRaw.y - preview.smoothed.y);
        if (dist > 3) {
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(preview.smoothed.x, preview.smoothed.y);
          ctx.lineTo(preview.lastRaw.x, preview.lastRaw.y);
          ctx.stroke();
          ctx.restore();
        }
      }
      if (
        hoverCanvasPtRef.current &&
        !(
          previewAnimCamera &&
          (() => {
            const c = evaluateCameraAtFrame(activeFrameIndex);
            return (
              Math.abs(c.x) > 0.01 ||
              Math.abs(c.y) > 0.01 ||
              Math.abs(c.zoom - 1) > 0.001 ||
              Math.abs(c.rot) > 0.01
            );
          })()
        )
      ) {
        const hp = hoverCanvasPtRef.current;
        ctx.save();
        ctx.strokeStyle = tool === 'eraser' ? 'rgba(239, 68, 68, 0.8)' : 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, Math.max(2, diam / 2), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }, [
    canvasW,
    canvasH,
    lightbox,
    onionPrevCount,
    onionNextCount,
    activeFrameIndex,
    frames.length,
    playing,
    previewAnimCamera,
    evaluateCameraAtFrame,
    composeFrameToCtx,
    tool,
    brush.color,
    brush.size,
    brush.eraserSize,
    brush.opacity,
    symmetryX,
    safeFrame16x9,
    perspGuide,
    pendingTransform,
  ]);

  useEffect(() => {
    registerCustomBrushes(customBrushes);
  }, [customBrushes]);

  useEffect(() => {
    const syncBrushes = () => setCustomBrushes(loadStoredCustomBrushes());
    window.addEventListener('kuroi-brushes-updated', syncBrushes);
    return () => window.removeEventListener('kuroi-brushes-updated', syncBrushes);
  }, []);

  useEffect(() => {
    renderStage();
  }, [renderStage, frames, cutoutRig, activeLayerIndex, thumbTick]);

  const buildFrameDataUrl = useCallback(
    (frameIdx: number, transparent = false) => {
      const out = makeBlankCanvas(canvasW, canvasH);
      const octx = out.getContext('2d')!;
      composeFrameToCtx(octx, frameIdx, {
        includePaper: !transparent,
        includeCutout: true,
        drawRigOverlay: false,
      });
      return out.toDataURL('image/png');
    },
    [canvasW, canvasH, composeFrameToCtx]
  );

  // Live Sync 2D -> 3D when scrubbing frames or editing
  useEffect(() => {
    if (!liveSync3D) return;
    onSendFrameTo3D(buildFrameDataUrl(activeFrameIndex, true));
  }, [liveSync3D, activeFrameIndex, thumbTick, buildFrameDataUrl, onSendFrameTo3D]);

  const fitCanvasToView = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const pad = window.innerWidth < 768 ? 24 : 64;
    const z = Math.min(
      (vp.clientWidth - pad) / canvasW,
      (vp.clientHeight - pad) / canvasH,
      1.25
    );
    setViewZoom(Math.max(0.25, Number(z.toFixed(2))));
    setViewX(0);
    setViewY(0);
    setViewRot(0);
  }, [canvasW, canvasH]);

  useEffect(() => {
    fitCanvasToView();
  }, [fitCanvasToView]);

  const activeLightboxSrc =
    lightbox.syncWithTimeline && lightbox.frames && lightbox.frames.length > 0
      ? lightbox.frames[Math.min(lightbox.frames.length - 1, Math.max(0, activeFrameIndex))]
      : lightbox.src;

  useEffect(() => {
    if (!activeLightboxSrc) {
      lightboxImgRef.current = null;
      renderStage();
      return;
    }
    const cached = lightboxCacheRef.current.get(activeLightboxSrc);
    if (cached && cached.complete) {
      lightboxImgRef.current = cached;
      renderStage();
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (lightboxCacheRef.current.size > 80) {
        lightboxCacheRef.current.clear();
      }
      lightboxCacheRef.current.set(activeLightboxSrc, img);
      lightboxImgRef.current = img;
      renderStage();
    };
    img.src = activeLightboxSrc;
  }, [activeLightboxSrc, renderStage]);

  const getSelectedFrameIndices = useCallback((): number[] => {
    if (!frames.length) return [];
    if (!frameRange.enabled) return frames.map((_, i) => i);
    const s = Math.max(0, Math.min(frames.length - 1, Math.min(frameRange.start, frameRange.end)));
    const e = Math.max(0, Math.min(frames.length - 1, Math.max(frameRange.start, frameRange.end)));
    const list: number[] = [];
    for (let i = s; i <= e; i++) list.push(i);
    return list;
  }, [frames, frameRange]);

  const selectLastAndCurrentFrames2D = useCallback(() => {
    if (frames.length <= 1) {
      setFrameRange({ enabled: true, start: 0, end: 0 });
      notify('Só existe 1 quadro — faixa definida em Q1.');
      return;
    }
    const lastIdx = frames.length - 1;
    const startIdx = activeFrameIndex === lastIdx ? Math.max(0, lastIdx - 1) : Math.min(activeFrameIndex, lastIdx);
    const endIdx = lastIdx;
    setFrameRange({ enabled: true, start: startIdx, end: endIdx });
    notify(`Faixa selecionada: Q${startIdx + 1} até Q${endIdx + 1} (mín. último + atual)`);
  }, [frames.length, activeFrameIndex, notify]);

  useEffect(() => {
    const audioEl = audioElemRef.current;
    if (audioEl) {
      audioEl.muted = audioMuted;
    }
    if (!playing) {
      if (audioEl && !audioEl.paused) audioEl.pause();
      return;
    }
    let stepTick = 0;
    const activeIndices = getSelectedFrameIndices();
    const expanded: number[] = [];
    activeIndices.forEach((idx) => {
      const f = frames[idx];
      if (!f) return;
      const d = Math.max(1, f.duration || 1);
      for (let k = 0; k < d; k++) expanded.push(idx);
    });
    if (expanded.length === 0) return;

    const seq = pingPong && expanded.length > 2
      ? [...expanded, ...expanded.slice(1, -1).reverse()]
      : expanded;

    if (audioEl && audioDataUrl) {
      const firstTick = Math.max(0, expanded.indexOf(activeFrameIndex));
      audioEl.currentTime = firstTick / Math.max(1, fps);
      audioEl.play().catch(() => {});
    }

    const timer = window.setInterval(() => {
      stepTick = (stepTick + 1) % seq.length;
      if (stepTick === 0 && audioEl && audioDataUrl) {
        audioEl.currentTime = 0;
        audioEl.play().catch(() => {});
      }
      setActiveFrameIndex(seq[stepTick]);
    }, 1000 / Math.max(1, fps));

    return () => {
      window.clearInterval(timer);
      if (audioEl && !audioEl.paused) audioEl.pause();
    };
  }, [playing, pingPong, frames, fps, audioDataUrl, audioMuted, getSelectedFrameIndices]);

  const pushSnapshot = useCallback(() => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const buf = getLayerCanvas(fr.id, ly.id);
    const imgData = buf.getContext('2d')!.getImageData(0, 0, canvasW, canvasH);
    undoStackRef.current.push({ kind: 'raster', frameId: fr.id, layerId: ly.id, imageData: imgData });
    if (undoStackRef.current.length > 35) undoStackRef.current.shift();
    redoStackRef.current = [];
    setUndoCount(undoStackRef.current.length);
    setRedoCount(0);
  }, [frames, activeFrameIndex, activeLayerIndex, getLayerCanvas, canvasW, canvasH]);

  const pushVectorSnapshot = useCallback(() => {
    const fr = frames[activeFrameIndex];
    if (!fr) return;
    const cloned: VectorStroke[] = JSON.parse(JSON.stringify(fr.vectors || []));
    undoStackRef.current.push({ kind: 'vectors', frameId: fr.id, vectors: cloned });
    if (undoStackRef.current.length > 35) undoStackRef.current.shift();
    redoStackRef.current = [];
    setUndoCount(undoStackRef.current.length);
    setRedoCount(0);
  }, [frames, activeFrameIndex]);

  const pushCutoutSnapshot = useCallback((rigOverride?: CutoutRigState) => {
    const cloned: CutoutRigState = JSON.parse(JSON.stringify(rigOverride || cutoutRig));
    undoStackRef.current.push({ kind: 'cutout', rig: cloned });
    if (undoStackRef.current.length > 35) undoStackRef.current.shift();
    redoStackRef.current = [];
    setUndoCount(undoStackRef.current.length);
    setRedoCount(0);
  }, [cutoutRig]);

  const pushRasterAndVectorSnapshot = useCallback(() => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const buf = getLayerCanvas(fr.id, ly.id);
    const imgData = buf.getContext('2d')!.getImageData(0, 0, canvasW, canvasH);
    const vectors: VectorStroke[] = JSON.parse(JSON.stringify(fr.vectors || []));
    undoStackRef.current.push({
      kind: 'raster_and_vectors',
      frameId: fr.id,
      layerId: ly.id,
      imageData: imgData,
      vectors,
    });
    if (undoStackRef.current.length > 35) undoStackRef.current.shift();
    redoStackRef.current = [];
    setUndoCount(undoStackRef.current.length);
    setRedoCount(0);
  }, [frames, activeFrameIndex, activeLayerIndex, getLayerCanvas, canvasW, canvasH]);

  const handleUndo = useCallback(() => {
    const entry = undoStackRef.current.pop();
    if (!entry) return;

    if (entry.kind === 'raster') {
      const buf = getLayerCanvas(entry.frameId, entry.layerId);
      const ctx = buf.getContext('2d')!;
      const current = ctx.getImageData(0, 0, canvasW, canvasH);
      redoStackRef.current.push({
        kind: 'raster',
        frameId: entry.frameId,
        layerId: entry.layerId,
        imageData: current,
      });
      ctx.putImageData(entry.imageData, 0, 0);
    } else if (entry.kind === 'vectors') {
      const targetFrame = frames.find((f) => f.id === entry.frameId);
      const curVecs: VectorStroke[] = JSON.parse(JSON.stringify(targetFrame?.vectors || []));
      redoStackRef.current.push({ kind: 'vectors', frameId: entry.frameId, vectors: curVecs });
      setFrames((prev) =>
        prev.map((f) => (f.id === entry.frameId ? { ...f, vectors: entry.vectors } : f))
      );
      setSelectedVec(null);
    } else if (entry.kind === 'cutout') {
      const curRig: CutoutRigState = JSON.parse(JSON.stringify(cutoutRig));
      redoStackRef.current.push({ kind: 'cutout', rig: curRig });
      setCutoutRig(entry.rig);
    } else if (entry.kind === 'raster_and_vectors') {
      const buf = getLayerCanvas(entry.frameId, entry.layerId);
      const ctx = buf.getContext('2d')!;
      const currentImg = ctx.getImageData(0, 0, canvasW, canvasH);
      const targetFrame = frames.find((f) => f.id === entry.frameId);
      const curVecs: VectorStroke[] = JSON.parse(JSON.stringify(targetFrame?.vectors || []));
      redoStackRef.current.push({
        kind: 'raster_and_vectors',
        frameId: entry.frameId,
        layerId: entry.layerId,
        imageData: currentImg,
        vectors: curVecs,
      });
      ctx.putImageData(entry.imageData, 0, 0);
      setFrames((prev) =>
        prev.map((f) => (f.id === entry.frameId ? { ...f, vectors: entry.vectors } : f))
      );
      setSelectedVec(null);
    }

    if ('frameId' in entry) {
      const fIdx = frames.findIndex((f) => f.id === entry.frameId);
      if (fIdx >= 0 && fIdx !== activeFrameIndex) {
        setActiveFrameIndex(fIdx);
      }
    }
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
    setThumbTick((t) => t + 1);
    renderStage();
  }, [frames, activeFrameIndex, cutoutRig, getLayerCanvas, canvasW, canvasH, renderStage]);

  const handleRedo = useCallback(() => {
    const entry = redoStackRef.current.pop();
    if (!entry) return;

    if (entry.kind === 'raster') {
      const buf = getLayerCanvas(entry.frameId, entry.layerId);
      const ctx = buf.getContext('2d')!;
      const current = ctx.getImageData(0, 0, canvasW, canvasH);
      undoStackRef.current.push({
        kind: 'raster',
        frameId: entry.frameId,
        layerId: entry.layerId,
        imageData: current,
      });
      ctx.putImageData(entry.imageData, 0, 0);
    } else if (entry.kind === 'vectors') {
      const targetFrame = frames.find((f) => f.id === entry.frameId);
      const curVecs: VectorStroke[] = JSON.parse(JSON.stringify(targetFrame?.vectors || []));
      undoStackRef.current.push({ kind: 'vectors', frameId: entry.frameId, vectors: curVecs });
      setFrames((prev) =>
        prev.map((f) => (f.id === entry.frameId ? { ...f, vectors: entry.vectors } : f))
      );
      setSelectedVec(null);
    } else if (entry.kind === 'cutout') {
      const curRig: CutoutRigState = JSON.parse(JSON.stringify(cutoutRig));
      undoStackRef.current.push({ kind: 'cutout', rig: curRig });
      setCutoutRig(entry.rig);
    } else if (entry.kind === 'raster_and_vectors') {
      const buf = getLayerCanvas(entry.frameId, entry.layerId);
      const ctx = buf.getContext('2d')!;
      const currentImg = ctx.getImageData(0, 0, canvasW, canvasH);
      const targetFrame = frames.find((f) => f.id === entry.frameId);
      const curVecs: VectorStroke[] = JSON.parse(JSON.stringify(targetFrame?.vectors || []));
      undoStackRef.current.push({
        kind: 'raster_and_vectors',
        frameId: entry.frameId,
        layerId: entry.layerId,
        imageData: currentImg,
        vectors: curVecs,
      });
      ctx.putImageData(entry.imageData, 0, 0);
      setFrames((prev) =>
        prev.map((f) => (f.id === entry.frameId ? { ...f, vectors: entry.vectors } : f))
      );
      setSelectedVec(null);
    }

    if ('frameId' in entry) {
      const fIdx = frames.findIndex((f) => f.id === entry.frameId);
      if (fIdx >= 0 && fIdx !== activeFrameIndex) {
        setActiveFrameIndex(fIdx);
      }
    }
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
    setThumbTick((t) => t + 1);
    renderStage();
  }, [frames, activeFrameIndex, cutoutRig, getLayerCanvas, canvasW, canvasH, renderStage]);

  const lastBrushRef = useRef<{ tool: Tool2D; preset: BrushPresetId; customBrushId?: string } | null>(null);

  const selectBrushPreset = useCallback((presetId: BrushPresetId) => {
    const p = BRUSH_PRESETS[presetId];
    setTool(presetId);
    setBrush((prev) => ({
      ...prev,
      preset: presetId,
      customBrushId: undefined,
      size: presetId === 'eraser' ? prev.size : p.defaultSize,
      opacity: p.defaultOpacity,
      grain: p.defaultGrain,
      smoothing: p.defaultSmoothing,
      spacingOverride: undefined,
      hardnessOverride: undefined,
      taperStrength: undefined,
      minSizeRatio: undefined,
      tipSharpness: undefined,
      scatterOverride: undefined,
      jitterAngleOverride: undefined,
      followStrokeOverride: undefined,
    }));
  }, []);

  const selectCustomBrushTip = useCallback((tip: CustomBrushTip) => {
    setBrush((prev) => ({
      ...prev,
      customBrushId: tip.id,
      grain: tip.grain,
      preset: prev.preset === 'eraser' ? 'pencil_2b' : prev.preset,
      spacingOverride: tip.spacing,
      hardnessOverride: tip.hardness,
      scatterOverride: tip.scatter,
      jitterAngleOverride: tip.jitterAngle,
      followStrokeOverride: tip.followStroke,
      taperStrength: prev.taperStrength ?? 78,
      minSizeRatio: prev.minSizeRatio ?? 0.02,
      tipSharpness: prev.tipSharpness ?? 45,
    }));
    setTool((t) => (t in BRUSH_PRESETS && t !== 'eraser' ? t : 'pencil_2b'));
  }, []);

  const handleImportBrushFiles = async (files: FileList) => {
    const imported = await importBrushFiles(files);
    if (imported.length === 0) {
      notify('Nenhum pincel reconhecido. Use .kpp, .bundle (Krita), .gbr (GIMP), .abr (Photoshop) ou .png/.webp.');
      return;
    }
    const next = [...customBrushes, ...imported];
    setCustomBrushes(next);
    saveStoredCustomBrushes(next);
    registerCustomBrushes(next);
    selectCustomBrushTip(imported[0]);
    notify(`${imported.length} pincel(is) importado(s) com sucesso!`);
  };

  const handleCaptureLayerToBrush = (category: 'brush' | 'screentone') => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const buf = getLayerCanvas(fr.id, ly.id);
    // Merge vectors temporarily if raster layer happens to be empty
    const sourceCanvas = makeBlankCanvas(canvasW, canvasH, buf);
    if ((fr.vectors?.length || 0) > 0) {
      renderVectorStrokesToCtx(sourceCanvas.getContext('2d')!, fr.vectors || [], false);
    }
    const crop = selectionRef.current && selectionRef.current.w > 4 && selectionRef.current.h > 4
      ? selectionRef.current
      : null;
    const defaultName =
      captureBrushLabel.trim() ||
      `${category === 'screentone' ? 'Retícula' : 'Traço'} ${customBrushes.length + 1}`;
    const tip = captureCanvasAsCustomBrush(sourceCanvas, defaultName, category, crop);
    if (!tip) {
      notify('Desenhe algo na camada (ou faça uma seleção) antes de capturar para a memória!');
      return;
    }
    const next = [...customBrushes, tip];
    setCustomBrushes(next);
    saveStoredCustomBrushes(next);
    registerCustomBrushes(next);
    selectCustomBrushTip(tip);
    setCaptureBrushLabel('');
    notify(
      category === 'screentone'
        ? `Retícula "${tip.name}" salva na memória! Use no Pincel normal ou no Vetor.`
        : `Pincel "${tip.name}" salvo na memória! Funciona no Pincel e no Pincel de Vetor.`
    );
  };

  const handleAddFloatingRefFiles = (files: FileList) => {
    Array.from(files).forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        const item: FloatingRefBoardItem = {
          id: uid('ref'),
          src: reader.result,
          name: file.name,
          x: 24 + (floatingRefs.length + idx) * 24,
          y: 56 + (floatingRefs.length + idx) * 24,
          w: 220,
          h: 240,
          zoom: 1,
          rot: 0,
          flipped: false,
          opacity: 0.96,
        };
        setFloatingRefs((prev) => [...prev, item]);
        setShowFloatingRefs(true);
      };
      reader.readAsDataURL(file);
    });
  };

  // Delete selected vector node
  const deleteSelectedVectorNode = useCallback(() => {
    if (!selectedVec) return;
    pushVectorSnapshot();
    setFrames((prev) =>
      prev.map((f, fi) => {
        if (fi !== activeFrameIndex) return f;
        const nextVecs = (f.vectors || [])
          .map((st, si) =>
            si === selectedVec.strokeIdx
              ? { ...st, points: st.points.filter((_, pi) => pi !== selectedVec.nodeIdx) }
              : st
          )
          .filter((st) => st.points.length > 0);
        return { ...f, vectors: nextVecs };
      })
    );
    setSelectedVec(null);
  }, [selectedVec, activeFrameIndex, pushVectorSnapshot]);

  const clearSelectionPixels = useCallback(() => {
    const sel = selectionRef.current;
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!sel || sel.w <= 4 || sel.h <= 4 || !fr || !ly) return false;
    pushSnapshot();
    const buf = getLayerCanvas(fr.id, ly.id);
    buf.getContext('2d')!.clearRect(sel.x, sel.y, sel.w, sel.h);
    selectionRef.current = null;
    setHasSelectionRect(false);
    setThumbTick((t) => t + 1);
    renderStage();
    notify('Área selecionada apagada (Ctrl+Z para desfazer).');
    return true;
  }, [frames, activeFrameIndex, activeLayerIndex, getLayerCanvas, pushSnapshot, renderStage, notify]);

  const addFrameRef = useRef<() => void>(() => {});

  // Keyboard shortcuts
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.code === 'Space') {
        spacePressedRef.current = true;
        e.preventDefault();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectionRef.current && selectionRef.current.w > 4 && selectionRef.current.h > 4) {
          e.preventDefault();
          clearSelectionPixels();
          return;
        }
        if (selectedVec && tool === 'vector_edit') {
          e.preventDefault();
          deleteSelectedVectorNode();
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const insertAt = activeFrameIndex + 1;
        setFrames((prev) => {
          const cur = prev[activeFrameIndex];
          if (!cur) return prev;
          const nfId = uid('fr');
          const newLayers = cur.layers.map((ly) => {
            const nlId = uid('ly');
            const srcBuf = getLayerCanvas(cur.id, ly.id);
            layerBuffersRef.current.set(`${nfId}:${nlId}`, makeBlankCanvas(canvasW, canvasH, srcBuf));
            return { ...ly, id: nlId };
          });
          const next = [...prev];
          next.splice(insertAt, 0, {
            id: nfId,
            name: `${cur.name} (cópia)`,
            duration: cur.duration,
            camera: cur.camera ? { ...cur.camera } : undefined,
            vectors: (cur.vectors || []).map((v) => ({
              ...v,
              id: uid('vs'),
              points: v.points.map((pt) => ({ ...pt })),
            })),
            layers: newLayers,
          });
          return next;
        });
        setCutoutRig((r) => ({
          ...r,
          keyframes: r.keyframes.map((k) =>
            k.frameIndex >= insertAt ? { ...k, frameIndex: k.frameIndex + 1 } : k
          ),
        }));
        setActiveFrameIndex(insertAt);
        notify('Quadro duplicado (Ctrl+D)');
        return;
      }

      if (e.key === 'Escape') {
        if (pendingTransform) {
          if (pendingTransform.backupSnapshot) {
            const b = pendingTransform.backupSnapshot;
            getLayerCanvas(b.frameId, b.layerId).getContext('2d')!.putImageData(b.imageData, 0, 0);
          }
          setPendingTransform(null);
        }
        selectionRef.current = null;
        setHasSelectionRect(false);
        lineStartRef.current = null;
        lineEndRef.current = null;
        setExportMenuOpen(false);
        renderStage();
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        setZenMode((z) => !z);
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'b':
          selectBrushPreset(brush.preset === 'eraser' ? 'pencil_2b' : brush.preset);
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
              preset: brush.preset === 'eraser' ? 'pencil_2b' : brush.preset,
              customBrushId: brush.customBrushId,
            };
            selectBrushPreset('eraser');
          }
          break;
        case 'l':
          setTool('line');
          break;
        case 'g':
          setTool('fill');
          break;
        case 'i':
          setTool('eyedropper');
          break;
        case 'm':
          setTool('select');
          break;
        case 'k':
          setCutoutRig((r) => ({ ...r, enabled: true }));
          setTool('cutout');
          setInspectorTab('cutout');
          break;
        case 'n':
          addFrameRef.current();
          notify('Novo quadro criado (N)');
          break;
        case '5':
          setViewRot(0);
          notify('Rotação da folha zerada (5)');
          break;
        case 'f':
          fitCanvasToView();
          break;
        case 'h':
          setZenMode((z) => !z);
          break;
        case 'r':
          setViewRot((r) => (e.shiftKey ? r - 15 : r + 15));
          break;
        case '=':
        case '+':
          setViewZoom((z) => Math.min(5, Number((z * 1.15).toFixed(2))));
          break;
        case '-':
          setViewZoom((z) => Math.max(0.2, Number((z * 0.87).toFixed(2))));
          break;
        case 'x':
          setSymmetryX((s) => {
            notify(!s ? 'Simetria X ligada (X)' : 'Simetria X desligada (X)');
            return !s;
          });
          break;
        case 'o':
          setOnionPrevCount((v) => (v > 0 ? 0 : 1));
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
        case 'arrowleft':
          setActiveFrameIndex((i) => Math.max(0, i - 1));
          break;
        case 'arrowright':
          setActiveFrameIndex((i) => Math.min(frames.length - 1, i + 1));
          break;
        case 'enter':
          setPlaying((p) => !p);
          break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spacePressedRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    active,
    activeFrameIndex,
    brush.preset,
    brush.customBrushId,
    canvasW,
    canvasH,
    clearSelectionPixels,
    frames.length,
    getLayerCanvas,
    handleUndo,
    handleRedo,
    pendingTransform,
    renderStage,
    selectBrushPreset,
    selectedVec,
    tool,
    deleteSelectedVectorNode,
    fitCanvasToView,
    notify,
  ]);

  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const stage = stageCanvasRef.current;
      if (!stage) return { x: 0, y: 0 };
      const r = stage.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const rad = (-viewRot * Math.PI) / 180;
      let ux = (dx * Math.cos(rad) - dy * Math.sin(rad)) / viewZoom + canvasW / 2;
      let uy = (dx * Math.sin(rad) + dy * Math.cos(rad)) / viewZoom + canvasH / 2;

      if (previewAnimCamera) {
        const cam = evaluateCameraAtFrame(activeFrameIndex);
        const hasCam =
          Math.abs(cam.x) > 0.01 ||
          Math.abs(cam.y) > 0.01 ||
          Math.abs(cam.zoom - 1) > 0.001 ||
          Math.abs(cam.rot) > 0.01;
        if (hasCam) {
          const z = Math.max(0.25, cam.zoom);
          const cdx = (ux - canvasW / 2) / z;
          const cdy = (uy - canvasH / 2) / z;
          const crad = (-cam.rot * Math.PI) / 180;
          ux = cdx * Math.cos(crad) - cdy * Math.sin(crad) + canvasW / 2 + cam.x;
          uy = cdx * Math.sin(crad) + cdy * Math.cos(crad) + canvasH / 2 + cam.y;
        }
      }
      return { x: ux, y: uy };
    },
    [viewRot, viewZoom, canvasW, canvasH, previewAnimCamera, activeFrameIndex, evaluateCameraAtFrame]
  );

  const readPressure = (e: React.PointerEvent, distMoved = 0, dt = 16, prevP = 0.72) => {
    return computePointerPressure(e, distMoved, dt, prevP);
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (playing) return;

    if (e.pointerType === 'touch') {
      touchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePenIdRef.current !== null) return;

      if (touchesRef.current.size === 2) {
        drawingRef.current = false;
        const pts = [...touchesRef.current.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
        gestureStartRef.current = {
          dist,
          angle,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          zoom: viewZoom,
          rot: viewRot,
          vx: viewX,
          vy: viewY,
          time: performance.now(),
          moved: false,
        };
        return;
      }
    }

    if (e.pointerType === 'pen') {
      activePenIdRef.current = e.pointerId;
    }

    if (spacePressedRef.current || e.button === 1 || (e.pointerType === 'pen' && e.button === 2)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      panDragRef.current = { x: e.clientX, y: e.clientY, vx: viewX, vy: viewY };
      return;
    }

    const p = screenToCanvas(e.clientX, e.clientY);

    // Dashed Visual Level Handle + Perspective VP Handle dragging
    if (tool === 'guide') {
      if (perspGuide.visualLevel?.enabled) {
        const vx = perspGuide.visualLevel.x * canvasW;
        const vy = perspGuide.visualLevel.y * canvasH;
        if (Math.hypot(p.x - vx, p.y - vy) < 26) {
          e.currentTarget.setPointerCapture(e.pointerId);
          perspDragRef.current = 'visualLevel';
          return;
        }
      }
      if (perspGuide.enabled && perspGuide.mode !== 'off') {
        const checkPt = (vx: number, vy: number) =>
          Math.hypot(p.x - Math.max(12, Math.min(canvasW - 12, vx * canvasW)), p.y - Math.max(12, Math.min(canvasH - 12, vy * canvasH))) < 22;
        if (checkPt(perspGuide.vp1.x, perspGuide.horizonY)) {
          e.currentTarget.setPointerCapture(e.pointerId);
          perspDragRef.current = 'vp1';
          return;
        }
        if ((perspGuide.mode === '2pt' || perspGuide.mode === '3pt') && checkPt(perspGuide.vp2.x, perspGuide.horizonY)) {
          e.currentTarget.setPointerCapture(e.pointerId);
          perspDragRef.current = 'vp2';
          return;
        }
        if (perspGuide.mode === '3pt' && checkPt(perspGuide.vp3.x, perspGuide.vp3.y)) {
          e.currentTarget.setPointerCapture(e.pointerId);
          perspDragRef.current = 'vp3';
          return;
        }
        if (Math.abs(p.y - perspGuide.horizonY * canvasH) < 14) {
          e.currentTarget.setPointerCapture(e.pointerId);
          perspDragRef.current = 'horizon';
          return;
        }
      }
      // Clicking/dragging on canvas with Régua tool places & moves the Visual Dashed Level
      e.currentTarget.setPointerCapture(e.pointerId);
      perspDragRef.current = 'visualLevel';
      setPerspGuide((pg) => ({
        ...pg,
        visualLevel: {
          enabled: true,
          x: Math.max(0.02, Math.min(0.98, p.x / canvasW)),
          y: Math.max(0.02, Math.min(0.98, p.y / canvasH)),
          angleDeg: pg.visualLevel?.angleDeg ?? 0,
        },
      }));
      return;
    }

    // Vector Node Editor
    if (tool === 'vector_edit') {
      const vecs = frames[activeFrameIndex]?.vectors || [];
      let best: { strokeIdx: number; nodeIdx: number } | null = null;
      let bestDist = 16;
      vecs.forEach((st, si) => {
        st.points.forEach((pt, pi) => {
          const d = Math.hypot(pt.x - p.x, pt.y - p.y);
          if (d < bestDist) {
            bestDist = d;
            best = { strokeIdx: si, nodeIdx: pi };
          }
        });
      });
      setSelectedVec(best);
      if (best) {
        pushVectorSnapshot();
        e.currentTarget.setPointerCapture(e.pointerId);
        vectorDragRef.current = { kind: 'node', ...(best as { strokeIdx: number; nodeIdx: number }) };
      }
      return;
    }

    // Move Whole Vector Stroke
    if (tool === 'vector_move') {
      const vecs = frames[activeFrameIndex]?.vectors || [];
      let bestIdx = -1;
      let bestDist = 20;
      vecs.forEach((st, si) => {
        st.points.forEach((pt) => {
          const d = Math.hypot(pt.x - p.x, pt.y - p.y);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = si;
          }
        });
      });
      if (bestIdx >= 0) {
        pushVectorSnapshot();
        e.currentTarget.setPointerCapture(e.pointerId);
        vectorDragRef.current = {
          kind: 'move',
          strokeIdx: bestIdx,
          startX: p.x,
          startY: p.y,
          origPoints: vecs[bestIdx].points.map((pt) => ({ ...pt })),
        };
        setSelectedVec({ strokeIdx: bestIdx, nodeIdx: 0 });
      }
      return;
    }

    // Vector Freehand Drawing (Lápis Vetorizado c/ Textura OR Nanquim Vetor — herda pincéis importados e ajustes manuais)
    if (tool === 'vector_pencil' || tool === 'vector_ink') {
      e.currentTarget.setPointerCapture(e.pointerId);
      drawingRef.current = true;
      strokeStartRef.current = { x: p.x, y: p.y };
      const initPress = readPressure(e, 0, 16, 0.72);
      lastPtrRef.current = { x: p.x, y: p.y, t: performance.now(), p: initPress };
      const inheritTipId = vectorInheritCustom ? brush.customBrushId : undefined;
      activeVectorStrokeRef.current = {
        id: uid('vs'),
        points: [{ x: p.x, y: p.y, p: initPress }],
        color: brush.color,
        size: brush.size,
        opacity: brush.opacity,
        textured: tool === 'vector_pencil' || Boolean(inheritTipId),
        grain: brush.grain,
        preset: tool === 'vector_ink' ? 'fineliner' : vectorPreset,
        customBrushId: inheritTipId,
        spacingOverride: brush.spacingOverride,
        hardnessOverride: brush.hardnessOverride,
        taperStrength: brush.taperStrength ?? 85,
        minSizeRatio: brush.minSizeRatio ?? (tool === 'vector_ink' ? 0.012 : 0.03),
        tipSharpness: brush.tipSharpness ?? (tool === 'vector_ink' ? 68 : 30),
        scatterOverride: brush.scatterOverride,
        jitterAngleOverride: brush.jitterAngleOverride,
        followStrokeOverride: brush.followStrokeOverride,
      };
      renderStage();
      return;
    }

    // Cut-Out Rig 2D interaction
    if (tool === 'cutout') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const solvedBones = applyAllIK2D(cutoutRig);
      const world = computeCutoutWorldTransforms(solvedBones, cutoutRig.rootOffset);

      for (const ikKey of ['handL', 'handR', 'footL', 'footR'] as CutoutIKKey[]) {
        const ik = cutoutRig.ikTargets[ikKey];
        if (!ik.enabled) continue;
        if (Math.hypot(p.x - ik.x, p.y - ik.y) < 22) {
          pushCutoutSnapshot();
          cutoutDragRef.current = { kind: 'ik', key: ikKey };
          return;
        }
      }

      const pelvisW = world.get('pelvis');
      if (pelvisW && (Math.hypot(p.x - pelvisW.startX, p.y - pelvisW.startY) < 20 || e.shiftKey)) {
        pushCutoutSnapshot();
        cutoutDragRef.current = {
          kind: 'root',
          startX: p.x,
          startY: p.y,
          origX: cutoutRig.rootOffset.x,
          origY: cutoutRig.rootOffset.y,
        };
        setCutoutRig((r) => ({ ...r, selectedBoneId: 'pelvis' }));
        return;
      }

      let bestBoneId: string | null = null;
      let bestDist = 28;
      for (const b of solvedBones) {
        const w = world.get(b.id);
        if (!w) continue;
        const dx = w.endX - w.startX;
        const dy = w.endY - w.startY;
        const lenSq = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((p.x - w.startX) * dx + (p.y - w.startY) * dy) / lenSq));
        const d = Math.hypot(p.x - (w.startX + t * dx), p.y - (w.startY + t * dy));
        if (d < bestDist) {
          bestDist = d;
          bestBoneId = b.id;
        }
      }

      if (bestBoneId) {
        pushCutoutSnapshot();
        const w = world.get(bestBoneId)!;
        const bone = solvedBones.find((b) => b.id === bestBoneId)!;
        const startPtrAngle = (Math.atan2(p.y - w.startY, p.x - w.startX) * 180) / Math.PI;
        setCutoutRig((r) => ({ ...r, selectedBoneId: bestBoneId }));
        cutoutDragRef.current = {
          kind: 'fk',
          boneId: bestBoneId,
          jointX: w.startX,
          jointY: w.startY,
          startPtrAngle,
          origBoneAngle: bone.angle,
        };
      }
      return;
    }

    if (tool === 'eyedropper') {
      const stageCtx = stageCanvasRef.current?.getContext('2d');
      if (stageCtx) {
        const px = Math.max(0, Math.min(canvasW - 1, Math.floor(p.x)));
        const py = Math.max(0, Math.min(canvasH - 1, Math.floor(p.y)));
        const d = stageCtx.getImageData(px, py, 1, 1).data;
        const hex =
          '#' +
          [d[0], d[1], d[2]]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('');
        setBrush((b) => ({ ...b, color: hex }));
        notify(`Cor capturada: ${hex.toUpperCase()}`);
      }
      return;
    }

    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    if (ly.locked) {
      notify('A camada selecionada está bloqueada.');
      return;
    }

    const buf = getLayerCanvas(fr.id, ly.id);
    const ctx = buf.getContext('2d')!;

    // Transform whole active layer position smoothly on canvas
    if (tool === 'transform_layer') {
      e.currentTarget.setPointerCapture(e.pointerId);
      pushSnapshot();
      const snap = makeBlankCanvas(canvasW, canvasH, buf);
      layerTransformDragRef.current = { startX: p.x, startY: p.y, dx: 0, dy: 0, snapshot: snap };
      return;
    }

    // Manga FX: Radial Focus Lines
    if (tool === 'fx_focus') {
      pushSnapshot();
      ctx.save();
      ctx.globalCompositeOperation = ly.alphaLock ? 'source-atop' : 'source-over';
      stampFocusLinesToCtx(ctx, p.x, p.y, brush.color, 95, 92);
      ctx.restore();
      setThumbTick((t) => t + 1);
      renderStage();
      notify('Linhas de foco aplicadas na camada!');
      return;
    }

    // Manga FX: Impact Starburst Flash
    if (tool === 'fx_impact') {
      pushSnapshot();
      ctx.save();
      ctx.globalCompositeOperation = ly.alphaLock ? 'source-atop' : 'source-over';
      stampImpactFlashToCtx(ctx, p.x, p.y, brush.color, Math.max(60, brush.size * 10));
      ctx.restore();
      setThumbTick((t) => t + 1);
      renderStage();
      notify('Flash de impacto aplicado na camada!');
      return;
    }

    // Manga FX: Energy / Aura Particles
    if (tool === 'fx_aura') {
      pushSnapshot();
      ctx.save();
      ctx.globalCompositeOperation = ly.alphaLock ? 'source-atop' : 'source-over';
      stampAuraParticlesToCtx(ctx, p.x, p.y, brush.color, Math.max(55, brush.size * 9));
      ctx.restore();
      setThumbTick((t) => t + 1);
      renderStage();
      notify('Partículas de aura/energia aplicadas!');
      return;
    }

    // Manga FX: Directional Speed Lines (drag)
    if (tool === 'fx_speed') {
      e.currentTarget.setPointerCapture(e.pointerId);
      lineStartRef.current = p;
      lineEndRef.current = p;
      renderStage();
      return;
    }

    if (tool === 'fill') {
      pushSnapshot();
      floodFillCanvas(ctx, p.x, p.y, brush.color, 36, Boolean(ly.alphaLock));
      setThumbTick((t) => t + 1);
      renderStage();
      return;
    }

    if (tool === 'select') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const sel = selectionRef.current;
      if (
        sel &&
        sel.w > 4 &&
        sel.h > 4 &&
        p.x >= sel.x &&
        p.x <= sel.x + sel.w &&
        p.y >= sel.y &&
        p.y <= sel.y + sel.h
      ) {
        pushSnapshot();
        const patch = makeBlankCanvas(Math.ceil(sel.w), Math.ceil(sel.h));
        patch
          .getContext('2d')!
          .drawImage(buf, sel.x, sel.y, sel.w, sel.h, 0, 0, patch.width, patch.height);
        ctx.clearRect(sel.x, sel.y, sel.w, sel.h);
        movingSelRef.current = {
          startX: p.x,
          startY: p.y,
          origRect: { ...sel },
          patch,
        };
        renderStage();
        return;
      }
      selectStartRef.current = p;
      selectionRef.current = { x: p.x, y: p.y, w: 0, h: 0 };
      renderStage();
      return;
    }

    if (tool === 'line') {
      e.currentTarget.setPointerCapture(e.pointerId);
      lineStartRef.current = p;
      lineEndRef.current = p;
      renderStage();
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    pushSnapshot();
    drawingRef.current = true;
    strokeStartRef.current = { x: p.x, y: p.y };
    const initPress = readPressure(e, 0, 16, 0.72);
    lastPtrRef.current = { x: p.x, y: p.y, t: performance.now(), p: initPress };

    const isPenEraserEnd = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
    const activeSettings: BrushSettings = isPenEraserEnd
      ? { ...brush, preset: 'eraser', customBrushId: undefined }
      : { ...brush, preset: tool as BrushPresetId };

    strokeEngineRef.current.begin(
      ctx,
      { x: p.x, y: p.y, pressure: initPress },
      activeSettings,
      Boolean(ly.alphaLock)
    );

    if (symmetryX) {
      mirrorEngineRef.current.begin(
        ctx,
        { x: canvasW - p.x, y: p.y, pressure: initPress },
        activeSettings,
        Boolean(ly.alphaLock)
      );
    }

    renderStage();
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && touchesRef.current.has(e.pointerId)) {
      touchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchesRef.current.size === 2 && gestureStartRef.current) {
        const pts = [...touchesRef.current.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const g = gestureStartRef.current;
        if (Math.hypot(midX - g.midX, midY - g.midY) > 8 || Math.abs(dist - g.dist) > 8) {
          g.moved = true;
        }
        const newZoom = Math.max(0.2, Math.min(5, g.zoom * (dist / Math.max(10, g.dist))));
        setViewZoom(newZoom);
        setViewX(g.vx + (midX - g.midX));
        setViewY(g.vy + (midY - g.midY));
        setViewRot(g.rot + (angle - g.angle));
        return;
      }
    }

    if (panDragRef.current) {
      setViewX(panDragRef.current.vx + (e.clientX - panDragRef.current.x));
      setViewY(panDragRef.current.vy + (e.clientY - panDragRef.current.y));
      return;
    }

    const p = screenToCanvas(e.clientX, e.clientY);
    hoverCanvasPtRef.current = p;

    if (perspDragRef.current) {
      const target = perspDragRef.current;
      const nx = Math.max(-0.5, Math.min(1.5, p.x / canvasW));
      const ny = Math.max(0.05, Math.min(0.95, p.y / canvasH));
      setPerspGuide((pg) => {
        if (target === 'visualLevel') {
          return {
            ...pg,
            visualLevel: {
              enabled: true,
              x: Math.max(0.02, Math.min(0.98, p.x / canvasW)),
              y: Math.max(0.02, Math.min(0.98, p.y / canvasH)),
              angleDeg: pg.visualLevel?.angleDeg ?? 0,
            },
          };
        }
        if (target === 'vp1') return { ...pg, vp1: { x: nx, y: pg.horizonY } };
        if (target === 'vp2') return { ...pg, vp2: { x: nx, y: pg.horizonY } };
        if (target === 'vp3') return { ...pg, vp3: { x: nx, y: Math.max(-0.5, Math.min(1.8, p.y / canvasH)) } };
        return { ...pg, horizonY: ny, vp1: { ...pg.vp1, y: ny }, vp2: { ...pg.vp2, y: ny } };
      });
      return;
    }

    if (layerTransformDragRef.current) {
      const ld = layerTransformDragRef.current;
      const fr = frames[activeFrameIndex];
      const ly = fr?.layers[activeLayerIndex];
      if (fr && ly) {
        const dx = p.x - ld.startX;
        const dy = p.y - ld.startY;
        ld.dx = dx;
        ld.dy = dy;
        const buf = getLayerCanvas(fr.id, ly.id);
        const lctx = buf.getContext('2d')!;
        lctx.clearRect(0, 0, canvasW, canvasH);
        lctx.drawImage(ld.snapshot, dx, dy);
        renderStage();
      }
      return;
    }

    if (vectorDragRef.current) {
      const vd = vectorDragRef.current;
      setFrames((prev) =>
        prev.map((f, fi) => {
          if (fi !== activeFrameIndex) return f;
          const nextVecs = (f.vectors || []).map((st, si) => {
            if (si !== vd.strokeIdx) return st;
            if (vd.kind === 'node') {
              return {
                ...st,
                points: st.points.map((pt, pi) =>
                  pi === vd.nodeIdx ? { ...pt, x: p.x, y: p.y } : pt
                ),
              };
            } else {
              const dx = p.x - vd.startX;
              const dy = p.y - vd.startY;
              return {
                ...st,
                points: vd.origPoints.map((pt) => ({ ...pt, x: pt.x + dx, y: pt.y + dy })),
              };
            }
          });
          return { ...f, vectors: nextVecs };
        })
      );
      return;
    }

    if (drawingRef.current && activeVectorStrokeRef.current) {
      const pts = activeVectorStrokeRef.current.points;
      const last = pts[pts.length - 1];
      const now = performance.now();
      const distMoved = Math.hypot(p.x - lastPtrRef.current.x, p.y - lastPtrRef.current.y);
      const press = readPressure(e, distMoved, now - lastPtrRef.current.t, lastPtrRef.current.p);
      lastPtrRef.current = { x: p.x, y: p.y, t: now, p: press };
      const snapped = snapStrokePointToRulers(strokeStartRef.current, p, canvasW, canvasH, perspGuide, false);
      if (Math.hypot(snapped.x - last.x, snapped.y - last.y) >= 3.5 || Math.abs(press - last.p) >= 0.08) {
        if (pts.length < 1200) {
          pts.push({ x: snapped.x, y: snapped.y, p: press });
          renderStage();
        }
      }
      return;
    }

    if (cutoutDragRef.current) {
      const drag = cutoutDragRef.current;
      if (drag.kind === 'ik') {
        setCutoutRig((r) => ({
          ...r,
          ikTargets: {
            ...r.ikTargets,
            [drag.key]: { ...r.ikTargets[drag.key], x: p.x, y: p.y },
          },
        }));
      } else if (drag.kind === 'root') {
        const dx = p.x - drag.startX;
        const dy = p.y - drag.startY;
        setCutoutRig((r) => ({
          ...r,
          rootOffset: { x: drag.origX + dx, y: drag.origY + dy },
        }));
      } else if (drag.kind === 'fk') {
        const curAngle = (Math.atan2(p.y - drag.jointY, p.x - drag.jointX) * 180) / Math.PI;
        const delta = normalizeAngleDeg(curAngle - drag.startPtrAngle);
        const nextAngle = normalizeAngleDeg(drag.origBoneAngle + delta);
        setCutoutRig((r) => ({
          ...r,
          bones: r.bones.map((b) => (b.id === drag.boneId ? { ...b, angle: nextAngle } : b)),
        }));
      }
      return;
    }

    if (movingSelRef.current) {
      const m = movingSelRef.current;
      selectionRef.current = {
        ...m.origRect,
        x: m.origRect.x + (p.x - m.startX),
        y: m.origRect.y + (p.y - m.startY),
      };
      renderStage();
      return;
    }

    if (selectStartRef.current) {
      const s = selectStartRef.current;
      selectionRef.current = {
        x: Math.min(s.x, p.x),
        y: Math.min(s.y, p.y),
        w: Math.abs(p.x - s.x),
        h: Math.abs(p.y - s.y),
      };
      renderStage();
      return;
    }

    if (lineStartRef.current) {
      if (
        tool === 'line' &&
        ((perspGuide.enabled && perspGuide.mode !== 'off' && perspGuide.snapToGuide) ||
          perspGuide.levelRule?.enabled ||
          perspGuide.parallelRule?.enabled)
      ) {
        lineEndRef.current = snapStrokePointToRulers(
          lineStartRef.current,
          p,
          canvasW,
          canvasH,
          perspGuide,
          true
        );
      } else {
        lineEndRef.current = p;
      }
      renderStage();
      return;
    }

    if (!drawingRef.current) {
      if (e.pointerType !== 'touch' && (tool in BRUSH_PRESETS || tool === 'vector_pencil' || tool === 'vector_ink')) {
        renderStage();
      }
      return;
    }
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const buf = getLayerCanvas(fr.id, ly.id);
    const ctx = buf.getContext('2d')!;

    const isPenEraserEnd = e.pointerType === 'pen' && (e.buttons & 32) !== 0;
    const activeSettings: BrushSettings = isPenEraserEnd
      ? { ...brush, preset: 'eraser', customBrushId: undefined }
      : { ...brush, preset: tool as BrushPresetId };

    const now = performance.now();
    const distMoved = Math.hypot(p.x - lastPtrRef.current.x, p.y - lastPtrRef.current.y);
    const press = readPressure(e, distMoved, now - lastPtrRef.current.t, lastPtrRef.current.p);
    lastPtrRef.current = { x: p.x, y: p.y, t: now, p: press };

    const snapped = snapStrokePointToRulers(strokeStartRef.current, p, canvasW, canvasH, perspGuide, false);
    strokeEngineRef.current.move(ctx, { x: snapped.x, y: snapped.y, pressure: press }, activeSettings);

    if (symmetryX) {
      mirrorEngineRef.current.move(
        ctx,
        { x: canvasW - snapped.x, y: snapped.y, pressure: press },
        activeSettings
      );
    }

    renderStage();
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      const wasTwo = touchesRef.current.size === 2;
      touchesRef.current.delete(e.pointerId);
      if (wasTwo && gestureStartRef.current) {
        const g = gestureStartRef.current;
        if (!g.moved && performance.now() - g.time < 280) {
          handleUndo();
          notify('Desfazer (toque com 2 dedos)');
        }
        gestureStartRef.current = null;
        return;
      }
    }
    if (activePenIdRef.current === e.pointerId) {
      activePenIdRef.current = null;
    }

    panDragRef.current = null;
    cutoutDragRef.current = null;
    vectorDragRef.current = null;
    perspDragRef.current = null;

    if (layerTransformDragRef.current) {
      layerTransformDragRef.current = null;
      setThumbTick((t) => t + 1);
      renderStage();
      return;
    }

    if (drawingRef.current && activeVectorStrokeRef.current) {
      const committed = activeVectorStrokeRef.current;
      activeVectorStrokeRef.current = null;
      drawingRef.current = false;
      pushVectorSnapshot();
      setFrames((prev) =>
        prev.map((f, fi) =>
          fi === activeFrameIndex ? { ...f, vectors: [...(f.vectors || []), committed] } : f
        )
      );
      setThumbTick((t) => t + 1);
      return;
    }

    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];

    if (movingSelRef.current && selectionRef.current && fr && ly) {
      const buf = getLayerCanvas(fr.id, ly.id);
      buf
        .getContext('2d')!
        .drawImage(movingSelRef.current.patch, selectionRef.current.x, selectionRef.current.y);
      movingSelRef.current = null;
      setHasSelectionRect(selectionRef.current.w > 6 && selectionRef.current.h > 6);
      setThumbTick((t) => t + 1);
      renderStage();
      return;
    }

    if (selectStartRef.current) {
      selectStartRef.current = null;
      const s = selectionRef.current;
      setHasSelectionRect(Boolean(s && s.w > 6 && s.h > 6));
      renderStage();
      return;
    }

    if (lineStartRef.current && lineEndRef.current && fr && ly) {
      pushSnapshot();
      const buf = getLayerCanvas(fr.id, ly.id);
      const ctx = buf.getContext('2d')!;
      ctx.save();
      ctx.globalCompositeOperation = ly.alphaLock ? 'source-atop' : 'source-over';
      if (tool === 'fx_speed') {
        stampSpeedLinesToCtx(
          ctx,
          lineStartRef.current.x,
          lineStartRef.current.y,
          lineEndRef.current.x,
          lineEndRef.current.y,
          brush.color
        );
        notify('Linhas de velocidade aplicadas!');
      } else {
        ctx.strokeStyle = brush.color;
        ctx.lineWidth = brush.size;
        ctx.lineCap = 'round';
        ctx.globalAlpha = brush.opacity;
        ctx.beginPath();
        ctx.moveTo(lineStartRef.current.x, lineStartRef.current.y);
        ctx.lineTo(lineEndRef.current.x, lineEndRef.current.y);
        ctx.stroke();
      }
      ctx.restore();
      lineStartRef.current = null;
      lineEndRef.current = null;
      setThumbTick((t) => t + 1);
      renderStage();
      return;
    }

    if (drawingRef.current && fr && ly) {
      const p = screenToCanvas(e.clientX, e.clientY);
      const snapped = snapStrokePointToRulers(strokeStartRef.current, p, canvasW, canvasH, perspGuide, false);
      const press = readPressure(e, 0, 16, lastPtrRef.current.p);
      const buf = getLayerCanvas(fr.id, ly.id);
      const ctx = buf.getContext('2d')!;
      const isPenEraserEnd = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
      const activeSettings: BrushSettings = isPenEraserEnd
        ? { ...brush, preset: 'eraser', customBrushId: undefined }
        : { ...brush, preset: tool as BrushPresetId };
      strokeEngineRef.current.end(ctx, { x: snapped.x, y: snapped.y, pressure: press }, activeSettings);
      if (symmetryX) {
        mirrorEngineRef.current.end(
          ctx,
          { x: canvasW - snapped.x, y: snapped.y, pressure: press },
          activeSettings
        );
      }
      drawingRef.current = false;
      setThumbTick((t) => t + 1);
      renderStage();
    }
  };

  // Double-click along a vector stroke in vector_edit mode to insert a control node
  const handleStageDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'vector_edit') return;
    const p = screenToCanvas(e.clientX, e.clientY);
    const vecs = frames[activeFrameIndex]?.vectors || [];
    let best: { si: number; k: number; q: { x: number; y: number; p: number } } | null = null;
    let bestD = 18;
    vecs.forEach((st, si) => {
      for (let k = 1; k < st.points.length; k++) {
        const a = st.points[k - 1];
        const b = st.points[k];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lenSq = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
        const d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
        if (d < bestD) {
          bestD = d;
          best = { si, k, q: { x: a.x + t * dx, y: a.y + t * dy, p: (a.p + b.p) / 2 } };
        }
      }
    });
    if (best) {
      const hit = best as { si: number; k: number; q: { x: number; y: number; p: number } };
      pushVectorSnapshot();
      setFrames((prev) =>
        prev.map((f, fi) => {
          if (fi !== activeFrameIndex) return f;
          const nextVecs = (f.vectors || []).map((st, si) => {
            if (si !== hit.si) return st;
            const pts = [...st.points];
            pts.splice(hit.k, 0, hit.q);
            return { ...st, points: pts };
          });
          return { ...f, vectors: nextVecs };
        })
      );
      setSelectedVec({ strokeIdx: hit.si, nodeIdx: hit.k });
      notify('Nó inserido na curva vetorial!');
    }
  };

  const rasterizeVectorsToLayer = () => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly || !fr.vectors?.length) return;
    pushRasterAndVectorSnapshot();
    const buf = getLayerCanvas(fr.id, ly.id);
    renderVectorStrokesToCtx(buf.getContext('2d')!, fr.vectors, false);
    setFrames((prev) =>
      prev.map((f, fi) => (fi === activeFrameIndex ? { ...f, vectors: [] } : f))
    );
    setSelectedVec(null);
    setThumbTick((t) => t + 1);
    notify('Traços vetoriais convertidos para a camada atual!');
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setViewZoom((z) => Math.max(0.2, Math.min(5, Number((z * factor).toFixed(3)))));
  };

  const addFrame = () => {
    const nfId = uid('fr');
    const nl1 = uid('ly');
    const nl2 = uid('ly');
    layerBuffersRef.current.set(`${nfId}:${nl1}`, makeBlankCanvas(canvasW, canvasH));
    layerBuffersRef.current.set(`${nfId}:${nl2}`, makeBlankCanvas(canvasW, canvasH));

    const newFrame: AnimFrameMeta = {
      id: nfId,
      name: `Quadro ${frames.length + 1}`,
      duration: 1,
      vectors: [],
      layers: [
        { id: nl1, name: 'Rascunho', visible: true, locked: false, alphaLock: false, opacity: 0.75, blendMode: 'source-over' },
        { id: nl2, name: 'Arte-Final', visible: true, locked: false, alphaLock: false, opacity: 1, blendMode: 'source-over' },
      ],
    };
    const insertAt = activeFrameIndex + 1;
    const next = [...frames];
    next.splice(insertAt, 0, newFrame);
    setFrames(next);
    setCutoutRig((r) => ({
      ...r,
      keyframes: r.keyframes.map((k) =>
        k.frameIndex >= insertAt ? { ...k, frameIndex: k.frameIndex + 1 } : k
      ),
    }));
    setActiveFrameIndex(insertAt);
    setActiveLayerIndex(1);
  };
  addFrameRef.current = addFrame;

  const duplicateFrame = () => {
    const cur = frames[activeFrameIndex];
    if (!cur) return;
    const nfId = uid('fr');
    const newLayers = cur.layers.map((ly) => {
      const nlId = uid('ly');
      const srcBuf = getLayerCanvas(cur.id, ly.id);
      layerBuffersRef.current.set(`${nfId}:${nlId}`, makeBlankCanvas(canvasW, canvasH, srcBuf));
      return { ...ly, id: nlId };
    });
    const insertAt = activeFrameIndex + 1;
    const next = [...frames];
    next.splice(insertAt, 0, {
      id: nfId,
      name: `${cur.name} (cópia)`,
      duration: cur.duration,
      camera: cur.camera ? { ...cur.camera } : undefined,
      vectors: (cur.vectors || []).map((v) => ({
        ...v,
        id: uid('vs'),
        points: v.points.map((pt) => ({ ...pt })),
      })),
      layers: newLayers,
    });
    setFrames(next);
    setCutoutRig((r) => ({
      ...r,
      keyframes: r.keyframes.map((k) =>
        k.frameIndex >= insertAt ? { ...k, frameIndex: k.frameIndex + 1 } : k
      ),
    }));
    setActiveFrameIndex(insertAt);
  };

  const deleteFrame = () => {
    if (frames.length <= 1) return;
    const delIdx = activeFrameIndex;
    const cur = frames[delIdx];
    cur.layers.forEach((ly) => layerBuffersRef.current.delete(`${cur.id}:${ly.id}`));
    const next = frames.filter((_, i) => i !== delIdx);
    setFrames(next);
    setCutoutRig((r) => ({
      ...r,
      keyframes: r.keyframes
        .filter((k) => k.frameIndex !== delIdx)
        .map((k) => (k.frameIndex > delIdx ? { ...k, frameIndex: k.frameIndex - 1 } : k)),
    }));
    setActiveFrameIndex(Math.max(0, delIdx - 1));
  };

  const handleApplyVectorTween = () => {
    if (frames.length < 2) {
      notify('Crie pelo menos 2 quadros diferentes (A e B) para interpolar traços vetoriais.');
      return;
    }
    const idxA = Math.max(0, Math.min(frames.length - 1, tweenFromIdx));
    const idxB = Math.max(0, Math.min(frames.length - 1, tweenToIdx));
    if (idxA === idxB) {
      notify('Escolha dois quadros diferentes (Início A e Fim B).');
      return;
    }
    const frA = frames[idxA];
    const frB = frames[idxB];
    const vecA = frA.vectors || [];
    const vecB = frB.vectors || [];
    if (vecA.length === 0 && vecB.length === 0) {
      notify('Sem traços da ferramenta Vetor em A/B. Para desenhos no pincel raster, use "Camada Atual".');
      return;
    }
    const count = Math.max(1, Math.min(16, Math.round(tweenCount)));
    const insertAt = Math.min(idxA, idxB) + 1;
    const generated: AnimFrameMeta[] = [];

    for (let i = 1; i <= count; i++) {
      const rawT = i / (count + 1);
      const nfId = uid('fr');
      const newLayers = (frA.layers.length
        ? frA.layers
        : [
            { id: 'l1', name: 'Rascunho', visible: true, locked: false, alphaLock: false, opacity: 0.75, blendMode: 'source-over' as const },
            { id: 'l2', name: 'Arte-Final', visible: true, locked: false, alphaLock: false, opacity: 1, blendMode: 'source-over' as const },
          ]
      ).map((ly) => {
        const nlId = uid('ly');
        layerBuffersRef.current.set(`${nfId}:${nlId}`, makeBlankCanvas(canvasW, canvasH));
        return { ...ly, id: nlId };
      });

      const tweenVectors = interpolateVectorStrokes(vecA, vecB, rawT, tweenEase, uid('tw'));
      const tweenCamera =
        frA.camera && frB.camera
          ? interpolateCamera2D(frA.camera, frB.camera, rawT, tweenEase)
          : frA.camera
          ? { ...frA.camera }
          : undefined;

      generated.push({
        id: nfId,
        name: `Interp. ${i}`,
        duration: 1,
        vectors: tweenVectors,
        camera: tweenCamera,
        layers: newLayers,
      });
    }

    const next = [...frames];
    next.splice(insertAt, 0, ...generated);
    setFrames(next);
    setCutoutRig((rig) => ({
      ...rig,
      keyframes: rig.keyframes.map((k) =>
        k.frameIndex >= insertAt ? { ...k, frameIndex: k.frameIndex + count } : k
      ),
    }));
    setActiveFrameIndex(insertAt);
    setThumbTick((t) => t + 1);
    setTweenModalOpen(false);
    notify(`${count} quadros vetoriais intermediários criados entre Q${idxA + 1} e Q${idxB + 1}!`);
  };

  const handleApplyLayerTransformTween = () => {
    const cur = frames[activeFrameIndex];
    const activeLy = cur?.layers[activeLayerIndex];
    if (!cur || !activeLy) {
      notify('Selecione uma camada válida para animar por movimento.');
      return;
    }
    const srcBuf = getLayerCanvas(cur.id, activeLy.id);
    const count = Math.max(1, Math.min(16, Math.round(tweenCount)));
    const insertAt = activeFrameIndex + 1;
    const generated: AnimFrameMeta[] = [];

    for (let i = 1; i <= count; i++) {
      const rawT = i / count;
      const params = interpolateLayerTransformParams(
        { dx: 0, dy: 0, rotDeg: 0, scale: 1, opacity: 1 },
        {
          dx: tweenDx,
          dy: tweenDy,
          rotDeg: tweenRot,
          scale: Math.max(0.1, tweenScalePct / 100),
          opacity: Math.max(0, Math.min(1, tweenOpacityPct / 100)),
        },
        rawT,
        tweenEase
      );

      const nfId = uid('fr');
      const newLayers = cur.layers.map((ly, lyIdx) => {
        const nlId = uid('ly');
        if (lyIdx !== activeLayerIndex) {
          const otherBuf = getLayerCanvas(cur.id, ly.id);
          layerBuffersRef.current.set(`${nfId}:${nlId}`, makeBlankCanvas(canvasW, canvasH, otherBuf));
        } else {
          const dst = makeBlankCanvas(canvasW, canvasH);
          const dCtx = dst.getContext('2d');
          if (dCtx) {
            dCtx.save();
            dCtx.globalAlpha = params.opacity;
            dCtx.translate(canvasW / 2 + params.dx, canvasH / 2 + params.dy);
            dCtx.rotate((params.rotDeg * Math.PI) / 180);
            dCtx.scale(params.scale, params.scale);
            dCtx.drawImage(srcBuf, -canvasW / 2, -canvasH / 2);
            dCtx.restore();
          }
          layerBuffersRef.current.set(`${nfId}:${nlId}`, dst);
        }
        return { ...ly, id: nlId };
      });

      generated.push({
        id: nfId,
        name: `${cur.name} · T${i}`,
        duration: cur.duration || 1,
        vectors: (cur.vectors || []).map((v) => ({
          ...v,
          id: uid('vs'),
          points: v.points.map((pt) => ({ ...pt })),
        })),
        camera: cur.camera ? { ...cur.camera } : undefined,
        layers: newLayers,
      });
    }

    const next = [...frames];
    next.splice(insertAt, 0, ...generated);
    setFrames(next);
    setCutoutRig((rig) => ({
      ...rig,
      keyframes: rig.keyframes.map((k) =>
        k.frameIndex >= insertAt ? { ...k, frameIndex: k.frameIndex + count } : k
      ),
    }));
    setActiveFrameIndex(insertAt);
    setThumbTick((t) => t + 1);
    setTweenModalOpen(false);
    notify(`${count} quadros gerados animando a camada "${activeLy.name}"!`);
  };

  const handleGenerateCutoutTweens = () => {
    const sorted = [...cutoutRig.keyframes].sort((a, b) => a.frameIndex - b.frameIndex);
    if (sorted.length < 2) {
      notify('Salve pelo menos 2 keyframes no painel Cut-Out 2D para gerar os quadros intermediários.');
      return;
    }
    let kfIdx = 0;
    for (let i = 0; i < sorted.length - 1; i++) {
      if (sorted[i].frameIndex <= activeFrameIndex) kfIdx = i;
    }
    const kfA = sorted[kfIdx];
    const kfB = sorted[Math.min(sorted.length - 1, kfIdx + 1)];
    if (!kfA || !kfB || kfA.frameIndex === kfB.frameIndex) {
      notify('Use dois keyframes em quadros diferentes para gerar os intermediários do Cut-Out.');
      return;
    }

    const count = Math.max(1, Math.min(16, Math.round(tweenCount)));
    const insertAt = kfA.frameIndex + 1;
    const tempRig: CutoutRigState = {
      ...cutoutRig,
      keyframes: [{ ...kfA, ease: tweenEase }, kfB],
    };

    const bakedKfs: CutoutKeyframe[] = [];
    const generatedFrames: AnimFrameMeta[] = [];
    const templateLayers = frames[kfA.frameIndex]?.layers || frames[activeFrameIndex]?.layers || [];

    for (let i = 1; i <= count; i++) {
      const fracFrame = kfA.frameIndex + (kfB.frameIndex - kfA.frameIndex) * (i / (count + 1));
      const evaluated = evaluateCutoutRigAtFrame(tempRig, fracFrame);
      const angles: Record<string, number> = {};
      evaluated.bones.forEach((b) => {
        angles[b.id] = b.angle;
      });
      bakedKfs.push({
        frameIndex: insertAt + (i - 1),
        ease: tweenEase,
        rootOffset: { ...evaluated.rootOffset },
        angles,
        ikTargets: JSON.parse(JSON.stringify(evaluated.ikTargets)),
      });

      const nfId = uid('fr');
      const newLayers = (templateLayers.length
        ? templateLayers
        : [
            { id: 'l1', name: 'Rascunho', visible: true, locked: false, alphaLock: false, opacity: 0.75, blendMode: 'source-over' as const },
            { id: 'l2', name: 'Arte-Final', visible: true, locked: false, alphaLock: false, opacity: 1, blendMode: 'source-over' as const },
          ]
      ).map((ly) => {
        const nlId = uid('ly');
        layerBuffersRef.current.set(`${nfId}:${nlId}`, makeBlankCanvas(canvasW, canvasH));
        return { ...ly, id: nlId };
      });
      generatedFrames.push({
        id: nfId,
        name: `Cut-Out ${i}`,
        duration: 1,
        vectors: [],
        layers: newLayers,
      });
    }

    const nextFrames = [...frames];
    nextFrames.splice(insertAt, 0, ...generatedFrames);
    setFrames(nextFrames);

    setCutoutRig((rig) => {
      const shifted = rig.keyframes.map((k) =>
        k.frameIndex >= insertAt ? { ...k, frameIndex: k.frameIndex + count } : k
      );
      return {
        ...rig,
        enabled: true,
        keyframes: [...shifted, ...bakedKfs].sort((a, b) => a.frameIndex - b.frameIndex),
      };
    });

    setActiveFrameIndex(insertAt);
    setThumbTick((t) => t + 1);
    setTweenModalOpen(false);
    notify(`${count} quadros intermediários gerados para o Rig Cut-Out 2D!`);
  };

  const addLayer = () => {
    const fr = frames[activeFrameIndex];
    if (!fr) return;
    const nlId = uid('ly');
    layerBuffersRef.current.set(`${fr.id}:${nlId}`, makeBlankCanvas(canvasW, canvasH));
    const newLayer: LayerMeta = {
      id: nlId,
      name: `Camada ${fr.layers.length + 1}`,
      visible: true,
      locked: false,
      alphaLock: false,
      opacity: 1,
      blendMode: 'source-over',
    };
    setFrames((prev) =>
      prev.map((f, idx) =>
        idx === activeFrameIndex ? { ...f, layers: [...f.layers, newLayer] } : f
      )
    );
    setActiveLayerIndex(fr.layers.length);
  };

  const deleteLayer = (idx: number) => {
    const fr = frames[activeFrameIndex];
    if (!fr || fr.layers.length <= 1) return;
    const target = fr.layers[idx];
    layerBuffersRef.current.delete(`${fr.id}:${target.id}`);
    setFrames((prev) =>
      prev.map((f, i) =>
        i === activeFrameIndex ? { ...f, layers: f.layers.filter((_, li) => li !== idx) } : f
      )
    );
    setActiveLayerIndex((i) => Math.max(0, Math.min(i, fr.layers.length - 2)));
  };

  const mergeLayerDown = (idx: number) => {
    const fr = frames[activeFrameIndex];
    if (!fr || idx <= 0) return;
    const topL = fr.layers[idx];
    const botL = fr.layers[idx - 1];
    const topBuf = getLayerCanvas(fr.id, topL.id);
    const botBuf = getLayerCanvas(fr.id, botL.id);
    const bctx = botBuf.getContext('2d')!;
    bctx.save();
    bctx.globalAlpha = topL.opacity;
    bctx.globalCompositeOperation = topL.blendMode;
    bctx.drawImage(topBuf, 0, 0);
    bctx.restore();
    deleteLayer(idx);
    setActiveLayerIndex(idx - 1);
    setThumbTick((t) => t + 1);
  };

  const applyCanvasResizeWithDims = (targetW: number, targetH: number) => {
    const nw = Math.max(128, Math.min(7200, targetW || 640));
    const nh = Math.max(128, Math.min(7200, targetH || 800));
    frames.forEach((f) => {
      f.layers.forEach((l) => {
        const key = `${f.id}:${l.id}`;
        const old = layerBuffersRef.current.get(key);
        const nextC = makeBlankCanvas(nw, nh);
        if (old) nextC.getContext('2d')!.drawImage(old, 0, 0);
        layerBuffersRef.current.set(key, nextC);
      });
    });
    setCanvasW(nw);
    setCanvasH(nh);
    setInputW(nw);
    setInputH(nh);
    undoStackRef.current = [];
    redoStackRef.current = [];
    notify(`Folha ajustada para ${nw}×${nh}px`);
  };

  const applyCanvasResize = () => applyCanvasResizeWithDims(inputW, inputH);

  const flipActiveLayerHorizontal = () => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    pushSnapshot();
    const buf = getLayerCanvas(fr.id, ly.id);
    const tmp = makeBlankCanvas(canvasW, canvasH);
    tmp.getContext('2d')!.drawImage(buf, 0, 0);
    const ctx = buf.getContext('2d')!;
    ctx.clearRect(0, 0, canvasW, canvasH);
    ctx.save();
    ctx.translate(canvasW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
    setThumbTick((t) => t + 1);
    renderStage();
    notify('Camada espelhada horizontalmente!');
  };

  const toggleCutoutIK = (key: CutoutIKKey) => {
    setCutoutRig((r) => {
      const world = computeCutoutWorldTransforms(applyAllIK2D(r), r.rootOffset);
      const w = world.get(key);
      const cur = r.ikTargets[key];
      return {
        ...r,
        ikTargets: {
          ...r.ikTargets,
          [key]: {
            ...cur,
            enabled: !cur.enabled,
            x: w ? w.endX : cur.x,
            y: w ? w.endY : cur.y,
          },
        },
      };
    });
  };

  const insertCutoutKeyframe = () => {
    const solved = applyAllIK2D(cutoutRig);
    const angles: Record<string, number> = {};
    solved.forEach((b) => (angles[b.id] = b.angle));
    const kf = {
      frameIndex: activeFrameIndex,
      ease: cutoutEase,
      rootOffset: { ...cutoutRig.rootOffset },
      angles,
      ikTargets: JSON.parse(JSON.stringify(cutoutRig.ikTargets)),
    };
    setCutoutRig((r) => {
      const filtered = r.keyframes.filter((k) => k.frameIndex !== activeFrameIndex);
      return { ...r, keyframes: [...filtered, kf] };
    });
    notify(`Keyframe Cut-Out (${cutoutEase}) salvo no Quadro ${activeFrameIndex + 1}`);
  };

  // Transform / Fit / Cover active layer content (makes imported or 3D images easy to resize!)
  const transformActiveLayer = (mode: 'cover' | 'fit' | 'scaleUp' | 'scaleDown' | 'rot90') => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const buf = getLayerCanvas(fr.id, ly.id);
    const ctx = buf.getContext('2d')!;
    const imgData = ctx.getImageData(0, 0, canvasW, canvasH);
    const d = imgData.data;
    let minX = canvasW, minY = canvasH, maxX = -1, maxY = -1;
    for (let y = 0; y < canvasH; y++) {
      for (let x = 0; x < canvasW; x++) {
        if (d[(y * canvasW + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX) {
      notify('A camada atual está vazia.');
      return;
    }
    pushSnapshot();
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const crop = makeBlankCanvas(bw, bh);
    crop.getContext('2d')!.drawImage(buf, minX, minY, bw, bh, 0, 0, bw, bh);
    ctx.clearRect(0, 0, canvasW, canvasH);

    if (mode === 'cover') {
      const sc = Math.max(canvasW / bw, canvasH / bh);
      const dw = bw * sc;
      const dh = bh * sc;
      ctx.drawImage(crop, (canvasW - dw) / 2, (canvasH - dh) / 2, dw, dh);
      notify('Camada expandida para ocupar a folha inteira!');
    } else if (mode === 'fit') {
      const sc = Math.min(canvasW / bw, canvasH / bh) * 0.94;
      const dw = bw * sc;
      const dh = bh * sc;
      ctx.drawImage(crop, (canvasW - dw) / 2, (canvasH - dh) / 2, dw, dh);
      notify('Camada ajustada dentro da folha!');
    } else if (mode === 'rot90') {
      ctx.save();
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(crop, -bw / 2, -bh / 2);
      ctx.restore();
    } else {
      const factor = mode === 'scaleUp' ? 1.18 : 0.84;
      const dw = bw * factor;
      const dh = bh * factor;
      const cx = minX + bw / 2;
      const cy = minY + bh / 2;
      ctx.drawImage(crop, cx - dw / 2, cy - dh / 2, dw, dh);
    }
    setThumbTick((t) => t + 1);
    renderStage();
  };

  const startPendingTransformFromSrc = (src: string, label = 'Pose / Imagem') => {
    const img = new Image();
    img.onload = () => {
      const sc = Math.min((canvasW * 0.88) / img.width, (canvasH * 0.88) / img.height);
      setPendingTransform({
        img,
        cx: canvasW / 2,
        cy: canvasH / 2,
        w: img.width,
        h: img.height,
        scale: sc,
        rot: 0,
        flipped: false,
      });
      notify(`${label}: arraste no centro, escale no canto ou gire no topo, depois clique em Confirmar!`);
    };
    img.src = src;
  };

  const startLayerFreeTransform = () => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const buf = getLayerCanvas(fr.id, ly.id);
    const ctx = buf.getContext('2d')!;
    const fullSnapshot = ctx.getImageData(0, 0, canvasW, canvasH);
    const d = fullSnapshot.data;
    let minX = canvasW, minY = canvasH, maxX = -1, maxY = -1;
    for (let y = 0; y < canvasH; y++) {
      for (let x = 0; x < canvasW; x++) {
        if (d[(y * canvasW + x) * 4 + 3] > 6) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX) {
      notify('A camada atual está vazia.');
      return;
    }
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const crop = makeBlankCanvas(bw, bh);
    crop.getContext('2d')!.drawImage(buf, minX, minY, bw, bh, 0, 0, bw, bh);
    ctx.clearRect(0, 0, canvasW, canvasH);
    setPendingTransform({
      img: crop,
      cx: minX + bw / 2,
      cy: minY + bh / 2,
      w: bw,
      h: bh,
      scale: 1,
      rot: 0,
      flipped: false,
      backupSnapshot: { frameId: fr.id, layerId: ly.id, imageData: fullSnapshot },
    });
    renderStage();
  };

  const commitPendingTransform = () => {
    if (!pendingTransform) return;
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const buf = getLayerCanvas(fr.id, ly.id);
    const ctx = buf.getContext('2d')!;

    if (pendingTransform.backupSnapshot) {
      // Restore temporarily cleared pixels first so pushSnapshot records pre-transform state
      ctx.putImageData(pendingTransform.backupSnapshot.imageData, 0, 0);
      pushSnapshot();
      ctx.clearRect(0, 0, canvasW, canvasH);
    } else {
      pushSnapshot();
    }

    ctx.save();
    ctx.translate(pendingTransform.cx, pendingTransform.cy);
    ctx.rotate((pendingTransform.rot * Math.PI) / 180);
    ctx.scale(
      pendingTransform.flipped ? -pendingTransform.scale : pendingTransform.scale,
      pendingTransform.scale
    );
    ctx.drawImage(
      pendingTransform.img,
      -pendingTransform.w / 2,
      -pendingTransform.h / 2,
      pendingTransform.w,
      pendingTransform.h
    );
    ctx.restore();
    setPendingTransform(null);
    setThumbTick((t) => t + 1);
    renderStage();
    notify('Transformação aplicada na camada!');
  };

  const cancelPendingTransform = () => {
    if (!pendingTransform) return;
    if (pendingTransform.backupSnapshot) {
      const b = pendingTransform.backupSnapshot;
      getLayerCanvas(b.frameId, b.layerId).getContext('2d')!.putImageData(b.imageData, 0, 0);
    }
    setPendingTransform(null);
    renderStage();
  };

  const drawImageOntoLayer = (src: string, mode: 'cover' | 'fit') => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const img = new Image();
    img.onload = () => {
      pushSnapshot();
      const buf = getLayerCanvas(fr.id, ly.id);
      const ctx = buf.getContext('2d')!;
      const sc = mode === 'cover' ? Math.max(canvasW / img.width, canvasH / img.height) : Math.min(canvasW / img.width, canvasH / img.height);
      const dw = img.width * sc;
      const dh = img.height * sc;
      ctx.drawImage(img, (canvasW - dw) / 2, (canvasH - dh) / 2, dw, dh);
      setThumbTick((t) => t + 1);
      renderStage();
      notify('Imagem aplicada na camada atual!');
    };
    img.src = src;
  };

  const captureCanvasRegionForBone = (
    srcCanvas: HTMLCanvasElement,
    region?: { x: number; y: number; w: number; h: number } | null
  ): string | null => {
    const sx0 = region && region.w > 4 ? Math.max(0, Math.floor(region.x)) : 0;
    const sy0 = region && region.h > 4 ? Math.max(0, Math.floor(region.y)) : 0;
    const sw = region && region.w > 4 ? Math.min(canvasW - sx0, Math.ceil(region.w)) : canvasW;
    const sh = region && region.h > 4 ? Math.min(canvasH - sy0, Math.ceil(region.h)) : canvasH;
    const sCtx = srcCanvas.getContext('2d');
    if (!sCtx || sw <= 2 || sh <= 2) return null;
    const data = sCtx.getImageData(sx0, sy0, sw, sh).data;
    let minX = sw, minY = sh, maxX = -1, maxY = -1;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (data[(y * sw + x) * 4 + 3] > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    const pad = 4;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.min(sw - cx, maxX - cx + 1 + pad);
    const ch = Math.min(sh - cy, maxY - cy + 1 + pad);
    const out = makeBlankCanvas(cw, ch);
    out.getContext('2d')!.drawImage(srcCanvas, sx0 + cx, sy0 + cy, cw, ch, 0, 0, cw, ch);
    return out.toDataURL('image/png');
  };

  const attachActiveLayerToBone = (
    targetBoneId?: string,
    opts?: { clearAfter?: boolean; advanceNext?: boolean }
  ) => {
    const boneId = targetBoneId || cutoutRig.selectedBoneId;
    if (!boneId) return;
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const buf = getLayerCanvas(fr.id, ly.id);
    const sel = selectionRef.current;
    const useSelection = Boolean(sel && sel.w > 6 && sel.h > 6);
    const dataUrl = captureCanvasRegionForBone(buf, useSelection ? sel : null);
    if (!dataUrl) {
      notify('Desenhe algo na camada (ou selecione com M) antes de capturar para o osso!');
      return;
    }

    pushCutoutSnapshot();
    const shouldClear = opts?.clearAfter ?? cutoutClearOnCapture;
    if (shouldClear) {
      pushSnapshot();
      const bctx = buf.getContext('2d')!;
      if (useSelection && sel) {
        bctx.clearRect(sel.x, sel.y, sel.w, sel.h);
        selectionRef.current = null;
        setHasSelectionRect(false);
      } else {
        bctx.clearRect(0, 0, canvasW, canvasH);
      }
      setThumbTick((t) => t + 1);
    }

    const workshopOrder = [
      'head', 'torso', 'pelvis',
      'upperArmL', 'forearmL', 'handL',
      'upperArmR', 'forearmR', 'handR',
      'thighL', 'shinL', 'footL',
      'thighR', 'shinR', 'footR',
    ];
    let nextSelected = boneId;
    if (opts?.advanceNext) {
      const idx = workshopOrder.indexOf(boneId);
      const nextEmpty = workshopOrder
        .slice(idx + 1)
        .concat(workshopOrder.slice(0, Math.max(0, idx)))
        .find((id) => {
          const b = cutoutRig.bones.find((bn) => bn.id === id);
          return b && !b.customImage;
        });
      if (nextEmpty) nextSelected = nextEmpty;
    }

    setCutoutRig((r) => ({
      ...r,
      enabled: true,
      selectedBoneId: nextSelected,
      bones: r.bones.map((b) =>
        b.id === boneId ? { ...b, customImage: dataUrl, imageScale: b.imageScale ?? 1.15 } : b
      ),
    }));
    const targetName = cutoutRig.bones.find((b) => b.id === boneId)?.name || 'Osso';
    notify(
      opts?.advanceNext && nextSelected !== boneId
        ? `"${targetName}" salvo! Próxima parte selecionada.`
        : `"${targetName}" capturado direto da tela!`
    );
  };

  const handleAutoMatchLayersToCutout = () => {
    const fr = frames[activeFrameIndex];
    if (!fr) return;
    const matchRules: { boneId: string; keywords: string[] }[] = [
      { boneId: 'head', keywords: ['cabe', 'head', 'rosto'] },
      { boneId: 'torso', keywords: ['tronco', 'torso', 'peito', 'corpo'] },
      { boneId: 'pelvis', keywords: ['pelve', 'quadril', 'pelvis', 'hips'] },
      { boneId: 'upperArmL', keywords: ['braco esq', 'braço esq', 'arm l', 'upperarml'] },
      { boneId: 'forearmL', keywords: ['antebraco esq', 'antebraço esq', 'forearml'] },
      { boneId: 'handL', keywords: ['mao esq', 'mão esq', 'handl'] },
      { boneId: 'upperArmR', keywords: ['braco dir', 'braço dir', 'arm r', 'upperarmr'] },
      { boneId: 'forearmR', keywords: ['antebraco dir', 'antebraço dir', 'forearmr'] },
      { boneId: 'handR', keywords: ['mao dir', 'mão dir', 'handr'] },
      { boneId: 'thighL', keywords: ['coxa esq', 'thighl', 'perna esq'] },
      { boneId: 'shinL', keywords: ['canela esq', 'shinl'] },
      { boneId: 'footL', keywords: ['pe esq', 'pé esq', 'footl'] },
      { boneId: 'thighR', keywords: ['coxa dir', 'thighr', 'perna dir'] },
      { boneId: 'shinR', keywords: ['canela dir', 'shinr'] },
      { boneId: 'footR', keywords: ['pe dir', 'pé dir', 'footr'] },
    ];
    const updates = new Map<string, string>();
    fr.layers.forEach((ly) => {
      const nm = ly.name.toLowerCase();
      const rule = matchRules.find((r) => r.keywords.some((kw) => nm.includes(kw)));
      if (!rule) return;
      const imgUrl = captureCanvasRegionForBone(getLayerCanvas(fr.id, ly.id));
      if (imgUrl) updates.set(rule.boneId, imgUrl);
    });
    if (updates.size === 0) {
      notify('Nomeie camadas como "Cabeça", "Tronco", "Braço Esq.", etc., ou use "Da Camada" / Construtor Guiado.');
      return;
    }
    pushCutoutSnapshot();
    setCutoutRig((r) => ({
      ...r,
      enabled: true,
      bones: r.bones.map((b) =>
        updates.has(b.id) ? { ...b, customImage: updates.get(b.id), imageScale: b.imageScale ?? 1.15 } : b
      ),
    }));
    setTool('cutout');
    notify(`${updates.size} camada(s) vinculada(s) aos ossos pelo nome!`);
  };

  const handleAutoRigFromActiveLayer = () => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    const buf = getLayerCanvas(fr.id, ly.id);
    const res = autoSliceCanvasToCutoutRig(buf, cutoutRig);
    if (res.attachedCount === 0) {
      notify('Desenhe ou importe um personagem de frente na camada ativa primeiro!');
      return;
    }
    pushCutoutSnapshot();
    setCutoutRig(res.rig);
    setTool('cutout');
    notify(`Auto-Rig 2D pronto! ${res.attachedCount} partes vinculadas automaticamente ao esqueleto.`);
  };

  const bakeCutoutToLayer = () => {
    const fr = frames[activeFrameIndex];
    const ly = fr?.layers[activeLayerIndex];
    if (!fr || !ly) return;
    pushSnapshot();
    const buf = getLayerCanvas(fr.id, ly.id);
    const ctx = buf.getContext('2d')!;
    const evaluated =
      cutoutRig.keyframes.length > 0
        ? evaluateCutoutRigAtFrame(cutoutRig, activeFrameIndex)
        : { ...cutoutRig, bones: applyAllIK2D(cutoutRig) };
    renderCutoutRigToContext(ctx, evaluated, false);
    setThumbTick((t) => t + 1);
    renderStage();
    notify('Pose do Rig 2D rasterizada na camada atual.');
  };

  const exportCurrentPng = async () => {
    const out = makeBlankCanvas(canvasW, canvasH);
    composeFrameToCtx(out.getContext('2d')!, activeFrameIndex, {
      includePaper: true,
      includeCutout: true,
      drawRigOverlay: false,
    });
    await exportCanvasWithDpi(out, 'png', exportDpi, `kuroi_quadro_${activeFrameIndex + 1}_${exportDpi}dpi.png`);
  };

  const exportAnimFormat = async (fmt: 'png' | 'webp' | 'psd' | 'ora') => {
    setExportMenuOpen(false);
    try {
      if (fmt === 'png' || fmt === 'webp') {
        const out = makeBlankCanvas(canvasW, canvasH);
        composeFrameToCtx(out.getContext('2d')!, activeFrameIndex, {
          includePaper: fmt === 'png' ? !exportTransparentFrames : true,
          includeCutout: true,
          drawRigOverlay: false,
        });
        await exportCanvasWithDpi(
          out,
          fmt,
          exportDpi,
          `kuroi_quadro_${activeFrameIndex + 1}_${exportDpi}dpi.${fmt}`
        );
        notify(`Quadro ${activeFrameIndex + 1} exportado em ${fmt.toUpperCase()} (${canvasW}×${canvasH}px @ ${exportDpi} DPI)!`);
        return;
      }

      const fr = frames[activeFrameIndex];
      if (!fr) return;
      const exportLayers: ExportableLayerInput[] = fr.layers.map((ly) => ({
        name: ly.name,
        canvas: getLayerCanvas(fr.id, ly.id),
        opacity: ly.opacity,
        visible: ly.visible,
        blendMode: ly.blendMode,
      }));

      if (fr.vectors && fr.vectors.length > 0) {
        const vecCanvas = makeBlankCanvas(canvasW, canvasH);
        renderVectorStrokesToCtx(vecCanvas.getContext('2d')!, fr.vectors, false);
        exportLayers.push({
          name: 'Traços Vetoriais',
          canvas: vecCanvas,
          opacity: 1,
          visible: true,
          blendMode: 'source-over',
        });
      }

      if (cutoutRig.enabled) {
        const rigCanvas = makeBlankCanvas(canvasW, canvasH);
        const evaluated =
          cutoutRig.keyframes.length > 0
            ? evaluateCutoutRigAtFrame(cutoutRig, activeFrameIndex)
            : { ...cutoutRig, bones: applyAllIK2D(cutoutRig) };
        renderCutoutRigToContext(rigCanvas.getContext('2d')!, evaluated, false);
        exportLayers.push({
          name: 'Rig Cut-Out 2D',
          canvas: rigCanvas,
          opacity: 1,
          visible: true,
          blendMode: 'source-over',
        });
      }

      if (fmt === 'psd') {
        exportLayersToPSD(
          canvasW,
          canvasH,
          exportLayers,
          `kuroi_2d_quadro_${activeFrameIndex + 1}_${exportDpi}dpi.psd`,
          exportDpi
        );
        notify(`.PSD exportado (${canvasW}×${canvasH}px @ ${exportDpi} DPI · ${exportLayers.length} camadas)!`);
      } else {
        await exportLayersToORA(
          canvasW,
          canvasH,
          exportLayers,
          `kuroi_2d_quadro_${activeFrameIndex + 1}_${exportDpi}dpi.ora`,
          exportDpi
        );
        notify(`.ORA (Krita) exportado (${canvasW}×${canvasH}px @ ${exportDpi} DPI · ${exportLayers.length} camadas)!`);
      }
    } catch (err) {
      notify(`Falha ao exportar ${fmt.toUpperCase()}: ${err instanceof Error ? err.message : 'erro inesperado'}`);
    }
  };

  const buildSpriteSheetDataUrl = () => {
    const indices = getSelectedFrameIndices();
    if (!indices.length) return '';
    const sheet = makeBlankCanvas(canvasW * indices.length, canvasH);
    const sctx = sheet.getContext('2d')!;
    indices.forEach((idx, col) => {
      const frC = makeBlankCanvas(canvasW, canvasH);
      composeFrameToCtx(frC.getContext('2d')!, idx, {
        includePaper: false,
        includeCutout: true,
        drawRigOverlay: false,
      });
      sctx.drawImage(frC, col * canvasW, 0);
    });
    return sheet.toDataURL('image/png');
  };

  const exportAllFramesSeparate = async () => {
    setExportMenuOpen(false);
    if (!frames.length) return;
    try {
      const pad = Math.max(3, String(frames.length).length);
      const items = frames.map((_, idx) => {
        const out = makeBlankCanvas(canvasW, canvasH);
        composeFrameToCtx(out.getContext('2d')!, idx, {
          includePaper: !exportTransparentFrames,
          includeCutout: true,
          drawRigOverlay: false,
        });
        return {
          name: `quadro_${String(idx + 1).padStart(pad, '0')}.png`,
          canvas: out,
        };
      });
      await exportPngSequenceZip(
        items,
        `kuroi_2d_quadros_${frames.length}x_${exportDpi}dpi.zip`,
        exportDpi
      );
      notify(
        `${frames.length} quadros separados (.PNG @ ${exportDpi} DPI${exportTransparentFrames ? ', fundo transparente' : ', papel branco'}) exportados em .ZIP!`
      );
    } catch (err) {
      notify(`Falha ao gerar ZIP de quadros: ${err instanceof Error ? err.message : 'erro inesperado'}`);
    }
  };

  const exportSpriteSheet = () => {
    setExportMenuOpen(false);
    try {
      const a = document.createElement('a');
      a.download = `kuroi_spritesheet_${frames.length}q.png`;
      a.href = buildSpriteSheetDataUrl();
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 500);
      notify(`Sprite Sheet exportado (${frames.length} quadros)!`);
    } catch (err) {
      notify(`Falha ao exportar Sprite Sheet: ${err instanceof Error ? err.message : 'erro inesperado'}`);
    }
  };

  const handleExportGodot2D = () => {
    const sheetUrl = buildSpriteSheetDataUrl();
    exportGodot2DPackage({
      rig: cutoutRig,
      frames,
      fps,
      canvasW,
      canvasH,
      spriteSheetDataUrl: sheetUrl,
    });
    notify('Pacote Godot 2D exportado (kuroi_rig_2d.json + KuroiCutout2D.gd + SpriteSheet)!');
  };

  const exportWebMVideo = async () => {
    if (exportingVideo) return;
    if (typeof MediaRecorder === 'undefined') {
      notify('Seu navegador não suporta gravação de vídeo .WebM direta.');
      return;
    }
    const expanded: number[] = [];
    const activeIndices = getSelectedFrameIndices();
    activeIndices.forEach((idx) => {
      const f = frames[idx];
      if (!f) return;
      const d = Math.max(1, f.duration || 1);
      for (let k = 0; k < d; k++) expanded.push(idx);
    });
    if (!expanded.length) return;
    const seq = pingPong && expanded.length > 2
      ? [...expanded, ...expanded.slice(1, -1).reverse()]
      : expanded;

    setExportingVideo(true);
    let mixAudioCtx: AudioContext | null = null;
    let mixAudioSrc: AudioBufferSourceNode | null = null;
    try {
      const off = makeBlankCanvas(canvasW, canvasH);
      const octx = off.getContext('2d')!;
      const videoStream = off.captureStream(Math.max(1, fps));
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

      if (audioDataUrl && !audioMuted && typeof AudioContext !== 'undefined') {
        try {
          const buf = await fetch(audioDataUrl).then((r) => r.arrayBuffer());
          mixAudioCtx = new AudioContext();
          const decoded = await mixAudioCtx.decodeAudioData(buf);
          mixAudioSrc = mixAudioCtx.createBufferSource();
          mixAudioSrc.buffer = decoded;
          const dest = mixAudioCtx.createMediaStreamDestination();
          mixAudioSrc.connect(dest);
          tracks.push(...dest.stream.getAudioTracks());
        } catch {
          // Segue exportando vídeo mesmo se o navegador não decodificar a faixa
        }
      }

      const stream = new MediaStream(tracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const done = new Promise<void>((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `kuroi_anime_${fps}fps.webm`;
          a.click();
          URL.revokeObjectURL(url);
          resolve();
        };
      });

      recorder.start();
      if (mixAudioSrc) {
        try {
          mixAudioSrc.start(0);
        } catch {
          // ignore
        }
      }
      const frameMs = 1000 / Math.max(1, fps);
      for (let i = 0; i < seq.length; i++) {
        octx.clearRect(0, 0, canvasW, canvasH);
        octx.fillStyle = '#ffffff';
        octx.fillRect(0, 0, canvasW, canvasH);
        const cam = evaluateCameraAtFrame(seq[i]);
        octx.save();
        applyCameraCtx(octx, cam, canvasW, canvasH);
        composeFrameToCtx(octx, seq[i], {
          includePaper: false,
          includeCutout: true,
          drawRigOverlay: false,
        });
        octx.restore();
        await new Promise((r) => setTimeout(r, frameMs));
      }
      if (mixAudioSrc) {
        try {
          mixAudioSrc.stop();
        } catch {
          // ignore
        }
      }
      recorder.stop();
      await done;
      notify(
        `Vídeo Anime (.WebM ${seq.length} quadros @ ${fps} FPS${mixAudioSrc ? ' + Áudio' : ''}) exportado!`
      );
    } catch {
      notify('Não foi possível exportar o vídeo .WebM.');
    } finally {
      if (mixAudioCtx) {
        try {
          await mixAudioCtx.close();
        } catch {
          // ignore
        }
      }
      setExportingVideo(false);
    }
  };

  useImperativeHandle(studioRef, () => ({
    exportProjectData: () => ({
      width: canvasW,
      height: canvasH,
      fps,
      activeFrameIndex,
      frames: frames.map((f) => ({
        ...f,
        layers: f.layers.map((l) => ({
          ...l,
          dataUrl: getLayerCanvas(f.id, l.id).toDataURL('image/png'),
        })),
      })),
      cutoutRig,
      audioDataUrl,
    }),
    importProjectData: async (data: any) => {
      if (!data?.frames?.length) return;
      const w = Number(data.width) || 640;
      const h = Number(data.height) || 800;
      layerBuffersRef.current.clear();

      for (const f of data.frames) {
        for (const l of f.layers || []) {
          const c = makeBlankCanvas(w, h);
          if (l.dataUrl) {
            await new Promise<void>((resolve) => {
              const img = new Image();
              img.onload = () => {
                c.getContext('2d')!.drawImage(img, 0, 0, w, h);
                resolve();
              };
              img.onerror = () => resolve();
              img.src = l.dataUrl;
            });
          }
          layerBuffersRef.current.set(`${f.id}:${l.id}`, c);
        }
      }
      setCanvasW(w);
      setCanvasH(h);
      setInputW(w);
      setInputH(h);
      if (data.fps) setFps(Number(data.fps));
      setFrames(
        data.frames.map((f: any) => ({
          id: f.id,
          name: f.name,
          duration: f.duration || 1,
          vectors: f.vectors || [],
          camera: f.camera,
          layers: (f.layers || []).map(({ dataUrl, ...meta }: any) => meta),
        }))
      );
      if (data.cutoutRig) setCutoutRig(data.cutoutRig);
      setAudioDataUrl(data.audioDataUrl || null);
      setActiveFrameIndex(Math.min(data.frames.length - 1, Number(data.activeFrameIndex) || 0));
      setActiveLayerIndex(0);
      setThumbTick((t) => t + 1);
    },
    setLightboxImage: (src: string) => {
      setLightbox((lb) => ({
        ...lb,
        src,
        frames: [],
        syncWithTimeline: false,
        name: 'Pose 3D',
        visible: true,
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      }));
      setInspectorTab('lightbox');
    },
    setLightboxSequence: (seqFrames: string[], name?: string) => {
      const clean = seqFrames.filter(Boolean);
      if (clean.length === 0) return;
      clean.forEach((url) => {
        if (!lightboxCacheRef.current.has(url)) {
          const im = new Image();
          im.src = url;
          lightboxCacheRef.current.set(url, im);
        }
      });
      setLightbox((lb) => ({
        ...lb,
        src: clean[0],
        frames: clean,
        syncWithTimeline: true,
        name: name || `Seq. 3D (${clean.length}q)`,
        visible: true,
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      }));
      setInspectorTab('lightbox');
    },
    insertImageToActiveLayer: (src: string) => {
      startPendingTransformFromSrc(src, 'Pose 3D importada');
      setInspectorTab('layers');
    },
  }));

  const currentFrame = frames[activeFrameIndex];
  const currentLayer = currentFrame?.layers[activeLayerIndex];
  const selectedCutoutBone = cutoutRig.bones.find((b) => b.id === cutoutRig.selectedBoneId);
  const frameVecCount = currentFrame?.vectors?.length || 0;

  const toolButtons: { id: Tool2D; label: string; icon: React.ReactNode; shortcut?: string }[] = [
    { id: 'pencil_2b', label: 'Lápis 2B', icon: <Pencil className="h-4 w-4" />, shortcut: 'B' },
    { id: 'charcoal', label: 'Carvão', icon: <Brush className="h-4 w-4" /> },
    { id: 'smudge', label: 'Esfuminho', icon: <Droplet className="h-4 w-4 text-sky-300" /> },
    { id: 'gpen', label: 'Nanquim', icon: <Brush className="h-4 w-4 opacity-80" /> },
    { id: 'fineliner', label: 'Ponta Fina', icon: <Pencil className="h-4 w-4 text-emerald-300" /> },
    { id: 'vector_pencil', label: 'Vetor', icon: <Spline className="h-4 w-4 text-[#38bdf8]" />, shortcut: 'V' },
    { id: 'vector_edit', label: 'Nós Vetor', icon: <GitCommitHorizontal className="h-4 w-4" /> },
    { id: 'eraser', label: 'Borracha', icon: <Eraser className="h-4 w-4" />, shortcut: 'E' },
    { id: 'fx_focus', label: 'FX Foco', icon: <Sparkles className="h-4 w-4 text-amber-300" /> },
    { id: 'fx_speed', label: 'FX Vel.', icon: <Sparkles className="h-4 w-4 text-sky-300" /> },
    { id: 'fx_impact', label: 'FX Impacto', icon: <Sparkles className="h-4 w-4 text-rose-300" /> },
    { id: 'fx_aura', label: 'FX Aura', icon: <Sparkles className="h-4 w-4 text-emerald-300" /> },
    { id: 'line', label: 'Linha/Persp', icon: <Minus className="h-4 w-4 -rotate-45" />, shortcut: 'L' },
    { id: 'guide', label: 'Régua/PF', icon: <Compass className="h-4 w-4 text-amber-300" /> },
    { id: 'transform_layer', label: 'Mover/Tam', icon: <Maximize2 className="h-4 w-4 text-[#38bdf8]" /> },
    { id: 'fill', label: 'Balde', icon: <PaintBucket className="h-4 w-4" />, shortcut: 'G' },
    { id: 'eyedropper', label: 'Cor', icon: <Pipette className="h-4 w-4" />, shortcut: 'I' },
    { id: 'select', label: 'Seleção', icon: <SquareDashed className="h-4 w-4" />, shortcut: 'M' },
    { id: 'cutout', label: 'Rig 2D', icon: <Bone className="h-4 w-4" />, shortcut: 'K' },
  ];

  const inspectorBody = (
    <div className="flex h-full flex-col">
      <div className="grid grid-cols-4 border-b border-white/10 bg-[#151820]">
        {[
          { id: 'brush', label: 'Pincel' },
          { id: 'layers', label: 'Camadas' },
          { id: 'lightbox', label: 'Mesa Luz' },
          { id: 'cutout', label: 'Rig 2D' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setInspectorTab(t.id as any)}
            className={`py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              inspectorTab === t.id
                ? 'border-b-2 border-[#4f8ff7] bg-[#1e222d] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {inspectorTab === 'brush' && (
          <>
            {/* Krita Live Scratchpad Preview & Pressure Curve */}
            <BrushPreviewPad
              settings={brush}
              onChangeCurve={(curve) => setBrush((b) => ({ ...b, pressureCurve: curve }))}
            />

            {/* Natural Brushes + FX Brushes */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-300">Pincéis Naturais, Carvão & Esfuminho</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(BRUSH_PRESETS) as BrushPresetId[]).map((pid) => {
                  const p = BRUSH_PRESETS[pid];
                  const isSel = tool === pid && !brush.customBrushId;
                  return (
                    <button
                      key={pid}
                      onClick={() => selectBrushPreset(pid)}
                      className={`flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                        isSel
                          ? 'border-[#4f8ff7] bg-[#4f8ff7]/15 text-white'
                          : 'border-white/10 bg-[#1e222d] text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <span className="text-[11px] font-medium">{p.label}</span>
                    </button>
                  );
                })}
              </div>
              {BRUSH_PRESETS[brush.preset] && (
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {BRUSH_PRESETS[brush.preset].shortDesc}
                </p>
              )}
            </div>

            {/* Imported Krita (.kpp / .bundle), GIMP (.gbr), Photoshop (.abr) & PNG Brushes */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <input
                ref={brushImportInputRef}
                type="file"
                multiple
                accept=".kpp,.bundle,.gbr,.abr,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleImportBrushFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-sky-300">
                  Pincéis & Retículas na Memória ({customBrushes.length})
                </span>
                <button
                  onClick={() => brushImportInputRef.current?.click()}
                  className="flex items-center gap-1 rounded border border-[#38bdf8]/40 bg-[#4f8ff7]/15 px-2 py-1 text-[10px] font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/25"
                  title="Importe pincéis do Krita (.kpp, .bundle), GIMP (.gbr), Photoshop (.abr) ou PNG"
                >
                  <Upload className="h-3 w-3" /> Importar Krita
                </button>
              </div>
              {/* Capture drawn stroke or screentone straight into memory */}
              <div className="space-y-1.5 rounded-lg border border-white/10 bg-[#12141a] p-2">
                <input
                  type="text"
                  value={captureBrushLabel}
                  onChange={(e) => setCaptureBrushLabel(e.target.value)}
                  placeholder="Nome do traço / retícula (opcional)"
                  className="w-full rounded border border-white/10 bg-[#181b23] px-2 py-1 text-[11px] text-white placeholder:text-slate-500"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => handleCaptureLayerToBrush('brush')}
                    className="rounded border border-emerald-400/40 bg-emerald-500/15 py-1 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                    title="Captura o traço desenhado na camada (ou seleção) como pincel reutilizável no Pincel e Vetor"
                  >
                    + Traço → Pincel
                  </button>
                  <button
                    onClick={() => handleCaptureLayerToBrush('screentone')}
                    className="rounded border border-amber-400/40 bg-amber-500/15 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-500/25"
                    title="Captura a camada/seleção como retícula contínua para pintar e vetorizar"
                  >
                    + Capturar Retícula
                  </button>
                </div>
              </div>
              {customBrushes.length === 0 ? (
                <p className="text-[10px] leading-snug text-slate-400">
                  Desenhe qualquer traço ou retícula e clique acima para salvar na memória, ou importe <strong>.kpp</strong>, <strong>.bundle</strong>, <strong>.gbr</strong>, <strong>.abr</strong> ou <strong>.png</strong> (funciona no Raster e Vetor!).
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {customBrushes.map((cb) => {
                    const activeTip = brush.customBrushId === cb.id;
                    return (
                      <div
                        key={cb.id}
                        className={`group flex items-center justify-between gap-1 rounded-lg border px-2 py-1 text-[10px] cursor-pointer ${
                          activeTip
                            ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-white'
                            : 'border-white/10 bg-[#1e222d] text-slate-300 hover:border-white/25'
                        }`}
                        onClick={() => selectCustomBrushTip(cb)}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <img
                            src={cb.tipDataUrl}
                            alt={cb.name}
                            className="h-5 w-5 shrink-0 rounded bg-[#12141a] object-contain invert"
                          />
                          <div className="min-w-0">
                            <div className="truncate">{cb.name}</div>
                            {cb.category === 'screentone' && (
                              <span className="text-[8px] uppercase text-amber-300">Retícula</span>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const next = customBrushes.filter((x) => x.id !== cb.id);
                            setCustomBrushes(next);
                            saveStoredCustomBrushes(next);
                            if (brush.customBrushId === cb.id) {
                              setBrush((b) => ({ ...b, customBrushId: undefined }));
                            }
                          }}
                          className="opacity-60 hover:text-rose-400 hover:opacity-100"
                          title="Remover pincel da memória"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Vector Textured Pencil & Node Tools */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Vetor Texturizado ({frameVecCount})</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400">Textura do Vetor:</span>
                <select
                  value={vectorPreset}
                  onChange={(e) => setVectorPreset(e.target.value as BrushPresetId)}
                  className="rounded border border-white/15 bg-[#12141a] px-2 py-1 text-[11px] text-white"
                >
                  <option value="pencil_2b">Lápis 2B (Grafite Real)</option>
                  <option value="pencil_hb">Lápis HB Técnico</option>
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
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => setTool('vector_pencil')}
                  className={`rounded-lg border py-1.5 text-[11px] font-medium ${
                    tool === 'vector_pencil' ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-white' : 'border-white/10 bg-[#1e222d] text-slate-300'
                  }`}
                >
                  Vetor Lápis (V)
                </button>
                <button
                  onClick={() => setTool('vector_ink')}
                  className={`rounded-lg border py-1.5 text-[11px] font-medium ${
                    tool === 'vector_ink' ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-white' : 'border-white/10 bg-[#1e222d] text-slate-300'
                  }`}
                >
                  Vetor Nanquim
                </button>
                <button
                  onClick={() => setTool('vector_edit')}
                  className={`rounded-lg border py-1.5 text-[11px] font-medium ${
                    tool === 'vector_edit' ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-white/10 bg-[#1e222d] text-slate-300'
                  }`}
                >
                  Editar Nós
                </button>
                <button
                  onClick={() => setTool('vector_move')}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-medium ${
                    tool === 'vector_move' ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-white/10 bg-[#1e222d] text-slate-300'
                  }`}
                >
                  <Move className="h-3 w-3" /> Mover Vetor
                </button>
              </div>
              {tool === 'vector_edit' && (
                <p className="text-[11px] text-slate-400">
                  Arraste nós azuis, dê duplo clique numa curva para inserir nó ou clique abaixo para excluir.
                </p>
              )}
              <div className="flex gap-1.5">
                {selectedVec && (
                  <button
                    onClick={deleteSelectedVectorNode}
                    className="flex-1 rounded border border-red-400/40 bg-red-500/15 py-1 text-[11px] text-red-200"
                  >
                    Excluir Nó
                  </button>
                )}
                {frameVecCount > 0 && (
                  <button
                    onClick={rasterizeVectorsToLayer}
                    className="flex-1 rounded border border-white/15 bg-[#232734] py-1 text-[11px] text-white"
                  >
                    Converter p/ Camada
                  </button>
                )}
              </div>
            </div>

            {/* Full Interactive HSV Color Picker */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="text-xs font-semibold text-slate-300">Seletor de Cor (HSV + Paleta Livre)</div>
              <ColorPickerPanel
                color={brush.color}
                onChange={(hex) => setBrush((b) => ({ ...b, color: hex }))}
              />
            </div>

            {/* Sliders */}
            <div className="space-y-3 border-t border-white/10 pt-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>{tool === 'eraser' ? 'Tamanho Borracha' : 'Tamanho do Traço'}</span>
                  <span className="font-mono-num text-[#38bdf8]">
                    {tool === 'eraser' ? brush.eraserSize : brush.size}px
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={tool === 'eraser' ? 160 : 90}
                  value={tool === 'eraser' ? brush.eraserSize : brush.size}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setBrush((b) =>
                      tool === 'eraser' ? { ...b, eraserSize: v } : { ...b, size: v }
                    );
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
                  min={10}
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
                  <span>Estabilizador de Traço</span>
                  <span className="font-mono-num text-[#38bdf8]">{brush.smoothing}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={95}
                  value={brush.smoothing}
                  onChange={(e) => setBrush((b) => ({ ...b, smoothing: Number(e.target.value) }))}
                  className="w-full accent-[#4f8ff7]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={brush.pressureSize}
                  onChange={(e) => setBrush((b) => ({ ...b, pressureSize: e.target.checked }))}
                  className="accent-[#4f8ff7]"
                />
                Pressão da caneta no tamanho
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={brush.pressureOpacity}
                  onChange={(e) => setBrush((b) => ({ ...b, pressureOpacity: e.target.checked }))}
                  className="accent-[#4f8ff7]"
                />
                Pressão da caneta na opacidade
              </label>

              {/* Manual Brush Fine-Tuning (for Krita imports & native brushes) */}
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
                          tipSharpness: undefined,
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
                          <span>Afunilamento (Entrada/Saída)</span>
                          <span className="font-mono-num text-[#38bdf8]">
                            {brush.taperStrength ?? (BRUSH_PRESETS[brush.preset]?.taperEnds ? 85 : 0)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={brush.taperStrength ?? (BRUSH_PRESETS[brush.preset]?.taperEnds ? 85 : 0)}
                          onChange={(e) => setBrush((b) => ({ ...b, taperStrength: Number(e.target.value) }))}
                          className="w-full accent-[#4f8ff7]"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between">
                          <span>Ponta Agulha (Afinamento Extra)</span>
                          <span className="font-mono-num text-[#38bdf8]">
                            {brush.tipSharpness ?? (brush.preset === 'gpen' || brush.preset === 'fineliner' ? 55 : 20)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={brush.tipSharpness ?? (brush.preset === 'gpen' || brush.preset === 'fineliner' ? 55 : 20)}
                          onChange={(e) => setBrush((b) => ({ ...b, tipSharpness: Number(e.target.value) }))}
                          className="w-full accent-[#4f8ff7]"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between">
                          <span>Ponta Mínima (até 0.5%)</span>
                          <span className="font-mono-num text-[#38bdf8]">
                            {Math.max(0.5, Number(((brush.minSizeRatio ?? 0.02) * 100).toFixed(1)))}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={100}
                          value={Math.max(1, Math.round((brush.minSizeRatio ?? 0.02) * 100))}
                          onChange={(e) =>
                            setBrush((b) => ({
                              ...b,
                              minSizeRatio: Number(e.target.value) <= 1 ? 0.005 : Number(e.target.value) / 100,
                            }))
                          }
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

            {/* Guide Ruler, Locked Level 0/90, Free Parallel Direction & Perspective Controls */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Réguas & Perspectiva</span>
                <button
                  onClick={() => setTool('guide')}
                  className="rounded border border-[#4f8ff7]/40 bg-[#4f8ff7]/15 px-2 py-0.5 text-[10px] text-[#7fb2ff]"
                >
                  Mover Pontos
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['off', '1pt', '2pt', '3pt'] as const).map((pm) => (
                  <button
                    key={pm}
                    onClick={() =>
                      setPerspGuide((pg) => ({ ...pg, mode: pm, enabled: pm !== 'off' }))
                    }
                    className={`rounded border py-1 text-[11px] font-medium ${
                      (pm === 'off' && (!perspGuide.enabled || perspGuide.mode === 'off')) ||
                      (perspGuide.enabled && perspGuide.mode === pm)
                        ? 'border-[#4f8ff7] bg-[#4f8ff7]/20 text-white'
                        : 'border-white/10 bg-[#1e222d] text-slate-300'
                    }`}
                  >
                    {pm === 'off' ? 'Desl.' : pm.toUpperCase()}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={perspGuide.snapToGuide}
                  onChange={(e) => setPerspGuide((pg) => ({ ...pg, snapToGuide: e.target.checked }))}
                  className="accent-[#4f8ff7]"
                />
                Alinhar ferramenta Linha (L) aos Pontos de Fuga
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={perspGuide.showRuleOfThirds}
                  onChange={(e) =>
                    setPerspGuide((pg) => ({ ...pg, showRuleOfThirds: e.target.checked }))
                  }
                  className="accent-[#38bdf8]"
                />
                Grade Regra dos Terços (Composição)
              </label>

              {/* Locked Level Ruler (0° Horizontal / 90° Vertical — never tilts!) */}
              <div className="rounded-lg border border-rose-400/30 bg-rose-500/10 p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-rose-200">Régua de Nível Travada (0° / 90°)</span>
                  <button
                    onClick={() =>
                      setPerspGuide((pg) => ({
                        ...pg,
                        levelRule: { enabled: !pg.levelRule?.enabled, axis: pg.levelRule?.axis || 'h' },
                        parallelRule: !pg.levelRule?.enabled
                          ? { ...pg.parallelRule!, enabled: false }
                          : pg.parallelRule,
                      }))
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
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
                    Horizontal 0°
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
                    Vertical 90°
                  </button>
                </div>
              </div>

              {/* Free Parallel Direction Ruler */}
              <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-emerald-200">Régua Paralela Livre (Ângulo Fixo)</span>
                  <button
                    onClick={() =>
                      setPerspGuide((pg) => ({
                        ...pg,
                        parallelRule: {
                          enabled: !pg.parallelRule?.enabled,
                          angleDeg: pg.parallelRule?.angleDeg ?? -35,
                        },
                        levelRule: !pg.parallelRule?.enabled
                          ? { ...pg.levelRule!, enabled: false }
                          : pg.levelRule,
                      }))
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      perspGuide.parallelRule?.enabled
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#12141a] text-slate-400'
                    }`}
                  >
                    {perspGuide.parallelRule?.enabled ? 'Ligada' : 'Desligada'}
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-300">
                  <span>Inclinação dos Traços:</span>
                  <span className="font-mono-num text-emerald-300">
                    {perspGuide.parallelRule?.angleDeg ?? -35}°
                  </span>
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
                      className="rounded border border-white/10 bg-[#12141a] py-0.5 text-[10px] text-slate-300 hover:border-emerald-400"
                    >
                      {ang}°
                    </button>
                  ))}
                </div>
              </div>

              {/* Static Non-Snapping Dashed Level Guide aligned to Sheet coordinates */}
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
                      perspGuide.visualLevel?.enabled
                        ? 'bg-orange-500 text-slate-950'
                        : 'bg-[#12141a] text-slate-400'
                    }`}
                  >
                    {perspGuide.visualLevel?.enabled ? 'Ligado' : 'Desligado'}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  Linha tracejada livre que não trava o pincel. Fica alinhada à folha mesmo quando você gira a tela.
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
                  <span>Inclinação do Tracejado:</span>
                  <span className="font-mono-num text-orange-300">
                    {perspGuide.visualLevel?.angleDeg ?? 0}°
                  </span>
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
                      className="rounded border border-white/10 bg-[#12141a] py-0.5 text-[10px] text-slate-300 hover:border-orange-400"
                    >
                      {ang}°
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Canvas size + Anime + Contest 300/600 DPI Quick Presets */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <span>Formato, Folha & Concurso (DPI)</span>
                <span className="font-mono-num text-[10px] text-[#38bdf8]">{exportDpi} DPI</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {[72, 150, 300, 600].map((d) => (
                  <button
                    key={d}
                    onClick={() => setExportDpi(d)}
                    className={`rounded border py-1 text-[10px] font-mono-num ${
                      exportDpi === d
                        ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-white'
                        : 'border-white/10 bg-[#1e222d] text-slate-300'
                    }`}
                  >
                    {d} DPI
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  onClick={() => applyCanvasResizeWithDims(1280, 720)}
                  className="rounded border border-white/10 bg-[#1e222d] py-1 text-[10px] text-amber-200 hover:border-amber-400"
                  title="Tela widescreen para cenas de anime"
                >
                  Anime 16:9
                </button>
                <button
                  onClick={() => applyCanvasResizeWithDims(512, 512)}
                  className="rounded border border-white/10 bg-[#1e222d] py-1 text-[10px] text-sky-200 hover:border-[#4f8ff7]"
                  title="Quadrado ideal para VFX 3D e Sprites"
                >
                  VFX 512²
                </button>
                <button
                  onClick={() => applyCanvasResizeWithDims(2480, 3508)}
                  className="rounded border border-emerald-400/35 bg-emerald-500/10 py-1 text-[10px] text-emerald-200 hover:border-emerald-400"
                  title="Folha A4 física em 300 DPI (210×297mm) para concursos e impressão"
                >
                  A4 300 DPI
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={inputW}
                  onChange={(e) => setInputW(Number(e.target.value))}
                  className="font-mono-num w-full rounded border border-white/10 bg-[#12141a] px-2 py-1.5 text-xs text-white"
                />
                <input
                  type="number"
                  value={inputH}
                  onChange={(e) => setInputH(Number(e.target.value))}
                  className="font-mono-num w-full rounded border border-white/10 bg-[#12141a] px-2 py-1.5 text-xs text-white"
                />
              </div>
              <button
                onClick={applyCanvasResize}
                className="w-full rounded-lg border border-white/15 bg-[#232734] py-1.5 text-xs font-medium text-white hover:bg-[#2d3242]"
              >
                Aplicar Tamanho
              </button>
              <div className="text-[10px] text-slate-400 font-mono-num">
                Especificação: {canvasW}×{canvasH}px · {(canvasW / exportDpi * 25.4).toFixed(0)}×{(canvasH / exportDpi * 25.4).toFixed(0)}mm @ {exportDpi} DPI
              </div>
            </div>
          </>
        )}

        {inspectorTab === 'layers' && currentFrame && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Camadas ({currentFrame.name})
              </span>
              <button
                onClick={addLayer}
                className="flex items-center gap-1 rounded-md bg-[#4f8ff7] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#3b7be3]"
              >
                <Plus className="h-3.5 w-3.5" /> Nova
              </button>
            </div>

            <div className="space-y-1.5">
              {[...currentFrame.layers].reverse().map((ly, revIdx) => {
                const realIdx = currentFrame.layers.length - 1 - revIdx;
                const isSel = realIdx === activeLayerIndex;
                return (
                  <div
                    key={ly.id}
                    onClick={() => setActiveLayerIndex(realIdx)}
                    className={`flex items-center gap-2 rounded-lg border p-2 cursor-pointer transition-colors ${
                      isSel
                        ? 'border-[#4f8ff7] bg-[#4f8ff7]/15'
                        : 'border-white/10 bg-[#1e222d] hover:border-white/20'
                    }`}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setFrames((prev) =>
                          prev.map((f, fi) =>
                            fi === activeFrameIndex
                              ? {
                                  ...f,
                                  layers: f.layers.map((l, li) =>
                                    li === realIdx ? { ...l, visible: !l.visible } : l
                                  ),
                                }
                              : f
                          )
                        );
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-white/10"
                    >
                      {ly.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-slate-500" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-white">
                        {ly.name}{' '}
                        {ly.alphaLock && (
                          <span className="text-[9px] text-[#38bdf8]">· α</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono-num">
                        {Math.round(ly.opacity * 100)}% · {ly.blendMode === 'multiply' ? 'Multiply' : 'Normal'}
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setFrames((prev) =>
                          prev.map((f, fi) =>
                            fi === activeFrameIndex
                              ? {
                                  ...f,
                                  layers: f.layers.map((l, li) =>
                                    li === realIdx ? { ...l, alphaLock: !l.alphaLock } : l
                                  ),
                                }
                              : f
                          )
                        );
                      }}
                      title="Bloqueio Alfa (Alpha Lock): pinta apenas dentro do desenho existente"
                      className={`flex h-7 w-7 items-center justify-center rounded hover:bg-white/10 ${
                        ly.alphaLock ? 'text-[#38bdf8]' : 'text-slate-400 opacity-65'
                      }`}
                    >
                      <Droplet className="h-3.5 w-3.5" />
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setFrames((prev) =>
                          prev.map((f, fi) =>
                            fi === activeFrameIndex
                              ? {
                                  ...f,
                                  layers: f.layers.map((l, li) =>
                                    li === realIdx ? { ...l, locked: !l.locked } : l
                                  ),
                                }
                              : f
                          )
                        );
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-white/10"
                    >
                      {ly.locked ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5 opacity-60" />}
                    </button>

                    {currentFrame.layers.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteLayer(realIdx);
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

            {currentLayer && (
              <div className="space-y-3 border-t border-white/10 pt-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Opacidade da Camada</span>
                    <span className="font-mono-num text-[#38bdf8]">{Math.round(currentLayer.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(currentLayer.opacity * 100)}
                    onChange={(e) => {
                      const val = Number(e.target.value) / 100;
                      setFrames((prev) =>
                        prev.map((f, fi) =>
                          fi === activeFrameIndex
                            ? {
                                ...f,
                                layers: f.layers.map((l, li) =>
                                  li === activeLayerIndex ? { ...l, opacity: val } : l
                                ),
                              }
                            : f
                        )
                      );
                    }}
                    className="w-full accent-[#4f8ff7]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-300">Mesclagem</span>
                  <select
                    value={currentLayer.blendMode}
                    onChange={(e) => {
                      const bm = e.target.value as 'source-over' | 'multiply';
                      setFrames((prev) =>
                        prev.map((f, fi) =>
                          fi === activeFrameIndex
                            ? {
                                ...f,
                                layers: f.layers.map((l, li) =>
                                  li === activeLayerIndex ? { ...l, blendMode: bm } : l
                                ),
                              }
                            : f
                        )
                      );
                    }}
                    className="rounded border border-white/15 bg-[#12141a] px-2 py-1 text-xs text-white"
                  >
                    <option value="source-over">Normal</option>
                    <option value="multiply">Multiply (Sombra/Tinta)</option>
                  </select>
                </div>

                <div className="flex gap-1.5">
                  <button
                    onClick={() => mergeLayerDown(activeLayerIndex)}
                    disabled={activeLayerIndex === 0}
                    className="flex-1 rounded-lg border border-white/15 bg-[#232734] py-1.5 text-xs text-white disabled:opacity-40"
                  >
                    Mesclar Abaixo
                  </button>
                  <button
                    onClick={flipActiveLayerHorizontal}
                    className="flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#232734] px-2.5 py-1.5 text-xs text-sky-200 hover:border-[#4f8ff7]"
                    title="Espelhar desenho da camada horizontalmente"
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      pushSnapshot();
                      const buf = getLayerCanvas(currentFrame.id, currentLayer.id);
                      buf.getContext('2d')!.clearRect(0, 0, canvasW, canvasH);
                      setThumbTick((t) => t + 1);
                      renderStage();
                    }}
                    className="flex-1 rounded-lg border border-white/15 bg-[#232734] py-1.5 text-xs text-white hover:bg-red-500/20"
                  >
                    Limpar
                  </button>
                </div>

                {/* Import Image + Interactive Free-Transform / Fit / Fill Full Page */}
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <input
                    ref={layerImgInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () =>
                        startPendingTransformFromSrc(String(reader.result), 'Imagem importada');
                      reader.readAsDataURL(file);
                      e.target.value = '';
                    }}
                  />
                  <div className="text-xs font-semibold text-slate-300">Imagem & Transformação Livre</div>
                  <button
                    onClick={() => layerImgInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#4f8ff7] py-2 text-xs font-medium text-white hover:bg-[#3b7be3]"
                  >
                    <Upload className="h-3.5 w-3.5" /> Importar Imagem p/ Camada
                  </button>
                  <button
                    onClick={startLayerFreeTransform}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#38bdf8]/45 bg-[#38bdf8]/15 py-1.5 text-xs font-medium text-[#7fb2ff] hover:bg-[#38bdf8]/25"
                    title="Move, redimensiona pelos cantos e gira livremente o conteúdo da camada ou pose 3D na tela"
                  >
                    <RotateCw className="h-3.5 w-3.5" /> Transformar Livre (Girar / Escalar)
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => transformActiveLayer('cover')}
                      className="rounded border border-white/15 bg-[#232734] py-1.5 text-[11px] text-white hover:border-[#4f8ff7]"
                    >
                      Ocupar Folha Inteira
                    </button>
                    <button
                      onClick={() => transformActiveLayer('fit')}
                      className="rounded border border-white/15 bg-[#232734] py-1.5 text-[11px] text-white hover:border-[#4f8ff7]"
                    >
                      Ajustar na Folha
                    </button>
                    <button
                      onClick={() => transformActiveLayer('scaleUp')}
                      className="rounded border border-white/15 bg-[#232734] py-1 text-[11px] text-slate-200"
                    >
                      Aumentar +18%
                    </button>
                    <button
                      onClick={() => transformActiveLayer('scaleDown')}
                      className="rounded border border-white/15 bg-[#232734] py-1 text-[11px] text-slate-200"
                    >
                      Diminuir -16%
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Câmera Animada da Cena 2D */}
            {(() => {
              const evalCam = evaluateCameraAtFrame(activeFrameIndex);
              const isKeyed = Boolean(currentFrame.camera);
              const updateCam = (patch: Partial<AnimCamera2D>) => {
                setFrames((prev) =>
                  prev.map((fr, idx) =>
                    idx === activeFrameIndex
                      ? { ...fr, camera: { ...evalCam, ...patch } }
                      : fr
                  )
                );
              };
              return (
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                      <Camera className="h-3.5 w-3.5" />
                      Câmera Animada (Q{activeFrameIndex + 1})
                    </span>
                    <label className="flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={previewAnimCamera}
                        onChange={(e) => setPreviewAnimCamera(e.target.checked)}
                        className="accent-sky-400"
                      />
                      Pré-ver
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => {
                        setFrames((prev) =>
                          prev.map((fr, idx) => {
                            if (idx === 0 && !fr.camera) return { ...fr, camera: { x: 0, y: 0, zoom: 1, rot: 0 } };
                            if (idx === activeFrameIndex) return { ...fr, camera: { x: 0, y: 0, zoom: 1.32, rot: 0 } };
                            return fr;
                          })
                        );
                        notify('Zoom In aplicado neste quadro!');
                      }}
                      className="rounded border border-sky-400/30 bg-sky-500/15 py-1 text-[11px] text-sky-200 hover:bg-sky-500/25"
                    >
                      Zoom In
                    </button>
                    <button
                      onClick={() => {
                        setFrames((prev) =>
                          prev.map((fr, idx) => {
                            if (idx === 0 && !fr.camera) return { ...fr, camera: { x: -70, y: 0, zoom: 1.15, rot: 0 } };
                            if (idx === activeFrameIndex) return { ...fr, camera: { x: 70, y: 0, zoom: 1.15, rot: 0 } };
                            return fr;
                          })
                        );
                        notify('Pan horizontal aplicado!');
                      }}
                      className="rounded border border-sky-400/30 bg-sky-500/15 py-1 text-[11px] text-sky-200 hover:bg-sky-500/25"
                    >
                      Pan Cena
                    </button>
                    <button
                      onClick={() => {
                        updateCam({ x: 14, y: -12, zoom: 1.12, rot: -3.5 });
                        notify('Tremor de impacto aplicado!');
                      }}
                      className="rounded border border-amber-400/30 bg-amber-500/15 py-1 text-[11px] text-amber-200 hover:bg-amber-500/25"
                    >
                      Tremor Impacto
                    </button>
                    <button
                      onClick={() => {
                        setFrames((prev) =>
                          prev.map((fr, idx) => (idx === activeFrameIndex ? { ...fr, camera: undefined } : fr))
                        );
                      }}
                      disabled={!isKeyed}
                      className="rounded border border-white/15 bg-[#232734] py-1 text-[11px] text-slate-300 disabled:opacity-40"
                    >
                      Resetar Q{activeFrameIndex + 1}
                    </button>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <label className="flex items-center justify-between gap-2">
                      <span>Zoom {evalCam.zoom.toFixed(2)}×</span>
                      <input
                        type="range"
                        min={0.5}
                        max={2.4}
                        step={0.05}
                        value={evalCam.zoom}
                        onChange={(e) => updateCam({ zoom: Number(e.target.value) })}
                        className="w-28 accent-sky-400"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2">
                      <span>Pan X ({Math.round(evalCam.x)})</span>
                      <input
                        type="range"
                        min={-300}
                        max={300}
                        step={5}
                        value={evalCam.x}
                        onChange={(e) => updateCam({ x: Number(e.target.value) })}
                        className="w-28 accent-sky-400"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2">
                      <span>Pan Y ({Math.round(evalCam.y)})</span>
                      <input
                        type="range"
                        min={-300}
                        max={300}
                        step={5}
                        value={evalCam.y}
                        onChange={(e) => updateCam({ y: Number(e.target.value) })}
                        className="w-28 accent-sky-400"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2">
                      <span>Giro ({Math.round(evalCam.rot)}°)</span>
                      <input
                        type="range"
                        min={-25}
                        max={25}
                        step={1}
                        value={evalCam.rot}
                        onChange={(e) => updateCam({ rot: Number(e.target.value) })}
                        className="w-28 accent-sky-400"
                      />
                    </label>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Quadros sem câmera marcada interpolam suavemente entre as chaves.
                  </p>
                </div>
              );
            })()}

            <label className="flex items-center gap-2 border-t border-white/10 pt-3 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={liveSync3D}
                onChange={(e) => setLiveSync3D(e.target.checked)}
                className="accent-[#4f8ff7]"
              />
              Sincronizar textura 3D ao trocar de quadro
            </label>
          </div>
        )}

        {inspectorTab === 'lightbox' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-200">Mesa de Luz &amp; Pose 3D</div>
              {lightbox.frames && lightbox.frames.length > 1 && (
                <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-medium text-emerald-200">
                  {lightbox.name || 'Seq. 3D'} · {lightbox.frames.length}q
                </span>
              )}
            </div>
            <input
              ref={lightboxInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  setLightbox((lb) => ({
                    ...lb,
                    src: String(reader.result),
                    frames: [],
                    syncWithTimeline: false,
                    visible: true,
                  }));
                };
                reader.readAsDataURL(file);
                e.target.value = '';
              }}
            />
            <div className="flex gap-2">
              <button
                onClick={() => lightboxInputRef.current?.click()}
                className="flex-1 rounded-lg bg-[#4f8ff7] py-2 text-xs font-medium text-white hover:bg-[#3b7be3]"
              >
                Importar Imagem
              </button>
              {(lightbox.src || (lightbox.frames && lightbox.frames.length > 0)) && (
                <button
                  onClick={() =>
                    setLightbox((lb) => ({
                      ...lb,
                      src: null,
                      frames: [],
                      syncWithTimeline: false,
                      name: '',
                    }))
                  }
                  className="rounded-lg border border-white/15 bg-[#232734] px-3 py-2 text-xs text-slate-200"
                >
                  Remover
                </button>
              )}
            </div>
            {lightbox.frames && lightbox.frames.length > 1 && (
              <div className="space-y-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-2">
                <label className="flex items-center justify-between text-[11px] text-emerald-100 cursor-pointer">
                  <span>Sincronizar quadros 3D com Timeline 2D</span>
                  <input
                    type="checkbox"
                    checked={Boolean(lightbox.syncWithTimeline)}
                    onChange={(e) =>
                      setLightbox((lb) => ({ ...lb, syncWithTimeline: e.target.checked }))
                    }
                    className="accent-emerald-400"
                  />
                </label>
                <div className="flex items-center justify-between text-[10px] text-emerald-200/80">
                  <span>
                    Exibindo ref Q{Math.min(lightbox.frames.length, activeFrameIndex + 1)}/{lightbox.frames.length}
                  </span>
                  {frames.length < lightbox.frames.length && (
                    <button
                      onClick={() => {
                        const needed = lightbox.frames!.length - frames.length;
                        if (needed <= 0) return;
                        const added: AnimFrameMeta[] = [];
                        for (let i = 0; i < needed; i++) {
                          const nfId = uid('fr');
                          const nl1 = uid('ly');
                          const nl2 = uid('ly');
                          layerBuffersRef.current.set(`${nfId}:${nl1}`, makeBlankCanvas(canvasW, canvasH));
                          layerBuffersRef.current.set(`${nfId}:${nl2}`, makeBlankCanvas(canvasW, canvasH));
                          added.push({
                            id: nfId,
                            name: `Quadro ${frames.length + i + 1}`,
                            duration: 1,
                            vectors: [],
                            layers: [
                              { id: nl1, name: 'Rascunho', visible: true, locked: false, alphaLock: false, opacity: 0.75, blendMode: 'source-over' },
                              { id: nl2, name: 'Arte-Final', visible: true, locked: false, alphaLock: false, opacity: 1, blendMode: 'source-over' },
                            ],
                          });
                        }
                        setFrames((prev) => [...prev, ...added]);
                        notify(`${needed} quadros 2D criados para acompanhar toda a sequência 3D!`);
                      }}
                      className="rounded bg-emerald-500/25 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-500/40"
                    >
                      + Completar {lightbox.frames.length - frames.length}q 2D
                    </button>
                  )}
                </div>
              </div>
            )}
            {activeLightboxSrc && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    const img = lightboxImgRef.current;
                    if (!img) return;
                    const fitSc = Math.min(canvasW / img.width, canvasH / img.height);
                    const coverSc = Math.max(canvasW / img.width, canvasH / img.height);
                    setLightbox((lb) => ({
                      ...lb,
                      scale: Number((coverSc / fitSc).toFixed(2)),
                      x: 0,
                      y: 0,
                    }));
                  }}
                  className="rounded border border-[#4f8ff7]/40 bg-[#4f8ff7]/15 py-1.5 text-[11px] font-medium text-[#7fb2ff]"
                >
                  Ocupar Folha Inteira
                </button>
                <button
                  onClick={() =>
                    setLightbox((lb) => ({ ...lb, scale: 1, x: 0, y: 0, rotation: 0 }))
                  }
                  className="rounded border border-white/15 bg-[#232734] py-1.5 text-[11px] text-white"
                >
                  Ajustar & Centralizar
                </button>
                <button
                  onClick={() => activeLightboxSrc && drawImageOntoLayer(activeLightboxSrc, 'fit')}
                  className="col-span-2 rounded border border-white/15 bg-[#232734] py-1.5 text-[11px] text-slate-200 hover:border-[#4f8ff7]"
                >
                  Copiar p/ Camada Atual (Para Pintar/Mover)
                </button>
              </div>
            )}
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={lightbox.visible}
                onChange={(e) => setLightbox((lb) => ({ ...lb, visible: e.target.checked }))}
                className="accent-[#4f8ff7]"
              />
              Exibir referência na folha
            </label>
            {[
              ['Opacidade', Math.round(lightbox.opacity * 100), 5, 100, (v: number) => setLightbox((l) => ({ ...l, opacity: v / 100 })), '%'],
              ['Escala', Math.round(lightbox.scale * 100), 20, 350, (v: number) => setLightbox((l) => ({ ...l, scale: v / 100 })), '%'],
              ['Posição X', lightbox.x, -400, 400, (v: number) => setLightbox((l) => ({ ...l, x: v })), 'px'],
              ['Posição Y', lightbox.y, -400, 400, (v: number) => setLightbox((l) => ({ ...l, y: v })), 'px'],
              ['Rotação', lightbox.rotation, -180, 180, (v: number) => setLightbox((l) => ({ ...l, rotation: v })), '°'],
            ].map(([label, val, min, max, setter, unit]: any) => (
              <div key={label}>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>{label}</span>
                  <span className="font-mono-num text-[#38bdf8]">{val}{unit}</span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={val}
                  onChange={(e) => setter(Number(e.target.value))}
                  className="w-full accent-[#4f8ff7]"
                />
              </div>
            ))}
          </div>
        )}

        {inspectorTab === 'cutout' && (
          <div className="space-y-3">
            <input
              ref={boneImgInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                const targetId = boneUploadTargetRef.current || cutoutRig.selectedBoneId;
                if (!file || !targetId) return;
                const reader = new FileReader();
                reader.onload = () => {
                  pushCutoutSnapshot();
                  const dataUrl = String(reader.result);
                  setCutoutRig((r) => ({
                    ...r,
                    enabled: true,
                    bones: r.bones.map((b) =>
                      b.id === targetId ? { ...b, customImage: dataUrl, imageScale: b.imageScale ?? 1 } : b
                    ),
                  }));
                  notify('Imagem PNG aplicada no osso! Ajuste a escala se precisar.');
                };
                reader.readAsDataURL(file);
                e.target.value = '';
              }}
            />

            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Cut-Out Rig 2D (IK + FK)</span>
              <button
                onClick={() => {
                  const nextOn = !cutoutRig.enabled;
                  setCutoutRig((r) => ({ ...r, enabled: nextOn }));
                  if (nextOn) setTool('cutout');
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  cutoutRig.enabled ? 'bg-[#4f8ff7] text-white' : 'bg-[#232734] text-slate-300'
                }`}
              >
                {cutoutRig.enabled ? 'Rig Ativo' : 'Ativar Rig'}
              </button>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cutoutRig.showOverlay}
                onChange={(e) => setCutoutRig((r) => ({ ...r, showOverlay: e.target.checked }))}
                className="accent-[#4f8ff7]"
              />
              Mostrar linhas e pivôs do esqueleto
            </label>

            {/* Auto-Rig 1-Click + Mirror Pose + Body Proportion Presets */}
            <div className="space-y-1.5 rounded-lg border border-white/10 bg-[#1e222d] p-2.5">
              <div className="text-[11px] font-semibold text-slate-200">Auto-Rig & Proporção</div>
              <button
                onClick={handleAutoRigFromActiveLayer}
                className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#38bdf8]/40 bg-[#4f8ff7]/20 py-1.5 text-[11px] font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/30"
                title="Recorta e vincula automaticamente um personagem desenhado de frente na camada ativa aos ossos!"
              >
                <Wand2 className="h-3.5 w-3.5" /> Auto-Rig da Camada Ativa (1 Clique)
              </button>
              <div className="grid grid-cols-3 gap-1">
                {([
                  ['anime', 'Anime'],
                  ['chibi', 'Chibi'],
                  ['hero', 'Herói'],
                ] as const).map(([st, lbl]) => (
                    <button
                      onClick={() => {
                        pushCutoutSnapshot();
                        setCutoutRig((r) => applyCutoutBodyStyle(r, st));
                        setTool('cutout');
                      }}
                      className="rounded border border-white/10 bg-[#252a38] py-1 text-[11px] text-slate-200 hover:border-[#4f8ff7]"
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    pushCutoutSnapshot();
                    setCutoutRig((r) => mirrorCutoutPose(r));
                    notify('Pose 2D espelhada (Esq ↔ Dir)');
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded border border-white/10 bg-[#252a38] py-1 text-[11px] text-slate-200 hover:border-[#4f8ff7]"
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5 text-[#38bdf8]" /> Espelhar Pose (Esq ↔ Dir)
                </button>
              </div>

              {/* In-App Cut-Out Puppet Workshop: Draw or Select -> Capture straight onto Bones */}
              <div className="space-y-2 rounded-lg border border-[#38bdf8]/35 bg-[#1a2030] p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[#38bdf8]">
                    Oficina de Cut-Out (Sem Baixar PNG)
                  </span>
                  <button
                    onClick={() => setCutoutWorkshopOpen((v) => !v)}
                    className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                      cutoutWorkshopOpen
                        ? 'bg-[#4f8ff7] text-white'
                        : 'border border-white/15 bg-[#252a38] text-slate-200'
                    }`}
                  >
                    {cutoutWorkshopOpen ? 'Guiado Ativo' : 'Construtor Guiado'}
                  </button>
                </div>

                {cutoutWorkshopOpen && (
                  <div className="space-y-1.5 rounded-md border border-white/10 bg-[#121621] p-2 text-[10px] text-slate-300">
                    <div>
                      Desenhando parte:{' '}
                      <strong className="text-[#7fb2ff]">
                        {selectedCutoutBone?.name || 'Cabeça'}
                      </strong>{' '}
                      (desenhe deitado na horizontal ou vertical — você pode girar depois!).
                    </div>
                    <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                      <input
                        type="checkbox"
                        checked={cutoutClearOnCapture}
                        onChange={(e) => setCutoutClearOnCapture(e.target.checked)}
                        className="accent-[#38bdf8]"
                      />
                      Limpar camada ao salvar para desenhar a próxima parte
                    </label>
                    <div className="flex gap-1">
                      <button
                        onClick={() => selectBrushPreset(brush.preset === 'eraser' ? 'pencil_2b' : brush.preset)}
                        className="flex-1 rounded border border-white/15 bg-[#232734] py-1 text-[10px] text-white"
                      >
                        Desenhar (Pincel)
                      </button>
                      <button
                        onClick={() =>
                          attachActiveLayerToBone(cutoutRig.selectedBoneId || 'head', {
                            clearAfter: cutoutClearOnCapture,
                            advanceNext: true,
                          })
                        }
                        className="flex-1 rounded bg-emerald-500 py-1 text-[10px] font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Salvar Peça & Próximo →
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() =>
                      attachActiveLayerToBone(cutoutRig.selectedBoneId || undefined, {
                        clearAfter: false,
                        advanceNext: false,
                      })
                    }
                    className="rounded border border-[#4f8ff7]/45 bg-[#4f8ff7]/20 py-1.5 text-[10px] font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/30"
                    title="Captura o desenho da camada ativa (ou seleção M) direto para o osso selecionado!"
                  >
                    Capturar Camada/Sel.
                  </button>
                  <button
                    onClick={handleAutoMatchLayersToCutout}
                    className="rounded border border-emerald-400/40 bg-emerald-500/15 py-1.5 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                    title="Vincula camadas chamadas Cabeça, Tronco, Braço Esq, etc. aos ossos automaticamente"
                  >
                    Camadas → Ossos
                  </button>
                </div>

                <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                  {cutoutRig.bones.map((b) => (
                    <div
                      key={b.id}
                      className={`flex items-center justify-between gap-1 rounded px-1.5 py-1 text-[11px] ${
                        cutoutRig.selectedBoneId === b.id ? 'bg-[#4f8ff7]/20 text-white' : 'text-slate-300'
                      }`}
                    >
                      <button
                        onClick={() => setCutoutRig((r) => ({ ...r, selectedBoneId: b.id }))}
                        className="truncate text-left flex-1"
                      >
                        {b.name} {b.customImage ? '✓' : ''}
                      </button>
                      <button
                        onClick={() =>
                          attachActiveLayerToBone(b.id, {
                            clearAfter: cutoutWorkshopOpen ? cutoutClearOnCapture : false,
                            advanceNext: cutoutWorkshopOpen,
                          })
                        }
                        className="rounded border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-200 hover:bg-emerald-500/30"
                        title="Capturar desenho atual (camada ou seleção) direto neste osso"
                      >
                        Usar Desenho
                      </button>
                      <button
                        onClick={() => {
                          boneUploadTargetRef.current = b.id;
                          setCutoutRig((r) => ({ ...r, selectedBoneId: b.id, enabled: true }));
                          boneImgInputRef.current?.click();
                        }}
                        className="rounded border border-white/15 bg-[#252a38] px-1.5 py-0.5 text-[10px] text-[#7fb2ff] hover:border-[#4f8ff7]"
                        title="Opcional: importar arquivo PNG externo"
                      >
                        PNG
                      </button>
                      {b.customImage && (
                        <button
                          onClick={() => {
                            pushCutoutSnapshot();
                            setCutoutRig((r) => ({
                              ...r,
                              bones: r.bones.map((bn) =>
                                bn.id === b.id ? { ...bn, customImage: undefined } : bn
                              ),
                            }));
                          }}
                          className="rounded px-1 py-0.5 text-[10px] text-slate-400 hover:text-red-300"
                          title="Remover desenho deste osso"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* 1-Click Animation Cycle Presets + Interpolation Mode */}
              <div className="space-y-2 rounded-lg border border-white/10 bg-[#1e222d] p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-200">Animação Pronta & Interpolação</span>
                </div>
                <select
                  value={cutoutEase}
                  onChange={(e) => setCutoutEase(e.target.value as EaseType)}
                  className="w-full rounded border border-white/15 bg-[#12141a] px-2 py-1 text-[11px] text-white"
                >
                  <option value="easeInOut">Interpolação: Suave (Ease In-Out)</option>
                  <option value="easeIn">Interpolação: Acelerar (Ease In)</option>
                  <option value="easeOut">Interpolação: Desacelerar (Ease Out)</option>
                  <option value="linear">Interpolação: Linear Constante</option>
                  <option value="step">Interpolação: Anime (Passo / Hold)</option>
                </select>
                <div className="grid grid-cols-2 gap-1">
                  {([
                    ['idle', 'Respiração'],
                    ['walk', 'Andar (Ciclo)'],
                    ['attack', 'Golpe / Ação'],
                    ['jump', 'Pulo'],
                  ] as const).map(([pid, lbl]) => (
                    <button
                      key={pid}
                      onClick={() => {
                        pushCutoutSnapshot();
                        const kfs = generateCutoutAnimPreset(cutoutRig, pid, cutoutEase);
                        setCutoutRig((r) => ({ ...r, enabled: true, keyframes: kfs }));
                        setPlaying(true);
                        notify(`Ciclo "${lbl}" gerado! Use pelo menos 7 quadros para ver completo.`);
                      }}
                      className="rounded border border-white/10 bg-[#252a38] py-1 text-[11px] text-slate-200 hover:border-[#4f8ff7]"
                    >
                      ▶ {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Add custom child bone / accessory */}
              <div className="space-y-1.5 rounded-lg border border-white/10 bg-[#1e222d] p-2.5">
                <div className="text-[11px] font-semibold text-slate-200">Adicionar Novo Osso / Peça Filho</div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newBoneName}
                    onChange={(e) => setNewBoneName(e.target.value)}
                    placeholder="Ex: Capa, Espada, Cauda"
                    className="min-w-0 flex-1 rounded border border-white/15 bg-[#12141a] px-2 py-1 text-xs text-white"
                  />
                  <button
                    onClick={() => {
                      pushCutoutSnapshot();
                      const parentId = cutoutRig.selectedBoneId || 'torso';
                      setCutoutRig((r) => addCustomBoneToRig(r, parentId, newBoneName));
                      setTool('cutout');
                      notify(`Osso "${newBoneName}" adicionado em ${selectedCutoutBone?.name || 'Tronco'}!`);
                    }}
                    className="flex items-center gap-1 rounded bg-[#4f8ff7] px-2.5 py-1 text-xs font-medium text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Osso
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                <div className="text-xs font-medium text-slate-300">Alvos de Cinemática Inversa (IK 2D)</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    ['handL', 'Mão Esq.'],
                    ['handR', 'Mão Dir.'],
                    ['footL', 'Pé Esq.'],
                    ['footR', 'Pé Dir.'],
                  ] as [CutoutIKKey, string][]).map(([k, lbl]) => {
                    const ik = cutoutRig.ikTargets[k];
                    return (
                      <div key={k} className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            pushCutoutSnapshot();
                            toggleCutoutIK(k);
                          }}
                          className={`flex-1 rounded border px-2 py-1.5 text-xs font-medium ${
                            ik.enabled
                              ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                              : 'border-white/10 bg-[#1e222d] text-slate-300'
                          }`}
                        >
                          IK {lbl}
                        </button>
                        {ik.enabled && (
                          <button
                            onClick={() => {
                              pushCutoutSnapshot();
                              setCutoutRig((r) => ({
                                ...r,
                                ikTargets: {
                                  ...r.ikTargets,
                                  [k]: { ...r.ikTargets[k], flip: !r.ikTargets[k].flip },
                                },
                              }));
                            }}
                            className="rounded border border-white/10 bg-[#232734] px-2 py-1.5 text-[10px] text-slate-300"
                          >
                            Flip
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {selectedCutoutBone && (
                <div className="space-y-2 border-t border-white/10 pt-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Osso: <strong className="text-white">{selectedCutoutBone.name}</strong></span>
                    <span className="font-mono-num text-[#38bdf8]">{Math.round(selectedCutoutBone.angle)}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={Math.round(selectedCutoutBone.angle)}
                    onChange={(e) => {
                      const ang = Number(e.target.value);
                      setCutoutRig((r) => ({
                        ...r,
                        bones: r.bones.map((b) =>
                          b.id === selectedCutoutBone.id ? { ...b, angle: ang } : b
                        ),
                      }));
                    }}
                    className="w-full accent-[#4f8ff7]"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => {
                        boneUploadTargetRef.current = selectedCutoutBone.id;
                        boneImgInputRef.current?.click();
                      }}
                      className="flex items-center justify-center gap-1 rounded border border-[#4f8ff7]/40 bg-[#4f8ff7]/15 py-1.5 text-[11px] text-[#7fb2ff] hover:bg-[#4f8ff7]/25"
                    >
                      <Upload className="h-3 w-3" /> Importar PNG
                    </button>
                    <button
                      onClick={() => attachActiveLayerToBone(selectedCutoutBone.id)}
                      className="rounded border border-emerald-400/35 bg-emerald-500/15 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-500/25"
                    >
                      Usar Camada
                    </button>
                  </div>
                  {selectedCutoutBone.customImage && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between text-[11px] text-slate-300">
                        <span>Escala da Peça</span>
                        <span className="font-mono-num text-[#38bdf8]">
                          {Math.round((selectedCutoutBone.imageScale ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={30}
                        max={300}
                        value={Math.round((selectedCutoutBone.imageScale ?? 1) * 100)}
                        onChange={(e) => {
                          const sc = Number(e.target.value) / 100;
                          setCutoutRig((r) => ({
                            ...r,
                            bones: r.bones.map((b) =>
                              b.id === selectedCutoutBone.id ? { ...b, imageScale: sc } : b
                            ),
                          }));
                        }}
                        className="w-full accent-[#4f8ff7]"
                      />
                      <button
                        onClick={() => {
                          pushCutoutSnapshot();
                          setCutoutRig((r) => ({
                            ...r,
                            bones: r.bones.map((b) =>
                              b.id === selectedCutoutBone.id ? { ...b, customImage: undefined } : b
                            ),
                          }));
                        }}
                        className="w-full rounded border border-white/15 bg-[#232734] py-1 text-[11px] text-slate-300"
                      >
                        Remover Desenho do Osso
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                <button
                  onClick={insertCutoutKeyframe}
                  className="w-full rounded-lg bg-[#4f8ff7] py-2 text-xs font-medium text-white hover:bg-[#3b7be3]"
                >
                  + Salvar Keyframe no Quadro {activeFrameIndex + 1}
                </button>
                <button
                  onClick={bakeCutoutToLayer}
                  className="w-full rounded-lg border border-white/15 bg-[#232734] py-2 text-xs font-medium text-white hover:bg-[#2c3142]"
                >
                  Rasterizar Pose na Camada Atual
                </button>
                <button
                  onClick={handleExportGodot2D}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-400/45 bg-[#4f8ff7]/15 py-2 text-xs font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/25"
                  title="Baixa kuroi_rig_2d.json + KuroiCutout2D.gd + Sprite Sheet PNG para Godot 4"
                >
                  <Download className="h-3.5 w-3.5" /> Pacote Godot 2D (.JSON + .GD)
                </button>
                <button
                  onClick={() => {
                    pushCutoutSnapshot();
                    setCutoutRig(createDefaultCutoutRig(canvasW, canvasH));
                  }}
                  className="w-full rounded-lg border border-white/10 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Resetar Esqueleto 2D
                </button>
              </div>
            </div>
          )}
      </div>
    </div>
  );

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#12141a]">
      {/* Top Studio Sub-toolbar */}
      {!zenMode && (
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#181b23] px-2.5 py-1.5 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleUndo}
            disabled={undoCount === 0}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#222632] text-slate-200 hover:bg-[#2c3140] disabled:opacity-35"
            title="Desfazer (Ctrl+Z)"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoCount === 0}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#222632] text-slate-200 hover:bg-[#2c3140] disabled:opacity-35"
            title="Refazer (Ctrl+Y)"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <div className="mx-0.5 h-5 w-px bg-white/10" />
          <button
            onClick={() => setSymmetryX((s) => !s)}
            title="Simetria Bilateral (X)"
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium whitespace-nowrap ${
              symmetryX
                ? 'border-[#4f8ff7] bg-[#4f8ff7]/20 text-[#38bdf8]'
                : 'border-white/10 bg-[#222632] text-slate-300'
            }`}
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Simetria</span>
          </button>
          <div className="relative">
            <button
              onClick={() => setOnionPanelOpen((v) => !v)}
              title="Configurar Onion Skin (quantos quadros anteriores e posteriores exibir)"
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium whitespace-nowrap ${
                onionPrevCount > 0 || onionNextCount > 0
                  ? 'border-[#4f8ff7] bg-[#4f8ff7]/20 text-[#38bdf8]'
                  : 'border-white/10 bg-[#222632] text-slate-300'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                Onion ({onionPrevCount}A / {onionNextCount}P)
              </span>
            </button>
            {onionPanelOpen && (
              <>
                <div className="fixed inset-0 z-[105]" onClick={() => setOnionPanelOpen(false)} />
                <div className="fixed left-4 top-24 z-[115] w-64 rounded-xl border border-white/15 bg-[#181b23] p-3 shadow-2xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between font-semibold text-white">
                    <span>Onion Skin 2D</span>
                    <button
                      onClick={() => {
                        setOnionPrevCount(0);
                        setOnionNextCount(0);
                      }}
                      className="text-[10px] text-slate-400 hover:text-white"
                    >
                      Desligar tudo
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sky-300">Anteriores (Azul)</span>
                    <div className="flex items-center gap-1">
                      {[0, 1, 2, 3, 4].map((n) => (
                        <button
                          key={n}
                          onClick={() => setOnionPrevCount(n)}
                          className={`h-6 w-6 rounded text-[11px] font-mono-num ${
                            onionPrevCount === n
                              ? 'bg-[#38bdf8] text-slate-950 font-bold'
                              : 'bg-[#222632] text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-300">Posteriores (Verde)</span>
                    <div className="flex items-center gap-1">
                      {[0, 1, 2, 3, 4].map((n) => (
                        <button
                          key={n}
                          onClick={() => setOnionNextCount(n)}
                          className={`h-6 w-6 rounded text-[11px] font-mono-num ${
                            onionNextCount === n
                              ? 'bg-emerald-400 text-slate-950 font-bold'
                              : 'bg-[#222632] text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 leading-snug">
                    Funciona de forma independente — pode ligar só os posteriores mesmo no Quadro 1!
                  </p>
                </div>
              </>
            )}
          </div>
          <button
            onClick={fitCanvasToView}
            title="Ajustar tela (F)"
            className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#222632] px-2 text-xs text-slate-300 hover:text-white whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="font-mono-num">{Math.round(viewZoom * 100)}%</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={floatingRefInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleAddFloatingRefFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />
          <button
            onClick={() => {
              if (floatingRefs.length === 0) {
                floatingRefInputRef.current?.click();
              } else {
                setShowFloatingRefs((v) => !v);
              }
            }}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium whitespace-nowrap ${
              showFloatingRefs && floatingRefs.length > 0
                ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-[#38bdf8]'
                : 'border-white/10 bg-[#222632] text-slate-200 hover:border-[#4f8ff7]'
            }`}
            title="Referências soltas flutuantes na tela (mova, amplie, gire e ajuste opacidade)"
          >
            <ImagePlus className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span className="hidden xl:inline">
              {floatingRefs.length > 0 ? `Refs (${floatingRefs.length})` : '+ Ref Solta'}
            </span>
          </button>
          <button
            onClick={() => setSafeFrame16x9((s) => !s)}
            className={`hidden xl:flex h-9 items-center gap-1 rounded-lg border px-2 text-xs font-medium whitespace-nowrap ${
              safeFrame16x9
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-[#222632] text-slate-300'
            }`}
            title="Guia de câmera Anime 16:9 (não aparece ao exportar)"
          >
            <span>16:9</span>
          </button>
          <button
            onClick={() => {
              const indices = getSelectedFrameIndices();
              const selFrames = indices.map((idx) => buildFrameDataUrl(idx, true));
              if (onSendVFXTo3D) {
                onSendVFXTo3D(
                  selFrames.length > 0 ? selFrames : [buildFrameDataUrl(activeFrameIndex, true)],
                  selFrames.length > 1 ? `VFX Anime (${selFrames.length}q)` : 'VFX Desenhado'
                );
              } else {
                onSendSequenceTo3D(selFrames);
              }
            }}
            className="hidden sm:flex h-9 items-center gap-1.5 rounded-lg border border-[#38bdf8]/40 bg-[#4f8ff7]/15 px-2.5 text-xs font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/25 whitespace-nowrap"
            title="Envia seu desenho ou animação transparente (respeitando o trecho selecionado) direto para o VFX 3D"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span>{frameRange.enabled ? 'VFX Trecho → 3D' : 'VFX → 3D'}</span>
          </button>
          {onSendRefSequenceTo3D && (
            <button
              onClick={() => {
                const indices = getSelectedFrameIndices();
                const selFrames = indices.map((idx) => buildFrameDataUrl(idx, false));
                onSendRefSequenceTo3D(
                  selFrames.length > 0 ? selFrames : [buildFrameDataUrl(activeFrameIndex, false)],
                  selFrames.length > 1 ? `Ref 2D (${selFrames.length}q)` : 'Ref 2D'
                );
              }}
              className="hidden sm:flex h-9 items-center gap-1 rounded-lg border border-white/15 bg-[#222632] px-2 text-xs font-medium text-emerald-200 hover:border-emerald-400 whitespace-nowrap"
              title="Enviar esta animação 2D como Folha de Referência sincronizada na Timeline do Estúdio 3D"
            >
              <ImagePlus className="h-3.5 w-3.5 text-emerald-300" />
              <span>Ref → 3D</span>
            </button>
          )}
          <button
            onClick={() => onSendToManga(buildFrameDataUrl(activeFrameIndex, true), 'panel')}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-[#222632] px-2.5 text-xs font-medium text-slate-200 hover:border-[#4f8ff7] whitespace-nowrap"
            title="Envia o quadro atual para dentro do painel selecionado no Mangá"
          >
            <Send className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span className="hidden md:inline">Para Mangá</span>
          </button>
          <div className="relative">
            <button
              onClick={() => setExportMenuOpen((o) => !o)}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#4f8ff7] px-2.5 text-xs font-medium text-white hover:bg-[#3b7be3] whitespace-nowrap"
              title="Exportar em .PSD (Com Camadas), .ORA (Krita/GIMP), .PNG ou .WebP"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exportar</span>
            </button>
          </div>
          <button
            onClick={exportWebMVideo}
            disabled={exportingVideo}
            className="hidden md:flex h-9 items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-45 whitespace-nowrap"
            title="Exporta a animação completa em vídeo .WebM respeitando as exposições (1x/2x/3x)"
          >
            <Video className="h-3.5 w-3.5" />
            <span>{exportingVideo ? 'Gravando...' : 'Vídeo'}</span>
          </button>
          <button
            onClick={exportSpriteSheet}
            className="hidden lg:flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#222632] px-2.5 text-xs font-medium text-slate-200 hover:bg-[#2c3140] whitespace-nowrap"
          >
            Sprite Sheet
          </button>
          <button
            onClick={handleExportGodot2D}
            className="hidden xl:flex h-9 items-center gap-1.5 rounded-lg border border-sky-400/40 bg-[#4f8ff7]/15 px-2.5 text-xs font-medium text-[#7fb2ff] hover:bg-[#4f8ff7]/25 whitespace-nowrap"
            title="Exporta kuroi_rig_2d.json + KuroiCutout2D.gd + Sprite Sheet PNG para Godot 4"
          >
            Godot 2D
          </button>
          <button
            onClick={() => setZenMode(true)}
            className="flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#222632] px-2 text-xs text-slate-200 hover:text-white whitespace-nowrap"
            title="Tela Limpa (ocultar barras e economizar espaço)"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#38bdf8]" />
          </button>
          <button
            onClick={() => setMobileInspectorOpen((o) => !o)}
            className="flex lg:hidden h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#222632] px-2.5 text-xs font-medium text-white whitespace-nowrap"
          >
            <Sliders className="h-3.5 w-3.5 text-[#4f8ff7]" />
            <span>Painel</span>
          </button>
        </div>
      </div>
      )}

      {/* Unclipped Fixed Export Popover (Escapes overflow-x-auto toolbar) */}
      {!zenMode && exportMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-[110]"
            onClick={() => setExportMenuOpen(false)}
          />
          <div className="fixed right-3 top-24 z-[120] w-72 rounded-xl border border-white/15 bg-[#181b23] p-2 shadow-2xl space-y-1">
            <div className="px-1 pb-1.5 border-b border-white/10 flex items-center justify-between text-[10px] text-slate-300 font-mono-num">
              <span>{canvasW}×{canvasH}px</span>
              <div className="flex gap-1">
                {[150, 300, 600].map((d) => (
                  <button
                    key={d}
                    onClick={() => setExportDpi(d)}
                    className={`rounded px-1.5 py-0.5 ${
                      exportDpi === d ? 'bg-[#4f8ff7] text-white' : 'bg-[#232734] text-slate-300'
                    }`}
                  >
                    {d} DPI
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 rounded-lg bg-[#12141a] px-2 py-1.5 text-[11px] text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={exportTransparentFrames}
                onChange={(e) => setExportTransparentFrames(e.target.checked)}
                className="accent-[#38bdf8]"
              />
              <span>Fundo transparente (.PNG / Quadros)</span>
            </label>

            <div className="px-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Quadro Atual ({activeFrameIndex + 1}/{frames.length})
            </div>
            <button
              onClick={() => exportAnimFormat('psd')}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-white hover:bg-[#4f8ff7]/20"
            >
              <span>.PSD (Com Camadas)</span>
              <span className="text-[10px] text-sky-300 font-mono-num">{exportDpi} DPI</span>
            </button>
            <button
              onClick={() => exportAnimFormat('ora')}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-white hover:bg-[#4f8ff7]/20"
            >
              <span>.ORA (Krita / GIMP)</span>
              <span className="text-[10px] text-emerald-300 font-mono-num">{exportDpi} DPI</span>
            </button>
            <button
              onClick={() => exportAnimFormat('png')}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-white/10"
            >
              <span>Quadro Atual (.PNG Sem Perda)</span>
              <span className="text-[10px] text-slate-400 font-mono-num">{exportDpi} DPI</span>
            </button>
            <button
              onClick={() => exportAnimFormat('webp')}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-white/10"
            >
              <span>Quadro Atual (.WebP)</span>
              <span className="text-[10px] text-slate-400">Web</span>
            </button>

            <div className="border-t border-white/10 px-1.5 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Todos os Quadros / Animação ({frames.length})
            </div>
            <button
              onClick={exportAllFramesSeparate}
              className="flex w-full items-center justify-between rounded-lg bg-[#4f8ff7]/15 px-2.5 py-2 text-left text-xs font-medium text-sky-200 hover:bg-[#4f8ff7]/25"
            >
              <span>Todos Quadros Separados (.ZIP)</span>
              <span className="text-[10px] text-sky-300 font-mono-num">{frames.length} PNGs</span>
            </button>
            <button
              onClick={exportSpriteSheet}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-white/10"
            >
              <span>Sprite Sheet Horizontal (.PNG)</span>
              <span className="text-[10px] text-slate-400 font-mono-num">{frames.length}q</span>
            </button>
            <button
              onClick={() => {
                setExportMenuOpen(false);
                exportWebMVideo();
              }}
              disabled={exportingVideo}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-emerald-200 hover:bg-emerald-500/15 disabled:opacity-45"
            >
              <span>{exportingVideo ? 'Gravando .WebM...' : 'Vídeo Anime (.WebM)'}</span>
              <span className="text-[10px] text-emerald-300 font-mono-num">{fps} FPS</span>
            </button>
            <button
              onClick={() => {
                setExportMenuOpen(false);
                handleExportGodot2D();
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-sky-200 hover:bg-[#4f8ff7]/15"
            >
              <span>Pacote Godot 2D (JSON + Script)</span>
              <span className="text-[10px] text-sky-300">Godot 4</span>
            </button>
          </div>
        </>
      )}

      {/* Main Middle Area */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Tool Dock */}
        {!zenMode && (
        <aside className="flex w-13 sm:w-14 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-white/10 bg-[#181b23] py-2">
          {toolButtons.map((tb) => {
            const isSel = tool === tb.id;
            return (
              <button
                key={tb.id}
                onClick={() => {
                  if (tb.id === 'cutout') {
                    setCutoutRig((r) => ({ ...r, enabled: true }));
                    setTool('cutout');
                    setInspectorTab('cutout');
                  } else if (tb.id in BRUSH_PRESETS) {
                    selectBrushPreset(tb.id as BrushPresetId);
                  } else {
                    setTool(tb.id);
                  }
                }}
                className={`relative flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg transition-colors ${
                  isSel
                    ? 'bg-[#4f8ff7] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
                title={tb.shortcut ? `${tb.label} (${tb.shortcut})` : tb.label}
              >
                {tb.icon}
                <span className="mt-0.5 text-[8.5px] leading-none opacity-90">{tb.label}</span>
              </button>
            );
          })}
        </aside>
        )}

        {/* Central Drawing Viewport */}
        <div
          ref={viewportRef}
          onWheel={handleWheel}
          className="studio-grid-bg relative flex flex-1 items-center justify-center overflow-hidden"
        >
          <div
            style={{
              transform: `translate(${viewX}px, ${viewY}px) rotate(${viewRot}deg) scale(${viewZoom})`,
              transformOrigin: 'center center',
            }}
            className="relative shadow-2xl ring-1 ring-black/60"
          >
            <canvas
              ref={stageCanvasRef}
              width={canvasW}
              height={canvasH}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              onPointerLeave={() => {
                hoverCanvasPtRef.current = null;
                renderStage();
              }}
              onDoubleClick={handleStageDoubleClick}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none' }}
              className="block bg-white cursor-crosshair"
            />

            {/* Interactive Free-Transform Box & Handles (Drag, Corner Scale, Top Rotation) */}
            {pendingTransform && (
              <div
                style={{
                  left: pendingTransform.cx,
                  top: pendingTransform.cy,
                  width: Math.max(24, pendingTransform.w * pendingTransform.scale),
                  height: Math.max(24, pendingTransform.h * pendingTransform.scale),
                  transform: `translate(-50%, -50%) rotate(${pendingTransform.rot}deg)`,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  const startCanvas = screenToCanvas(e.clientX, e.clientY);
                  const origCx = pendingTransform.cx;
                  const origCy = pendingTransform.cy;
                  const onMove = (ev: PointerEvent) => {
                    const cur = screenToCanvas(ev.clientX, ev.clientY);
                    setPendingTransform((pt) =>
                      pt
                        ? { ...pt, cx: origCx + (cur.x - startCanvas.x), cy: origCy + (cur.y - startCanvas.y) }
                        : pt
                    );
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
                className="absolute z-25 cursor-move border-2 border-dashed border-[#38bdf8] bg-[#38bdf8]/5"
              >
                {/* Top Rotation Handle */}
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    const cx = pendingTransform.cx;
                    const cy = pendingTransform.cy;
                    const onMove = (ev: PointerEvent) => {
                      const cur = screenToCanvas(ev.clientX, ev.clientY);
                      const deg = (Math.atan2(cur.y - cy, cur.x - cx) * 180) / Math.PI + 90;
                      setPendingTransform((pt) => (pt ? { ...pt, rot: Math.round(deg) } : pt));
                    };
                    const onUp = () => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                  title="Girar livremente"
                  className="absolute -top-8 left-1/2 flex h-5 w-5 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border border-white bg-amber-400 text-slate-950 shadow-md"
                >
                  <RotateCw className="h-3 w-3" />
                </div>
                <div className="pointer-events-none absolute -top-3 left-1/2 h-3 w-0.5 -translate-x-1/2 bg-amber-400" />

                {/* Bottom-Right Uniform Scale Handle */}
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    const cx = pendingTransform.cx;
                    const cy = pendingTransform.cy;
                    const startC = screenToCanvas(e.clientX, e.clientY);
                    const startDist = Math.max(12, Math.hypot(startC.x - cx, startC.y - cy));
                    const startScale = pendingTransform.scale;
                    const onMove = (ev: PointerEvent) => {
                      const cur = screenToCanvas(ev.clientX, ev.clientY);
                      const d = Math.max(8, Math.hypot(cur.x - cx, cur.y - cy));
                      const nextScale = Math.max(0.08, Math.min(6, startScale * (d / startDist)));
                      setPendingTransform((pt) => (pt ? { ...pt, scale: nextScale } : pt));
                    };
                    const onUp = () => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                  title="Escalar proporcionalmente"
                  className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-white bg-[#38bdf8] shadow"
                />
              </div>
            )}
          </div>

          {/* Floating Free-Transform Action Bar */}
          {pendingTransform && (
            <div className="absolute top-3 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-xl border border-[#38bdf8]/60 bg-[#141720]/95 px-3 py-1.5 shadow-2xl backdrop-blur-md">
              <span className="text-[11px] font-semibold text-[#38bdf8]">
                Ajustar Pose / Imagem ({Math.round(pendingTransform.scale * 100)}% · {Math.round(pendingTransform.rot)}°)
              </span>
              <button
                onClick={() =>
                  setPendingTransform((pt) =>
                    pt
                      ? {
                          ...pt,
                          scale: Math.min(canvasW / pt.w, canvasH / pt.h) * 0.94,
                          cx: canvasW / 2,
                          cy: canvasH / 2,
                          rot: 0,
                        }
                      : pt
                  )
                }
                className="rounded border border-white/15 bg-[#232734] px-2 py-1 text-[11px] text-slate-200 hover:border-[#38bdf8]"
              >
                Ajustar
              </button>
              <button
                onClick={() =>
                  setPendingTransform((pt) =>
                    pt
                      ? {
                          ...pt,
                          scale: Math.max(canvasW / pt.w, canvasH / pt.h),
                          cx: canvasW / 2,
                          cy: canvasH / 2,
                        }
                      : pt
                  )
                }
                className="rounded border border-white/15 bg-[#232734] px-2 py-1 text-[11px] text-slate-200 hover:border-[#38bdf8]"
              >
                Preencher
              </button>
              <button
                onClick={() =>
                  setPendingTransform((pt) => (pt ? { ...pt, flipped: !pt.flipped } : pt))
                }
                className="rounded border border-white/15 bg-[#232734] px-2 py-1 text-[11px] text-slate-200 hover:border-[#38bdf8]"
              >
                Espelhar X
              </button>
              <button
                onClick={commitPendingTransform}
                className="flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Check className="h-3.5 w-3.5" /> Confirmar
              </button>
              <button
                onClick={cancelPendingTransform}
                className="rounded border border-rose-400/40 bg-rose-500/20 px-2 py-1 text-[11px] text-rose-200 hover:bg-rose-500/30"
              >
                Cancelar
              </button>
            </div>
          )}

          <FloatingRefBoard
            items={floatingRefs}
            onChange={setFloatingRefs}
            onAddFiles={handleAddFloatingRefFiles}
            visible={showFloatingRefs}
          />

          {zenMode && (
            <button
              onClick={() => setZenMode(false)}
              className="absolute left-2.5 top-2.5 z-30 flex h-9 items-center gap-1.5 rounded-lg border border-[#38bdf8] bg-[#4f8ff7] px-3 text-xs font-medium text-white shadow-lg"
            >
              <Minimize2 className="h-3.5 w-3.5" /> Mostrar Barras
            </button>
          )}

          {!zenMode && hasSelectionRect && !pendingTransform && (
            <div className="absolute top-3 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1 rounded-xl border border-[#38bdf8]/60 bg-[#141720]/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md">
              <span className="px-1 text-[10px] font-semibold text-[#38bdf8]">Seleção Ativa:</span>
              <button
                onClick={clearSelectionPixels}
                className="flex items-center gap-1 rounded bg-rose-500/20 border border-rose-400/40 px-2 py-1 text-[10px] font-medium text-rose-200 hover:bg-rose-500/30"
              >
                <Trash2 className="h-3 w-3" /> Apagar (Del)
              </button>
              <button
                onClick={() => {
                  attachActiveLayerToBone(cutoutRig.selectedBoneId || 'head', {
                    clearAfter: cutoutClearOnCapture,
                    advanceNext: true,
                  });
                  setInspectorTab('cutout');
                }}
                className="flex items-center gap-1 rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-1 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/30"
              >
                <Bone className="h-3 w-3" /> Para Osso ({selectedCutoutBone?.name || 'Cut-Out'})
              </button>
              <button
                onClick={() => {
                  selectionRef.current = null;
                  setHasSelectionRect(false);
                  renderStage();
                }}
                className="rounded border border-white/15 bg-[#232734] px-2 py-1 text-[10px] text-slate-300"
              >
                Limpar (Esc)
              </button>
            </div>
          )}

          {!zenMode && cutoutWorkshopOpen && (
            <div className="absolute top-3 right-3 z-25 flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-[#141720]/95 px-2.5 py-1.5 shadow-xl">
              <span className="text-[10px] text-emerald-200 font-medium">
                Oficina: <strong className="text-white">{selectedCutoutBone?.name || 'Cabeça'}</strong>
              </span>
              <button
                onClick={() =>
                  attachActiveLayerToBone(cutoutRig.selectedBoneId || 'head', {
                    clearAfter: cutoutClearOnCapture,
                    advanceNext: true,
                  })
                }
                className="rounded bg-emerald-500 px-2 py-1 text-[10px] font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Salvar Peça & Próximo →
              </button>
            </div>
          )}

          {!zenMode && (
            <div className="lg:hidden absolute left-2 bottom-2 z-20 flex flex-wrap items-center gap-1 rounded-xl border border-white/15 bg-[#181b23]/95 p-1 shadow-xl max-w-[calc(100vw-16px)]">
              <button
                onClick={handleUndo}
                disabled={undoCount === 0}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#232734] text-white disabled:opacity-35"
                title="Desfazer"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={handleRedo}
                disabled={redoCount === 0}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#232734] text-white disabled:opacity-35"
                title="Refazer"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <div className="h-5 w-px bg-white/10" />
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
              <div className="h-5 w-px bg-white/10" />
              <button
                onClick={() => setViewZoom((z) => Math.max(0.2, Number((z * 0.85).toFixed(2))))}
                className="flex h-8 px-1.5 items-center justify-center rounded-lg bg-[#232734] text-[10px] text-slate-200"
                title="Afastar Zoom (-)"
              >
                Z−
              </button>
              <button
                onClick={fitCanvasToView}
                className="flex h-8 px-1.5 items-center justify-center rounded-lg bg-[#232734] text-[10px] font-mono-num text-[#38bdf8]"
                title="Ajustar na tela (F)"
              >
                {Math.round(viewZoom * 100)}%
              </button>
              <button
                onClick={() => setViewZoom((z) => Math.min(5, Number((z * 1.18).toFixed(2))))}
                className="flex h-8 px-1.5 items-center justify-center rounded-lg bg-[#232734] text-[10px] text-slate-200"
                title="Aproximar Zoom (+)"
              >
                Z+
              </button>
              <button
                onClick={() => setViewRot((r) => (r === 0 ? 15 : 0))}
                className="flex h-8 px-1.5 items-center justify-center rounded-lg bg-[#232734] text-[10px] text-slate-200"
                title="Girar / Zerar rotação (R / 5)"
              >
                {viewRot === 0 ? '↻' : '0°'}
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

          <div className="pointer-events-none hidden lg:block absolute bottom-2 left-2 rounded-md bg-[#12141a]/80 px-2.5 py-1 text-[11px] text-slate-300 font-mono-num">
            {canvasW}×{canvasH}px · {currentLayer?.name || 'Camada'} · {Math.round(viewRot)}°
          </div>
        </div>

        {/* Desktop Right Inspector */}
        {!zenMode && (
        <aside className="hidden lg:flex w-80 shrink-0 flex-col border-l border-white/10 bg-[#181b23]">
          {inspectorBody}
        </aside>
        )}

        {/* Mobile Bottom Sheet Inspector */}
        {mobileInspectorOpen && (
          <div className="fixed inset-x-0 bottom-14 top-24 z-40 flex flex-col rounded-t-2xl border-t border-white/15 bg-[#181b23] shadow-2xl lg:hidden">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
              <span className="text-xs font-semibold text-white">Pincéis, Cor, Camadas & Rig</span>
              <button
                onClick={() => setMobileInspectorOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">{inspectorBody}</div>
          </div>
        )}
      </div>

      {/* Bottom Collapsible Timeline */}
      {!zenMode && (
      <div className="relative border-t border-white/10 bg-[#181b23]">
        {tweenModalOpen && (
          <div className="absolute bottom-full left-3 mb-2 z-30 w-80 max-w-[calc(100vw-24px)] rounded-xl border border-white/15 bg-[#181c26] p-3 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-white">Interpolar Quadros 2D (Auto Tween)</span>
              <button
                onClick={() => setTweenModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                title="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 mb-2.5">
              {([
                ['vectors', 'Vetores A→B'],
                ['layer', 'Camada Atual'],
                ['cutout', 'Cut-Out 2D'],
              ] as const).map(([mId, mLabel]) => (
                <button
                  key={mId}
                  onClick={() => setTweenMode(mId)}
                  className={`rounded-md border py-1 text-[11px] font-medium ${
                    tweenMode === mId
                      ? 'border-[#4f8ff7] bg-[#4f8ff7]/20 text-white'
                      : 'border-white/10 bg-[#222632] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {mLabel}
                </button>
              ))}
            </div>

            <div className="space-y-2 text-[11px]">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5 text-slate-300">
                  <span>Quadros novos</span>
                  <select
                    value={tweenCount}
                    onChange={(e) => setTweenCount(Number(e.target.value))}
                    className="w-full rounded border border-white/15 bg-[#12141a] px-2 py-1 text-xs text-white"
                  >
                    {[2, 3, 4, 6, 8, 12].map((n) => (
                      <option key={n} value={n}>+{n} quadros</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-0.5 text-slate-300">
                  <span>Curva / Ritmo</span>
                  <select
                    value={tweenEase}
                    onChange={(e) => setTweenEase(e.target.value as EaseType)}
                    className="w-full rounded border border-white/15 bg-[#12141a] px-2 py-1 text-xs text-white"
                  >
                    <option value="easeInOut">Suave (Ease In-Out)</option>
                    <option value="easeIn">Acelerar (Ease In)</option>
                    <option value="easeOut">Frear (Ease Out)</option>
                    <option value="linear">Linear</option>
                    <option value="step">Passo (Anime)</option>
                  </select>
                </label>
              </div>

              {tweenMode === 'vectors' && (
                <div className="space-y-2 rounded-lg border border-white/10 bg-[#12151d] p-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5 text-slate-300">
                      <span>Quadro A (Início)</span>
                      <select
                        value={tweenFromIdx}
                        onChange={(e) => setTweenFromIdx(Number(e.target.value))}
                        className="w-full rounded border border-white/15 bg-[#181b23] px-1.5 py-1 text-xs text-white"
                      >
                        {frames.map((fr, idx) => (
                          <option key={fr.id} value={idx}>Q{idx + 1} · {fr.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-0.5 text-slate-300">
                      <span>Quadro B (Fim)</span>
                      <select
                        value={tweenToIdx}
                        onChange={(e) => setTweenToIdx(Number(e.target.value))}
                        className="w-full rounded border border-white/15 bg-[#181b23] px-1.5 py-1 text-xs text-white"
                      >
                        {frames.map((fr, idx) => (
                          <option key={fr.id} value={idx}>Q{idx + 1} · {fr.name}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Transforma automaticamente traços da ferramenta Vetor de A até B sem redesenhar cada quadro.
                  </p>
                  <button
                    onClick={handleApplyVectorTween}
                    className="w-full rounded-md bg-[#4f8ff7] py-1.5 text-xs font-semibold text-white hover:bg-[#3e7de6]"
                  >
                    Gerar Transição de Vetores
                  </button>
                </div>
              )}

              {tweenMode === 'layer' && (
                <div className="space-y-2 rounded-lg border border-white/10 bg-[#12151d] p-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="space-y-0.5 text-slate-300">
                      <span>Mover X (px)</span>
                      <input
                        type="number"
                        value={tweenDx}
                        onChange={(e) => setTweenDx(Number(e.target.value) || 0)}
                        className="w-full rounded border border-white/15 bg-[#181b23] px-2 py-1 text-xs text-white"
                      />
                    </label>
                    <label className="space-y-0.5 text-slate-300">
                      <span>Mover Y (px)</span>
                      <input
                        type="number"
                        value={tweenDy}
                        onChange={(e) => setTweenDy(Number(e.target.value) || 0)}
                        className="w-full rounded border border-white/15 bg-[#181b23] px-2 py-1 text-xs text-white"
                      />
                    </label>
                    <label className="space-y-0.5 text-slate-300">
                      <span>Rotação (°)</span>
                      <input
                        type="number"
                        value={tweenRot}
                        onChange={(e) => setTweenRot(Number(e.target.value) || 0)}
                        className="w-full rounded border border-white/15 bg-[#181b23] px-2 py-1 text-xs text-white"
                      />
                    </label>
                    <label className="space-y-0.5 text-slate-300">
                      <span>Escala Final (%)</span>
                      <input
                        type="number"
                        min={10}
                        max={400}
                        value={tweenScalePct}
                        onChange={(e) => setTweenScalePct(Number(e.target.value) || 100)}
                        className="w-full rounded border border-white/15 bg-[#181b23] px-2 py-1 text-xs text-white"
                      />
                    </label>
                  </div>
                  <label className="block space-y-0.5 text-slate-300">
                    <div className="flex justify-between">
                      <span>Opacidade Final</span>
                      <span>{tweenOpacityPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={tweenOpacityPct}
                      onChange={(e) => setTweenOpacityPct(Number(e.target.value))}
                      className="w-full accent-[#4f8ff7]"
                    />
                  </label>
                  <button
                    onClick={handleApplyLayerTransformTween}
                    className="w-full rounded-md bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    Animar Camada em +{tweenCount} Quadros
                  </button>
                </div>
              )}

              {tweenMode === 'cutout' && (
                <div className="space-y-2 rounded-lg border border-white/10 bg-[#12151d] p-2">
                  <p className="text-[10px] text-slate-300">
                    Cria +{tweenCount} quadros na timeline com poses intermediárias já calculadas entre dois keyframes do Cut-Out 2D.
                  </p>
                  <div className="text-[10px] text-slate-400">
                    Keyframes atuais no Cut-Out: <strong className="text-white">{cutoutRig.keyframes.length}</strong>
                  </div>
                  <button
                    onClick={handleGenerateCutoutTweens}
                    className="w-full rounded-md bg-cyan-600 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500"
                  >
                    Gerar Intermediários do Cut-Out
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 px-3 py-1.5">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              onClick={() => setPlaying((p) => !p)}
              className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap ${
                playing ? 'bg-amber-500 text-slate-950' : 'bg-[#4f8ff7] text-white'
              }`}
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{playing ? 'Pausar' : 'Reproduzir'}</span>
            </button>
            <button
              onClick={addFrame}
              className="flex h-8 items-center gap-1 rounded-md border border-white/10 bg-[#222632] px-2.5 text-xs text-slate-200 hover:bg-[#2c3140] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" /> Quadro
            </button>
            <button
              onClick={duplicateFrame}
              className="flex h-8 items-center gap-1 rounded-md border border-white/10 bg-[#222632] px-2.5 text-xs text-slate-200 hover:bg-[#2c3140] whitespace-nowrap"
              title="Duplicar quadro atual"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={deleteFrame}
              disabled={frames.length <= 1}
              className="flex h-8 items-center gap-1 rounded-md border border-white/10 bg-[#222632] px-2.5 text-xs text-slate-200 hover:bg-red-500/20 disabled:opacity-35 whitespace-nowrap"
              title="Excluir quadro"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <label className="ml-1 flex items-center gap-1.5 text-xs text-slate-300 whitespace-nowrap">
              <span>FPS</span>
              <input
                type="number"
                min={1}
                max={30}
                value={fps}
                onChange={(e) => setFps(Math.max(1, Math.min(30, Number(e.target.value) || 12)))}
                className="font-mono-num w-12 rounded border border-white/15 bg-[#12141a] px-1.5 py-1 text-xs text-white"
              />
            </label>
            <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#12141a] px-2 py-1 text-[11px] whitespace-nowrap">
              <span className="text-sky-300">Ant:</span>
              <select
                value={onionPrevCount}
                onChange={(e) => setOnionPrevCount(Number(e.target.value))}
                className="bg-transparent text-white font-mono-num outline-none"
                title="Quantidade de quadros anteriores no Onion Skin"
              >
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n} className="bg-[#181b23]">
                    {n}
                  </option>
                ))}
              </select>
              <span className="text-emerald-300 ml-1">Post:</span>
              <select
                value={onionNextCount}
                onChange={(e) => setOnionNextCount(Number(e.target.value))}
                className="bg-transparent text-white font-mono-num outline-none"
                title="Quantidade de quadros posteriores no Onion Skin"
              >
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n} className="bg-[#181b23]">
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#12141a] px-1.5 py-1 text-[10px] whitespace-nowrap">
              <button
                onClick={selectLastAndCurrentFrames2D}
                className={`rounded px-1.5 py-0.5 font-medium ${
                  frameRange.enabled
                    ? 'bg-[#4f8ff7] text-white'
                    : 'bg-[#222632] text-slate-300 hover:text-white'
                }`}
                title="Selecionar trecho de quadros (mínimo último + atual) para Play, Vídeo, Sprite Sheet e VFX"
              >
                {frameRange.enabled
                  ? `Trecho Q${Math.min(frameRange.start, frameRange.end) + 1}..Q${Math.max(frameRange.start, frameRange.end) + 1}`
                  : 'Último + Atual'}
              </button>
              {frameRange.enabled && (
                <>
                  <input
                    type="number"
                    min={1}
                    max={frames.length}
                    value={Math.min(frames.length, frameRange.start + 1)}
                    onChange={(e) =>
                      setFrameRange((r) => ({
                        ...r,
                        start: Math.max(0, Math.min(frames.length - 1, (Number(e.target.value) || 1) - 1)),
                      }))
                    }
                    className="w-9 rounded bg-[#222632] px-1 text-center font-mono-num text-white"
                    title="Quadro inicial do trecho"
                  />
                  <span className="text-slate-400">–</span>
                  <input
                    type="number"
                    min={1}
                    max={frames.length}
                    value={Math.min(frames.length, frameRange.end + 1)}
                    onChange={(e) =>
                      setFrameRange((r) => ({
                        ...r,
                        end: Math.max(0, Math.min(frames.length - 1, (Number(e.target.value) || 1) - 1)),
                      }))
                    }
                    className="w-9 rounded bg-[#222632] px-1 text-center font-mono-num text-white"
                    title="Quadro final do trecho"
                  />
                  <button
                    onClick={() => setFrameRange((r) => ({ ...r, enabled: false }))}
                    className="text-slate-400 hover:text-rose-400 px-0.5"
                    title="Limpar seleção de trecho"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
            <button
              onClick={() => setPingPong((pp) => !pp)}
              className={`flex h-8 items-center gap-1 rounded-md border px-2 text-xs whitespace-nowrap ${
                pingPong
                  ? 'border-[#38bdf8] bg-[#4f8ff7]/20 text-[#38bdf8]'
                  : 'border-white/10 bg-[#222632] text-slate-300'
              }`}
              title="Loop Vai-e-Volta (Ping-Pong)"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Vai-e-Volta</span>
            </button>
            <button
              onClick={() => {
                if (!tweenModalOpen) {
                  const maxIdx = Math.max(0, frames.length - 1);
                  const defaultFrom = activeFrameIndex >= maxIdx && maxIdx > 0 ? maxIdx - 1 : activeFrameIndex;
                  const defaultTo = Math.min(maxIdx, defaultFrom + 1);
                  setTweenFromIdx(defaultFrom);
                  setTweenToIdx(defaultTo);
                }
                setTweenModalOpen((o) => !o);
              }}
              className={`flex h-8 items-center gap-1 rounded-md border px-2 text-xs whitespace-nowrap ${
                tweenModalOpen
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-white/10 bg-[#222632] text-slate-200 hover:bg-[#2c3140]'
              }`}
              title="Interpolar quadros automaticamente (Vetores, Camada ou Cut-Out 2D)"
            >
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              <span>+ Interpolar</span>
            </button>

            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    setAudioDataUrl(reader.result);
                    setAudioMuted(false);
                    notify(`Áudio carregado na timeline 2D (${file.name})!`);
                  }
                };
                reader.readAsDataURL(file);
              }}
            />
            <audio ref={audioElemRef} src={audioDataUrl || undefined} className="hidden" />
            <button
              onClick={() => audioInputRef.current?.click()}
              className={`flex h-8 items-center gap-1 rounded-md border px-2 text-xs whitespace-nowrap ${
                audioDataUrl
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/10 bg-[#222632] text-slate-300 hover:bg-[#2c3140]'
              }`}
              title="Importar trilha de áudio/voz para sincronizar anime e exportar no .WebM"
            >
              <Music className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{audioDataUrl ? 'Trocar Áudio' : '+ Áudio'}</span>
            </button>
            {audioDataUrl && (
              <>
                <button
                  onClick={() => setAudioMuted((m) => !m)}
                  className="flex h-8 items-center rounded-md border border-white/10 bg-[#222632] px-2 text-slate-200 hover:bg-[#2c3140]"
                  title={audioMuted ? 'Ativar som' : 'Silenciar áudio'}
                >
                  {audioMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-300" />}
                </button>
                <button
                  onClick={() => setAudioDataUrl(null)}
                  className="flex h-8 items-center rounded-md border border-white/10 bg-[#222632] px-2 text-slate-400 hover:text-rose-300"
                  title="Remover áudio da timeline"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>

          <button
            onClick={() => setTimelineOpen((o) => !o)}
            className="rounded px-2 py-1 text-xs text-slate-400 hover:text-white whitespace-nowrap shrink-0"
          >
            {timelineOpen ? 'Recolher Timeline' : `Timeline (${frames.length}q)`}
          </button>
        </div>

        {timelineOpen && (
          <div className="flex items-center gap-2 overflow-x-auto border-t border-white/5 px-3 py-2">
            {frames.map((fr, idx) => {
              const isSel = idx === activeFrameIndex;
              const inRange =
                frameRange.enabled &&
                idx >= Math.min(frameRange.start, frameRange.end) &&
                idx <= Math.max(frameRange.start, frameRange.end);
              const hasKf = cutoutRig.keyframes.some((k) => k.frameIndex === idx);
              const hasCam = Boolean(fr.camera);
              const hold = fr.duration || 1;
              return (
                <div
                  key={fr.id}
                  onClick={(e) => {
                    if (e.shiftKey) {
                      setFrameRange({
                        enabled: true,
                        start: Math.min(activeFrameIndex, idx),
                        end: Math.max(activeFrameIndex, idx),
                      });
                    }
                    setActiveFrameIndex(idx);
                  }}
                  className={`relative flex shrink-0 flex-col items-center rounded-lg border p-1 cursor-pointer transition-colors ${
                    isSel
                      ? 'border-[#4f8ff7] bg-[#4f8ff7]/15'
                      : inRange
                      ? 'border-emerald-400/60 bg-emerald-500/10'
                      : 'border-white/10 bg-[#20242f] hover:border-white/25'
                  }`}
                >
                  <FrameThumb
                    width={canvasW}
                    height={canvasH}
                    compose={(ctx) =>
                      composeFrameToCtx(ctx, idx, {
                        includePaper: true,
                        includeCutout: true,
                        drawRigOverlay: false,
                      })
                    }
                    tick={thumbTick}
                  />
                  <div className="mt-1 flex items-center gap-1 text-[10px] font-mono-num text-slate-300">
                    <span>Q{idx + 1}</span>
                    {hasKf && <Check className="h-3 w-3 text-amber-400" />}
                    {hasCam && (
                      <span title="Câmera Animada marcada neste quadro">
                        <Camera className="h-3 w-3 text-sky-400" />
                      </span>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        const nextHold = hold === 1 ? 2 : hold === 2 ? 3 : 1;
                        setFrames((prev) =>
                          prev.map((x, xi) => (xi === idx ? { ...x, duration: nextHold } : x))
                        );
                      }}
                      className={`rounded px-1 text-[9px] font-bold ${
                        hold > 1
                          ? 'bg-amber-500/30 text-amber-200 border border-amber-400/50'
                          : 'bg-white/10 text-slate-300 hover:bg-white/20'
                      }`}
                      title="Duração/Exposição estilo Anime (1x, 2x = on twos, 3x = on threes)"
                    >
                      {hold}×
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}
    </div>
  );
};

const FrameThumb: React.FC<{
  width: number;
  height: number;
  compose: (ctx: CanvasRenderingContext2D) => void;
  tick: number;
}> = ({ width, height, compose, tick }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const off = makeBlankCanvas(width, height);
    compose(off.getContext('2d')!);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    const sc = Math.min(c.width / width, c.height / height);
    const dw = width * sc;
    const dh = height * sc;
    ctx.drawImage(off, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
  }, [width, height, compose, tick]);

  return <canvas ref={ref} width={54} height={64} className="rounded bg-white" />;
};
