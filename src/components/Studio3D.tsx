import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowLeftRight,
  Bone,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  ClipboardPaste,
  Contrast,
  Copy,
  Crosshair,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  Film,
  FlipHorizontal2,
  Focus,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Move,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scissors,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  type AnimPreset3DKind,
  type Articulated3DRig,
  type BoneId3D,
  type MorphTargetEntry,
  type PosePresetId,
  type Rig3DBodyStyle,
  type RigArchetypeId,
  applyMorphTargetValues,
  applyPosePreset3D,
  applyRig3DBodyStyle,
  bake3DKeyframesInBetweens,
  buildThreeAnimationClipFromGLBKeyframes,
  buildThreeAnimationClipFromKeyframes,
  clampBoneAnatomicalRotation,
  collectMorphTargets,
  createArticulated3DRig,
  generate3DAnimPreset,
  groundRig3DFeet,
  inspectGLBRigs,
  pinRig3DFeetToTargets,
  setRig3DFaceExpression,
  setRig3DMannequinVisible,
  setRig3DOutline,
  solveSingleRig3DIK,
  syncIKTargetsFromRig,
} from '../engine/rig3dSolver';
import {
  type GameTextureKind,
  type ModularSlotId,
  applyGameStyleToObject,
  exportObjectToGLB,
  exportObjectToGLTF,
  exportObjectToOBJ,
} from '../engine/sculpt3dEngine';
import {
  type VFX2DGeometryMode,
  type VFX3DItem,
  type VFX3DKind,
  createDrawn2DVFX,
  createGLBVFXFromObject,
  createProceduralAnimeVFX,
  disposeVFX3DItem,
  rebuildVFX2DGeometry,
  syncVFXMaterialProps,
  triggerVFXReplay,
  updateVFX3DList,
} from '../engine/vfx3dEngine';
import {
  exportGodot3DPackage,
  exportGodotVFX3DPackage,
} from '../engine/godotExportBridge';
import type {
  Anim3DClip,
  EaseType,
  FaceExpr3D,
  FloatingRefBoardItem,
  FrameRangeSelection,
  Pose3DKeyframe,
} from '../types/studio';
import { FloatingRefBoard } from './FloatingRefBoard';
import { AssemblePanel } from './studio3d/AssemblePanel';
import { PoseAndBonesPanel } from './studio3d/PoseAndBonesPanel';
import { LookDevRefPanel } from './studio3d/LookDevRefPanel';
import { VfxAndExportPanel } from './studio3d/VfxAndExportPanel';
import {
  applyFingerCurlOrPreset3D,
  applyGLBPoseEuler,
  applySpineNeckArc3D,
  buildGLBRestPose,
  buildGLBSpatialBoneMeta,
  captureGLBBonesEuler,
  clampGLBBoneRelativeToRest,
  evaluateInterpolatedPose3D,
  isCoreGLBBone,
  isGLBRootOrPelvisBone,
  mirrorActivePose3D,
  pickBestInitialGLBBone,
  pickBoneFromMeshHit,
  rebuildGhostOnionSkins3D,
  resolveGLBIKChain,
  restoreGLBRestPose,
  setGLBBoneRelativeEulerAxis,
  solveUniversalGLBIK,
} from './studio3d/poseHelpers';
import type {
  CamViewId,
  GLBTransformMode,
  HandPresetId,
  ImportedAssetItem,
  RefOverlay3DState,
  RigAttachmentItem,
  ViewerMode,
} from './studio3d/types';

export interface Studio3DHandle {
  loadSpriteFrom2D: (dataUrl: string) => void;
  loadSequenceFrom2D: (frames: string[]) => void;
  loadVFXFrom2D: (frames: string[], name?: string) => void;
  loadReferenceSequenceFrom2D: (frames: string[], name?: string) => void;
  exportProjectData: () => any;
  importProjectData: (data: any) => Promise<void>;
}

interface Studio3DProps {
  active: boolean;
  liteMode?: boolean;
  mangaPanels?: { id: string; index: number; hasArt: boolean }[];
  onCaptureTo2DLightbox: (dataUrl: string) => void;
  onCaptureSequenceTo2DLightbox?: (frames: string[], name?: string) => void;
  onCaptureTo2DLayer: (dataUrl: string) => void;
  onCaptureToManga: (dataUrl: string, targetPanelIndex?: number | 'background') => void;
  notify: (msg: string) => void;
  studioRef: React.RefObject<Studio3DHandle | null>;
}

type Studio3DUndoEntry =
  | {
      kind: 'pose';
      hipsPos: [number, number, number];
      bones: Record<string, [number, number, number]>;
      ikTargets: {
        handL: [number, number, number];
        handR: [number, number, number];
        footL: [number, number, number];
        footR: [number, number, number];
      };
      glbAssetId?: string | null;
      glbBones?: Record<string, [number, number, number]>;
      glbPositions?: Record<string, [number, number, number]>;
    }
  | {
      kind: 'scene_xform';
      object: THREE.Object3D;
      pos: [number, number, number];
      quat: [number, number, number, number];
      scale: [number, number, number];
    };

interface CopiedPoseSnapshot {
  hipsPos: [number, number, number];
  bones: Record<string, [number, number, number]>;
  glbBones?: Record<string, [number, number, number]>;
  glbPositions?: Record<string, [number, number, number]>;
}

