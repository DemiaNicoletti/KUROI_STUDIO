import * as THREE from 'three';

export type VFX3DKind =
  | 'slash_arc'
  | 'impact_ring'
  | 'lightning_burst'
  | 'aura_flame'
  | 'crystal_shard'
  | 'falling_strike'
  | 'area_rune'
  | 'drawn_2d'
  | 'glb_vfx';

export type VFX2DGeometryMode = 'plane' | 'cross' | 'curved';

export type VFXMotionBehavior =
  | 'static'
  | 'drop_impact'
  | 'aoe_expand'
  | 'projectile_forward'
  | 'orbit_spin';

export interface VFX3DItem {
  id: string;
  name: string;
  kind: VFX3DKind;
  geometry2DMode: VFX2DGeometryMode;
  motionBehavior: VFXMotionBehavior;
  dropHeight: number;
  particleBurst: boolean;
  impactColor: string;
  basePosition: [number, number, number];
  cycleTime: number;
  impactTriggered: boolean;
  rawGlbBase64?: string;
  color: string;
  emissiveColor: string;
  emissiveIntensity: number;
  opacity: number;
  speed: number;
  scale: number;
  looping: boolean;
  playing: boolean;
  boneId: string;
  flipbookFps: number;
  root: THREE.Group;
  visualGroup: THREE.Group;
  materials: THREE.Material[];
  textures: THREE.Texture[];
  frameIdx: number;
  frameAccum: number;
  framesDataUrls: string[];
  impactRingMesh?: THREE.Mesh;
  particlePoints?: THREE.Points;
  particleVel?: Float32Array;
  particleAge?: number;
}

export interface VFX3DCreateOptions {
  name?: string;
  color?: string;
  emissiveColor?: string;
  emissiveIntensity?: number;
  opacity?: number;
  speed?: number;
  scale?: number;
  geometry2DMode?: VFX2DGeometryMode;
  motionBehavior?: VFXMotionBehavior;
  dropHeight?: number;
  particleBurst?: boolean;
  impactColor?: string;
  flipbookFps?: number;
  boneId?: string;
}

const DEFAULT_COLORS: Record<VFX3DKind, { color: string; emissive: string; label: string }> = {
  slash_arc: { color: '#e0f2fe', emissive: '#38bdf8', label: 'Corte Anime' },
  impact_ring: { color: '#fef3c7', emissive: '#f59e0b', label: 'Anel Impacto' },
  lightning_burst: { color: '#e0e7ff', emissive: '#60a5fa', label: 'Raios Mangá' },
  aura_flame: { color: '#ffedd5', emissive: '#f97316', label: 'Chama / Aura' },
  crystal_shard: { color: '#fae8ff', emissive: '#c084fc', label: 'Cristal Mágico' },
  falling_strike: { color: '#fecaca', emissive: '#ef4444', label: 'Espadão Caindo (Skill)' },
  area_rune: { color: '#ddd6fe', emissive: '#a855f7', label: 'Runa em Área (AoE)' },
  drawn_2d: { color: '#ffffff', emissive: '#ffffff', label: 'VFX Desenhado 2D' },
  glb_vfx: { color: '#ffffff', emissive: '#ef4444', label: 'Skill .GLB 3D' },
};

function makeCanvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Hand-drawn / anime-inked CanvasTextures so 3D VFX looks like stylized 2D anime FX.
 */
