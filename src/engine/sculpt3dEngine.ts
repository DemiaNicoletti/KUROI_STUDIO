import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import type { RigArchetypeId } from './rig3dSolver';

export type GameTextureKind =
  | 'none'
  | 'anime_soft'
  | 'manga_hatch'
  | 'fabric'
  | 'metal_armor'
  | 'stone_clay';

export type SculptBrushOnlyMode =
  | 'inflate'
  | 'carve'
  | 'grab'
  | 'snake_hook'
  | 'pinch'
  | 'smooth'
  | 'crease'
  | 'flatten'
  | 'paint';

export type SculptToolMode =
  | 'select'
  | SculptBrushOnlyMode
  | 'tex_paint'
  | 'extrude_face'
  | 'inset_face'
  | 'taper_face';

export type SculptPrimitiveKind =
  | 'sphere'
  | 'head_base'
  | 'hand_detailed'
  | 'torso_base'
  | 'capsule'
  | 'cylinder'
  | 'blade';

export type CoreModularSlotId =
  | 'corpo'
  | 'intima'
  | 'orelhas'
  | 'olhos'
  | 'sobrancelhas'
  | 'boca'
  | 'cabelo_topo'
  | 'franja'
  | 'cabelo_tras'
  | 'cabeca'
  | 'torso'
  | 'pernas'
  | 'botas'
  | 'luvas'
  | 'capa'
  | 'arma'
  | 'costas'
  | 'generico';

export type ModularSlotId = CoreModularSlotId | (string & {});

export type WeightPaintMode = 'add' | 'sub' | 'smooth';

export interface GameToonOptions {
  toonMode: boolean;
  toonSteps: 2 | 3;
  outlineEnabled: boolean;
  outlineWidth: number; // 0.002 .. 0.05
  outlineColor: string;
  textureKind: GameTextureKind;
}

const toonGradientCache: Partial<Record<2 | 3, THREE.DataTexture>> = {};

export function getQuantizedToonGradient(steps: 2 | 3): THREE.DataTexture {
  const existing = toonGradientCache[steps];
  if (existing) return existing;
  const colors =
    steps === 2 ? new Uint8Array([92, 255]) : new Uint8Array([78, 168, 255]);
  const tex = new THREE.DataTexture(colors, steps, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  toonGradientCache[steps] = tex;
  return tex;
}

const proceduralTexCache: Partial<Record<GameTextureKind, THREE.CanvasTexture>> = {};

export function getProceduralSurfaceTexture(
  kind: GameTextureKind,
  maxAnisotropy = 4
): THREE.CanvasTexture | null {
  if (kind === 'none') return null;
  const cached = proceduralTexCache[kind];
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  if (kind === 'anime_soft') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#e8edf5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(140, 155, 185, 0.06)';
    for (let i = 0; i < 900; i++) {
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
  } else if (kind === 'manga_hatch') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(25, 32, 48, 0.26)';
    ctx.lineWidth = 1.4;
    for (let i = -size; i < size * 2; i += 10) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(25, 32, 48, 0.12)';
    for (let i = -size; i < size * 2; i += 20) {
      ctx.beginPath();
      ctx.moveTo(i + size, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }
  } else if (kind === 'fabric') {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(40, 52, 74, 0.11)';
    for (let y = 0; y < size; y += 6) {
      ctx.fillRect(0, y, size, 2);
    }
    ctx.fillStyle = 'rgba(40, 52, 74, 0.08)';
    for (let x = 0; x < size; x += 6) {
      ctx.fillRect(x, 0, 2, size);
    }
  } else if (kind === 'metal_armor') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#e2e8f0');
    g.addColorStop(0.45, '#ffffff');
    g.addColorStop(0.65, '#cbd5e1');
    g.addColorStop(1, '#f1f5f9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(70, 85, 110, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 64; i++) {
      const y = (i / 64) * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + (Math.random() - 0.5) * 4);
      ctx.stroke();
    }
  } else if (kind === 'stone_clay') {
    ctx.fillStyle = '#ece7df';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1800; i++) {
      const shade = Math.random() > 0.5 ? 'rgba(90,82,74,0.12)' : 'rgba(255,255,255,0.22)';
      ctx.fillStyle = shade;
      const r = 1 + Math.random() * 2.5;
      ctx.fillRect(Math.random() * size, Math.random() * size, r, r);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  proceduralTexCache[kind] = tex;
  return tex;
}

export function createInvertedHullOutlineMaterial(
  colorHex: string,
  width: number
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    side: THREE.BackSide,
  });
  const uniforms = { uOutlineWidth: { value: width } };
  mat.userData.outlineUniforms = uniforms;
  mat.customProgramCacheKey = () => 'kuroi-inverted-hull-outline-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineWidth = uniforms.uOutlineWidth;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uOutlineWidth;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed += normalize(normal) * uOutlineWidth;'
      );
  };
  return mat;
}

export function applyGameStyleToObject(
  root: THREE.Object3D,
  opts: GameToonOptions,
  maxAnisotropy = 4
) {
  const gradientMap = getQuantizedToonGradient(opts.toonSteps);
  const procTex = getProceduralSurfaceTexture(opts.textureKind, maxAnisotropy);
  const outlineCol = new THREE.Color(opts.outlineColor);

  const meshes: THREE.Mesh[] = [];
  root.traverse((obj: any) => {
    if (!obj.isMesh || !obj.material) return;
    if (obj.userData?.isGameOutlineShell) return;
    if (obj.material?.side === THREE.BackSide) return;
    if (obj.userData?.ikKey) return;
    meshes.push(obj);
  });

  for (const mesh of meshes) {
    if (!mesh.geometry.attributes.normal) {
      mesh.geometry.computeVertexNormals();
    }

    if (!mesh.userData._origMat) {
      mesh.userData._origMat = mesh.material;
    }

    const orig = Array.isArray(mesh.userData._origMat)
      ? mesh.userData._origMat[0]
      : mesh.userData._origMat;
    const hasVertexColors = Boolean(mesh.geometry.attributes.color);
    const isAlphaCard =
      Boolean(orig.alphaMap) ||
      (orig.alphaTest ?? 0) > 0.02 ||
      (Boolean(orig.transparent) && (orig.opacity ?? 1) < 0.99);

    if (opts.toonMode) {
      let toonMat = mesh.userData._gameToonMat as THREE.MeshToonMaterial | undefined;
      if (!toonMat) {
        toonMat = new THREE.MeshToonMaterial({
          color: orig.color ? orig.color.clone() : new THREE.Color(0xcbd5e1),
          map: orig.map ?? null,
          alphaMap: orig.alphaMap ?? null,
          alphaTest: orig.alphaTest ?? 0,
          transparent: Boolean(orig.transparent),
          opacity: orig.opacity ?? 1,
          side: orig.side ?? THREE.FrontSide,
          depthWrite: orig.depthWrite !== undefined ? orig.depthWrite : true,
          gradientMap,
          vertexColors: hasVertexColors,
          emissive: orig.emissive ? orig.emissive.clone() : new THREE.Color(0x000000),
          emissiveIntensity: orig.emissiveIntensity ?? 0,
        });
        mesh.userData._gameToonMat = toonMat;
      } else {
        toonMat.gradientMap = gradientMap;
        toonMat.vertexColors = hasVertexColors;
        toonMat.alphaMap = orig.alphaMap ?? null;
        toonMat.alphaTest = orig.alphaTest ?? 0;
        toonMat.transparent = Boolean(orig.transparent);
        toonMat.opacity = orig.opacity ?? 1;
        toonMat.side = orig.side ?? THREE.FrontSide;
        toonMat.depthWrite = orig.depthWrite !== undefined ? orig.depthWrite : true;
        if (orig.color && !hasVertexColors) toonMat.color.copy(orig.color);
        else if (hasVertexColors) toonMat.color.setHex(0xffffff);
      }

      const paintTex = (mesh.userData?._paintTex as THREE.Texture | undefined) ?? null;

      if (opts.textureKind !== 'none') {
        toonMat.map = procTex;
      } else {
        toonMat.map = paintTex ?? orig.map ?? null;
      }
      if (paintTex && opts.textureKind === 'none') {
        toonMat.color.setHex(0xffffff);
      }
      toonMat.needsUpdate = true;
      mesh.material = toonMat;
    } else {
      mesh.material = mesh.userData._origMat;
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (mat && 'map' in mat) {
        if (!mesh.userData._origMapSaved) {
          mesh.userData._origMap = mat.map ?? null;
          mesh.userData._origMapSaved = true;
        }
        const paintTex = (mesh.userData?._paintTex as THREE.Texture | undefined) ?? null;
        mat.map = opts.textureKind !== 'none' ? procTex : (paintTex ?? mesh.userData._origMap);
        if (paintTex && 'color' in mat && mat.color instanceof THREE.Color && opts.textureKind === 'none') {
          mat.color.setHex(0xffffff);
        }
        if ('vertexColors' in mat) {
          mat.vertexColors = hasVertexColors;
        }
        mat.needsUpdate = true;
      }
    }

    let outlinePeer = mesh.userData._gameOutlinePeer as THREE.Mesh | undefined;
    if (opts.outlineEnabled && !isAlphaCard) {
      if (!outlinePeer) {
        const outMat = createInvertedHullOutlineMaterial(opts.outlineColor, opts.outlineWidth);
        if ((mesh as any).isSkinnedMesh) {
          const skSrc = mesh as THREE.SkinnedMesh;
          const skOut = new THREE.SkinnedMesh(mesh.geometry, outMat);
          skOut.bind(skSrc.skeleton, skSrc.bindMatrix);
          outlinePeer = skOut;
        } else {
          outlinePeer = new THREE.Mesh(mesh.geometry, outMat);
        }
        outlinePeer.userData.isGameOutlineShell = true;
        outlinePeer.castShadow = false;
        outlinePeer.receiveShadow = false;
        outlinePeer.frustumCulled = false;
        if ((mesh as any).isSkinnedMesh) {
          outlinePeer.position.copy(mesh.position);
          outlinePeer.rotation.copy(mesh.rotation);
          outlinePeer.scale.copy(mesh.scale);
          mesh.parent?.add(outlinePeer);
        } else {
          mesh.add(outlinePeer);
        }
        mesh.userData._gameOutlinePeer = outlinePeer;
      }
      outlinePeer.visible = mesh.visible;
      const outMat = outlinePeer.material as THREE.MeshBasicMaterial;
      outMat.color.copy(outlineCol);
      if (outMat.userData.outlineUniforms) {
        outMat.userData.outlineUniforms.uOutlineWidth.value = opts.outlineWidth;
      }
    } else if (outlinePeer) {
      outlinePeer.visible = false;
    }
  }
}

