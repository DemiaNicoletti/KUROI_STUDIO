import * as THREE from 'three';
import { EaseType, FaceExpr3D, Pose3DKeyframe } from '../types/studio';

export type RigArchetypeId = 'humanoid' | 'quadruped' | 'monster';

export type CoreBoneId3D =
  | 'hips'
  | 'spine'
  | 'spine1'
  | 'chest'
  | 'neck'
  | 'head'
  | 'jaw'
  | 'shoulderL'
  | 'upperArmL'
  | 'forearmL'
  | 'handL'
  | 'shoulderR'
  | 'upperArmR'
  | 'forearmR'
  | 'handR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'toeL'
  | 'thighR'
  | 'shinR'
  | 'footR'
  | 'toeR'
  | 'tail1'
  | 'tail2'
  | 'wingL'
  | 'wingR';

export type BoneId3D = CoreBoneId3D | (string & {});

export type Rig3DBodyStyle = 'anime' | 'chibi' | 'hero';

export interface Rig3DJointInfo {
  id: BoneId3D;
  label: string;
  exportName: string;
  pivot: THREE.Bone;
  bone: THREE.Bone;
  defaultEuler: [number, number, number];
  defaultPos: [number, number, number];
  isCustom?: boolean;
  parentId?: BoneId3D;
}

export interface Articulated3DRig {
  archetype: RigArchetypeId;
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  joints: Record<string, Rig3DJointInfo | undefined>;
  jointList: Rig3DJointInfo[];
  selectableMeshes: THREE.Object3D[];
  outlineMeshes: THREE.Mesh[];
  mannequinMeshes: THREE.Mesh[];
  propKatana: THREE.Group;
  propStaff: THREE.Group;
  ikMap: {
    handL: [BoneId3D, BoneId3D, BoneId3D];
    handR: [BoneId3D, BoneId3D, BoneId3D];
    footL: [BoneId3D, BoneId3D, BoneId3D];
    footR: [BoneId3D, BoneId3D, BoneId3D];
  };
  ikLabels: Record<'handL' | 'handR' | 'footL' | 'footR', string>;
  ikTargets: Record<'handL' | 'handR' | 'footL' | 'footR', THREE.Vector3>;
  poleOffsets: Record<'armL' | 'armR' | 'legL' | 'legR', THREE.Vector3>;
  faceMeshes?: {
    eyeL: THREE.Mesh;
    eyeR: THREE.Mesh;
    mouth: THREE.Mesh;
  };
}

const MIXAMO_BONE_NAMES: Record<string, string> = {
  hips: 'mixamorig_Hips',
  spine: 'mixamorig_Spine',
  spine1: 'mixamorig_Spine1',
  chest: 'mixamorig_Spine2',
  neck: 'mixamorig_Neck',
  head: 'mixamorig_Head',
  shoulderL: 'mixamorig_LeftShoulder',
  upperArmL: 'mixamorig_LeftArm',
  forearmL: 'mixamorig_LeftForeArm',
  handL: 'mixamorig_LeftHand',
  shoulderR: 'mixamorig_RightShoulder',
  upperArmR: 'mixamorig_RightArm',
  forearmR: 'mixamorig_RightForeArm',
  handR: 'mixamorig_RightHand',
  thighL: 'mixamorig_LeftUpLeg',
  shinL: 'mixamorig_LeftLeg',
  footL: 'mixamorig_LeftFoot',
  toeL: 'mixamorig_LeftToeBase',
  thighR: 'mixamorig_RightUpLeg',
  shinR: 'mixamorig_RightLeg',
  footR: 'mixamorig_RightFoot',
  toeR: 'mixamorig_RightToeBase',
};

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vOrtho = new THREE.Vector3();
const _vCross = new THREE.Vector3();
const _qParentWorld = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qTorsoWorld = new THREE.Quaternion();
const _qTargetWorld = new THREE.Quaternion();
const _mLook = new THREE.Matrix4();
const _mRestBasis = new THREE.Matrix4();
const _mRestInv = new THREE.Matrix4();
const _mTargetBasis = new THREE.Matrix4();
const _vBasisX = new THREE.Vector3();
const _vBasisY = new THREE.Vector3();
const _vBasisZ = new THREE.Vector3();
const _vRestHinge = new THREE.Vector3();
const _vIKHinge = new THREE.Vector3();
const _vPoleParent = new THREE.Vector3();
const _vPoleTransformed = new THREE.Vector3();

export function createArticulated3DRig(
  archetype: RigArchetypeId = 'humanoid'
): Articulated3DRig {
  const root = new THREE.Group();
  root.name = `KuroiRig_${archetype}`;

  const matArmor = new THREE.MeshStandardMaterial({
    color: archetype === 'humanoid' ? 0x4b5c8a : archetype === 'quadruped' ? 0x7c5c46 : 0x4b3b63,
    roughness: 0.48,
    metalness: 0.15,
  });
  const matLimb = new THREE.MeshStandardMaterial({
    color: archetype === 'humanoid' ? 0x7685ad : archetype === 'quadruped' ? 0x9c7b63 : 0x675285,
    roughness: 0.55,
    metalness: 0.08,
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: archetype === 'humanoid' ? 0xe6cec0 : archetype === 'quadruped' ? 0xb5957d : 0x8b7aa8,
    roughness: 0.62,
    metalness: 0.02,
  });
  const matJoint = new THREE.MeshStandardMaterial({
    color: 0x262d3d,
    roughness: 0.35,
    metalness: 0.4,
  });
  const matDark = new THREE.MeshStandardMaterial({
    color: 0x1e2433,
    roughness: 0.58,
    metalness: 0.12,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.7,
    roughness: 0.25,
    metalness: 0.4,
  });
  const matOutline = new THREE.MeshBasicMaterial({
    color: 0x050608,
    side: THREE.BackSide,
  });

  const selectableMeshes: THREE.Object3D[] = [];
  const outlineMeshes: THREE.Mesh[] = [];
  const mannequinMeshes: THREE.Mesh[] = [];
  const joints: Record<string, Rig3DJointInfo | undefined> = {};
  const jointList: Rig3DJointInfo[] = [];

  function registerJoint(
    id: BoneId3D,
    label: string,
    parent: THREE.Object3D,
    pos: [number, number, number],
    defaultEuler: [number, number, number] = [0, 0, 0]
  ): THREE.Bone {
    const exportName =
      archetype === 'humanoid'
        ? MIXAMO_BONE_NAMES[id] || `mixamorig_${id}`
        : `kuroi_${archetype}_${id}`;

    const bone = new THREE.Bone();
    bone.name = exportName;
    bone.position.set(...pos);
    bone.rotation.set(...defaultEuler);
    parent.add(bone);

    const info: Rig3DJointInfo = {
      id,
      label,
      exportName,
      pivot: bone,
      bone,
      defaultEuler,
      defaultPos: pos,
    };
    joints[id] = info;
    jointList.push(info);
    return bone;
  }

  function addPart(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    jointId: BoneId3D,
    rot: [number, number, number] = [0, 0, 0],
    withOutline = true
  ) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.jointId = jointId;
    m.layers.enable(1);
    parent.add(m);
    selectableMeshes.push(m);
    mannequinMeshes.push(m);

    if (withOutline) {
      const out = new THREE.Mesh(geo, matOutline);
      out.position.set(...pos);
      out.rotation.set(...rot);
      out.scale.multiplyScalar(1.06);
      out.visible = false;
      out.userData.isGameOutlineShell = true;
      parent.add(out);
      outlineMeshes.push(out);
      m.userData.outlinePeer = out;
    }

    return m;
  }

  const propStaff = new THREE.Group();
  propStaff.name = 'PropStaff';
  const propKatana = new THREE.Group();
  propKatana.name = 'PropKatana';

  let ikMap: Articulated3DRig['ikMap'];
  let ikLabels: Articulated3DRig['ikLabels'];
  let poleOffsets: Articulated3DRig['poleOffsets'];
  let faceMeshes: Articulated3DRig['faceMeshes'];

  if (archetype === 'quadruped') {
    // QUADRUPED / ANIMAL / BEAST RIG (Facing +Z)
    const hips = registerJoint('hips', 'Garupa / Pélvis', root, [0, 0.78, -0.38]);
    addPart(hips, new THREE.SphereGeometry(0.16, 14, 12), matArmor, [0, 0, 0], 'hips');

    const spine = registerJoint('spine', 'Lombo / Meio', hips, [0, 0.02, 0.28]);
    addPart(
      spine,
      new THREE.CapsuleGeometry(0.145, 0.26, 6, 12),
      matLimb,
      [0, 0, 0.14],
      'spine',
      [Math.PI / 2, 0, 0]
    );

    const chest = registerJoint('chest', 'Peito / Omoplatas', spine, [0, 0.03, 0.34]);
    addPart(chest, new THREE.SphereGeometry(0.2, 16, 12), matArmor, [0, 0, 0.1], 'chest');

    const neck = registerJoint('neck', 'Pescoço', chest, [0, 0.14, 0.22]);
    addPart(
      neck,
      new THREE.CylinderGeometry(0.085, 0.125, 0.26, 12),
      matSkin,
      [0, 0.11, 0.08],
      'neck',
      [0.45, 0, 0]
    );

    const head = registerJoint('head', 'Cabeça / Crânio', neck, [0, 0.22, 0.14]);
    addPart(head, new THREE.BoxGeometry(0.2, 0.18, 0.28), matSkin, [0, 0.04, 0.08], 'head');
    addPart(head, new THREE.ConeGeometry(0.04, 0.12, 8), matArmor, [-0.07, 0.16, 0.0], 'head', [0, 0, 0.2]);
    addPart(head, new THREE.ConeGeometry(0.04, 0.12, 8), matArmor, [0.07, 0.16, 0.0], 'head', [0, 0, -0.2]);

    const jaw = registerJoint('jaw', 'Mandíbula', head, [0, -0.04, 0.08]);
    addPart(jaw, new THREE.BoxGeometry(0.14, 0.06, 0.22), matDark, [0, -0.02, 0.1], 'jaw');

    const tail1 = registerJoint('tail1', 'Cauda Base', hips, [0, 0.06, -0.14]);
    addPart(
      tail1,
      new THREE.CylinderGeometry(0.045, 0.06, 0.34, 10),
      matLimb,
      [0, -0.06, -0.15],
      'tail1',
      [1.15, 0, 0]
    );
    const tail2 = registerJoint('tail2', 'Cauda Ponta', tail1, [0, -0.13, -0.3]);
    addPart(
      tail2,
      new THREE.ConeGeometry(0.05, 0.34, 10),
      matArmor,
      [0, -0.07, -0.15],
      'tail2',
      [-1.95, 0, 0]
    );

    // Front Legs mapped to upperArmL/R -> forearmL/R -> handL/R
    const buildFrontLeg = (side: 'L' | 'R') => {
      const s = side === 'L' ? -1 : 1;
      const lbl = side === 'L' ? 'Esq.' : 'Dir.';
      const uId: BoneId3D = side === 'L' ? 'upperArmL' : 'upperArmR';
      const fId: BoneId3D = side === 'L' ? 'forearmL' : 'forearmR';
      const pId: BoneId3D = side === 'L' ? 'handL' : 'handR';

      const u = registerJoint(uId, `Pata Diant. Sup. ${lbl}`, chest, [s * 0.16, -0.05, 0.1]);
      addPart(u, new THREE.SphereGeometry(0.06, 10, 8), matJoint, [0, 0, 0], uId, [0, 0, 0], false);
      addPart(u, new THREE.CapsuleGeometry(0.05, 0.26, 6, 10), matArmor, [0, -0.18, 0], uId);

      const f = registerJoint(fId, `Pata Diant. Inf. ${lbl}`, u, [0, -0.36, 0]);
      addPart(f, new THREE.SphereGeometry(0.045, 10, 8), matJoint, [0, 0, 0], fId, [0, 0, 0], false);
      addPart(f, new THREE.CapsuleGeometry(0.04, 0.26, 6, 10), matSkin, [0, -0.18, 0], fId);

      const p = registerJoint(pId, `Pata Diant. ${lbl}`, f, [0, -0.36, 0]);
      addPart(p, new THREE.BoxGeometry(0.09, 0.06, 0.14), matDark, [0, -0.02, 0.03], pId);
    };
    buildFrontLeg('L');
    buildFrontLeg('R');

    // Back Legs mapped to thighL/R -> shinL/R -> footL/R
    const buildBackLeg = (side: 'L' | 'R') => {
      const s = side === 'L' ? -1 : 1;
      const lbl = side === 'L' ? 'Esq.' : 'Dir.';
      const tId: BoneId3D = side === 'L' ? 'thighL' : 'thighR';
      const sId: BoneId3D = side === 'L' ? 'shinL' : 'shinR';
      const fId: BoneId3D = side === 'L' ? 'footL' : 'footR';

      const t = registerJoint(tId, `Coxa Tras. ${lbl}`, hips, [s * 0.16, -0.04, 0]);
      addPart(t, new THREE.SphereGeometry(0.07, 10, 8), matJoint, [0, 0, 0], tId, [0, 0, 0], false);
      addPart(t, new THREE.CapsuleGeometry(0.062, 0.28, 6, 10), matDark, [0, -0.19, 0], tId);

      const sh = registerJoint(sId, `Canela Tras. ${lbl}`, t, [0, -0.37, 0]);
      addPart(sh, new THREE.SphereGeometry(0.05, 10, 8), matJoint, [0, 0, 0], sId, [0, 0, 0], false);
      addPart(sh, new THREE.CapsuleGeometry(0.044, 0.27, 6, 10), matLimb, [0, -0.18, 0], sId);

      const ft = registerJoint(fId, `Pata Tras. ${lbl}`, sh, [0, -0.37, 0]);
      addPart(ft, new THREE.BoxGeometry(0.095, 0.06, 0.16), matDark, [0, -0.02, 0.04], fId);
    };
    buildBackLeg('L');
    buildBackLeg('R');

    propKatana.visible = false;
    propStaff.visible = false;
    root.add(propKatana, propStaff);

    ikMap = {
      handL: ['upperArmL', 'forearmL', 'handL'],
      handR: ['upperArmR', 'forearmR', 'handR'],
      footL: ['thighL', 'shinL', 'footL'],
      footR: ['thighR', 'shinR', 'footR'],
    };
    ikLabels = {
      handL: 'Diant. Esq.',
      handR: 'Diant. Dir.',
      footL: 'Tras. Esq.',
      footR: 'Tras. Dir.',
    };
    poleOffsets = {
      armL: new THREE.Vector3(-0.15, 0, -0.6),
      armR: new THREE.Vector3(0.15, 0, -0.6),
      legL: new THREE.Vector3(-0.15, 0, 0.65),
      legR: new THREE.Vector3(0.15, 0, 0.65),
    };
  } else {
    // HUMANOID (22 Mixamo/Godot compatible bones) OR MONSTER (with Tail, Jaw & Wings!)
    const isMonster = archetype === 'monster';
    const hipY = isMonster ? 1.02 : 0.96;

    const hips = registerJoint('hips', 'Quadril (Raiz)', root, [0, hipY, 0]);
    addPart(
      hips,
      new THREE.CylinderGeometry(isMonster ? 0.19 : 0.145, isMonster ? 0.17 : 0.13, 0.16, 14),
      matDark,
      [0, 0, 0],
      'hips'
    );
    addPart(hips, new THREE.SphereGeometry(0.06, 12, 10), matJoint, [0, 0.08, 0], 'hips', [0, 0, 0], false);

    const spine = registerJoint('spine', 'Coluna Inf. (Lombar)', hips, [0, 0.1, 0]);
    addPart(
      spine,
      new THREE.CylinderGeometry(isMonster ? 0.16 : 0.125, isMonster ? 0.15 : 0.12, 0.13, 14),
      matLimb,
      [0, 0.065, 0],
      'spine'
    );

    const spine1 = registerJoint('spine1', 'Coluna Média (Cintura)', spine, [0, 0.13, 0]);
    addPart(
      spine1,
      new THREE.CylinderGeometry(isMonster ? 0.19 : 0.14, isMonster ? 0.16 : 0.125, 0.13, 14),
      matLimb,
      [0, 0.065, 0],
      'spine1'
    );

    const chest = registerJoint(
      'chest',
      'Tórax / Peito',
      spine1,
      [0, 0.13, 0],
      isMonster ? [0.16, 0, 0] : [0, 0, 0]
    );
    addPart(
      chest,
      new THREE.CylinderGeometry(isMonster ? 0.28 : 0.18, isMonster ? 0.19 : 0.14, isMonster ? 0.28 : 0.2, 14),
      matArmor,
      [0, isMonster ? 0.13 : 0.1, 0],
      'chest'
    );
    addPart(
      chest,
      new THREE.BoxGeometry(isMonster ? 0.42 : 0.26, 0.045, isMonster ? 0.22 : 0.16),
      matJoint,
      [0, isMonster ? 0.24 : 0.17, 0.01],
      'chest',
      [0, 0, 0],
      false
    );

    const neck = registerJoint('neck', 'Pescoço', chest, [0, isMonster ? 0.27 : 0.21, isMonster ? 0.04 : 0]);
    addPart(
      neck,
      new THREE.CylinderGeometry(isMonster ? 0.075 : 0.052, isMonster ? 0.095 : 0.06, 0.11, 12),
      matSkin,
      [0, 0.055, 0],
      'neck'
    );

    const head = registerJoint('head', 'Cabeça', neck, [0, 0.11, 0]);
    const headMesh = addPart(
      head,
      new THREE.SphereGeometry(isMonster ? 0.16 : 0.145, 18, 16),
      matSkin,
      [0, 0.14, isMonster ? 0.04 : 0.01],
      'head'
    );
    headMesh.scale.set(isMonster ? 1.05 : 0.92, isMonster ? 1.02 : 1.12, isMonster ? 1.18 : 0.96);
    if (headMesh.userData.outlinePeer) {
      headMesh.userData.outlinePeer.scale.copy(headMesh.scale).multiplyScalar(1.055);
    }

    if (isMonster) {
      // Monster horns + articulated jaw + tail + wings!
      addPart(head, new THREE.ConeGeometry(0.045, 0.24, 10), matArmor, [-0.12, 0.26, -0.02], 'head', [-0.25, 0, 0.45]);
      addPart(head, new THREE.ConeGeometry(0.045, 0.24, 10), matArmor, [0.12, 0.26, -0.02], 'head', [-0.25, 0, -0.45]);
      const jaw = registerJoint('jaw', 'Mandíbula', head, [0, 0.05, 0.04]);
      addPart(jaw, new THREE.BoxGeometry(0.16, 0.06, 0.2), matDark, [0, -0.02, 0.09], 'jaw');

      const tail1 = registerJoint('tail1', 'Cauda Base', hips, [0, -0.02, -0.14]);
      addPart(tail1, new THREE.CylinderGeometry(0.06, 0.085, 0.46, 10), matLimb, [0, -0.08, -0.22], 'tail1', [1.2, 0, 0]);
      const tail2 = registerJoint('tail2', 'Cauda Ponta', tail1, [0, -0.16, -0.42]);
      addPart(tail2, new THREE.ConeGeometry(0.06, 0.46, 10), matArmor, [0, -0.06, -0.22], 'tail2', [-1.85, 0, 0]);

      const wingL = registerJoint('wingL', 'Asa / Espinho Esq.', chest, [-0.14, 0.18, -0.12]);
      addPart(wingL, new THREE.BoxGeometry(0.56, 0.34, 0.03), matDark, [-0.28, 0.14, -0.08], 'wingL', [0.1, 0.25, 0.35]);
      const wingR = registerJoint('wingR', 'Asa / Espinho Dir.', chest, [0.14, 0.18, -0.12]);
      addPart(wingR, new THREE.BoxGeometry(0.56, 0.34, 0.03), matDark, [0.28, 0.14, -0.08], 'wingR', [0.1, -0.25, -0.35]);
    } else {
      addPart(head, new THREE.BoxGeometry(0.22, 0.014, 0.04), matDark, [0, 0.13, 0.128], 'head', [0, 0, 0], false);
      addPart(head, new THREE.BoxGeometry(0.014, 0.24, 0.04), matDark, [0, 0.13, 0.128], 'head', [0, 0, 0], false);
      addPart(head, new THREE.ConeGeometry(0.07, 0.1, 10), matSkin, [0, 0.03, 0.05], 'head', [Math.PI, 0, 0]);

      const matFace = new THREE.MeshBasicMaterial({ color: 0x0f172a });
      const matMouth = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
      const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.014), matFace);
      eyeL.position.set(-0.048, 0.155, 0.141);
      eyeL.userData.jointId = 'head';
      eyeL.userData.isFaceFeature = true;
      const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.014), matFace);
      eyeR.position.set(0.048, 0.155, 0.141);
      eyeR.userData.jointId = 'head';
      eyeR.userData.isFaceFeature = true;
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.014, 0.014), matMouth);
      mouth.position.set(0, 0.078, 0.136);
      mouth.userData.jointId = 'head';
      mouth.userData.isFaceFeature = true;
      head.add(eyeL, eyeR, mouth);
      mannequinMeshes.push(eyeL, eyeR, mouth);
      faceMeshes = { eyeL, eyeR, mouth };
    }

    const clavicleX = isMonster ? 0.14 : 0.08;
    const armOffsetX = isMonster ? 0.2 : 0.14;
    const upperLen = isMonster ? 0.38 : 0.3;
    const foreLen = isMonster ? 0.36 : 0.27;

    const buildArm = (side: 'L' | 'R') => {
      const s = side === 'L' ? -1 : 1;
      const shoulderId: BoneId3D = side === 'L' ? 'shoulderL' : 'shoulderR';
      const upperId: BoneId3D = side === 'L' ? 'upperArmL' : 'upperArmR';
      const foreId: BoneId3D = side === 'L' ? 'forearmL' : 'forearmR';
      const handId: BoneId3D = side === 'L' ? 'handL' : 'handR';
      const labelSide = side === 'L' ? 'Esq.' : 'Dir.';

      const clavicle = registerJoint(
        shoulderId,
        `Ombro / Clavícula ${labelSide}`,
        chest,
        [s * clavicleX, isMonster ? 0.24 : 0.16, 0]
      );
      addPart(
        clavicle,
        new THREE.CapsuleGeometry(isMonster ? 0.065 : 0.045, armOffsetX * 0.65, 6, 10),
        matArmor,
        [s * armOffsetX * 0.5, 0, 0],
        shoulderId,
        [0, 0, Math.PI / 2]
      );

      const upper = registerJoint(upperId, `Braço ${labelSide}`, clavicle, [s * armOffsetX, -0.02, 0]);
      addPart(upper, new THREE.SphereGeometry(isMonster ? 0.088 : 0.062, 12, 10), matJoint, [0, 0, 0], upperId, [0, 0, 0], false);
      addPart(upper, new THREE.CapsuleGeometry(isMonster ? 0.068 : 0.048, upperLen - 0.1, 6, 12), matArmor, [0, -upperLen * 0.5, 0], upperId);

      const fore = registerJoint(foreId, `Antebraço ${labelSide}`, upper, [0, -upperLen, 0]);
      addPart(fore, new THREE.SphereGeometry(isMonster ? 0.068 : 0.048, 12, 10), matJoint, [0, 0, 0], foreId, [0, 0, 0], false);
      addPart(fore, new THREE.CapsuleGeometry(isMonster ? 0.062 : 0.04, foreLen - 0.09, 6, 12), matSkin, [0, -foreLen * 0.5, 0], foreId);

      const hand = registerJoint(handId, isMonster ? `Garra ${labelSide}` : `Mão ${labelSide}`, fore, [0, -foreLen, 0]);
      addPart(hand, new THREE.SphereGeometry(0.036, 10, 8), matJoint, [0, 0, 0], handId, [0, 0, 0], false);
      addPart(hand, new THREE.BoxGeometry(isMonster ? 0.09 : 0.055, isMonster ? 0.14 : 0.1, isMonster ? 0.12 : 0.08), matSkin, [0, -0.06, 0.01], handId);
    };
    buildArm('L');
    buildArm('R');

    const legX = isMonster ? 0.15 : 0.105;
    const thighLen = isMonster ? 0.45 : 0.43;
    const shinLen = isMonster ? 0.46 : 0.43;

    const buildLeg = (side: 'L' | 'R') => {
      const s = side === 'L' ? -1 : 1;
      const thighId: BoneId3D = side === 'L' ? 'thighL' : 'thighR';
      const shinId: BoneId3D = side === 'L' ? 'shinL' : 'shinR';
      const footId: BoneId3D = side === 'L' ? 'footL' : 'footR';
      const toeId: BoneId3D = side === 'L' ? 'toeL' : 'toeR';
      const labelSide = side === 'L' ? 'Esq.' : 'Dir.';

      const thigh = registerJoint(thighId, `Coxa ${labelSide}`, hips, [s * legX, -0.06, 0]);
      addPart(thigh, new THREE.SphereGeometry(isMonster ? 0.085 : 0.068, 12, 10), matJoint, [0, 0, 0], thighId, [0, 0, 0], false);
      addPart(thigh, new THREE.CapsuleGeometry(isMonster ? 0.082 : 0.064, 0.28, 6, 12), matDark, [0, -0.21, 0], thighId);

      const shin = registerJoint(shinId, `Canela ${labelSide}`, thigh, [0, -thighLen, 0]);
      addPart(shin, new THREE.SphereGeometry(isMonster ? 0.068 : 0.056, 12, 10), matJoint, [0, 0, 0], shinId, [0, 0, 0], false);
      addPart(shin, new THREE.CapsuleGeometry(isMonster ? 0.062 : 0.05, 0.28, 6, 12), matLimb, [0, -0.21, 0], shinId);

      const foot = registerJoint(footId, `Pé ${labelSide}`, shin, [0, -shinLen, 0]);
      addPart(foot, new THREE.SphereGeometry(0.044, 10, 8), matJoint, [0, 0, 0], footId, [0, 0, 0], false);
      addPart(foot, new THREE.BoxGeometry(isMonster ? 0.13 : 0.095, 0.056, isMonster ? 0.16 : 0.13), matDark, [0, -0.028, 0.025], footId);

      const toe = registerJoint(toeId, `Ponta Pé ${labelSide}`, foot, [0, -0.022, 0.09]);
      addPart(toe, new THREE.BoxGeometry(isMonster ? 0.12 : 0.088, 0.042, isMonster ? 0.09 : 0.075), matArmor, [0, -0.01, 0.035], toeId);
    };
    buildLeg('L');
    buildLeg('R');

    // Props attached to right hand
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.022, 1.45, 10),
      new THREE.MeshStandardMaterial({ color: 0xb99b72, roughness: 0.55 })
    );
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, -0.06, 0.15);
    shaft.castShadow = true;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 1), matAccent);
    orb.position.set(0, -0.06, 0.92);
    propStaff.add(shaft, orb);
    propStaff.visible = false;
    joints.handR!.pivot.add(propStaff);

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 10), matDark);
    hilt.rotation.x = Math.PI / 2;
    hilt.position.set(0, -0.055, 0.02);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.016, 12), matJoint);
    guard.rotation.x = Math.PI / 2;
    guard.position.set(0, -0.055, 0.17);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.036, 0.92),
      new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.88, roughness: 0.18 })
    );
    blade.position.set(0, -0.055, 0.64);
    blade.castShadow = true;
    propKatana.add(hilt, guard, blade);
    propKatana.visible = !isMonster;
    joints.handR!.pivot.add(propKatana);

    ikMap = {
      handL: ['upperArmL', 'forearmL', 'handL'],
      handR: ['upperArmR', 'forearmR', 'handR'],
      footL: ['thighL', 'shinL', 'footL'],
      footR: ['thighR', 'shinR', 'footR'],
    };
    ikLabels = {
      handL: isMonster ? 'Garra Esq.' : 'Mão Esq.',
      handR: isMonster ? 'Garra Dir.' : 'Mão Dir.',
      footL: 'Pé Esq.',
      footR: 'Pé Dir.',
    };
    poleOffsets = {
      armL: new THREE.Vector3(-0.4, -0.18, -0.65),
      armR: new THREE.Vector3(0.4, -0.18, -0.65),
      legL: new THREE.Vector3(-0.15, 0, 0.65),
      legR: new THREE.Vector3(0.15, 0, 0.65),
    };
  }

  root.updateMatrixWorld(true);
  const bones = jointList.map((j) => j.bone);
  const boneInverses = bones.map((b) => b.matrixWorld.clone().invert());
  const skeleton = new THREE.Skeleton(bones, boneInverses);

  const ikTargets = {
    handL: new THREE.Vector3(),
    handR: new THREE.Vector3(),
    footL: new THREE.Vector3(),
    footR: new THREE.Vector3(),
  };

  const rig: Articulated3DRig = {
    archetype,
    root,
    skeleton,
    joints,
    jointList,
    selectableMeshes,
    outlineMeshes,
    mannequinMeshes,
    propKatana,
    propStaff,
    ikMap,
    ikLabels,
    ikTargets,
    poleOffsets,
    faceMeshes,
  };

  syncIKTargetsFromRig(rig);
  return rig;
}

