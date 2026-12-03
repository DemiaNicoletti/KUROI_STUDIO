export type StudioMode = 'anim2d' | 'manga' | 'studio3d';

export type BrushPresetId =
  | 'pencil_hb'
  | 'pencil_2b'
  | 'pencil_4b'
  | 'charcoal'
  | 'chalk'
  | 'smudge'
  | 'gpen'
  | 'fineliner'
  | 'sumi'
  | 'marker'
  | 'airbrush'
  | 'splatter'
  | 'screentone'
  | 'eraser';

export type Tool2D =
  | BrushPresetId
  | 'vector_pencil'
  | 'vector_ink'
  | 'vector_edit'
  | 'vector_move'
  | 'line'
  | 'fx_focus'
  | 'fx_speed'
  | 'fx_impact'
  | 'fx_aura'
  | 'guide'
  | 'fill'
  | 'eyedropper'
  | 'select'
  | 'transform_layer'
  | 'cutout';

export type EaseType = 'linear' | 'easeInOut' | 'easeIn' | 'easeOut' | 'step';
export type PressureCurveMode = 'soft' | 'linear' | 'firm';

export interface PerspectiveGuideState {
  enabled: boolean;
  mode: 'off' | '1pt' | '2pt' | '3pt';
  horizonY: number; // 0..1 normalized
  vp1: { x: number; y: number }; // normalized (can be outside 0..1)
  vp2: { x: number; y: number };
  vp3: { x: number; y: number };
  snapToGuide: boolean;
  showRuleOfThirds: boolean;
  levelRule?: {
    enabled: boolean;
    axis: 'h' | 'v';
  };
  parallelRule?: {
    enabled: boolean;
    angleDeg: number; // -180..180 fixed drawing angle
  };
  visualLevel?: {
    enabled: boolean;
    x: number; // 0..1 normalized pivot on sheet
    y: number; // 0..1 normalized pivot on sheet
    angleDeg: number; // -180..180 relative to sheet (0=Horizontal da Folha, 90=Vertical da Folha)
  };
}

export interface CustomBrushTip {
  id: string;
  name: string;
  sourceFormat: 'kpp' | 'gbr' | 'abr' | 'bundle' | 'png' | 'captured';
  tipDataUrl: string; // white alpha mask PNG dataUrl ready for tinting
  rawColorDataUrl?: string; // optional full-color / screentone capture
  category?: 'brush' | 'screentone';
  spacing: number; // 0.04..0.6
  hardness: number;
  grain: number; // 0..100
  followStroke: boolean;
  jitterAngle: number; // radians 0..Math.PI
  scatter: number; // 0..1
}

export interface BrushSettings {
  preset: BrushPresetId;
  customBrushId?: string;
  color: string;
  size: number;
  eraserSize: number;
  opacity: number;
  grain: number; // 0..100 paper tooth intensity
  smoothing: number; // 0..100 stabilizer
  pressureSize: boolean;
  pressureOpacity: boolean;
  pressureCurve?: PressureCurveMode;
  // Manual brush behavior overrides (for both native & imported/captured brushes)
  spacingOverride?: number; // 0.02..0.45
  hardnessOverride?: number; // 0.05..1
  taperStrength?: number; // 0..100 natural end/start tapering
  minSizeRatio?: number; // 0.005..1 minimum size at lowest pressure / needle tip
  tipSharpness?: number; // 0..100 extra sharpness curve for fine G-Pen / needle ends
  scatterOverride?: number; // 0..1
  jitterAngleOverride?: number; // 0..Math.PI radians
  followStrokeOverride?: boolean;
}

export interface VectorPoint {
  x: number;
  y: number;
  p: number; // pressure 0.05..1
}

export interface VectorStroke {
  id: string;
  points: VectorPoint[];
  color: string;
  size: number;
  opacity: number;
  textured: boolean; // true = textured pencil/charcoal vector; false = crisp G-Pen vector
  grain: number; // 0..100
  preset?: BrushPresetId;
  customBrushId?: string;
  spacingOverride?: number;
  hardnessOverride?: number;
  taperStrength?: number;
  minSizeRatio?: number;
  tipSharpness?: number;
  scatterOverride?: number;
  jitterAngleOverride?: number;
  followStrokeOverride?: boolean;
}

export interface OnionSkinConfig {
  prevCount: number; // 0..5
  nextCount: number; // 0..5
  opacity: number; // 0.1..0.85
}

export interface FrameRangeSelection {
  enabled: boolean;
  start: number;
  end: number;
}

export interface FloatingRefBoardItem {
  id: string;
  name: string;
  src: string;
  x: number; // screen px relative to workspace top-left
  y: number;
  w: number;
  h: number;
  zoom: number;
  rot: number;
  opacity: number;
  flipped?: boolean;
}

export interface LayerMeta {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  alphaLock?: boolean;
  opacity: number; // 0..1
  blendMode: 'source-over' | 'multiply';
}

export interface AnimCamera2D {
  x: number; // normalized offset (-1..1) relative to canvasW
  y: number; // normalized offset (-1..1) relative to canvasH
  zoom: number; // 0.5..3
  rot: number; // degrees
}