export function ensureVertexColors(
  geo: THREE.BufferGeometry,
  baseColorHex = '#dbe4f0'
): THREE.BufferAttribute {
  const existing = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (existing) return existing;
  const pos = geo.getAttribute('position');
  const col = new THREE.Color(baseColorHex);
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    arr[i * 3] = col.r;
    arr[i * 3 + 1] = col.g;
    arr[i * 3 + 2] = col.b;
  }
  const attr = new THREE.BufferAttribute(arr, 3);
  geo.setAttribute('color', attr);
  return attr;
}

// ============================================================================
// SDF SURFACE-NET GENERATOR: SEAMLESS UNIFIED BODIES, HEAD/HAND & GARMENTS
// ============================================================================

type SDFSampleFn = (x: number, y: number, z: number) => number;

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function sdCapsule(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  rA: number,
  rB: number
): number {
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const baLenSq = bax * bax + bay * bay + baz * baz || 1e-6;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / baLenSq));
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  const dz = paz - baz * h;
  const r = rA + (rB - rA) * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

function sdEllipsoid(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number
): number {
  const qx = (px - cx) / rx;
  const qy = (py - cy) / ry;
  const qz = (pz - cz) / rz;
  const k0 = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1e-6;
  const kx = qx / rx;
  const ky = qy / ry;
  const kz = qz / rz;
  const k1 = Math.sqrt(kx * kx + ky * ky + kz * kz) || 1e-6;
  return (k0 * (k0 - 1.0)) / k1;
}

/**
 * Builds a clean, watertight, outward-oriented triangle mesh from any SDF using
 * an indexed Surface Net + Taubin anti-shrink smoothing.
 * Produces ZERO seam lines across limbs, torso, head, or garments!
 */
