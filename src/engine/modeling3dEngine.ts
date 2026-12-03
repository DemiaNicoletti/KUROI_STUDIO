import * as THREE from 'three';

export type ScenePrimitiveKind =
  | 'cube'
  | 'terrain'
  | 'cylinder'
  | 'cone'
  | 'arch'
  | 'stairs'
  | 'rock'
  | 'strand'
  | 'shoe_base'
  | 'vfx_slash'
  | 'vfx_ring'
  | 'vfx_orb'
  | 'vfx_crystal';

export type MeshSubSelectMode = 'object' | 'vertex' | 'edge' | 'face';

export interface MeshSubSelection {
  vertices: number[];
  edges: [number, number][];
  faces: number[];
}

export type UVBrushPattern =
  | 'solid'
  | 'brick'
  | 'wood'
  | 'grass_leaf'
  | 'stone'
  | 'fabric'
  | 'metal';

/**
 * Ensures any geometry has clean UV coordinates using triplanar box projection if missing.
 */
export function ensureBoxUVs(geo: THREE.BufferGeometry) {
  if (geo.getAttribute('uv')) return;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    if (nx >= ny && nx >= nz) {
      uvs[i * 2] = z * 0.5 + 0.5;
      uvs[i * 2 + 1] = y * 0.5 + 0.5;
    } else if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * 0.5 + 0.5;
      uvs[i * 2 + 1] = z * 0.5 + 0.5;
    } else {
      uvs[i * 2] = x * 0.5 + 0.5;
      uvs[i * 2 + 1] = y * 0.5 + 0.5;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function ensureVertexColorsAttr(geo: THREE.BufferGeometry) {
  if (geo.getAttribute('color')) return;
  const pos = geo.getAttribute('position');
  const arr = new Float32Array(pos.count * 3).fill(1);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

/**
 * Welds duplicate positions (e.g. BoxGeometry hard-corner seams or ExtrudeGeometry seams)
 * into a clean shared-vertex indexed BufferGeometry so face extrusion & subdivision stay watertight.
 */
export function weldVerticesForModeling(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const srcPos = geo.getAttribute('position') as THREE.BufferAttribute;
  const srcUv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const srcCol = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  const srcIdx = geo.getIndex();

  const vertMap = new Map<string, number>();
  const newPos: number[] = [];
  const newUv: number[] = [];
  const newCol: number[] = [];
  const remap = new Int32Array(srcPos.count);

  const quant = 10000;
  for (let i = 0; i < srcPos.count; i++) {
    const x = srcPos.getX(i);
    const y = srcPos.getY(i);
    const z = srcPos.getZ(i);
    const key = `${Math.round(x * quant)}_${Math.round(y * quant)}_${Math.round(z * quant)}`;
    let ni = vertMap.get(key);
    if (ni === undefined) {
      ni = newPos.length / 3;
      vertMap.set(key, ni);
      newPos.push(x, y, z);
      newUv.push(srcUv ? srcUv.getX(i) : 0, srcUv ? srcUv.getY(i) : 0);
      newCol.push(
        srcCol ? srcCol.getX(i) : 1,
        srcCol ? srcCol.getY(i) : 1,
        srcCol ? srcCol.getZ(i) : 1
      );
    }
    remap[i] = ni;
  }

  const triCount = srcIdx ? srcIdx.count / 3 : srcPos.count / 3;
  const newIndices: number[] = [];
  for (let t = 0; t < triCount; t++) {
    const a = remap[srcIdx ? srcIdx.getX(t * 3) : t * 3];
    const b = remap[srcIdx ? srcIdx.getX(t * 3 + 1) : t * 3 + 1];
    const c = remap[srcIdx ? srcIdx.getX(t * 3 + 2) : t * 3 + 2];
    if (a !== b && b !== c && a !== c) {
      newIndices.push(a, b, c);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(newCol, 3));
  out.setIndex(newIndices);
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Creates architecture, terrain, prop & nature primitives ready for polygon modeling & UV painting.
 */
export function createScenePrimitiveMesh(
  kind: ScenePrimitiveKind,
  baseColorHex = '#cbd5e1'
): { mesh: THREE.Mesh; label: string } {
  let geo: THREE.BufferGeometry;
  let label = 'Bloco 3D';

  if (kind === 'cube') {
    geo = new THREE.BoxGeometry(1.2, 1.2, 1.2, 2, 2, 2);
    label = 'Cubo / Parede';
  } else if (kind === 'terrain') {
    geo = new THREE.PlaneGeometry(5.0, 5.0, 20, 20);
    geo.rotateX(-Math.PI / 2);
    label = 'Terreno / Chão';
  } else if (kind === 'cylinder') {
    geo = new THREE.CylinderGeometry(0.45, 0.45, 1.6, 16, 4);
    label = 'Cilindro / Coluna';
  } else if (kind === 'cone') {
    geo = new THREE.ConeGeometry(0.85, 1.1, 12, 2);
    label = 'Cone / Telhado';
  } else if (kind === 'arch') {
    const shape = new THREE.Shape();
    shape.moveTo(-0.85, 0);
    shape.lineTo(-0.45, 0);
    shape.lineTo(-0.45, 0.85);
    shape.absarc(0, 0.85, 0.45, Math.PI, 0, true);
    shape.lineTo(0.45, 0);
    shape.lineTo(0.85, 0);
    shape.lineTo(0.85, 1.45);
    shape.lineTo(-0.85, 1.45);
    shape.closePath();
    geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.45,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.03,
      bevelThickness: 0.03,
    });
    geo.center();
    label = 'Arco / Portal';
  } else if (kind === 'stairs') {
    const shape = new THREE.Shape();
    const steps = 6;
    const stepW = 0.24;
    const stepH = 0.18;
    shape.moveTo(0, 0);
    shape.lineTo(steps * stepW, 0);
    shape.lineTo(steps * stepW, steps * stepH);
    for (let s = steps - 1; s >= 0; s--) {
      shape.lineTo((s + 1) * stepW, (s + 1) * stepH);
      shape.lineTo(s * stepW, (s + 1) * stepH);
      shape.lineTo(s * stepW, s * stepH);
    }
    shape.closePath();
    geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.0,
      bevelEnabled: false,
    });
    geo.center();
    label = 'Escadaria';
  } else if (kind === 'strand') {
    // Tapered curved cone ideal for hair strands, teeth, fangs, horns, claws, and spikes
    geo = new THREE.ConeGeometry(0.14, 0.88, 12, 12);
    geo.translate(0, 0.44, 0);
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const t = Math.max(0, Math.min(1, v.y / 0.88));
      v.z *= 0.68;
      v.z += Math.sin(t * Math.PI * 0.85) * 0.14 * t;
      v.x *= 1 - t * 0.25;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.center();
    geo = weldVerticesForModeling(geo);
    label = 'Mecha / Dente / Chifre';
  } else if (kind === 'shoe_base') {
    // Closed stylized shoe / boot base ready for sculpting & fitting
    const shape = new THREE.Shape();
    shape.moveTo(-0.18, 0.0);
    shape.lineTo(0.24, 0.0);
    shape.quadraticCurveTo(0.32, 0.02, 0.30, 0.10);
    shape.quadraticCurveTo(0.22, 0.17, 0.08, 0.19);
    shape.lineTo(0.05, 0.36);
    shape.lineTo(-0.16, 0.36);
    shape.lineTo(-0.19, 0.10);
    shape.closePath();
    geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.025,
      bevelThickness: 0.025,
    });
    geo.rotateY(Math.PI / 2);
    geo.center();
    geo = weldVerticesForModeling(geo);
    label = 'Sapato / Bota Base';
  } else if (kind === 'vfx_slash') {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 1.0, -Math.PI * 0.42, Math.PI * 0.42, false);
    shape.absarc(-0.18, 0, 0.82, Math.PI * 0.42, -Math.PI * 0.42, true);
    shape.closePath();
    geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.015,
      bevelThickness: 0.015,
    });
    geo.rotateX(Math.PI / 2);
    geo.center();
    label = 'VFX Arco de Corte';
  } else if (kind === 'vfx_ring') {
    geo = new THREE.TorusGeometry(0.85, 0.055, 10, 36);
    geo.rotateX(Math.PI / 2);
    label = 'VFX Anel Mágico';
  } else if (kind === 'vfx_orb') {
    geo = new THREE.IcosahedronGeometry(0.36, 2);
    label = 'VFX Orbe / Aura';
  } else if (kind === 'vfx_crystal') {
    geo = new THREE.OctahedronGeometry(0.45, 0);
    geo.scale(0.55, 1.45, 0.55);
    label = 'VFX Cristal / Impacto';
  } else {
    // Organic Stylized Rock / Cliff
    geo = new THREE.IcosahedronGeometry(0.68, 2);
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n =
        0.85 +
        0.22 * Math.sin(v.x * 4.2 + v.z * 3.1) +
        0.14 * Math.cos(v.y * 5.0 - v.x * 2.5);
      v.multiplyScalar(n);
      if (v.y < -0.25) v.y *= 0.65; // flat base
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    label = 'Rocha / Penhasco';
  }

  // Weld solid primitives so corners never split open when pulling faces/edges/vertices
  if (kind !== 'terrain' && kind !== 'vfx_slash' && kind !== 'strand' && kind !== 'shoe_base') {
    geo = weldVerticesForModeling(geo);
  }

  ensureBoxUVs(geo);
  ensureVertexColorsAttr(geo);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const isVfx = kind.startsWith('vfx_');
  const col = new THREE.Color(baseColorHex);
  const mat = new THREE.MeshStandardMaterial({
    color: col,
    roughness: isVfx ? 0.22 : kind === 'rock' ? 0.85 : 0.62,
    metalness: isVfx ? 0.1 : 0.05,
    emissive: isVfx ? col.clone() : new THREE.Color(0x000000),
    emissiveIntensity: isVfx ? 1.45 : 0,
    vertexColors: true,
    side: kind === 'terrain' || kind === 'vfx_slash' ? THREE.DoubleSide : THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = !isVfx;
  mesh.receiveShadow = !isVfx;
  mesh.layers.enable(1);
  mesh.userData.isSculptable = true;
  mesh.userData.isVfxMesh = isVfx;
  mesh.userData.defaultDoubleSide = kind === 'terrain' || kind === 'vfx_slash';
  mesh.userData.modularSlot = kind === 'shoe_base' ? 'botas' : kind === 'strand' ? 'cabelo_topo' : 'generico';
  mesh.userData.partLabel = label;
  return { mesh, label };
}

/**
 * Finds the coplanar quad / polygon cluster containing `seedFaceIndex`,
 * extrudes it along its average normal by `distance`, and scales inward/outward by `insetScale`.
 * Supports Extrude (`distance != 0, inset=1`), Inset (`distance ~ 0, inset=0.68`), and Taper/Roof (`distance>0, inset<1`).
 */
export function extrudeMeshFaceCluster(
  mesh: THREE.Mesh,
  seedFaceIndex: number,
  distance: number,
  insetScale = 1.0,
  explicitFaces?: number[]
): boolean {
  let geo = mesh.geometry;
  if (!geo.getIndex() || !geo.userData?._welded) {
    // Weld so BoxGeometry / ExtrudeGeometry seam edges connect properly without splitting open
    geo = weldVerticesForModeling(geo);
    geo.userData._welded = true;
    mesh.geometry.dispose();
    mesh.geometry = geo;
  }

  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const colAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  const idxAttr = geo.getIndex();
  if (!posAttr || !idxAttr) return false;

  const triCount = idxAttr.count / 3;
  if (!explicitFaces?.length && (seedFaceIndex < 0 || seedFaceIndex >= triCount)) return false;

  const getTriVerts = (t: number): [number, number, number] => [
    idxAttr.getX(t * 3),
    idxAttr.getX(t * 3 + 1),
    idxAttr.getX(t * 3 + 2),
  ];

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();

  const triNormal = (t: number): THREE.Vector3 => {
    const [a, b, c] = getTriVerts(t);
    vA.fromBufferAttribute(posAttr, a);
    vB.fromBufferAttribute(posAttr, b);
    vC.fromBufferAttribute(posAttr, c);
    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    return new THREE.Vector3().crossVectors(e1, e2).normalize();
  };

  const clusterSet = new Set<number>();
  const seedNorm = new THREE.Vector3();

  if (explicitFaces && explicitFaces.length > 0) {
    explicitFaces.forEach((f) => {
      if (f >= 0 && f < triCount) {
        clusterSet.add(f);
        seedNorm.add(triNormal(f));
      }
    });
    if (clusterSet.size === 0) return false;
    if (seedNorm.lengthSq() > 1e-6) seedNorm.normalize();
    else seedNorm.set(0, 1, 0);
  } else {
    // Build undirected edge -> triangles adjacency
    const edgeToTris = new Map<string, number[]>();
    for (let t = 0; t < triCount; t++) {
      const [a, b, c] = getTriVerts(t);
      const pairs: [number, number][] = [
        [a, b],
        [b, c],
        [c, a],
      ];
      for (const [u, v] of pairs) {
        const key = u < v ? `${u}_${v}` : `${v}_${u}`;
        const list = edgeToTris.get(key);
        if (list) list.push(t);
        else edgeToTris.set(key, [t]);
      }
    }

    seedNorm.copy(triNormal(seedFaceIndex));
    const seedVert = getTriVerts(seedFaceIndex)[0];
    const seedPt = new THREE.Vector3().fromBufferAttribute(posAttr, seedVert);

    // BFS coplanar connected triangles
    clusterSet.add(seedFaceIndex);
    const queue: number[] = [seedFaceIndex];
    const tmpPt = new THREE.Vector3();

    while (queue.length > 0 && clusterSet.size < 250) {
      const cur = queue.shift()!;
      const [a, b, c] = getTriVerts(cur);
      const pairs: [number, number][] = [
        [a, b],
        [b, c],
        [c, a],
      ];
      for (const [u, v] of pairs) {
        const key = u < v ? `${u}_${v}` : `${v}_${u}`;
        const adj = edgeToTris.get(key) || [];
        for (const nt of adj) {
          if (clusterSet.has(nt)) continue;
          const nn = triNormal(nt);
          if (nn.dot(seedNorm) > 0.96) {
            const nv = getTriVerts(nt)[0];
            tmpPt.fromBufferAttribute(posAttr, nv);
            const planeDist = Math.abs(tmpPt.sub(seedPt).dot(seedNorm));
            if (planeDist < 0.015) {
              clusterSet.add(nt);
              queue.push(nt);
            }
          }
        }
      }
    }
  }

  // Gather directed edges inside cluster to find outer boundary edges
  const directedInCluster = new Set<string>();
  const clusterVerts = new Set<number>();
  clusterSet.forEach((t) => {
    const [a, b, c] = getTriVerts(t);
    clusterVerts.add(a);
    clusterVerts.add(b);
    clusterVerts.add(c);
    directedInCluster.add(`${a}->${b}`);
    directedInCluster.add(`${b}->${c}`);
    directedInCluster.add(`${c}->${a}`);
  });

  const boundaryEdges: [number, number][] = [];
  clusterSet.forEach((t) => {
    const [a, b, c] = getTriVerts(t);
    const pairs: [number, number][] = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [u, v] of pairs) {
      if (!directedInCluster.has(`${v}->${u}`)) {
        boundaryEdges.push([u, v]);
      }
    }
  });

  if (boundaryEdges.length === 0) return false;

  // Compute centroid of cluster vertices
  const centroid = new THREE.Vector3();
  const tmpPt = new THREE.Vector3();
  clusterVerts.forEach((vi) => {
    tmpPt.fromBufferAttribute(posAttr, vi);
    centroid.add(tmpPt);
  });
  centroid.divideScalar(Math.max(1, clusterVerts.size));

  // Append extruded copies of cluster vertices
  const positions = Array.from(posAttr.array as Float32Array);
  const uvs = uvAttr
    ? Array.from(uvAttr.array as Float32Array)
    : new Array(posAttr.count * 2).fill(0);
  const colors = colAttr
    ? Array.from(colAttr.array as Float32Array)
    : new Array(posAttr.count * 3).fill(1);
  const indices = Array.from(idxAttr.array as Uint16Array | Uint32Array);

  const vertRemap = new Map<number, number>();
  clusterVerts.forEach((vi) => {
    const ox = posAttr.getX(vi);
    const oy = posAttr.getY(vi);
    const oz = posAttr.getZ(vi);
    const nx = centroid.x + (ox - centroid.x) * insetScale + seedNorm.x * distance;
    const ny = centroid.y + (oy - centroid.y) * insetScale + seedNorm.y * distance;
    const nz = centroid.z + (oz - centroid.z) * insetScale + seedNorm.z * distance;

    const newIdx = positions.length / 3;
    vertRemap.set(vi, newIdx);
    positions.push(nx, ny, nz);
    uvs.push(uvAttr ? uvAttr.getX(vi) : 0, uvAttr ? uvAttr.getY(vi) : 0);
    colors.push(
      colAttr ? colAttr.getX(vi) : 1,
      colAttr ? colAttr.getY(vi) : 1,
      colAttr ? colAttr.getZ(vi) : 1
    );
  });

  // Remap cluster triangles to the new cap vertices
  clusterSet.forEach((t) => {
    indices[t * 3] = vertRemap.get(indices[t * 3])!;
    indices[t * 3 + 1] = vertRemap.get(indices[t * 3 + 1])!;
    indices[t * 3 + 2] = vertRemap.get(indices[t * 3 + 2])!;
  });

  // Build connecting side walls along every boundary edge
  for (const [a, b] of boundaryEdges) {
    const a2 = vertRemap.get(a)!;
    const b2 = vertRemap.get(b)!;
    indices.push(a, b, b2);
    indices.push(a, b2, a2);
  }

  const nextGeo = new THREE.BufferGeometry();
  nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  nextGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  nextGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  nextGeo.setIndex(indices);
  nextGeo.userData._welded = true;
  nextGeo.computeVertexNormals();
  nextGeo.computeBoundingBox();
  nextGeo.computeBoundingSphere();

  mesh.geometry.dispose();
  mesh.geometry = nextGeo;
  return true;
}