export interface AnimFrameMeta {
  id: string;
  name: string;
  duration: number; // hold frames (1 = normal)
  layers: LayerMeta[];
  vectors?: VectorStroke[];
  camera?: AnimCamera2D;
}

export interface CutoutBone {
  id: string;
  name: string;
  parentId: string | null;
  x: number; // offset in parent local space (or canvas center for root)
  y: number;
  length: number;
  angle: number; // degrees in local space
  width: number;
  color: string;
  shape: 'torso' | 'pelvis' | 'head' | 'limb' | 'hand' | 'foot' | 'prop';
  zOrder: number;
  customImage?: string; // optional PNG dataUrl attached to this bone
  imageScale?: number; // multiplier for custom PNG
}

export interface CutoutIKTarget {
  x: number;
  y: number;
  enabled: boolean;
  flip: boolean;
}

export type CutoutIKKey = 'handL' | 'handR' | 'footL' | 'footR';

export interface CutoutKeyframe {
  frameIndex: number;
  ease?: EaseType;
  rootOffset: { x: number; y: number };
  angles: Record<string, number>;
  ikTargets: Record<CutoutIKKey, CutoutIKTarget>;
}

export interface CutoutRigState {
  enabled: boolean;
  showOverlay: boolean;
  bones: CutoutBone[];
  rootOffset: { x: number; y: number };
  ikTargets: Record<CutoutIKKey, CutoutIKTarget>;
  keyframes: CutoutKeyframe[];
  selectedBoneId: string | null;
}

export interface LightboxState {
  src: string | null;
  frames?: string[];
  syncWithTimeline?: boolean;
  name?: string;
  opacity: number;
  scale: number;
  x: number;
  y: number;
  rotation: number;
  visible: boolean;
}

export type ScreentoneType = 'none' | 'dots_light' | 'dots_med' | 'dots_heavy' | 'lines_speed' | 'crosshatch';

export interface MangaPanelArtwork {
  src: string;
  x: number; // offset inside panel in px relative to center
  y: number;
  scale: number;
  rotation: number;
  flipped?: boolean;
}

export interface MangaPanelPoint {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
}

export interface MangaPanel {
  id: string;
  x: number; // 0..1 bounding fallback
  y: number;
  w: number;
  h: number;
  // N-vertex polygon (default 4 corners TL, TR, BR, BL; supports knife slicing & custom Japanese shapes)
  points?: MangaPanelPoint[];
  borderWidth: number;
  screentone: ScreentoneType;
  artwork?: MangaPanelArtwork;
}

export interface MangaBubble {
  id: string;
  type: 'speech' | 'shout' | 'thought' | 'narration' | 'whisper' | 'text_only';
  x: number; // 0..1 normalized center
  y: number; // 0..1 normalized center
  w: number; // 0..1 normalized
  h: number; // 0..1 normalized
  tailX: number; // 0..1 normalized
  tailY: number; // 0..1 normalized
  text: string;
  fontSize: number;
  noOutline?: boolean;
  textColor?: string;
  rot?: number;
}

export interface MangaRefItem {
  id: string;
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
}

export type MangaFormatId =
  | 'b4_jp'
  | 'a4_doujin'
  | 'tankobon'
  | 'spread_b4'
  | 'spread_a4'
  | 'webtoon'
  | 'custom';

export interface MangaPageState {
  format: MangaFormatId;
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  safeMm: number;
  gutterMm?: number;
  initialDpi?: number;
  isSpread: boolean;
  panels: MangaPanel[];
  bubbles: MangaBubble[];
  refs: MangaRefItem[];
  vectors?: VectorStroke[];
  backgroundArt?: MangaPanelArtwork | null;
  layers?: (LayerMeta & { dataUrl?: string | null })[];
  activeLayerId?: string;
  clipToPanel?: boolean;
  showPanels: boolean;
  showArtwork: boolean;
  showFreehand: boolean;
  showBubbles: boolean;
  showGuides: boolean;
  freehandDataUrl: string | null;
}

export type FaceExpr3D = 'neutral' | 'blink' | 'happy' | 'angry' | 'shout' | 'talk_o';

export interface Pose3DKeyframe {
  id: string;
  frame: number;
  ease?: EaseType;
  hipsPos: [number, number, number];
  bones: Record<string, [number, number, number]>; // Euler XYZ in radians (guide rig)
  glbBones?: Record<string, [number, number, number]>; // Euler XYZ in radians (any imported GLB rig bone by name)
  glbPositions?: Record<string, [number, number, number]>; // Root/pelvis translations for imported GLB bones
  ikEnabled: boolean;
  ikTargets: Record<'handL' | 'handR' | 'footL' | 'footR', [number, number, number]>;
  morphs?: Record<string, number>;
  faceExpr?: FaceExpr3D;
}

export interface Anim3DClip {
  id: string;
  name: string;
  keyframes: Pose3DKeyframe[];
  fps: number;
  playbackSpeed: number;
  pingPong: boolean;
  ease: EaseType;
  frameRange: FrameRangeSelection;
}