function buildSurfaceNetGeometry(
  sdf: SDFSampleFn,
  boundsMin: [number, number, number],
  boundsMax: [number, number, number],
  nx: number,
  ny: number,
  nz: number,
  smoothIters = 2
): THREE.BufferGeometry {
  const dx = (boundsMax[0] - boundsMin[0]) / (nx - 1);
  const dy = (boundsMax[1] - boundsMin[1]) / (ny - 1);
  const dz = (boundsMax[2] - boundsMin[2]) / (nz - 1);

  const grid = new Float32Array(nx * ny * nz);
  const gIdx = (x: number, y: number, z: number) => (z * ny + y) * nx + x;

  for (let z = 0; z < nz; z++) {
    const wz = boundsMin[2] + z * dz;
    for (let y = 0; y < ny; y++) {
      const wy = boundsMin[1] + y * dy;
      for (let x = 0; x < nx; x++) {
        const wx = boundsMin[0] + x * dx;
        grid[gIdx(x, y, z)] = sdf(wx, wy, wz);
      }
    }
  }

  const cellVertIdx = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cIdx = (x: number, y: number, z: number) => (z * (ny - 1) + y) * (nx - 1) + x;

  const verts: number[] = [];
  const edgeCorners: [number, number][] = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const cornerOffsets = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ];
  const cornerVals = new Float32Array(8);

  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = cornerOffsets[c];
          const val = grid[gIdx(x + ox, y + oy, z + oz)];
          cornerVals[c] = val;
          if (val <= 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let sx = 0;
        let sy = 0;
        let sz = 0;
        let hits = 0;
        for (const [a, b] of edgeCorners) {
          const va = cornerVals[a];
          const vb = cornerVals[b];
          if ((va <= 0) === (vb <= 0)) continue;
          const t = va / (va - vb || 1e-6);
          const ca = cornerOffsets[a];
          const cb = cornerOffsets[b];
          sx += x + ca[0] + (cb[0] - ca[0]) * t;
          sy += y + ca[1] + (cb[1] - ca[1]) * t;
          sz += z + ca[2] + (cb[2] - ca[2]) * t;
          hits++;
        }
        if (hits === 0) continue;

        const vid = verts.length / 3;
        cellVertIdx[cIdx(x, y, z)] = vid;
        verts.push(
          boundsMin[0] + (sx / hits) * dx,
          boundsMin[1] + (sy / hits) * dy,
          boundsMin[2] + (sz / hits) * dz
        );
      }
    }
  }

  const indices: number[] = [];
  const eps = Math.min(dx, dy, dz) * 0.5;

  const pushOrientedTri = (i0: number, i1: number, i2: number) => {
    const x0 = verts[i0 * 3], y0 = verts[i0 * 3 + 1], z0 = verts[i0 * 3 + 2];
    const x1 = verts[i1 * 3], y1 = verts[i1 * 3 + 1], z1 = verts[i1 * 3 + 2];
    const x2 = verts[i2 * 3], y2 = verts[i2 * 3 + 1], z2 = verts[i2 * 3 + 2];

    const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0;
    const e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
    const nxT = e1y * e2z - e1z * e2y;
    const nyT = e1z * e2x - e1x * e2z;
    const nzT = e1x * e2y - e1y * e2x;

    const cx = (x0 + x1 + x2) / 3;
    const cy = (y0 + y1 + y2) / 3;
    const cz = (z0 + z1 + z2) / 3;
    const gx = sdf(cx + eps, cy, cz) - sdf(cx - eps, cy, cz);
    const gy = sdf(cx, cy + eps, cz) - sdf(cx, cy - eps, cz);
    const gz = sdf(cx, cy, cz + eps) - sdf(cx, cy, cz - eps);

    if (nxT * gx + nyT * gy + nzT * gz < 0) {
      indices.push(i0, i2, i1);
    } else {
      indices.push(i0, i1, i2);
    }
  };

  // Emit quads on every crossing grid edge
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const d0 = grid[gIdx(x, y, z)];
        // X-edge (x -> x+1)
        if (x < nx - 1 && (d0 <= 0) !== (grid[gIdx(x + 1, y, z)] <= 0)) {
          const v0 = cellVertIdx[cIdx(x, y - 1, z - 1)];
          const v1 = cellVertIdx[cIdx(x, y, z - 1)];
          const v2 = cellVertIdx[cIdx(x, y, z)];
          const v3 = cellVertIdx[cIdx(x, y - 1, z)];
          if (v0 >= 0 && v1 >= 0 && v2 >= 0 && v3 >= 0) {
            pushOrientedTri(v0, v1, v2);
            pushOrientedTri(v0, v2, v3);
          }
        }
        // Y-edge (y -> y+1)
        if (y < ny - 1 && (d0 <= 0) !== (grid[gIdx(x, y + 1, z)] <= 0)) {
          const v0 = cellVertIdx[cIdx(x - 1, y, z - 1)];
          const v1 = cellVertIdx[cIdx(x, y, z - 1)];
          const v2 = cellVertIdx[cIdx(x, y, z)];
          const v3 = cellVertIdx[cIdx(x - 1, y, z)];
          if (v0 >= 0 && v1 >= 0 && v2 >= 0 && v3 >= 0) {
            pushOrientedTri(v0, v1, v2);
            pushOrientedTri(v0, v2, v3);
          }
        }
        // Z-edge (z -> z+1)
        if (z < nz - 1 && (d0 <= 0) !== (grid[gIdx(x, y, z + 1)] <= 0)) {
          const v0 = cellVertIdx[cIdx(x - 1, y - 1, z)];
          const v1 = cellVertIdx[cIdx(x, y - 1, z)];
          const v2 = cellVertIdx[cIdx(x, y, z)];
          const v3 = cellVertIdx[cIdx(x - 1, y, z)];
          if (v0 >= 0 && v1 >= 0 && v2 >= 0 && v3 >= 0) {
            pushOrientedTri(v0, v1, v2);
            pushOrientedTri(v0, v2, v3);
          }
        }
      }
    }
  }

  // Taubin smoothing (shrink-free) to eliminate blocky grid facets
  const vCount = verts.length / 3;
  if (smoothIters > 0 && vCount > 0) {
    const neighbors: Set<number>[] = Array.from({ length: vCount }, () => new Set<number>());
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      neighbors[a].add(b); neighbors[a].add(c);
      neighbors[b].add(a); neighbors[b].add(c);
      neighbors[c].add(a); neighbors[c].add(b);
    }

    const pos = new Float32Array(verts);
    const tmp = new Float32Array(verts.length);
    const smoothStep = (factor: number) => {
      for (let i = 0; i < vCount; i++) {
        const nb = neighbors[i];
        if (nb.size === 0) {
          tmp[i * 3] = pos[i * 3];
          tmp[i * 3 + 1] = pos[i * 3 + 1];
          tmp[i * 3 + 2] = pos[i * 3 + 2];
          continue;
        }
        let ax = 0, ay = 0, az = 0;
        nb.forEach((n) => {
          ax += pos[n * 3];
          ay += pos[n * 3 + 1];
          az += pos[n * 3 + 2];
        });
        const inv = 1 / nb.size;
        tmp[i * 3] = pos[i * 3] + (ax * inv - pos[i * 3]) * factor;
        tmp[i * 3 + 1] = pos[i * 3 + 1] + (ay * inv - pos[i * 3 + 1]) * factor;
        tmp[i * 3 + 2] = pos[i * 3 + 2] + (az * inv - pos[i * 3 + 2]) * factor;
      }
      pos.set(tmp);
    };

    for (let it = 0; it < smoothIters; it++) {
      smoothStep(0.45);
      smoothStep(-0.46);
    }

    for (let i = 0; i < verts.length; i++) verts[i] = pos[i];
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);

  // Cylindrical UVs for procedural fabric/hatch textures
  const uvs = new Float32Array(vCount * 2);
  const bSpanY = Math.max(0.1, boundsMax[1] - boundsMin[1]);
  for (let i = 0; i < vCount; i++) {
    const vx = verts[i * 3];
    const vy = verts[i * 3 + 1];
    const vz = verts[i * 3 + 2];
    uvs[i * 2] = (Math.atan2(vx, vz) / (Math.PI * 2)) + 0.5;
    uvs[i * 2 + 1] = (vy - boundsMin[1]) / bSpanY;
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

function humanoidBodySDF(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  // Pelvis + Torso + Chest + Neck
  let d = sdEllipsoid(x, y, z, 0, 0.98, 0, 0.145, 0.12, 0.11);
  d = smin(d, sdCapsule(x, y, z, 0, 1.0, 0, 0, 1.43, 0, 0.12, 0.165), 0.08);
  d = smin(d, sdEllipsoid(x, y, z, 0, 1.38, 0.02, 0.19, 0.14, 0.12), 0.07);
  // Neck & Anime Head
  d = smin(d, sdCapsule(x, y, z, 0, 1.5, 0, 0, 1.63, 0, 0.056, 0.052), 0.04);
  const headBase = sdEllipsoid(x, y, z, 0, 1.78, 0.01, 0.135, 0.165, 0.142);
  const jawChin = sdCapsule(x, y, z, 0, 1.72, 0.02, 0, 1.64, 0.05, 0.095, 0.042);
  d = smin(d, smin(headBase, jawChin, 0.04), 0.035);
  // Arms (Symmetric L/R via ax)
  const shoulder = sdCapsule(ax, y, z, 0.15, 1.48, 0, 0.25, 1.46, 0, 0.068, 0.054);
  const upperArm = sdCapsule(ax, y, z, 0.25, 1.46, 0, 0.28, 1.18, 0, 0.052, 0.044);
  const foreArm = sdCapsule(ax, y, z, 0.28, 1.18, 0, 0.30, 0.90, 0.02, 0.043, 0.034);
  const hand = sdEllipsoid(ax, y, z, 0.30, 0.84, 0.02, 0.032, 0.065, 0.044);
  d = smin(d, smin(smin(shoulder, upperArm, 0.04), smin(foreArm, hand, 0.03), 0.035), 0.05);
  // Legs + Feet
  const thigh = sdCapsule(ax, y, z, 0.105, 0.94, 0, 0.11, 0.50, 0, 0.074, 0.056);
  const shin = sdCapsule(ax, y, z, 0.11, 0.50, 0, 0.11, 0.08, 0, 0.054, 0.038);
  const foot = sdCapsule(ax, y, z, 0.11, 0.045, 0.0, 0.11, 0.04, 0.14, 0.042, 0.036);
  d = smin(d, smin(smin(thigh, shin, 0.035), foot, 0.03), 0.055);
  return d;
}

function quadrupedBodySDF(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = sdEllipsoid(x, y, z, 0, 0.78, -0.36, 0.17, 0.16, 0.2);
  d = smin(d, sdCapsule(x, y, z, 0, 0.78, -0.35, 0, 0.80, 0.28, 0.14, 0.19), 0.08);
  d = smin(d, sdCapsule(x, y, z, 0, 0.86, 0.26, 0, 1.06, 0.44, 0.11, 0.085), 0.06);
  d = smin(d, sdEllipsoid(x, y, z, 0, 1.11, 0.54, 0.11, 0.10, 0.16), 0.04);
  const snout = sdCapsule(x, y, z, 0, 1.09, 0.56, 0, 1.06, 0.74, 0.07, 0.045);
  const ear = sdCapsule(ax, y, z, 0.07, 1.18, 0.48, 0.10, 1.32, 0.44, 0.032, 0.01);
  d = smin(d, smin(snout, ear, 0.02), 0.03);
  // Tail
  const tail = sdCapsule(x, y, z, 0, 0.82, -0.52, 0, 0.64, -0.96, 0.055, 0.022);
  d = smin(d, tail, 0.05);
  // Front & Back Legs
  const frontLeg = sdCapsule(ax, y, z, 0.16, 0.74, 0.26, 0.16, 0.06, 0.28, 0.056, 0.036);
  const frontPaw = sdEllipsoid(ax, y, z, 0.16, 0.04, 0.31, 0.048, 0.036, 0.072);
  const backLeg = sdCapsule(ax, y, z, 0.16, 0.76, -0.38, 0.16, 0.06, -0.38, 0.07, 0.038);
  const backPaw = sdEllipsoid(ax, y, z, 0.16, 0.04, -0.34, 0.048, 0.036, 0.075);
  d = smin(d, smin(frontLeg, frontPaw, 0.025), 0.05);
  d = smin(d, smin(backLeg, backPaw, 0.025), 0.05);
  return d;
}

function monsterBodySDF(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = sdEllipsoid(x, y, z, 0, 1.02, 0, 0.19, 0.15, 0.16);
  d = smin(d, sdCapsule(x, y, z, 0, 1.06, 0, 0, 1.56, 0.08, 0.15, 0.27), 0.1);
  d = smin(d, sdEllipsoid(x, y, z, 0, 1.66, 0.14, 0.15, 0.15, 0.18), 0.06);
  const horn = sdCapsule(ax, y, z, 0.11, 1.78, 0.12, 0.22, 2.02, 0.02, 0.042, 0.012);
  d = smin(d, horn, 0.03);
  // Heavy Long Arms
  const arm = sdCapsule(ax, y, z, 0.24, 1.54, 0.06, 0.42, 0.84, 0.12, 0.088, 0.062);
  const claw = sdEllipsoid(ax, y, z, 0.42, 0.76, 0.14, 0.068, 0.09, 0.08);
  d = smin(d, smin(arm, claw, 0.04), 0.06);
  // Thick Legs & Tail
  const leg = sdCapsule(ax, y, z, 0.15, 0.98, 0, 0.16, 0.08, 0, 0.095, 0.058);
  const foot = sdEllipsoid(ax, y, z, 0.16, 0.05, 0.07, 0.075, 0.048, 0.12);
  const tail = sdCapsule(x, y, z, 0, 0.98, -0.14, 0, 0.62, -0.78, 0.085, 0.024);
  d = smin(d, smin(leg, foot, 0.035), 0.06);
  d = smin(d, tail, 0.06);
  return d;
}

/**
 * Generates ONE continuous, seamless, sculptable watertight body mesh matching the active Rig archetype!
 */
export function createUnifiedBodySculptMesh(
  archetype: RigArchetypeId,
  baseColorHex = '#e2d4cc'
): { mesh: THREE.Mesh; label: string } {
  let geo: THREE.BufferGeometry;
  let label = 'Corpo Único Sem Costura';

  if (archetype === 'quadruped') {
    geo = buildSurfaceNetGeometry(
      quadrupedBodySDF,
      [-0.36, -0.04, -1.06],
      [0.36, 1.42, 0.84],
      28,
      36,
      44,
      2
    );
    label = 'Corpo Único Quadrúpede';
  } else if (archetype === 'monster') {
    geo = buildSurfaceNetGeometry(
      monsterBodySDF,
      [-0.58, -0.04, -0.88],
      [0.58, 2.12, 0.44],
      34,
      48,
      34,
      2
    );
    label = 'Corpo Único Monstro';
  } else {
    geo = buildSurfaceNetGeometry(
      humanoidBodySDF,
      [-0.46, -0.04, -0.26],
      [0.46, 2.02, 0.28],
      36,
      54,
      24,
      2
    );
    label = 'Corpo Único Humanóide';
  }

  ensureVertexColors(geo, '#ffffff');
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColorHex),
    roughness: 0.56,
    metalness: 0.04,
    vertexColors: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.layers.enable(1);
  mesh.userData.isSculptable = true;
  mesh.userData.modularSlot = 'corpo';
  mesh.userData.partLabel = label;
  return { mesh, label };
}