/**
 * 1-to-4 Midpoint Triangle Subdivision for fine sculpting or smooth terrain/character detail.
 * Caps safely around ~45k triangles to keep mobile/desktop responsive.
 */
export function subdivideMeshMidpoint(mesh: THREE.Mesh): { ok: boolean; reason?: string } {
  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const colAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  const idxAttr = geo.getIndex();

  const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3;
  if (triCount * 4 > 48000) {
    return {
      ok: false,
      reason: `Malha já está em alta resolução (${triCount} triângulos).`,
    };
  }

  const positions = Array.from(posAttr.array as Float32Array);
  const uvs = uvAttr
    ? Array.from(uvAttr.array as Float32Array)
    : new Array(posAttr.count * 2).fill(0);
  const colors = colAttr
    ? Array.from(colAttr.array as Float32Array)
    : new Array(posAttr.count * 3).fill(1);

  const midpointCache = new Map<string, number>();
  const getMidpoint = (a: number, b: number): number => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    const existing = midpointCache.get(key);
    if (existing !== undefined) return existing;

    const idx = positions.length / 3;
    positions.push(
      (positions[a * 3] + positions[b * 3]) * 0.5,
      (positions[a * 3 + 1] + positions[b * 3 + 1]) * 0.5,
      (positions[a * 3 + 2] + positions[b * 3 + 2]) * 0.5
    );
    uvs.push(
      (uvs[a * 2] + uvs[b * 2]) * 0.5,
      (uvs[a * 2 + 1] + uvs[b * 2 + 1]) * 0.5
    );
    colors.push(
      (colors[a * 3] + colors[b * 3]) * 0.5,
      (colors[a * 3 + 1] + colors[b * 3 + 1]) * 0.5,
      (colors[a * 3 + 2] + colors[b * 3 + 2]) * 0.5
    );
    midpointCache.set(key, idx);
    return idx;
  };

  const newIndices: number[] = [];
  for (let t = 0; t < triCount; t++) {
    const a = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const b = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

    const ab = getMidpoint(a, b);
    const bc = getMidpoint(b, c);
    const ca = getMidpoint(c, a);

    newIndices.push(a, ab, ca);
    newIndices.push(ab, b, bc);
    newIndices.push(ca, bc, c);
    newIndices.push(ab, bc, ca);
  }

  const nextGeo = new THREE.BufferGeometry();
  nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  nextGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  nextGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  nextGeo.setIndex(newIndices);
  nextGeo.computeVertexNormals();
  nextGeo.computeBoundingBox();
  nextGeo.computeBoundingSphere();

  mesh.geometry.dispose();
  mesh.geometry = nextGeo;
  return { ok: true };
}