function guessModularSlotFromFilename(filename: string): ModularSlotId {
  const n = filename.toLowerCase();
  if (/(corpo|body|base|mannequin|skin)/.test(n)) return 'corpo';
  if (/(camisa|armadura|peito|torso|blusa|jaqueta|tunic|armor|shirt|chest)/.test(n)) return 'torso';
  if (/(calca|perna|saia|short|legs|pants|skirt)/.test(n)) return 'pernas';
  if (/(bota|sapato|tenis|pe_|feet|boot|shoe)/.test(n)) return 'botas';
  if (/(luva|manopla|glove|bracer)/.test(n)) return 'luvas';
  if (/(capa|manto|cape|cloak|wing|asa)/.test(n)) return 'capa';
  if (/(franja|bangs)/.test(n)) return 'franja';
  if (/(cabelo_tras|back_hair|rabo)/.test(n)) return 'cabelo_tras';
  if (/(cabelo|hair)/.test(n)) return 'cabelo_topo';
  if (/(cabeca|capacete|elmo|chapeu|head|helmet|hat|mask)/.test(n)) return 'cabeca';
  if (/(espada|arma|cajado|escudo|arco|sword|weapon|staff|shield|bow)/.test(n)) return 'arma';
  if (/(vfx|efeito|magia|aura|slash|fx)/.test(n)) return 'vfx';
  return 'torso';
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export const Studio3D: React.FC<Studio3DProps> = ({
  active,
  liteMode = false,
  mangaPanels = [],
  onCaptureTo2DLightbox,
  onCaptureSequenceTo2DLightbox,
  onCaptureTo2DLayer,
  onCaptureToManga,
  notify,
  studioRef,
}) => {
  const liteModeRef = useRef(liteMode);
  liteModeRef.current = liteMode;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const glbBoneInputRef = useRef<HTMLInputElement | null>(null);
  const glbVfxInputRef = useRef<HTMLInputElement | null>(null);
  const vfx2dInputRef = useRef<HTMLInputElement | null>(null);
  const audio3dInputRef = useRef<HTMLInputElement | null>(null);
  const audio3dElemRef = useRef<HTMLAudioElement | null>(null);
  const refOverlayInputRef = useRef<HTMLInputElement | null>(null);
  const floatingRefInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<ViewerMode>('rig');
  const [rigArchetype, setRigArchetype] = useState<RigArchetypeId>('humanoid');
  const [rigControlMode, setRigControlMode] = useState<'ik' | 'fk'>('ik');
  const [selectedJointId, setSelectedJointId] = useState<BoneId3D>('handR');
  const [selectedIKKey, setSelectedIKKey] = useState<'handL' | 'handR' | 'footL' | 'footR'>('handR');
  const [propType, setPropType] = useState<'none' | 'katana' | 'staff'>('none');
  const [showGizmos, setShowGizmos] = useState(true);
  const [showMannequinMesh, setShowMannequinMesh] = useState(true);
  const [showGlbSkeleton, setShowGlbSkeleton] = useState(true);

  // Universal GLB Rig & Character Control state
  const [importedAssets, setImportedAssets] = useState<ImportedAssetItem[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [assetTransformMode, setAssetTransformMode] = useState<'translate' | 'rotate' | 'scale'>('translate');
  const [preserveBlenderScale, setPreserveBlenderScale] = useState(true);
  const [selectedGlbBoneName, setSelectedGlbBoneName] = useState<string>('');
  const [showAllGlbBones, setShowAllGlbBones] = useState(false);
  const [activeClipIdx, setActiveClipIdx] = useState(0);
  const [glbPlaying, setGlbPlaying] = useState(false);
  const [gizmoSpace, setGizmoSpace] = useState<'local' | 'global'>('local');
  const [glbTransformMode, setGlbTransformMode] = useState<GLBTransformMode>('rotate');
  const [anatomicalLimits, setAnatomicalLimits] = useState(false);
  const [spineArcPitch, setSpineArcPitch] = useState(0);
  const [spineArcTwist, setSpineArcTwist] = useState(0);
  const [fingerSide, setFingerSide] = useState<'L' | 'R' | 'both'>('both');
  const [fingerCurl, setFingerCurl] = useState(0);

  // Visual / LookDev
  const [mangaLight, setMangaLight] = useState(false);
  const [toonMode, setToonMode] = useState(false);
  const [toonSteps, setToonSteps] = useState<2 | 3>(3);
  const [gameOutline, setGameOutline] = useState(false);
  const [outlineWidth, setOutlineWidth] = useState(0.012);
  const [outlineColor, setOutlineColor] = useState('#090b10');
  const [gameTexture, setGameTexture] = useState<GameTextureKind>('none');
  const [showCoM, setShowCoM] = useState(false);
  const [bodyStyle, setBodyStyle] = useState<Rig3DBodyStyle>('anime');

  // Undo / Redo
  const [undo3DCount, setUndo3DCount] = useState(0);
  const [redo3DCount, setRedo3DCount] = useState(0);
  const undo3DStackRef = useRef<Studio3DUndoEntry[]>([]);
  const redo3DStackRef = useRef<Studio3DUndoEntry[]>([]);
  const push3DUndoRef = useRef<(entry: Studio3DUndoEntry) => void>(() => {});

  // VFX 2D + 3D
  const [vfxItems, setVfxItems] = useState<VFX3DItem[]>([]);
  const [selectedVfxId, setSelectedVfxId] = useState<string | null>(null);
  const [vfxTransformMode, setVfxTransformMode] = useState<'translate' | 'rotate' | 'scale'>('translate');
  const [, setVfxTick] = useState(0);

  // Camera & UI
  const [fov, setFov] = useState(42);
  const [camView, setCamView] = useState<CamViewId>('diag');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [zenMode, setZenMode] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [targetMangaPanel, setTargetMangaPanel] = useState<number | 'background'>(0);
  const [dragActive, setDragActive] = useState(false);
  const [autoTurntable, setAutoTurntable] = useState(false);
  const [lockFeetOnGround, setLockFeetOnGround] = useState(false);

  // Rigid Attachments & Morphs
  const [attachBoneId, setAttachBoneId] = useState<string>('handR');
  const [attachments, setAttachments] = useState<RigAttachmentItem[]>([]);
  const [selectedAttachmentId, setSelectedAttachmentId] = useState<string | null>(null);
  const [customSlots, setCustomSlots] = useState<string[]>([]);
  const [includeFantasyCycles, setIncludeFantasyCycles] = useState(true);
  const [faceExpr3D, setFaceExpr3D] = useState<FaceExpr3D>('neutral');
  const [morphEntries, setMorphEntries] = useState<MorphTargetEntry[]>([]);
  const [morphValues, setMorphValues] = useState<Record<string, number>>({});

  // Timeline, Animation Lists/Clips, Frame Range, Independent Onion Skin (prev 0-5 / next 0-5)
  const [clips3D, setClips3D] = useState<Anim3DClip[]>([
    {
      id: 'clip_1',
      name: 'Animação 1',
      keyframes: [],
      fps: 12,
      playbackSpeed: 1,
      pingPong: false,
      ease: 'easeInOut',
      frameRange: { enabled: false, start: 0, end: 12 },
    },
  ]);
  const [activeClip3DId, setActiveClip3DId] = useState<string>('clip_1');
  const [renamingClip3DId, setRenamingClip3DId] = useState<string | null>(null);
  const [clipRenameDraft, setClipRenameDraft] = useState('');
  const [keyframes, setKeyframes] = useState<Pose3DKeyframe[]>([]);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [playing3D, setPlaying3D] = useState(false);
  const [fps3D, setFps3D] = useState(12);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [pingPong3D, setPingPong3D] = useState(false);
  const [ease3D, setEase3D] = useState<EaseType>('easeInOut');
  const [copiedPose, setCopiedPose] = useState<CopiedPoseSnapshot | null>(null);
  const [selectedCyclePreset, setSelectedCyclePreset] = useState<AnimPreset3DKind>('idle');
  const [tweenStep3D, setTweenStep3D] = useState<number>(3);
  const [onion3DEnabled, setOnion3DEnabled] = useState(false);
  const [onionPrevCount, setOnionPrevCount] = useState(2);
  const [onionNextCount, setOnionNextCount] = useState(2);
  const [frameRange3D, setFrameRange3D] = useState<FrameRangeSelection>({
    enabled: false,
    start: 0,
    end: 12,
  });
  const [audio3dUrl, setAudio3dUrl] = useState<string | null>(null);
  const [audio3dMuted, setAudio3dMuted] = useState(false);

  // Reference Sheet (Net URL, Local Image, or Synced 2D Sequence)
  const [refOverlay, setRefOverlay] = useState<RefOverlay3DState>({
    src: null,
    frames: [],
    syncWithTimeline: true,
    name: '',
    visible: true,
    mode: 'behind',
    opacity: 0.5,
    scale: 1,
    x: 0,
    y: 0,
    flipped: false,
    locked: true,
  });
  const [floatingRefs, setFloatingRefs] = useState<FloatingRefBoardItem[]>([]);
  const [showFloatingRefs, setShowFloatingRefs] = useState(true);
  const pinFootTargetsRef = useRef<{ L: THREE.Vector3; R: THREE.Vector3 }>({
    L: new THREE.Vector3(-0.14, 0.08, 0),
    R: new THREE.Vector3(0.14, 0.08, 0),
  });
  const [jointTick, setJointTick] = useState(0);

  const threeRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    orbit: OrbitControls;
    transform: TransformControls;
    rig: Articulated3DRig;
    rigGroup: THREE.Group;
    ghostGroup: THREE.Group;
    comGroup: THREE.Group;
    comLine: THREE.Line;
    ikHandles: Record<'handL' | 'handR' | 'footL' | 'footR', THREE.Mesh>;
    glbIkHandle: THREE.Mesh;
    glbBoneHandlesGroup: THREE.Group;
    glbBoneHandles: { name: string; bone: THREE.Bone; mesh: THREE.Mesh }[];
    importedGroup: THREE.Group;
    vfxGroup: THREE.Group;
    assemblyRefScale: number | null;
    assemblyRefOffset: THREE.Vector3 | null;
    camTransition: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
    grid: THREE.GridHelper;
    floor: THREE.Mesh;
    axes: THREE.AxesHelper;
    hemi: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    envTexture: THREE.Texture;
  } | null>(null);

  const modeRef = useRef(mode);
  modeRef.current = mode;
  const rigControlRef = useRef(rigControlMode);
  rigControlRef.current = rigControlMode;
  const glbPlayingRef = useRef(glbPlaying);
  glbPlayingRef.current = glbPlaying;
  const glbTransformModeRef = useRef(glbTransformMode);
  glbTransformModeRef.current = glbTransformMode;
  const importedAssetsRef = useRef(importedAssets);
  importedAssetsRef.current = importedAssets;
  const selectedAssetIdRef = useRef(selectedAssetId);
  selectedAssetIdRef.current = selectedAssetId;
  const selectedGlbBoneNameRef = useRef(selectedGlbBoneName);
  selectedGlbBoneNameRef.current = selectedGlbBoneName;
  const showGizmosRef = useRef(showGizmos);
  showGizmosRef.current = showGizmos;
  const showGlbSkeletonRef = useRef(showGlbSkeleton);
  showGlbSkeletonRef.current = showGlbSkeleton;
  const showAllGlbBonesRef = useRef(showAllGlbBones);
  showAllGlbBonesRef.current = showAllGlbBones;
  const vfxItemsRef = useRef(vfxItems);
  vfxItemsRef.current = vfxItems;
  const anatomicalLimitsRef = useRef(anatomicalLimits);
  anatomicalLimitsRef.current = anatomicalLimits;
  const lockFeetRef = useRef(lockFeetOnGround);
  lockFeetRef.current = lockFeetOnGround;
  const autoTurntableRef = useRef(autoTurntable);
  autoTurntableRef.current = autoTurntable;

  const activeGlbAsset =
    importedAssets.find((a) => a.id === selectedAssetId && a.visible && a.bones.length > 0) ||
    importedAssets.find((a) => a.visible && a.bones.length > 0) ||
    null;

  // Rebuild clickable 3D spheres for active GLB bones (decluttered for dense 200+ bone rigs)
  const rebuildGlbBoneHandles = useCallback(
    (asset: ImportedAssetItem | null, selBoneName: string, showAll: boolean) => {
      const st = threeRef.current;
      if (!st) return;
      while (st.glbBoneHandlesGroup.children.length > 0) {
        const m = st.glbBoneHandlesGroup.children[0] as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else if (m.material) m.material.dispose();
        st.glbBoneHandlesGroup.remove(m);
      }
      st.glbBoneHandles = [];
      if (!asset || asset.bones.length === 0) return;

      asset.object.updateMatrixWorld(true);
      const total = asset.bones.length;
      const radius = total > 65 ? 0.016 : 0.022;
      const geo = new THREE.SphereGeometry(radius, 10, 8);
      const wp = new THREE.Vector3();

      asset.bones.forEach((b) => {
        const isSel = b.name === selBoneName;
        if (!showAll && total > 65 && !isSel && !isCoreGLBBone(b, total, asset.boneGroups?.[b.name])) {
          return;
        }
        const mat = new THREE.MeshBasicMaterial({
          color: isSel ? 0xfacc15 : 0x38bdf8,
          transparent: true,
          opacity: isSel ? 0.96 : total > 65 ? 0.42 : 0.68,
          depthTest: false,
        });
        const sp = new THREE.Mesh(geo.clone(), mat);
        b.bone.getWorldPosition(wp);
        sp.position.copy(wp);
        sp.renderOrder = isSel ? 970 : 955;
        sp.scale.setScalar(isSel ? (total > 65 ? 1.85 : 1.45) : 1.0);
        sp.userData.glbBoneName = b.name;
        sp.userData.glbAssetId = asset.id;
        st.glbBoneHandlesGroup.add(sp);
        st.glbBoneHandles.push({ name: b.name, bone: b.bone, mesh: sp });
      });
      geo.dispose();
    },
    []
  );

  useEffect(() => {
    rebuildGlbBoneHandles(activeGlbAsset, selectedGlbBoneName, showAllGlbBones);
  }, [activeGlbAsset, selectedGlbBoneName, showAllGlbBones, rebuildGlbBoneHandles]);

  // Initialize Three.js Scene once
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x13161e);
    scene.fog = new THREE.FogExp2(0x13161e, 0.014);

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, host.clientWidth) / Math.max(1, host.clientHeight),
      0.08,
      2000
    );
    camera.position.set(2.4, 2.0, 3.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !liteModeRef.current,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl || liteModeRef.current ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl && !liteModeRef.current;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    host.appendChild(canvas);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xcbd7ff, 0x262936, 1.35);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.2);
    keyLight.position.set(3.5, 6.5, 4.5);
    keyLight.castShadow = !isSoftwareGl && !liteModeRef.current;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -3;
    keyLight.shadow.camera.right = 3;
    keyLight.shadow.camera.top = 3;
    keyLight.shadow.camera.bottom = -3;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7cc4ff, 1.15);
    rimLight.position.set(-4, 3.5, -4);
    scene.add(rimLight);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({ color: 0x1a1e29, roughness: 0.92, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.005;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(12, 24, 0x4f8ff7, 0x2b3142);
    grid.position.y = 0.001;
    scene.add(grid);

    const axes = new THREE.AxesHelper(0.8);
    scene.add(axes);

    const orbit = new OrbitControls(camera, canvas);
    orbit.target.set(0, 1.0, 0);
    orbit.enableDamping = !isSoftwareGl && !liteModeRef.current;
    orbit.dampingFactor = 0.07;
    orbit.minDistance = 0.15;
    orbit.maxDistance = 600;
    orbit.maxPolarAngle = Math.PI * 0.495;
    orbit.update();

    const transform = new TransformControls(camera, canvas);
    transform.setSize(0.6);
    transform.setSpace('local');
    scene.add(transform.getHelper());

    const rig = createArticulated3DRig('humanoid');
    const rigGroup = new THREE.Group();
    rigGroup.add(rig.root);
    scene.add(rigGroup);

    const ikHandles = {} as Record<'handL' | 'handR' | 'footL' | 'footR', THREE.Mesh>;
    const ikMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x78350f,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });
    const ikGeo = new THREE.SphereGeometry(0.068, 16, 12);
    (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
      const m = new THREE.Mesh(ikGeo, ikMat.clone());
      m.position.copy(rig.ikTargets[k]);
      m.userData.ikKey = k;
      m.layers.enable(1);
      rigGroup.add(m);
      ikHandles[k] = m;
    });

    const glbIkHandle = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
      })
    );
    glbIkHandle.visible = false;
    glbIkHandle.renderOrder = 985;
    glbIkHandle.userData.isGlbIkHandle = true;
    glbIkHandle.userData.isRigGizmo = true;
    scene.add(glbIkHandle);

    const glbBoneHandlesGroup = new THREE.Group();
    glbBoneHandlesGroup.name = 'GLBBoneHandlesGroup';
    scene.add(glbBoneHandlesGroup);

    const importedGroup = new THREE.Group();
    importedGroup.name = 'ImportedAssetsGroup';
    scene.add(importedGroup);

    const vfxGroup = new THREE.Group();
    vfxGroup.name = 'VFXAnime3DGroup';
    scene.add(vfxGroup);

    const comGroup = new THREE.Group();
    comGroup.visible = false;
    const comLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(0, 1.0, 0),
    ]);
    const comLine = new THREE.Line(
      comLineGeo,
      new THREE.LineDashedMaterial({ color: 0x34d399, dashSize: 0.06, gapSize: 0.04 })
    );
    comLine.computeLineDistances();
    const comRing = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.14, 24),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
    );
    comRing.rotation.x = -Math.PI / 2;
    comRing.position.y = 0.012;
    comGroup.add(comLine, comRing);
    rigGroup.add(comGroup);

    const ghostGroup = new THREE.Group();
    ghostGroup.name = 'GhostPose3DGroup';
    scene.add(ghostGroup);

    threeRef.current = {
      scene,
      camera,
      renderer,
      orbit,
      transform,
      rig,
      rigGroup,
      ghostGroup,
      comGroup,
      comLine,
      ikHandles,
      glbIkHandle,
      glbBoneHandlesGroup,
      glbBoneHandles: [],
      importedGroup,
      vfxGroup,
      assemblyRefScale: null,
      assemblyRefOffset: null,
      camTransition: null,
      grid,
      floor,
      axes,
      hemi,
      keyLight,
      rimLight,
      envTexture,
    };

    transform.addEventListener('dragging-changed', (ev: any) => {
      orbit.enabled = !ev.value;
      const stCur = threeRef.current;
      if (!stCur) return;
      if (ev.value) {
        if (modeRef.current === 'rig') {
          if (glbPlayingRef.current) {
            glbPlayingRef.current = false;
            setGlbPlaying(false);
          }
          const r = stCur.rig;
          const bones: Record<string, [number, number, number]> = {};
          r.jointList.forEach((j) => {
            bones[j.id] = [j.pivot.rotation.x, j.pivot.rotation.y, j.pivot.rotation.z];
          });
          const hp = r.joints.hips?.pivot.position || new THREE.Vector3();
          const curGlb =
            importedAssetsRef.current.find((a) => a.id === selectedAssetIdRef.current && a.visible && a.bones.length > 0) ||
            importedAssetsRef.current.find((a) => a.visible && a.bones.length > 0) ||
            null;
          const { glbBones, glbPositions } = captureGLBBonesEuler(curGlb);
          push3DUndoRef.current({
            kind: 'pose',
            hipsPos: [hp.x, hp.y, hp.z],
            bones,
            ikTargets: {
              handL: [r.ikTargets.handL.x, r.ikTargets.handL.y, r.ikTargets.handL.z],
              handR: [r.ikTargets.handR.x, r.ikTargets.handR.y, r.ikTargets.handR.z],
              footL: [r.ikTargets.footL.x, r.ikTargets.footL.y, r.ikTargets.footL.z],
              footR: [r.ikTargets.footR.x, r.ikTargets.footR.y, r.ikTargets.footR.z],
            },
            glbAssetId: curGlb?.id || null,
            glbBones,
            glbPositions,
          });
        } else if ((modeRef.current === 'assemble' || modeRef.current === 'vfx') && transform.object) {
          const obj = transform.object;
          push3DUndoRef.current({
            kind: 'scene_xform',
            object: obj,
            pos: [obj.position.x, obj.position.y, obj.position.z],
            quat: [obj.quaternion.x, obj.quaternion.y, obj.quaternion.z, obj.quaternion.w],
            scale: [obj.scale.x, obj.scale.y, obj.scale.z],
          });
        }
      } else if (
        modeRef.current === 'rig' &&
        glbTransformModeRef.current === 'ik' &&
        transform.object === stCur.glbIkHandle
      ) {
        const curGlb =
          importedAssetsRef.current.find((a) => a.id === selectedAssetIdRef.current && a.visible && a.bones.length > 0) ||
          importedAssetsRef.current.find((a) => a.visible && a.bones.length > 0) ||
          null;
        if (curGlb) {
          const ch = resolveGLBIKChain(curGlb, selectedGlbBoneNameRef.current);
          if (ch) {
            ch.endEffector.getWorldPosition(stCur.glbIkHandle.position);
          }
        }
      }
    });

    transform.addEventListener('change', () => {
      if (!(transform as any).dragging) return;
      const stCur = threeRef.current;
      if (!stCur || modeRef.current !== 'rig') return;

      const curGlb =
        importedAssetsRef.current.find((a) => a.id === selectedAssetIdRef.current && a.visible && a.bones.length > 0) ||
        importedAssetsRef.current.find((a) => a.visible && a.bones.length > 0) ||
        null;

      if (curGlb && glbTransformModeRef.current === 'ik' && transform.object === stCur.glbIkHandle) {
        solveUniversalGLBIK(
          curGlb,
          selectedGlbBoneNameRef.current,
          stCur.glbIkHandle.position,
          anatomicalLimitsRef.current
        );
      } else if (curGlb && transform.object && (transform.object as any).isBone) {
        const b = transform.object as THREE.Bone;
        if (anatomicalLimitsRef.current && transform.getMode() === 'rotate') {
          clampGLBBoneRelativeToRest(curGlb, selectedGlbBoneNameRef.current || b.name, b);
        }
        curGlb.object.updateMatrixWorld(true);
      } else if (rigControlRef.current === 'ik') {
        const ikKey = (transform.object as any)?.userData?.ikKey as
          | 'handL'
          | 'handR'
          | 'footL'
          | 'footR'
          | undefined;
        if (ikKey && stCur.ikHandles[ikKey]) {
          stCur.rig.ikTargets[ikKey].copy(stCur.ikHandles[ikKey].position);
          solveSingleRig3DIK(stCur.rig, ikKey);
        }
      } else if (rigControlRef.current === 'fk') {
        if (transform.object === stCur.rig.joints.hips?.pivot && lockFeetRef.current) {
          pinRig3DFeetToTargets(
            stCur.rig,
            true,
            pinFootTargetsRef.current.L,
            true,
            pinFootTargetsRef.current.R
          );
        }
        syncIKTargetsFromRig(stCur.rig);
        (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
          stCur.ikHandles[k].position.copy(stCur.rig.ikTargets[k]);
        });
      }
      setJointTick((t) => t + 1);
    });

    orbit.addEventListener('start', () => {
      if (threeRef.current) threeRef.current.camTransition = null;
    });

    const raycaster = new THREE.Raycaster();
    raycaster.layers.enableAll();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const scratchWp = new THREE.Vector3();
    const scratchBoneWp = new THREE.Vector3();

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const stCur = threeRef.current;
      if (!stCur) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      if (modeRef.current === 'assemble') {
        const meshes = importedAssetsRef.current.filter((a) => a.visible).map((a) => a.object);
        const hits = raycaster.intersectObjects(meshes, true);
        if (hits.length > 0) {
          let cur: THREE.Object3D | null = hits[0].object;
          while (cur) {
            const found = importedAssetsRef.current.find((a) => a.object === cur);
            if (found) {
              setSelectedAssetId(found.id);
              if (found.bones[0]) setSelectedGlbBoneName(found.bones[0].name);
              break;
            }
            cur = cur.parent;
          }
        }
        return;
      }

      if (modeRef.current === 'vfx') {
        const hits = raycaster.intersectObjects(
          vfxItemsRef.current.map((v) => v.root),
          true
        );
        if (hits.length > 0) {
          let cur: THREE.Object3D | null = hits[0].object;
          while (cur) {
            const found = vfxItemsRef.current.find((v) => v.root === cur);
            if (found) {
              setSelectedVfxId(found.id);
              break;
            }
            cur = cur.parent;
          }
        }
        return;
      }

      if (modeRef.current !== 'rig') return;

      // 1) Clickable GLB bone spheres
      if (stCur.glbBoneHandlesGroup.visible && stCur.glbBoneHandles.length > 0) {
        const glbHits = raycaster.intersectObjects(
          stCur.glbBoneHandles.map((h) => h.mesh),
          false
        );
        if (glbHits.length > 0) {
          const bName = glbHits[0].object.userData?.glbBoneName as string | undefined;
          const aId = glbHits[0].object.userData?.glbAssetId as string | undefined;
          if (bName) {
            if (glbPlayingRef.current) {
              glbPlayingRef.current = false;
              setGlbPlaying(false);
            }
            if (aId) setSelectedAssetId(aId);
            setSelectedAttachmentId(null);
            setSelectedGlbBoneName(bName);
            const targetAsset = importedAssetsRef.current.find((a) => a.id === aId) || importedAssetsRef.current.find((a) => a.visible && a.bones.length > 0);
            const idx = targetAsset?.bones.findIndex((b) => b.name === bName) ?? -1;
            if (!isGLBRootOrPelvisBone(bName, idx) && glbTransformModeRef.current === 'translate') {
              setGlbTransformMode('ik');
            }
            return;
          }
        }
      }

      // 1b) Direct click on GLB character mesh -> pick exact deforming bone via skinWeights!
      const activeNativeAsset =
        importedAssetsRef.current.find((a) => a.id === selectedAssetIdRef.current && a.visible && a.bones.length > 0) ||
        importedAssetsRef.current.find((a) => a.visible && a.bones.length > 0);
      if (activeNativeAsset) {
        const meshHits = raycaster
          .intersectObject(activeNativeAsset.object, true)
          .filter((h) => !h.object.userData?.isGameOutlineShell && !h.object.userData?.isRigGizmo);
        if (meshHits.length > 0) {
          const onlyCore = !showAllGlbBonesRef.current && activeNativeAsset.bones.length > 65;
          const picked = pickBoneFromMeshHit(meshHits[0], activeNativeAsset, onlyCore);
          if (picked) {
            if (glbPlayingRef.current) {
              glbPlayingRef.current = false;
              setGlbPlaying(false);
            }
            setSelectedAssetId(activeNativeAsset.id);
            setSelectedAttachmentId(null);
            setSelectedGlbBoneName(picked);
            const idx = activeNativeAsset.bones.findIndex((b) => b.name === picked);
            if (!isGLBRootOrPelvisBone(picked, idx) && glbTransformModeRef.current === 'translate') {
              setGlbTransformMode('ik');
            }
            return;
          }
        }
      }

      // 2) Mannequin IK handles
      if (rigControlRef.current === 'ik' && !activeNativeAsset) {
        const ikHits = raycaster.intersectObjects(Object.values(stCur.ikHandles), false);
        if (ikHits.length > 0) {
          const k = ikHits[0].object.userData.ikKey as 'handL' | 'handR' | 'footL' | 'footR';
          setSelectedAttachmentId(null);
          setSelectedIKKey(k);
          transform.setMode('translate');
          transform.attach(stCur.ikHandles[k]);
          return;
        }
      }

      // 3) Mannequin FK joints
      if (!activeNativeAsset) {
        const boneHits = raycaster.intersectObjects(stCur.rig.selectableMeshes, false);
        if (boneHits.length > 0 && boneHits[0].object.visible) {
          const jId = boneHits[0].object.userData.jointId as BoneId3D;
          if (jId && stCur.rig.joints[jId]) {
            setSelectedAttachmentId(null);
            setSelectedJointId(jId);
            if (rigControlRef.current === 'fk') {
              transform.setMode(jId === 'hips' ? 'translate' : 'rotate');
              transform.attach(stCur.rig.joints[jId]!.pivot);
            }
          }
        }
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!host) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    const onContextLost = (ev: Event) => ev.preventDefault();
    canvas.addEventListener('webglcontextlost', onContextLost);

    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      const dt = Math.min(0.1, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const stCur = threeRef.current;
      if (stCur) {
        if (stCur.camTransition) {
          const damp = 1 - Math.exp(-8 * dt);
          camera.position.lerp(stCur.camTransition.pos, damp);
          orbit.target.lerp(stCur.camTransition.target, damp);
          if (camera.position.distanceTo(stCur.camTransition.pos) < 0.02) {
            stCur.camTransition = null;
          }
        }

        if (glbPlayingRef.current) {
          importedAssetsRef.current.forEach((a) => {
            if (a.visible && a.mixer) a.mixer.update(dt);
          });
        }

        if (vfxItemsRef.current.length > 0) {
          updateVFX3DList(vfxItemsRef.current, dt, elapsed);
        }

        // Sync clickable GLB bone handle spheres
        stCur.glbBoneHandlesGroup.visible =
          modeRef.current === 'rig' &&
          showGizmosRef.current &&
          showGlbSkeletonRef.current &&
          stCur.glbBoneHandles.length > 0;
        if (stCur.glbBoneHandlesGroup.visible) {
          for (const h of stCur.glbBoneHandles) {
            h.bone.getWorldPosition(scratchBoneWp);
            h.mesh.position.copy(scratchBoneWp);
          }
        }

        if (stCur.comGroup.visible && modeRef.current === 'rig' && stCur.rig.joints.hips) {
          stCur.rig.joints.hips.pivot.getWorldPosition(scratchWp);
          stCur.comGroup.position.set(scratchWp.x, 0, scratchWp.z);
          const posAttr = stCur.comLine.geometry.getAttribute('position') as THREE.BufferAttribute;
          posAttr.setY(1, Math.max(0.15, scratchWp.y));
          posAttr.needsUpdate = true;
          stCur.comLine.computeLineDistances();
        }

        orbit.autoRotate = autoTurntableRef.current && orbit.enabled;
        orbit.autoRotateSpeed = 2.2;
        orbit.update();
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        frameId = window.setTimeout(() => requestAnimationFrame(animate), 60);
      } else {
        frameId = requestAnimationFrame(animate);
      }
    };
    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      orbit.dispose();
      transform.dispose();
      renderer.dispose();
      envTexture.dispose();
      if (host.contains(canvas)) host.removeChild(canvas);
    };
  }, []);

  // Sync TransformControls space, gizmos, visibility
  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;

    const hasGlbInScene = importedAssets.some((a) => a.visible);
    const selectedAtt = attachments.find((a) => a.id === selectedAttachmentId);
    const selectedAsset = importedAssets.find((a) => a.id === selectedAssetId);
    const selectedVfx = vfxItems.find((v) => v.id === selectedVfxId);
    const usingNativeGlbRig = Boolean(activeGlbAsset);

    st.importedGroup.visible = true;
    st.rigGroup.visible = showMannequinMesh && (!hasGlbInScene || !usingNativeGlbRig);
    st.vfxGroup.visible = true;

    st.rig.propKatana.visible = propType === 'katana' && st.rig.archetype !== 'quadruped';
    st.rig.propStaff.visible = propType === 'staff' && st.rig.archetype !== 'quadruped';

    Object.values(st.ikHandles).forEach((m) => {
      m.visible =
        showGizmos &&
        mode === 'rig' &&
        rigControlMode === 'ik' &&
        !usingNativeGlbRig &&
        st.rigGroup.visible;
    });

    importedAssets.forEach((a) => {
      if (a.skeletonHelper) {
        a.skeletonHelper.visible =
          showGizmos &&
          showGlbSkeleton &&
          a.visible &&
          (mode === 'assemble' || mode === 'rig') &&
          (showAllGlbBones || a.bones.length <= 65);
      }
    });

    st.grid.visible = showGizmos;
    st.axes.visible = showGizmos;
    st.transform.setSpace(gizmoSpace === 'global' ? 'world' : 'local');

    const hasTarget =
      (mode === 'rig' && (usingNativeGlbRig || st.rigGroup.visible || !!selectedAtt)) ||
      (mode === 'assemble' && !!selectedAsset && selectedAsset.visible) ||
      (mode === 'vfx' && !!selectedVfx);

    st.transform.getHelper().visible = showGizmos && hasTarget;
    st.glbIkHandle.visible = false;

    if (mode === 'rig') {
      if (selectedAtt) {
        st.transform.setMode('translate');
        st.transform.attach(selectedAtt.object);
      } else if (usingNativeGlbRig && activeGlbAsset) {
        const selIdx = activeGlbAsset.bones.findIndex((b) => b.name === selectedGlbBoneName);
        const boneObj =
          (selIdx >= 0 ? activeGlbAsset.bones[selIdx]?.bone : activeGlbAsset.bones[0]?.bone) || null;
        const selName = selIdx >= 0 ? selectedGlbBoneName : activeGlbAsset.bones[0]?.name || '';
        const isRoot = isGLBRootOrPelvisBone(selName, selIdx);

        if (boneObj) {
          if (glbTransformMode === 'ik') {
            const chainInfo = resolveGLBIKChain(activeGlbAsset, selName);
            if (chainInfo) {
              const wp = new THREE.Vector3();
              chainInfo.endEffector.getWorldPosition(wp);
              st.glbIkHandle.position.copy(wp);
              st.glbIkHandle.visible = showGizmos;
              st.transform.setMode('translate');
              st.transform.attach(st.glbIkHandle);
            } else {
              st.transform.setMode(isRoot ? 'translate' : 'rotate');
              st.transform.attach(boneObj);
            }
          } else if (glbTransformMode === 'translate') {
            st.transform.setMode(isRoot ? 'translate' : 'rotate');
            st.transform.attach(boneObj);
          } else {
            st.transform.setMode('rotate');
            st.transform.attach(boneObj);
          }
        } else {
          st.transform.detach();
        }
      } else if (st.rigGroup.visible) {
        if (rigControlMode === 'ik') {
          st.transform.setMode('translate');
          st.transform.attach(st.ikHandles[selectedIKKey]);
        } else {
          const jInfo = st.rig.joints[selectedJointId] || st.rig.jointList[0];
          if (jInfo) {
            st.transform.setMode(jInfo.id === 'hips' ? 'translate' : 'rotate');
            st.transform.attach(jInfo.pivot);
          }
        }
      } else {
        st.transform.detach();
      }
    } else if (mode === 'assemble' && selectedAsset && selectedAsset.visible) {
      st.transform.setMode(assetTransformMode);
      st.transform.attach(selectedAsset.object);
    } else if (mode === 'vfx' && selectedVfx) {
      st.transform.setMode(vfxTransformMode);
      st.transform.attach(selectedVfx.root);
    } else {
      st.transform.detach();
    }
  }, [
    mode,
    rigControlMode,
    selectedJointId,
    selectedIKKey,
    propType,
    showGizmos,
    importedAssets,
    selectedAssetId,
    assetTransformMode,
    selectedGlbBoneName,
    glbTransformMode,
    gizmoSpace,
    showGlbSkeleton,
    vfxItems,
    selectedVfxId,
    vfxTransformMode,
    attachments,
    selectedAttachmentId,
    rigArchetype,
    showMannequinMesh,
    activeGlbAsset,
    showAllGlbBones,
  ]);

  // Camera FOV update
  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;
    st.camera.fov = fov;
    st.camera.updateProjectionMatrix();
  }, [fov]);

  // Lighting & Behind-3D Reference transparency
  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;
    const activeRefSrc =
      refOverlay.syncWithTimeline && refOverlay.frames.length > 0
        ? refOverlay.frames[Math.min(refOverlay.frames.length - 1, Math.max(0, currentFrame))]
        : refOverlay.src;
    const isBehindRefActive = Boolean(activeRefSrc && refOverlay.visible && refOverlay.mode === 'behind');

    if (mangaLight) {
      st.scene.environment = null;
      st.hemi.intensity = 0.28;
      st.keyLight.intensity = 3.6;
      st.keyLight.position.set(4.5, 6.2, 3.2);
      st.rimLight.intensity = 2.1;
      st.renderer.toneMappingExposure = 1.25;
    } else {
      st.scene.environment = st.envTexture;
      st.hemi.intensity = 1.35;
      st.keyLight.intensity = 2.2;
      st.keyLight.position.set(3.5, 6.5, 4.5);
      st.rimLight.intensity = 1.15;
      st.renderer.toneMappingExposure = 1.08;
    }

    if (isBehindRefActive) {
      st.scene.background = null;
      st.scene.fog = null;
      st.renderer.setClearColor(0x000000, 0);
      st.floor.visible = false;
    } else {
      const bgHex = mangaLight ? 0x0c0e14 : 0x13161e;
      st.scene.background = new THREE.Color(bgHex);
      st.scene.fog = new THREE.FogExp2(bgHex, 0.014);
      st.renderer.setClearColor(bgHex, 1);
      st.floor.visible = true;
    }
  }, [mangaLight, refOverlay, currentFrame]);

  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;
    st.renderer.setPixelRatio(liteMode ? 1 : Math.min(window.devicePixelRatio, 2));
    st.renderer.shadowMap.enabled = !liteMode;
    st.keyLight.castShadow = !liteMode;
    st.orbit.enableDamping = !liteMode;
  }, [liteMode]);

  // Sync LookDev (Toon, Outline with alpha-card fix, Surface texture, CoM)
  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;
    setRig3DOutline(st.rig, gameOutline);
    const maxAniso = st.renderer.capabilities.getMaxAnisotropy();
    const styleOpts = {
      toonMode,
      toonSteps,
      outlineEnabled: gameOutline,
      outlineWidth,
      outlineColor,
      textureKind: gameTexture,
    };
    applyGameStyleToObject(st.rig.root, styleOpts, maxAniso);
    if (st.importedGroup) applyGameStyleToObject(st.importedGroup, styleOpts, maxAniso);
    st.comGroup.visible = showCoM;
    setRig3DMannequinVisible(st.rig, showMannequinMesh && !activeGlbAsset);
  }, [
    toonMode,
    toonSteps,
    gameOutline,
    outlineWidth,
    outlineColor,
    gameTexture,
    showCoM,
    showMannequinMesh,
    importedAssets,
    activeGlbAsset,
  ]);

  // Multi-frame 3D Onion Skin (works for both GLB + Mannequin and posterior-only keyframes)
  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;
    rebuildGhostOnionSkins3D(
      st.ghostGroup,
      st.rig,
      activeGlbAsset,
      currentFrame,
      keyframes,
      onion3DEnabled,
      onionPrevCount,
      onionNextCount
    );
  }, [currentFrame, keyframes, onion3DEnabled, onionPrevCount, onionNextCount, activeGlbAsset]);

  const applyRigPoseFromKeyframe = useCallback(
    (frameNum: number, kfs: Pose3DKeyframe[]) => {
      const st = threeRef.current;
      if (!st || kfs.length === 0) return;
      if (glbPlayingRef.current) setGlbPlaying(false);
      const res = evaluateInterpolatedPose3D(st.rig, activeGlbAsset, frameNum, kfs, ease3D);
      if (!res) return;

      setRig3DFaceExpression(st.rig, res.targetExpr);
      setFaceExpr3D(res.targetExpr);

      if (morphEntries.length > 0 && (res.prev.morphs || res.next.morphs)) {
        const nextMorphs: Record<string, number> = {};
        morphEntries.forEach((mt) => {
          const v0 = res.prev.morphs?.[mt.key] ?? res.prev.morphs?.[mt.targetName] ?? 0;
          const v1 = res.next.morphs?.[mt.key] ?? res.next.morphs?.[mt.targetName] ?? 0;
          nextMorphs[mt.key] = THREE.MathUtils.lerp(v0, v1, res.t);
        });
        applyMorphTargetValues(morphEntries, nextMorphs);
        setMorphValues(nextMorphs);
      }

      if (!playing3D && audio3dElemRef.current && audio3dUrl) {
        const targetTime = frameNum / Math.max(1, fps3D);
        if (Math.abs(audio3dElemRef.current.currentTime - targetTime) > 0.08) {
          audio3dElemRef.current.currentTime = targetTime;
        }
      }

      syncIKTargetsFromRig(st.rig);
      (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
        st.ikHandles[k].position.copy(st.rig.ikTargets[k]);
      });
      if (activeGlbAsset && glbTransformModeRef.current === 'ik') {
        const ch = resolveGLBIKChain(activeGlbAsset, selectedGlbBoneNameRef.current);
        if (ch) ch.endEffector.getWorldPosition(st.glbIkHandle.position);
      }
      setJointTick((tk) => tk + 1);
    },
    [activeGlbAsset, ease3D, morphEntries, playing3D, audio3dUrl, fps3D]
  );

  // Sync active clip metadata with clips3D list
  useEffect(() => {
    setClips3D((prev) =>
      prev.map((c) =>
        c.id === activeClip3DId
          ? {
              ...c,
              keyframes,
              fps: fps3D,
              playbackSpeed,
              pingPong: pingPong3D,
              ease: ease3D,
              frameRange: frameRange3D,
            }
          : c
      )
    );
  }, [activeClip3DId, keyframes, fps3D, playbackSpeed, pingPong3D, ease3D, frameRange3D]);

  const switchClip3D = useCallback(
    (clipId: string) => {
      const target = clips3D.find((c) => c.id === clipId);
      if (!target) return;
      setPlaying3D(false);
      setActiveClip3DId(target.id);
      setKeyframes(target.keyframes);
      setFps3D(target.fps);
      setPlaybackSpeed(target.playbackSpeed);
      setPingPong3D(target.pingPong);
      setEase3D(target.ease);
      setFrameRange3D(target.frameRange);
      const firstF = target.keyframes[0]?.frame ?? 0;
      setCurrentFrame(firstF);
      if (target.keyframes.length > 0) {
        applyRigPoseFromKeyframe(firstF, target.keyframes);
      }
    },
    [clips3D, applyRigPoseFromKeyframe]
  );

  const createClip3D = useCallback(() => {
    setPlaying3D(false);
    const id = `clip_${Date.now()}`;
    const nextClip: Anim3DClip = {
      id,
      name: `Animação ${clips3D.length + 1}`,
      keyframes: [],
      fps: fps3D,
      playbackSpeed: 1,
      pingPong: false,
      ease: ease3D,
      frameRange: { enabled: false, start: 0, end: 12 },
    };
    setClips3D((prev) => [...prev, nextClip]);
    setActiveClip3DId(id);
    setKeyframes([]);
    setFrameRange3D(nextClip.frameRange);
    setCurrentFrame(0);
    notify(`Nova lista "${nextClip.name}" criada! Mova os ossos e clique "+ Pose (I)".`);
  }, [clips3D.length, fps3D, ease3D, notify]);

  const duplicateClip3D = useCallback(() => {
    const cur = clips3D.find((c) => c.id === activeClip3DId);
    if (!cur) return;
    setPlaying3D(false);
    const id = `clip_${Date.now()}`;
    const copyKfs = keyframes.map((k, idx) => ({ ...k, id: `${k.id}_cp_${idx}` }));
    const copyClip: Anim3DClip = {
      ...cur,
      id,
      name: `${cur.name} (Cópia)`,
      keyframes: copyKfs,
    };
    setClips3D((prev) => [...prev, copyClip]);
    setActiveClip3DId(id);
    setKeyframes(copyKfs);
    notify(`Lista "${copyClip.name}" duplicada!`);
  }, [clips3D, activeClip3DId, keyframes, notify]);

  const deleteClip3D = useCallback(
    (clipId: string) => {
      if (clips3D.length <= 1) {
        notify('Mantenha pelo menos 1 lista de animação.');
        return;
      }
      const remaining = clips3D.filter((c) => c.id !== clipId);
      setClips3D(remaining);
      if (activeClip3DId === clipId && remaining[0]) {
        const next = remaining[0];
        setActiveClip3DId(next.id);
        setKeyframes(next.keyframes);
        setFps3D(next.fps);
        setPlaybackSpeed(next.playbackSpeed);
        setPingPong3D(next.pingPong);
        setEase3D(next.ease);
        setFrameRange3D(next.frameRange);
        const firstF = next.keyframes[0]?.frame ?? 0;
        setCurrentFrame(firstF);
        if (next.keyframes.length > 0) applyRigPoseFromKeyframe(firstF, next.keyframes);
      }
      notify('Lista de animação removida.');
    },
    [clips3D, activeClip3DId, applyRigPoseFromKeyframe, notify]
  );

  const changeGlbTransformModeSafe = useCallback(
    (nextMode: GLBTransformMode) => {
      if (activeGlbAsset && nextMode === 'translate') {
        const rootIdx = activeGlbAsset.bones.findIndex((b, idx) =>
          isGLBRootOrPelvisBone(b.name, idx)
        );
        const rootEntry = rootIdx >= 0 ? activeGlbAsset.bones[rootIdx] : activeGlbAsset.bones[0];
        if (rootEntry) {
          setSelectedGlbBoneName(rootEntry.name);
        }
        setGlbTransformMode('translate');
        notify('Mover Raiz: arraste o quadril/raiz sem descolar braços ou pernas.');
        return;
      }
      if (activeGlbAsset && nextMode === 'ik') {
        const idx = activeGlbAsset.bones.findIndex((b) => b.name === selectedGlbBoneName);
        if (isGLBRootOrPelvisBone(selectedGlbBoneName, idx)) {
          notify('Clique em um braço, perna ou cabeça para puxar em IK!');
        }
      }
      setGlbTransformMode(nextMode);
    },
    [activeGlbAsset, selectedGlbBoneName, notify]
  );

  // Playback Loop honoring Frame Range
  useEffect(() => {
    const audioEl = audio3dElemRef.current;
    if (audioEl) {
      audioEl.muted = audio3dMuted;
      audioEl.playbackRate = playbackSpeed;
      if (playing3D && audio3dUrl) {
        audioEl.currentTime = currentFrame / Math.max(1, fps3D);
        audioEl.play().catch(() => {});
      } else {
        audioEl.pause();
      }
    }
    if (!playing3D || keyframes.length < 2) return;

    const fullMax = Math.max(...keyframes.map((k) => k.frame), 24);
    const minF = frameRange3D.enabled ? frameRange3D.start : 0;
    const maxF = frameRange3D.enabled ? Math.max(minF + 1, frameRange3D.end) : fullMax;

    let f = currentFrame >= minF && currentFrame <= maxF ? currentFrame : minF;
    let dir = 1;
    const intervalMs = 1000 / Math.max(1, fps3D * playbackSpeed);

    const timer = window.setInterval(() => {
      if (pingPong3D) {
        f += dir;
        if (f >= maxF) {
          f = maxF;
          dir = -1;
        } else if (f <= minF) {
          f = minF;
          dir = 1;
        }
      } else {
        f = f >= maxF ? minF : f + 1;
        if (f === minF && audioEl && audio3dUrl) {
          audioEl.currentTime = minF / Math.max(1, fps3D);
        }
      }
      setCurrentFrame(f);
      applyRigPoseFromKeyframe(f, keyframes);
    }, intervalMs);

    return () => {
      clearInterval(timer);
      if (audioEl) audioEl.pause();
    };
  }, [
    playing3D,
    keyframes,
    fps3D,
    playbackSpeed,
    pingPong3D,
    frameRange3D,
    applyRigPoseFromKeyframe,
    audio3dUrl,
    audio3dMuted,
  ]);

  const push3DUndoSnapshot = useCallback((entry: Studio3DUndoEntry) => {
    undo3DStackRef.current.push(entry);
    if (undo3DStackRef.current.length > 24) undo3DStackRef.current.shift();
    redo3DStackRef.current = [];
    setUndo3DCount(undo3DStackRef.current.length);
    setRedo3DCount(0);
  }, []);
  push3DUndoRef.current = push3DUndoSnapshot;

  const capturePoseEntry = useCallback((): Studio3DUndoEntry | null => {
    const st = threeRef.current;
    if (!st) return null;
    const r = st.rig;
    const bones: Record<string, [number, number, number]> = {};
    r.jointList.forEach((j) => {
      bones[j.id] = [j.pivot.rotation.x, j.pivot.rotation.y, j.pivot.rotation.z];
    });
    const hp = r.joints.hips?.pivot.position || new THREE.Vector3();
    const { glbBones, glbPositions } = captureGLBBonesEuler(activeGlbAsset);
    return {
      kind: 'pose',
      hipsPos: [hp.x, hp.y, hp.z],
      bones,
      ikTargets: {
        handL: [r.ikTargets.handL.x, r.ikTargets.handL.y, r.ikTargets.handL.z],
        handR: [r.ikTargets.handR.x, r.ikTargets.handR.y, r.ikTargets.handR.z],
        footL: [r.ikTargets.footL.x, r.ikTargets.footL.y, r.ikTargets.footL.z],
        footR: [r.ikTargets.footR.x, r.ikTargets.footR.y, r.ikTargets.footR.z],
      },
      glbAssetId: activeGlbAsset?.id || null,
      glbBones,
      glbPositions,
    };
  }, [activeGlbAsset]);

  const pushPoseUndoSnapshot = useCallback(() => {
    const entry = capturePoseEntry();
    if (entry) push3DUndoSnapshot(entry);
  }, [capturePoseEntry, push3DUndoSnapshot]);

  const apply3DUndoEntry = useCallback((entry: Studio3DUndoEntry) => {
    const st = threeRef.current;
    if (!st) return;
    if (entry.kind === 'pose') {
      const r = st.rig;
      if (r.joints.hips) r.joints.hips.pivot.position.set(...entry.hipsPos);
      r.jointList.forEach((j) => {
        const rot = entry.bones[j.id];
        if (rot) j.pivot.rotation.set(rot[0], rot[1], rot[2]);
      });
      r.ikTargets.handL.set(...entry.ikTargets.handL);
      r.ikTargets.handR.set(...entry.ikTargets.handR);
      r.ikTargets.footL.set(...entry.ikTargets.footL);
      r.ikTargets.footR.set(...entry.ikTargets.footR);
      (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
        st.ikHandles[k].position.copy(r.ikTargets[k]);
      });
      const targetGlb = entry.glbAssetId
        ? importedAssetsRef.current.find((a) => a.id === entry.glbAssetId) || activeGlbAsset
        : activeGlbAsset;
      if (targetGlb && entry.glbBones) {
        applyGLBPoseEuler(targetGlb, entry.glbBones, entry.glbPositions);
      }
      setJointTick((t) => t + 1);
    } else {
      entry.object.position.set(...entry.pos);
      entry.object.quaternion.set(...entry.quat);
      entry.object.scale.set(...entry.scale);
      entry.object.updateMatrixWorld(true);
    }
  }, [activeGlbAsset]);

  const handle3DUndo = useCallback(() => {
    const snap = undo3DStackRef.current.pop();
    if (!snap) return;
    const inv =
      snap.kind === 'pose'
        ? capturePoseEntry()
        : {
            kind: 'scene_xform' as const,
            object: snap.object,
            pos: [snap.object.position.x, snap.object.position.y, snap.object.position.z] as [number, number, number],
            quat: [snap.object.quaternion.x, snap.object.quaternion.y, snap.object.quaternion.z, snap.object.quaternion.w] as [number, number, number, number],
            scale: [snap.object.scale.x, snap.object.scale.y, snap.object.scale.z] as [number, number, number],
          };
    if (inv) redo3DStackRef.current.push(inv);
    apply3DUndoEntry(snap);
    setUndo3DCount(undo3DStackRef.current.length);
    setRedo3DCount(redo3DStackRef.current.length);
  }, [capturePoseEntry, apply3DUndoEntry]);

  const handle3DRedo = useCallback(() => {
    const snap = redo3DStackRef.current.pop();
    if (!snap) return;
    const inv =
      snap.kind === 'pose'
        ? capturePoseEntry()
        : {
            kind: 'scene_xform' as const,
            object: snap.object,
            pos: [snap.object.position.x, snap.object.position.y, snap.object.position.z] as [number, number, number],
            quat: [snap.object.quaternion.x, snap.object.quaternion.y, snap.object.quaternion.z, snap.object.quaternion.w] as [number, number, number, number],
            scale: [snap.object.scale.x, snap.object.scale.y, snap.object.scale.z] as [number, number, number],
          };
    if (inv) undo3DStackRef.current.push(inv);
    apply3DUndoEntry(snap);
    setUndo3DCount(undo3DStackRef.current.length);
    setRedo3DCount(redo3DStackRef.current.length);
  }, [capturePoseEntry, apply3DUndoEntry]);

  const insert3DKeyframe = useCallback(
    (targetFrame?: number) => {
      const st = threeRef.current;
      if (!st) return;
      if (glbPlayingRef.current) setGlbPlaying(false);
      const fNum = targetFrame !== undefined ? targetFrame : currentFrame;
      const bones: Record<string, [number, number, number]> = {};
      st.rig.jointList.forEach((j) => {
        bones[j.id] = [j.pivot.rotation.x, j.pivot.rotation.y, j.pivot.rotation.z];
      });
      const hp = st.rig.joints.hips?.pivot.position || new THREE.Vector3();
      const { glbBones, glbPositions } = captureGLBBonesEuler(activeGlbAsset);

      const kf: Pose3DKeyframe = {
        id: `kf_${fNum}_${Date.now()}`,
        frame: fNum,
        ease: ease3D,
        hipsPos: [hp.x, hp.y, hp.z],
        bones,
        glbBones,
        glbPositions,
        morphs: Object.keys(morphValues).length > 0 ? { ...morphValues } : undefined,
        faceExpr: faceExpr3D,
        ikEnabled: rigControlMode === 'ik',
        ikTargets: {
          handL: [st.rig.ikTargets.handL.x, st.rig.ikTargets.handL.y, st.rig.ikTargets.handL.z],
          handR: [st.rig.ikTargets.handR.x, st.rig.ikTargets.handR.y, st.rig.ikTargets.handR.z],
          footL: [st.rig.ikTargets.footL.x, st.rig.ikTargets.footL.y, st.rig.ikTargets.footL.z],
          footR: [st.rig.ikTargets.footR.x, st.rig.ikTargets.footR.y, st.rig.ikTargets.footR.z],
        },
      };
      setKeyframes((prev) =>
        [...prev.filter((k) => k.frame !== fNum), kf].sort((a, b) => a.frame - b.frame)
      );
      notify(`Keyframe 3D gravado no quadro ${fNum}!`);
    },
    [currentFrame, ease3D, morphValues, faceExpr3D, rigControlMode, activeGlbAsset, notify]
  );

  const frameSceneBounds = useCallback(
    (silent = false) => {
      const st = threeRef.current;
      if (!st) return;
      const box = new THREE.Box3();
      const visAssets = importedAssetsRef.current.filter((a) => a.visible);
      if (visAssets.length > 0) {
        visAssets.forEach((a) => box.expandByObject(a.object));
      } else if (st.rigGroup.visible) {
        box.expandByObject(st.rigGroup);
      }
      if (st.vfxGroup.children.length > 0) box.expandByObject(st.vfxGroup);
      if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1.5, 2, 1.5));

      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const radius = Math.max(1.2, size.length() * 0.55);
      const fovRad = (st.camera.fov * Math.PI) / 180;
      const dist = Math.max(2.7, (radius / Math.tan(fovRad * 0.5)) * 1.2);
      const target = center.clone();
      target.y = Math.max(0.2, target.y - size.y * 0.12);
      const camPos = target.clone().addScaledVector(new THREE.Vector3(0.55, 0.34, 0.76).normalize(), dist);
      camPos.y = Math.max(0.4, camPos.y);
      st.camTransition = { pos: camPos, target };
      if (!silent) notify('Cena enquadrada na câmera!');
    },
    [notify]
  );

  const goToCameraView = useCallback((v: CamViewId) => {
    setCamView(v);
    const st = threeRef.current;
    if (!st) return;
    const dist = 3.8;
    const target = new THREE.Vector3(0, 1.0, 0);
    const pos = new THREE.Vector3(2.4, 2.0, 3.4);
    if (v === 'front') pos.set(0, 1.15, dist);
    if (v === 'diag') pos.set(2.4, 1.85, 3.0);
    if (v === 'side') pos.set(dist, 1.15, 0);
    if (v === 'back') pos.set(0, 1.15, -dist);
    if (v === 'top') pos.set(0, 4.8, 0.25);
    if (v === 'low') pos.set(1.6, 0.35, 2.6);
    st.camTransition = { pos, target };
  }, []);

  const refreshMorphTargetsList = useCallback(() => {
    const st = threeRef.current;
    if (!st) return;
    const entries = collectMorphTargets(st.importedGroup);
    setMorphEntries(entries);
    if (entries.length > 0) {
      setMorphValues((prev) => {
        const next: Record<string, number> = { ...prev };
        entries.forEach((e) => {
          if (next[e.key] === undefined) {
            next[e.key] = e.mesh.morphTargetInfluences?.[e.index] ?? 0;
          }
        });
        return next;
      });
    }
  }, []);

  const handleLoadGLBFiles = (files: FileList | File[]) => {
    const st = threeRef.current;
    if (!st) return;
    const list = Array.from(files).filter((f) => /\.(glb|gltf)$/i.test(f.name));
    if (list.length === 0) {
      notify('Selecione arquivos .glb ou .gltf válidos.');
      return;
    }

    const loader = new GLTFLoader();
    list.forEach(async (file) => {
      try {
        const buf = await file.arrayBuffer();
        const rawGlbBase64 = arrayBufferToBase64(buf);
        loader.parse(
          buf,
          '',
          (gltf) => {
            const model = gltf.scene;
            const cleanName = file.name.replace(/\.(glb|gltf)$/i, '');
            const guessedSlot = guessModularSlotFromFilename(file.name);
            const rigInfo = inspectGLBRigs(model);
            const heavyMesh = rigInfo.vertexCount > 80000;

            model.traverse((o: any) => {
              if (o.isMesh) {
                o.castShadow = !heavyMesh;
                o.receiveShadow = true;
                o.userData.modularSlot = o.userData.modularSlot || guessedSlot;
                o.userData.partLabel = o.userData.partLabel || cleanName;
              }
            });

            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z) || 1;
            const isoScale = 2.0 / maxDim;
            let usedScale = isoScale;
            let posOffset = new THREE.Vector3(
              -center.x * isoScale,
              -box.min.y * isoScale,
              -center.z * isoScale
            );

            if (preserveBlenderScale && st.assemblyRefScale !== null && st.assemblyRefOffset !== null) {
              usedScale = st.assemblyRefScale;
              posOffset = st.assemblyRefOffset.clone();
            } else {
              st.assemblyRefScale = isoScale;
              st.assemblyRefOffset = posOffset.clone();
            }

            model.scale.setScalar(usedScale);
            model.position.copy(posOffset);
            st.importedGroup.add(model);

            const bonesFound: { name: string; bone: THREE.Bone }[] = [];
            const usedBoneNames = new Set<string>();
            model.traverse((o: any) => {
              if (o.isBone) {
                let bn = (o.name || `Osso_${bonesFound.length + 1}`).trim() || `Osso_${bonesFound.length + 1}`;
                if (usedBoneNames.has(bn)) {
                  let c = 2;
                  while (usedBoneNames.has(`${bn}_${c}`)) c++;
                  bn = `${bn}_${c}`;
                }
                usedBoneNames.add(bn);
                bonesFound.push({ name: bn, bone: o });
              }
            });

            let helper: THREE.SkeletonHelper | null = null;
            if (bonesFound.length > 0) {
              helper = new THREE.SkeletonHelper(model);
              helper.userData.isRigGizmo = true;
              st.importedGroup.add(helper);
            }

            let mixer: THREE.AnimationMixer | null = null;
            const clips = gltf.animations || [];
            if (clips.length > 0) {
              mixer = new THREE.AnimationMixer(model);
              mixer.clipAction(clips[0]).play();
              mixer.update(0);
              setActiveClipIdx(0);
            }
            // Never auto-lock the skeleton by running clip playback while posing
            glbPlayingRef.current = false;
            setGlbPlaying(false);

            const initialBoneName = pickBestInitialGLBBone(bonesFound);
            const { boneGroups, boneLabels } = buildGLBSpatialBoneMeta(bonesFound, model);

            const newItem: ImportedAssetItem = {
              id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: cleanName,
              slot: guessedSlot,
              visible: true,
              scaleMult: 1,
              baseScale: usedScale,
              boxMinY: box.min.y,
              center,
              object: model,
              bones: bonesFound,
              boneGroups,
              boneLabels,
              clips,
              mixer,
              skeletonHelper: helper,
              restPose: buildGLBRestPose(bonesFound),
              rawGlbBase64,
              vertexCount: rigInfo.vertexCount,
              triangleCount: rigInfo.triangleCount,
            };

            setShowMannequinMesh(false);
            setSelectedAttachmentId(null);
            setGlbTransformMode('ik');
            setShowAllGlbBones(bonesFound.length <= 65);
            setImportedAssets((prev) => [...prev, newItem]);
            setSelectedAssetId(newItem.id);
            if (initialBoneName) {
              setSelectedGlbBoneName(initialBoneName);
              setAttachBoneId(initialBoneName);
            }
            refreshMorphTargetsList();
            setMode(bonesFound.length > 0 ? 'rig' : 'assemble');
            setTimeout(() => frameSceneBounds(true), 40);
            notify(
              bonesFound.length > 0
                ? `"${cleanName}" carregado (${bonesFound.length} ossos)! Clique no membro e use Puxar IK (G) ou Girar (R).`
                : `"${cleanName}" adicionado como Prop/Cenário!`
            );
          },
          () => notify(`Erro ao importar "${file.name}". No Blender, exporte .GLB sem compressão Draco.`)
        );
      } catch {
        notify(`Erro ao ler "${file.name}".`);
      }
    });
  };

  const removeImportedAsset = (id: string) => {
    const st = threeRef.current;
    const found = importedAssets.find((a) => a.id === id);
    if (st && found) {
      st.transform.detach();
      st.importedGroup.remove(found.object);
      if (found.skeletonHelper) {
        st.importedGroup.remove(found.skeletonHelper);
        found.skeletonHelper.dispose();
      }
      if (found.mixer) found.mixer.stopAllAction();
    }
    const remaining = importedAssets.filter((a) => a.id !== id);
    setImportedAssets(remaining);
    if (selectedAssetId === id) {
      setSelectedAssetId(remaining[0]?.id || null);
      setSelectedGlbBoneName(remaining[0] ? pickBestInitialGLBBone(remaining[0].bones) : '');
    }
    if (remaining.length === 0 && st) {
      st.assemblyRefScale = null;
      st.assemblyRefOffset = null;
      setSelectedGlbBoneName('');
      setSelectedAttachmentId(null);
      setMorphEntries([]);
      setMorphValues({});
      setShowMannequinMesh(true);
    }
  };

  const clearAllImportedAssets = () => {
    const st = threeRef.current;
    if (!st) return;
    st.transform.detach();
    importedAssets.forEach((a) => {
      st.importedGroup.remove(a.object);
      if (a.skeletonHelper) {
        st.importedGroup.remove(a.skeletonHelper);
        a.skeletonHelper.dispose();
      }
      if (a.mixer) a.mixer.stopAllAction();
    });
    st.assemblyRefScale = null;
    st.assemblyRefOffset = null;
    glbPlayingRef.current = false;
    setGlbPlaying(false);
    setImportedAssets([]);
    setSelectedAssetId(null);
    setSelectedGlbBoneName('');
    setSelectedAttachmentId(null);
    setMorphEntries([]);
    setMorphValues({});
    setShowMannequinMesh(true);
    notify('Cena limpa!');
  };

  const attachObjectToRigBone = (label: string, obj: THREE.Object3D, boneKey: string) => {
    const st = threeRef.current;
    if (!st) return;
    const glbBone = activeGlbAsset?.bones.find((b) => b.name === boneKey)?.bone;
    const pivot = glbBone || st.rig.joints[boneKey]?.pivot || st.rig.root;
    pivot.add(obj);
    const item: RigAttachmentItem = {
      id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      label,
      boneId: boneKey,
      scale: 1,
      object: obj,
    };
    setAttachments((prev) => [...prev, item]);
    setSelectedAttachmentId(item.id);
    notify(`Acessório "${label}" preso em "${boneKey}"!`);
  };

  const handleAttachGLBToBone = (file: File) => {
    const url = URL.createObjectURL(file);
    new GLTFLoader().load(
      url,
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const sc = 0.55 / (Math.max(size.x, size.y, size.z) || 1);
        model.scale.setScalar(sc);
        model.position.set(-center.x * sc, -center.y * sc, -center.z * sc);
        attachObjectToRigBone(file.name.replace(/\.(glb|gltf)$/i, ''), model, attachBoneId);
        URL.revokeObjectURL(url);
      },
      undefined,
      () => {
        URL.revokeObjectURL(url);
        notify('Não foi possível anexar este GLB ao osso.');
      }
    );
  };

  const addProceduralPropToBone = (kind: 'sword' | 'shield' | 'aura' | 'block') => {
    const grp = new THREE.Group();
    if (kind === 'sword') {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, 0.06, 0.72),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })
      );
      blade.position.z = 0.36;
      const hilt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.22, 10),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
      );
      hilt.rotation.x = Math.PI / 2;
      grp.add(blade, hilt);
      attachObjectToRigBone('Espada', grp, attachBoneId);
    } else if (kind === 'shield') {
      const shield = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.04, 16),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.4, roughness: 0.35 })
      );
      shield.rotation.z = Math.PI / 2;
      grp.add(shield);
      attachObjectToRigBone('Escudo', grp, attachBoneId);
    } else {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.2, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55 })
      );
      grp.add(box);
      attachObjectToRigBone('Prop', grp, attachBoneId);
    }
  };

  const spawnDrawn2DVFXFromUrls = useCallback(
    async (urls: string[], name = 'VFX Desenhado 2D') => {
      const st = threeRef.current;
      if (!st || urls.length === 0) return;
      const item = await createDrawn2DVFX(urls, { name, geometry2DMode: 'cross' });
      st.vfxGroup.add(item.root);
      setVfxItems((prev) => [...prev, item]);
      setSelectedVfxId(item.id);
      setMode('vfx');
      notify(`VFX 2D "${name}" pronto no Estúdio 3D!`);
    },
    [notify]
  );

  const spawnProceduralVFX = (kind: Exclude<VFX3DKind, 'drawn_2d' | 'glb_vfx'>) => {
    const st = threeRef.current;
    if (!st) return;
    const item = createProceduralAnimeVFX(kind);
    st.vfxGroup.add(item.root);
    setVfxItems((prev) => [...prev, item]);
    setSelectedVfxId(item.id);
    setMode('vfx');
    notify(`Skill "${item.name}" adicionada!`);
  };

  const spawnGLBVFXFromFile = async (file: File) => {
    const st = threeRef.current;
    if (!st) return;
    try {
      const buf = await file.arrayBuffer();
      const rawGlbBase64 = arrayBufferToBase64(buf);
      new GLTFLoader().parse(buf, '', (gltf) => {
        const cleanName = file.name.replace(/\.(glb|gltf)$/i, '');
        const item = createGLBVFXFromObject(gltf.scene, cleanName, {}, rawGlbBase64);
        st.vfxGroup.add(item.root);
        setVfxItems((prev) => [...prev, item]);
        setSelectedVfxId(item.id);
        setMode('vfx');
        notify(`Skill .GLB "${cleanName}" adicionada como VFX!`);
      });
    } catch {
      notify('Erro ao carregar arquivo .GLB como VFX.');
    }
  };

  const handleLoadPNGsAsVFX = async (files: FileList) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) return;
    const urls = await Promise.all(
      list.map(
        (f) =>
          new Promise<string>((res) => {
            const reader = new FileReader();
            reader.onload = () => res(String(reader.result || ''));
            reader.readAsDataURL(f);
          })
      )
    );
    await spawnDrawn2DVFXFromUrls(urls.filter(Boolean), list[0].name.replace(/\.[^.]+$/, ''));
  };

  const attachVFXToBone = (vfxId: string, boneId: string) => {
    const st = threeRef.current;
    const found = vfxItems.find((v) => v.id === vfxId);
    if (!st || !found) return;
    if (found.root.parent) found.root.parent.remove(found.root);
    if (!boneId) {
      st.vfxGroup.add(found.root);
      found.root.position.set(...found.basePosition);
    } else {
      const glbBone = activeGlbAsset?.bones.find((b) => b.name === boneId)?.bone;
      const pivot = glbBone || st.rig.joints[boneId]?.pivot;
      if (pivot) {
        pivot.add(found.root);
        found.root.position.set(0, 0, 0);
      } else {
        st.vfxGroup.add(found.root);
      }
    }
    found.boneId = boneId;
    setVfxTick((t) => t + 1);
  };

  const handleExportFormat = async (fmt: 'glb' | 'gltf' | 'obj') => {
    const st = threeRef.current;
    if (!st) return;
    const range = frameRange3D.enabled ? { start: frameRange3D.start, end: frameRange3D.end } : undefined;
    let target: THREE.Object3D = activeGlbAsset ? activeGlbAsset.object : st.rigGroup;
    let baseName = activeGlbAsset ? activeGlbAsset.name : `kuroi_${st.rig.archetype}`;
    const clip = activeGlbAsset
      ? buildThreeAnimationClipFromGLBKeyframes(activeGlbAsset.bones, keyframes, fps3D, 'Kuroi_GLB', morphEntries, range)
      : buildThreeAnimationClipFromKeyframes(st.rig, keyframes, fps3D, `Kuroi_${st.rig.archetype}`, morphEntries, range);
    if (mode === 'vfx' && vfxItems.length > 0) {
      const sel = vfxItems.find((v) => v.id === selectedVfxId);
      target = sel ? sel.root : st.vfxGroup;
      baseName = sel ? `kuroi_vfx_${sel.kind}` : 'kuroi_vfx_cena';
    }
    const clips = clip ? [clip] : undefined;
    try {
      if (fmt === 'glb') {
        await exportObjectToGLB(target, `${baseName}.glb`, clips);
        notify(`Exportado ${baseName}.glb!`);
      } else if (fmt === 'gltf') {
        await exportObjectToGLTF(target, `${baseName}.gltf`, clips);
        notify(`Exportado ${baseName}.gltf!`);
      } else {
        exportObjectToOBJ(target, `${baseName}.obj`);
        notify(`Exportado ${baseName}.obj!`);
      }
    } catch {
      notify(`Erro ao exportar .${fmt.toUpperCase()}.`);
    }
  };

  const handleExportGodot3DPackage = async () => {
    const st = threeRef.current;
    if (!st) return;
    const target = activeGlbAsset ? activeGlbAsset.object : importedAssets.length > 0 && mode === 'assemble' ? st.importedGroup : st.rigGroup;
    try {
      await exportGodot3DPackage({
        rig: st.rig,
        targetObject: target,
        keyframes,
        fps: fps3D,
        boundSlots: [],
        sculptParts: importedAssets.map((a) => ({ id: a.id, label: a.name, slot: a.slot })),
        glbBones: activeGlbAsset?.bones,
        frameRange: frameRange3D,
        extraClips: clips3D.filter((c) => c.keyframes.length >= 2),
        customSlots,
        includeFantasyCycles,
        morphTargets: morphEntries,
        toonMode,
        outlineEnabled: gameOutline,
        outlineWidth,
        outlineColor,
      });
      notify('Pacote Godot 4 exportado (.GLB + .JSON + KuroiModular3D.gd)!');
    } catch {
      notify('Erro ao exportar Pacote Godot 4.');
    }
  };

  const captureCleanPNG = (): string => {
    const st = threeRef.current;
    if (!st) return '';
    const prevGrid = st.grid.visible;
    const prevAxes = st.axes.visible;
    const prevCom = st.comGroup.visible;
    const prevGhost = st.ghostGroup.visible;
    const prevTrans = st.transform.getHelper().visible;
    const prevHandles = st.glbBoneHandlesGroup.visible;
    const prevGlbIk = st.glbIkHandle.visible;
    const prevIK = Object.values(st.ikHandles).map((m) => m.visible);
    const prevHelpers = importedAssets.map((a) => a.skeletonHelper?.visible ?? false);

    st.grid.visible = false;
    st.axes.visible = false;
    st.comGroup.visible = false;
    st.ghostGroup.visible = false;
    st.transform.getHelper().visible = false;
    st.glbBoneHandlesGroup.visible = false;
    st.glbIkHandle.visible = false;
    Object.values(st.ikHandles).forEach((m) => (m.visible = false));
    importedAssets.forEach((a) => {
      if (a.skeletonHelper) a.skeletonHelper.visible = false;
    });

    st.renderer.render(st.scene, st.camera);
    const dataUrl = st.renderer.domElement.toDataURL('image/png');

    st.grid.visible = prevGrid;
    st.axes.visible = prevAxes;
    st.comGroup.visible = prevCom;
    st.ghostGroup.visible = prevGhost;
    st.transform.getHelper().visible = prevTrans;
    st.glbBoneHandlesGroup.visible = prevHandles;
    st.glbIkHandle.visible = prevGlbIk;
    Object.values(st.ikHandles).forEach((m, i) => (m.visible = prevIK[i]));
    importedAssets.forEach((a, i) => {
      if (a.skeletonHelper) a.skeletonHelper.visible = prevHelpers[i];
    });
    st.renderer.render(st.scene, st.camera);
    return dataUrl;
  };

  const captureSequenceTo2D = () => {
    const st = threeRef.current;
    if (!st || !onCaptureSequenceTo2DLightbox) return;
    const savedFrame = currentFrame;
    const savedPose = capturePoseEntry();
    setPlaying3D(false);

    const fullMax = keyframes.length > 0 ? Math.max(...keyframes.map((k) => k.frame)) : 0;
    const minF = frameRange3D.enabled ? frameRange3D.start : keyframes[0]?.frame ?? 0;
    const maxF = frameRange3D.enabled
      ? Math.max(minF, frameRange3D.end)
      : Math.max(minF, fullMax);

    const rawIndices: number[] = [];
    if (keyframes.length === 0 && !frameRange3D.enabled) {
      rawIndices.push(currentFrame);
    } else {
      const span = maxF - minF + 1;
      const step = span > 36 ? Math.ceil(span / 36) : 1;
      for (let f = minF; f <= maxF; f += step) rawIndices.push(f);
      if (rawIndices[rawIndices.length - 1] !== maxF) rawIndices.push(maxF);
    }

    const outFrames: string[] = [];
    for (const f of rawIndices) {
      if (keyframes.length > 0) {
        evaluateInterpolatedPose3D(st.rig, activeGlbAsset, f, keyframes, ease3D);
      }
      const png = captureCleanPNG();
      if (png) outFrames.push(png);
    }

    if (savedPose && savedPose.kind === 'pose') {
      apply3DUndoEntry(savedPose);
    }
    setCurrentFrame(savedFrame);

    if (outFrames.length > 0) {
      const clipName = clips3D.find((c) => c.id === activeClip3DId)?.name || 'Sequência 3D';
      onCaptureSequenceTo2DLightbox(outFrames, clipName);
    }
  };

  useImperativeHandle(studioRef, () => ({
    loadSpriteFrom2D: (dataUrl: string) => spawnDrawn2DVFXFromUrls([dataUrl], 'Sprite 2D'),
    loadSequenceFrom2D: (frames: string[]) =>
      spawnDrawn2DVFXFromUrls(frames, `Sequência 2D (${frames.length}q)`),
    loadVFXFrom2D: (frames: string[], name?: string) =>
      spawnDrawn2DVFXFromUrls(frames, name || 'VFX Desenhado 2D'),
    loadReferenceSequenceFrom2D: (frames: string[], name = 'Animação 2D') => {
      if (frames.length === 0) return;
      setRefOverlay((prev) => ({
        ...prev,
        src: frames[0],
        frames,
        syncWithTimeline: true,
        name,
        visible: true,
      }));
      setMode('look');
      notify(`Referência "${name}" (${frames.length} quadros) carregada e sincronizada com a Timeline 3D!`);
    },
    exportProjectData: () => {
      const st = threeRef.current;
      return {
        version: '3.1',
        rigArchetype,
        prop: propType,
        clips3D,
        activeClip3DId,
        keyframes,
        fps3D,
        playbackSpeed,
        pingPong3D,
        ease3D,
        frameRange3D,
        onion3DEnabled,
        onionPrevCount,
        onionNextCount,
        toonMode,
        toonSteps,
        gameOutline,
        outlineWidth,
        outlineColor,
        gameTexture,
        mangaLight,
        showCoM,
        bodyStyle,
        showMannequinMesh,
        preserveBlenderScale,
        customSlots,
        includeFantasyCycles,
        faceExpr3D,
        morphValues,
        audio3dUrl,
        refOverlay,
        floatingRefs,
        importedAssets: importedAssets.map((a) => ({
          id: a.id,
          name: a.name,
          slot: a.slot,
          visible: a.visible,
          scaleMult: a.scaleMult,
          baseScale: a.baseScale,
          position: [a.object.position.x, a.object.position.y, a.object.position.z],
          rotation: [a.object.rotation.x, a.object.rotation.y, a.object.rotation.z],
          scale: [a.object.scale.x, a.object.scale.y, a.object.scale.z],
          rawGlbBase64: a.rawGlbBase64,
        })),
        vfxItems: vfxItems.map((v) => ({
          kind: v.kind,
          name: v.name,
          geometry2DMode: v.geometry2DMode,
          motionBehavior: v.motionBehavior,
          dropHeight: v.dropHeight,
          particleBurst: v.particleBurst,
          impactColor: v.impactColor,
          color: v.color,
          emissiveColor: v.emissiveColor,
          emissiveIntensity: v.emissiveIntensity,
          opacity: v.opacity,
          speed: v.speed,
          scale: v.scale,
          boneId: v.boneId,
          flipbookFps: v.flipbookFps,
          framesDataUrls: v.framesDataUrls,
          rawGlbBase64: v.rawGlbBase64,
          position: [v.root.position.x, v.root.position.y, v.root.position.z],
          rotation: [v.root.rotation.x, v.root.rotation.y, v.root.rotation.z],
        })),
        customBones: st
          ? st.rig.jointList
              .filter((j) => j.isCustom)
              .map((j) => ({ id: j.id, label: j.label, parentId: j.parentId || 'chest' }))
          : [],
      };
    },
    importProjectData: async (data: any) => {
      const st = threeRef.current;
      if (!data || !st) return;
      st.transform.detach();
      importedAssetsRef.current.forEach((a) => {
        st.importedGroup.remove(a.object);
        if (a.skeletonHelper) {
          st.importedGroup.remove(a.skeletonHelper);
          a.skeletonHelper.dispose();
        }
      });
      vfxItemsRef.current.forEach((v) => disposeVFX3DItem(v));
      setVfxItems([]);

      const nextArch: RigArchetypeId = data.rigArchetype || 'humanoid';
      if (st.rig.archetype !== nextArch) {
        st.rigGroup.remove(st.rig.root);
        st.rig = createArticulated3DRig(nextArch);
        st.rigGroup.add(st.rig.root);
        setRigArchetype(nextArch);
      }

      if (data.prop) setPropType(data.prop);
      if (data.fps3D) setFps3D(data.fps3D);
      if (data.playbackSpeed) setPlaybackSpeed(data.playbackSpeed);
      if (typeof data.pingPong3D === 'boolean') setPingPong3D(data.pingPong3D);
      if (data.ease3D) setEase3D(data.ease3D);
      if (data.frameRange3D) setFrameRange3D(data.frameRange3D);
      if (typeof data.onion3DEnabled === 'boolean') setOnion3DEnabled(data.onion3DEnabled);
      if (typeof data.onionPrevCount === 'number') setOnionPrevCount(data.onionPrevCount);
      if (typeof data.onionNextCount === 'number') setOnionNextCount(data.onionNextCount);
      if (typeof data.toonMode === 'boolean') setToonMode(data.toonMode);
      if (data.toonSteps) setToonSteps(data.toonSteps);
      if (typeof data.gameOutline === 'boolean') setGameOutline(data.gameOutline);
      if (data.outlineWidth) setOutlineWidth(data.outlineWidth);
      if (data.outlineColor) setOutlineColor(data.outlineColor);
      if (data.gameTexture) setGameTexture(data.gameTexture);
      if (typeof data.mangaLight === 'boolean') setMangaLight(data.mangaLight);
      if (typeof data.showCoM === 'boolean') setShowCoM(data.showCoM);
      if (data.bodyStyle) setBodyStyle(data.bodyStyle);
      if (typeof data.showMannequinMesh === 'boolean') setShowMannequinMesh(data.showMannequinMesh);
      if (typeof data.preserveBlenderScale === 'boolean') setPreserveBlenderScale(data.preserveBlenderScale);
      if (Array.isArray(data.customSlots)) setCustomSlots(data.customSlots);
      if (typeof data.includeFantasyCycles === 'boolean') setIncludeFantasyCycles(data.includeFantasyCycles);
      if (data.faceExpr3D) {
        setFaceExpr3D(data.faceExpr3D);
        setRig3DFaceExpression(st.rig, data.faceExpr3D);
      }
      if (data.audio3dUrl !== undefined) setAudio3dUrl(data.audio3dUrl || null);
      if (data.refOverlay) setRefOverlay(data.refOverlay);
      if (Array.isArray(data.floatingRefs)) setFloatingRefs(data.floatingRefs);

      const loader = new GLTFLoader();
      const restoredAssets: ImportedAssetItem[] = [];
      if (Array.isArray(data.importedAssets)) {
        for (const sa of data.importedAssets) {
          if (!sa.rawGlbBase64) continue;
          try {
            const buf = base64ToArrayBuffer(sa.rawGlbBase64);
            const gltf = await new Promise<any>((res, rej) => loader.parse(buf, '', res, rej));
            const obj: THREE.Object3D = gltf.scene;
            const rigInfo = inspectGLBRigs(obj);
            const bonesFound: { name: string; bone: THREE.Bone }[] = [];
            obj.traverse((o: any) => {
              if (o.isMesh) {
                o.castShadow = rigInfo.vertexCount <= 80000;
                o.receiveShadow = true;
                o.userData.modularSlot = sa.slot;
                o.userData.partLabel = sa.name;
              }
              if (o.isBone) bonesFound.push({ name: o.name || `Osso_${bonesFound.length + 1}`, bone: o });
            });
            if (Array.isArray(sa.position)) obj.position.set(sa.position[0], sa.position[1], sa.position[2]);
            if (Array.isArray(sa.rotation)) obj.rotation.set(sa.rotation[0], sa.rotation[1], sa.rotation[2]);
            if (Array.isArray(sa.scale)) obj.scale.set(sa.scale[0], sa.scale[1], sa.scale[2]);
            obj.visible = sa.visible !== false;
            st.importedGroup.add(obj);
            const helper = bonesFound.length > 0 ? new THREE.SkeletonHelper(obj) : null;
            if (helper) {
              helper.userData.isRigGizmo = true;
              st.importedGroup.add(helper);
            }
            const clips = gltf.animations || [];
            const mixer = clips.length > 0 ? new THREE.AnimationMixer(obj) : null;
            if (mixer && clips[0]) mixer.clipAction(clips[0]).play();
            const box = new THREE.Box3().setFromObject(obj);
            const { boneGroups, boneLabels } = buildGLBSpatialBoneMeta(bonesFound, obj);
            restoredAssets.push({
              id: sa.id || `imp_${Date.now()}`,
              name: sa.name,
              slot: sa.slot || 'torso',
              visible: sa.visible !== false,
              scaleMult: sa.scaleMult ?? 1,
              baseScale: sa.baseScale ?? 1,
              boxMinY: box.min.y,
              center: box.getCenter(new THREE.Vector3()),
              object: obj,
              bones: bonesFound,
              boneGroups,
              boneLabels,
              clips,
              mixer,
              skeletonHelper: helper,
              restPose: buildGLBRestPose(bonesFound),
              rawGlbBase64: sa.rawGlbBase64,
              vertexCount: rigInfo.vertexCount,
              triangleCount: rigInfo.triangleCount,
            });
          } catch {
            // skip invalid GLB
          }
        }
      }
      setImportedAssets(restoredAssets);
      setSelectedAssetId(restoredAssets[0]?.id || null);
      if (restoredAssets[0]?.bones.length) {
        setSelectedGlbBoneName(pickBestInitialGLBBone(restoredAssets[0].bones));
      }

      if (Array.isArray(data.vfxItems)) {
        const restoredVfx: VFX3DItem[] = [];
        for (const sv of data.vfxItems) {
          let item: VFX3DItem | null = null;
          const vfxOpts = {
            name: sv.name,
            color: sv.color,
            emissiveColor: sv.emissiveColor,
            emissiveIntensity: sv.emissiveIntensity,
            opacity: sv.opacity,
            speed: sv.speed,
            scale: sv.scale,
            geometry2DMode: sv.geometry2DMode,
            motionBehavior: sv.motionBehavior,
            dropHeight: sv.dropHeight,
            particleBurst: sv.particleBurst,
            impactColor: sv.impactColor,
            flipbookFps: sv.flipbookFps,
            boneId: sv.boneId || '',
          };
          if (sv.kind === 'drawn_2d' && Array.isArray(sv.framesDataUrls) && sv.framesDataUrls.length > 0) {
            item = await createDrawn2DVFX(sv.framesDataUrls, vfxOpts);
          } else if (sv.kind === 'glb_vfx' && sv.rawGlbBase64) {
            try {
              const buf = base64ToArrayBuffer(sv.rawGlbBase64);
              const gltf = await new Promise<any>((res, rej) => loader.parse(buf, '', res, rej));
              item = createGLBVFXFromObject(gltf.scene, sv.name, vfxOpts, sv.rawGlbBase64);
            } catch {
              item = null;
            }
          } else if (sv.kind !== 'drawn_2d' && sv.kind !== 'glb_vfx') {
            item = createProceduralAnimeVFX(sv.kind, vfxOpts);
          }
          if (!item) continue;
          if (Array.isArray(sv.position)) item.root.position.set(sv.position[0], sv.position[1], sv.position[2]);
          if (Array.isArray(sv.rotation)) item.root.rotation.set(sv.rotation[0], sv.rotation[1], sv.rotation[2]);
          const parentGlbBone = sv.boneId
            ? restoredAssets.flatMap((a) => a.bones).find((b) => b.name === sv.boneId)?.bone
            : null;
          const parentPivot = parentGlbBone || (sv.boneId ? st.rig.joints[sv.boneId]?.pivot : null);
          if (parentPivot) parentPivot.add(item.root);
          else st.vfxGroup.add(item.root);
          restoredVfx.push(item);
        }
        setVfxItems(restoredVfx);
        setSelectedVfxId(restoredVfx[0]?.id || null);
      }

      refreshMorphTargetsList();
      if (data.morphValues) {
        setMorphValues(data.morphValues);
        applyMorphTargetValues(collectMorphTargets(st.importedGroup), data.morphValues);
      }
      if (Array.isArray(data.clips3D) && data.clips3D.length > 0) {
        const list = data.clips3D as Anim3DClip[];
        const activeClip = list.find((c) => c.id === data.activeClip3DId) || list[0];
        setClips3D(list);
        setActiveClip3DId(activeClip.id);
        setKeyframes(activeClip.keyframes || []);
        setFps3D(activeClip.fps || 12);
        setPlaybackSpeed(activeClip.playbackSpeed || 1);
        setPingPong3D(Boolean(activeClip.pingPong));
        setEase3D(activeClip.ease || 'easeInOut');
        setFrameRange3D(activeClip.frameRange || { enabled: false, start: 0, end: 12 });
        if (activeClip.keyframes.length > 0) {
          applyRigPoseFromKeyframe(activeClip.keyframes[0].frame, activeClip.keyframes);
        }
      } else if (Array.isArray(data.keyframes)) {
        setKeyframes(data.keyframes);
        if (data.keyframes.length > 0) applyRigPoseFromKeyframe(0, data.keyframes);
      }
    },
  }));

  // Context-aware keyboard shortcuts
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
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) handle3DRedo();
        else handle3DUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        handle3DRedo();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nf = Math.min(120, currentFrame + 1);
        setCurrentFrame(nf);
        if (keyframes.length > 0) applyRigPoseFromKeyframe(nf, keyframes);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const pf = Math.max(0, currentFrame - 1);
        setCurrentFrame(pf);
        if (keyframes.length > 0) applyRigPoseFromKeyframe(pf, keyframes);
        return;
      }
      if (k === ' ' && keyframes.length >= 2) {
        e.preventDefault();
        setPlaying3D((p) => !p);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        setMode((m) => (m === 'rig' ? 'assemble' : 'rig'));
        return;
      }
      if (k === 'h') {
        setShowGizmos((s) => !s);
        return;
      }
      if (k === 'f' || e.key === '.') {
        frameSceneBounds(false);
        return;
      }
      if (k === '1') {
        goToCameraView(e.ctrlKey || e.metaKey || e.shiftKey ? 'back' : 'front');
        return;
      }
      if (k === '3') {
        goToCameraView('side');
        return;
      }
      if (k === '7') {
        goToCameraView('top');
        return;
      }
      if (k === '0') {
        goToCameraView('diag');
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && mode === 'rig') {
        const exists = keyframes.some((kf) => kf.frame === currentFrame);
        if (exists) {
          e.preventDefault();
          setKeyframes((prev) => prev.filter((kf) => kf.frame !== currentFrame));
          notify(`Pose removida do quadro ${currentFrame}`);
        }
        return;
      }
      if (e.shiftKey && k === 'd' && mode === 'rig') {
        e.preventDefault();
        const nf = Math.min(120, currentFrame + 4);
        setCurrentFrame(nf);
        insert3DKeyframe(nf);
        return;
      }
      if (mode === 'assemble') {
        if (k === 'g') setAssetTransformMode('translate');
        else if (k === 'r') setAssetTransformMode('rotate');
        else if (k === 's') setAssetTransformMode('scale');
        return;
      }
      if (mode === 'vfx') {
        if (k === 'g') setVfxTransformMode('translate');
        else if (k === 'r') setVfxTransformMode('rotate');
        else if (k === 's') setVfxTransformMode('scale');
        return;
      }
      if (mode === 'rig') {
        if (k === 'i') insert3DKeyframe();
        else if (k === 'g') {
          if (activeGlbAsset) changeGlbTransformModeSafe('ik');
          else setRigControlMode('ik');
        } else if (k === 'r') {
          if (activeGlbAsset) changeGlbTransformModeSafe('rotate');
          else setRigControlMode('fk');
        } else if (k === 's') {
          setGizmoSpace((s) => {
            const nxt = s === 'local' ? 'global' : 'local';
            notify(`Eixo ${nxt === 'local' ? 'Local' : 'Global'} (S)`);
            return nxt;
          });
        } else if (k === 'm' && threeRef.current) {
          pushPoseUndoSnapshot();
          if (glbPlayingRef.current) setGlbPlaying(false);
          mirrorActivePose3D(threeRef.current.rig, activeGlbAsset);
          (['handL', 'handR', 'footL', 'footR'] as const).forEach((ik) => {
            threeRef.current!.ikHandles[ik].position.copy(threeRef.current!.rig.ikTargets[ik]);
          });
          setJointTick((t) => t + 1);
          notify('Pose espelhada (E↔D)!');
        } else if (k === 'a' && threeRef.current) {
          pushPoseUndoSnapshot();
          if (glbPlayingRef.current) setGlbPlaying(false);
          if (activeGlbAsset) restoreGLBRestPose(activeGlbAsset);
          else {
            applyPosePreset3D(threeRef.current.rig, 'neutral');
            (['handL', 'handR', 'footL', 'footR'] as const).forEach((ik) => {
              threeRef.current!.ikHandles[ik].position.copy(threeRef.current!.rig.ikTargets[ik]);
            });
          }
          setJointTick((t) => t + 1);
          notify('Pose zerada!');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    active,
    mode,
    keyframes,
    currentFrame,
    activeGlbAsset,
    goToCameraView,
    frameSceneBounds,
    insert3DKeyframe,
    applyRigPoseFromKeyframe,
    handle3DUndo,
    handle3DRedo,
    pushPoseUndoSnapshot,
    notify,
  ]);

  const maxTimelineFrame = Math.max(24, ...keyframes.map((k) => k.frame), currentFrame, frameRange3D.end);
  const attachableBonesList: { id: string; label: string }[] = activeGlbAsset
    ? activeGlbAsset.bones.map((b) => ({ id: b.name, label: b.name }))
    : (threeRef.current?.rig.jointList || []).map((j) => ({ id: j.id, label: j.label }));

  const activeRefDisplaySrc =
    refOverlay.syncWithTimeline && refOverlay.frames.length > 0
      ? refOverlay.frames[Math.min(refOverlay.frames.length - 1, Math.max(0, currentFrame))]
      : refOverlay.src;

  const inspectorPanel = (
    <div className="flex h-full flex-col overflow-y-auto p-3.5 space-y-3">
      {/* 4 Clean Focused Pipeline Tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#12141a] p-1">
        {([
          ['assemble', '1. Modelo .GLB'],
          ['rig', '2. Posar & Animar'],
          ['look', '3. Visual & Ref.'],
          ['vfx', '4. VFX & Godot'],
        ] as [ViewerMode, string][]).map(([mId, lbl]) => (
          <button
            key={mId}
            onClick={() => setMode(mId)}
            className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
              mode === mId ? 'bg-[#4f8ff7] text-white' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {mode === 'assemble' && (
        <AssemblePanel
          importedAssets={importedAssets}
          selectedAssetId={selectedAssetId}
          onSelectAsset={(id) => {
            setSelectedAssetId(id);
            const found = importedAssets.find((a) => a.id === id);
            if (found?.bones[0]) setSelectedGlbBoneName(found.bones[0].name);
          }}
          assetTransformMode={assetTransformMode}
          onChangeTransformMode={setAssetTransformMode}
          preserveBlenderScale={preserveBlenderScale}
          onTogglePreserveBlenderScale={setPreserveBlenderScale}
          showMannequinMesh={showMannequinMesh}
          onToggleMannequinMesh={() => setShowMannequinMesh((v) => !v)}
          showGlbSkeleton={showGlbSkeleton}
          onToggleGlbSkeleton={() => setShowGlbSkeleton((v) => !v)}
          customSlots={customSlots}
          onImportGLBClick={() => glbInputRef.current?.click()}
          onToggleAssetVisible={(id) =>
            setImportedAssets((prev) =>
              prev.map((a) => {
                if (a.id !== id) return a;
                a.object.visible = !a.visible;
                return { ...a, visible: !a.visible };
              })
            )
          }
          onUpdateAssetSlot={(id, slot) =>
            setImportedAssets((prev) => prev.map((a) => (a.id === id ? { ...a, slot } : a)))
          }
          onUpdateAssetScaleMult={(id, mult) =>
            setImportedAssets((prev) =>
              prev.map((a) => {
                if (a.id !== id) return a;
                a.object.scale.setScalar(a.baseScale * mult);
                return { ...a, scaleMult: mult };
              })
            )
          }
          onResetAssetTransform={(id) => {
            const found = importedAssets.find((a) => a.id === id);
            if (!found) return;
            found.object.position.set(0, 0, 0);
            found.object.rotation.set(0, 0, 0);
            found.object.scale.setScalar(found.baseScale);
            setImportedAssets((prev) => prev.map((a) => (a.id === id ? { ...a, scaleMult: 1 } : a)));
          }}
          onRemoveAsset={removeImportedAsset}
          onClearAllAssets={clearAllImportedAssets}
          onFrameScene={() => frameSceneBounds(false)}
        />
      )}

      {mode === 'rig' && (
        <PoseAndBonesPanel
          activeGlbAsset={activeGlbAsset}
          selectedGlbBoneName={selectedGlbBoneName}
          onSelectGlbBone={(bn) => {
            setSelectedAttachmentId(null);
            setSelectedGlbBoneName(bn);
            if (activeGlbAsset) {
              const idx = activeGlbAsset.bones.findIndex((b) => b.name === bn);
              if (!isGLBRootOrPelvisBone(bn, idx) && glbTransformMode === 'translate') {
                setGlbTransformMode('ik');
              }
            }
          }}
          showAllGlbBones={showAllGlbBones}
          onToggleShowAllGlbBones={setShowAllGlbBones}
          jointTick={jointTick}
          glbPlaying={glbPlaying}
          onToggleGlbPlaying={() => setGlbPlaying((p) => !p)}
          activeClipIdx={activeClipIdx}
          onSelectGlbClip={(idx) => {
            if (!activeGlbAsset?.mixer || !activeGlbAsset.clips[idx]) return;
            activeGlbAsset.mixer.stopAllAction();
            activeGlbAsset.mixer.clipAction(activeGlbAsset.clips[idx]).play();
            setActiveClipIdx(idx);
            setGlbPlaying(true);
          }}
          gizmoSpace={gizmoSpace}
          onChangeGizmoSpace={setGizmoSpace}
          glbTransformMode={glbTransformMode}
          onChangeGlbTransformMode={changeGlbTransformModeSafe}
          anatomicalLimits={anatomicalLimits}
          onToggleAnatomicalLimits={setAnatomicalLimits}
          onRotateSelectedBoneAxis={(axis, deg) => {
            const st = threeRef.current;
            if (!st) return;
            if (glbPlayingRef.current) {
              glbPlayingRef.current = false;
              setGlbPlaying(false);
            }
            if (activeGlbAsset) {
              setGLBBoneRelativeEulerAxis(
                activeGlbAsset,
                selectedGlbBoneName,
                axis,
                deg,
                anatomicalLimits
              );
            } else {
              const j = st.rig.joints[selectedJointId];
              if (!j) return;
              const rad = THREE.MathUtils.degToRad(deg);
              j.pivot.rotation[axis] = rad;
              if (anatomicalLimits) clampBoneAnatomicalRotation(j.id, j.pivot.rotation);
              syncIKTargetsFromRig(st.rig);
              (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
                st.ikHandles[k].position.copy(st.rig.ikTargets[k]);
              });
            }
            setJointTick((t) => t + 1);
          }}
          onResetSelectedBone={() => {
            const st = threeRef.current;
            if (!st) return;
            pushPoseUndoSnapshot();
            if (glbPlaying) setGlbPlaying(false);
            if (activeGlbAsset) {
              const b = activeGlbAsset.bones.find((x) => x.name === selectedGlbBoneName) || activeGlbAsset.bones[0];
              if (!b) return;
              const r = activeGlbAsset.restPose[b.name];
              if (r) {
                b.bone.position.set(...r.pos);
                b.bone.quaternion.set(...r.quat);
              } else {
                b.bone.rotation.set(0, 0, 0);
              }
              activeGlbAsset.object.updateMatrixWorld(true);
            } else {
              const j = st.rig.joints[selectedJointId];
              if (j) j.pivot.rotation.set(...j.defaultEuler);
              syncIKTargetsFromRig(st.rig);
            }
            setJointTick((t) => t + 1);
          }}
          onResetAllPose={() => {
            const st = threeRef.current;
            if (!st) return;
            pushPoseUndoSnapshot();
            if (glbPlaying) setGlbPlaying(false);
            if (activeGlbAsset) restoreGLBRestPose(activeGlbAsset);
            else {
              applyPosePreset3D(st.rig, 'neutral');
              (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
                st.ikHandles[k].position.copy(st.rig.ikTargets[k]);
              });
            }
            setSpineArcPitch(0);
            setSpineArcTwist(0);
            setFingerCurl(0);
            setJointTick((t) => t + 1);
            notify('Pose completa restaurada!');
          }}
          onMirrorPose={() => {
            const st = threeRef.current;
            if (!st) return;
            pushPoseUndoSnapshot();
            if (glbPlaying) setGlbPlaying(false);
            mirrorActivePose3D(st.rig, activeGlbAsset);
            (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
              st.ikHandles[k].position.copy(st.rig.ikTargets[k]);
            });
            setJointTick((t) => t + 1);
            notify('Pose espelhada (Esq ↔ Dir)!');
          }}
          spineArcPitch={spineArcPitch}
          spineArcTwist={spineArcTwist}
          onApplySpineArc={(p, tw) => {
            const st = threeRef.current;
            if (!st) return;
            if (glbPlaying) setGlbPlaying(false);
            setSpineArcPitch(p);
            setSpineArcTwist(tw);
            applySpineNeckArc3D(st.rig, activeGlbAsset, p, tw, anatomicalLimits);
            setJointTick((t) => t + 1);
          }}
          fingerSide={fingerSide}
          onChangeFingerSide={setFingerSide}
          fingerCurl={fingerCurl}
          onApplyFingerPreset={(val: HandPresetId | number) => {
            if (!activeGlbAsset) {
              notify('Importe um personagem .GLB com ossos de dedos para usar os presets de mão.');
              return;
            }
            if (glbPlaying) setGlbPlaying(false);
            pushPoseUndoSnapshot();
            const c = applyFingerCurlOrPreset3D(activeGlbAsset, fingerSide, val, anatomicalLimits);
            setFingerCurl(c);
            setJointTick((t) => t + 1);
          }}
          rig={threeRef.current?.rig}
          rigArchetype={rigArchetype}
          onSwitchArchetype={(nextArch) => {
            const st = threeRef.current;
            if (!st || st.rig.archetype === nextArch) return;
            st.transform.detach();
            st.rigGroup.remove(st.rig.root);
            st.rig = createArticulated3DRig(nextArch);
            st.rigGroup.add(st.rig.root);
            (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
              st.ikHandles[k].position.copy(st.rig.ikTargets[k]);
            });
            setRigArchetype(nextArch);
            setJointTick((t) => t + 1);
          }}
          rigControlMode={rigControlMode}
          onChangeRigControlMode={setRigControlMode}
          selectedJointId={selectedJointId}
          onSelectJointId={setSelectedJointId}
          selectedIKKey={selectedIKKey}
          onSelectIKKey={setSelectedIKKey}
          bodyStyle={bodyStyle}
          onChangeBodyStyle={(bs) => {
            const st = threeRef.current;
            if (!st) return;
            setBodyStyle(bs);
            applyRig3DBodyStyle(st.rig, bs);
          }}
          showMannequinMesh={showMannequinMesh}
          onToggleMannequinMesh={() => setShowMannequinMesh((v) => !v)}
          lockFeetOnGround={lockFeetOnGround}
          onToggleLockFeet={() => {
            const st = threeRef.current;
            if (!st) return;
            const next = !lockFeetOnGround;
            if (next) {
              syncIKTargetsFromRig(st.rig);
              pinFootTargetsRef.current.L.copy(st.rig.ikTargets.footL);
              pinFootTargetsRef.current.R.copy(st.rig.ikTargets.footR);
            }
            setLockFeetOnGround(next);
          }}
          onGroundFeet={() => {
            const st = threeRef.current;
            if (!st) return;
            pushPoseUndoSnapshot();
            groundRig3DFeet(st.rig);
            (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
              st.ikHandles[k].position.copy(st.rig.ikTargets[k]);
            });
            setJointTick((t) => t + 1);
          }}
          showCoM={showCoM}
          onToggleCoM={() => setShowCoM((v) => !v)}
          onApplyPosePreset={(p) => {
            const st = threeRef.current;
            if (!st) return;
            pushPoseUndoSnapshot();
            applyPosePreset3D(st.rig, p);
            (['handL', 'handR', 'footL', 'footR'] as const).forEach((k) => {
              st.ikHandles[k].position.copy(st.rig.ikTargets[k]);
            });
            setJointTick((t) => t + 1);
          }}
          selectedCyclePreset={selectedCyclePreset}
          onChangeCyclePreset={setSelectedCyclePreset}
          onApplyCyclePreset={() => {
            const st = threeRef.current;
            if (!st) return;
            const gen = generate3DAnimPreset(st.rig, selectedCyclePreset, ease3D);
            setKeyframes(gen);
            setCurrentFrame(0);
            applyRigPoseFromKeyframe(0, gen);
            notify(`Ciclo 3D (${selectedCyclePreset}) gerado!`);
          }}
          faceExpr3D={faceExpr3D}
          onChangeFaceExpr={(ex) => {
            const st = threeRef.current;
            if (!st) return;
            setFaceExpr3D(ex);
            setRig3DFaceExpression(st.rig, ex);
          }}
          morphEntries={morphEntries}
          morphValues={morphValues}
          onChangeMorphValue={(key, val) => {
            const next = { ...morphValues, [key]: val };
            setMorphValues(next);
            applyMorphTargetValues(morphEntries, next);
          }}
          attachments={attachments}
          selectedAttachmentId={selectedAttachmentId}
          onSelectAttachment={setSelectedAttachmentId}
          attachBoneId={attachBoneId}
          onChangeAttachBoneId={setAttachBoneId}
          onAddProceduralProp={addProceduralPropToBone}
          onPickGLBPropFile={() => glbBoneInputRef.current?.click()}
          onUpdateAttachmentScale={(id, sc) => {
            setAttachments((prev) =>
              prev.map((a) => {
                if (a.id !== id) return a;
                a.object.scale.setScalar(sc);
                return { ...a, scale: sc };
              })
            );
          }}
          onRemoveAttachment={(id) => {
            const found = attachments.find((a) => a.id === id);
            if (found?.object.parent) found.object.parent.remove(found.object);
            setAttachments((prev) => prev.filter((a) => a.id !== id));
            if (selectedAttachmentId === id) setSelectedAttachmentId(null);
          }}
          propType={propType}
          onChangePropType={setPropType}
        />
      )}

      {mode === 'look' && (
        <LookDevRefPanel
          toonMode={toonMode}
          onToggleToonMode={setToonMode}
          toonSteps={toonSteps}
          onChangeToonSteps={setToonSteps}
          gameOutline={gameOutline}
          onToggleGameOutline={setGameOutline}
          outlineWidth={outlineWidth}
          onChangeOutlineWidth={setOutlineWidth}
          outlineColor={outlineColor}
          onChangeOutlineColor={setOutlineColor}
          gameTexture={gameTexture}
          onChangeGameTexture={setGameTexture}
          mangaLight={mangaLight}
          onToggleMangaLight={setMangaLight}
          autoTurntable={autoTurntable}
          onToggleAutoTurntable={setAutoTurntable}
          camView={camView}
          onGoToCameraView={goToCameraView}
          fov={fov}
          onChangeFov={setFov}
          onFrameScene={() => frameSceneBounds(false)}
          refOverlay={refOverlay}
          onUpdateRefOverlay={setRefOverlay}
          onPickRefFile={() => refOverlayInputRef.current?.click()}
          onLoadRefUrl={(url) => {
            setRefOverlay((prev) => ({
              ...prev,
              src: url,
              frames: [],
              name: 'Referência da Net',
              visible: true,
              x: 0,
              y: 0,
              scale: 1,
            }));
            notify('Imagem de referência da internet carregada!');
          }}
          onPickFloatingRef={() => floatingRefInputRef.current?.click()}
          floatingRefCount={floatingRefs.length}
          showFloatingRefs={showFloatingRefs}
          onToggleShowFloatingRefs={setShowFloatingRefs}
        />
      )}

      {mode === 'vfx' && (
        <VfxAndExportPanel
          vfxItems={vfxItems}
          selectedVfxId={selectedVfxId}
          onSelectVfx={setSelectedVfxId}
          vfxTransformMode={vfxTransformMode}
          onChangeVfxTransformMode={setVfxTransformMode}
          attachableBones={attachableBonesList}
          onSpawnProceduralVFX={spawnProceduralVFX}
          onPickGLBVFX={() => glbVfxInputRef.current?.click()}
          onPick2DVFX={() => vfx2dInputRef.current?.click()}
          onReplayVFX={(v) => {
            triggerVFXReplay(v);
            setVfxTick((t) => t + 1);
          }}
          onTogglePlayVFX={(v) => {
            v.playing = !v.playing;
            setVfxTick((t) => t + 1);
          }}
          onUpdateVFXProp={(v, patch) => {
            Object.assign(v, patch);
            v.root.scale.setScalar(v.scale);
            syncVFXMaterialProps(v);
            setVfxTick((t) => t + 1);
          }}
          onRebuild2DGeo={(v, gm: VFX2DGeometryMode) => {
            rebuildVFX2DGeometry(v, gm);
            setVfxTick((t) => t + 1);
          }}
          onAttachVFXBone={attachVFXToBone}
          onDuplicateVFX={(id) => {
            const src = vfxItems.find((v) => v.id === id);
            if (src?.kind === 'drawn_2d' && src.framesDataUrls.length > 0) {
              spawnDrawn2DVFXFromUrls(src.framesDataUrls, `${src.name} (Cópia)`);
            } else if (src && src.kind !== 'drawn_2d' && src.kind !== 'glb_vfx') {
              spawnProceduralVFX(src.kind);
            }
          }}
          onRemoveVFX={(id) => {
            const found = vfxItems.find((v) => v.id === id);
            if (found) disposeVFX3DItem(found);
            setVfxItems((prev) => prev.filter((v) => v.id !== id));
            if (selectedVfxId === id) setSelectedVfxId(null);
          }}
          onExportGodotVFX={(v) => {
            void exportGodotVFX3DPackage(v);
            notify(`Prefab Godot 4 da skill "${v.name}" exportado!`);
          }}
          frameRange={frameRange3D}
          includeFantasyCycles={includeFantasyCycles}
          onToggleFantasyCycles={setIncludeFantasyCycles}
          hasGlbRigActive={Boolean(activeGlbAsset)}
          onExportGodot3DPackage={() => void handleExportGodot3DPackage()}
          onExportFormat={(fmt) => void handleExportFormat(fmt)}
          onSaveCleanRenderPNG={() => {
            const url = captureCleanPNG();
            if (!url) return;
            const a = document.createElement('a');
            a.href = url;
            a.download = 'kuroi_render_3d.png';
            a.click();
            notify('Render PNG limpo salvo!');
          }}
        />
      )}
    </div>
  );

  return (
    <div
      className="relative flex h-full w-full overflow-hidden bg-[#13161e]"
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        if (e.dataTransfer.files?.length) handleLoadGLBFiles(e.dataTransfer.files);
      }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={glbInputRef}
        type="file"
        multiple
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleLoadGLBFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={glbBoneInputRef}
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleAttachGLBToBone(f);
          e.target.value = '';
        }}
      />
      <input
        ref={vfx2dInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleLoadPNGsAsVFX(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={glbVfxInputRef}
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void spawnGLBVFXFromFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={audio3dInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            const reader = new FileReader();
            reader.onload = () => {
              setAudio3dUrl(String(reader.result));
              notify(`Áudio "${f.name}" carregado na Timeline 3D!`);
            };
            reader.readAsDataURL(f);
          }
          e.target.value = '';
        }}
      />
      <audio ref={audio3dElemRef} src={audio3dUrl || undefined} className="hidden" />
      <input
        ref={refOverlayInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result !== 'string') return;
              setRefOverlay((prev) => ({
                ...prev,
                src: reader.result as string,
                frames: [],
                name: f.name.replace(/\.[^.]+$/, ''),
                visible: true,
              }));
              notify(`Folha de referência "${f.name}" carregada!`);
            };
            reader.readAsDataURL(f);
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
          if (!e.target.files?.length) return;
          Array.from(e.target.files)
            .filter((f) => f.type.startsWith('image/'))
            .forEach((f, idx) => {
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result !== 'string') return;
                setFloatingRefs((prev) => [
                  ...prev,
                  {
                    id: `ref3d_${Date.now()}_${idx}`,
                    name: f.name.replace(/\.[^.]+$/, ''),
                    src: reader.result as string,
                    x: 24 + idx * 24,
                    y: 64 + idx * 20,
                    w: 220,
                    h: 240,
                    zoom: 1,
                    rot: 0,
                    flipped: false,
                    opacity: 0.94,
                  },
                ]);
              };
              reader.readAsDataURL(f);
            });
          setShowFloatingRefs(true);
          e.target.value = '';
        }}
      />

      {/* Full-Bleed 3D Viewport */}
      <div className="relative flex-1 min-w-0 h-full overflow-hidden bg-[#13161e]">
        {activeRefDisplaySrc && refOverlay.visible && refOverlay.mode === 'behind' && (
          <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden">
            <img
              src={activeRefDisplaySrc}
              alt={refOverlay.name || 'Referência 3D'}
              draggable={false}
              style={{
                opacity: refOverlay.opacity,
                transform: `translate(${refOverlay.x}px, ${refOverlay.y}px) scale(${
                  refOverlay.flipped ? -refOverlay.scale : refOverlay.scale
                }, ${refOverlay.scale})`,
              }}
              className="max-h-[90%] max-w-[90%] object-contain select-none"
            />
          </div>
        )}

        <div ref={mountRef} className="relative z-1 h-full w-full" style={{ touchAction: 'none' }} />

        {activeRefDisplaySrc && refOverlay.visible && (refOverlay.mode === 'front' || !refOverlay.locked) && (
          <div
            onPointerDown={(e) => {
              if (refOverlay.locked) return;
              e.stopPropagation();
              e.preventDefault();
              const sx = e.clientX;
              const sy = e.clientY;
              const ox = refOverlay.x;
              const oy = refOverlay.y;
              const onMove = (ev: PointerEvent) => {
                setRefOverlay((r) => ({ ...r, x: ox + (ev.clientX - sx), y: oy + (ev.clientY - sy) }));
              };
              const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
              };
              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
            }}
            onWheel={(e) => {
              if (refOverlay.locked) return;
              e.stopPropagation();
              setRefOverlay((r) => ({
                ...r,
                scale: Math.max(0.25, Math.min(3, Number((r.scale * (e.deltaY < 0 ? 1.07 : 0.93)).toFixed(2)))),
              }));
            }}
            className={`absolute inset-0 z-10 flex items-center justify-center overflow-hidden ${
              refOverlay.locked ? 'pointer-events-none' : 'pointer-events-auto cursor-move'
            }`}
          >
            {refOverlay.mode === 'front' && (
              <img
                src={activeRefDisplaySrc}
                alt={refOverlay.name || 'Referência 3D'}
                draggable={false}
                style={{
                  opacity: refOverlay.opacity,
                  transform: `translate(${refOverlay.x}px, ${refOverlay.y}px) scale(${
                    refOverlay.flipped ? -refOverlay.scale : refOverlay.scale
                  }, ${refOverlay.scale})`,
                }}
                className="max-h-[90%] max-w-[90%] object-contain select-none"
              />
            )}
          </div>
        )}

        {!zenMode && (
          <FloatingRefBoard
            items={floatingRefs}
            onChange={setFloatingRefs}
            onAddFiles={(fl) => {
              const dt = new DataTransfer();
              Array.from(fl).forEach((f) => dt.items.add(f));
              if (floatingRefInputRef.current) {
                floatingRefInputRef.current.files = dt.files;
                floatingRefInputRef.current.dispatchEvent(new Event('change', { bubbles: true }));
              }
            }}
            visible={showFloatingRefs}
          />
        )}

        {dragActive && (
          <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-[#38bdf8] bg-[#13161e]/90 text-sm font-medium text-[#38bdf8]">
            Solte arquivos .GLB / .glTF do Blender aqui
          </div>
        )}

        {/* Responsive Non-Overlapping Top Viewport HUD Stack */}
        <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex flex-col gap-1.5">
          {/* Row 1: Single-Row Clean Top Action Bar */}
          <div className="pointer-events-auto flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setZenMode((z) => !z)}
            className={`flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium ${
              zenMode
                ? 'border-[#38bdf8] bg-[#4f8ff7] text-white'
                : 'border-white/15 bg-[#181b23]/95 text-slate-200 hover:bg-[#232734]'
            }`}
            title="Ocultar / Mostrar interface"
          >
            {zenMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden xl:inline">{zenMode ? 'UI' : 'Limpo'}</span>
          </button>

          {!zenMode && (
            <>
              <div className="flex h-8 shrink-0 items-center overflow-hidden rounded-lg border border-white/15 bg-[#181b23]/95">
                <button
                  onClick={handle3DUndo}
                  disabled={undo3DCount === 0}
                  className="flex h-full items-center px-1.5 text-slate-200 hover:bg-[#232734] disabled:opacity-35"
                  title="Desfazer (Ctrl+Z)"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <div className="h-3.5 w-px bg-white/10" />
                <button
                  onClick={handle3DRedo}
                  disabled={redo3DCount === 0}
                  className="flex h-full items-center px-1.5 text-slate-200 hover:bg-[#232734] disabled:opacity-35"
                  title="Refazer (Ctrl+Y)"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                onClick={() => glbInputRef.current?.click()}
                className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-[#181b23]/95 px-2 text-[11px] font-medium text-white hover:border-[#4f8ff7]"
              >
                <FileUp className="h-3.5 w-3.5 text-[#38bdf8]" />
                <span>+ .GLB</span>
              </button>

              <div className="flex h-8 shrink-0 items-center overflow-hidden rounded-lg border border-white/15 bg-[#181b23]/95">
                <button
                  onClick={() => setShowGizmos((s) => !s)}
                  className={`flex h-full items-center gap-1 px-2 text-[11px] ${showGizmos ? 'text-white' : 'text-slate-400'}`}
                  title="Gizmos (H)"
                >
                  {showGizmos ? <Eye className="h-3.5 w-3.5 text-[#38bdf8]" /> : <EyeOff className="h-3.5 w-3.5" />}
                  <span className="hidden lg:inline">Gizmos</span>
                </button>
                <div className="h-3.5 w-px bg-white/10" />
                <button
                  onClick={() => setShowGlbSkeleton((v) => !v)}
                  className={`flex h-full items-center gap-1 px-2 text-[11px] ${
                    showGlbSkeleton ? 'bg-[#4f8ff7]/20 text-sky-200' : 'text-slate-300'
                  }`}
                  title="Mostrar/ocultar esqueleto de ossos"
                >
                  <Bone className="h-3.5 w-3.5 text-[#38bdf8]" />
                  <span className="hidden lg:inline">Ossos</span>
                </button>
                <div className="h-3.5 w-px bg-white/10" />
                <button
                  onClick={() => frameSceneBounds(false)}
                  className="flex h-full items-center gap-1 px-2 text-[11px] text-white hover:bg-[#232734]"
                  title="Enquadrar câmera (F)"
                >
                  <Focus className="h-3.5 w-3.5 text-[#38bdf8]" />
                  <span className="hidden xl:inline">Focar</span>
                </button>
              </div>

              <div className="flex h-8 shrink-0 items-center overflow-hidden rounded-lg border border-white/15 bg-[#181b23]/95">
                <button
                  onClick={() => setMode('look')}
                  className={`flex h-full items-center gap-1 px-2 text-[11px] ${
                    mode === 'look' || activeRefDisplaySrc ? 'bg-[#4f8ff7]/20 text-[#38bdf8]' : 'text-slate-200'
                  }`}
                  title="Folha de Referência 3D & Visual"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Ref.</span>
                </button>
                <div className="h-3.5 w-px bg-white/10" />
                <button
                  onClick={() => setMangaLight((m) => !m)}
                  className={`flex h-full items-center gap-1 px-2 text-[11px] ${
                    mangaLight ? 'bg-amber-500/20 text-amber-200' : 'text-slate-200'
                  }`}
                  title="Luz Mangá"
                >
                  <Contrast className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Luz</span>
                </button>
                <div className="h-3.5 w-px bg-white/10" />
                <button
                  onClick={() => setToonMode((t) => !t)}
                  className={`flex h-full items-center gap-1 px-2 text-[11px] ${
                    toonMode ? 'bg-[#4f8ff7]/25 text-white' : 'text-slate-200'
                  }`}
                  title="Cel-Shading / Toon"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#38bdf8]" />
                  <span className="hidden lg:inline">Toon</span>
                </button>
              </div>

              {/* Cross-Studio 3D -> 2D / Manga Bridge */}
              <div className="flex h-8 shrink-0 items-center overflow-hidden rounded-lg border border-[#38bdf8]/40 bg-[#181b23]/95 ml-auto">
                <button
                  onClick={() => onCaptureTo2DLightbox(captureCleanPNG())}
                  className="flex h-full items-center gap-1 px-2 text-[11px] font-medium text-white hover:bg-[#232734]"
                  title="Enviar pose atual limpa para Mesa de Luz do 2D"
                >
                  <Camera className="h-3.5 w-3.5 text-[#38bdf8]" />
                  <span className="hidden sm:inline">Pose → 2D</span>
                </button>
                {onCaptureSequenceTo2DLightbox && (
                  <>
                    <div className="h-3.5 w-px bg-white/10" />
                    <button
                      onClick={captureSequenceTo2D}
                      className="flex h-full items-center gap-1 px-2 text-[11px] font-medium text-sky-200 hover:bg-[#4f8ff7]/25"
                      title="Enviar toda a animação 3D (ou Trecho) quadro a quadro para a Mesa de Luz do 2D"
                    >
                      <Film className="h-3.5 w-3.5 text-[#38bdf8]" />
                      <span className="hidden md:inline">Seq. 3D → 2D</span>
                    </button>
                  </>
                )}
                <div className="h-3.5 w-px bg-white/10" />
                <button
                  onClick={() => onCaptureTo2DLayer(captureCleanPNG())}
                  className="flex h-full items-center gap-1 px-2 text-[11px] text-emerald-200 hover:bg-[#232734]"
                  title="Inserir na camada ativa do 2D"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Camada</span>
                </button>
                <div className="h-3.5 w-px bg-white/10" />
                <div className="flex h-full items-center bg-[#4f8ff7]/20">
                  <select
                    value={targetMangaPanel === 'background' ? 'bg' : String(targetMangaPanel)}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTargetMangaPanel(v === 'bg' ? 'background' : Number(v));
                    }}
                    className="h-full bg-transparent pl-1.5 pr-0.5 text-[10px] font-semibold text-sky-100 outline-none cursor-pointer"
                    title="Escolha em qual Quadro da folha de Mangá a pose será inserida"
                  >
                    {(mangaPanels.length > 0
                      ? mangaPanels
                      : [
                          { id: '0', index: 0, hasArt: false },
                          { id: '1', index: 1, hasArt: false },
                          { id: '2', index: 2, hasArt: false },
                          { id: '3', index: 3, hasArt: false },
                        ]
                    ).map((pn) => (
                      <option key={pn.id} value={String(pn.index)} className="bg-[#12141a] text-white">
                        Q{pn.index + 1}
                        {pn.hasArt ? ' ✓' : ''}
                      </option>
                    ))}
                    <option value="bg" className="bg-[#12141a] text-white">
                      Fundo
                    </option>
                  </select>
                  <button
                    onClick={() => onCaptureToManga(captureCleanPNG(), targetMangaPanel)}
                    className="flex h-full items-center gap-1 bg-[#4f8ff7] px-2 text-[11px] font-medium text-white hover:bg-[#3b7be3]"
                    title="Enviar pose atual direto para o Quadro escolhido no Mangá"
                  >
                    <Send className="h-3 w-3" />
                    <span>Mangá</span>
                  </button>
                </div>
              </div>

              <button
                onClick={() => setDrawerOpen((o) => !o)}
                className="flex lg:hidden h-8 shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-[#181b23]/95 px-2 text-xs text-white"
              >
                <Sliders className="h-3.5 w-3.5 text-[#4f8ff7]" />
                <span>Painel</span>
              </button>
            </>
          )}
          </div>

          {/* Row 2: Pose HUD (Left) + Camera Preset Strip (Right), never colliding on mobile */}
          {!zenMode && (
            <div className="flex flex-wrap items-start justify-between gap-1.5">
              {mode === 'rig' ? (
                <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border border-white/15 bg-[#181b23]/95 p-1 shadow-xl">
                  {activeGlbAsset ? (
                    <>
                      <span className="hidden sm:inline shrink-0 max-w-[140px] truncate rounded bg-[#12141a] px-2 py-1 text-[10px] font-medium text-sky-300 border border-white/10">
                        {activeGlbAsset.boneLabels?.[selectedGlbBoneName] || selectedGlbBoneName || 'Osso'}
                      </span>
                      <button
                        onClick={() => changeGlbTransformModeSafe('rotate')}
                        className={`flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold whitespace-nowrap ${
                          glbTransformMode === 'rotate'
                            ? 'bg-[#4f8ff7] text-white'
                            : 'bg-[#232734] text-slate-200 hover:text-white'
                        }`}
                        title="Girar junta selecionada (R)"
                      >
                        <RotateCw className="h-3.5 w-3.5" /> Girar (R)
                      </button>
                      <button
                        onClick={() => changeGlbTransformModeSafe('ik')}
                        className={`flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold whitespace-nowrap ${
                          glbTransformMode === 'ik'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-[#232734] text-amber-200 hover:bg-amber-500/20'
                        }`}
                        title="Puxar membro em IK sem esticar nem descolar (G)"
                      >
                        <Crosshair className="h-3.5 w-3.5" /> Puxar IK (G)
                      </button>
                      <button
                        onClick={() => changeGlbTransformModeSafe('translate')}
                        className={`flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-medium whitespace-nowrap ${
                          glbTransformMode === 'translate'
                            ? 'bg-emerald-500 text-slate-950 font-semibold'
                            : 'bg-[#232734] text-slate-200 hover:text-white'
                        }`}
                        title="Mover corpo inteiro pela raiz/quadril"
                      >
                        <Move className="h-3.5 w-3.5" /> Mover Raiz
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => setRigControlMode('ik')}
                        className={`flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold whitespace-nowrap ${
                          rigControlMode === 'ik' ? 'bg-amber-500 text-slate-950' : 'bg-[#232734] text-slate-200'
                        }`}
                      >
                        <Crosshair className="h-3.5 w-3.5" /> Puxar IK (G)
                      </button>
                      <button
                        onClick={() => setRigControlMode('fk')}
                        className={`flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold whitespace-nowrap ${
                          rigControlMode === 'fk' ? 'bg-[#4f8ff7] text-white' : 'bg-[#232734] text-slate-200'
                        }`}
                      >
                        <RotateCw className="h-3.5 w-3.5" /> Girar FK (R)
                      </button>
                    </>
                  )}

                  <div className="h-4 w-px shrink-0 bg-white/10 mx-0.5" />

                  <button
                    onClick={() => setGizmoSpace((s) => (s === 'local' ? 'global' : 'local'))}
                    className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-[#232734] px-2 text-[10px] font-medium text-slate-200 hover:text-white whitespace-nowrap"
                    title="Alternar eixos Local / Global (S)"
                  >
                    <Globe className="h-3 w-3 text-[#38bdf8]" /> {gizmoSpace === 'local' ? 'Local' : 'Global'}
                  </button>
                  <button
                    onClick={() => {
                      const st = threeRef.current;
                      if (!st) return;
                      pushPoseUndoSnapshot();
                      if (glbPlaying) setGlbPlaying(false);
                      mirrorActivePose3D(st.rig, activeGlbAsset);
                      (['handL', 'handR', 'footL', 'footR'] as const).forEach((ik) => {
                        st.ikHandles[ik].position.copy(st.rig.ikTargets[ik]);
                      });
                      setJointTick((t) => t + 1);
                      notify('Pose espelhada (E↔D)!');
                    }}
                    className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-[#232734] px-2 text-[10px] font-medium text-sky-200 hover:bg-[#4f8ff7]/25 whitespace-nowrap"
                    title="Espelhar Esquerda <-> Direita (M)"
                  >
                    <FlipHorizontal2 className="h-3 w-3" /> Espelhar
                  </button>
                  <button
                    onClick={() => setAnatomicalLimits((l) => !l)}
                    className={`flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[10px] font-medium whitespace-nowrap ${
                      anatomicalLimits
                        ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                        : 'bg-[#232734] text-slate-300 hover:text-white'
                    }`}
                    title="Travar limites anatômicos dos ossos"
                  >
                    <Lock className="h-3 w-3" /> Limites
                  </button>
                  <button
                    onClick={() => {
                      const st = threeRef.current;
                      if (!st) return;
                      pushPoseUndoSnapshot();
                      if (glbPlaying) setGlbPlaying(false);
                      if (activeGlbAsset) restoreGLBRestPose(activeGlbAsset);
                      else {
                        applyPosePreset3D(st.rig, 'neutral');
                        (['handL', 'handR', 'footL', 'footR'] as const).forEach((ik) => {
                          st.ikHandles[ik].position.copy(st.rig.ikTargets[ik]);
                        });
                      }
                      setJointTick((t) => t + 1);
                      notify('Pose zerada!');
                    }}
                    className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-[#232734] px-2 text-[10px] font-medium text-slate-200 hover:text-amber-300 whitespace-nowrap"
                    title="Zerar Pose (A)"
                  >
                    <RotateCcw className="h-3 w-3" /> Zerar
                  </button>
                </div>
              ) : (
                <div />
              )}

              {/* Camera Preset Strip */}
              <div className="pointer-events-auto flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-[#181b23]/90 p-1 shadow-lg ml-auto">
                {([
                  ['front', '1F'],
                  ['side', '3L'],
                  ['top', '7T'],
                  ['diag', '3/4'],
                ] as [CamViewId, string][]).map(([vid, lbl]) => (
                  <button
                    key={vid}
                    onClick={() => goToCameraView(vid)}
                    className={`h-7 rounded px-2 font-mono-num text-[10px] font-medium ${
                      camView === vid ? 'bg-[#4f8ff7] text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Dock: Animation Lists (Clips) + Timeline 3D + Onion Skin + Trecho */}
        {!zenMode && (
          <div
            className={`pointer-events-auto absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 transition-transform duration-200 w-[calc(100%-16px)] max-w-[880px] ${
              dockCollapsed ? 'translate-y-[calc(100%-32px)]' : 'translate-y-0'
            }`}
          >
            <div className="flex justify-center">
              <button
                onClick={() => setDockCollapsed((c) => !c)}
                className="rounded-t-lg border border-b-0 border-white/15 bg-[#181b23] px-4 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
              >
                {dockCollapsed ? '▴ Mostrar Timeline & Listas 3D' : '▾ Recolher Timeline 3D'}
              </button>
            </div>

            <div className="rounded-xl border border-white/15 bg-[#181b23]/95 p-2.5 shadow-2xl space-y-2">
              {/* Animation Clips / Lists Strip */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 pb-2">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mr-1">
                    Listas:
                  </span>
                  {clips3D.map((cl) => {
                    const isAct = cl.id === activeClip3DId;
                    if (renamingClip3DId === cl.id) {
                      return (
                        <input
                          key={cl.id}
                          type="text"
                          autoFocus
                          value={clipRenameDraft}
                          onChange={(e) => setClipRenameDraft(e.target.value)}
                          onBlur={() => {
                            const nm = clipRenameDraft.trim() || cl.name;
                            setClips3D((prev) => prev.map((x) => (x.id === cl.id ? { ...x, name: nm } : x)));
                            setRenamingClip3DId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const nm = clipRenameDraft.trim() || cl.name;
                              setClips3D((prev) => prev.map((x) => (x.id === cl.id ? { ...x, name: nm } : x)));
                              setRenamingClip3DId(null);
                            }
                          }}
                          className="h-6 w-28 rounded border border-[#38bdf8] bg-[#12141a] px-1.5 text-[11px] text-white outline-none"
                        />
                      );
                    }
                    return (
                      <div
                        key={cl.id}
                        className={`flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] font-medium ${
                          isAct
                            ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                            : 'border-white/10 bg-[#12141a] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <button onClick={() => switchClip3D(cl.id)} className="truncate max-w-[110px]">
                          {cl.name} ({cl.keyframes.length})
                        </button>
                        {isAct && (
                          <button
                            onClick={() => {
                              setRenamingClip3DId(cl.id);
                              setClipRenameDraft(cl.name);
                            }}
                            title="Renomear lista"
                            className="text-slate-300 hover:text-white"
                          >
                            <Edit3 className="h-2.5 w-2.5" />
                          </button>
                        )}
                        {clips3D.length > 1 && (
                          <button
                            onClick={() => deleteClip3D(cl.id)}
                            title="Remover lista"
                            className="text-slate-400 hover:text-rose-300"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  <button
                    onClick={createClip3D}
                    className="flex h-6 items-center gap-1 rounded-md border border-[#38bdf8]/40 bg-[#4f8ff7]/15 px-2 text-[10px] font-medium text-sky-200 hover:bg-[#4f8ff7]/30"
                    title="Criar nova lista de animação (ex: Idle, Andar, Ataque)"
                  >
                    <FolderPlus className="h-3 w-3" /> + Nova Lista
                  </button>
                  <button
                    onClick={duplicateClip3D}
                    className="flex h-6 items-center gap-1 rounded-md border border-white/10 bg-[#12141a] px-2 text-[10px] text-slate-300 hover:text-white"
                    title="Duplicar lista atual"
                  >
                    <Copy className="h-2.5 w-2.5" /> Duplicar
                  </button>
                </div>

                {keyframes.length < 2 && (
                  <span className="text-[10px] text-amber-200/90">
                    1. Pose no Q0 → <strong>+ Pose (I)</strong> · 2. Avance para Q6 → mude a pose →{' '}
                    <strong>+ Pose (I)</strong> · 3. <strong>▶ Animar</strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    onClick={() => {
                      const pf = Math.max(0, currentFrame - 1);
                      setCurrentFrame(pf);
                      if (keyframes.length > 0) applyRigPoseFromKeyframe(pf, keyframes);
                    }}
                    className="flex h-8 w-7 items-center justify-center rounded-md border border-white/15 bg-[#232734] text-slate-200 hover:border-[#4f8ff7]"
                    title="Quadro anterior (Seta Esq)"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setPlaying3D((p) => !p)}
                    disabled={keyframes.length < 2}
                    className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium disabled:opacity-40 ${
                      playing3D ? 'bg-amber-500 text-slate-950' : 'bg-[#4f8ff7] text-white'
                    }`}
                  >
                    {playing3D ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{playing3D ? 'Pausar' : 'Animar'}</span>
                  </button>
                  <button
                    onClick={() => {
                      const nf = Math.min(120, currentFrame + 1);
                      setCurrentFrame(nf);
                      if (keyframes.length > 0) applyRigPoseFromKeyframe(nf, keyframes);
                    }}
                    className="flex h-8 w-7 items-center justify-center rounded-md border border-white/15 bg-[#232734] text-slate-200 hover:border-[#4f8ff7]"
                    title="Próximo quadro (Seta Dir)"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => insert3DKeyframe()}
                    className="flex h-8 items-center gap-1 rounded-md border border-sky-400/50 bg-[#232734] px-2.5 text-xs font-medium text-white hover:border-[#4f8ff7]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#38bdf8]" /> Pose (I)
                  </button>
                  <button
                    onClick={() => {
                      const st = threeRef.current;
                      if (!st) return;
                      const bones: Record<string, [number, number, number]> = {};
                      st.rig.jointList.forEach((j) => {
                        bones[j.id] = [j.pivot.rotation.x, j.pivot.rotation.y, j.pivot.rotation.z];
                      });
                      const hp = st.rig.joints.hips?.pivot.position || new THREE.Vector3();
                      const { glbBones, glbPositions } = captureGLBBonesEuler(activeGlbAsset);
                      setCopiedPose({ hipsPos: [hp.x, hp.y, hp.z], bones, glbBones, glbPositions });
                      notify('Pose copiada!');
                    }}
                    className="flex h-8 items-center rounded-md border border-white/15 bg-[#232734] px-2 text-slate-200 hover:border-[#4f8ff7]"
                    title="Copiar pose"
                  >
                    <Clipboard className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      const st = threeRef.current;
                      if (!st || !copiedPose) return;
                      pushPoseUndoSnapshot();
                      if (st.rig.joints.hips) st.rig.joints.hips.pivot.position.set(...copiedPose.hipsPos);
                      st.rig.jointList.forEach((j) => {
                        const rot = copiedPose.bones[j.id];
                        if (rot) j.pivot.rotation.set(...rot);
                      });
                      if (activeGlbAsset && copiedPose.glbBones) {
                        applyGLBPoseEuler(activeGlbAsset, copiedPose.glbBones, copiedPose.glbPositions);
                      }
                      setJointTick((t) => t + 1);
                      notify(`Pose colada no quadro ${currentFrame}!`);
                    }}
                    disabled={!copiedPose}
                    className="flex h-8 items-center rounded-md border border-white/15 bg-[#232734] px-2 text-slate-200 hover:border-[#4f8ff7] disabled:opacity-35"
                    title="Colar pose"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5 text-emerald-300" />
                  </button>
                  <button
                    onClick={() => {
                      const nf = currentFrame + 4;
                      setCurrentFrame(nf);
                      insert3DKeyframe(nf);
                    }}
                    className="flex h-8 items-center gap-1 rounded-md border border-white/15 bg-[#232734] px-2 text-[11px] text-slate-200 hover:border-[#4f8ff7]"
                    title="Avançar 4 quadros e gravar pose"
                  >
                    <Copy className="h-3.5 w-3.5 text-sky-300" /> +4q
                  </button>
                  <div className="flex h-8 items-center overflow-hidden rounded-md border border-sky-400/40 bg-sky-500/15">
                    <select
                      value={tweenStep3D}
                      onChange={(e) => setTweenStep3D(Number(e.target.value))}
                      className="h-full bg-transparent px-1 text-[10px] text-sky-200 outline-none"
                    >
                      <option value={1} className="bg-[#12141a]">1q</option>
                      <option value={2} className="bg-[#12141a]">2q</option>
                      <option value={3} className="bg-[#12141a]">3q</option>
                      <option value={4} className="bg-[#12141a]">4q</option>
                    </select>
                    <button
                      onClick={() => {
                        const st = threeRef.current;
                        if (!st || keyframes.length < 2) return;
                        setKeyframes(bake3DKeyframesInBetweens(st.rig, keyframes, tweenStep3D, ease3D));
                        notify('Quadros intermediários gerados!');
                      }}
                      disabled={keyframes.length < 2}
                      className="h-full border-l border-sky-400/30 px-2 text-[11px] font-medium text-sky-100 disabled:opacity-40"
                      title="Criar quadros intermediários editáveis entre seus keyframes (.GLB e Boneco)"
                    >
                      + Interpolar
                    </button>
                  </div>
                  <button
                    onClick={() => setPingPong3D((pp) => !pp)}
                    className={`flex h-8 items-center rounded-md border px-2 text-[11px] ${
                      pingPong3D ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white' : 'border-white/15 bg-[#232734] text-slate-300'
                    }`}
                    title="Vai-e-Volta"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Onion Skin Prev/Next + Frame Range Controls */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300">
                  <button
                    onClick={() => setOnion3DEnabled((o) => !o)}
                    className={`flex h-7 items-center gap-1 rounded border px-2 font-medium ${
                      onion3DEnabled
                        ? 'border-[#38bdf8] bg-[#4f8ff7]/25 text-white'
                        : 'border-white/15 bg-[#12141a] text-slate-300'
                    }`}
                  >
                    <RefreshCw className="h-3 w-3 text-[#38bdf8]" /> Onion
                  </button>
                  {onion3DEnabled && (
                    <div className="flex h-7 items-center gap-1 rounded border border-white/10 bg-[#12141a] px-1.5">
                      <span className="text-sky-300">Ant</span>
                      <select
                        value={onionPrevCount}
                        onChange={(e) => setOnionPrevCount(Number(e.target.value))}
                        className="bg-transparent text-white outline-none"
                      >
                        {[0, 1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n} className="bg-[#12141a]">{n}</option>
                        ))}
                      </select>
                      <span className="text-emerald-300 ml-1">Post</span>
                      <select
                        value={onionNextCount}
                        onChange={(e) => setOnionNextCount(Number(e.target.value))}
                        className="bg-transparent text-white outline-none"
                      >
                        {[0, 1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n} className="bg-[#12141a]">{n}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    onClick={() =>
                      setFrameRange3D((r) => {
                        if (!r.enabled) {
                          const s = Math.max(0, currentFrame - 1);
                          return { enabled: true, start: s, end: Math.max(s + 1, currentFrame) };
                        }
                        return { ...r, enabled: false };
                      })
                    }
                    className={`flex h-7 items-center gap-1 rounded border px-2 font-medium ${
                      frameRange3D.enabled
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/15 bg-[#12141a] text-slate-300'
                    }`}
                    title="Selecionar trecho de quadros (mín. Último + Atual)"
                  >
                    <Scissors className="h-3 w-3" /> Trecho
                  </button>
                  {frameRange3D.enabled && (
                    <div className="flex h-7 items-center gap-1 rounded border border-amber-400/35 bg-[#12141a] px-1.5">
                      <input
                        type="number"
                        min={0}
                        max={119}
                        value={frameRange3D.start}
                        onChange={(e) => {
                          const s = Math.max(0, Number(e.target.value) || 0);
                          setFrameRange3D((r) => ({ ...r, start: s, end: Math.max(s + 1, r.end) }));
                        }}
                        className="font-mono-num w-9 bg-transparent text-center text-white outline-none"
                      />
                      <span>..</span>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={frameRange3D.end}
                        onChange={(e) => {
                          const en = Math.max(frameRange3D.start + 1, Number(e.target.value) || 1);
                          setFrameRange3D((r) => ({ ...r, end: en }));
                        }}
                        className="font-mono-num w-9 bg-transparent text-center text-white outline-none"
                      />
                      <button
                        onClick={() => {
                          const lastKf = keyframes.length > 0 ? keyframes[keyframes.length - 1].frame : Math.max(1, currentFrame);
                          const a = Math.min(currentFrame, lastKf);
                          const b = Math.max(a + 1, Math.max(currentFrame, lastKf));
                          setFrameRange3D({ enabled: true, start: a, end: b });
                        }}
                        className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] text-amber-200 hover:bg-amber-500/35"
                        title="Ajustar trecho para Atual + Último"
                      >
                        Últ.+Atual
                      </button>
                    </div>
                  )}

                  <select
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    className="h-7 rounded border border-white/15 bg-[#12141a] px-1 text-[10px] text-white"
                  >
                    <option value={0.25}>0.25x</option>
                    <option value={0.5}>0.5x</option>
                    <option value={1}>1x</option>
                    <option value={1.5}>1.5x</option>
                  </select>
                  <select
                    value={ease3D}
                    onChange={(e) => setEase3D(e.target.value as EaseType)}
                    className="h-7 rounded border border-white/15 bg-[#12141a] px-1 text-[10px] text-white"
                  >
                    <option value="easeInOut">Suave</option>
                    <option value="easeIn">Entrada</option>
                    <option value="easeOut">Saída</option>
                    <option value="linear">Linear</option>
                    <option value="step">Step</option>
                  </select>
                  <span className="font-mono-num">FPS</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={fps3D}
                    onChange={(e) => setFps3D(Math.max(1, Math.min(30, Number(e.target.value) || 12)))}
                    className="font-mono-num h-7 w-10 rounded border border-white/15 bg-[#12141a] px-1 text-center text-white"
                  />
                </div>
              </div>

              {/* Scrubber */}
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={maxTimelineFrame}
                  value={currentFrame}
                  onChange={(e) => {
                    const f = Number(e.target.value);
                    setCurrentFrame(f);
                    applyRigPoseFromKeyframe(f, keyframes);
                  }}
                  className="flex-1 accent-[#4f8ff7]"
                />
                <span className="font-mono-num text-[10px] text-slate-300 w-12 text-right">
                  Q{currentFrame}/{maxTimelineFrame}
                </span>
                <button
                  onClick={() => audio3dInputRef.current?.click()}
                  className="flex h-7 items-center gap-1 rounded border border-white/15 bg-[#232734] px-2 text-[10px] text-slate-200 hover:border-[#4f8ff7]"
                >
                  <Music className="h-3 w-3 text-[#38bdf8]" />
                  <span>{audio3dUrl ? 'Áudio' : '+ Áudio'}</span>
                </button>
                {audio3dUrl && (
                  <>
                    <button
                      onClick={() => setAudio3dMuted((m) => !m)}
                      className="flex h-7 w-7 items-center justify-center rounded border border-white/15 bg-[#232734]"
                    >
                      {audio3dMuted ? <VolumeX className="h-3 w-3 text-amber-300" /> : <Volume2 className="h-3 w-3 text-emerald-300" />}
                    </button>
                    <button
                      onClick={() => setAudio3dUrl(null)}
                      className="flex h-7 w-7 items-center justify-center rounded border border-white/15 bg-[#232734] text-slate-400 hover:text-red-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </>
                )}
              </div>

              {keyframes.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                  {keyframes.map((kf) => {
                    const inRange =
                      frameRange3D.enabled && kf.frame >= frameRange3D.start && kf.frame <= frameRange3D.end;
                    return (
                      <div
                        key={kf.id}
                        className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-mono-num ${
                          kf.frame === currentFrame
                            ? 'border-[#4f8ff7] bg-[#4f8ff7]/25 text-white'
                            : inRange
                            ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                            : 'border-white/10 bg-[#232734] text-slate-300'
                        }`}
                      >
                        <button
                          onClick={() => {
                            setCurrentFrame(kf.frame);
                            applyRigPoseFromKeyframe(kf.frame, keyframes);
                          }}
                        >
                          F{kf.frame}
                        </button>
                        <button
                          onClick={() => setKeyframes((p) => p.filter((x) => x.id !== kf.id))}
                          className="text-slate-400 hover:text-red-300"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Desktop Right Inspector */}
      <aside className="hidden lg:flex w-80 shrink-0 flex-col border-l border-white/10 bg-[#181b23]">
        {inspectorPanel}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-x-0 bottom-14 top-20 z-40 flex flex-col rounded-t-2xl border-t border-white/15 bg-[#181b23] shadow-2xl lg:hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
            <span className="text-xs font-semibold text-white">Estúdio 3D</span>
            <button
              onClick={() => setDrawerOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">{inspectorPanel}</div>
        </div>
      )}
    </div>
  );
};