function generateAnimeVFXTexture(kind: Exclude<VFX3DKind, 'drawn_2d' | 'glb_vfx'>): THREE.CanvasTexture {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    if (kind === 'area_rune') {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 218, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 192, 0, Math.PI * 2);
      ctx.stroke();

      // 8-point anime magic star
      for (let s = 0; s < 2; s++) {
        ctx.save();
        ctx.rotate((s * Math.PI) / 4);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 6;
        ctx.strokeRect(-135, -135, 270, 270);
        ctx.restore();
      }
      // Runes ticks
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(200, -3, 12, 6);
        ctx.restore();
      }
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 118, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (kind === 'slash_arc' || kind === 'falling_strike') {
      // Tapered hand-inked crescent slash with anime speed streaks & dark cel outline
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(28, 390);
      ctx.bezierCurveTo(130, 120, 380, 90, 488, 220);
      ctx.bezierCurveTo(370, 165, 165, 200, 28, 390);
      ctx.closePath();

      const grad = ctx.createLinearGradient(28, 390, 488, 200);
      grad.addColorStop(0, 'rgba(255,255,255,0.05)');
      grad.addColorStop(0.25, 'rgba(255,255,255,0.92)');
      grad.addColorStop(0.75, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0.1)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Dark anime ink rim on outer curve
      ctx.strokeStyle = 'rgba(12, 18, 32, 0.85)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(42, 360);
      ctx.bezierCurveTo(145, 132, 375, 102, 474, 212);
      ctx.stroke();

      // Crisp inner highlight & anime dry-brush streaks
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        const off = i * 11;
        ctx.beginPath();
        ctx.moveTo(75 + i * 24, 315 - off * 0.6);
        ctx.quadraticCurveTo(255, 145 + off, 435 - i * 14, 202 + off * 0.4);
        ctx.stroke();
      }
      ctx.restore();
    } else if (kind === 'impact_ring') {
      // Manga radial burst + crisp shockwave ring + jagged ink spikes
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.translate(cx, cy);

      // Outer cel ink ring
      ctx.strokeStyle = 'rgba(12, 16, 28, 0.82)';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(0, 0, 178, 0, Math.PI * 2);
      ctx.stroke();

      // White glowing ring core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(0, 0, 178, 0, Math.PI * 2);
      ctx.stroke();

      // Jagged anime spikes around perimeter
      const spikes = 22;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        const len = i % 2 === 0 ? 236 : 198;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(15, 20, 32, 0.88)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(142, -9);
        ctx.lineTo(len, 0);
        ctx.lineTo(142, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Inner star core
      const rg = ctx.createRadialGradient(0, 0, 8, 0, 0, 120);
      rg.addColorStop(0, 'rgba(255,255,255,0.95)');
      rg.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (kind === 'lightning_burst') {
      // Hand-inked sharp anime lightning bolts
      ctx.save();
      const bolts = [
        [
          [80, 460],
          [165, 340],
          [130, 325],
          [245, 195],
          [215, 180],
          [340, 48],
        ],
        [
          [220, 455],
          [285, 330],
          [255, 315],
          [395, 175],
          [365, 155],
          [445, 72],
        ],
        [
          [170, 290],
          [100, 210],
          [132, 188],
          [60, 95],
        ],
      ];

      bolts.forEach((pts, bi) => {
        ctx.lineJoin = 'miter';
        ctx.lineCap = 'round';
        // Dark ink contour
        ctx.strokeStyle = 'rgba(12, 18, 35, 0.9)';
        ctx.lineWidth = bi === 2 ? 18 : 26;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();

        // Bright white core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = bi === 2 ? 10 : 16;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();
      });
      ctx.restore();
    } else if (kind === 'aura_flame') {
      // Stylized cel-shaded upward flame tongues
      ctx.save();
      const tongues = [
        { cx: 256, w: 125, h: 420 },
        { cx: 165, w: 80, h: 300 },
        { cx: 345, w: 85, h: 320 },
      ];
      tongues.forEach((t) => {
        ctx.beginPath();
        ctx.moveTo(t.cx, 480);
        ctx.bezierCurveTo(t.cx - t.w, 410, t.cx - t.w * 0.7, 250, t.cx - 10, 480 - t.h);
        ctx.bezierCurveTo(t.cx + t.w * 0.45, 220, t.cx + t.w, 395, t.cx, 480);
        ctx.closePath();

        const g = ctx.createLinearGradient(t.cx, 480, t.cx, 480 - t.h);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.6, 'rgba(255,255,255,0.85)');
        g.addColorStop(1, 'rgba(255,255,255,0.2)');
        ctx.fillStyle = g;
        ctx.fill();

        ctx.strokeStyle = 'rgba(15, 18, 28, 0.85)';
        ctx.lineWidth = 6;
        ctx.stroke();
      });
      ctx.restore();
    } else {
      // Crystal shard facets with manga ink highlights
      ctx.save();
      ctx.translate(256, 256);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(15, 18, 28, 0.9)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, -210);
      ctx.lineTo(125, -40);
      ctx.lineTo(90, 180);
      ctx.lineTo(0, 225);
      ctx.lineTo(-90, 180);
      ctx.lineTo(-125, -40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -210);
      ctx.lineTo(0, 225);
      ctx.moveTo(-125, -40);
      ctx.lineTo(125, -40);
      ctx.stroke();
      ctx.restore();
    }
  });
}