/**
 * Chamfers / softens sharp edges using shrink-free Taubin smoothing across welded vertices.
 */
export function bevelSmoothMeshEdges(mesh: THREE.Mesh, passes = 2) {
  const geo = weldVerticesForModeling(mesh.geometry);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const idxAttr = geo.getIndex();
  if (!idxAttr) return;

  const vCount = posAttr.count;
  const neighbors: Set<number>[] = Array.from({ length: vCount }, () => new Set<number>());
  for (let i = 0; i < idxAttr.count; i += 3) {
    const a = idxAttr.getX(i);
    const b = idxAttr.getX(i + 1);
    const c = idxAttr.getX(i + 2);
    neighbors[a].add(b); neighbors[a].add(c);
    neighbors[b].add(a); neighbors[b].add(c);
    neighbors[c].add(a); neighbors[c].add(b);
  }

  const arr = posAttr.array as Float32Array;
  const tmp = new Float32Array(arr.length);
  const step = (factor: number) => {
    for (let i = 0; i < vCount; i++) {
      const nb = neighbors[i];
      if (nb.size === 0) {
        tmp[i * 3] = arr[i * 3];
        tmp[i * 3 + 1] = arr[i * 3 + 1];
        tmp[i * 3 + 2] = arr[i * 3 + 2];
        continue;
      }
      let ax = 0, ay = 0, az = 0;
      nb.forEach((n) => {
        ax += arr[n * 3];
        ay += arr[n * 3 + 1];
        az += arr[n * 3 + 2];
      });
      const inv = 1 / nb.size;
      tmp[i * 3] = arr[i * 3] + (ax * inv - arr[i * 3]) * factor;
      tmp[i * 3 + 1] = arr[i * 3 + 1] + (ay * inv - arr[i * 3 + 1]) * factor;
      tmp[i * 3 + 2] = arr[i * 3 + 2] + (az * inv - arr[i * 3 + 2]) * factor;
    }
    arr.set(tmp);
  };

  for (let p = 0; p < passes; p++) {
    step(0.42);
    step(-0.4);
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  mesh.geometry.dispose();
  mesh.geometry = geo;
}

// ============================================================================
// REAL-TIME 3D UV TEXTURE PAINTING ENGINE (1024x1024 CanvasTexture)
// ============================================================================

export function ensurePaintableTexture(
  mesh: THREE.Mesh,
  maxAnisotropy = 4
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture } {
  ensureBoxUVs(mesh.geometry);
  if (mesh.userData._paintCanvas && mesh.userData._paintTex) {
    return {
      canvas: mesh.userData._paintCanvas,
      ctx: mesh.userData._paintCanvas.getContext('2d')!,
      tex: mesh.userData._paintTex,
    };
  }

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const baseHex =
    origMat && 'color' in origMat && origMat.color instanceof THREE.Color
      ? `#${origMat.color.getHexString()}`
      : '#e2e8f0';

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // If mesh already had an image texture, bake it as starting canvas
  const existingMap = origMat && 'map' in origMat ? (origMat.map as THREE.Texture | null) : null;
  if (existingMap && existingMap.image) {
    try {
      ctx.drawImage(existingMap.image as any, 0, 0, size, size);
    } catch {
      // Ignore cross-origin or unready texture
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;

  mesh.userData._paintCanvas = canvas;
  mesh.userData._paintTex = tex;

  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (mat && 'map' in mat) {
    mat.map = tex;
    // Neutralize base color multiply if it wasn't white, so painted colors appear true
    if ('color' in mat && mat.color instanceof THREE.Color) mat.color.setHex(0xffffff);
    mat.needsUpdate = true;
  }
  if (mesh.userData._gameToonMat) {
    mesh.userData._gameToonMat.map = tex;
    mesh.userData._gameToonMat.color.setHex(0xffffff);
    mesh.userData._gameToonMat.needsUpdate = true;
  }

  return { canvas, ctx, tex };
}

function createPatternTileCanvas(kind: UVBrushPattern, baseColorHex: string): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 64;
  const tctx = tile.getContext('2d')!;

  const col = new THREE.Color(baseColorHex);
  const darker = col.clone().multiplyScalar(0.62);
  const lighter = col.clone().lerp(new THREE.Color('#ffffff'), 0.25);

  tctx.fillStyle = `#${col.getHexString()}`;
  tctx.fillRect(0, 0, 64, 64);

  if (kind === 'brick') {
    tctx.strokeStyle = `#${darker.getHexString()}`;
    tctx.lineWidth = 3;
    for (let y = 0; y < 64; y += 16) {
      tctx.beginPath();
      tctx.moveTo(0, y);
      tctx.lineTo(64, y);
      tctx.stroke();
      const offset = (y / 16) % 2 === 0 ? 0 : 16;
      for (let x = offset; x < 64; x += 32) {
        tctx.beginPath();
        tctx.moveTo(x, y);
        tctx.lineTo(x, y + 16);
        tctx.stroke();
      }
    }
  } else if (kind === 'wood') {
    tctx.strokeStyle = `#${darker.getHexString()}`;
    tctx.lineWidth = 2;
    for (let y = 4; y < 64; y += 8) {
      tctx.beginPath();
      tctx.moveTo(0, y);
      tctx.bezierCurveTo(20, y - 3, 44, y + 3, 64, y);
      tctx.stroke();
    }
  } else if (kind === 'grass_leaf') {
    for (let i = 0; i < 42; i++) {
      tctx.fillStyle = i % 2 === 0 ? `#${darker.getHexString()}` : `#${lighter.getHexString()}`;
      const x = (i * 19) % 60;
      const y = (i * 29) % 60;
      tctx.fillRect(x, y, 4, 8);
    }
  } else if (kind === 'stone') {
    for (let i = 0; i < 60; i++) {
      tctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.16)';
      const x = (i * 23) % 60;
      const y = (i * 37) % 60;
      tctx.beginPath();
      tctx.arc(x, y, 2 + (i % 4), 0, Math.PI * 2);
      tctx.fill();
    }
  } else if (kind === 'fabric') {
    tctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 64; i += 6) {
      tctx.fillRect(0, i, 64, 2);
      tctx.fillRect(i, 0, 2, 64);
    }
  } else if (kind === 'metal') {
    const g = tctx.createLinearGradient(0, 0, 64, 64);
    g.addColorStop(0, `#${darker.getHexString()}`);
    g.addColorStop(0.5, `#${lighter.getHexString()}`);
    g.addColorStop(1, `#${col.getHexString()}`);
    tctx.fillStyle = g;
    tctx.fillRect(0, 0, 64, 64);
  }

  return tile;
}