/**
 * Generates a fitted modular garment/armor mesh hugging the unified humanoid body at +thickness offset!
 * Can be sculpted freely and automatically receives smooth skin weights from the body!
 */
export function createModularGarmentMesh(
  slot: ModularSlotId,
  baseColorHex = '#4f8ff7'
): { mesh: THREE.Mesh; label: string } {
  let geo: THREE.BufferGeometry;
  let label = `Roupa (${slot})`;
  const pad = 0.026;

  if (slot === 'torso') {
    const sdf: SDFSampleFn = (x, y, z) => {
      const bodyD = humanoidBodySDF(x, y, z) - pad;
      // Crop between waist and collar + short sleeves
      const clipBottom = 0.94 - y;
      const clipTop = y - 1.54;
      const clipArms = Math.abs(x) - 0.31;
      return Math.max(bodyD, clipBottom, clipTop, clipArms);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.36, 0.88, -0.25], [0.36, 1.60, 0.25], 28, 30, 22, 2);
    label = 'Túnica / Armadura Torso';
  } else if (slot === 'pernas') {
    const sdf: SDFSampleFn = (x, y, z) => {
      const bodyD = humanoidBodySDF(x, y, z) - pad;
      const clipTop = y - 1.02;
      const clipBottom = 0.34 - y;
      return Math.max(bodyD, clipTop, clipBottom);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.28, 0.30, -0.24], [0.28, 1.08, 0.24], 26, 30, 20, 2);
    label = 'Calça / Grevas';
  } else if (slot === 'botas') {
    const sdf: SDFSampleFn = (x, y, z) => {
      const bodyD = humanoidBodySDF(x, y, z) - (pad + 0.008);
      const clipTop = y - 0.42;
      return Math.max(bodyD, clipTop);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.24, -0.04, -0.18], [0.24, 0.48, 0.26], 24, 24, 22, 2);
    label = 'Botas Modulares';
  } else if (slot === 'luvas') {
    const sdf: SDFSampleFn = (x, y, z) => {
      const bodyD = humanoidBodySDF(x, y, z) - 0.022;
      const clipTop = y - 1.12;
      const clipCenter = 0.22 - Math.abs(x);
      return Math.max(bodyD, clipTop, clipCenter);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.42, 0.72, -0.16], [0.42, 1.18, 0.18], 32, 22, 16, 2);
    label = 'Luvas / Manoplas';
  } else if (slot === 'capa') {
    // Flowing cape anchored around upper shoulders & falling along back (-Z)
    const sdf: SDFSampleFn = (x, y, z) => {
      const collar = sdCapsule(Math.abs(x), y, z, 0, 1.50, -0.08, 0.24, 1.46, -0.08, 0.055, 0.04);
      const sheet = sdEllipsoid(x, y, z, 0, 0.92, -0.18 - (1.46 - y) * 0.14, 0.32 + (1.46 - y) * 0.14, 0.56, 0.025);
      return smin(collar, sheet, 0.04);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.52, 0.30, -0.42], [0.52, 1.62, 0.02], 26, 34, 18, 2);
    label = 'Capa Modular';
  } else if (slot === 'intima') {
    const sdf: SDFSampleFn = (x, y, z) => {
      const bodyD = humanoidBodySDF(x, y, z) - 0.014;
      const clipTop = y - 1.01;
      const clipBottom = 0.78 - y;
      return Math.max(bodyD, clipTop, clipBottom);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.26, 0.75, -0.22], [0.26, 1.05, 0.22], 22, 16, 18, 2);
    label = 'Íntima (Base)';
  } else if (slot === 'cabelo_tras') {
    const sdf: SDFSampleFn = (x, y, z) => {
      const crown = sdEllipsoid(x, y, z, 0, 1.84, -0.05, 0.22, 0.16, 0.20);
      const tail = sdCapsule(x, y, z, 0, 1.78, -0.17, 0, 1.32, -0.23, 0.16, 0.07);
      return smin(crown, tail, 0.05);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.28, 1.22, -0.36], [0.28, 2.04, 0.18], 22, 28, 22, 2);
    label = 'Cabelo Trás';
  } else if (slot === 'franja') {
    const sdf: SDFSampleFn = (x, y, z) => {
      const s1 = sdCapsule(x, y, z, -0.08, 1.90, 0.14, -0.11, 1.72, 0.18, 0.045, 0.015);
      const s2 = sdCapsule(x, y, z, 0.0, 1.92, 0.16, 0.0, 1.73, 0.19, 0.05, 0.014);
      const s3 = sdCapsule(x, y, z, 0.08, 1.90, 0.14, 0.11, 1.72, 0.18, 0.045, 0.015);
      return smin(smin(s1, s2, 0.025), s3, 0.025);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.22, 1.66, 0.04], [0.22, 1.99, 0.28], 22, 18, 14, 2);
    label = 'Franja Frontal';
  } else if (slot === 'cabeca' || slot === 'cabelo_topo') {
    // Helmet / Hat / Hair cap
    const sdf: SDFSampleFn = (x, y, z) => {
      const bodyD = humanoidBodySDF(x, y, z) - 0.032;
      const clipBottom = 1.76 - y;
      return Math.max(bodyD, clipBottom);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.24, 1.70, -0.24], [0.24, 2.04, 0.24], 24, 20, 24, 2);
    label = slot === 'cabelo_topo' ? 'Cabelo Topo' : 'Elmo / Cabeça';
  } else {
    // Custom expandable modular wearable (pauldrons / chest amulet / accessory shell)
    const sdf: SDFSampleFn = (x, y, z) => {
      const bodyD = humanoidBodySDF(x, y, z) - 0.03;
      const clipTop = y - 1.54;
      const clipBottom = 1.24 - y;
      return Math.max(bodyD, clipTop, clipBottom);
    };
    geo = buildSurfaceNetGeometry(sdf, [-0.36, 1.20, -0.22], [0.36, 1.58, 0.22], 26, 22, 20, 2);
    label = `Modular (${slot})`;
  }

  ensureVertexColors(geo, '#ffffff');
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColorHex),
    roughness: 0.52,
    metalness: 0.1,
    vertexColors: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.layers.enable(1);
  mesh.userData.isSculptable = true;
  mesh.userData.modularSlot = slot;
  mesh.userData.partLabel = label;
  return { mesh, label };
}

/**
 * Creates subdivided, sculpt-ready primitives or focused single parts (Head/Face only, Hand only, Blade).
 */