function buildCurvedSlashGeometry(radius = 0.85, height = 0.65, arcAngle = Math.PI * 0.92): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius, radius * 0.92, height, 28, 1, true, -arcAngle / 2, arcAngle);
  return geo;
}

function buildTexturedVisualGroup(
  tex: THREE.Texture,
  mode: VFX2DGeometryMode,
  matTemplate: THREE.MeshStandardMaterial
): THREE.Group {
  const grp = new THREE.Group();
  if (mode === 'plane') {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), matTemplate);
    m.material = matTemplate;
    (m.material as THREE.MeshStandardMaterial).map = tex;
    grp.add(m);
  } else if (mode === 'cross') {
    const matA = matTemplate;
    matA.map = tex;
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), matA);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), matA);
    p2.rotation.y = Math.PI / 2;
    const p3 = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), matA);
    p3.rotation.y = Math.PI / 4;
    grp.add(p1, p2, p3);
  } else {
    matTemplate.map = tex;
    const curved = new THREE.Mesh(buildCurvedSlashGeometry(0.9, 0.85, Math.PI * 0.95), matTemplate);
    grp.add(curved);
  }
  grp.traverse((o: any) => {
    if (o.isMesh) {
      o.userData.isVFX = true;
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return grp;
}

const BURST_PARTICLE_COUNT = 48;

function attachImpactEffects(root: THREE.Group, impactColor: string) {
  const ringGeo = new THREE.RingGeometry(0.22, 0.96, 36);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(impactColor),
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const impactRingMesh = new THREE.Mesh(ringGeo, ringMat);
  impactRingMesh.rotation.x = -Math.PI / 2;
  impactRingMesh.position.set(0, 0.04, 0);
  impactRingMesh.visible = false;
  impactRingMesh.userData.isVFX = true;
  root.add(impactRingMesh);

  const positions = new Float32Array(BURST_PARTICLE_COUNT * 3);
  const particleVel = new Float32Array(BURST_PARTICLE_COUNT * 3);
  for (let i = 0; i < BURST_PARTICLE_COUNT; i++) {
    const angle = (i / BURST_PARTICLE_COUNT) * Math.PI * 2 + (i % 3) * 0.2;
    const speed = 1.4 + (i % 5) * 0.55;
    particleVel[i * 3] = Math.cos(angle) * speed;
    particleVel[i * 3 + 1] = 1.2 + (i % 4) * 0.75;
    particleVel[i * 3 + 2] = Math.sin(angle) * speed;
  }
  const ptsGeo = new THREE.BufferGeometry();
  ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const ptsMat = new THREE.PointsMaterial({
    color: new THREE.Color(impactColor),
    size: 0.14,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const particlePoints = new THREE.Points(ptsGeo, ptsMat);
  particlePoints.visible = false;
  particlePoints.userData.isVFX = true;
  root.add(particlePoints);

  return { impactRingMesh, particlePoints, particleVel };
}

function buildFallingGreatswordVisual(mat: THREE.MeshStandardMaterial): THREE.Group {
  const grp = new THREE.Group();
  const bladeMat = mat;
  const edgeMat = mat.clone();
  edgeMat.color = new THREE.Color('#ffffff');
  edgeMat.emissiveIntensity = Math.max(1.8, mat.emissiveIntensity * 1.2);

  // Giant stylized greatsword pointing DOWN (-Y)
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 4), bladeMat);
  tip.rotation.x = Math.PI;
  tip.rotation.y = Math.PI / 4;
  tip.position.set(0, 0.28, 0);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.35, 0.06), bladeMat);
  blade.position.set(0, 1.22, 0);

  const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.38, 0.075), edgeMat);
  coreStrip.position.set(0, 1.2, 0);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.14), bladeMat);
  guard.position.set(0, 1.92, 0);

  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 8), bladeMat);
  hilt.position.set(0, 2.18, 0);

  grp.add(tip, blade, coreStrip, guard, hilt);
  grp.traverse((o: any) => {
    if (o.isMesh) {
      o.userData.isVFX = true;
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return grp;
}

export function createProceduralAnimeVFX(
  kind: Exclude<VFX3DKind, 'drawn_2d' | 'glb_vfx'>,
  opts: VFX3DCreateOptions = {}
): VFX3DItem {
  const defaults = DEFAULT_COLORS[kind];
  const color = opts.color || defaults.color;
  const emissiveColor = opts.emissiveColor || defaults.emissive;
  const emissiveIntensity = opts.emissiveIntensity ?? 1.45;
  const opacity = opts.opacity ?? 0.95;
  const speed = opts.speed ?? 1.2;
  const scale = opts.scale ?? 1.0;
  const geometry2DMode: VFX2DGeometryMode =
    opts.geometry2DMode ||
    (kind === 'slash_arc' ? 'curved' : kind === 'aura_flame' || kind === 'lightning_burst' ? 'cross' : 'plane');
  const motionBehavior: VFXMotionBehavior =
    opts.motionBehavior ||
    (kind === 'falling_strike'
      ? 'drop_impact'
      : kind === 'area_rune' || kind === 'impact_ring'
      ? 'aoe_expand'
      : 'static');
  const dropHeight = opts.dropHeight ?? 3.4;
  const particleBurst = opts.particleBurst ?? (kind === 'falling_strike' || kind === 'area_rune' || kind === 'impact_ring');
  const impactColor = opts.impactColor || emissiveColor;

  const tex = generateAnimeVFXTexture(kind);
  const root = new THREE.Group();
  root.name = `VFX_${kind}`;
  root.userData.isVFX = true;

  let visualGroup: THREE.Group;
  const materials: THREE.Material[] = [];

  if (kind === 'falling_strike') {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      emissive: new THREE.Color(emissiveColor),
      emissiveIntensity: Math.max(1.6, emissiveIntensity),
      transparent: true,
      opacity,
      roughness: 0.2,
      metalness: 0.25,
      flatShading: true,
    });
    materials.push(mat);
    visualGroup = buildFallingGreatswordVisual(mat);
    root.position.set(0, 0, 0.35);
    visualGroup.position.set(0, dropHeight, 0);
  } else if (kind === 'crystal_shard') {
    visualGroup = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      emissive: new THREE.Color(emissiveColor),
      emissiveIntensity,
      transparent: true,
      opacity,
      roughness: 0.12,
      metalness: 0.15,
      flatShading: true,
      map: tex,
    });
    materials.push(mat);

    const shardA = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mat);
    shardA.scale.set(0.65, 1.65, 0.65);
    const shardB = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), mat);
    shardB.scale.set(0.6, 1.4, 0.6);
    shardB.position.set(0.24, -0.1, 0.08);
    shardB.rotation.z = -0.45;
    const shardC = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mat);
    shardC.scale.set(0.6, 1.3, 0.6);
    shardC.position.set(-0.22, -0.12, -0.06);
    shardC.rotation.z = 0.42;

    visualGroup.add(shardA, shardB, shardC);
    root.position.set(0, 1.1, 0.35);
  } else {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      emissive: new THREE.Color(emissiveColor),
      emissiveIntensity,
      transparent: true,
      opacity,
      alphaTest: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.3,
    });
    materials.push(mat);
    visualGroup = buildTexturedVisualGroup(tex, geometry2DMode, mat);

    if ((kind === 'impact_ring' || kind === 'area_rune') && geometry2DMode === 'plane') {
      visualGroup.rotation.x = -Math.PI / 2;
      root.position.set(0, 0.06, 0);
      if (kind === 'area_rune') {
        visualGroup.scale.setScalar(1.65);
      }
    } else if (kind === 'slash_arc') {
      root.position.set(0, 1.15, 0.15);
      visualGroup.rotation.set(0.28, -0.35, 0.18);
    } else {
      root.position.set(0, 1.05, 0);
    }
  }

  root.add(visualGroup);
  const { impactRingMesh, particlePoints, particleVel } = attachImpactEffects(root, impactColor);
  root.scale.setScalar(scale);

  return {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: opts.name || defaults.label,
    kind,
    geometry2DMode,
    motionBehavior,
    dropHeight,
    particleBurst,
    impactColor,
    basePosition: [root.position.x, root.position.y, root.position.z],
    cycleTime: 0,
    impactTriggered: false,
    color,
    emissiveColor,
    emissiveIntensity,
    opacity,
    speed,
    scale,
    looping: true,
    playing: true,
    boneId: opts.boneId || '',
    flipbookFps: opts.flipbookFps || 12,
    root,
    visualGroup,
    materials,
    textures: [tex],
    frameIdx: 0,
    frameAccum: 0,
    framesDataUrls: [],
    impactRingMesh,
    particlePoints,
    particleVel,
    particleAge: 999,
  };
}