export function setRig3DFaceExpression(rig: Articulated3DRig, expr: FaceExpr3D) {
  if (!rig.faceMeshes) return;
  const { eyeL, eyeR, mouth } = rig.faceMeshes;
  eyeL.rotation.set(0, 0, 0);
  eyeR.rotation.set(0, 0, 0);
  eyeL.scale.set(1, 1, 1);
  eyeR.scale.set(1, 1, 1);
  mouth.scale.set(1, 1, 1);
  mouth.position.y = 0.078;

  if (expr === 'blink') {
    eyeL.scale.set(1.15, 0.18, 1);
    eyeR.scale.set(1.15, 0.18, 1);
  } else if (expr === 'happy') {
    eyeL.scale.set(1.15, 0.35, 1);
    eyeR.scale.set(1.15, 0.35, 1);
    eyeL.rotation.z = 0.18;
    eyeR.rotation.z = -0.18;
    mouth.scale.set(1.35, 1.8, 1);
  } else if (expr === 'angry') {
    eyeL.rotation.z = -0.32;
    eyeR.rotation.z = 0.32;
    eyeL.scale.set(1.1, 0.72, 1);
    eyeR.scale.set(1.1, 0.72, 1);
    mouth.scale.set(1.15, 1.4, 1);
  } else if (expr === 'shout') {
    eyeL.scale.set(1.15, 1.25, 1);
    eyeR.scale.set(1.15, 1.25, 1);
    mouth.scale.set(1.35, 3.6, 1);
  } else if (expr === 'talk_o') {
    mouth.scale.set(0.65, 2.4, 1);
  }
}

export interface MorphTargetEntry {
  key: string;
  meshName: string;
  targetName: string;
  index: number;
  mesh: THREE.Mesh;
}

export function collectMorphTargets(root: THREE.Object3D): MorphTargetEntry[] {
  const list: MorphTargetEntry[] = [];
  const usedNames = new Set<string>();
  let meshSeq = 0;
  root.traverse((o: any) => {
    if (!o.isMesh || !o.morphTargetDictionary || !o.morphTargetInfluences) return;
    if (!o.name || usedNames.has(o.name)) {
      o.name = `${o.name || 'MorphMesh'}_${++meshSeq}`;
    }
    usedNames.add(o.name);
    Object.entries(o.morphTargetDictionary as Record<string, number>).forEach(([targetName, index]) => {
      list.push({
        key: `${o.name}::${targetName}`,
        meshName: o.name,
        targetName,
        index,
        mesh: o as THREE.Mesh,
      });
    });
  });
  return list;
}

export function applyMorphTargetValues(entries: MorphTargetEntry[], values: Record<string, number> | undefined) {
  if (!entries.length) return;
  for (const entry of entries) {
    if (!entry.mesh.morphTargetInfluences) continue;
    const val = values?.[entry.key] ?? values?.[entry.targetName] ?? 0;
    entry.mesh.morphTargetInfluences[entry.index] = Math.max(0, Math.min(1, val));
  }
}

function transformMorphPositionDeltas(geo: THREE.BufferGeometry, worldMat: THREE.Matrix4) {
  const morphPos = geo.morphAttributes?.position;
  if (!morphPos || !morphPos.length) return;
  const linear = worldMat.clone();
  linear.setPosition(0, 0, 0);
  const delta = new THREE.Vector3();
  for (const attr of morphPos) {
    for (let i = 0; i < attr.count; i++) {
      delta.fromBufferAttribute(attr, i).applyMatrix4(linear);
      attr.setXYZ(i, delta.x, delta.y, delta.z);
    }
    attr.needsUpdate = true;
  }
}

export function addCustomRigBone(
  rig: Articulated3DRig,
  rawName: string,
  parentId: BoneId3D,
  localOffset: [number, number, number] = [0, 0.14, -0.1]
): Rig3DJointInfo | null {
  const parentInfo = rig.joints[parentId] || rig.jointList[0];
  if (!parentInfo) return null;

  const cleanSlug = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '') || `extra_${rig.jointList.length + 1}`;

  let uniqueId = cleanSlug;
  let n = 2;
  while (rig.joints[uniqueId]) {
    uniqueId = `${cleanSlug}_${n++}`;
  }

  const exportName =
    rig.archetype === 'humanoid'
      ? `mixamorig_${uniqueId}`
      : `kuroi_${rig.archetype}_${uniqueId}`;

  // Preserve current live pose so boneInverses are ALWAYS computed at neutral bind pose
  const savedRootPos = rig.root.position.clone();
  const savedRootRot = rig.root.rotation.clone();
  const savedRootScale = rig.root.scale.clone();
  const savedJoints = rig.jointList.map((j) => ({
    pos: j.pivot.position.clone(),
    rot: j.pivot.rotation.clone(),
    scale: j.pivot.scale.clone(),
  }));

  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  rig.root.scale.set(1, 1, 1);
  rig.jointList.forEach((j) => {
    j.pivot.position.set(...j.defaultPos);
    j.pivot.rotation.set(...j.defaultEuler);
    j.pivot.scale.set(1, 1, 1);
  });

  const bone = new THREE.Bone();
  bone.name = exportName;
  bone.position.set(...localOffset);
  parentInfo.pivot.add(bone);

  // Visual selectable marker for custom bone (never exported into game .GLB)
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.048, 0),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.5,
      roughness: 0.35,
    })
  );
  marker.userData.jointId = uniqueId;
  marker.userData.isRigGizmo = true;
  marker.layers.enable(1);
  bone.add(marker);
  rig.selectableMeshes.push(marker);
  rig.mannequinMeshes.push(marker);

  const info: Rig3DJointInfo = {
    id: uniqueId,
    label: rawName.trim() || uniqueId,
    exportName,
    pivot: bone,
    bone,
    defaultEuler: [0, 0, 0],
    defaultPos: localOffset,
    isCustom: true,
    parentId: parentInfo.id,
  };
  rig.joints[uniqueId] = info;
  rig.jointList.push(info);

  rig.root.updateMatrixWorld(true);
  rig.skeleton.bones = rig.jointList.map((j) => j.bone);
  rig.skeleton.boneInverses = rig.skeleton.bones.map((b) => b.matrixWorld.clone().invert());
  rig.skeleton.init();

  // Restore live user pose onto all existing joints (new bone stays at neutral)
  rig.root.position.copy(savedRootPos);
  rig.root.rotation.copy(savedRootRot);
  rig.root.scale.copy(savedRootScale);
  savedJoints.forEach((sv, idx) => {
    const j = rig.jointList[idx];
    if (j) {
      j.pivot.position.copy(sv.pos);
      j.pivot.rotation.copy(sv.rot);
      j.pivot.scale.copy(sv.scale);
    }
  });
  rig.root.updateMatrixWorld(true);

  return info;
}

/**
 * Adds 10 Mixamo-compatible hand finger root bones (Thumb/Index/Middle/Ring/Pinky on L & R)
 * for close-up hand animations without cluttering basic rigs.
 */
export function addMixamoFingerBones(rig: Articulated3DRig): number {
  const defs: [string, string, BoneId3D, [number, number, number]][] = [
    ['LeftHandThumb1', 'Polegar Esq.', 'handL', [-0.035, -0.03, 0.035]],
    ['LeftHandIndex1', 'Indicador Esq.', 'handL', [-0.024, -0.1, 0.02]],
    ['LeftHandMiddle1', 'Médio Esq.', 'handL', [-0.006, -0.105, 0.01]],
    ['LeftHandRing1', 'Anelar Esq.', 'handL', [0.012, -0.1, 0.002]],
    ['LeftHandPinky1', 'Mindinho Esq.', 'handL', [0.028, -0.092, -0.008]],
    ['RightHandThumb1', 'Polegar Dir.', 'handR', [0.035, -0.03, 0.035]],
    ['RightHandIndex1', 'Indicador Dir.', 'handR', [0.024, -0.1, 0.02]],
    ['RightHandMiddle1', 'Médio Dir.', 'handR', [0.006, -0.105, 0.01]],
    ['RightHandRing1', 'Anelar Dir.', 'handR', [-0.012, -0.1, 0.002]],
    ['RightHandPinky1', 'Mindinho Dir.', 'handR', [-0.028, -0.092, -0.008]],
  ];

  let added = 0;
  for (const [slug, label, parentId, offset] of defs) {
    const id = slug.toLowerCase();
    if (rig.joints[id] || !rig.joints[parentId]) continue;
    const created = addCustomRigBone(rig, slug, parentId, offset);
    if (created) {
      created.label = label;
      created.exportName = rig.archetype === 'humanoid' ? `mixamorig_${slug}` : `kuroi_${slug}`;
      created.bone.name = created.exportName;
      added++;
    }
  }
  return added;
}

export function removeCustomRigBone(
  rig: Articulated3DRig,
  boneId: BoneId3D,
  boundSkinGroup?: THREE.Group | null
): boolean {
  const info = rig.joints[boneId];
  if (!info || !info.isCustom) return false;
  const removedIdx = rig.jointList.findIndex((j) => j.id === boneId);

  const savedRootPos = rig.root.position.clone();
  const savedRootRot = rig.root.rotation.clone();
  const savedRootScale = rig.root.scale.clone();
  const savedById = new Map<string, { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3 }>();
  rig.jointList.forEach((j) => {
    if (j.id !== boneId) {
      savedById.set(j.id, {
        pos: j.pivot.position.clone(),
        rot: j.pivot.rotation.clone(),
        scale: j.pivot.scale.clone(),
      });
    }
  });

  if (info.pivot.parent) {
    info.pivot.parent.remove(info.pivot);
  }
  delete rig.joints[boneId];
  if (removedIdx >= 0) rig.jointList.splice(removedIdx, 1);

  for (let i = rig.selectableMeshes.length - 1; i >= 0; i--) {
    if (rig.selectableMeshes[i].userData?.jointId === boneId) {
      rig.selectableMeshes.splice(i, 1);
    }
  }
  for (let i = rig.mannequinMeshes.length - 1; i >= 0; i--) {
    if (rig.mannequinMeshes[i].userData?.jointId === boneId) {
      rig.mannequinMeshes.splice(i, 1);
    }
  }

  // Remap skinIndices on any bound SkinnedMesh so indices stay aligned after removing an intermediate bone
  if (boundSkinGroup && removedIdx >= 0) {
    const fallbackIdx = Math.max(
      0,
      info.parentId ? rig.jointList.findIndex((j) => j.id === info.parentId) : 0
    );
    boundSkinGroup.traverse((o: any) => {
      if (!o.isSkinnedMesh || !o.geometry) return;
      const idxAttr = o.geometry.getAttribute?.('skinIndex') as THREE.BufferAttribute | undefined;
      const wtAttr = o.geometry.getAttribute?.('skinWeight') as THREE.BufferAttribute | undefined;
      if (!idxAttr || !wtAttr) return;
      for (let i = 0; i < idxAttr.count; i++) {
        let changed = false;
        const b = [idxAttr.getX(i), idxAttr.getY(i), idxAttr.getZ(i), idxAttr.getW(i)];
        const w = [wtAttr.getX(i), wtAttr.getY(i), wtAttr.getZ(i), wtAttr.getW(i)];
        for (let k = 0; k < 4; k++) {
          if (b[k] === removedIdx) {
            b[k] = fallbackIdx;
            changed = true;
          } else if (b[k] > removedIdx) {
            b[k] -= 1;
            changed = true;
          }
        }
        if (changed) {
          idxAttr.setXYZW(i, b[0], b[1], b[2], b[3]);
          const sum = w[0] + w[1] + w[2] + w[3] || 1;
          wtAttr.setXYZW(i, w[0] / sum, w[1] / sum, w[2] / sum, w[3] / sum);
        }
      }
      idxAttr.needsUpdate = true;
      wtAttr.needsUpdate = true;
    });
  }

  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  rig.root.scale.set(1, 1, 1);
  rig.jointList.forEach((j) => {
    j.pivot.position.set(...j.defaultPos);
    j.pivot.rotation.set(...j.defaultEuler);
    j.pivot.scale.set(1, 1, 1);
  });

  rig.root.updateMatrixWorld(true);
  rig.skeleton.bones = rig.jointList.map((j) => j.bone);
  rig.skeleton.boneInverses = rig.skeleton.bones.map((b) => b.matrixWorld.clone().invert());
  rig.skeleton.init();

  rig.root.position.copy(savedRootPos);
  rig.root.rotation.copy(savedRootRot);
  rig.root.scale.copy(savedRootScale);
  rig.jointList.forEach((j) => {
    const sv = savedById.get(j.id);
    if (sv) {
      j.pivot.position.copy(sv.pos);
      j.pivot.rotation.copy(sv.rot);
      j.pivot.scale.copy(sv.scale);
    }
  });
  rig.root.updateMatrixWorld(true);
  return true;
}

/**
 * Assigns smooth local vertex weights on boundSkinGroup around a newly added custom bone
 * (e.g. cape, back hair, ear, scarf, tail) without disturbing distant anatomy.
 */
export function bindCustomBoneNearbyWeights(
  skinnedGroup: THREE.Group,
  rig: Articulated3DRig,
  boneId: BoneId3D,
  radius = 0.26,
  maxBlend = 0.85
): number {
  const boneIdx = rig.jointList.findIndex((j) => j.id === boneId);
  const info = rig.joints[boneId];
  if (boneIdx < 0 || !info) return 0;

  // Measure bone position in rest/world space via boneInverses
  const restWorld = new THREE.Vector3();
  if (rig.skeleton.boneInverses[boneIdx]) {
    const inv = rig.skeleton.boneInverses[boneIdx].clone().invert();
    restWorld.setFromMatrixPosition(inv);
  } else {
    info.pivot.getWorldPosition(restWorld);
  }

  let affected = 0;
  const vPos = new THREE.Vector3();
  const rSafe = Math.max(0.04, radius);

  skinnedGroup.traverse((o: any) => {
    if (!o.isSkinnedMesh || !o.geometry || o.userData?.isGameOutlineShell) return;
    const posAttr = o.geometry.getAttribute?.('position') as THREE.BufferAttribute | undefined;
    const idxAttr = o.geometry.getAttribute?.('skinIndex') as THREE.BufferAttribute | undefined;
    const wtAttr = o.geometry.getAttribute?.('skinWeight') as THREE.BufferAttribute | undefined;
    if (!posAttr || !idxAttr || !wtAttr) return;

    for (let i = 0; i < posAttr.count; i++) {
      vPos.fromBufferAttribute(posAttr, i);
      const d = vPos.distanceTo(restWorld);
      if (d >= rSafe) continue;

      const falloff = Math.pow(1 - d / rSafe, 1.6) * maxBlend;
      if (falloff <= 0.02) continue;

      const b = [
        Math.round(idxAttr.getX(i)),
        Math.round(idxAttr.getY(i)),
        Math.round(idxAttr.getZ(i)),
        Math.round(idxAttr.getW(i)),
      ];
      const w = [wtAttr.getX(i), wtAttr.getY(i), wtAttr.getZ(i), wtAttr.getW(i)];

      // Scale down existing weights cleanly and insert/update custom bone slot
      const scaleOld = Math.max(0, 1 - falloff);
      let existingSlot = -1;
      let minSlot = 0;
      for (let k = 0; k < 4; k++) {
        w[k] *= scaleOld;
        if (b[k] === boneIdx) existingSlot = k;
        if (w[k] < w[minSlot]) minSlot = k;
      }

      if (existingSlot >= 0) {
        w[existingSlot] += falloff;
      } else {
        b[minSlot] = boneIdx;
        w[minSlot] = falloff;
      }

      const sum = w[0] + w[1] + w[2] + w[3] || 1;
      idxAttr.setXYZW(i, b[0], b[1], b[2], b[3]);
      wtAttr.setXYZW(i, w[0] / sum, w[1] / sum, w[2] / sum, w[3] / sum);
      affected++;
    }
    idxAttr.needsUpdate = true;
    wtAttr.needsUpdate = true;
  });

  return affected;
}