/**
 * Paints directly onto a mesh's 1024x1024 UV CanvasTexture at normalized UV coordinate.
 */
export function paintTextureAtUV(
  mesh: THREE.Mesh,
  uv: THREE.Vector2,
  colorHex: string,
  radiusPx: number,
  opacity: number,
  pattern: UVBrushPattern,
  maxAnisotropy = 4
) {
  const { canvas, ctx, tex } = ensurePaintableTexture(mesh, maxAnisotropy);
  const w = canvas.width;
  const h = canvas.height;
  const u = ((uv.x % 1) + 1) % 1;
  const v = ((uv.y % 1) + 1) % 1;
  const cx = u * w;
  const cy = (1 - v) * h;

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opacity));

  if (pattern === 'solid') {
    const grad = ctx.createRadialGradient(cx, cy, radiusPx * 0.15, cx, cy, radiusPx);
    const c = new THREE.Color(colorHex);
    const r = Math.round(c.r * 255);
    const g = Math.round(c.g * 255);
    const b = Math.round(c.b * 255);
    grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(0.65, `rgba(${r},${g},${b},0.65)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const tile = createPatternTileCanvas(pattern, colorHex);
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
      ctx.beginPath();
      ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = pat;
      ctx.fillRect(cx - radiusPx, cy - radiusPx, radiusPx * 2, radiusPx * 2);
    }
  }

  ctx.restore();
  tex.needsUpdate = true;
}

export function downloadMeshTexturePNG(mesh: THREE.Mesh, filename = 'textura_kuroi.png'): boolean {
  const canvas = mesh.userData?._paintCanvas as HTMLCanvasElement | undefined;
  if (!canvas) return false;
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  return true;
}

// ============================================================================
// REAL VERTEX / EDGE / FACE SELECTION, TRANSFORM & SOLIDIFY ENGINE
// ============================================================================

export function ensureWeldedIndexedGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  let geo = mesh.geometry;
  if (!geo.getIndex() || !geo.userData?._welded) {
    geo = weldVerticesForModeling(geo);
    geo.userData._welded = true;
    mesh.geometry.dispose();
    mesh.geometry = geo;
    if (mesh.userData._gameOutlinePeer) {
      (mesh.userData._gameOutlinePeer as THREE.Mesh).geometry = geo;
    }
  }
  return geo;
}

function pointToSegmentDistSq(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3
): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq)) : 0;
  const dx = a.x + abx * t - p.x;
  const dy = a.y + aby * t - p.y;
  const dz = a.z + abz * t - p.z;
  return dx * dx + dy * dy + dz * dz;
}

export function pickMeshSubElement(
  mesh: THREE.Mesh,
  worldHitPoint: THREE.Vector3,
  hitFaceIndex: number,
  mode: Exclude<MeshSubSelectMode, 'object'>,
  prevSelection?: MeshSubSelection,
  additive = false
): MeshSubSelection {
  const geo = ensureWeldedIndexedGeometry(mesh);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const idxAttr = geo.getIndex();
  if (!posAttr || !idxAttr) return { vertices: [], edges: [], faces: [] };

  mesh.updateMatrixWorld(true);
  const invMat = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
  const localHit = worldHitPoint.clone().applyMatrix4(invMat);

  const triCount = idxAttr.count / 3;
  const fIdx = Math.max(0, Math.min(triCount - 1, hitFaceIndex));
  const ta = idxAttr.getX(fIdx * 3);
  const tb = idxAttr.getX(fIdx * 3 + 1);
  const tc = idxAttr.getX(fIdx * 3 + 2);

  const va = new THREE.Vector3().fromBufferAttribute(posAttr, ta);
  const vb = new THREE.Vector3().fromBufferAttribute(posAttr, tb);
  const vc = new THREE.Vector3().fromBufferAttribute(posAttr, tc);

  if (mode === 'vertex') {
    const cands: [number, number][] = [
      [ta, va.distanceToSquared(localHit)],
      [tb, vb.distanceToSquared(localHit)],
      [tc, vc.distanceToSquared(localHit)],
    ];
    cands.sort((x, y) => x[1] - y[1]);
    const picked = cands[0][0];

    const vSet = new Set<number>(additive && prevSelection ? prevSelection.vertices : []);
    if (additive && vSet.has(picked)) vSet.delete(picked);
    else vSet.add(picked);
    return { vertices: Array.from(vSet), edges: [], faces: [] };
  }

  if (mode === 'edge') {
    const edges: [number, number, number][] = [
      [Math.min(ta, tb), Math.max(ta, tb), pointToSegmentDistSq(localHit, va, vb)],
      [Math.min(tb, tc), Math.max(tb, tc), pointToSegmentDistSq(localHit, vb, vc)],
      [Math.min(tc, ta), Math.max(tc, ta), pointToSegmentDistSq(localHit, vc, va)],
    ];
    edges.sort((x, y) => x[2] - y[2]);
    const pickedEdge: [number, number] = [edges[0][0], edges[0][1]];
    const pickedKey = `${pickedEdge[0]}_${pickedEdge[1]}`;

    const edgeMap = new Map<string, [number, number]>();
    if (additive && prevSelection) {
      prevSelection.edges.forEach(([u, v]) => {
        const a = Math.min(u, v);
        const b = Math.max(u, v);
        edgeMap.set(`${a}_${b}`, [a, b]);
      });
    }
    if (additive && edgeMap.has(pickedKey)) edgeMap.delete(pickedKey);
    else edgeMap.set(pickedKey, pickedEdge);

    const vSet = new Set<number>();
    const outEdges = Array.from(edgeMap.values());
    outEdges.forEach(([u, v]) => {
      vSet.add(u);
      vSet.add(v);
    });
    return { vertices: Array.from(vSet), edges: outEdges, faces: [] };
  }

  // mode === 'face': pick coplanar quad/cluster containing hit triangle
  const getTriVerts = (t: number): [number, number, number] => [
    idxAttr.getX(t * 3),
    idxAttr.getX(t * 3 + 1),
    idxAttr.getX(t * 3 + 2),
  ];
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const triNorm = (t: number) => {
    const [a, b, c] = getTriVerts(t);
    v0.fromBufferAttribute(posAttr, a);
    v1.fromBufferAttribute(posAttr, b);
    v2.fromBufferAttribute(posAttr, c);
    e1.subVectors(v1, v0);
    e2.subVectors(v2, v0);
    return new THREE.Vector3().crossVectors(e1, e2).normalize();
  };

  const edgeToTris = new Map<string, number[]>();
  for (let t = 0; t < triCount; t++) {
    const [a, b, c] = getTriVerts(t);
    const pairs: [number, number][] = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [u, v] of pairs) {
      const k = u < v ? `${u}_${v}` : `${v}_${u}`;
      const list = edgeToTris.get(k);
      if (list) list.push(t);
      else edgeToTris.set(k, [t]);
    }
  }

  const seedNorm = triNorm(fIdx);
  const seedPt = va.clone();
  const pickedFaces = new Set<number>([fIdx]);
  const queue: number[] = [fIdx];
  const tmpPt = new THREE.Vector3();

  while (queue.length > 0 && pickedFaces.size < 160) {
    const cur = queue.shift()!;
    const [a, b, c] = getTriVerts(cur);
    const pairs: [number, number][] = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [u, v] of pairs) {
      const k = u < v ? `${u}_${v}` : `${v}_${u}`;
      const adj = edgeToTris.get(k) || [];
      for (const nt of adj) {
        if (pickedFaces.has(nt)) continue;
        const nn = triNorm(nt);
        if (nn.dot(seedNorm) > 0.96) {
          tmpPt.fromBufferAttribute(posAttr, getTriVerts(nt)[0]);
          if (Math.abs(tmpPt.sub(seedPt).dot(seedNorm)) < 0.015) {
            pickedFaces.add(nt);
            queue.push(nt);
          }
        }
      }
    }
  }

  const faceSet = new Set<number>(additive && prevSelection ? prevSelection.faces : []);
  const allAlready = additive && Array.from(pickedFaces).every((f) => faceSet.has(f));
  if (allAlready) {
    pickedFaces.forEach((f) => faceSet.delete(f));
  } else {
    pickedFaces.forEach((f) => faceSet.add(f));
  }

  const directed = new Set<string>();
  const vSet = new Set<number>();
  faceSet.forEach((t) => {
    const [a, b, c] = getTriVerts(t);
    vSet.add(a);
    vSet.add(b);
    vSet.add(c);
    directed.add(`${a}->${b}`);
    directed.add(`${b}->${c}`);
    directed.add(`${c}->${a}`);
  });

  const boundaryEdges: [number, number][] = [];
  faceSet.forEach((t) => {
    const [a, b, c] = getTriVerts(t);
    const pairs: [number, number][] = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [u, v] of pairs) {
      if (!directed.has(`${v}->${u}`)) {
        boundaryEdges.push([Math.min(u, v), Math.max(u, v)]);
      }
    }
  });

  return {
    vertices: Array.from(vSet),
    edges: boundaryEdges,
    faces: Array.from(faceSet),
  };
}

export function getSubSelectionCentroidWorld(
  mesh: THREE.Mesh,
  vertices: number[]
): THREE.Vector3 | null {
  if (!vertices.length) return null;
  const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr) return null;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  let count = 0;
  for (const vi of vertices) {
    if (vi < 0 || vi >= posAttr.count) continue;
    v.fromBufferAttribute(posAttr, vi);
    c.add(v);
    count++;
  }
  if (!count) return null;
  c.divideScalar(count);
  mesh.updateMatrixWorld(true);
  return c.applyMatrix4(mesh.matrixWorld);
}

export function applySubElementTransformDelta(
  mesh: THREE.Mesh,
  vertices: number[],
  startPositions: Float32Array,
  startCentroidLocal: THREE.Vector3,
  deltaLocalPos: THREE.Vector3,
  deltaLocalQuat: THREE.Quaternion,
  deltaLocalScale: THREE.Vector3,
  mirrorX: boolean
): boolean {
  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || !vertices.length) return false;

  const selectedSet = new Set(vertices);
  const v = new THREE.Vector3();
  const offset = new THREE.Vector3();

  for (const vi of vertices) {
    if (vi < 0 || vi >= posAttr.count) continue;
    const sx = startPositions[vi * 3];
    const sy = startPositions[vi * 3 + 1];
    const sz = startPositions[vi * 3 + 2];

    v.set(sx, sy, sz);
    offset.subVectors(v, startCentroidLocal);
    offset.multiply(deltaLocalScale);
    offset.applyQuaternion(deltaLocalQuat);

    let nx = startCentroidLocal.x + deltaLocalPos.x + offset.x;
    const ny = startCentroidLocal.y + deltaLocalPos.y + offset.y;
    const nz = startCentroidLocal.z + deltaLocalPos.z + offset.z;

    if (mirrorX && Math.abs(sx) < 0.005) {
      nx = 0;
    }
    posAttr.setXYZ(vi, nx, ny, nz);

    if (mirrorX && Math.abs(sx) >= 0.005) {
      // Find nearest mirrored vertex in original startPositions
      let bestIdx = -1;
      let bestDistSq = 0.0025;
      for (let j = 0; j < posAttr.count; j++) {
        if (selectedSet.has(j)) continue;
        const dx = startPositions[j * 3] + sx;
        const dy = startPositions[j * 3 + 1] - sy;
        const dz = startPositions[j * 3 + 2] - sz;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = j;
        }
      }
      if (bestIdx >= 0) {
        posAttr.setXYZ(bestIdx, -nx, ny, nz);
      }
    }
  }

  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return true;
}

/**
 * Turns any open/thin mesh (e.g. cape, terrain, slash arc, plane) into a closed,
 * solid, thick 3D shell by creating an inner wall along inverted normals and stitching borders.
 */
export function solidifyMeshShell(mesh: THREE.Mesh, thickness = 0.045): boolean {
  const geo = ensureWeldedIndexedGeometry(mesh);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const colAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  const idxAttr = geo.getIndex();
  if (!posAttr || !idxAttr) return false;

  geo.computeVertexNormals();
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;

  const vCount = posAttr.count;
  const triCount = idxAttr.count / 3;
  if (triCount * 2 + 1000 > 60000) return false;

  const positions = Array.from(posAttr.array as Float32Array);
  const uvs = uvAttr
    ? Array.from(uvAttr.array as Float32Array)
    : new Array(vCount * 2).fill(0);
  const colors = colAttr
    ? Array.from(colAttr.array as Float32Array)
    : new Array(vCount * 3).fill(1);
  const indices = Array.from(idxAttr.array as Uint16Array | Uint32Array);

  // Inner wall vertices offset inward by thickness
  for (let i = 0; i < vCount; i++) {
    positions.push(
      posAttr.getX(i) - normAttr.getX(i) * thickness,
      posAttr.getY(i) - normAttr.getY(i) * thickness,
      posAttr.getZ(i) - normAttr.getZ(i) * thickness
    );
    uvs.push(uvAttr ? uvAttr.getX(i) : 0, uvAttr ? uvAttr.getY(i) : 0);
    colors.push(
      colAttr ? colAttr.getX(i) : 1,
      colAttr ? colAttr.getY(i) : 1,
      colAttr ? colAttr.getZ(i) : 1
    );
  }

  // Flip winding on inner faces so they point cleanly outward from the back side
  const directed = new Set<string>();
  for (let t = 0; t < triCount; t++) {
    const a = idxAttr.getX(t * 3);
    const b = idxAttr.getX(t * 3 + 1);
    const c = idxAttr.getX(t * 3 + 2);
    directed.add(`${a}->${b}`);
    directed.add(`${b}->${c}`);
    directed.add(`${c}->${a}`);

    indices.push(c + vCount, b + vCount, a + vCount);
  }

  // Stitch open boundary edges so outer & inner walls form a watertight solid rim
  for (let t = 0; t < triCount; t++) {
    const a = idxAttr.getX(t * 3);
    const b = idxAttr.getX(t * 3 + 1);
    const c = idxAttr.getX(t * 3 + 2);
    const pairs: [number, number][] = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [u, v] of pairs) {
      if (!directed.has(`${v}->${u}`)) {
        const ui = u + vCount;
        const vi = v + vCount;
        indices.push(u, vi, v);
        indices.push(u, ui, vi);
      }
    }
  }

  const nextGeo = new THREE.BufferGeometry();
  nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  nextGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  nextGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  nextGeo.setIndex(indices);
  nextGeo.userData._welded = true;
  nextGeo.computeVertexNormals();
  nextGeo.computeBoundingBox();
  nextGeo.computeBoundingSphere();

  mesh.geometry.dispose();
  mesh.geometry = nextGeo;
  if (mesh.userData._gameOutlinePeer) {
    (mesh.userData._gameOutlinePeer as THREE.Mesh).geometry = nextGeo;
  }
  return true;
}

export function buildSubSelectionOverlayBuffers(
  mesh: THREE.Mesh,
  selection: MeshSubSelection
): {
  wirePositions: Float32Array;
  selEdgePositions: Float32Array;
  selVertexPositions: Float32Array;
  selFacePositions: Float32Array;
} {
  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  const idxAttr = geo.getIndex();
  if (!posAttr) {
    return {
      wirePositions: new Float32Array(0),
      selEdgePositions: new Float32Array(0),
      selVertexPositions: new Float32Array(0),
      selFacePositions: new Float32Array(0),
    };
  }

  const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3;
  const seenEdges = new Set<string>();
  const wireArr: number[] = [];

  for (let t = 0; t < triCount; t++) {
    const a = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const b = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
    const pairs: [number, number][] = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [u, v] of pairs) {
      const k = u < v ? `${u}_${v}` : `${v}_${u}`;
      if (seenEdges.has(k)) continue;
      seenEdges.add(k);
      wireArr.push(
        posAttr.getX(u), posAttr.getY(u), posAttr.getZ(u),
        posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v)
      );
    }
  }

  const selEdgeArr: number[] = [];
  for (const [u, v] of selection.edges) {
    if (u < posAttr.count && v < posAttr.count) {
      selEdgeArr.push(
        posAttr.getX(u), posAttr.getY(u), posAttr.getZ(u),
        posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v)
      );
    }
  }

  const selVertArr: number[] = [];
  for (const vi of selection.vertices) {
    if (vi < posAttr.count) {
      selVertArr.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
    }
  }

  const selFaceArr: number[] = [];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();

  for (const f of selection.faces) {
    if (f < 0 || f >= triCount) continue;
    const a = idxAttr ? idxAttr.getX(f * 3) : f * 3;
    const b = idxAttr ? idxAttr.getX(f * 3 + 1) : f * 3 + 1;
    const c = idxAttr ? idxAttr.getX(f * 3 + 2) : f * 3 + 2;
    pA.fromBufferAttribute(posAttr, a);
    pB.fromBufferAttribute(posAttr, b);
    pC.fromBufferAttribute(posAttr, c);
    e1.subVectors(pB, pA);
    e2.subVectors(pC, pA);
    fn.crossVectors(e1, e2).normalize().multiplyScalar(0.0022);
    selFaceArr.push(
      pA.x + fn.x, pA.y + fn.y, pA.z + fn.z,
      pB.x + fn.x, pB.y + fn.y, pB.z + fn.z,
      pC.x + fn.x, pC.y + fn.y, pC.z + fn.z
    );
  }

  return {
    wirePositions: new Float32Array(wireArr),
    selEdgePositions: new Float32Array(selEdgeArr),
    selVertexPositions: new Float32Array(selVertArr),
    selFacePositions: new Float32Array(selFaceArr),
  };
}