export function createGLBVFXFromObject(
  model: THREE.Object3D,
  name: string,
  opts: VFX3DCreateOptions = {},
  rawGlbBase64?: string
): VFX3DItem {
  const color = opts.color || '#ffffff';
  const emissiveColor = opts.emissiveColor || '#ef4444';
  const emissiveIntensity = opts.emissiveIntensity ?? 1.1;
  const opacity = opts.opacity ?? 1.0;
  const speed = opts.speed ?? 1.3;
  const scale = opts.scale ?? 1.0;
  const motionBehavior: VFXMotionBehavior = opts.motionBehavior || 'drop_impact';
  const dropHeight = opts.dropHeight ?? 3.4;
  const particleBurst = opts.particleBurst ?? true;
  const impactColor = opts.impactColor || emissiveColor;

  const visualGroup = new THREE.Group();
  visualGroup.name = `VFX_GLB_Visual`;

  // Normalize scale to ~1.35m and center X/Z, min Y at 0
  const clone = model.clone(true);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(0.1, size.x, size.y, size.z);
  const normScale = 1.35 / maxDim;
  clone.scale.multiplyScalar(normScale);
  clone.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);

  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  clone.traverse((o: any) => {
    if (o.isMesh) {
      o.userData.isVFX = true;
      o.castShadow = false;
      o.receiveShadow = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const nextMats = mats.map((m: any) => {
        const mc = m ? m.clone() : new THREE.MeshStandardMaterial({ color: 0xffffff });
        mc.transparent = opacity < 0.99;
        mc.opacity = opacity;
        if ('emissive' in mc) {
          mc.emissive = new THREE.Color(emissiveColor);
          mc.emissiveIntensity = emissiveIntensity * 0.45;
        }
        if (mc.map && !textures.includes(mc.map)) textures.push(mc.map);
        materials.push(mc);
        return mc;
      });
      o.material = Array.isArray(o.material) ? nextMats : nextMats[0];
    }
  });
  visualGroup.add(clone);

  const root = new THREE.Group();
  root.name = `VFX_GLB_${name}`;
  root.userData.isVFX = true;
  root.position.set(0, 0, 0.35);
  if (motionBehavior === 'drop_impact') {
    visualGroup.position.set(0, dropHeight, 0);
  }
  root.add(visualGroup);

  const { impactRingMesh, particlePoints, particleVel } = attachImpactEffects(root, impactColor);
  root.scale.setScalar(scale);

  return {
    id: `vfxglb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: opts.name || name || 'Skill .GLB 3D',
    kind: 'glb_vfx',
    geometry2DMode: 'plane',
    motionBehavior,
    dropHeight,
    particleBurst,
    impactColor,
    basePosition: [root.position.x, root.position.y, root.position.z],
    cycleTime: 0,
    impactTriggered: false,
    rawGlbBase64,
    color,
    emissiveColor,
    emissiveIntensity,
    opacity,
    speed,
    scale,
    looping: true,
    playing: true,
    boneId: opts.boneId || '',
    flipbookFps: 12,
    root,
    visualGroup,
    materials,
    textures,
    frameIdx: 0,
    frameAccum: 0,
    framesDataUrls: [],
    impactRingMesh,
    particlePoints,
    particleVel,
    particleAge: 999,
  };
}

export async function createDrawn2DVFX(
  framesDataUrls: string[],
  opts: VFX3DCreateOptions = {}
): Promise<VFX3DItem> {
  const textures = await Promise.all(
    framesDataUrls.map(
      (src) =>
        new Promise<THREE.Texture>((res, rej) => {
          new THREE.TextureLoader().load(
            src,
            (t) => {
              t.colorSpace = THREE.SRGBColorSpace;
              res(t);
            },
            undefined,
            rej
          );
        })
    )
  );

  const color = opts.color || '#ffffff';
  const emissiveColor = opts.emissiveColor || '#ffffff';
  const emissiveIntensity = opts.emissiveIntensity ?? 0.65;
  const opacity = opts.opacity ?? 1.0;
  const speed = opts.speed ?? 1.0;
  const scale = opts.scale ?? 1.1;
  const geometry2DMode: VFX2DGeometryMode = opts.geometry2DMode || 'cross';
  const motionBehavior: VFXMotionBehavior = opts.motionBehavior || 'static';
  const dropHeight = opts.dropHeight ?? 3.0;
  const particleBurst = opts.particleBurst ?? false;
  const impactColor = opts.impactColor || emissiveColor;

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    emissive: new THREE.Color(emissiveColor),
    emissiveMap: textures[0] || null,
    emissiveIntensity,
    map: textures[0] || null,
    transparent: true,
    opacity,
    alphaTest: 0.04,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 0.4,
  });

  const root = new THREE.Group();
  root.name = `VFX_Drawn2D`;
  root.userData.isVFX = true;
  root.position.set(0, motionBehavior === 'drop_impact' ? 0.05 : 1.1, 0);
  root.scale.setScalar(scale);

  const visualGroup = buildTexturedVisualGroup(textures[0], geometry2DMode, mat);
  root.add(visualGroup);
  const { impactRingMesh, particlePoints, particleVel } = attachImpactEffects(root, impactColor);

  return {
    id: `vfx2d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: opts.name || (framesDataUrls.length > 1 ? `VFX 2D (${framesDataUrls.length}q)` : 'VFX Desenhado 2D'),
    kind: 'drawn_2d',
    geometry2DMode,
    motionBehavior,
    dropHeight,
    particleBurst,
    impactColor,
    basePosition: [root.position.x, root.position.y, root.position.z],
    cycleTime: 0,
    impactTriggered: false,
    color,
    emissiveColor,
    emissiveIntensity,
    opacity,
    speed,
    scale,
    looping: true,
    playing: true,
    boneId: opts.boneId || '',
    flipbookFps: opts.flipbookFps || 12,
    root,
    visualGroup,
    materials: [mat],
    textures,
    frameIdx: 0,
    frameAccum: 0,
    framesDataUrls: [...framesDataUrls],
    impactRingMesh,
    particlePoints,
    particleVel,
    particleAge: 999,
  };
}