export function setRig3DOutline(rig: Articulated3DRig, enabled: boolean) {
  rig.outlineMeshes.forEach((m) => {
    m.visible = enabled;
  });
}

export function setRig3DMannequinVisible(rig: Articulated3DRig, visible: boolean) {
  rig.mannequinMeshes.forEach((m) => {
    m.visible = visible;
  });
}

export function applyRig3DBodyStyle(
  rig: Articulated3DRig,
  style: Rig3DBodyStyle,
  hasBoundMeshes = false
) {
  const head = rig.joints.head?.pivot;
  const chest = rig.joints.chest?.pivot;
  const thighL = rig.joints.thighL?.pivot;
  const thighR = rig.joints.thighR?.pivot;
  if (!head || !chest || !thighL || !thighR) return;

  // Never squash/stretch bone scales on already-skinned imported .GLB meshes (would warp boneInverses)
  if (hasBoundMeshes || style === 'anime') {
    head.scale.set(1, 1, 1);
    chest.scale.set(1, 1, 1);
    thighL.scale.set(1, 1, 1);
    thighR.scale.set(1, 1, 1);
  } else if (style === 'chibi') {
    head.scale.set(1.52, 1.48, 1.52);
    chest.scale.set(0.88, 0.78, 0.92);
    thighL.scale.set(1.12, 0.76, 1.12);
    thighR.scale.set(1.12, 0.76, 1.12);
  } else if (style === 'hero') {
    head.scale.set(0.95, 0.98, 0.95);
    chest.scale.set(1.24, 1.06, 1.18);
    thighL.scale.set(1.15, 1.06, 1.15);
    thighR.scale.set(1.15, 1.06, 1.15);
  }
  syncIKTargetsFromRig(rig);
}

export type AutoRigBindMode = 'organic' | 'rigid';

export type MixamoMarkerKey =
  | 'chin'
  | 'groin'
  | 'shoulderL'
  | 'elbowL'
  | 'wristL'
  | 'shoulderR'
  | 'elbowR'
  | 'wristR'
  | 'kneeL'
  | 'ankleL'
  | 'kneeR'
  | 'ankleR';

export type MixamoMarkerSet = Record<MixamoMarkerKey, [number, number, number]>;

export interface GLBRigInspection {
  hasSkinnedMesh: boolean;
  boneCount: number;
  skinnedCount: number;
  meshCount: number;
  vertexCount: number;
  triangleCount: number;
}

/**
 * Inspects any imported Three.js hierarchy for existing skeletons, skinned meshes, and polygon counts.
 */
export function inspectGLBRigs(root: THREE.Object3D): GLBRigInspection {
  let boneCount = 0;
  let skinnedCount = 0;
  let meshCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;

  root.traverse((o: any) => {
    if (o.isBone) boneCount++;
    if (o.isMesh && !o.userData?.isGameOutlineShell && !o.userData?.isRigGizmo) {
      meshCount++;
      if (o.isSkinnedMesh) skinnedCount++;
      const pos = o.geometry?.getAttribute?.('position');
      if (pos) {
        vertexCount += pos.count;
        triangleCount += o.geometry.index ? Math.floor(o.geometry.index.count / 3) : Math.floor(pos.count / 3);
      }
    }
  });

  return {
    hasSkinnedMesh: skinnedCount > 0 || boneCount > 0,
    boneCount,
    skinnedCount,
    meshCount,
    vertexCount,
    triangleCount,
  };
}

/**
 * Bakes any existing SkinnedMesh bone deformation into clean static THREE.Mesh instances
 * and completely removes old THREE.Bone / Skeleton nodes so dual rigs never twist the model.
 */
export function bakeAndStripExistingSkeleton(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();

  const cleanGroup = new THREE.Group();
  cleanGroup.name = root.name ? `${root.name}_StaticBaked` : 'StaticBakedModel';
  cleanGroup.position.copy(root.position);
  cleanGroup.rotation.copy(root.rotation);
  cleanGroup.scale.copy(root.scale);
  cleanGroup.visible = root.visible;

  const v = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const localToRoot = new THREE.Matrix4();
  const normMat = new THREE.Matrix3();

  root.traverse((o: any) => {
    if (!o.isMesh || !o.geometry) return;
    if (o.userData?.isGameOutlineShell || o.userData?.isRigGizmo || o.userData?.ikKey) return;

    const rawGeo: THREE.BufferGeometry = o.geometry.clone();
    localToRoot.multiplyMatrices(rootInv, o.matrixWorld);

    const posAttr = rawGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!posAttr) return;

    let deformedByBones = false;
    if (
      o.isSkinnedMesh &&
      o.skeleton &&
      o.skeleton.bones?.length > 0 &&
      rawGeo.attributes.skinIndex &&
      rawGeo.attributes.skinWeight
    ) {
      o.updateMatrixWorld(true);
      o.skeleton.bones.forEach((b: THREE.Bone) => b.updateMatrixWorld(true));
      o.skeleton.update();
      if (o.bindMode === 'attached') {
        o.bindMatrixInverse.copy(o.matrixWorld).invert();
      } else {
        o.bindMatrixInverse.copy(o.bindMatrix).invert();
      }
      const skinIdx = rawGeo.getAttribute('skinIndex') as THREE.BufferAttribute;
      const skinWeight = rawGeo.getAttribute('skinWeight') as THREE.BufferAttribute;
      const boneCount = o.skeleton.bones.length;
      const origV = new THREE.Vector3();

      for (let i = 0; i < posAttr.count; i++) {
        origV.fromBufferAttribute(posAttr, i);
        v.copy(origV);
        const w0 = Math.max(0, skinWeight.getX(i));
        const w1 = Math.max(0, skinWeight.getY(i));
        const w2 = Math.max(0, skinWeight.getZ(i));
        const w3 = Math.max(0, skinWeight.getW(i));
        const wSum = w0 + w1 + w2 + w3;

        if (wSum > 1e-5) {
          const i0 = Math.round(skinIdx.getX(i));
          const i1 = Math.round(skinIdx.getY(i));
          const i2 = Math.round(skinIdx.getZ(i));
          const i3 = Math.round(skinIdx.getW(i));
          const hasValidBone =
            (w0 > 1e-6 && i0 >= 0 && i0 < boneCount) ||
            (w1 > 1e-6 && i1 >= 0 && i1 < boneCount) ||
            (w2 > 1e-6 && i2 >= 0 && i2 < boneCount) ||
            (w3 > 1e-6 && i3 >= 0 && i3 < boneCount);

          if (hasValidBone && typeof o.applyBoneTransform === 'function') {
            (o as THREE.SkinnedMesh).applyBoneTransform(i, v);
            if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) {
              v.copy(origV);
            } else {
              deformedByBones = true;
            }
          }
        }
        v.applyMatrix4(localToRoot);
        posAttr.setXYZ(i, v.x, v.y, v.z);
      }
      posAttr.needsUpdate = true;
    } else {
      rawGeo.applyMatrix4(localToRoot);
    }

    // Remove legacy skinning attributes completely
    rawGeo.deleteAttribute('skinIndex');
    rawGeo.deleteAttribute('skinWeight');
    transformMorphPositionDeltas(rawGeo, localToRoot);

    if (deformedByBones || !rawGeo.attributes.normal) {
      rawGeo.computeVertexNormals();
    } else if (rawGeo.attributes.normal) {
      const nAttr = rawGeo.getAttribute('normal') as THREE.BufferAttribute;
      normMat.getNormalMatrix(localToRoot);
      for (let i = 0; i < nAttr.count; i++) {
        nrm.fromBufferAttribute(nAttr, i).applyMatrix3(normMat).normalize();
        nAttr.setXYZ(i, nrm.x, nrm.y, nrm.z);
      }
      nAttr.needsUpdate = true;
    }
    rawGeo.computeBoundingBox();
    rawGeo.computeBoundingSphere();

    const matClone = Array.isArray(o.material)
      ? o.material.map((m: THREE.Material) => m.clone())
      : o.material
      ? o.material.clone()
      : new THREE.MeshStandardMaterial({ color: 0xcbd5e1 });

    const staticMesh = new THREE.Mesh(rawGeo, matClone);
    staticMesh.name = o.name || 'StaticPart';
    staticMesh.castShadow = o.castShadow;
    staticMesh.receiveShadow = o.receiveShadow;
    staticMesh.userData = {
      ...o.userData,
      isStaticBaked: true,
    };
    if (o.morphTargetDictionary && o.morphTargetInfluences) {
      staticMesh.morphTargetDictionary = { ...o.morphTargetDictionary };
      staticMesh.morphTargetInfluences = [...o.morphTargetInfluences];
    }
    cleanGroup.add(staticMesh);
  });

  cleanGroup.updateMatrixWorld(true);
  return cleanGroup;
}

/**
 * Generates Mixamo-style default anatomical joint markers from any character bounding box.
 */
export function generateDefaultMixamoMarkersFromBox(box: THREE.Box3): MixamoMarkerSet {
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const h = Math.max(0.2, size.y);
  const w = Math.max(0.2, size.x);
  const cx = center.x;
  const cz = center.z;
  const minY = box.min.y;

  // Detect wide T/A-pose span vs narrow arms
  const halfSpan = Math.min(w * 0.44, Math.max(h * 0.24, w * 0.36));
  const shoulderHalf = Math.min(w * 0.16, h * 0.125);
  const elbowHalf = (shoulderHalf + halfSpan) * 0.52;
  const kneeHalf = Math.min(w * 0.11, h * 0.07);

  return {
    chin: [cx, minY + h * 0.79, cz + Math.min(0.05, size.z * 0.06)],
    groin: [cx, minY + h * 0.48, cz],
    shoulderL: [cx - shoulderHalf, minY + h * 0.72, cz],
    elbowL: [cx - elbowHalf, minY + h * 0.61, cz - h * 0.015],
    wristL: [cx - halfSpan, minY + h * 0.50, cz + h * 0.01],
    shoulderR: [cx + shoulderHalf, minY + h * 0.72, cz],
    elbowR: [cx + elbowHalf, minY + h * 0.61, cz - h * 0.015],
    wristR: [cx + halfSpan, minY + h * 0.50, cz + h * 0.01],
    kneeL: [cx - kneeHalf, minY + h * 0.26, cz + h * 0.015],
    ankleL: [cx - kneeHalf * 1.04, minY + h * 0.05, cz],
    kneeR: [cx + kneeHalf, minY + h * 0.26, cz + h * 0.015],
    ankleR: [cx + kneeHalf * 1.04, minY + h * 0.05, cz],
  };
}

/**
 * Scans actual mesh vertices in world space so T-pose, A-pose, Chibi, and tall-hat/headdress
 * models get accurately placed Mixamo markers (shoulders, elbows, wrists, chin, groin, knees, ankles).
 */
export function estimateMixamoMarkersFromObject(root: THREE.Object3D): MixamoMarkerSet {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const fallback = generateDefaultMixamoMarkersFromBox(box);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const h = Math.max(0.2, size.y);
  const w = Math.max(0.2, size.x);
  const minY = box.min.y;
  const cx = center.x;

  const pts: THREE.Vector3[] = [];
  const tmp = new THREE.Vector3();
  root.traverse((o: any) => {
    if (!o.isMesh || !o.geometry) return;
    if (o.userData?.isGameOutlineShell || o.userData?.isRigGizmo || o.userData?.ikKey) return;
    const pos = o.geometry.getAttribute?.('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const stride = pos.count > 12000 ? Math.ceil(pos.count / 6000) : 1;
    for (let i = 0; i < pos.count; i += stride) {
      tmp.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (Number.isFinite(tmp.x) && Number.isFinite(tmp.y) && Number.isFinite(tmp.z)) {
        pts.push(tmp.clone());
      }
    }
  });

  if (pts.length < 30) return fallback;

  const median = (arr: number[], fb: number) => {
    if (arr.length === 0) return fb;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length * 0.5)];
  };

  // Core torso Z center (ignore long back hair / capes / front props)
  const coreZs: number[] = [];
  for (const p of pts) {
    if (Math.abs(p.x - cx) < h * 0.08 && p.y > minY + h * 0.34 && p.y < minY + h * 0.68) {
      coreZs.push(p.z);
    }
  }
  const cz = median(coreZs, center.z);

  // 1) Find widest central head slice across 50%..92% height so tall hats/cat-ears never hijack neck detection!
  let headPeakY = minY + h * 0.86;
  let headMaxSpanX = 0;
  for (let s = 0; s < 16; s++) {
    const y0 = minY + h * (0.50 + (s / 16) * 0.40);
    const y1 = y0 + h * 0.032;
    let minSX = Infinity;
    let maxSX = -Infinity;
    let cnt = 0;
    for (const p of pts) {
      if (p.y >= y0 && p.y <= y1 && Math.abs(p.x - cx) < h * 0.24 && Math.abs(p.z - cz) < h * 0.24) {
        if (p.x < minSX) minSX = p.x;
        if (p.x > maxSX) maxSX = p.x;
        cnt++;
      }
    }
    if (cnt >= 5) {
      const span = maxSX - minSX;
      if (span > headMaxSpanX) {
        headMaxSpanX = span;
        headPeakY = (y0 + y1) * 0.5;
      }
    }
  }

  // 2) Detect true neck pinch (chin Y) STRICTLY below headPeakY, filtering out back hair (z < cz - 0.06h)
  const neckSearchLo = minY + h * 0.44;
  const neckSearchHi = Math.max(neckSearchLo + h * 0.08, Math.min(minY + h * 0.82, headPeakY - h * 0.025));
  let chinY = Math.min(neckSearchHi, fallback.chin[1]);
  let bestNeckWidth = Infinity;
  const neckSlices = 20;
  for (let s = 0; s < neckSlices; s++) {
    const y0 = neckSearchLo + (s / neckSlices) * (neckSearchHi - neckSearchLo);
    const y1 = y0 + h * 0.032;
    let minSliceX = Infinity;
    let maxSliceX = -Infinity;
    let cnt = 0;
    for (const p of pts) {
      if (
        p.y >= y0 &&
        p.y <= y1 &&
        Math.abs(p.x - cx) < h * 0.15 &&
        p.z >= cz - h * 0.06 &&
        p.z <= cz + h * 0.11
      ) {
        if (p.x < minSliceX) minSliceX = p.x;
        if (p.x > maxSliceX) maxSliceX = p.x;
        cnt++;
      }
    }
    if (cnt >= 4) {
      const spanX = maxSliceX - minSliceX;
      if (spanX > h * 0.02 && spanX < bestNeckWidth) {
        bestNeckWidth = spanX;
        chinY = (y0 + y1) * 0.5 + h * 0.02;
      }
    }
  }
  chinY = Math.max(minY + h * 0.44, Math.min(minY + h * 0.84, chinY));

  // 3) Detect groin/pelvis split by scanning upward for a real inner horizontal gap between two legs (ignores hollow skirts!)
  let detectedGroinY = Math.min(chinY - h * 0.18, minY + h * 0.45);
  let lastLegSplitY = -Infinity;
  for (let s = 0; s < 18; s++) {
    const y0 = minY + h * 0.06 + (s / 18) * Math.max(h * 0.08, chinY - minY - h * 0.22);
    const y1 = y0 + h * 0.03;
    let cntL = 0;
    let cntR = 0;
    let cntMid = 0;
    let maxL = -Infinity;
    let minR = Infinity;
    for (const p of pts) {
      if (p.y >= y0 && p.y <= y1 && Math.abs(p.z - cz) < h * 0.18 && Math.abs(p.x - cx) < h * 0.22) {
        if (p.x < cx - h * 0.015) {
          cntL++;
          if (p.x > maxL) maxL = p.x;
        } else if (p.x > cx + h * 0.015) {
          cntR++;
          if (p.x < minR) minR = p.x;
        } else {
          cntMid++;
        }
      }
    }
    const innerGap = minR - maxL;
    if (cntL >= 3 && cntR >= 3 && cntMid === 0 && innerGap > h * 0.032) {
      lastLegSplitY = (y0 + y1) * 0.5;
    }
  }
  if (lastLegSplitY > minY + h * 0.12 && lastLegSplitY < chinY - h * 0.14) {
    detectedGroinY = lastLegSplitY + h * 0.022;
  }
  const groinY = Math.max(minY + h * 0.20, Math.min(chinY - h * 0.15, detectedGroinY));

  // 4) Detect lateral arm extent strictly inside torso/arm band [groinY - 0.04h, chinY - 0.015h]
  const lateralXs: number[] = [];
  for (const p of pts) {
    if (p.y >= groinY - h * 0.04 && p.y <= chinY - h * 0.015) {
      lateralXs.push(Math.abs(p.x - cx));
    }
  }
  lateralXs.sort((a, b) => a - b);
  const armSpanX = lateralXs.length > 10
    ? lateralXs[Math.min(lateralXs.length - 1, Math.floor(lateralXs.length * 0.99))]
    : w * 0.44;
  const hasExtendedArms = armSpanX > h * 0.19;

  const sampleBand = (
    xMin: number,
    xMax: number,
    yMin: number,
    yMax: number,
    fb: [number, number, number]
  ): [number, number, number] => {
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (const p of pts) {
      if (p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax && Math.abs(p.z - cz) < h * 0.24) {
        xs.push(p.x);
        ys.push(p.y);
        zs.push(p.z);
      }
    }
    if (xs.length < 3) return fb;
    return [median(xs, fb[0]), median(ys, fb[1]), median(zs, fb[2])];
  };

  let shL = [...fallback.shoulderL] as [number, number, number];
  let elL = [...fallback.elbowL] as [number, number, number];
  let wrL = [...fallback.wristL] as [number, number, number];
  let shR = [...fallback.shoulderR] as [number, number, number];
  let elR = [...fallback.elbowR] as [number, number, number];
  let wrR = [...fallback.wristR] as [number, number, number];

  if (hasExtendedArms) {
    const yLo = Math.max(minY + h * 0.16, groinY - h * 0.08);
    const yHi = Math.max(yLo + h * 0.08, chinY - h * 0.015);
    const sX = Math.max(h * 0.085, Math.min(h * 0.16, armSpanX * 0.34));
    const wX = Math.max(sX + h * 0.1, armSpanX * 0.82);
    const eX = (sX + wX) * 0.5;
    const band = Math.max(h * 0.045, armSpanX * 0.13);

    const shYLo = Math.max(yLo, chinY - (chinY - groinY) * 0.42);
    shL = sampleBand(cx - sX - band, cx - sX + band * 0.5, shYLo, yHi, [cx - sX, chinY - h * 0.06, cz]);
    shR = sampleBand(cx + sX - band * 0.5, cx + sX + band, shYLo, yHi, [cx + sX, chinY - h * 0.06, cz]);

    wrL = sampleBand(cx - armSpanX, cx - wX + band * 0.5, yLo, yHi, [cx - wX, shL[1] - h * 0.08, cz]);
    wrR = sampleBand(cx + wX - band * 0.5, cx + armSpanX, yLo, yHi, [cx + wX, shR[1] - h * 0.08, cz]);

    const elMinYL = Math.min(shL[1], wrL[1]) - h * 0.05;
    const elMaxYL = Math.max(shL[1], wrL[1]) + h * 0.05;
    elL = sampleBand(cx - eX - band, cx - eX + band, elMinYL, elMaxYL, [(shL[0] + wrL[0]) * 0.5, (shL[1] + wrL[1]) * 0.5, cz - h * 0.01]);

    const elMinYR = Math.min(shR[1], wrR[1]) - h * 0.05;
    const elMaxYR = Math.max(shR[1], wrR[1]) + h * 0.05;
    elR = sampleBand(cx + eX - band, cx + eX + band, elMinYR, elMaxYR, [(shR[0] + wrR[0]) * 0.5, (shR[1] + wrR[1]) * 0.5, cz - h * 0.01]);

    shL[0] = Math.min(cx - h * 0.06, shL[0]);
    shR[0] = Math.max(cx + h * 0.06, shR[0]);
  } else {
    const shY = chinY - (chinY - groinY) * 0.18;
    const sX = Math.max(h * 0.07, Math.min(w * 0.25, h * 0.13));
    shL = [cx - sX, shY, cz];
    shR = [cx + sX, shY, cz];
    elL = [cx - sX * 1.15, (shY + groinY) * 0.52, cz - h * 0.01];
    elR = [cx + sX * 1.15, (shY + groinY) * 0.52, cz - h * 0.01];
    wrL = [cx - sX * 1.25, groinY - h * 0.02, cz + h * 0.01];
    wrR = [cx + sX * 1.25, groinY - h * 0.02, cz + h * 0.01];
  }

  // 5) Legs proportional to actual minY..groinY span (works for Chibi & tall Anime!)
  const legH = Math.max(h * 0.15, groinY - minY);
  const legSpread = Math.min(w * 0.12, h * 0.075);
  const kneeBandLo = minY + legH * 0.36;
  const kneeBandHi = minY + legH * 0.68;
  const ankleBandLo = minY + legH * 0.04;
  const ankleBandHi = minY + legH * 0.25;

  const knL = sampleBand(cx - h * 0.18, cx - h * 0.02, kneeBandLo, kneeBandHi, [cx - legSpread, minY + legH * 0.52, cz + h * 0.01]);
  const anL = sampleBand(cx - h * 0.18, cx - h * 0.02, ankleBandLo, ankleBandHi, [cx - legSpread, minY + legH * 0.12, cz]);
  const knR = sampleBand(cx + h * 0.02, cx + h * 0.18, kneeBandLo, kneeBandHi, [cx + legSpread, minY + legH * 0.52, cz + h * 0.01]);
  const anR = sampleBand(cx + h * 0.02, cx + h * 0.18, ankleBandLo, ankleBandHi, [cx + legSpread, minY + legH * 0.12, cz]);

  return {
    chin: [cx, chinY, cz + h * 0.02],
    groin: [cx, groinY, cz],
    shoulderL: shL,
    elbowL: elL,
    wristL: wrL,
    shoulderR: shR,
    elbowR: elR,
    wristR: wrR,
    kneeL: knL,
    ankleL: anL,
    kneeR: knR,
    ankleR: anR,
  };
}