export function createSculptPrimitiveMesh(
  kind: SculptPrimitiveKind,
  baseColorHex = '#d8dee9',
  slot: ModularSlotId = 'generico'
): { mesh: THREE.Mesh; label: string } {
  let geo: THREE.BufferGeometry;
  let label = 'Peça 3D';

  if (kind === 'sphere') {
    geo = new THREE.SphereGeometry(0.42, 42, 32);
    label = 'Esfera Esculpível';
  } else if (kind === 'head_base') {
    // Detailed seamless anime head + brow + nose ridge + ears
    const headSDF: SDFSampleFn = (x, y, z) => {
      const ax = Math.abs(x);
      let d = sdEllipsoid(x, y, z, 0, 0.06, 0, 0.24, 0.28, 0.25);
      const jaw = sdCapsule(x, y, z, 0, -0.02, 0.03, 0, -0.22, 0.11, 0.16, 0.065);
      d = smin(d, jaw, 0.05);
      const nose = sdCapsule(x, y, z, 0, 0.04, 0.23, 0, -0.04, 0.27, 0.025, 0.018);
      d = smin(d, nose, 0.022);
      const ear = sdEllipsoid(ax, y, z, 0.24, -0.01, -0.02, 0.032, 0.075, 0.045);
      d = smin(d, ear, 0.02);
      return d;
    };
    geo = buildSurfaceNetGeometry(headSDF, [-0.34, -0.34, -0.32], [0.34, 0.38, 0.34], 32, 34, 32, 2);
    label = 'Só Cabeça / Rosto';
    slot = 'cabeca';
  } else if (kind === 'hand_detailed') {
    // Seamless sculpted hand with palm, thumb & 4 fingers ready for close-up sculpting!
    const handSDF: SDFSampleFn = (x, y, z) => {
      let d = sdEllipsoid(x, y, z, 0, 0, 0, 0.14, 0.17, 0.055);
      const thumb = sdCapsule(x, y, z, 0.11, -0.06, 0.02, 0.22, 0.08, 0.05, 0.034, 0.024);
      const idx = sdCapsule(x, y, z, 0.09, 0.14, 0, 0.10, 0.34, 0, 0.026, 0.02);
      const mid = sdCapsule(x, y, z, 0.03, 0.15, 0, 0.03, 0.37, 0, 0.027, 0.02);
      const rng = sdCapsule(x, y, z, -0.03, 0.14, 0, -0.03, 0.34, 0, 0.026, 0.019);
      const pnk = sdCapsule(x, y, z, -0.09, 0.12, 0, -0.10, 0.28, 0, 0.023, 0.017);
      d = smin(d, thumb, 0.03);
      d = smin(d, smin(smin(idx, mid, 0.02), smin(rng, pnk, 0.02), 0.02), 0.03);
      return d;
    };
    geo = buildSurfaceNetGeometry(handSDF, [-0.20, -0.24, -0.12], [0.28, 0.44, 0.14], 28, 36, 18, 2);
    label = 'Só Mão Detalhada';
    slot = 'luvas';
  } else if (kind === 'torso_base') {
    geo = new THREE.BoxGeometry(0.65, 0.85, 0.36, 14, 18, 10);
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const waist = 1 - 0.18 * Math.exp(-Math.pow((v.y + 0.12) * 3.5, 2));
      v.x *= waist;
      v.z *= waist * (1 + 0.14 * Math.max(0, v.y));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    label = 'Torso Base';
    slot = 'torso';
  } else if (kind === 'capsule') {
    geo = new THREE.CapsuleGeometry(0.2, 0.56, 16, 28);
    label = 'Cápsula / Membro';
  } else if (kind === 'cylinder') {
    geo = new THREE.CylinderGeometry(0.24, 0.24, 0.84, 30, 18);
    label = 'Cilindro Esculpível';
  } else {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.45);
    shape.lineTo(0.06, -0.45);
    shape.lineTo(0.055, 0.38);
    shape.lineTo(0, 0.54);
    shape.lineTo(-0.055, 0.38);
    shape.lineTo(-0.06, -0.45);
    shape.closePath();
    geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 4,
      bevelSize: 0.014,
      bevelThickness: 0.012,
    });
    geo.center();
    label = 'Lâmina / Espada';
    slot = 'arma';
  }

  ensureVertexColors(geo, '#ffffff');
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColorHex),
    roughness: 0.55,
    metalness: 0.08,
    vertexColors: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.layers.enable(1);
  mesh.userData.isSculptable = true;
  mesh.userData.modularSlot = slot;
  mesh.userData.partLabel = label;
  return { mesh, label };
}

// ============================================================================
// SCULPTING & VERTEX COLOR PAINTING BRUSH
// ============================================================================

const _localPt = new THREE.Vector3();
const _localMirror = new THREE.Vector3();
const _localDelta = new THREE.Vector3();
const _vPos = new THREE.Vector3();
const _vNorm = new THREE.Vector3();
const _avgNorm = new THREE.Vector3();
const _invMat = new THREE.Matrix4();
const _paintCol = new THREE.Color();