export function rebuildVFX2DGeometry(item: VFX3DItem, nextMode: VFX2DGeometryMode) {
  item.geometry2DMode = nextMode;
  const tex = item.textures[item.frameIdx] || item.textures[0];
  const mat = item.materials[0] as THREE.MeshStandardMaterial | undefined;
  if (!tex || !mat) return;

  item.visualGroup.children.slice().forEach((c: any) => {
    if (c.geometry) c.geometry.dispose();
    item.visualGroup.remove(c);
  });

  const rebuilt = buildTexturedVisualGroup(tex, nextMode, mat);
  rebuilt.children.slice().forEach((c) => item.visualGroup.add(c));
  if (item.kind === 'impact_ring' && nextMode === 'plane') {
    item.visualGroup.rotation.set(-Math.PI / 2, 0, 0);
  } else if (item.kind === 'slash_arc') {
    item.visualGroup.rotation.set(0.28, -0.35, 0.18);
  } else {
    item.visualGroup.rotation.set(0, 0, 0);
  }
}

export function syncVFXMaterialProps(item: VFX3DItem) {
  item.root.scale.setScalar(item.scale);
  item.materials.forEach((m: any) => {
    if (m.color && item.kind !== 'glb_vfx') m.color.set(item.color);
    if (m.emissive) m.emissive.set(item.emissiveColor);
    if ('emissiveIntensity' in m) {
      m.emissiveIntensity = item.kind === 'glb_vfx' ? item.emissiveIntensity * 0.45 : item.emissiveIntensity;
    }
    if (item.kind === 'glb_vfx') m.transparent = item.opacity < 0.99;
    m.opacity = item.opacity;
    m.needsUpdate = true;
  });
  if (item.impactRingMesh) {
    (item.impactRingMesh.material as THREE.MeshBasicMaterial).color.set(item.impactColor);
  }
  if (item.particlePoints) {
    (item.particlePoints.material as THREE.PointsMaterial).color.set(item.impactColor);
  }
}