function distSqPointToSegment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-8) {
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    const dz = p.z - a.z;
    return dx * dx + dy * dy + dz * dz;
  }
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq));
  const cx = a.x + abx * t - p.x;
  const cy = a.y + aby * t - p.y;
  const cz = a.z + abz * t - p.z;
  return cx * cx + cy * cy + cz * cz;
}

/**
 * Fits the humanoid rig's bone rest positions to exact Mixamo-style interactive markers
 * and skins meshes with position-welded surface geodesic distance + arm-capsule isolation +
 * Laplacian weight smoothing so flared skirts, hair, ribbons, and limbs bend cleanly without tears.
 */
export function bindStaticModelWithMixamoMarkers(
  rig: Articulated3DRig,
  sourceObject: THREE.Object3D,
  markers: MixamoMarkerSet,
  bindMode: AutoRigBindMode = 'organic',
  options?: { targetHeight?: number }
): THREE.Group {
  // Bake safely directly from live sourceObject (never clone(true) a SkinnedMesh prior to baking)
  const sourceClean = bakeAndStripExistingSkeleton(sourceObject);
  sourceClean.scale.setScalar(1);
  sourceClean.position.set(0, 0, 0);
  sourceClean.rotation.set(0, 0, 0);
  sourceClean.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(sourceClean);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const rawH = Math.max(0.15, rawSize.y);
  const desiredH = options?.targetHeight ?? (rawH > 0.75 && rawH < 2.45 ? rawH : 1.85);
  const normScale = desiredH / rawH;
  const offX = -rawCenter.x * normScale;
  const offY = -rawBox.min.y * normScale;
  const offZ = -rawCenter.z * normScale;

  // Map user's world-space markers using the exact same transform as the character's current world box
  sourceObject.updateMatrixWorld(true);
  const worldBox = new THREE.Box3().setFromObject(sourceObject);
  const worldSize = worldBox.getSize(new THREE.Vector3());
  const worldCenter = worldBox.getCenter(new THREE.Vector3());
  const worldH = Math.max(0.15, worldSize.y);
  const mScale = desiredH / worldH;
  const toRigSpace = (pt: [number, number, number]): THREE.Vector3 =>
    new THREE.Vector3(
      (pt[0] - worldCenter.x) * mScale,
      (pt[1] - worldBox.min.y) * mScale,
      (pt[2] - worldCenter.z) * mScale
    );

  sourceClean.scale.setScalar(normScale);
  sourceClean.position.set(offX, offY, offZ);
  sourceClean.updateMatrixWorld(true);

  const mChin = toRigSpace(markers.chin);
  const mGroin = toRigSpace(markers.groin);
  const mShL = toRigSpace(markers.shoulderL);
  const mElL = toRigSpace(markers.elbowL);
  const mWrL = toRigSpace(markers.wristL);
  const mShR = toRigSpace(markers.shoulderR);
  const mElR = toRigSpace(markers.elbowR);
  const mWrR = toRigSpace(markers.wristR);
  const mKnL = toRigSpace(markers.kneeL);
  const mAnL = toRigSpace(markers.ankleL);
  const mKnR = toRigSpace(markers.kneeR);
  const mAnR = toRigSpace(markers.ankleR);

  // Fit humanoid rig bone rest offsets directly onto the Mixamo markers
  const h = desiredH;
  const hipsW = mGroin.clone();
  const spineW = new THREE.Vector3().lerpVectors(mGroin, mChin, 0.22);
  const spine1W = new THREE.Vector3().lerpVectors(mGroin, mChin, 0.48);
  const chestW = new THREE.Vector3().lerpVectors(mGroin, mChin, 0.72);
  const neckW = new THREE.Vector3(mChin.x, mChin.y - h * 0.018, (mChin.z + chestW.z) * 0.5);
  const headW = new THREE.Vector3(mChin.x, mChin.y + h * 0.045, mChin.z - h * 0.01);
  const topHeadW = new THREE.Vector3(headW.x, Math.max(headW.y + h * 0.11, h * 0.99), headW.z);

  const clavL = new THREE.Vector3().lerpVectors(chestW, mShL, 0.42);
  const clavR = new THREE.Vector3().lerpVectors(chestW, mShR, 0.42);
  const thighLW = new THREE.Vector3(
    THREE.MathUtils.lerp(mGroin.x, mKnL.x, 0.72),
    mGroin.y - h * 0.02,
    THREE.MathUtils.lerp(mGroin.z, mKnL.z, 0.45)
  );
  const thighRW = new THREE.Vector3(
    THREE.MathUtils.lerp(mGroin.x, mKnR.x, 0.72),
    mGroin.y - h * 0.02,
    THREE.MathUtils.lerp(mGroin.z, mKnR.z, 0.45)
  );
  const toeLW = new THREE.Vector3(mAnL.x, Math.max(0.015, mAnL.y - h * 0.028), mAnL.z + h * 0.065);
  const toeRW = new THREE.Vector3(mAnR.x, Math.max(0.015, mAnR.y - h * 0.028), mAnR.z + h * 0.065);

  const handTipL = mWrL.clone().add(mWrL.clone().sub(mElL).normalize().multiplyScalar(h * 0.075));
  const handTipR = mWrR.clone().add(mWrR.clone().sub(mElR).normalize().multiplyScalar(h * 0.075));
  const toeTipL = toeLW.clone().add(new THREE.Vector3(0, 0, h * 0.05));
  const toeTipR = toeRW.clone().add(new THREE.Vector3(0, 0, h * 0.05));

  const targetWorldMap: Partial<Record<BoneId3D, THREE.Vector3>> = {
    hips: hipsW,
    spine: spineW,
    spine1: spine1W,
    chest: chestW,
    neck: neckW,
    head: headW,
    shoulderL: clavL,
    upperArmL: mShL,
    forearmL: mElL,
    handL: mWrL,
    shoulderR: clavR,
    upperArmR: mShR,
    forearmR: mElR,
    handR: mWrR,
    thighL: thighLW,
    shinL: mKnL,
    footL: mAnL,
    toeL: toeLW,
    thighR: thighRW,
    shinR: mKnR,
    footR: mAnR,
    toeR: toeRW,
  };

  // Reset rotations first & assign rest bone positions cleanly in hierarchy order
  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  rig.root.scale.set(1, 1, 1);

  const assignBoneRest = (id: BoneId3D, parentWorld: THREE.Vector3) => {
    const info = rig.joints[id];
    const wp = targetWorldMap[id];
    if (!info || !wp) return;
    info.defaultEuler = [0, 0, 0];
    info.pivot.rotation.set(0, 0, 0);
    const local: [number, number, number] = [
      wp.x - parentWorld.x,
      wp.y - parentWorld.y,
      wp.z - parentWorld.z,
    ];
    info.defaultPos = local;
    info.pivot.position.set(...local);
  };

  assignBoneRest('hips', new THREE.Vector3(0, 0, 0));
  assignBoneRest('spine', hipsW);
  assignBoneRest('spine1', spineW);
  assignBoneRest('chest', spine1W);
  assignBoneRest('neck', chestW);
  assignBoneRest('head', neckW);

  assignBoneRest('shoulderL', chestW);
  assignBoneRest('upperArmL', clavL);
  assignBoneRest('forearmL', mShL);
  assignBoneRest('handL', mElL);

  assignBoneRest('shoulderR', chestW);
  assignBoneRest('upperArmR', clavR);
  assignBoneRest('forearmR', mShR);
  assignBoneRest('handR', mElR);

  assignBoneRest('thighL', hipsW);
  assignBoneRest('shinL', thighLW);
  assignBoneRest('footL', mKnL);
  assignBoneRest('toeL', mAnL);

  assignBoneRest('thighR', hipsW);
  assignBoneRest('shinR', thighRW);
  assignBoneRest('footR', mKnR);
  assignBoneRest('toeR', mAnR);

  rig.root.updateMatrixWorld(true);
  const bones = rig.jointList.map((j) => j.bone);
  const boneIndexById: Record<string, number> = {};
  rig.jointList.forEach((j, idx) => {
    boneIndexById[j.id] = idx;
  });
  rig.skeleton.bones = bones;
  rig.skeleton.boneInverses = bones.map((b) => b.matrixWorld.clone().invert());
  rig.skeleton.init();
  syncIKTargetsFromRig(rig);

  // Build anatomical segments [a, b, boneIdx, region]
  type SegRegion = 'torso' | 'head' | 'armL' | 'armR' | 'legL' | 'legR';
  interface BoneSegment {
    a: THREE.Vector3;
    b: THREE.Vector3;
    boneIdx: number;
    region: SegRegion;
  }
  const segments: BoneSegment[] = [];
  const pushSeg = (id: BoneId3D, a: THREE.Vector3, b: THREE.Vector3, region: SegRegion) => {
    const idx = boneIndexById[id];
    if (idx !== undefined) segments.push({ a, b, boneIdx: idx, region });
  };

  pushSeg('hips', hipsW, spineW, 'torso');
  pushSeg('spine', spineW, spine1W, 'torso');
  pushSeg('spine1', spine1W, chestW, 'torso');
  pushSeg('chest', chestW, neckW, 'torso');
  pushSeg('neck', neckW, headW, 'head');
  pushSeg('head', headW, topHeadW, 'head');

  pushSeg('shoulderL', clavL, mShL, 'torso');
  pushSeg('upperArmL', mShL, mElL, 'armL');
  pushSeg('forearmL', mElL, mWrL, 'armL');
  pushSeg('handL', mWrL, handTipL, 'armL');

  pushSeg('shoulderR', clavR, mShR, 'torso');
  pushSeg('upperArmR', mShR, mElR, 'armR');
  pushSeg('forearmR', mElR, mWrR, 'armR');
  pushSeg('handR', mWrR, handTipR, 'armR');

  pushSeg('thighL', thighLW, mKnL, 'legL');
  pushSeg('shinL', mKnL, mAnL, 'legL');
  pushSeg('footL', mAnL, toeLW, 'legL');
  pushSeg('toeL', toeLW, toeTipL, 'legL');

  pushSeg('thighR', thighRW, mKnR, 'legR');
  pushSeg('shinR', mKnR, mAnR, 'legR');
  pushSeg('footR', mAnR, toeRW, 'legR');
  pushSeg('toeR', toeRW, toeTipR, 'legR');

  const centerX = (mGroin.x + mChin.x) * 0.5;
  const armLenL = mShL.distanceTo(mElL) + mElL.distanceTo(mWrL);
  const armLenR = mShR.distanceTo(mElR) + mElR.distanceTo(mWrR);
  const sleeveRadius = Math.max(h * 0.125, Math.min(h * 0.23, Math.max(armLenL, armLenR) * 0.35));
  const headBoneIdx = boneIndexById['head'] ?? 0;

  const armAxisL = mWrL.clone().sub(mShL);
  if (armAxisL.lengthSq() < 1e-6) armAxisL.set(-1, 0, 0);
  else armAxisL.normalize();

  const armAxisR = mWrR.clone().sub(mShR);
  if (armAxisR.lengthSq() < 1e-6) armAxisR.set(1, 0, 0);
  else armAxisR.normalize();

  const distArmL = (p: THREE.Vector3) =>
    Math.sqrt(
      Math.min(
        distSqPointToSegment(p, mShL, mElL),
        distSqPointToSegment(p, mElL, mWrL),
        distSqPointToSegment(p, mWrL, handTipL)
      )
    );
  const distArmR = (p: THREE.Vector3) =>
    Math.sqrt(
      Math.min(
        distSqPointToSegment(p, mShR, mElR),
        distSqPointToSegment(p, mElR, mWrR),
        distSqPointToSegment(p, mWrR, handTipR)
      )
    );
  const distTorso = (p: THREE.Vector3) =>
    Math.sqrt(
      Math.min(
        distSqPointToSegment(p, hipsW, spine1W),
        distSqPointToSegment(p, spine1W, chestW),
        distSqPointToSegment(p, chestW, neckW)
      )
    );
  const distLegL = (p: THREE.Vector3) =>
    Math.sqrt(
      Math.min(
        distSqPointToSegment(p, thighLW, mKnL),
        distSqPointToSegment(p, mKnL, mAnL),
        distSqPointToSegment(p, mAnL, toeTipL)
      )
    );
  const distLegR = (p: THREE.Vector3) =>
    Math.sqrt(
      Math.min(
        distSqPointToSegment(p, thighRW, mKnR),
        distSqPointToSegment(p, mKnR, mAnR),
        distSqPointToSegment(p, mAnR, toeTipR)
      )
    );

  // Region codes: 0=torso, 1=head, 2=armL, 3=armR, 4=legL, 5=legR
  const allowedBonesByRegion: number[][] = [
    ['hips', 'spine', 'spine1', 'chest', 'shoulderL', 'shoulderR', 'neck']
      .map((id) => boneIndexById[id])
      .filter((x) => x !== undefined),
    ['neck', 'head'].map((id) => boneIndexById[id]).filter((x) => x !== undefined),
    ['shoulderL', 'upperArmL', 'forearmL', 'handL']
      .map((id) => boneIndexById[id])
      .filter((x) => x !== undefined),
    ['shoulderR', 'upperArmR', 'forearmR', 'handR']
      .map((id) => boneIndexById[id])
      .filter((x) => x !== undefined),
    ['hips', 'thighL', 'shinL', 'footL', 'toeL']
      .map((id) => boneIndexById[id])
      .filter((x) => x !== undefined),
    ['hips', 'thighR', 'shinR', 'footR', 'toeR']
      .map((id) => boneIndexById[id])
      .filter((x) => x !== undefined),
  ];

  // Bridge bones allowed ONLY near anatomical shoulder-armpit collar so wide sleeves bend without ripping
  const chestIdx = boneIndexById['chest'];
  const neckIdx = boneIndexById['neck'];
  const hipsIdx = boneIndexById['hips'];
  const shLIdx = boneIndexById['shoulderL'];
  const upArmLIdx = boneIndexById['upperArmL'];
  const shRIdx = boneIndexById['shoulderR'];
  const upArmRIdx = boneIndexById['upperArmR'];
  const thighLIdx = boneIndexById['thighL'];
  const thighRIdx = boneIndexById['thighR'];

  const skinnedGroup = new THREE.Group();
  skinnedGroup.name = 'MixamoAutoSkinnedCharacter';
  const tmpV = new THREE.Vector3();

  sourceClean.traverse((child: any) => {
    if (!child.isMesh || !child.geometry) return;
    const rawGeo: THREE.BufferGeometry = child.geometry.clone();
    rawGeo.applyMatrix4(child.matrixWorld);
    transformMorphPositionDeltas(rawGeo, child.matrixWorld);
    if (!rawGeo.attributes.normal) rawGeo.computeVertexNormals();
    rawGeo.computeBoundingBox();
    rawGeo.computeBoundingSphere();

    const posAttr = rawGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!posAttr) return;
    const count = posAttr.count;
    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    // 1) Weld coincident vertices so UV seams share identical bone weights (zero seam tearing)
    const weldMap = new Map<string, number>();
    const origToWeld = new Int32Array(count);
    const weldPositions: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      tmpV.fromBufferAttribute(posAttr, i);
      const qk = `${Math.round(tmpV.x * 2000)}_${Math.round(tmpV.y * 2000)}_${Math.round(tmpV.z * 2000)}`;
      let wi = weldMap.get(qk);
      if (wi === undefined) {
        wi = weldPositions.length;
        weldMap.set(qk, wi);
        weldPositions.push(tmpV.clone());
      }
      origToWeld[i] = wi;
    }
    const wCount = weldPositions.length;

    // 2) Build welded triangle adjacency graph
    const adjSets: Set<number>[] = Array.from({ length: wCount }, () => new Set<number>());
    const idxAttr = rawGeo.index;
    const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(count / 3);
    for (let t = 0; t < triCount; t++) {
      const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
      const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
      const w0 = origToWeld[i0];
      const w1 = origToWeld[i1];
      const w2 = origToWeld[i2];
      if (w0 !== w1) { adjSets[w0].add(w1); adjSets[w1].add(w0); }
      if (w1 !== w2) { adjSets[w1].add(w2); adjSets[w2].add(w1); }
      if (w2 !== w0) { adjSets[w2].add(w0); adjSets[w0].add(w2); }
    }
    const adj: number[][] = adjSets.map((s) => Array.from(s));

    // 3) Connected islands & detect disconnected hair / headdress / back ribbons
    const compOf = new Int32Array(wCount).fill(-1);
    const islandVerts: number[][] = [];
    const islandIsHair: boolean[] = [];
    const queue = new Int32Array(wCount);
    let compSeq = 0;

    for (let w = 0; w < wCount; w++) {
      if (compOf[w] !== -1) continue;
      let qh = 0;
      let qt = 0;
      queue[qt++] = w;
      compOf[w] = compSeq;
      const verts: number[] = [];
      let maxY = -Infinity;
      let minArmD = Infinity;
      let minWristD = Infinity;
      let touchesArm = 0;

      while (qh < qt) {
        const cur = queue[qh++];
        verts.push(cur);
        const wp = weldPositions[cur];
        if (wp.y > maxY) maxY = wp.y;
        const dA = Math.min(distArmL(wp), distArmR(wp));
        if (dA < minArmD) minArmD = dA;
        if (dA < sleeveRadius * 0.55) touchesArm++;
        const dW = Math.min(wp.distanceTo(mWrL), wp.distanceTo(mWrR));
        if (dW < minWristD) minWristD = dW;
        const nbrs = adj[cur];
        for (let k = 0; k < nbrs.length; k++) {
          const nb = nbrs[k];
          if (compOf[nb] === -1) {
            compOf[nb] = compSeq;
            queue[qt++] = nb;
          }
        }
      }

      const armFrac = touchesArm / Math.max(1, verts.length);
      const isHair =
        maxY >= mChin.y + h * 0.01 &&
        armFrac < 0.08 &&
        minWristD > h * 0.075 &&
        minArmD > h * 0.045;
      islandVerts.push(verts);
      islandIsHair.push(isHair);
      compSeq++;
    }

    // 4) Classify every welded vertex into ONE clean anatomical region (0..5)
    let regionOf = new Uint8Array(wCount);
    for (let w = 0; w < wCount; w++) {
      if (islandIsHair[compOf[w]]) {
        regionOf[w] = 1; // head
        continue;
      }
      const p = weldPositions[w];
      const dArmL = distArmL(p);
      const dArmR = distArmR(p);
      const dT = distTorso(p);
      const dLL = distLegL(p);
      const dLR = distLegR(p);

      // Forward projection along each arm from shoulder toward wrist
      const tShL = tmpV.copy(p).sub(mShL).dot(armAxisL);
      const tShR = tmpV.copy(p).sub(mShR).dot(armAxisR);
      const lowYLimL = Math.min(mWrL.y, mElL.y, mShL.y) - sleeveRadius * 1.25;
      const lowYLimR = Math.min(mWrR.y, mElR.y, mShR.y) - sleeveRadius * 1.25;

      const inArmL =
        p.x < Math.min(centerX - h * 0.025, mShL.x + h * 0.012) &&
        tShL >= -h * 0.012 &&
        p.y >= lowYLimL &&
        p.y < mChin.y + h * 0.035 &&
        dArmL <= sleeveRadius * 1.55 &&
        (p.x < mShL.x - h * 0.018 || (dArmL < dT * 0.72 && Math.abs(p.y - mShL.y) < sleeveRadius * 1.05));

      const inArmR =
        p.x > Math.max(centerX + h * 0.025, mShR.x - h * 0.012) &&
        tShR >= -h * 0.012 &&
        p.y >= lowYLimR &&
        p.y < mChin.y + h * 0.035 &&
        dArmR <= sleeveRadius * 1.55 &&
        (p.x > mShR.x + h * 0.018 || (dArmR < dT * 0.72 && Math.abs(p.y - mShR.y) < sleeveRadius * 1.05));

      // Welded single-mesh back hair hanging behind upper torso (common in Chibi .GLBs)
      const isBackHair =
        p.y >= chestW.y - h * 0.01 &&
        p.z < neckW.z - h * 0.045 &&
        Math.abs(p.x - centerX) < Math.max(h * 0.14, Math.abs(mShL.x - centerX) * 1.15) &&
        !inArmL &&
        !inArmR;

      if ((p.y >= mChin.y + h * 0.015 || isBackHair) && !inArmL && !inArmR) {
        regionOf[w] = 1; // head / neck / welded back hair
      } else if (inArmL && (!inArmR || dArmL <= dArmR)) {
        regionOf[w] = 2; // armL
      } else if (inArmR) {
        regionOf[w] = 3; // armR
      } else if (p.y <= mGroin.y + h * 0.018) {
        // Skirt / center pelvis seam stays anchored to torso/hips above leg split
        if (Math.abs(p.x - centerX) < h * 0.032 && p.y > mGroin.y - h * 0.035) {
          regionOf[w] = 0;
        } else {
          regionOf[w] = p.x < centerX || dLL <= dLR ? 4 : 5; // legL / legR
        }
      } else {
        regionOf[w] = 0; // torso
      }
    }

    // 5) Smooth region labels across connected topology + unify small disconnected sleeve/hand/shoe islands
    for (let pass = 0; pass < 3; pass++) {
      const nextReg = new Uint8Array(regionOf);
      const counts = [0, 0, 0, 0, 0, 0];
      for (let w = 0; w < wCount; w++) {
        if (islandIsHair[compOf[w]]) continue;
        const nbrs = adj[w];
        if (nbrs.length === 0) continue;
        counts.fill(0);
        counts[regionOf[w]] += 1.5;
        for (let k = 0; k < nbrs.length; k++) {
          counts[regionOf[nbrs[k]]]++;
        }
        let bestR = regionOf[w];
        let bestC = counts[bestR];
        for (let r = 0; r < 6; r++) {
          if (counts[r] > bestC) {
            bestC = counts[r];
            bestR = r;
          }
        }
        nextReg[w] = bestR;
      }
      regionOf = nextReg;
    }

    // Unify small disconnected islands (gloves, cuffs, shoes, accessories) so they NEVER split at seams
    for (let ci = 0; ci < islandVerts.length; ci++) {
      if (islandIsHair[ci]) continue;
      const verts = islandVerts[ci];
      if (verts.length < 3 || verts.length > wCount * 0.28) continue;
      const rCnt = [0, 0, 0, 0, 0, 0];
      for (const w of verts) rCnt[regionOf[w]]++;
      const total = verts.length;
      const domArmL = rCnt[2] / total;
      const domArmR = rCnt[3] / total;
      const domLegL = rCnt[4] / total;
      const domLegR = rCnt[5] / total;
      let forceReg = -1;
      if (domArmL > 0.55) forceReg = 2;
      else if (domArmR > 0.55) forceReg = 3;
      else if (domLegL > 0.65 && domLegR < 0.15) forceReg = 4;
      else if (domLegR > 0.65 && domLegL < 0.15) forceReg = 5;
      if (forceReg >= 0) {
        for (const w of verts) regionOf[w] = forceReg;
      }
    }

    // 6) Compute smooth chain-restricted bone weights per welded vertex (ZERO distal leakage, soft collar bridges!)
    const segByBone = new Map<number, BoneSegment[]>();
    for (const seg of segments) {
      const arr = segByBone.get(seg.boneIdx) || [];
      arr.push(seg);
      segByBone.set(seg.boneIdx, arr);
    }

    let wIndices = new Uint16Array(wCount * 4);
    let wWeights = new Float32Array(wCount * 4);
    const eps = Math.max(0.004, h * 0.034);
    const bridgeR = h * 0.085;

    const getExtraBridgeBones = (reg: number, p: THREE.Vector3): number[] => {
      const extra: number[] = [];
      if (reg === 2 && chestIdx !== undefined && p.distanceTo(mShL) < bridgeR) extra.push(chestIdx);
      if (reg === 3 && chestIdx !== undefined && p.distanceTo(mShR) < bridgeR) extra.push(chestIdx);
      if (reg === 0) {
        if (upArmLIdx !== undefined && p.distanceTo(mShL) < bridgeR) extra.push(upArmLIdx);
        if (upArmRIdx !== undefined && p.distanceTo(mShR) < bridgeR) extra.push(upArmRIdx);
        if (thighLIdx !== undefined && Math.abs(p.y - mGroin.y) < h * 0.06 && p.x < centerX + h * 0.02) extra.push(thighLIdx);
        if (thighRIdx !== undefined && Math.abs(p.y - mGroin.y) < h * 0.06 && p.x > centerX - h * 0.02) extra.push(thighRIdx);
      }
      if (reg === 1 && chestIdx !== undefined && p.y < mChin.y + h * 0.025) extra.push(chestIdx);
      if ((reg === 4 || reg === 5) && hipsIdx !== undefined && p.y > mGroin.y - h * 0.055) extra.push(hipsIdx);
      return extra;
    };

    const forearmLIdx = boneIndexById['forearmL'];
    const handLIdx = boneIndexById['handL'];
    const forearmRIdx = boneIndexById['forearmR'];
    const handRIdx = boneIndexById['handR'];
    const shinLIdx = boneIndexById['shinL'];
    const footLIdx = boneIndexById['footL'];
    const toeLIdx = boneIndexById['toeL'];
    const shinRIdx = boneIndexById['shinR'];
    const footRIdx = boneIndexById['footR'];
    const toeRIdx = boneIndexById['toeR'];

    const segDist = (bi: number | undefined, p: THREE.Vector3): number => {
      if (bi === undefined) return Infinity;
      const segs = segByBone.get(bi);
      if (!segs || segs.length === 0) return Infinity;
      let d = Infinity;
      for (let si = 0; si < segs.length; si++) {
        const sd = Math.sqrt(distSqPointToSegment(p, segs[si].a, segs[si].b));
        if (sd < d) d = sd;
      }
      return d;
    };

    for (let w = 0; w < wCount; w++) {
      const reg = regionOf[w];
      if (islandIsHair[compOf[w]]) {
        wIndices[w * 4] = headBoneIdx;
        wWeights[w * 4] = 1;
        continue;
      }

      const wp = weldPositions[w];
      const baseBones = allowedBonesByRegion[reg];
      const bridgeBones = getExtraBridgeBones(reg, wp);
      const candBones = bridgeBones.length > 0 ? [...baseBones, ...bridgeBones] : baseBones;

      // Prevent distal limb bones from leaking onto proximal chest/shoulder/hips
      const jointSlack = h * 0.032;
      const dUpL = segDist(upArmLIdx, wp);
      const dFaL = segDist(forearmLIdx, wp);
      const dUpR = segDist(upArmRIdx, wp);
      const dFaR = segDist(forearmRIdx, wp);
      const dThL = segDist(thighLIdx, wp);
      const dShL = segDist(shinLIdx, wp);
      const dThR = segDist(thighRIdx, wp);
      const dShR = segDist(shinRIdx, wp);

      const topB = [candBones[0] ?? 0, 0, 0, 0];
      const topD = [Infinity, Infinity, Infinity, Infinity];

      for (let ci = 0; ci < candBones.length; ci++) {
        const bi = candBones[ci];
        if (bi === undefined) continue;
        if (bi === forearmLIdx && dFaL > dUpL + jointSlack) continue;
        if (bi === handLIdx && (segDist(handLIdx, wp) > dFaL + jointSlack || dFaL > dUpL + jointSlack * 1.4)) continue;
        if (bi === forearmRIdx && dFaR > dUpR + jointSlack) continue;
        if (bi === handRIdx && (segDist(handRIdx, wp) > dFaR + jointSlack || dFaR > dUpR + jointSlack * 1.4)) continue;
        if (bi === shinLIdx && dShL > dThL + jointSlack) continue;
        if ((bi === footLIdx || bi === toeLIdx) && dShL > dThL + jointSlack * 1.4) continue;
        if (bi === shinRIdx && dShR > dThR + jointSlack) continue;
        if ((bi === footRIdx || bi === toeRIdx) && dShR > dThR + jointSlack * 1.4) continue;

        // Prevent duplicate candidate if already added
        let seen = false;
        for (let prev = 0; prev < ci; prev++) {
          if (candBones[prev] === bi) { seen = true; break; }
        }
        if (seen) continue;

        const d = segDist(bi, wp);
        if (!Number.isFinite(d)) continue;
        if (d < topD[0]) {
          topD[3] = topD[2]; topB[3] = topB[2];
          topD[2] = topD[1]; topB[2] = topB[1];
          topD[1] = topD[0]; topB[1] = topB[0];
          topD[0] = d; topB[0] = bi;
        } else if (d < topD[1]) {
          topD[3] = topD[2]; topB[3] = topB[2];
          topD[2] = topD[1]; topB[2] = topB[1];
          topD[1] = d; topB[1] = bi;
        } else if (d < topD[2]) {
          topD[3] = topD[2]; topB[3] = topB[2];
          topD[2] = d; topB[2] = bi;
        } else if (d < topD[3]) {
          topD[3] = d; topB[3] = bi;
        }
      }

      if (bindMode === 'rigid') {
        wIndices[w * 4] = topB[0];
        wWeights[w * 4] = 1;
      } else {
        // Sharp falloff inside local joint chain keeps elbows & knees crisp while dropping far distal bones
        const maxChainSlack = h * 0.14;
        const rawW0 = 1 / Math.pow(topD[0] + eps, 3.0);
        const rawW1 = Number.isFinite(topD[1]) && topD[1] <= topD[0] + maxChainSlack ? 1 / Math.pow(topD[1] + eps, 3.0) : 0;
        const rawW2 = Number.isFinite(topD[2]) && topD[2] <= topD[0] + maxChainSlack ? 0.35 / Math.pow(topD[2] + eps, 3.0) : 0;
        const rawW3 = Number.isFinite(topD[3]) && topD[3] <= topD[0] + maxChainSlack ? 0.12 / Math.pow(topD[3] + eps, 3.0) : 0;
        const sum = rawW0 + rawW1 + rawW2 + rawW3 || 1;
        wIndices[w * 4] = topB[0];
        wIndices[w * 4 + 1] = rawW1 > 0 ? topB[1] : topB[0];
        wIndices[w * 4 + 2] = rawW2 > 0 ? topB[2] : topB[0];
        wIndices[w * 4 + 3] = rawW3 > 0 ? topB[3] : topB[0];
        wWeights[w * 4] = rawW0 / sum;
        wWeights[w * 4 + 1] = rawW1 / sum;
        wWeights[w * 4 + 2] = rawW2 / sum;
        wWeights[w * 4 + 3] = rawW3 / sum;
      }
    }

    // 7) 5 passes of edge-length-attenuated Laplacian smoothing with safe anatomical collar bridges
    const numBones = rig.jointList.length;
    const regionBoneMask = allowedBonesByRegion.map((list) => {
      const mask = new Uint8Array(numBones);
      for (const bi of list) mask[bi] = 1;
      return mask;
    });
    if (bindMode === 'organic') {
      const accum = new Float32Array(numBones);
      const edgeScale = Math.max(0.015, h * 0.048);
      for (let pass = 0; pass < 5; pass++) {
        const nextIdx = new Uint16Array(wCount * 4);
        const nextWt = new Float32Array(wCount * 4);
        for (let w = 0; w < wCount; w++) {
          const nbrs = adj[w];
          if (nbrs.length === 0 || islandIsHair[compOf[w]]) {
            for (let k = 0; k < 4; k++) {
              nextIdx[w * 4 + k] = wIndices[w * 4 + k];
              nextWt[w * 4 + k] = wWeights[w * 4 + k];
            }
            continue;
          }
          const wp = weldPositions[w];
          const reg = regionOf[w];
          const mask = regionBoneMask[reg];
          const allowArmpitL = wp.distanceTo(mShL) < bridgeR;
          const allowArmpitR = wp.distanceTo(mShR) < bridgeR;
          const allowNeckBridge = Math.abs(wp.y - mChin.y) < h * 0.045;
          const allowHipBridge = Math.abs(wp.y - mGroin.y) < h * 0.06;

          const isAllowed = (bi: number): boolean => {
            if (mask[bi]) return true;
            if (allowArmpitL && (bi === chestIdx || bi === shLIdx || bi === upArmLIdx)) return true;
            if (allowArmpitR && (bi === chestIdx || bi === shRIdx || bi === upArmRIdx)) return true;
            if (allowNeckBridge && (bi === chestIdx || bi === neckIdx || bi === headBoneIdx)) return true;
            if (allowHipBridge && (bi === hipsIdx || bi === thighLIdx || bi === thighRIdx)) return true;
            return false;
          };

          accum.fill(0);
          for (let k = 0; k < 4; k++) {
            const wt = wWeights[w * 4 + k];
            if (wt > 0) accum[wIndices[w * 4 + k]] += wt * 0.58;
          }
          let totalEdgeW = 0;
          for (let n = 0; n < nbrs.length; n++) {
            const dEdge = wp.distanceTo(weldPositions[nbrs[n]]);
            totalEdgeW += 1 / (1 + (dEdge / edgeScale) * (dEdge / edgeScale));
          }
          if (totalEdgeW > 1e-6) {
            const nbrBudget = 0.42 / totalEdgeW;
            for (let n = 0; n < nbrs.length; n++) {
              const nb = nbrs[n];
              const dEdge = wp.distanceTo(weldPositions[nb]);
              const ew = (1 / (1 + (dEdge / edgeScale) * (dEdge / edgeScale))) * nbrBudget;
              for (let k = 0; k < 4; k++) {
                const bi = wIndices[nb * 4 + k];
                const wt = wWeights[nb * 4 + k];
                if (wt > 0 && isAllowed(bi)) accum[bi] += wt * ew;
              }
            }
          }
          const bTop = [0, 0, 0, 0];
          const vTop = [0, 0, 0, 0];
          for (let bi = 0; bi < numBones; bi++) {
            const val = accum[bi];
            if (val <= 1e-6) continue;
            if (val > vTop[0]) {
              vTop[3] = vTop[2]; bTop[3] = bTop[2];
              vTop[2] = vTop[1]; bTop[2] = bTop[1];
              vTop[1] = vTop[0]; bTop[1] = bTop[0];
              vTop[0] = val; bTop[0] = bi;
            } else if (val > vTop[1]) {
              vTop[3] = vTop[2]; bTop[3] = bTop[2];
              vTop[2] = vTop[1]; bTop[2] = bTop[1];
              vTop[1] = val; bTop[1] = bi;
            } else if (val > vTop[2]) {
              vTop[3] = vTop[2]; bTop[3] = bTop[2];
              vTop[2] = val; bTop[2] = bi;
            } else if (val > vTop[3]) {
              vTop[3] = val; bTop[3] = bi;
            }
          }
          const s = vTop[0] + vTop[1] + vTop[2] + vTop[3] || 1;
          for (let k = 0; k < 4; k++) {
            nextIdx[w * 4 + k] = bTop[k];
            nextWt[w * 4 + k] = vTop[k] / s;
          }
        }
        wIndices = nextIdx;
        wWeights = nextWt;
      }
    }

    // 7) Scatter welded weights back onto original split-UV mesh vertices
    for (let i = 0; i < count; i++) {
      const w = origToWeld[i];
      skinIndices[i * 4] = wIndices[w * 4];
      skinIndices[i * 4 + 1] = wIndices[w * 4 + 1];
      skinIndices[i * 4 + 2] = wIndices[w * 4 + 2];
      skinIndices[i * 4 + 3] = wIndices[w * 4 + 3];
      skinWeights[i * 4] = wWeights[w * 4];
      skinWeights[i * 4 + 1] = wWeights[w * 4 + 1];
      skinWeights[i * 4 + 2] = wWeights[w * 4 + 2];
      skinWeights[i * 4 + 3] = wWeights[w * 4 + 3];
    }

    rawGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    rawGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const srcMat = Array.isArray(child.material) ? child.material[0] : child.material;
    const matClone = srcMat ? srcMat.clone() : new THREE.MeshStandardMaterial({ color: 0xcbd5e1 });
    if (rawGeo.attributes.color && 'vertexColors' in matClone) {
      matClone.vertexColors = true;
    }

    const skinned = new THREE.SkinnedMesh(rawGeo, matClone);
    skinned.name = child.userData?.modularSlot
      ? `slot_${child.userData.modularSlot}`
      : child.name || 'SkinnedPart';
    if (child.morphTargetDictionary && child.morphTargetInfluences) {
      skinned.morphTargetDictionary = { ...child.morphTargetDictionary };
      skinned.morphTargetInfluences = [...child.morphTargetInfluences];
    }
    skinned.userData.modularSlot = child.userData?.modularSlot || 'corpo';
    skinned.userData.partLabel = child.userData?.partLabel || skinned.name;
    skinned.castShadow = count < 80000;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    skinned.bind(rig.skeleton, new THREE.Matrix4());
    skinnedGroup.add(skinned);
  });

  return skinnedGroup;
}