export function applySculptBrushToMesh(
  mesh: THREE.Mesh,
  worldHitPoint: THREE.Vector3,
  brushMode: SculptBrushOnlyMode,
  radius: number,
  strength: number,
  mirrorX: boolean,
  paintColorHex: string,
  worldGrabDelta?: THREE.Vector3
): boolean {
  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr) return false;
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;

  mesh.updateMatrixWorld(true);
  _invMat.copy(mesh.matrixWorld).invert();
  _localPt.copy(worldHitPoint).applyMatrix4(_invMat);

  const avgScale =
    (Math.abs(mesh.scale.x) + Math.abs(mesh.scale.y) + Math.abs(mesh.scale.z)) / 3 || 1;
  const localRadius = Math.max(0.012, radius / avgScale);

  if (worldGrabDelta) {
    _localDelta.copy(worldGrabDelta).transformDirection(_invMat);
    const len = worldGrabDelta.length() / avgScale;
    _localDelta.multiplyScalar(len);
  }

  _localMirror.set(-_localPt.x, _localPt.y, _localPt.z);

  const falloffCos = (dist: number, r: number) =>
    dist >= r ? 0 : 0.5 * (1 + Math.cos((Math.PI * dist) / r));

  // Fine-brush guarantee: if brush is smaller than triangle spacing, find nearest vertex within 2.8*r
  let effectiveRadius = localRadius;
  let nearestPrimaryIdx = -1;
  let nearestPrimaryDist = Infinity;
  let nearestMirrorIdx = -1;
  let nearestMirrorDist = Infinity;
  let anyInside = false;

  for (let i = 0; i < posAttr.count; i++) {
    _vPos.fromBufferAttribute(posAttr, i);
    const dP = _vPos.distanceTo(_localPt);
    if (dP < effectiveRadius) anyInside = true;
    if (dP < nearestPrimaryDist) {
      nearestPrimaryDist = dP;
      nearestPrimaryIdx = i;
    }
    if (mirrorX) {
      const dM = _vPos.distanceTo(_localMirror);
      if (dM < effectiveRadius) anyInside = true;
      if (dM < nearestMirrorDist) {
        nearestMirrorDist = dM;
        nearestMirrorIdx = i;
      }
    }
  }

  if (!anyInside) {
    const snapLimit = Math.max(localRadius * 2.8, 0.085);
    const minHit = Math.min(nearestPrimaryDist, mirrorX ? nearestMirrorDist : Infinity);
    if (minHit > snapLimit) return false;
    effectiveRadius = minHit * 1.35 + 0.004;
  }

  if (brushMode === 'paint') {
    const colAttr = ensureVertexColors(geo, '#ffffff');
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (mat && 'vertexColors' in mat && !mat.vertexColors) {
      mat.vertexColors = true;
      mat.needsUpdate = true;
    }
    _paintCol.set(paintColorHex);
    const alpha = Math.min(1, strength * 1.4);

    let changed = false;
    for (let i = 0; i < posAttr.count; i++) {
      _vPos.fromBufferAttribute(posAttr, i);
      const dP = _vPos.distanceTo(_localPt);
      const dM = mirrorX ? _vPos.distanceTo(_localMirror) : Infinity;
      const dMin = Math.min(dP, dM);
      if (dMin >= effectiveRadius) continue;
      const w = Math.pow(Math.max(0, 1 - dMin / effectiveRadius), 1.35) * alpha;
      const r = colAttr.getX(i);
      const g = colAttr.getY(i);
      const b = colAttr.getZ(i);
      colAttr.setXYZ(
        i,
        r + (_paintCol.r - r) * w,
        g + (_paintCol.g - g) * w,
        b + (_paintCol.b - b) * w
      );
      changed = true;
    }
    if (changed) colAttr.needsUpdate = true;
    return changed;
  }

  // Compute primary average normal strictly from primary hit region (never mixed with mirror)
  _avgNorm.set(0, 0, 0);
  let primaryCount = 0;
  for (let i = 0; i < posAttr.count; i++) {
    _vPos.fromBufferAttribute(posAttr, i);
    if (_vPos.distanceTo(_localPt) < effectiveRadius) {
      _vNorm.fromBufferAttribute(normAttr, i);
      _avgNorm.add(_vNorm);
      primaryCount++;
    }
  }
  if (primaryCount === 0 && nearestPrimaryIdx >= 0) {
    _avgNorm.fromBufferAttribute(normAttr, nearestPrimaryIdx);
  }
  if (_avgNorm.lengthSq() > 1e-6) _avgNorm.normalize();
  else _avgNorm.set(0, 1, 0);

  // Proportional step so fine small brushes carve delicate features cleanly without spiking
  const radiusFactor = Math.max(0.24, Math.min(1.35, effectiveRadius / 0.16));

  if (brushMode === 'smooth') {
    const collectCentroid = (center: THREE.Vector3) => {
      let cx = 0, cy = 0, cz = 0, cnt = 0;
      for (let i = 0; i < posAttr.count; i++) {
        _vPos.fromBufferAttribute(posAttr, i);
        if (_vPos.distanceTo(center) < effectiveRadius) {
          cx += _vPos.x;
          cy += _vPos.y;
          cz += _vPos.z;
          cnt++;
        }
      }
      return cnt > 0 ? { cx: cx / cnt, cy: cy / cnt, cz: cz / cnt, cnt } : null;
    };

    const cP = collectCentroid(_localPt);
    const cM = mirrorX ? collectCentroid(_localMirror) : null;
    const factor = Math.min(0.62, strength * 0.52);

    for (let i = 0; i < posAttr.count; i++) {
      _vPos.fromBufferAttribute(posAttr, i);
      const wP = cP ? falloffCos(_vPos.distanceTo(_localPt), effectiveRadius) : 0;
      const wM = cM ? falloffCos(_vPos.distanceTo(_localMirror), effectiveRadius) : 0;
      if (wP <= 0 && wM <= 0) continue;

      const wSum = wP + wM || 1;
      const tx =
        ((cP ? cP.cx * wP : 0) + (cM ? cM.cx * wM : 0)) / wSum;
      const ty =
        ((cP ? cP.cy * wP : 0) + (cM ? cM.cy * wM : 0)) / wSum;
      const tz =
        ((cP ? cP.cz * wP : 0) + (cM ? cM.cz * wM : 0)) / wSum;

      // Keep exact X=0 centerline symmetry when mirrorX is active
      const tMax = Math.max(wP, wM) * factor;
      const nextX =
        mirrorX && Math.abs(_vPos.x) < 1e-4
          ? 0
          : _vPos.x + (tx - _vPos.x) * tMax;
      posAttr.setXYZ(
        i,
        nextX,
        _vPos.y + (ty - _vPos.y) * tMax,
        _vPos.z + (tz - _vPos.z) * tMax
      );
    }
  } else if (brushMode === 'grab' && worldGrabDelta) {
    for (let i = 0; i < posAttr.count; i++) {
      _vPos.fromBufferAttribute(posAttr, i);
      const wP = falloffCos(_vPos.distanceTo(_localPt), effectiveRadius);
      const wM = mirrorX ? falloffCos(_vPos.distanceTo(_localMirror), effectiveRadius) : 0;
      if (wP <= 0 && wM <= 0) continue;

      // (wP - wM) guarantees zero X-drift along the centerline x = 0!
      const wYZ = Math.max(wP, wM);
      posAttr.setXYZ(
        i,
        _vPos.x + _localDelta.x * (wP - wM),
        _vPos.y + _localDelta.y * wYZ,
        _vPos.z + _localDelta.z * wYZ
      );
    }
  } else if (brushMode === 'snake_hook' && worldGrabDelta) {
    // Organic tapered stretch brush: ideal for hair strands, horns, fangs, ears & claws
    const taperBias = 0.72 + Math.min(0.4, strength * 0.35);
    for (let i = 0; i < posAttr.count; i++) {
      _vPos.fromBufferAttribute(posAttr, i);
      const rawP = falloffCos(_vPos.distanceTo(_localPt), effectiveRadius);
      const rawM = mirrorX ? falloffCos(_vPos.distanceTo(_localMirror), effectiveRadius) : 0;
      if (rawP <= 0 && rawM <= 0) continue;

      const wP = Math.pow(rawP, 1.55) * taperBias;
      const wM = Math.pow(rawM, 1.55) * taperBias;
      const wYZ = Math.max(wP, wM);
      posAttr.setXYZ(
        i,
        _vPos.x + _localDelta.x * (wP - wM),
        _vPos.y + _localDelta.y * wYZ,
        _vPos.z + _localDelta.z * wYZ
      );
    }
  } else if (brushMode === 'pinch') {
    // Pulls vertices tangentially toward brush center to sharpen hair tips, fangs, lips & blades
    const pinchAmt = Math.min(0.42, strength * 0.32);
    const liftAmt = strength * 0.012 * radiusFactor;
    for (let i = 0; i < posAttr.count; i++) {
      _vPos.fromBufferAttribute(posAttr, i);
      const wP = falloffCos(_vPos.distanceTo(_localPt), effectiveRadius);
      const wM = mirrorX ? falloffCos(_vPos.distanceTo(_localMirror), effectiveRadius) : 0;
      if (wP <= 0 && wM <= 0) continue;

      const wYZ = Math.max(wP, wM);
      const wSum = wP + wM || 1;
      const pullX =
        ((_localPt.x - _vPos.x) * wP + (mirrorX ? (_localMirror.x - _vPos.x) * wM : 0)) /
        wSum *
        wYZ *
        pinchAmt;
      const pullY =
        ((_localPt.y - _vPos.y) * wP + (mirrorX ? (_localMirror.y - _vPos.y) * wM : 0)) /
        wSum *
        wYZ *
        pinchAmt;
      const pullZ =
        ((_localPt.z - _vPos.z) * wP + (mirrorX ? (_localMirror.z - _vPos.z) * wM : 0)) /
        wSum *
        wYZ *
        pinchAmt;

      const nextX =
        mirrorX && Math.abs(_vPos.x) < 1e-4
          ? 0
          : _vPos.x + pullX + _avgNorm.x * liftAmt * (wP - wM);

      posAttr.setXYZ(
        i,
        nextX,
        _vPos.y + pullY + _avgNorm.y * liftAmt * wYZ,
        _vPos.z + pullZ + _avgNorm.z * liftAmt * wYZ
      );
    }
  } else if (brushMode === 'flatten') {
    const nxP = _avgNorm.x;
    const nyP = _avgNorm.y;
    const nzP = _avgNorm.z;
    const factor = Math.min(0.65, strength * 0.55);

    for (let i = 0; i < posAttr.count; i++) {
      _vPos.fromBufferAttribute(posAttr, i);
      const wP = falloffCos(_vPos.distanceTo(_localPt), effectiveRadius);
      const wM = mirrorX ? falloffCos(_vPos.distanceTo(_localMirror), effectiveRadius) : 0;
      if (wP <= 0 && wM <= 0) continue;

      let dx = 0, dy = 0, dz = 0;
      if (wP > 0) {
        const distPlane =
          (_vPos.x - _localPt.x) * nxP +
          (_vPos.y - _localPt.y) * nyP +
          (_vPos.z - _localPt.z) * nzP;
        dx -= nxP * distPlane * wP;
        dy -= nyP * distPlane * wP;
        dz -= nzP * distPlane * wP;
      }
      if (wM > 0) {
        const nxM = -nxP;
        const distPlaneM =
          (_vPos.x - _localMirror.x) * nxM +
          (_vPos.y - _localMirror.y) * nyP +
          (_vPos.z - _localMirror.z) * nzP;
        dx -= nxM * distPlaneM * wM;
        dy -= nyP * distPlaneM * wM;
        dz -= nzP * distPlaneM * wM;
      }
      const wSum = wP + wM || 1;
      const blend = Math.max(wP, wM) * factor;
      posAttr.setXYZ(
        i,
        _vPos.x + (dx / wSum) * blend,
        _vPos.y + (dy / wSum) * blend,
        _vPos.z + (dz / wSum) * blend
      );
    }
  } else if (brushMode === 'crease') {
    const disp = -strength * 0.045 * radiusFactor;
    const pinch = Math.min(0.32, strength * 0.24);
    for (let i = 0; i < posAttr.count; i++) {
      _vPos.fromBufferAttribute(posAttr, i);
      const wP = Math.pow(falloffCos(_vPos.distanceTo(_localPt), effectiveRadius), 1.4);
      const wM = mirrorX
        ? Math.pow(falloffCos(_vPos.distanceTo(_localMirror), effectiveRadius), 1.4)
        : 0;
      if (wP <= 0 && wM <= 0) continue;

      const wYZ = Math.max(wP, wM);
      const pinchX =
        (_localPt.x - _vPos.x) * wP * pinch +
        (mirrorX ? (_localMirror.x - _vPos.x) * wM * pinch : 0);
      const pinchY =
        ((_localPt.y - _vPos.y) * wP + (_localMirror.y - _vPos.y) * wM) /
        (wP + wM || 1) *
        wYZ *
        pinch;
      const pinchZ =
        ((_localPt.z - _vPos.z) * wP + (_localMirror.z - _vPos.z) * wM) /
        (wP + wM || 1) *
        wYZ *
        pinch;

      posAttr.setXYZ(
        i,
        _vPos.x + _avgNorm.x * disp * (wP - wM) + pinchX,
        _vPos.y + _avgNorm.y * disp * wYZ + pinchY,
        _vPos.z + _avgNorm.z * disp * wYZ + pinchZ
      );
    }
  } else {
    // inflate / carve with exact centerline zero-drift X-symmetry
    const sign = brushMode === 'carve' ? -1 : 1;
    const disp = sign * strength * 0.044 * radiusFactor;
    for (let i = 0; i < posAttr.count; i++) {
      _vPos.fromBufferAttribute(posAttr, i);
      const wP = falloffCos(_vPos.distanceTo(_localPt), effectiveRadius);
      const wM = mirrorX ? falloffCos(_vPos.distanceTo(_localMirror), effectiveRadius) : 0;
      if (wP <= 0 && wM <= 0) continue;

      const wYZ = Math.max(wP, wM);
      posAttr.setXYZ(
        i,
        _vPos.x + _avgNorm.x * disp * (wP - wM),
        _vPos.y + _avgNorm.y * disp * wYZ,
        _vPos.z + _avgNorm.z * disp * wYZ
      );
    }
  }

  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return true;
}