export function triggerVFXReplay(item: VFX3DItem) {
  item.playing = true;
  item.cycleTime = 0;
  item.impactTriggered = false;
  item.particleAge = 999;
  item.visualGroup.position.set(0, item.motionBehavior === 'drop_impact' ? item.dropHeight : 0, 0);
  item.visualGroup.scale.setScalar(1);
  if (item.impactRingMesh) {
    item.impactRingMesh.visible = false;
    (item.impactRingMesh.material as THREE.MeshBasicMaterial).opacity = 0;
  }
  if (item.particlePoints) {
    item.particlePoints.visible = false;
  }
}

function triggerImpactBurst(it: VFX3DItem) {
  it.impactTriggered = true;
  it.particleAge = 0;
  if (it.impactRingMesh) {
    it.impactRingMesh.visible = true;
    it.impactRingMesh.scale.setScalar(0.35);
    (it.impactRingMesh.material as THREE.MeshBasicMaterial).opacity = 0.95;
  }
  if (it.particlePoints && it.particleBurst) {
    const pos = it.particlePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < BURST_PARTICLE_COUNT; k++) {
      pos.setXYZ(k, 0, 0.08, 0);
    }
    pos.needsUpdate = true;
    it.particlePoints.visible = true;
    (it.particlePoints.material as THREE.PointsMaterial).opacity = 1;
  }
}