/**
 * Re-aligns rig skeleton inverses at neutral rest pose and binds a static model or unified body mesh
 * into a clean SkinnedMesh sharing the Rig's live THREE.Bone array.
 */
export function bindStaticModelToRig3D(
  rig: Articulated3DRig,
  sourceObject: THREE.Object3D,
  bindMode: AutoRigBindMode = 'organic',
  options?: { preserveWorldTransform?: boolean; filterSlot?: string }
): THREE.Group {
  applyPosePreset3D(rig, 'neutral');
  rig.root.updateMatrixWorld(true);

  const bones = rig.jointList.map((j) => j.bone);
  const boneIds = rig.jointList.map((j) => j.id);
  const boneWorldPositions: THREE.Vector3[] = [];
  const boneInverses: THREE.Matrix4[] = [];

  for (const b of bones) {
    const wp = new THREE.Vector3();
    b.getWorldPosition(wp);
    boneWorldPositions.push(wp);
    boneInverses.push(b.matrixWorld.clone().invert());
  }
  rig.skeleton.bones = bones;
  rig.skeleton.boneInverses = boneInverses;

  const sourceClone = sourceObject.clone(true);
  if (!options?.preserveWorldTransform) {
    sourceClone.scale.setScalar(1);
    sourceClone.position.set(0, 0, 0);
    sourceClone.rotation.set(0, 0, 0);
    sourceClone.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(sourceClone);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const targetHeight = rig.archetype === 'quadruped' ? 1.15 : rig.archetype === 'monster' ? 2.05 : 1.85;
    const height = Math.max(0.1, size.y);
    const scale = targetHeight / height;
    sourceClone.scale.setScalar(scale);
    sourceClone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  }
  sourceClone.updateMatrixWorld(true);

  const skinnedGroup = new THREE.Group();
  skinnedGroup.name = 'AutoSkinnedCharacter';

  const vtx = new THREE.Vector3();

  const bonePosById: Record<string, THREE.Vector3> = {};
  boneIds.forEach((bid, idx) => {
    bonePosById[bid] = boneWorldPositions[idx];
  });
  const neckY = bonePosById.neck?.y ?? 1.51;
  const headY = bonePosById.head?.y ?? 1.62;
  const chestY = bonePosById.chest?.y ?? 1.32;
  const hipsY = bonePosById.hips?.y ?? 0.96;

  sourceClone.traverse((child: any) => {
    if (!child.isMesh || !child.geometry) return;
    if (child.userData?.isGameOutlineShell || child.userData?.ikKey) return;
    if (options?.filterSlot && child.userData?.modularSlot !== options.filterSlot) return;

    const rawGeo: THREE.BufferGeometry = child.geometry.clone();
    rawGeo.applyMatrix4(child.matrixWorld);
    transformMorphPositionDeltas(rawGeo, child.matrixWorld);
    if (!rawGeo.attributes.normal) rawGeo.computeVertexNormals();

    const posAttr = rawGeo.getAttribute('position');
    if (!posAttr) return;

    const count = posAttr.count;
    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      vtx.fromBufferAttribute(posAttr, i);

      let b0 = 0;
      let d0 = Infinity;
      let b1 = 0;
      let d1 = Infinity;
      let b2 = 0;
      let d2 = Infinity;

      for (let bi = 0; bi < boneWorldPositions.length; bi++) {
        const bid = boneIds[bi];
        let dSq = vtx.distanceToSquared(boneWorldPositions[bi]);

        // Anatomical Left / Right separation
        const isLeftBone = bid.endsWith('L');
        const isRightBone = bid.endsWith('R');
        if (isLeftBone && vtx.x > 0.03) dSq += 5.0;
        if (isRightBone && vtx.x < -0.03) dSq += 5.0;

        if (rig.archetype === 'quadruped') {
          // Front vs Back Z separation for quadrupeds
          const isFront = bid.startsWith('upperArm') || bid.startsWith('forearm') || bid.startsWith('hand');
          const isBack = bid.startsWith('thigh') || bid.startsWith('shin') || bid.startsWith('foot');
          if (isFront && vtx.z < -0.05) dSq += 3.0;
          if (isBack && vtx.z > 0.08) dSq += 3.0;
          if ((bid === 'tail1' || bid === 'tail2') && vtx.z > -0.25) dSq += 3.5;
        } else {
          // Strict neck/head vs torso/chest separation (prevents neck from fusing with chest!)
          const inNeckOrHead = vtx.y >= neckY - 0.025;
          const inHeadZone = vtx.y >= headY + 0.01;
          const isTorsoCore =
            bid === 'hips' ||
            bid === 'spine' ||
            bid === 'spine1' ||
            bid === 'chest' ||
            bid === 'shoulderL' ||
            bid === 'shoulderR';

          if (inNeckOrHead && isTorsoCore) dSq += 6.5;
          if (!inNeckOrHead && (bid === 'neck' || bid === 'head' || bid === 'jaw')) dSq += 7.5;
          if (inHeadZone && bid === 'neck') dSq += 1.8;
          if (inNeckOrHead && !inHeadZone && (bid === 'head' || bid === 'jaw')) dSq += 0.45;

          // Legs vs Pelvis/Torso
          if (
            (bid.startsWith('thigh') || bid.startsWith('shin') || bid.startsWith('foot') || bid.startsWith('toe')) &&
            vtx.y > hipsY + 0.06
          ) {
            dSq += 3.2;
          }

          // Clavicle / Arm vs Chest X separation
          if (
            (bid.startsWith('upperArm') || bid.startsWith('forearm') || bid.startsWith('hand')) &&
            Math.abs(vtx.x) < 0.175
          ) {
            dSq += 3.2;
          }
          if ((bid === 'shoulderL' || bid === 'shoulderR') && (vtx.y < chestY - 0.02 || Math.abs(vtx.x) > 0.25)) {
            dSq += 2.2;
          }
          if (isTorsoCore && Math.abs(vtx.x) > 0.215 && vtx.y > hipsY + 0.12) {
            dSq += 3.8;
          }

          // Foot vs ToeBase separation
          if (bid.startsWith('toe') && (vtx.z < 0.055 || vtx.y > 0.14)) dSq += 2.5;
          if (bid.startsWith('foot') && vtx.z > 0.085 && vtx.y < 0.12) dSq += 0.35;

          if ((bid === 'tail1' || bid === 'tail2') && vtx.z > -0.08) dSq += 2.8;
          if ((bid === 'wingL' || bid === 'wingR') && vtx.z > 0.02) dSq += 2.8;
        }

        if (dSq < d0) {
          d2 = d1;
          b2 = b1;
          d1 = d0;
          b1 = b0;
          d0 = dSq;
          b0 = bi;
        } else if (dSq < d1) {
          d2 = d1;
          b2 = b1;
          d1 = dSq;
          b1 = bi;
        } else if (dSq < d2) {
          d2 = dSq;
          b2 = bi;
        }
      }

      if (bindMode === 'rigid') {
        skinIndices[i * 4] = b0;
        skinIndices[i * 4 + 1] = 0;
        skinIndices[i * 4 + 2] = 0;
        skinIndices[i * 4 + 3] = 0;
        skinWeights[i * 4] = 1;
        skinWeights[i * 4 + 1] = 0;
        skinWeights[i * 4 + 2] = 0;
        skinWeights[i * 4 + 3] = 0;
      } else {
        // Tighter anatomical exponent (2.15) keeps smooth bends without chest pulling neck/chin
        const w0 = 1 / Math.pow(d0 + 0.0025, 2.15);
        const w1 = 1 / Math.pow(d1 + 0.0025, 2.15);
        const w2 = 0.42 / Math.pow(d2 + 0.0025, 2.15);
        const sum = w0 + w1 + w2 || 1;

        skinIndices[i * 4] = b0;
        skinIndices[i * 4 + 1] = b1;
        skinIndices[i * 4 + 2] = b2;
        skinIndices[i * 4 + 3] = 0;

        skinWeights[i * 4] = w0 / sum;
        skinWeights[i * 4 + 1] = w1 / sum;
        skinWeights[i * 4 + 2] = w2 / sum;
        skinWeights[i * 4 + 3] = 0;
      }
    }

    rawGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    rawGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const srcMat = Array.isArray(child.material) ? child.material[0] : child.material;
    const matClone = srcMat ? srcMat.clone() : new THREE.MeshStandardMaterial({ color: 0xcbd5e1 });
    if (rawGeo.attributes.color && 'vertexColors' in matClone) {
      matClone.vertexColors = true;
    }

    const skinned = new THREE.SkinnedMesh(rawGeo, matClone);
    skinned.name = child.userData?.modularSlot
      ? `slot_${child.userData.modularSlot}`
      : child.name || 'SkinnedPart';
    if (child.morphTargetDictionary && child.morphTargetInfluences) {
      skinned.morphTargetDictionary = { ...child.morphTargetDictionary };
      skinned.morphTargetInfluences = [...child.morphTargetInfluences];
    }
    skinned.userData.modularSlot = child.userData?.modularSlot || 'corpo';
    skinned.userData.partLabel = child.userData?.partLabel || skinned.name;
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    skinned.bind(rig.skeleton, new THREE.Matrix4());
    skinnedGroup.add(skinned);
  });

  return skinnedGroup;
}