/**
 * Forces clean bilateral X-symmetry across x = 0 by snapping centerline vertices to x=0
 * and mutually averaging nearest mirrored +/-X vertex pairs.
 */
export function symmetrizeMeshX(mesh: THREE.Mesh): boolean {
  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr) return false;
  const colAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;

  const posIds: number[] = [];
  const negIds: number[] = [];
  const epsCenter = 0.01;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    if (Math.abs(x) <= epsCenter) {
      posAttr.setX(i, 0);
    } else if (x > epsCenter) {
      posIds.push(i);
    } else {
      negIds.push(i);
    }
  }

  const usedNeg = new Uint8Array(negIds.length);
  for (const pi of posIds) {
    const px = posAttr.getX(pi);
    const py = posAttr.getY(pi);
    const pz = posAttr.getZ(pi);

    let bestK = -1;
    let bestDSq = 0.045; // tolerance around mirror position
    for (let k = 0; k < negIds.length; k++) {
      if (usedNeg[k]) continue;
      const ni = negIds[k];
      const dx = posAttr.getX(ni) + px; // neg.x + pos.x ~ 0
      const dy = posAttr.getY(ni) - py;
      const dz = posAttr.getZ(ni) - pz;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < bestDSq) {
        bestDSq = dSq;
        bestK = k;
      }
    }

    if (bestK >= 0) {
      usedNeg[bestK] = 1;
      const ni = negIds[bestK];
      const avgAx = (Math.abs(px) + Math.abs(posAttr.getX(ni))) * 0.5;
      const avgY = (py + posAttr.getY(ni)) * 0.5;
      const avgZ = (pz + posAttr.getZ(ni)) * 0.5;
      posAttr.setXYZ(pi, avgAx, avgY, avgZ);
      posAttr.setXYZ(ni, -avgAx, avgY, avgZ);

      if (colAttr) {
        const cr = (colAttr.getX(pi) + colAttr.getX(ni)) * 0.5;
        const cg = (colAttr.getY(pi) + colAttr.getY(ni)) * 0.5;
        const cb = (colAttr.getZ(pi) + colAttr.getZ(ni)) * 0.5;
        colAttr.setXYZ(pi, cr, cg, cb);
        colAttr.setXYZ(ni, cr, cg, cb);
      }
    }
  }

  posAttr.needsUpdate = true;
  if (colAttr) colAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return true;
}

// ============================================================================
// REAL VERTEX WEIGHT PAINTING + HEATMAP OVERLAY ON SKINNED MESHES
// ============================================================================

function weightToHeatmapRGB(w: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, w));
  if (t < 0.001) return [0.09, 0.17, 0.42]; // dark blue (0 weight)
  if (t < 0.35) {
    const u = t / 0.35;
    return [0.09 * (1 - u) + 0.06 * u, 0.17 * (1 - u) + 0.72 * u, 0.42 * (1 - u) + 0.88 * u];
  }
  if (t < 0.7) {
    const u = (t - 0.35) / 0.35;
    return [0.06 * (1 - u) + 0.92 * u, 0.72 * (1 - u) + 0.8 * u, 0.88 * (1 - u) + 0.1 * u];
  }
  const u = (t - 0.7) / 0.3;
  return [0.92 * (1 - u) + 0.96 * u, 0.8 * (1 - u) + 0.18 * u, 0.1 * (1 - u) + 0.14 * u];
}

/**
 * Toggles live vertex weight heatmap colors on any SkinnedMesh for the chosen boneIndex.
 * Pass boneIndex = -1 to cleanly restore original character/garment colors.
 */
export function setWeightHeatmapDisplay(
  root: THREE.Object3D,
  boneIndex: number
) {
  root.traverse((obj: any) => {
    if (!obj.isSkinnedMesh || !obj.geometry || obj.userData?.isGameOutlineShell) return;
    const geo = obj.geometry as THREE.BufferGeometry;
    const pos = geo.getAttribute('position');
    const skinIdx = geo.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
    const skinWt = geo.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
    if (!pos || !skinIdx || !skinWt) return;

    if (boneIndex < 0) {
      if (obj.userData._savedWeightBaseColors) {
        const colAttr = ensureVertexColors(geo, '#ffffff');
        (colAttr.array as Float32Array).set(obj.userData._savedWeightBaseColors);
        colAttr.needsUpdate = true;
        delete obj.userData._savedWeightBaseColors;
      }
      return;
    }

    const colAttr = ensureVertexColors(geo, '#ffffff');
    if (!obj.userData._savedWeightBaseColors) {
      obj.userData._savedWeightBaseColors = new Float32Array(colAttr.array as Float32Array);
    }

    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && 'vertexColors' in mat && !mat.vertexColors) {
      mat.vertexColors = true;
      mat.needsUpdate = true;
    }

    for (let i = 0; i < pos.count; i++) {
      let w = 0;
      if (skinIdx.getX(i) === boneIndex) w += skinWt.getX(i);
      if (skinIdx.getY(i) === boneIndex) w += skinWt.getY(i);
      if (skinIdx.getZ(i) === boneIndex) w += skinWt.getZ(i);
      if (skinIdx.getW(i) === boneIndex) w += skinWt.getW(i);
      const [r, g, b] = weightToHeatmapRGB(w);
      colAttr.setXYZ(i, r, g, b);
    }
    colAttr.needsUpdate = true;
  });
}

function getVertexWeightForBone(
  skinIdx: THREE.BufferAttribute,
  skinWt: THREE.BufferAttribute,
  vIdx: number,
  boneIndex: number
): number {
  let total = 0;
  if (skinIdx.getX(vIdx) === boneIndex) total += skinWt.getX(vIdx);
  if (skinIdx.getY(vIdx) === boneIndex) total += skinWt.getY(vIdx);
  if (skinIdx.getZ(vIdx) === boneIndex) total += skinWt.getZ(vIdx);
  if (skinIdx.getW(vIdx) === boneIndex) total += skinWt.getW(vIdx);
  return Math.max(0, Math.min(1, total));
}

function setVertexWeightForBone(
  skinIdx: THREE.BufferAttribute,
  skinWt: THREE.BufferAttribute,
  vIdx: number,
  boneIndex: number,
  targetWeight: number
) {
  const newW = Math.max(0, Math.min(1, targetWeight));
  const idxs = [skinIdx.getX(vIdx), skinIdx.getY(vIdx), skinIdx.getZ(vIdx), skinIdx.getW(vIdx)];
  const wts = [skinWt.getX(vIdx), skinWt.getY(vIdx), skinWt.getZ(vIdx), skinWt.getW(vIdx)];

  // Combine existing other weights
  const entries: { b: number; w: number }[] = [];
  for (let k = 0; k < 4; k++) {
    if (idxs[k] !== boneIndex && wts[k] > 0.0001) {
      const existing = entries.find((e) => e.b === idxs[k]);
      if (existing) existing.w += wts[k];
      else entries.push({ b: idxs[k], w: wts[k] });
    }
  }

  let othersSum = entries.reduce((acc, e) => acc + e.w, 0);
  const remaining = Math.max(0, 1 - newW);
  if (othersSum > 0.0001) {
    entries.forEach((e) => {
      e.w = (e.w / othersSum) * remaining;
    });
  } else if (remaining > 0.0001) {
    entries.push({ b: 0, w: remaining }); // fallback to root hips bone 0
  }

  if (newW > 0.0001) {
    entries.push({ b: boneIndex, w: newW });
  }
  entries.sort((a, b) => b.w - a.w);
  const top4 = entries.slice(0, 4);
  const finalSum = top4.reduce((a, b) => a + b.w, 0) || 1;

  for (let k = 0; k < 4; k++) {
    idxs[k] = top4[k] ? top4[k].b : 0;
    wts[k] = top4[k] ? top4[k].w / finalSum : 0;
  }

  skinIdx.setXYZW(vIdx, idxs[0], idxs[1], idxs[2], idxs[3]);
  skinWt.setXYZW(vIdx, wts[0], wts[1], wts[2], wts[3]);
}

/**
 * Paints, subtracts, or smooths vertex skin weights on a SkinnedMesh for a selected bone,
 * automatically normalizing all 4 bone weights per vertex and optionally mirroring L↔R bones!
 */