export function updateVFX3DList(items: VFX3DItem[], dt: number, elapsed: number) {
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it.playing || !it.root.visible) continue;

    const spd = Math.max(0.05, it.speed);
    it.cycleTime += dt * spd;

    // 1) Trajectory / Motion Behavior
    if (it.motionBehavior === 'drop_impact') {
      const cycleLen = 1.65;
      if (!it.looping && it.cycleTime > cycleLen) {
        it.cycleTime = cycleLen;
      } else if (it.looping && it.cycleTime > cycleLen) {
        it.cycleTime %= cycleLen;
        it.impactTriggered = false;
      }
      const dropDur = 0.42;
      if (it.cycleTime <= dropDur) {
        const p = it.cycleTime / dropDur;
        const easeIn = p * p * p;
        it.visualGroup.position.set(0, it.dropHeight * (1 - easeIn), 0);
        it.visualGroup.scale.setScalar(1);
      } else {
        it.visualGroup.position.set(0, 0, 0);
        if (!it.impactTriggered) {
          triggerImpactBurst(it);
        }
        // Subtle tremor after landing
        const shakeAge = it.cycleTime - dropDur;
        const tremor = shakeAge < 0.25 ? Math.sin(shakeAge * 65) * 0.04 * (1 - shakeAge / 0.25) : 0;
        it.visualGroup.position.x = tremor;
      }
    } else if (it.motionBehavior === 'aoe_expand') {
      const cycleLen = 1.5;
      const tNorm = (it.cycleTime % cycleLen) / cycleLen;
      if (tNorm < 0.05 && it.impactTriggered) it.impactTriggered = false;
      if (tNorm >= 0.05 && !it.impactTriggered) {
        triggerImpactBurst(it);
      }
      const s = 0.35 + Math.pow(tNorm, 0.65) * 1.45;
      it.visualGroup.scale.setScalar(s);
      it.visualGroup.rotation.z += dt * 1.1 * spd;
      const fade = Math.max(0.12, 1.1 - tNorm);
      it.materials.forEach((m: any) => {
        m.opacity = it.opacity * fade;
      });
    } else if (it.motionBehavior === 'projectile_forward') {
      const cycleLen = 1.4;
      const tNorm = (it.cycleTime % cycleLen) / cycleLen;
      it.visualGroup.position.set(0, 0, tNorm * 3.8);
      if (it.kind === 'glb_vfx') {
        it.visualGroup.rotation.y += dt * 5.0 * spd;
      }
    } else if (it.motionBehavior === 'orbit_spin') {
      const ang = it.cycleTime * 2.8;
      it.visualGroup.position.set(Math.cos(ang) * 0.95, Math.sin(ang * 1.5) * 0.18, Math.sin(ang) * 0.95);
      it.visualGroup.rotation.y = -ang;
    } else {
      // Static behavior: keep kind-specific idle motion
      if (it.kind === 'slash_arc') {
        it.visualGroup.rotation.y += dt * 3.8 * spd;
      } else if (it.kind === 'impact_ring' || it.kind === 'area_rune') {
        it.visualGroup.rotation.z += dt * 0.9 * spd;
      } else if (it.kind === 'lightning_burst') {
        it.visualGroup.rotation.y += dt * 2.2 * spd;
        const flicker = 0.65 + Math.abs(Math.sin(elapsed * 22 * spd)) * 0.75;
        it.materials.forEach((m: any) => {
          if ('emissiveIntensity' in m) m.emissiveIntensity = it.emissiveIntensity * flicker;
        });
      } else if (it.kind === 'aura_flame') {
        it.visualGroup.rotation.y += dt * 1.4 * spd;
        const bob = 1 + Math.sin(elapsed * 7 * spd) * 0.08;
        it.visualGroup.scale.set(1, bob, 1);
      } else if (it.kind === 'crystal_shard') {
        it.visualGroup.rotation.y += dt * 1.6 * spd;
        it.visualGroup.position.y = Math.sin(elapsed * 2.6 * spd) * 0.1;
      } else if (it.kind === 'glb_vfx') {
        it.visualGroup.rotation.y += dt * 1.5 * spd;
      }
    }

    // 2) Flipbook update for drawn_2d
    if (it.kind === 'drawn_2d') {
      if (it.textures.length > 1) {
        it.frameAccum += dt * Math.max(1, it.flipbookFps) * spd;
        if (it.frameAccum >= 1) {
          it.frameAccum -= Math.floor(it.frameAccum);
          it.frameIdx = (it.frameIdx + 1) % it.textures.length;
          const nextTex = it.textures[it.frameIdx];
          it.materials.forEach((m: any) => {
            m.map = nextTex;
            if ('emissiveMap' in m) m.emissiveMap = nextTex;
            m.needsUpdate = true;
          });
        }
      } else if (it.motionBehavior === 'static') {
        const p = 1 + Math.sin(elapsed * 4.5 * spd) * 0.04;
        it.visualGroup.scale.setScalar(p);
      }
    }

    // 3) Shockwave Ring & Pre-allocated 48-particle burst update (zero GC alloc)
    if (it.particleAge !== undefined && it.particleAge < 0.75) {
      it.particleAge += dt;
      const ageNorm = Math.min(1, it.particleAge / 0.75);
      if (it.impactRingMesh) {
        it.impactRingMesh.visible = ageNorm < 1;
        it.impactRingMesh.scale.setScalar(0.35 + ageNorm * 2.1);
        (it.impactRingMesh.material as THREE.MeshBasicMaterial).opacity = (1 - ageNorm) * 0.9;
      }
      if (it.particlePoints && it.particleVel && it.particleBurst) {
        it.particlePoints.visible = ageNorm < 1;
        const posAttr = it.particlePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let k = 0; k < BURST_PARTICLE_COUNT; k++) {
          const vx = it.particleVel[k * 3];
          const vy = it.particleVel[k * 3 + 1];
          const vz = it.particleVel[k * 3 + 2];
          const px = posAttr.getX(k) + vx * dt;
          const py = Math.max(0.02, posAttr.getY(k) + (vy - 4.8 * it.particleAge) * dt);
          const pz = posAttr.getZ(k) + vz * dt;
          posAttr.setXYZ(k, px, py, pz);
        }
        posAttr.needsUpdate = true;
        (it.particlePoints.material as THREE.PointsMaterial).opacity = 1 - ageNorm;
      }
    } else {
      if (it.impactRingMesh) it.impactRingMesh.visible = false;
      if (it.particlePoints) it.particlePoints.visible = false;
    }
  }
}

export function disposeVFX3DItem(item: VFX3DItem) {
  if (item.root.parent) item.root.parent.remove(item.root);
  item.visualGroup.traverse((o: any) => {
    if (o.geometry) o.geometry.dispose();
  });
  if (item.impactRingMesh) {
    item.impactRingMesh.geometry.dispose();
    (item.impactRingMesh.material as THREE.Material).dispose();
  }
  if (item.particlePoints) {
    item.particlePoints.geometry.dispose();
    (item.particlePoints.material as THREE.Material).dispose();
  }
  item.materials.forEach((m) => m.dispose());
  item.textures.forEach((t) => t.dispose());
}