/**
 * Transfers smooth vertex skin weights from a unified body SkinnedMesh to any modular garment/armor mesh
 * (e.g. tunic, pants, boots, cape, gloves) so garments bend identically with the underlying body!
 */
export function transferSkinWeightsFromBody(
  bodyMesh: THREE.SkinnedMesh,
  garmentSource: THREE.Mesh,
  skeleton: THREE.Skeleton,
  preserveWorldTransform = true
): THREE.SkinnedMesh {
  const bodyGeo = bodyMesh.geometry;
  const bodyPos = bodyGeo.getAttribute('position') as THREE.BufferAttribute;
  const bodySkinIdx = bodyGeo.getAttribute('skinIndex') as THREE.BufferAttribute;
  const bodySkinWt = bodyGeo.getAttribute('skinWeight') as THREE.BufferAttribute;

  const rawGeo = garmentSource.geometry.clone();
  if (preserveWorldTransform) {
    garmentSource.updateMatrixWorld(true);
    rawGeo.applyMatrix4(garmentSource.matrixWorld);
    transformMorphPositionDeltas(rawGeo, garmentSource.matrixWorld);
  }
  if (!rawGeo.attributes.normal) rawGeo.computeVertexNormals();

  const gPos = rawGeo.getAttribute('position') as THREE.BufferAttribute;
  const count = gPos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const gv = new THREE.Vector3();
  const bv = new THREE.Vector3();
  const stride = bodyPos.count > 2800 ? 2 : 1;

  for (let i = 0; i < count; i++) {
    gv.fromBufferAttribute(gPos, i);
    let bestJ = 0;
    let bestD = Infinity;
    for (let j = 0; j < bodyPos.count; j += stride) {
      bv.fromBufferAttribute(bodyPos, j);
      const d = gv.distanceToSquared(bv);
      if (d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    skinIndices[i * 4] = bodySkinIdx.getX(bestJ);
    skinIndices[i * 4 + 1] = bodySkinIdx.getY(bestJ);
    skinIndices[i * 4 + 2] = bodySkinIdx.getZ(bestJ);
    skinIndices[i * 4 + 3] = bodySkinIdx.getW(bestJ);

    skinWeights[i * 4] = bodySkinWt.getX(bestJ);
    skinWeights[i * 4 + 1] = bodySkinWt.getY(bestJ);
    skinWeights[i * 4 + 2] = bodySkinWt.getZ(bestJ);
    skinWeights[i * 4 + 3] = bodySkinWt.getW(bestJ);
  }

  rawGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  rawGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const srcMat = Array.isArray(garmentSource.material)
    ? garmentSource.material[0]
    : garmentSource.material;
  const matClone = srcMat ? srcMat.clone() : new THREE.MeshStandardMaterial({ color: 0x64748b });
  if (rawGeo.attributes.color && 'vertexColors' in matClone) {
    matClone.vertexColors = true;
  }

  const skinned = new THREE.SkinnedMesh(rawGeo, matClone);
  const slot = garmentSource.userData?.modularSlot || 'torso';
  skinned.name = `slot_${slot}`;
  if (garmentSource.morphTargetDictionary && garmentSource.morphTargetInfluences) {
    skinned.morphTargetDictionary = { ...garmentSource.morphTargetDictionary };
    skinned.morphTargetInfluences = [...garmentSource.morphTargetInfluences];
  }
  skinned.userData.modularSlot = slot;
  skinned.userData.partLabel = garmentSource.userData?.partLabel || `Roupa (${slot})`;
  skinned.castShadow = true;
  skinned.receiveShadow = true;
  skinned.frustumCulled = false;
  skinned.bind(skeleton, new THREE.Matrix4());
  return skinned;
}

/**
 * Traverses an imported GLB hierarchy (which may contain multiple sub-meshes sharing materials/UVs)
 * and transfers smooth weights from the primary body SkinnedMesh to every visible non-outline mesh.
 */
export function transferSkinWeightsHierarchy(
  bodyMesh: THREE.SkinnedMesh,
  garmentRoot: THREE.Object3D,
  skeleton: THREE.Skeleton,
  preserveWorldTransform = true,
  fallbackSlot = 'torso',
  fallbackLabel = 'Roupa'
): THREE.SkinnedMesh[] {
  const results: THREE.SkinnedMesh[] = [];
  garmentRoot.updateMatrixWorld(true);
  garmentRoot.traverse((o: any) => {
    if (!o.isMesh || o.userData?.isGameOutlineShell || o.userData?.isRigGizmo) return;
    if (!o.geometry?.attributes?.position) return;
    const prevSlot = o.userData?.modularSlot;
    const prevLabel = o.userData?.partLabel;
    o.userData.modularSlot = prevSlot || fallbackSlot;
    o.userData.partLabel = prevLabel || o.name || fallbackLabel;
    const sk = transferSkinWeightsFromBody(bodyMesh, o as THREE.Mesh, skeleton, preserveWorldTransform);
    results.push(sk);
  });
  return results;
}

export function mirrorRig3DPose(rig: Articulated3DRig) {
  const pairs: [BoneId3D, BoneId3D][] = [
    ['shoulderL', 'shoulderR'],
    ['upperArmL', 'upperArmR'],
    ['forearmL', 'forearmR'],
    ['handL', 'handR'],
    ['thighL', 'thighR'],
    ['shinL', 'shinR'],
    ['footL', 'footR'],
    ['toeL', 'toeR'],
    ['wingL', 'wingR'],
  ];

  for (const [lId, rId] of pairs) {
    const jl = rig.joints[lId];
    const jr = rig.joints[rId];
    if (!jl || !jr) continue;
    const lRot = jl.pivot.rotation.clone();
    const rRot = jr.pivot.rotation.clone();
    jl.pivot.rotation.set(rRot.x, -rRot.y, -rRot.z);
    jr.pivot.rotation.set(lRot.x, -lRot.y, -lRot.z);
  }

  for (const centerId of ['hips', 'spine', 'spine1', 'chest', 'neck', 'head', 'jaw', 'tail1', 'tail2'] as BoneId3D[]) {
    const j = rig.joints[centerId];
    if (!j) continue;
    j.pivot.rotation.y = -j.pivot.rotation.y;
    j.pivot.rotation.z = -j.pivot.rotation.z;
  }
  if (rig.joints.hips) {
    rig.joints.hips.pivot.position.x = -rig.joints.hips.pivot.position.x;
  }

  syncIKTargetsFromRig(rig);
}

export function groundRig3DFeet(rig: Articulated3DRig) {
  rig.root.updateMatrixWorld(true);
  const endBones = [rig.ikMap.footL[2], rig.ikMap.footR[2]];
  if (rig.archetype === 'quadruped') {
    endBones.push(rig.ikMap.handL[2], rig.ikMap.handR[2]);
  }
  let minY = Infinity;
  const wp = new THREE.Vector3();
  for (const bid of endBones) {
    const j = rig.joints[bid];
    if (j) {
      j.pivot.getWorldPosition(wp);
      if (wp.y < minY) minY = wp.y;
    }
  }
  if (!Number.isFinite(minY)) return;
  const soleOffset = rig.archetype === 'quadruped' ? 0.05 : 0.06;
  if (rig.joints.hips) {
    rig.joints.hips.pivot.position.y -= minY - soleOffset;
  }
  syncIKTargetsFromRig(rig);
}

export function syncIKTargetsFromRig(rig: Articulated3DRig) {
  rig.root.updateMatrixWorld(true);
  const hL = rig.joints[rig.ikMap.handL[2]];
  const hR = rig.joints[rig.ikMap.handR[2]];
  const fL = rig.joints[rig.ikMap.footL[2]];
  const fR = rig.joints[rig.ikMap.footR[2]];
  if (hL) hL.pivot.getWorldPosition(rig.ikTargets.handL);
  if (hR) hR.pivot.getWorldPosition(rig.ikTargets.handR);
  if (fL) fL.pivot.getWorldPosition(rig.ikTargets.footL);
  if (fR) fR.pivot.getWorldPosition(rig.ikTargets.footR);
}

function buildOrthoBasisFromYX(
  yDir: THREE.Vector3,
  xHint: THREE.Vector3,
  outMat: THREE.Matrix4
): void {
  _vBasisY.copy(yDir);
  if (_vBasisY.lengthSq() < 1e-8) _vBasisY.set(0, -1, 0);
  else _vBasisY.normalize();

  _vBasisX.copy(xHint).addScaledVector(_vBasisY, -xHint.dot(_vBasisY));
  if (_vBasisX.lengthSq() < 1e-6) {
    if (Math.abs(_vBasisY.x) < 0.9) _vBasisX.set(1, 0, 0);
    else _vBasisX.set(0, 0, 1);
    _vBasisX.addScaledVector(_vBasisY, -_vBasisX.dot(_vBasisY));
  }
  _vBasisX.normalize();
  _vBasisZ.crossVectors(_vBasisX, _vBasisY).normalize();
  outMat.makeBasis(_vBasisX, _vBasisY, _vBasisZ);
}

export function solveTwoBoneIK3D(
  upperJoint: THREE.Object3D,
  lowerJoint: THREE.Object3D,
  endJoint: THREE.Object3D,
  targetWorld: THREE.Vector3,
  poleWorldOffset: THREE.Vector3
) {
  upperJoint.parent?.updateMatrixWorld(true);
  if (upperJoint.parent) {
    upperJoint.parent.getWorldQuaternion(_qParentWorld);
  } else {
    _qParentWorld.identity();
  }
  _qParentInv.copy(_qParentWorld).invert();
  upperJoint.getWorldPosition(_vA);

  const L1 = lowerJoint.position.length() || 0.3;
  const L2 = endJoint.position.length() || 0.27;

  const restDir1 = _vB.copy(lowerJoint.position);
  if (restDir1.lengthSq() < 1e-6) restDir1.set(0, -1, 0);
  else restDir1.normalize();

  const restDir2 = _vC.copy(endJoint.position);
  if (restDir2.lengthSq() < 1e-6) restDir2.set(0, -1, 0);
  else restDir2.normalize();

  // Pole direction in world space (fallback +Z if zero)
  _vPole.copy(poleWorldOffset);
  if (_vPole.lengthSq() < 1e-6) _vPole.set(0, 0, 1);
  else _vPole.normalize();

  // Target ray from shoulder/hip to IK target
  _vDir.copy(targetWorld).sub(_vA);
  const rawDist = _vDir.length();
  if (rawDist < 1e-6) {
    _vDir.copy(restDir1).applyQuaternion(_qParentWorld);
  } else {
    _vDir.divideScalar(rawDist);
  }

  const maxReach = Math.max(0.05, L1 + L2 - 0.004);
  const minReach = Math.abs(L1 - L2) + 0.02;
  const d = Math.max(minReach, Math.min(maxReach, rawDist));

  // Orthogonalize pole against _vDir to define the bend plane
  _vOrtho.copy(_vPole).addScaledVector(_vDir, -_vPole.dot(_vDir));
  if (_vOrtho.lengthSq() < 1e-5) {
    if (Math.abs(_vDir.z) < 0.9) _vOrtho.set(0, 0, 1);
    else _vOrtho.set(0, 1, 0);
    _vOrtho.addScaledVector(_vDir, -_vOrtho.dot(_vDir));
  }
  _vOrtho.normalize();

  // Law of cosines for upper bone bend angle a1 inside (_vDir, _vOrtho) plane
  const cosA1 = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
  const a1 = Math.acos(cosA1);

  const dirUpper = new THREE.Vector3()
    .copy(_vDir)
    .multiplyScalar(Math.cos(a1))
    .addScaledVector(_vOrtho, Math.sin(a1))
    .normalize();

  // Common IK hinge normal perpendicular to BOTH _vDir and _vOrtho (and therefore dirUpper & dirLower)
  _vIKHinge.crossVectors(_vDir, _vOrtho);
  if (_vIKHinge.lengthSq() < 1e-6) _vIKHinge.set(1, 0, 0);
  else _vIKHinge.normalize();

  // Consistent rest hinge in upperJoint.parent space using the SAME pole hint
  _vPoleParent.copy(_vPole).applyQuaternion(_qParentInv);
  _vRestHinge.crossVectors(restDir1, _vPoleParent);
  if (_vRestHinge.lengthSq() < 1e-5) {
    const fallbackUp = Math.abs(restDir1.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    _vRestHinge.crossVectors(restDir1, fallbackUp);
  }
  _vRestHinge.normalize();

  // Upper bone orientation: exact zero-twist match at rest pose (targetBasis * restBasis^T)
  buildOrthoBasisFromYX(restDir1, _vRestHinge, _mRestBasis);
  _mRestInv.copy(_mRestBasis).transpose();
  buildOrthoBasisFromYX(dirUpper, _vIKHinge, _mTargetBasis);
  _mLook.multiplyMatrices(_mTargetBasis, _mRestInv);
  _qTargetWorld.setFromRotationMatrix(_mLook);

  upperJoint.quaternion.copy(_qParentInv).multiply(_qTargetWorld);
  upperJoint.updateMatrixWorld(true);

  // Lower bone orientation: point from knee/elbow to targetWorld in the same IK hinge plane
  lowerJoint.getWorldPosition(_vA);
  const dirLower = _vDir.copy(targetWorld).sub(_vA);
  if (dirLower.lengthSq() < 1e-8) dirLower.copy(dirUpper);
  else dirLower.normalize();

  // Compute safe rest hinge for lower segment (matches upper rest hinge if non-collinear with restDir2)
  const restHinge2 = new THREE.Vector3().copy(_vRestHinge).addScaledVector(restDir2, -_vRestHinge.dot(restDir2));
  if (restHinge2.lengthSq() < 1e-5) {
    restHinge2.crossVectors(restDir2, _vPoleParent);
    if (restHinge2.lengthSq() < 1e-5) {
      const fb2 = Math.abs(restDir2.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      restHinge2.crossVectors(restDir2, fb2);
    }
  }
  restHinge2.normalize();

  buildOrthoBasisFromYX(restDir2, restHinge2, _mRestBasis);
  _mRestInv.copy(_mRestBasis).transpose();
  buildOrthoBasisFromYX(dirLower, _vIKHinge, _mTargetBasis);
  _mLook.multiplyMatrices(_mTargetBasis, _mRestInv);
  _qTargetWorld.setFromRotationMatrix(_mLook);

  upperJoint.getWorldQuaternion(_qParentWorld);
  lowerJoint.quaternion.copy(_qParentWorld.invert()).multiply(_qTargetWorld);
  lowerJoint.updateMatrixWorld(true);
}

export function solveSingleRig3DIK(
  rig: Articulated3DRig,
  ikKey: 'handL' | 'handR' | 'footL' | 'footR'
) {
  const [uId, lId, eId] = rig.ikMap[ikKey];
  const u = rig.joints[uId]?.pivot;
  const l = rig.joints[lId]?.pivot;
  const e = rig.joints[eId]?.pivot;
  if (!u || !l || !e) return;

  const poleLocal =
    ikKey === 'handL'
      ? rig.poleOffsets.armL
      : ikKey === 'handR'
        ? rig.poleOffsets.armR
        : ikKey === 'footL'
          ? rig.poleOffsets.legL
          : rig.poleOffsets.legR;

  const refBone =
    ikKey === 'handL' || ikKey === 'handR'
      ? rig.joints.chest?.pivot || rig.joints.hips?.pivot || rig.root
      : rig.joints.hips?.pivot || rig.root;
  refBone.updateMatrixWorld(true);
  refBone.getWorldQuaternion(_qTorsoWorld);
  _vPoleTransformed.copy(poleLocal).applyQuaternion(_qTorsoWorld);

  solveTwoBoneIK3D(u, l, e, rig.ikTargets[ikKey], _vPoleTransformed);
}

export function applyRig3DIK(rig: Articulated3DRig) {
  const keys = ['handL', 'handR', 'footL', 'footR'] as const;
  for (const k of keys) {
    solveSingleRig3DIK(rig, k);
  }
}

export type PosePresetId = 'neutral' | 'guard' | 'action_slash' | 'run' | 'jump' | 'aim_bow';

export function applyPosePreset3D(rig: Articulated3DRig, preset: PosePresetId) {
  rig.jointList.forEach((j) => {
    j.pivot.position.set(...j.defaultPos);
    j.pivot.rotation.set(...j.defaultEuler);
  });

  if (rig.archetype === 'quadruped') {
    const j = rig.joints;
    if (preset === 'guard') {
      if (j.hips) j.hips.pivot.position.y -= 0.08;
      if (j.chest) j.chest.pivot.rotation.x = 0.18;
      if (j.neck) j.neck.pivot.rotation.x = -0.35;
      if (j.head) j.head.pivot.rotation.x = 0.2;
      if (j.jaw) j.jaw.pivot.rotation.x = 0.35;
      if (j.upperArmL) j.upperArmL.pivot.rotation.x = -0.35;
      if (j.forearmL) j.forearmL.pivot.rotation.x = 0.55;
      if (j.upperArmR) j.upperArmR.pivot.rotation.x = -0.35;
      if (j.forearmR) j.forearmR.pivot.rotation.x = 0.55;
      if (j.thighL) j.thighL.pivot.rotation.x = -0.35;
      if (j.shinL) j.shinL.pivot.rotation.x = 0.55;
      if (j.thighR) j.thighR.pivot.rotation.x = -0.35;
      if (j.shinR) j.shinR.pivot.rotation.x = 0.55;
      if (j.tail1) j.tail1.pivot.rotation.x = -0.45;
    } else if (preset === 'action_slash' || preset === 'aim_bow') {
      if (j.hips) {
        j.hips.pivot.position.y += 0.14;
        j.hips.pivot.rotation.x = -0.25;
      }
      if (j.chest) j.chest.pivot.rotation.x = -0.22;
      if (j.neck) j.neck.pivot.rotation.x = 0.25;
      if (j.jaw) j.jaw.pivot.rotation.x = 0.55;
      if (j.upperArmL) j.upperArmL.pivot.rotation.x = -0.9;
      if (j.upperArmR) j.upperArmR.pivot.rotation.x = -0.9;
      if (j.thighL) j.thighL.pivot.rotation.x = 0.55;
      if (j.thighR) j.thighR.pivot.rotation.x = 0.55;
      if (j.tail1) j.tail1.pivot.rotation.x = 0.3;
    } else if (preset === 'run') {
      if (j.upperArmL) j.upperArmL.pivot.rotation.x = -0.55;
      if (j.upperArmR) j.upperArmR.pivot.rotation.x = 0.45;
      if (j.thighL) j.thighL.pivot.rotation.x = 0.52;
      if (j.thighR) j.thighR.pivot.rotation.x = -0.48;
      if (j.tail1) j.tail1.pivot.rotation.y = 0.25;
    } else if (preset === 'jump') {
      if (j.hips) j.hips.pivot.position.y += 0.36;
      if (j.upperArmL) j.upperArmL.pivot.rotation.x = -0.7;
      if (j.upperArmR) j.upperArmR.pivot.rotation.x = -0.7;
      if (j.thighL) j.thighL.pivot.rotation.x = 0.65;
      if (j.thighR) j.thighR.pivot.rotation.x = 0.65;
    }
    syncIKTargetsFromRig(rig);
    return;
  }

  const j = rig.joints;
  // Detect whether arms in rest pose are horizontal/diagonal (T-pose / A-pose GLB) vs vertical I-pose mannequin
  const foreLPos = j.forearmL?.pivot.position;
  const foreRPos = j.forearmR?.pivot.position;
  const isCustomFittedArm =
    !!foreLPos &&
    !!foreRPos &&
    (Math.abs(foreLPos.x) > Math.abs(foreLPos.y) * 0.28 ||
      Math.abs(foreRPos.x) > Math.abs(foreRPos.y) * 0.28);

  if (preset === 'neutral') {
    // Only apply slight arm drop on the built-in vertical T-pose mannequin; custom fitted GLBs keep exact rest pose
    if (!isCustomFittedArm) {
      if (j.upperArmL) j.upperArmL.pivot.rotation.set(0, 0, -0.14);
      if (j.upperArmR) j.upperArmR.pivot.rotation.set(0, 0, 0.14);
    }
    syncIKTargetsFromRig(rig);
    return;
  }

  // Helper: map a canonical vertical-arm rotation onto any T-pose or A-pose arm via world-space IK target
  const applyCustomArmTargets = (
    canonTargets: Partial<Record<'handL' | 'handR', [number, number, number]>>
  ) => {
    if (!isCustomFittedArm) return;
    rig.root.updateMatrixWorld(true);
    const shPos = new THREE.Vector3();
    for (const key of ['handL', 'handR'] as const) {
      const dir = canonTargets[key];
      const [uId, lId, eId] = rig.ikMap[key];
      const u = rig.joints[uId]?.pivot;
      const l = rig.joints[lId]?.pivot;
      const e = rig.joints[eId]?.pivot;
      if (!dir || !u || !l || !e) continue;
      u.rotation.set(0, 0, 0);
      l.rotation.set(0, 0, 0);
      u.parent?.updateMatrixWorld(true);
      u.getWorldPosition(shPos);
      const reach = l.position.length() + e.position.length();
      const target = shPos.clone().add(
        new THREE.Vector3(dir[0] * reach, dir[1] * reach, dir[2] * reach)
      );
      rig.ikTargets[key].copy(target);
      solveSingleRig3DIK(rig, key);
    }
  };

  if (preset === 'guard') {
    if (j.hips) {
      j.hips.pivot.position.y -= 0.08;
      j.hips.pivot.rotation.set(0.06, -0.42, 0);
    }
    if (j.spine) j.spine.pivot.rotation.set(0.06, 0.1, 0);
    if (j.spine1) j.spine1.pivot.rotation.set(0.06, 0.12, 0);
    if (j.chest) j.chest.pivot.rotation.set(0.08, 0.22, 0);
    if (j.neck) j.neck.pivot.rotation.set(-0.04, -0.05, 0);
    if (j.head) j.head.pivot.rotation.set(-0.08, -0.08, 0);
    if (j.shoulderL) j.shoulderL.pivot.rotation.set(0, 0, -0.04);
    if (j.shoulderR) j.shoulderR.pivot.rotation.set(0, 0, 0.04);
    if (isCustomFittedArm) {
      applyCustomArmTargets({ handL: [-0.25, -0.35, 0.58], handR: [0.18, -0.22, 0.68] });
    } else {
      if (j.upperArmR) j.upperArmR.pivot.rotation.set(-0.9, 0.25, 0.35);
      if (j.forearmR) j.forearmR.pivot.rotation.set(-1.15, 0, 0);
      if (j.handR) j.handR.pivot.rotation.set(0.3, 0, -0.2);
      if (j.upperArmL) j.upperArmL.pivot.rotation.set(-0.75, -0.35, -0.45);
      if (j.forearmL) j.forearmL.pivot.rotation.set(-1.3, 0, 0);
    }
    if (j.thighL) j.thighL.pivot.rotation.set(-0.55, 0.1, -0.15);
    if (j.shinL) j.shinL.pivot.rotation.set(0.75, 0, 0);
    if (j.footL) j.footL.pivot.rotation.set(-0.2, 0, 0);
    if (j.thighR) j.thighR.pivot.rotation.set(0.38, -0.15, 0.14);
    if (j.shinR) j.shinR.pivot.rotation.set(0.45, 0, 0);
    if (j.footR) j.footR.pivot.rotation.set(-0.5, 0, 0);
    if (j.toeR) j.toeR.pivot.rotation.set(0.35, 0, 0);
    if (j.jaw) j.jaw.pivot.rotation.set(0.32, 0, 0);
  } else if (preset === 'aim_bow') {
    if (j.hips) {
      j.hips.pivot.position.y -= 0.05;
      j.hips.pivot.rotation.set(0.04, -0.55, 0);
    }
    if (j.spine1) j.spine1.pivot.rotation.set(0.04, -0.15, 0);
    if (j.chest) j.chest.pivot.rotation.set(0.05, -0.18, 0);
    if (j.neck) j.neck.pivot.rotation.set(0, 0.35, 0);
    if (j.head) j.head.pivot.rotation.set(0, 0.45, 0);
    if (isCustomFittedArm) {
      applyCustomArmTargets({ handL: [-0.88, 0.05, 0.35], handR: [0.08, 0.12, 0.48] });
    } else {
      if (j.shoulderL) j.shoulderL.pivot.rotation.set(0, 0.2, 0.08);
      if (j.upperArmL) j.upperArmL.pivot.rotation.set(-1.5, -0.12, 0);
      if (j.forearmL) j.forearmL.pivot.rotation.set(-0.08, 0, 0);
      if (j.shoulderR) j.shoulderR.pivot.rotation.set(0, -0.28, -0.1);
      if (j.upperArmR) j.upperArmR.pivot.rotation.set(-1.15, 0.95, 1.45);
      if (j.forearmR) j.forearmR.pivot.rotation.set(-2.25, 0.25, 0);
    }
    if (j.thighL) j.thighL.pivot.rotation.set(-0.28, 0.18, -0.12);
    if (j.shinL) j.shinL.pivot.rotation.set(0.38, 0, 0);
    if (j.thighR) j.thighR.pivot.rotation.set(0.24, -0.2, 0.14);
    if (j.shinR) j.shinR.pivot.rotation.set(0.26, 0, 0);
  } else if (preset === 'action_slash') {
    if (j.hips) {
      j.hips.pivot.position.y -= 0.12;
      j.hips.pivot.position.z += 0.15;
      j.hips.pivot.rotation.set(0.18, 0.55, 0);
    }
    if (j.spine1) j.spine1.pivot.rotation.set(0.1, 0.2, 0);
    if (j.chest) j.chest.pivot.rotation.set(0.2, 0.45, -0.1);
    if (j.neck) j.neck.pivot.rotation.set(-0.1, -0.25, 0);
    if (j.head) j.head.pivot.rotation.set(-0.12, -0.45, 0.05);
    if (isCustomFittedArm) {
      applyCustomArmTargets({ handL: [-0.55, -0.55, -0.25], handR: [-0.15, 0.15, 0.85] });
    } else {
      if (j.shoulderR) j.shoulderR.pivot.rotation.set(0, -0.2, 0.15);
      if (j.upperArmR) j.upperArmR.pivot.rotation.set(-1.55, -0.5, 0.65);
      if (j.forearmR) j.forearmR.pivot.rotation.set(-0.45, 0, 0);
      if (j.upperArmL) j.upperArmL.pivot.rotation.set(0.55, 0.2, -0.75);
      if (j.forearmL) j.forearmL.pivot.rotation.set(-0.8, 0, 0);
    }
    if (j.thighL) j.thighL.pivot.rotation.set(-0.85, 0, -0.18);
    if (j.shinL) j.shinL.pivot.rotation.set(1.05, 0, 0);
    if (j.thighR) j.thighR.pivot.rotation.set(0.55, 0, 0.18);
    if (j.shinR) j.shinR.pivot.rotation.set(0.55, 0, 0);
    if (j.wingL) j.wingL.pivot.rotation.set(0, 0.55, 0.2);
    if (j.wingR) j.wingR.pivot.rotation.set(0, -0.55, -0.2);
  } else if (preset === 'run') {
    if (j.hips) {
      j.hips.pivot.position.y -= 0.06;
      j.hips.pivot.rotation.set(0.16, 0.15, 0);
    }
    if (j.spine1) j.spine1.pivot.rotation.set(0.08, -0.12, 0);
    if (j.chest) j.chest.pivot.rotation.set(0.14, -0.2, 0);
    if (j.neck) j.neck.pivot.rotation.set(-0.12, 0.05, 0);
    if (j.head) j.head.pivot.rotation.set(-0.12, 0.05, 0);
    if (isCustomFittedArm) {
      applyCustomArmTargets({ handL: [-0.25, -0.42, 0.52], handR: [0.25, -0.55, -0.45] });
    } else {
      if (j.upperArmL) j.upperArmL.pivot.rotation.set(-0.85, 0, -0.15);
      if (j.forearmL) j.forearmL.pivot.rotation.set(-1.35, 0, 0);
      if (j.upperArmR) j.upperArmR.pivot.rotation.set(0.75, 0, 0.18);
      if (j.forearmR) j.forearmR.pivot.rotation.set(-1.1, 0, 0);
    }
    if (j.thighL) j.thighL.pivot.rotation.set(0.72, 0, -0.05);
    if (j.shinL) j.shinL.pivot.rotation.set(1.1, 0, 0);
    if (j.toeL) j.toeL.pivot.rotation.set(0.32, 0, 0);
    if (j.thighR) j.thighR.pivot.rotation.set(-0.82, 0, 0.05);
    if (j.shinR) j.shinR.pivot.rotation.set(0.75, 0, 0);
  } else if (preset === 'jump') {
    if (j.hips) {
      j.hips.pivot.position.y += 0.36;
      j.hips.pivot.rotation.set(-0.15, -0.25, 0.08);
    }
    if (j.chest) j.chest.pivot.rotation.set(-0.1, 0.25, 0);
    if (isCustomFittedArm) {
      applyCustomArmTargets({ handL: [-0.65, 0.65, 0.18], handR: [0.65, 0.58, 0.2] });
    } else {
      if (j.upperArmL) j.upperArmL.pivot.rotation.set(-2.1, 0, -0.5);
      if (j.forearmL) j.forearmL.pivot.rotation.set(-0.7, 0, 0);
      if (j.upperArmR) j.upperArmR.pivot.rotation.set(-1.8, 0, 0.65);
      if (j.forearmR) j.forearmR.pivot.rotation.set(-0.6, 0, 0);
    }
    if (j.thighL) j.thighL.pivot.rotation.set(-1.1, 0, -0.2);
    if (j.shinL) j.shinL.pivot.rotation.set(1.65, 0, 0);
    if (j.thighR) j.thighR.pivot.rotation.set(0.35, 0, 0.2);
    if (j.shinR) j.shinR.pivot.rotation.set(0.9, 0, 0);
  }

  syncIKTargetsFromRig(rig);
}

export type AnimPreset3DKind =
  | 'idle'
  | 'walk'
  | 'slash'
  | 'jump'
  | 'wave'
  | 'dodge'
  | 'esquiva'
  | 'mirar'
  | 'disparo'
  | 'dano'
  | 'morte'
  | 'coletar';

/**
 * Generates ready-to-play 3D keyframe cycles aligned with game character states
 * (including all 8 Fantasy RPG states: idle, correr, mirar, disparo, esquiva, dano, morte, coletar)
 * for all 3 archetypes.
 */
export function generate3DAnimPreset(
  rig: Articulated3DRig,
  kind: AnimPreset3DKind,
  ease: EaseType
): Pose3DKeyframe[] {
  const capturePose = (frame: number): Pose3DKeyframe => {
    const bones: Record<string, [number, number, number]> = {};
    rig.jointList.forEach((j) => {
      bones[j.id] = [j.pivot.rotation.x, j.pivot.rotation.y, j.pivot.rotation.z];
    });
    const hp = rig.joints.hips?.pivot.position || new THREE.Vector3();
    return {
      id: `kf_${frame}`,
      frame,
      ease,
      hipsPos: [hp.x, hp.y, hp.z],
      bones,
      ikEnabled: false,
      ikTargets: {
        handL: [rig.ikTargets.handL.x, rig.ikTargets.handL.y, rig.ikTargets.handL.z],
        handR: [rig.ikTargets.handR.x, rig.ikTargets.handR.y, rig.ikTargets.handR.z],
        footL: [rig.ikTargets.footL.x, rig.ikTargets.footL.y, rig.ikTargets.footL.z],
        footR: [rig.ikTargets.footR.x, rig.ikTargets.footR.y, rig.ikTargets.footR.z],
      },
    };
  };

  if (kind === 'idle') {
    applyPosePreset3D(rig, rig.archetype === 'quadruped' ? 'neutral' : 'guard');
    const k0 = capturePose(0);
    if (rig.joints.hips) rig.joints.hips.pivot.position.y -= 0.035;
    if (rig.joints.chest) rig.joints.chest.pivot.rotation.x -= 0.05;
    if (rig.joints.neck) rig.joints.neck.pivot.rotation.x += 0.04;
    if (rig.joints.tail1) rig.joints.tail1.pivot.rotation.y = 0.28;
    if (rig.joints.wingL) rig.joints.wingL.pivot.rotation.y = 0.25;
    if (rig.joints.wingR) rig.joints.wingR.pivot.rotation.y = -0.25;
    syncIKTargetsFromRig(rig);
    const k12 = capturePose(12);
    applyPosePreset3D(rig, rig.archetype === 'quadruped' ? 'neutral' : 'guard');
    const k24 = capturePose(24);
    return [k0, k12, k24];
  }

  if (kind === 'walk') {
    applyPosePreset3D(rig, 'run');
    const k0 = capturePose(0);
    if (rig.joints.thighL) rig.joints.thighL.pivot.rotation.x *= -1;
    if (rig.joints.thighR) rig.joints.thighR.pivot.rotation.x *= -1;
    if (rig.joints.upperArmL) rig.joints.upperArmL.pivot.rotation.x *= -1;
    if (rig.joints.upperArmR) rig.joints.upperArmR.pivot.rotation.x *= -1;
    if (rig.joints.chest) rig.joints.chest.pivot.rotation.y = -rig.joints.chest.pivot.rotation.y;
    if (rig.joints.spine1) rig.joints.spine1.pivot.rotation.y = -rig.joints.spine1.pivot.rotation.y;
    if (rig.joints.tail1) rig.joints.tail1.pivot.rotation.y = -0.25;
    syncIKTargetsFromRig(rig);
    const k10 = capturePose(10);
    applyPosePreset3D(rig, 'run');
    const k20 = capturePose(20);
    return [k0, k10, k20];
  }

  if (kind === 'mirar') {
    applyPosePreset3D(rig, 'aim_bow');
    if (rig.joints.forearmR) rig.joints.forearmR.pivot.rotation.x = -1.6;
    syncIKTargetsFromRig(rig);
    const k0 = capturePose(0);
    applyPosePreset3D(rig, 'aim_bow');
    const k14 = capturePose(14);
    return [k0, k14];
  }

  if (kind === 'disparo') {
    applyPosePreset3D(rig, 'aim_bow');
    const k0 = capturePose(0);
    if (rig.joints.upperArmR) rig.joints.upperArmR.pivot.rotation.set(-0.5, 0.7, 1.35);
    if (rig.joints.forearmR) rig.joints.forearmR.pivot.rotation.set(-1.0, 0.3, 0);
    if (rig.joints.chest) rig.joints.chest.pivot.rotation.x -= 0.08;
    syncIKTargetsFromRig(rig);
    const k5 = capturePose(5);
    applyPosePreset3D(rig, 'aim_bow');
    const k14 = capturePose(14);
    return [k0, k5, k14];
  }

  if (kind === 'dano') {
    applyPosePreset3D(rig, 'guard');
    const k0 = capturePose(0);
    if (rig.joints.spine) rig.joints.spine.pivot.rotation.x = -0.22;
    if (rig.joints.chest) rig.joints.chest.pivot.rotation.x = -0.18;
    if (rig.joints.neck) rig.joints.neck.pivot.rotation.x = -0.25;
    if (rig.joints.head) rig.joints.head.pivot.rotation.x = -0.2;
    if (rig.joints.upperArmL) jRot(rig.joints.upperArmL, -0.2, 0, -0.6);
    if (rig.joints.upperArmR) jRot(rig.joints.upperArmR, -0.2, 0, 0.6);
    syncIKTargetsFromRig(rig);
    const k5 = capturePose(5);
    applyPosePreset3D(rig, 'guard');
    const k14 = capturePose(14);
    return [k0, k5, k14];
  }

  if (kind === 'morte') {
    applyPosePreset3D(rig, 'guard');
    const k0 = capturePose(0);
    if (rig.joints.hips) {
      rig.joints.hips.pivot.position.y = 0.14;
      rig.joints.hips.pivot.rotation.set(-1.52, 0, 0);
    }
    if (rig.joints.upperArmL) jRot(rig.joints.upperArmL, 0, 0, -0.8);
    if (rig.joints.upperArmR) jRot(rig.joints.upperArmR, 0, 0, 0.8);
    if (rig.joints.thighL) jRot(rig.joints.thighL, 0.12, 0, -0.15);
    if (rig.joints.thighR) jRot(rig.joints.thighR, 0.12, 0, 0.15);
    syncIKTargetsFromRig(rig);
    const k16 = capturePose(16);
    const k24 = capturePose(24);
    return [k0, k16, k24];
  }

  if (kind === 'coletar') {
    applyPosePreset3D(rig, 'neutral');
    const k0 = capturePose(0);
    if (rig.joints.hips) rig.joints.hips.pivot.position.y -= 0.34;
    if (rig.joints.thighL) jRot(rig.joints.thighL, -1.15, 0, -0.12);
    if (rig.joints.thighR) jRot(rig.joints.thighR, -1.15, 0, 0.12);
    if (rig.joints.shinL) jRot(rig.joints.shinL, 1.85, 0, 0);
    if (rig.joints.shinR) jRot(rig.joints.shinR, 1.85, 0, 0);
    if (rig.joints.spine) jRot(rig.joints.spine, 0.38, 0, 0);
    if (rig.joints.chest) jRot(rig.joints.chest, 0.22, 0, 0);
    if (rig.joints.head) jRot(rig.joints.head, -0.25, 0, 0);
    if (rig.joints.upperArmL) jRot(rig.joints.upperArmL, -1.05, 0, -0.12);
    if (rig.joints.upperArmR) jRot(rig.joints.upperArmR, -0.75, 0, 0.12);
    syncIKTargetsFromRig(rig);
    const k8 = capturePose(8);
    if (rig.joints.upperArmL) jRot(rig.joints.upperArmL, -0.75, 0, -0.12);
    if (rig.joints.upperArmR) jRot(rig.joints.upperArmR, -1.05, 0, 0.12);
    syncIKTargetsFromRig(rig);
    const k16 = capturePose(16);
    applyPosePreset3D(rig, 'neutral');
    const k24 = capturePose(24);
    return [k0, k8, k16, k24];
  }

  if (kind === 'dodge' || kind === 'esquiva') {
    applyPosePreset3D(rig, 'guard');
    const k0 = capturePose(0);
    if (rig.joints.hips) {
      rig.joints.hips.pivot.position.x = -0.45;
      rig.joints.hips.pivot.position.y -= 0.14;
      rig.joints.hips.pivot.rotation.z = 0.28;
    }
    if (rig.joints.chest) rig.joints.chest.pivot.rotation.z = -0.22;
    syncIKTargetsFromRig(rig);
    const k7 = capturePose(7);
    applyPosePreset3D(rig, 'guard');
    const k18 = capturePose(18);
    return [k0, k7, k18];
  }

  if (kind === 'jump') {
    applyPosePreset3D(rig, 'neutral');
    if (rig.joints.hips) rig.joints.hips.pivot.position.y -= 0.16;
    if (rig.joints.thighL) rig.joints.thighL.pivot.rotation.x = rig.archetype === 'quadruped' ? 0.5 : -0.7;
    if (rig.joints.shinL) rig.joints.shinL.pivot.rotation.x = 1.1;
    if (rig.joints.thighR) rig.joints.thighR.pivot.rotation.x = rig.archetype === 'quadruped' ? 0.5 : -0.7;
    if (rig.joints.shinR) rig.joints.shinR.pivot.rotation.x = 1.1;
    syncIKTargetsFromRig(rig);
    const k0 = capturePose(0);
    applyPosePreset3D(rig, 'jump');
    const k10 = capturePose(10);
    applyPosePreset3D(rig, 'neutral');
    const k22 = capturePose(22);
    return [k0, k10, k22];
  }

  if (kind === 'wave') {
    applyPosePreset3D(rig, 'neutral');
    if (rig.archetype !== 'humanoid' && rig.joints.jaw) {
      // Roar / battle cry for creatures & monsters
      if (rig.joints.neck) rig.joints.neck.pivot.rotation.x = -0.35;
      if (rig.joints.head) rig.joints.head.pivot.rotation.x = -0.2;
      rig.joints.jaw.pivot.rotation.x = 0.62;
      if (rig.joints.wingL) rig.joints.wingL.pivot.rotation.y = 0.7;
      if (rig.joints.wingR) rig.joints.wingR.pivot.rotation.y = -0.7;
      syncIKTargetsFromRig(rig);
      const k8 = capturePose(8);
      applyPosePreset3D(rig, 'neutral');
      const k0 = capturePose(0);
      const k18 = capturePose(18);
      return [k0, k8, k18];
    }

    if (rig.joints.upperArmR) rig.joints.upperArmR.pivot.rotation.set(-0.3, 0, 2.35);
    if (rig.joints.forearmR) rig.joints.forearmR.pivot.rotation.set(0, 0, 0.35);
    if (rig.joints.head) rig.joints.head.pivot.rotation.set(-0.08, 0.12, 0.06);
    syncIKTargetsFromRig(rig);
    const k0 = capturePose(0);
    if (rig.joints.forearmR) rig.joints.forearmR.pivot.rotation.set(0, 0, -0.45);
    if (rig.joints.chest) rig.joints.chest.pivot.rotation.z = -0.05;
    syncIKTargetsFromRig(rig);
    const k8 = capturePose(8);
    if (rig.joints.forearmR) rig.joints.forearmR.pivot.rotation.set(0, 0, 0.35);
    if (rig.joints.chest) rig.joints.chest.pivot.rotation.z = 0.03;
    syncIKTargetsFromRig(rig);
    const k16 = capturePose(16);
    return [k0, k8, k16];
  }

  // Slash / Strike combo
  applyPosePreset3D(rig, 'guard');
  const k0 = capturePose(0);
  applyPosePreset3D(rig, 'action_slash');
  const k8 = capturePose(8);
  applyPosePreset3D(rig, 'guard');
  const k20 = capturePose(20);
  return [k0, k8, k20];
}

function jRot(j: Rig3DJointInfo, x: number, y: number, z: number) {
  j.pivot.rotation.set(x, y, z);
}

/**
 * Snapshots & restores full rig bone transforms (used when baking Fantasy anim clips cleanly).
 */
export function buildFantasyGameAnimationClips(
  rig: Articulated3DRig,
  fps = 12,
  ease: EaseType = 'easeInOut'
): THREE.AnimationClip[] {
  const saved = rig.jointList.map((j) => ({
    pos: j.pivot.position.clone(),
    rot: j.pivot.rotation.clone(),
  }));

  const mapping: [AnimPreset3DKind, string][] = [
    ['idle', 'idle'],
    ['walk', 'correr'],
    ['mirar', 'mirar'],
    ['disparo', 'disparo'],
    ['dodge', 'esquiva'],
    ['dano', 'dano'],
    ['morte', 'morte'],
    ['coletar', 'coletar'],
  ];

  const clips: THREE.AnimationClip[] = [];
  for (const [presetKind, godotStateName] of mapping) {
    const kfs = generate3DAnimPreset(rig, presetKind, ease);
    const clip = buildThreeAnimationClipFromKeyframes(rig, kfs, fps, godotStateName);
    if (clip) clips.push(clip);
  }

  rig.jointList.forEach((j, i) => {
    j.pivot.position.copy(saved[i].pos);
    j.pivot.rotation.copy(saved[i].rot);
  });
  syncIKTargetsFromRig(rig);
  return clips;
}

/**
 * Builds a genuine THREE.AnimationClip targeting exported THREE.Bone names
 * so Godot / Unity / Mixamo read skeletal tracks directly from exported .GLB!
 */
export function buildThreeAnimationClipFromKeyframes(
  rig: Articulated3DRig,
  keyframes: Pose3DKeyframe[],
  fps = 12,
  clipName = 'KuroiAnim',
  morphTargets?: MorphTargetEntry[],
  frameRange?: { start: number; end: number }
): THREE.AnimationClip | null {
  const filtered = frameRange
    ? keyframes.filter((k) => k.frame >= frameRange.start && k.frame <= frameRange.end)
    : keyframes;
  if (filtered.length < 2) return null;
  const sorted = [...filtered].sort((a, b) => a.frame - b.frame);
  const baseFrame = frameRange ? sorted[0].frame : 0;
  const times = sorted.map((k) => Math.max(0, k.frame - baseFrame) / Math.max(1, fps));
  const duration = Math.max(0.1, times[times.length - 1]);

  const tracks: THREE.KeyframeTrack[] = [];

  // Root hips translation track
  if (rig.joints.hips) {
    const posValues: number[] = [];
    for (const kf of sorted) {
      posValues.push(kf.hipsPos[0], kf.hipsPos[1], kf.hipsPos[2]);
    }
    tracks.push(
      new THREE.VectorKeyframeTrack(`${rig.joints.hips.exportName}.position`, times, posValues)
    );
  }

  // Bone quaternion tracks
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  for (const j of rig.jointList) {
    const qValues: number[] = [];
    for (const kf of sorted) {
      const rot = kf.bones[j.id] || j.defaultEuler;
      euler.set(rot[0], rot[1], rot[2]);
      quat.setFromEuler(euler);
      qValues.push(quat.x, quat.y, quat.z, quat.w);
    }
    const qt = new THREE.QuaternionKeyframeTrack(
      `${j.exportName}.quaternion`,
      times,
      qValues
    );
    if (sorted.some((k) => k.ease === 'step')) {
      qt.setInterpolation(THREE.InterpolateDiscrete);
    }
    tracks.push(qt);
  }

  // BlendShape / MorphTarget tracks
  if (morphTargets && morphTargets.length > 0 && sorted.some((k) => k.morphs && Object.keys(k.morphs).length > 0)) {
    for (const mt of morphTargets) {
      const values = sorted.map((kf) => kf.morphs?.[mt.key] ?? kf.morphs?.[mt.targetName] ?? 0);
      tracks.push(
        new THREE.NumberKeyframeTrack(`${mt.meshName}.morphTargetInfluences[${mt.index}]`, times, values)
      );
    }
  }

  return new THREE.AnimationClip(clipName, duration, tracks);
}

export function evalEase3DCurve(rawT: number, ease: EaseType = 'easeInOut'): number {
  const t = Math.max(0, Math.min(1, rawT));
  if (ease === 'step') return t >= 1 ? 1 : 0;
  if (ease === 'linear') return t;
  if (ease === 'easeIn') return t * t * t;
  if (ease === 'easeOut') return 1 - Math.pow(1 - t, 3);
  return t * t * (3 - 2 * t);
}

/**
 * Keeps feet pinned to world targets while translating hips/pelvis (squat, breathing, crouching).
 */
export function pinRig3DFeetToTargets(
  rig: Articulated3DRig,
  pinLeft: boolean,
  targetLeft: THREE.Vector3,
  pinRight: boolean,
  targetRight: THREE.Vector3
) {
  if (pinLeft) {
    rig.ikTargets.footL.copy(targetLeft);
    solveSingleRig3DIK(rig, 'footL');
  }
  if (pinRight) {
    rig.ikTargets.footR.copy(targetRight);
    solveSingleRig3DIK(rig, 'footR');
  }
}

/**
 * Generates explicit intermediate SLERP keyframes between existing keyframes
 * so animators can edit individual breakdown/in-between poses directly.
 */
export function bake3DKeyframesInBetweens(
  rig: Articulated3DRig,
  keyframes: Pose3DKeyframe[],
  stepFrames = 3,
  defaultEase: EaseType = 'easeInOut'
): Pose3DKeyframe[] {
  if (keyframes.length < 2) return keyframes;
  const step = Math.max(1, Math.round(stepFrames));
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  const outMap = new Map<number, Pose3DKeyframe>();
  for (const kf of sorted) {
    outMap.set(kf.frame, kf);
  }

  const qA = new THREE.Quaternion();
  const qB = new THREE.Quaternion();
  const qRes = new THREE.Quaternion();
  const eA = new THREE.Euler();
  const eB = new THREE.Euler();
  const eOut = new THREE.Euler();

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const span = b.frame - a.frame;
    if (span <= 1) continue;

    const ease = b.ease ?? defaultEase;
    for (let f = a.frame + step; f < b.frame; f += step) {
      if (outMap.has(f)) continue;
      const rawT = (f - a.frame) / span;
      const t = evalEase3DCurve(rawT, ease);

      const hipsPos: [number, number, number] = [
        THREE.MathUtils.lerp(a.hipsPos[0], b.hipsPos[0], t),
        THREE.MathUtils.lerp(a.hipsPos[1], b.hipsPos[1], t),
        THREE.MathUtils.lerp(a.hipsPos[2], b.hipsPos[2], t),
      ];

      const bones: Record<string, [number, number, number]> = {};
      for (const j of rig.jointList) {
        const ra = a.bones[j.id] || j.defaultEuler;
        const rb = b.bones[j.id] || j.defaultEuler;
        eA.set(ra[0], ra[1], ra[2]);
        eB.set(rb[0], rb[1], rb[2]);
        qA.setFromEuler(eA);
        qB.setFromEuler(eB);
        qRes.copy(qA).slerp(qB, t);
        eOut.setFromQuaternion(qRes);
        bones[j.id] = [eOut.x, eOut.y, eOut.z];
      }

      let morphs: Record<string, number> | undefined;
      if (a.morphs || b.morphs) {
        morphs = {};
        const keys = new Set([
          ...Object.keys(a.morphs || {}),
          ...Object.keys(b.morphs || {}),
        ]);
        keys.forEach((mk) => {
          const v0 = a.morphs?.[mk] ?? 0;
          const v1 = b.morphs?.[mk] ?? 0;
          morphs![mk] = THREE.MathUtils.lerp(v0, v1, t);
        });
      }

      const fbHandL: [number, number, number] = [rig.ikTargets.handL.x, rig.ikTargets.handL.y, rig.ikTargets.handL.z];
      const fbHandR: [number, number, number] = [rig.ikTargets.handR.x, rig.ikTargets.handR.y, rig.ikTargets.handR.z];
      const fbFootL: [number, number, number] = [rig.ikTargets.footL.x, rig.ikTargets.footL.y, rig.ikTargets.footL.z];
      const fbFootR: [number, number, number] = [rig.ikTargets.footR.x, rig.ikTargets.footR.y, rig.ikTargets.footR.z];
      const aIk = a.ikTargets;
      const bIk = b.ikTargets;
      const lerp3 = (
        p0: [number, number, number] | undefined,
        p1: [number, number, number] | undefined,
        fb: [number, number, number]
      ): [number, number, number] => {
        const v0 = p0 || p1 || fb;
        const v1 = p1 || p0 || fb;
        return [
          THREE.MathUtils.lerp(v0[0], v1[0], t),
          THREE.MathUtils.lerp(v0[1], v1[1], t),
          THREE.MathUtils.lerp(v0[2], v1[2], t),
        ];
      };

      let glbBones: Record<string, [number, number, number]> | undefined;
      if (a.glbBones || b.glbBones) {
        glbBones = {};
        const gbKeys = new Set([
          ...Object.keys(a.glbBones || {}),
          ...Object.keys(b.glbBones || {}),
        ]);
        gbKeys.forEach((bn) => {
          const ra = a.glbBones?.[bn] || b.glbBones?.[bn];
          const rb = b.glbBones?.[bn] || a.glbBones?.[bn];
          if (!ra || !rb) return;
          eA.set(ra[0], ra[1], ra[2]);
          eB.set(rb[0], rb[1], rb[2]);
          qA.setFromEuler(eA);
          qB.setFromEuler(eB);
          qRes.copy(qA).slerp(qB, t);
          eOut.setFromQuaternion(qRes);
          glbBones![bn] = [eOut.x, eOut.y, eOut.z];
        });
      }

      let glbPositions: Record<string, [number, number, number]> | undefined;
      if (a.glbPositions || b.glbPositions) {
        glbPositions = {};
        const gpKeys = new Set([
          ...Object.keys(a.glbPositions || {}),
          ...Object.keys(b.glbPositions || {}),
        ]);
        gpKeys.forEach((bn) => {
          const pa = a.glbPositions?.[bn] || b.glbPositions?.[bn];
          const pb = b.glbPositions?.[bn] || a.glbPositions?.[bn];
          if (!pa || !pb) return;
          glbPositions![bn] = [
            THREE.MathUtils.lerp(pa[0], pb[0], t),
            THREE.MathUtils.lerp(pa[1], pb[1], t),
            THREE.MathUtils.lerp(pa[2], pb[2], t),
          ];
        });
      }

      outMap.set(f, {
        id: `kf_${f}_tween`,
        frame: f,
        ease,
        hipsPos,
        bones,
        glbBones,
        glbPositions,
        morphs,
        faceExpr: t >= 0.5 ? b.faceExpr : a.faceExpr,
        ikEnabled: false,
        ikTargets: {
          handL: lerp3(aIk?.handL, bIk?.handL, fbHandL),
          handR: lerp3(aIk?.handR, bIk?.handR, fbHandR),
          footL: lerp3(aIk?.footL, bIk?.footL, fbFootL),
          footR: lerp3(aIk?.footR, bIk?.footR, fbFootR),
        },
      });
    }
  }

  return Array.from(outMap.values()).sort((a, b) => a.frame - b.frame);
}

export type GLBBoneGroupId =
  | 'head_neck'
  | 'torso_spine'
  | 'arm_l'
  | 'arm_r'
  | 'leg_l'
  | 'leg_r'
  | 'extras';

export function detectGLBBoneSide(name: string): 'L' | 'R' | null {
  const n = name.toLowerCase();
  if (
    /(\.l$|_l$|^l_|_l_\d+|left|_left|\.esq|esq_|_e$|_e\b|upperarm_l|forearm_l|hand_l|thigh_l|shin_l|foot_l|calf_l|arm_l|leg_l|shoulder_l)/.test(
      n
    ) ||
    /(^|\ufffd)l_\d+/.test(n) ||
    /j_bip_l_|mixamorig:?left|left(shoulder|arm|forearm|hand|up_?leg|leg|foot|toe|thumb|index|middle|ring|pinky)/.test(n)
  ) {
    return 'L';
  }
  if (
    /(\.r$|_r$|^r_|_r_\d+|right|_right|\.dir|dir_|_d$|_d\b|upperarm_r|forearm_r|hand_r|thigh_r|shin_r|foot_r|calf_r|arm_r|leg_r|shoulder_r)/.test(
      n
    ) ||
    /(^|\ufffd)r_\d+/.test(n) ||
    /j_bip_r_|mixamorig:?right|right(shoulder|arm|forearm|hand|up_?leg|leg|foot|toe|thumb|index|middle|ring|pinky)/.test(n)
  ) {
    return 'R';
  }
  return null;
}

export function classifyGLBBoneGroup(boneName: string): GLBBoneGroupId {
  const n = boneName.toLowerCase();
  const side = detectGLBBoneSide(boneName);

  if (/(head|neck|jaw|eye|ear|cabeca|pescoco|queixo|olho)/.test(n)) {
    return 'head_neck';
  }
  if (
    /(shoulder|clavicle|scapula|upper_?arm|upperarm|forearm|lower_?arm|elbow|wrist|hand|palm|thumb|index|middle|ring|pinky|finger|dedo|ombro|braco|antebraco|mao|pulso|cotovelo)/.test(
      n
    )
  ) {
    return side === 'R' ? 'arm_r' : side === 'L' ? 'arm_l' : 'arm_l';
  }
  if (
    /(thigh|up_?leg|upleg|femur|knee|shin|calf|lower_?leg|lowerleg|ankle|foot|toe|heel|coxa|perna|joelho|canela|pe|tornozelo)/.test(
      n
    )
  ) {
    return side === 'R' ? 'leg_r' : side === 'L' ? 'leg_l' : 'leg_l';
  }
  if (/(hips|pelvis|root|waist|spine|chest|torso|rib|back|abdomen|quadril|coluna|peito|tronco)/.test(n)) {
    return 'torso_spine';
  }
  return 'extras';
}

export function detectMirrorGLBBonePair(boneName: string, allBoneNames: string[]): string | null {
  const candidates: string[] = [];
  const swaps: [RegExp, string][] = [
    [/\.L\b/g, '.R'],
    [/\.R\b/g, '.L'],
    [/\.l\b/g, '.r'],
    [/\.r\b/g, '.l'],
    [/_L\b/g, '_R'],
    [/_R\b/g, '_L'],
    [/_l\b/g, '_r'],
    [/_r\b/g, '_l'],
    [/^L_/g, 'R_'],
    [/^R_/g, 'L_'],
    [/Left/g, 'Right'],
    [/Right/g, 'Left'],
    [/left/g, 'right'],
    [/right/g, 'left'],
    [/LEFT/g, 'RIGHT'],
    [/RIGHT/g, 'LEFT'],
    [/Esq/g, 'Dir'],
    [/Dir/g, 'Esq'],
  ];

  for (const [rx, rep] of swaps) {
    if (rx.test(boneName)) {
      candidates.push(boneName.replace(rx, rep));
    }
  }

  for (const cand of candidates) {
    if (cand !== boneName && allBoneNames.includes(cand)) return cand;
  }

  const lower = boneName.toLowerCase();
  for (const cand of candidates) {
    const match = allBoneNames.find((b) => b !== boneName && b.toLowerCase() === cand.toLowerCase());
    if (match) return match;
  }

  // Fallback for trailing L / R after digits or camelCase
  if (/L$/.test(boneName)) {
    const c = boneName.slice(0, -1) + 'R';
    if (allBoneNames.includes(c)) return c;
  } else if (/R$/.test(boneName)) {
    const c = boneName.slice(0, -1) + 'L';
    if (allBoneNames.includes(c)) return c;
  }
  void lower;
  return null;
}

export function getGLBSpineNeckChain(bones: { name: string; bone: THREE.Bone }[]): { name: string; bone: THREE.Bone }[] {
  const matched = bones.filter((b) => {
    const n = b.name.toLowerCase();
    return /(spine|chest|torso|neck|head|coluna|peito|pescoco|cabeca)/.test(n) && !/(shoulder|clavicle|wing|capa|cape|tail|hair)/.test(n);
  });
  return matched;
}

export function getGLBFingerChains(
  bones: { name: string; bone: THREE.Bone }[],
  side: 'L' | 'R' | 'both'
): { name: string; bone: THREE.Bone; side: 'L' | 'R' }[] {
  const out: { name: string; bone: THREE.Bone; side: 'L' | 'R' }[] = [];
  for (const b of bones) {
    const n = b.name.toLowerCase();
    if (!/(thumb|index|middle|ring|pinky|little|finger|dedo|indicador|polegar|anelar|mindinho|metacarpal|phalan)/.test(n)) {
      continue;
    }
    const bSide = detectGLBBoneSide(b.name) || 'L';
    if (side === 'both' || bSide === side) {
      out.push({ name: b.name, bone: b.bone, side: bSide });
    }
  }
  return out;
}

export function clampBoneAnatomicalRotation(boneName: string, euler: THREE.Euler): void {
  const n = boneName.toLowerCase();
  const c = THREE.MathUtils.clamp;
  if (/(knee|shin|calf|lower_?leg|lowerleg|joelho)/.test(n)) {
    euler.x = c(euler.x, -0.1, 2.55);
    euler.y = c(euler.y, -0.35, 0.35);
    euler.z = c(euler.z, -0.25, 0.25);
  } else if (/(elbow|forearm|lower_?arm|cotovelo|antebraco)/.test(n)) {
    euler.x = c(euler.x, -2.55, 2.55);
    euler.y = c(euler.y, -2.55, 2.55);
    euler.z = c(euler.z, -2.55, 2.55);
  } else if (/(neck|pescoco)/.test(n)) {
    euler.x = c(euler.x, -0.78, 0.85);
    euler.y = c(euler.y, -1.15, 1.15);
    euler.z = c(euler.z, -0.7, 0.7);
  } else if (/(head|cabeca)/.test(n)) {
    euler.x = c(euler.x, -0.85, 0.9);
    euler.y = c(euler.y, -1.3, 1.3);
    euler.z = c(euler.z, -0.75, 0.75);
  } else if (/(spine|chest|torso|coluna|peito)/.test(n)) {
    euler.x = c(euler.x, -0.95, 1.1);
    euler.y = c(euler.y, -1.1, 1.1);
    euler.z = c(euler.z, -0.85, 0.85);
  } else if (/(thigh|up_?leg|upleg|coxa)/.test(n)) {
    euler.x = c(euler.x, -2.2, 1.65);
    euler.y = c(euler.y, -1.2, 1.2);
    euler.z = c(euler.z, -1.5, 1.5);
  } else if (/(foot|ankle|pe|tornozelo)/.test(n)) {
    euler.x = c(euler.x, -1.05, 1.15);
    euler.y = c(euler.y, -0.75, 0.75);
    euler.z = c(euler.z, -0.65, 0.65);
  } else if (/(shoulder|clavicle|ombro)/.test(n)) {
    euler.x = c(euler.x, -0.6, 0.6);
    euler.y = c(euler.y, -0.7, 0.7);
    euler.z = c(euler.z, -0.7, 0.7);
  }
}

export function buildThreeAnimationClipFromGLBKeyframes(
  bones: { name: string; bone: THREE.Bone }[],
  keyframes: Pose3DKeyframe[],
  fps = 12,
  clipName = 'KuroiGLBAnim',
  morphTargets?: MorphTargetEntry[],
  frameRange?: { start: number; end: number }
): THREE.AnimationClip | null {
  const filtered = frameRange
    ? keyframes.filter((k) => k.frame >= frameRange.start && k.frame <= frameRange.end)
    : keyframes;
  if (filtered.length < 2 || bones.length === 0) return null;

  const sorted = [...filtered].sort((a, b) => a.frame - b.frame);
  const baseFrame = frameRange ? sorted[0].frame : 0;
  const times = sorted.map((k) => Math.max(0, k.frame - baseFrame) / Math.max(1, fps));
  const duration = Math.max(0.1, times[times.length - 1]);

  const tracks: THREE.KeyframeTrack[] = [];
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();

  for (const b of bones) {
    const trackName = b.bone.name || b.name;
    if (!trackName) continue;

    // Position tracks for any bone with recorded glbPositions (typically hips/root)
    if (sorted.some((k) => k.glbPositions?.[b.name])) {
      const posVals: number[] = [];
      for (const kf of sorted) {
        const p = kf.glbPositions?.[b.name] || [b.bone.position.x, b.bone.position.y, b.bone.position.z];
        posVals.push(p[0], p[1], p[2]);
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${trackName}.position`, times, posVals));
    }

    const qVals: number[] = [];
    for (const kf of sorted) {
      const rot = kf.glbBones?.[b.name];
      if (rot) {
        euler.set(rot[0], rot[1], rot[2]);
        quat.setFromEuler(euler);
      } else {
        quat.copy(b.bone.quaternion);
      }
      qVals.push(quat.x, quat.y, quat.z, quat.w);
    }
    const qt = new THREE.QuaternionKeyframeTrack(`${trackName}.quaternion`, times, qVals);
    if (sorted.some((k) => k.ease === 'step')) {
      qt.setInterpolation(THREE.InterpolateDiscrete);
    }
    tracks.push(qt);
  }

  if (morphTargets && morphTargets.length > 0 && sorted.some((k) => k.morphs && Object.keys(k.morphs).length > 0)) {
    for (const mt of morphTargets) {
      const values = sorted.map((kf) => kf.morphs?.[mt.key] ?? kf.morphs?.[mt.targetName] ?? 0);
      tracks.push(
        new THREE.NumberKeyframeTrack(`${mt.meshName}.morphTargetInfluences[${mt.index}]`, times, values)
      );
    }
  }

  return tracks.length > 0 ? new THREE.AnimationClip(clipName, duration, tracks) : null;
}