export function applyWeightPaintBrushToSkinnedMesh(
  skinnedMesh: THREE.SkinnedMesh,
  worldHitPoint: THREE.Vector3,
  boneIndex: number,
  radius: number,
  strength: number,
  paintMode: WeightPaintMode,
  mirrorBoneIndex?: number
): boolean {
  const geo = skinnedMesh.geometry;
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  const skinIdx = geo.getAttribute('skinIndex') as THREE.BufferAttribute | undefined;
  const skinWt = geo.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
  if (!posAttr || !skinIdx || !skinWt) return false;

  skinnedMesh.updateMatrixWorld(true);
  _invMat.copy(skinnedMesh.matrixWorld).invert();
  _localPt.copy(worldHitPoint).applyMatrix4(_invMat);
  _localMirror.set(-_localPt.x, _localPt.y, _localPt.z);

  const radSq = radius * radius;
  let changed = false;

  const paintOnBone = (center: THREE.Vector3, targetBone: number) => {
    const affected: number[] = [];
    for (let i = 0; i < posAttr.count; i++) {
      _vPos.fromBufferAttribute(posAttr, i);
      if (_vPos.distanceToSquared(center) < radSq) {
        affected.push(i);
      }
    }
    if (!affected.length) return;

    if (paintMode === 'smooth') {
      let avgW = 0;
      for (const idx of affected) avgW += getVertexWeightForBone(skinIdx, skinWt, idx, targetBone);
      avgW /= affected.length;
      const factor = Math.min(0.65, strength * 0.6);
      for (const idx of affected) {
        _vPos.fromBufferAttribute(posAttr, idx);
        const dist = _vPos.distanceTo(center);
        const falloff = 0.5 * (1 + Math.cos((Math.PI * dist) / radius));
        const cur = getVertexWeightForBone(skinIdx, skinWt, idx, targetBone);
        setVertexWeightForBone(skinIdx, skinWt, idx, targetBone, cur + (avgW - cur) * falloff * factor);
        changed = true;
      }
      return;
    }

    const deltaSign = paintMode === 'add' ? 1 : -1;
    const step = deltaSign * strength * 0.45;
    for (const idx of affected) {
      _vPos.fromBufferAttribute(posAttr, idx);
      const dist = _vPos.distanceTo(center);
      const falloff = 0.5 * (1 + Math.cos((Math.PI * dist) / radius));
      const cur = getVertexWeightForBone(skinIdx, skinWt, idx, targetBone);
      setVertexWeightForBone(skinIdx, skinWt, idx, targetBone, cur + step * falloff);
      changed = true;
    }
  };

  paintOnBone(_localPt, boneIndex);
  if (mirrorBoneIndex !== undefined && mirrorBoneIndex >= 0) {
    paintOnBone(_localMirror, mirrorBoneIndex);
  }

  if (changed) {
    skinIdx.needsUpdate = true;
    skinWt.needsUpdate = true;
    setWeightHeatmapDisplay(skinnedMesh, boneIndex);
  }
  return changed;
}

// ============================================================================
// GLB EXPORT (COMPLETE, ANIMATED, MODULAR SKINNED PART, OR STATIC ORIGIN-AT-BONE)
// ============================================================================

function downloadArrayBufferOrJson(result: ArrayBuffer | Record<string, any>, filename: string) {
  if (result instanceof ArrayBuffer) {
    const blob = new Blob([result], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  } else {
    const blob = new Blob([JSON.stringify(result)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.replace(/\.glb$/i, '.gltf');
    a.click();
    URL.revokeObjectURL(url);
  }
}

function prepareNodesForGLBExport(
  source: THREE.Object3D,
  predicateHide?: (o: any) => boolean
): () => void {
  const hiddenNodes: THREE.Object3D[] = [];
  const swappedMats: { mesh: THREE.Mesh; prevMat: THREE.Material | THREE.Material[]; prevOrigMap?: any }[] = [];

  source.traverse((o: any) => {
    if (o.visible && (o.userData?.ikKey || o.userData?.isGameOutlineShell || o.userData?.isRigGizmo || predicateHide?.(o))) {
      o.visible = false;
      hiddenNodes.push(o);
      return;
    }
    if (o.isMesh && o.userData?._origMat && o.material === o.userData?._gameToonMat) {
      const toonMat = o.material as THREE.MeshToonMaterial;
      const origMat = Array.isArray(o.userData._origMat) ? o.userData._origMat[0] : o.userData._origMat;
      if (origMat && 'map' in origMat) {
        const prevOrigMap = origMat.map;
        if (toonMat.map) {
          origMat.map = toonMat.map;
          if ('color' in origMat && origMat.color instanceof THREE.Color) {
            origMat.color.copy(toonMat.color);
          }
          origMat.needsUpdate = true;
        }
        swappedMats.push({ mesh: o, prevMat: o.material, prevOrigMap });
        o.material = origMat;
      }
    }
  });

  return () => {
    hiddenNodes.forEach((o) => {
      o.visible = true;
    });
    swappedMats.forEach(({ mesh, prevMat, prevOrigMap }) => {
      const origMat = Array.isArray(mesh.userData._origMat) ? mesh.userData._origMat[0] : mesh.userData._origMat;
      if (origMat && 'map' in origMat) {
        origMat.map = prevOrigMap;
        origMat.needsUpdate = true;
      }
      mesh.material = prevMat;
    });
  };
}

/**
 * Exports any Three.js hierarchy (with optional skeletal AnimationClips) to a binary .GLB file.
 */
export function exportObjectToGLB(
  source: THREE.Object3D,
  filename = 'kuroi_modelo_jogo.glb',
  animations?: THREE.AnimationClip[]
): Promise<void> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    const restore = prepareNodesForGLBExport(source);

    const opts: any = { binary: true };
    if (animations && animations.length > 0) {
      opts.animations = animations;
    }

    exporter.parse(
      source,
      (result) => {
        restore();
        downloadArrayBufferOrJson(result as any, filename);
        resolve();
      },
      (err) => {
        restore();
        reject(err);
      },
      opts
    );
  });
}

/**
 * Modular Export Helper for Godot/Unity:
 * Temporarily hides all sibling meshes inside rigGroup except the chosen modular part (e.g. only "corpo" or only "torso" tunic)
 * while keeping the shared Skeleton visible so GLTFExporter outputs a clean standalone SkinnedMesh .GLB with matching bone names!
 */
export function exportModularSlotFromRigGLB(
  rigGroup: THREE.Object3D,
  targetSkinnedMesh: THREE.SkinnedMesh,
  filename = 'kuroi_peca_modular.glb',
  animations?: THREE.AnimationClip[]
): Promise<void> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    const restore = prepareNodesForGLBExport(
      rigGroup,
      (o) => Boolean(o.isMesh && o !== targetSkinnedMesh)
    );

    const opts: any = { binary: true };
    if (animations && animations.length > 0) {
      opts.animations = animations;
    }

    exporter.parse(
      rigGroup,
      (result) => {
        restore();
        downloadArrayBufferOrJson(result as any, filename);
        resolve();
      },
      (err) => {
        restore();
        reject(err);
      },
      opts
    );
  });
}

/**
 * Exports a single sculpted prop/helmet/weapon centered at [0,0,0] for direct BoneAttachment3D use.
 */
export function exportStaticPartCenteredGLB(
  mesh: THREE.Mesh,
  filename = 'kuroi_peca_osso.glb'
): Promise<void> {
  const clone = mesh.clone();
  const geo = mesh.geometry.clone();
  geo.center();
  clone.geometry = geo;
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.userData = {};
  clone.children.slice().forEach((c) => {
    if (c.userData?.isGameOutlineShell) clone.remove(c);
  });
  return exportObjectToGLB(clone, filename);
}

/**
 * Exports any Three.js hierarchy (with optional AnimationClips) to human-readable .glTF JSON.
 */
export function exportObjectToGLTF(
  source: THREE.Object3D,
  filename = 'kuroi_modelo.gltf',
  animations?: THREE.AnimationClip[]
): Promise<void> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    const restore = prepareNodesForGLBExport(source);

    const opts: any = { binary: false };
    if (animations && animations.length > 0) {
      opts.animations = animations;
    }

    exporter.parse(
      source,
      (result) => {
        restore();
        downloadArrayBufferOrJson(result as any, filename);
        resolve();
      },
      (err) => {
        restore();
        reject(err);
      },
      opts
    );
  });
}

/**
 * Exports static/posed mesh geometry from any Three.js hierarchy to universal Wavefront .OBJ text.
 */
export function exportObjectToOBJ(
  source: THREE.Object3D,
  filename = 'kuroi_modelo.obj'
): void {
  const restore = prepareNodesForGLBExport(source);
  try {
    const exporter = new OBJExporter();
    const objText = exporter.parse(source);
    const blob = new Blob([objText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.obj') ? filename : `${filename}.obj`;
    a.click();
    URL.revokeObjectURL(url);
  } finally {
    restore();
  }
}
