import * as THREE from 'three';
import {
  createBrandSignTexture,
  createBuildingFacadeTexture,
  createCityRoadTexture,
  createClockTexture,
  createFaceTexture,
  createMonitorScreenTexture,
  createOfficeTileTexture,
  createPosterTexture,
  createRestroomTileTexture,
  createSoftShadowTexture,
  createWoodFloorTexture,
} from './textures';
import type { CharacterAppearance, Workstation } from './types';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  coffeeCup: THREE.Mesh;
  selectRing: THREE.Mesh;
  hitBox: THREE.Mesh;
  headAnchorY: number;
}

export interface WorkstationRig {
  id: string;
  root: THREE.Group;
  deskTop: THREE.Mesh;
  deskMat: THREE.MeshStandardMaterial;
  chairBack: THREE.Mesh;
  chairSeat: THREE.Mesh;
  chairMat: THREE.MeshStandardMaterial;
  monitorMain: THREE.Mesh;
  monitorLeft: THREE.Mesh;
  monitorRight: THREE.Mesh;
  goldTrim: THREE.Mesh;
  screenMat: THREE.MeshStandardMaterial;
  hitBox: THREE.Mesh;
}

export interface MovingCar {
  group: THREE.Group;
  speed: number;
  dir: 1 | -1;
}

export interface UpperFloorSet {
  group: THREE.Group;
  serverLedMats: THREE.MeshStandardMaterial[];
  screenMats: THREE.MeshStandardMaterial[];
}

export interface PlantSet {
  decorMeshes: THREE.Object3D[];
  floorGroups: Record<string, THREE.Group>;
  elevatorCabins: Record<string, THREE.Group>;
  upperFloors: Record<string, UpperFloorSet>;
  nightWindowMats: THREE.MeshStandardMaterial[];
  lampMats: THREE.MeshStandardMaterial[];
  serverLedMats: THREE.MeshStandardMaterial[];
  serverExtraRack: THREE.Group;
  meetingUpgradeProps: THREE.Group;
  securityTerminal: THREE.Group;
  swayPlants: THREE.Group[];
  movingCars: MovingCar[];
}

export function buildCharacterModel(
  employeeId: string,
  app: CharacterAppearance,
  shadowTex: THREE.CanvasTexture
): CharacterRig {
  const root = new THREE.Group();
  root.userData = { pickType: 'employee', id: employeeId };

  // Soft contact shadow grounded flush at floor + 0.015
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 18),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.72 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  // Selection highlight ring
  const selectRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.56, 28),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.03;
  selectRing.visible = false;
  root.add(selectRing);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: app.skinColor, roughness: 0.65, metalness: 0.02 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: app.jacketColor, roughness: 0.8, metalness: 0.04 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: app.shirtColor, roughness: 0.78, metalness: 0.02 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: app.pantsColor, roughness: 0.82, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: app.hairColor, roughness: 0.6, metalness: 0.05 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.15 });

  // Legs (hinged at hip y = 0.42)
  const makeLeg = (offsetX: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(offsetX, 0.42, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.18), pantsMat);
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    leg.add(thigh);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.25), shoeMat);
    shoe.position.set(0, -0.37, 0.03);
    shoe.castShadow = true;
    leg.add(shoe);
    return leg;
  };
  const legL = makeLeg(-0.115);
  const legR = makeLeg(0.115);
  bodyGroup.add(legL, legR);

  // Torso (jacket + shirt front + tie/suspenders)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.28), jacketMat);
  torso.position.y = 0.66;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.03), shirtMat);
  shirtFront.position.set(0, 0.67, 0.145);
  bodyGroup.add(shirtFront);

  if (app.tieColor) {
    const tieMat = new THREE.MeshStandardMaterial({ color: app.tieColor, roughness: 0.55, metalness: 0.1 });
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.28, 0.035), tieMat);
    tie.position.set(0, 0.64, 0.16);
    bodyGroup.add(tie);
  }
  if (app.suspenders) {
    const suspMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
    const sL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.47, 0.3), suspMat);
    sL.position.set(-0.14, 0.66, 0);
    const sR = sL.clone();
    sR.position.x = 0.14;
    bodyGroup.add(sL, sR);
  }

  // Arms (hinged at shoulder y = 0.85)
  const makeArm = (offsetX: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(offsetX, 0.85, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.15), jacketMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    arm.add(sleeve);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), skinMat);
    hand.position.y = -0.34;
    arm.add(hand);
    return arm;
  };
  const armL = makeArm(-0.30);
  const armR = makeArm(0.30);
  bodyGroup.add(armL, armR);

  // Held coffee cup prop on right hand
  const coffeeCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.055, 0.14, 10),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, metalness: 0.05 })
  );
  coffeeCup.position.set(0, -0.36, 0.11);
  coffeeCup.visible = false;
  armR.add(coffeeCup);

  // Chunky cute low-poly stylized Head (matching ref 4 & 5!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.15, 0);
  bodyGroup.add(headGroup);

  const faceTex = createFaceTexture(app);
  const headFaceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.62, metalness: 0.02 });
  const headMaterials = [skinMat, skinMat, skinMat, skinMat, headFaceMat, skinMat];
  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.48), headMaterials);
  headBox.castShadow = true;
  headBox.receiveShadow = true;
  headGroup.add(headBox);

  // Little ears
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.1), skinMat);
  earL.position.set(-0.29, -0.02, -0.02);
  const earR = earL.clone();
  earR.position.x = 0.29;
  headGroup.add(earL, earR);

  // Hair cap
  const hairCap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.52), hairMat);
  hairCap.position.set(0, 0.22, -0.01);
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.14), hairMat);
  hairBack.position.set(0, 0.06, -0.22);
  headGroup.add(hairBack);

  if (app.hairStyle === 'spiky') {
    for (let i = -1; i <= 1; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 5), hairMat);
      spike.position.set(i * 0.16, 0.36, 0.08);
      spike.rotation.x = 0.25;
      headGroup.add(spike);
    }
  } else if (app.hairStyle === 'ponytail') {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.18), hairMat);
    tail.position.set(0, 0.06, -0.34);
    tail.rotation.x = 0.3;
    headGroup.add(tail);
  } else if (app.hairStyle === 'bob') {
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.48), hairMat);
    sideL.position.set(-0.28, -0.02, -0.02);
    const sideR = sideL.clone();
    sideR.position.x = 0.28;
    headGroup.add(sideL, sideR);
  } else if (app.hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), hairMat);
    bun.position.set(0, 0.3, -0.22);
    headGroup.add(bun);
  } else if (app.hairStyle === 'tophat') {
    const hatMat = new THREE.MeshStandardMaterial({ color: '#047857', roughness: 0.5, metalness: 0.1 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16), hatMat);
    brim.position.set(0, 0.3, 0);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.26, 16), hatMat);
    crown.position.set(0, 0.44, 0);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.295, 0.295, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35, metalness: 0.4 })
    );
    band.position.set(0, 0.35, 0);
    headGroup.add(brim, crown, band);
  } else {
    // Classic side-part volume
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.12), hairMat);
    fringe.position.set(-0.06, 0.2, 0.24);
    headGroup.add(fringe);
  }

  // Simplified invisible hitbox for responsive raycasting
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 1.75, 0.8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = 0.88;
  hitBox.layers.set(1);
  hitBox.userData = { pickType: 'employee', id: employeeId };
  root.add(hitBox);

  return {
    root,
    bodyGroup,
    headGroup,
    armL,
    armR,
    legL,
    legR,
    coffeeCup,
    selectRing,
    hitBox,
    headAnchorY: 1.68,
  };
}

export function buildWorkstationModel(
  ws: Workstation,
  screenTex: THREE.CanvasTexture,
  anisotropy = 4
): WorkstationRig {
  const root = new THREE.Group();
  root.position.set(ws.deskPos.x, 0, ws.deskPos.z);
  root.rotation.y = ws.facingRad;
  root.userData = { pickType: 'workstation', id: ws.id };

  const dw = ws.isExecutive ? 2.25 : 1.55;
  const dd = ws.isExecutive ? 1.05 : 0.82;
  const dh = 0.78;

  const deskMat = new THREE.MeshStandardMaterial({ color: ws.isExecutive ? '#c0824a' : '#e6b883', roughness: 0.55, metalness: 0.05 });
  const pedMat = new THREE.MeshStandardMaterial({ color: ws.isExecutive ? '#8c5328' : '#cbd5e1', roughness: 0.65, metalness: 0.15 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.6 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.8 });

  // Desk tabletop
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(dw, 0.09, dd), deskMat);
  deskTop.position.y = dh;
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  root.add(deskTop);

  // Executive gold trim (visible on deskLevel >= 3 or executive)
  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.04, 0.03, dd + 0.04), goldMat);
  goldTrim.position.y = dh - 0.05;
  goldTrim.visible = ws.deskLevel >= 3 || ws.isExecutive;
  root.add(goldTrim);

  // Dual drawer pedestals
  const pedW = ws.isExecutive ? 0.44 : 0.32;
  const pedL = new THREE.Mesh(new THREE.BoxGeometry(pedW, dh - 0.04, dd * 0.88), pedMat);
  pedL.position.set(-dw / 2 + pedW / 2 + 0.04, (dh - 0.04) / 2, 0);
  pedL.castShadow = true;
  pedL.receiveShadow = true;
  const pedR = pedL.clone();
  pedR.position.x = -pedL.position.x;
  root.add(pedL, pedR);

  // Drawer handles
  for (let side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.03), darkMetal);
      handle.position.set(side * (dw / 2 - pedW / 2 - 0.04), 0.22 + row * 0.2, -dd * 0.44 - 0.01);
      root.add(handle);
    }
  }

  // Monitors (placed on +Z side facing employee seated on -Z side!)
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.2), darkMetal);
  standBase.position.set(0, dh + 0.06, 0.14);
  const standPole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.05), darkMetal);
  standPole.position.set(0, dh + 0.18, 0.16);
  root.add(standBase, standPole);

  screenTex.anisotropy = anisotropy;
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: 0x3b82f6,
    emissiveMap: screenTex,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.1,
  });
  const bezelMats = [darkMetal, darkMetal, darkMetal, darkMetal, darkMetal, screenMat];

  const monitorMain = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.05), bezelMats);
  monitorMain.position.set(0, dh + 0.42, 0.14);
  monitorMain.castShadow = true;
  root.add(monitorMain);

  // Dual upgrade monitors (visible at computerLevel >= 2 / >= 4)
  const monitorLeft = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.04), bezelMats);
  monitorLeft.position.set(-0.56, dh + 0.39, 0.06);
  monitorLeft.rotation.y = 0.35;
  monitorLeft.visible = ws.computerLevel >= 2;
  root.add(monitorLeft);

  const monitorRight = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.04), bezelMats);
  monitorRight.position.set(0.56, dh + 0.39, 0.06);
  monitorRight.rotation.y = -0.35;
  monitorRight.visible = ws.computerLevel >= 3;
  root.add(monitorRight);

  // Keyboard & mouse on desk facing employee (-Z local)
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.16), darkMetal);
  kb.position.set(0, dh + 0.06, -0.14);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.1), darkMetal);
  mouse.position.set(0.3, dh + 0.06, -0.14);
  root.add(kb, mouse);

  // Tiny desk coffee mug & colorful binders
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.042, 0.1, 10),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 })
  );
  mug.position.set(-0.52, dh + 0.09, -0.12);
  const binder1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.22, 0.18),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.7 })
  );
  binder1.position.set(dw / 2 - 0.16, dh + 0.15, 0.14);
  const binder2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.2, 0.18),
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.7 })
  );
  binder2.position.set(dw / 2 - 0.25, dh + 0.14, 0.14);
  root.add(mug, binder1, binder2);

  // Mini desk succulent plant
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.065, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 })
  );
  pot.position.set(-dw / 2 + 0.2, dh + 0.09, 0.16);
  const leaf = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.18, 6),
    new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.72 })
  );
  leaf.position.set(-dw / 2 + 0.2, dh + 0.21, 0.16);
  root.add(pot, leaf);

  // Rolling office chair positioned on -Z local (matching ws.chairPos world!)
  const chairZ = ws.isExecutive ? -1.15 : -1.05;
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0, 0, chairZ);
  root.add(chairGroup);

  const chairMat = new THREE.MeshStandardMaterial({
    color: ws.isExecutive ? '#1e293b' : '#2563eb',
    roughness: 0.65,
    metalness: 0.08,
  });

  const baseStem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 8), darkMetal);
  baseStem.position.y = 0.24;
  chairGroup.add(baseStem);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.34), darkMetal);
    spoke.position.set(Math.sin(a) * 0.15, 0.07, Math.cos(a) * 0.15);
    spoke.rotation.y = a;
    chairGroup.add(spoke);
    const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), darkMetal);
    wheel.position.set(Math.sin(a) * 0.29, 0.045, Math.cos(a) * 0.29);
    chairGroup.add(wheel);
  }
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.54), chairMat);
  chairSeat.position.y = 0.47;
  chairSeat.castShadow = true;
  chairGroup.add(chairSeat);

  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, ws.chairLevel >= 2 ? 0.68 : 0.52, 0.1), chairMat);
  chairBack.position.set(0, ws.chairLevel >= 2 ? 0.84 : 0.76, -0.23);
  chairBack.castShadow = true;
  chairGroup.add(chairBack);


  // Department-specific desk props (recognizable workspaces, shared low-poly geo)
  const deptPropY = dh + 0.05;
  const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number, parent: THREE.Object3D = root) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
    m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };
  if (ws.departmentId === 'finance') {
    box(0.3, 0.04, 0.22, '#f8fafc', -0.35, deptPropY, -0.12);
    box(0.26, 0.03, 0.19, '#e2e8f0', -0.35, deptPropY + 0.035, -0.12);
    box(0.16, 0.02, 0.16, '#16a34a', 0.42, deptPropY, -0.1);
  } else if (ws.departmentId === 'marketing') {
    box(0.05, 0.3, 0.2, '#ec4899', dw / 2 - 0.2, deptPropY + 0.1, 0.18);
    box(0.05, 0.26, 0.2, '#f59e0b', dw / 2 - 0.28, deptPropY + 0.08, 0.18);
    box(0.22, 0.02, 0.16, '#fbcfe8', -0.4, deptPropY, -0.08);
  } else if (ws.departmentId === 'it') {
    box(0.28, 0.12, 0.2, '#0ea5e9', -0.45, deptPropY + 0.04, 0.1);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 6, 12), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 }));
    coil.rotation.x = Math.PI / 2; coil.position.set(0.45, deptPropY, -0.08); root.add(coil);
  } else if (ws.departmentId === 'rnd') {
    box(0.34, 0.05, 0.24, '#8b5cf6', -0.4, deptPropY, -0.1);
    const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 0.16, 8), new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 0.35, roughness: 0.3 }));
    flask.position.set(0.42, deptPropY + 0.06, -0.1); root.add(flask);
  } else if (ws.departmentId === 'support') {
    const head = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.5 }));
    head.position.set(0, deptPropY + 0.02, -0.22); head.rotation.z = Math.PI; root.add(head);
    box(0.2, 0.03, 0.14, '#ccfbf1', -0.42, deptPropY, -0.06);
  } else if (ws.departmentId === 'hr') {
    box(0.3, 0.16, 0.22, '#a16207', 0.45, deptPropY + 0.06, 0.14);
    box(0.26, 0.03, 0.18, '#fef9c3', -0.38, deptPropY, -0.1);
  } else if (ws.departmentId === 'sales') {
    box(0.2, 0.03, 0.14, '#1e293b', -0.42, deptPropY, -0.12);
    box(0.18, 0.02, 0.14, '#fef3c7', 0.4, deptPropY, -0.06);
  } else if (ws.departmentId === 'operations') {
    box(0.26, 0.03, 0.18, '#ffedd5', -0.4, deptPropY, -0.1);
    box(0.2, 0.1, 0.16, '#f97316', 0.44, deptPropY + 0.03, 0.12);
  }

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(dw + 0.2, 1.35, dd + 0.9),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 0.68, -0.35);
  hitBox.layers.set(1);
  hitBox.userData = { pickType: 'workstation', id: ws.id };
  root.add(hitBox);

  return {
    id: ws.id,
    root,
    deskTop,
    deskMat,
    chairBack,
    chairSeat,
    chairMat,
    monitorMain,
    monitorLeft,
    monitorRight,
    goldTrim,
    screenMat,
    hitBox,
  };
}

export function applyWorkstationUpgradeVisuals(rig: WorkstationRig, ws: Workstation) {
  // Visible desk upgrade progression
  const deskColors = ['#e6b883', '#d49a6a', '#c07f48', '#f1f5f9', '#e0f2fe'];
  rig.deskMat.color.set(deskColors[Math.min(deskColors.length - 1, ws.deskLevel - 1)]);
  rig.deskMat.roughness = ws.deskLevel >= 4 ? 0.18 : 0.55;
  rig.deskMat.metalness = ws.deskLevel >= 4 ? 0.25 : 0.05;
  rig.goldTrim.visible = ws.deskLevel >= 3 || ws.isExecutive;

  // Visible chair upgrade progression
  const chairColors = ['#2563eb', '#1d4ed8', '#7c3aed', '#0f172a', '#d97706'];
  rig.chairMat.color.set(ws.isExecutive && ws.chairLevel < 3 ? '#1e293b' : chairColors[Math.min(chairColors.length - 1, ws.chairLevel - 1)]);
  const backScaleY = 1 + (ws.chairLevel - 1) * 0.1;
  rig.chairBack.scale.y = backScaleY;

  // Visible computer upgrade progression
  rig.monitorLeft.visible = ws.computerLevel >= 2;
  rig.monitorRight.visible = ws.computerLevel >= 3;
  rig.monitorMain.scale.set(1 + (ws.computerLevel - 1) * 0.08, 1 + (ws.computerLevel - 1) * 0.04, 1);
  rig.screenMat.emissiveIntensity = 0.35 + ws.computerLevel * 0.1;
}

function buildPottedPlant(x: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const pot = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.44, 0.48),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.48 })
  );
  pot.position.y = 0.22;
  pot.castShadow = true;
  g.add(pot);

  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.05, 0.4),
    new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 })
  );
  soil.position.y = 0.44;
  g.add(soil);

  const leafMat1 = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.72 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.76 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.09), i % 2 === 0 ? leafMat1 : leafMat2);
    leaf.position.set(Math.sin(a) * 0.14, 0.72, Math.cos(a) * 0.14);
    leaf.rotation.z = -Math.sin(a) * 0.42;
    leaf.rotation.x = Math.cos(a) * 0.42;
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

export function buildOfficeEnvironment(anisotropy = 4): {
  group: THREE.Group;
  plantSet: PlantSet;
  monitorTextures: THREE.CanvasTexture[];
  shadowTex: THREE.CanvasTexture;
} {
  const group = new THREE.Group();
  const decorMeshes: THREE.Object3D[] = [];
  const nightWindowMats: THREE.MeshStandardMaterial[] = [];
  const lampMats: THREE.MeshStandardMaterial[] = [];
  const serverLedMats: THREE.MeshStandardMaterial[] = [];
  const swayPlants: THREE.Group[] = [];
  const movingCars: MovingCar[] = [];
  const shadowTex = createSoftShadowTexture();

  const monitorTextures = [
    createMonitorScreenTexture('charts', anisotropy),
    createMonitorScreenTexture('code', anisotropy),
    createMonitorScreenTexture('pie', anisotropy),
    createMonitorScreenTexture('doc', anisotropy),
  ];

  // ---------- 1. Extended Pastel City Surroundings (Never floating in an empty void!) ----------
  const cityGround = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    new THREE.MeshStandardMaterial({ color: '#a7d9a8', roughness: 0.92 })
  );
  cityGround.rotation.x = -Math.PI / 2;
  cityGround.position.y = -0.34;
  cityGround.receiveShadow = true;
  group.add(cityGround);

  // Sidewalk plaza under building
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(27, 0.24, 22),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85 })
  );
  plaza.position.set(0, -0.22, 1.0);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Roads framing front & sides
  const roadTex = createCityRoadTexture(anisotropy);
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, color: 0xffffff, roughness: 0.88 });
  const frontRoad = new THREE.Mesh(new THREE.BoxGeometry(110, 0.06, 5.2), roadMat);
  frontRoad.position.set(0, -0.29, 13.6);
  frontRoad.receiveShadow = true;
  group.add(frontRoad);

  const sideRoad = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.06, 90), roadMat);
  sideRoad.position.set(-16.5, -0.29, 0);
  sideRoad.receiveShadow = true;
  group.add(sideRoad);

  // Cute pastel background skyline towers
  const bldgConfigs = [
    { x: -24, z: -18, w: 7, h: 12, d: 6, base: '#c7d2fe', win: '#e0f2fe' },
    { x: -13, z: -21, w: 8, h: 16, d: 7, base: '#bae6fd', win: '#f8fafc' },
    { x: -2, z: -22, w: 9, h: 13, d: 7, base: '#ddd6fe', win: '#fef9c3' },
    { x: 11, z: -20, w: 8, h: 18, d: 6, base: '#bfdbfe', win: '#f1f5f9' },
    { x: 22, z: -16, w: 7, h: 11, d: 6, base: '#fde68a', win: '#ffffff' },
    { x: 23, z: -4, w: 6, h: 9, d: 6, base: '#fed7aa', win: '#fef3c7' },
    { x: -24, z: -4, w: 6, h: 10, d: 6, base: '#fbcfe8', win: '#ffffff' },
  ];
  bldgConfigs.forEach((b) => {
    const tex = createBuildingFacadeTexture(b.base, b.win);
    const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.72 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    mesh.position.set(b.x, b.h / 2 - 0.34, b.z);
    group.add(mesh);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.3, 0.35, b.d + 0.3),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.7 })
    );
    roof.position.set(b.x, b.h - 0.16, b.z);
    group.add(roof);
  });

  // Low-poly outdoor cars moving cleanly along front road
  const carColors = ['#3b82f6', '#ef4444', '#facc15', '#22c55e'];
  carColors.forEach((col, i) => {
    const car = new THREE.Group();
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    car.position.set(-22 + i * 16, -0.26, dir === 1 ? 12.6 : 14.6);
    if (dir === -1) car.rotation.y = Math.PI;
    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.55, 1.05),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.32, metalness: 0.25 })
    );
    lower.position.y = 0.42;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.45, 0.92),
      new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.15, metalness: 0.1 })
    );
    cabin.position.set(-0.1, 0.85, 0);
    car.add(lower, cabin);
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
    for (const wx of [-0.65, 0.65]) {
      for (const wz of [-0.52, 0.52]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 10), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.22, wz);
        car.add(w);
      }
    }
    group.add(car);
    movingCars.push({ group: car, speed: 3.4 + (i % 2) * 1.1, dir });
  });

  // Outdoor instanced low-poly trees along plaza perimeter
  const treeCoords = [
    [-12, 7], [-12, 2], [-12, -3], [-12, -8],
    [12, 6], [12, 1], [12, -4], [12, -9],
    [-8, 10], [8, 10], [16, 10], [-20, 10],
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.1, 7);
  const crownGeo = new THREE.IcosahedronGeometry(0.95, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.9 }), treeCoords.length);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.78 }), treeCoords.length);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  treeCoords.forEach(([tx, tz], idx) => {
    const s = 0.88 + (idx % 3) * 0.14;
    dummy.position.set(tx, 0.28 * s, tz);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(tx, 1.45 * s, tz);
    dummy.updateMatrix();
    crowns.setMatrixAt(idx, dummy.matrix);
    cTmp.set(idx % 2 === 0 ? '#22c55e' : '#4ade80');
    crowns.setColorAt(idx, cTmp);
  });
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks, crowns);

  // ---------- 2. Office Slab & Zoned Floors ----------
  const tileTex = createOfficeTileTexture(anisotropy);
  const mainFloor = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.2, 15),
    new THREE.MeshStandardMaterial({ map: tileTex, color: 0xffffff, roughness: 0.55, metalness: 0.04 })
  );
  mainFloor.position.y = -0.1;
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  // CEO Executive wood floor zone (offset Y = +0.02 to prevent Z-fighting!)
  const woodTex = createWoodFloorTexture(anisotropy);
  const ceoFloor = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.04, 6.2),
    new THREE.MeshStandardMaterial({ map: woodTex, color: 0xf4e3cf, roughness: 0.56 })
  );
  ceoFloor.position.set(7.2, 0.015, -4.4);
  ceoFloor.receiveShadow = true;
  group.add(ceoFloor);

  // Restroom blue tile floor zone
  const rrTex = createRestroomTileTexture(anisotropy);
  const rrFloor = new THREE.Mesh(
    new THREE.BoxGeometry(4.5, 0.04, 5.9),
    new THREE.MeshStandardMaterial({ map: rrTex, color: 0xffffff, roughness: 0.4 })
  );
  rrFloor.position.set(7.7, 0.015, 4.5);
  rrFloor.receiveShadow = true;
  group.add(rrFloor);

  // Soft purple/blue welcome rug in lounge
  const loungeRug = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.03, 3.8),
    new THREE.MeshStandardMaterial({ color: '#c7d2fe', roughness: 0.92 })
  );
  loungeRug.position.set(3.7, 0.02, 4.2);
  loungeRug.receiveShadow = true;
  group.add(loungeRug);

  // ---------- 3. Cutaway Walls & Big Blue-Framed Windows ----------
  const wallMat = new THREE.MeshStandardMaterial({ color: '#ddd6f7', roughness: 0.8 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.42, metalness: 0.14 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.1,
    depthWrite: false,
  });
  nightWindowMats.push(glassMat);

  // Back North wall (left solid + big blue window + right CEO wall)
  const northLeft = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.6, 0.28), wallMat);
  northLeft.position.set(-4.75, 1.8, -7.6);
  northLeft.receiveShadow = true;
  group.add(northLeft);

  const northRight = new THREE.Mesh(new THREE.BoxGeometry(9.5, 3.6, 0.28), wallMat);
  northRight.position.set(5.25, 1.8, -7.6);
  northRight.receiveShadow = true;
  group.add(northRight);

  // Blue top rim cap along cutaway walls
  const capN = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.14, 0.36), trimMat);
  capN.position.set(0, 3.62, -7.6);
  group.add(capN);

  // Left West wall
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 15.2), wallMat);
  westWall.position.set(-10.1, 1.8, 0);
  westWall.receiveShadow = true;
  group.add(westWall);
  const capW = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 15.4), trimMat);
  capW.position.set(-10.1, 3.62, 0);
  group.add(capW);

  // Big crisp windows on back wall (left-center bay)
  for (const wx of [-6.0, -2.5, 1.0]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 0.18), trimMat);
    frame.position.set(wx, 2.05, -7.46);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(2.34, 1.74, 0.22), glassMat);
    pane.position.set(wx, 2.05, -7.46);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.24), trimMat);
    mullionV.position.set(wx, 2.05, -7.46);
    group.add(frame, pane, mullionV);
  }

  // Low cutaway glass edge rails on East & South so isometric camera sees everything cleanly!
  const southRailL = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.55, 0.24), wallMat);
  southRailL.position.set(-5.75, 0.275, 7.55);
  const southRailR = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.55, 0.24), wallMat);
  southRailR.position.set(5.75, 0.275, 7.55);
  const eastRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.65, 15.2), wallMat);
  eastRail.position.set(10.05, 0.325, 0);
  group.add(southRailL, southRailR, eastRail);

  // Front glass double-door entrance jambs centered at x=0, z=7.55
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.8, 0.36), trimMat);
  jambL.position.set(-1.35, 0.9, 7.55);
  const jambR = jambL.clone();
  jambR.position.x = 1.35;
  const welcomeMat = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.03, 1.0),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.9 })
  );
  welcomeMat.position.set(0, 0.02, 6.85);
  group.add(jambL, jambR, welcomeMat);

  // ---------- 4. Wall Signage & Clock (Universal Business Empire!) ----------
  const brandSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.45, 1.32, 0.12),
    new THREE.MeshStandardMaterial({ map: createBrandSignTexture(anisotropy), color: 0xffffff, roughness: 0.35 })
  );
  brandSign.position.set(6.25, 2.32, -7.4);
  group.add(brandSign);

  const dreamBig = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 1.85, 0.09),
    new THREE.MeshStandardMaterial({ map: createPosterTexture('DREAM', 'BIG', '#7c3aed', '#ffffff', anisotropy), color: 0xffffff, roughness: 0.55 })
  );
  dreamBig.position.set(-9.9, 2.15, -3.5);
  dreamBig.rotation.y = Math.PI / 2;
  group.add(dreamBig);

  const clockMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.09, 24),
    new THREE.MeshStandardMaterial({ map: createClockTexture(anisotropy), color: 0xffffff, roughness: 0.3 })
  );
  clockMesh.rotation.x = Math.PI / 2;
  clockMesh.position.set(-9.9, 2.35, 1.4);
  clockMesh.rotation.z = 0;
  clockMesh.rotation.set(0, Math.PI / 2, Math.PI / 2);
  // Orient front face (+Y cylinder cap) toward +X
  clockMesh.rotation.set(0, 0, -Math.PI / 2);
  group.add(clockMesh);

  // ---------- 5. CEO Office Dividers & Trophy Bookshelf ----------
  const dividerGlassMat = new THREE.MeshStandardMaterial({
    color: '#93c5fd',
    transparent: true,
    opacity: 0.38,
    roughness: 0.1,
    depthWrite: false,
  });
  const ceoDivW = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 5.0), dividerGlassMat);
  ceoDivW.position.set(4.35, 0.68, -4.9);
  const ceoDivSR = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 0.12), dividerGlassMat);
  ceoDivSR.position.set(8.2, 0.68, -1.3);
  const ceoDivRailW = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 5.05), trimMat);
  ceoDivRailW.position.set(4.35, 1.36, -4.9);
  const ceoDivRailSR = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.08, 0.16), trimMat);
  ceoDivRailSR.position.set(8.2, 1.36, -1.3);
  group.add(ceoDivW, ceoDivSR, ceoDivRailW, ceoDivRailSR);

  // Bookshelf with colorful binders + gold trophy
  const shelf = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.0, 0.52),
    new THREE.MeshStandardMaterial({ color: '#c0824a', roughness: 0.65 })
  );
  shelf.position.set(8.9, 1.0, -7.05);
  shelf.castShadow = true;
  group.add(shelf);
  const binderColors = ['#2563eb', '#ef4444', '#22c55e', '#facc15', '#7c3aed'];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.36, 0.32),
        new THREE.MeshStandardMaterial({ color: binderColors[(row + i) % binderColors.length], roughness: 0.65 })
      );
      b.position.set(8.5 + i * 0.27, 0.55 + row * 0.52, -6.92);
      group.add(b);
    }
  }
  const trophy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.1, 0.34, 10),
    new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.2, metalness: 0.85 })
  );
  trophy.position.set(8.9, 2.18, -7.0);
  group.add(trophy);

  // ---------- 6. Break Room & Coffee Area ----------
  // Red vending machine
  const vending = new THREE.Group();
  vending.position.set(-9.0, 0, -5.65);
  const vBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 2.05, 1.15),
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4, metalness: 0.15 })
  );
  vBody.position.y = 1.025;
  vBody.castShadow = true;
  const vGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.2, 0.85),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 0.28, roughness: 0.2 })
  );
  vGlass.position.set(0.47, 1.22, 0);
  lampMats.push(vGlass.material as THREE.MeshStandardMaterial);
  vending.add(vBody, vGlass);
  group.add(vending);

  // Blue water cooler
  const cooler = new THREE.Group();
  cooler.position.set(-9.0, 0, -3.85);
  const cBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.95, 0.55),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
  );
  cBase.position.y = 0.475;
  const cJug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.58, 12),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72, roughness: 0.15 })
  );
  cJug.position.y = 1.24;
  cooler.add(cBase, cJug);
  group.add(cooler);

  // Coffee bar counter & espresso machine
  const coffeeCounter = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.88, 1.75),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
  );
  coffeeCounter.position.set(-9.0, 0.44, -1.9);
  coffeeCounter.castShadow = true;
  const coffeeTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.08, 1.8),
    new THREE.MeshStandardMaterial({ color: '#d8a675', roughness: 0.5 })
  );
  coffeeTop.position.set(-9.0, 0.9, -1.9);
  const espresso = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.42, 0.52),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.65 })
  );
  espresso.position.set(-9.0, 1.15, -1.9);
  group.add(coffeeCounter, coffeeTop, espresso);

  // Round café lunch table
  const cafeTable = new THREE.Group();
  cafeTable.position.set(-8.25, 0, 1.8);
  const ctTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42 })
  );
  ctTop.position.y = 0.74;
  ctTop.castShadow = true;
  const ctLeg = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.12, 0.74, 10),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.4, metalness: 0.6 })
  );
  ctLeg.position.y = 0.37;
  cafeTable.add(ctTop, ctLeg);
  group.add(cafeTable);

  // ---------- 7. Restroom Partition & Fixtures ----------
  const rrWallMat = new THREE.MeshStandardMaterial({ color: '#dbeafe', roughness: 0.65 });
  const rrNorth = new THREE.Mesh(new THREE.BoxGeometry(4.55, 1.9, 0.22), rrWallMat);
  rrNorth.position.set(7.7, 0.95, 1.55);
  const rrWestTop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 1.65), rrWallMat);
  rrWestTop.position.set(5.48, 0.95, 2.3);
  const rrWestBot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 2.95), rrWallMat);
  rrWestBot.position.set(5.48, 0.95, 5.95);
  group.add(rrNorth, rrWestTop, rrWestBot);

  // Toilet & sink
  const whiteCeramic = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0.05 });
  const toiletBase = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.75), whiteCeramic);
  toiletBase.position.set(8.95, 0.225, 5.6);
  const toiletTank = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.85, 0.26), whiteCeramic);
  toiletTank.position.set(9.1, 0.62, 5.6);
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.85), whiteCeramic);
  sink.position.set(9.1, 0.425, 2.85);
  group.add(toiletBase, toiletTank, sink);

  // ---------- 8. Lounge Sofas & Coffee Table ----------
  const sofaMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.84 });
  const makeSofa = (x: number, z: number, facingNorth: boolean) => {
    const s = new THREE.Group();
    s.position.set(x, 0, z);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.42, 0.72), sofaMat);
    seat.position.y = 0.21;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.62, 0.16), sofaMat);
    back.position.set(0, 0.52, facingNorth ? 0.28 : -0.28);
    s.add(seat, back);
    group.add(s);
  };
  makeSofa(3.8, 5.9, true);
  makeSofa(3.8, 2.6, false);

  const lTable = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.42, 0.7),
    new THREE.MeshStandardMaterial({ color: '#c0824a', roughness: 0.52 })
  );
  lTable.position.set(3.8, 0.21, 4.25);
  lTable.castShadow = true;
  group.add(lTable);

  // ---------- 8b. Power & Server Room Rack (aligned with obstacle x: 2.6..4.0, z: -7.35..-6.2) ----------
  const serverZoneFloor = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.03, 1.75),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 })
  );
  serverZoneFloor.position.set(3.25, 0.015, -6.75);
  group.add(serverZoneFloor);

  const buildServerCabinet = (cx: number) => {
    const cab = new THREE.Group();
    cab.position.set(cx, 0, -6.78);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 1.95, 0.78),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.55 })
    );
    body.position.y = 0.975;
    body.castShadow = true;
    cab.add(body);
    for (let row = 0; row < 4; row++) {
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.16, 0.04),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 })
      );
      slot.position.set(0, 0.42 + row * 0.36, 0.4);
      cab.add(slot);
      const ledMat = new THREE.MeshStandardMaterial({
        color: row % 2 === 0 ? '#22c55e' : '#38bdf8',
        emissive: row % 2 === 0 ? '#22c55e' : '#38bdf8',
        emissiveIntensity: 1.15,
        roughness: 0.2,
      });
      serverLedMats.push(ledMat);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.05), ledMat);
      led.position.set(0.14, 0.42 + row * 0.36, 0.415);
      cab.add(led);
    }
    return cab;
  };
  group.add(buildServerCabinet(2.96));
  const serverExtraRack = buildServerCabinet(3.64);
  serverExtraRack.visible = false;
  group.add(serverExtraRack);

  // ---------- 8c. Meeting / Conference Table (aligned with obstacle x: -9.2..-7.3, z: 4.4..5.8) ----------
  const meetGroup = new THREE.Group();
  meetGroup.position.set(-8.25, 0, 5.1);
  const meetTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.78, 0.09, 1.18),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.36, metalness: 0.05 })
  );
  meetTop.position.y = 0.76;
  meetTop.castShadow = true;
  meetTop.receiveShadow = true;
  const meetPed = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.72, 0.48),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.4 })
  );
  meetPed.position.y = 0.36;
  meetGroup.add(meetTop, meetPed);
  // Compact conference chairs
  const mChairMat = new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 0.65 });
  for (const cx of [-0.5, 0.5]) {
    for (const cz of [-0.72, 0.72]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.36), mChairMat);
      seat.position.set(cx, 0.44, cz);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.06), mChairMat);
      back.position.set(cx, 0.64, cz + (cz > 0 ? 0.16 : -0.16));
      meetGroup.add(seat, back);
    }
  }
  // Blueprint sheet on table
  const blueprint = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.018, 0.4),
    new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.6 })
  );
  blueprint.position.set(-0.22, 0.815, 0);
  meetGroup.add(blueprint);
  // Upgraded conference props (laptop + trim, visible on meetingRoomLevel >= 2)
  const meetingUpgradeProps = new THREE.Group();
  const confLaptop = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.03, 0.24),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.6 })
  );
  confLaptop.position.set(0.35, 0.82, 0.1);
  const confTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.82, 0.03, 1.22),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.3, metalness: 0.3 })
  );
  confTrim.position.y = 0.72;
  meetingUpgradeProps.add(confLaptop, confTrim);
  meetingUpgradeProps.visible = false;
  meetGroup.add(meetingUpgradeProps);
  group.add(meetGroup);

  // ---------- 8d. Security Access Terminal near Entrance (securityLevel >= 2) ----------
  const securityTerminal = new THREE.Group();
  securityTerminal.position.set(1.78, 0, 6.95);
  const secPost = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 1.15, 0.22),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.5 })
  );
  secPost.position.y = 0.575;
  const secScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.24, 0.06),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.85, roughness: 0.2 })
  );
  secScreen.position.set(0, 1.18, 0.08);
  secScreen.rotation.x = -0.35;
  securityTerminal.add(secPost, secScreen);
  securityTerminal.visible = false;
  group.add(securityTerminal);

  // ---------- 9. Lush Potted Plants (extra ones unlock visually as Decor upgrades!) ----------
  const basePlants: Array<[number, number, number]> = [
    [-9.2, -6.9, 1.05],
    [4.9, -6.9, 1.1],
    [9.2, 0.5, 0.95],
    [-9.2, 6.4, 1.0],
    [-1.8, -6.8, 0.9],
  ];
  basePlants.forEach(([x, z, sc]) => {
    const p = buildPottedPlant(x, z, sc);
    swayPlants.push(p);
    group.add(p);
  });

  const extraPlants: Array<[number, number, number]> = [
    [1.8, -6.8, 1.0],
    [1.6, 6.2, 0.9],
    [-9.2, 3.8, 0.95],
  ];
  extraPlants.forEach(([x, z, sc]) => {
    const p = buildPottedPlant(x, z, sc);
    p.visible = false;
    decorMeshes.push(p);
    swayPlants.push(p);
    group.add(p);
  });


  // ---------- 10. Phase 02 Finalization: department zone carpets ----------
  const deptCarpets: Array<[string, number, number, number, number]> = [
    ['#7c3aed', -5.4, -3.6, 3.4, 2.6], ['#ec4899', -2.6, -3.6, 3.0, 2.6], ['#16a34a', 0.2, -3.6, 3.0, 2.6],
    ['#f59e0b', -5.4, 0.4, 3.0, 2.6], ['#06b6d4', -2.6, 0.4, 3.0, 2.6], ['#f97316', 0.2, 0.4, 3.0, 2.6],
    ['#7c3aed', -5.4, 4.3, 3.0, 2.6], ['#f59e0b', -2.6, 4.3, 3.0, 2.6],
  ];
  for (const [col, cx, cz, cw, cd] of deptCarpets) {
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.025, cd), new THREE.MeshStandardMaterial({ color: col, roughness: 0.95 }));
    carpet.position.set(cx, 0.012, cz); carpet.receiveShadow = true; group.add(carpet);
  }

  // ---------- 11. Reception desk + visitor seating (near entrance, obstacle x -3.6..-2.2, z 6.0..6.85) ----------
  const reception = new THREE.Group(); reception.position.set(-2.9, 0, 6.42);
  const recCounter = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 0.7), new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.5 }));
  recCounter.position.y = 0.475; recCounter.castShadow = true;
  const recTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.78), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }));
  recTop.position.y = 0.98;
  const recPc = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.04), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4 }));
  recPc.position.set(-0.3, 1.18, -0.15);
  const recChairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.4), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 }));
  recChairSeat.position.set(-0.3, 0.5, -0.62);
  const recChairBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.07), recChairSeat.material);
  recChairBack.position.set(-0.3, 0.82, -0.82);
  reception.add(recCounter, recTop, recPc, recChairSeat, recChairBack);
  group.add(reception);
  for (const vx of [-1.2, -0.4, 0.4]) {
    const vSeat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.46), new THREE.MeshStandardMaterial({ color: '#93c5fd', roughness: 0.8 }));
    vSeat.position.set(vx, 0.44, 7.05);
    const vBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.4, 0.08), vSeat.material);
    vBack.position.set(vx, 0.68, 7.26);
    group.add(vSeat, vBack);
  }

  // ---------- 12. Storage shelves + boxes (west wall, shared by lunchTableB anchor) ----------
  const shelfMatF = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.75 });
  const boxMatF = new THREE.MeshStandardMaterial({ color: '#d6a35c', roughness: 0.85 });
  for (let lvl = 0; lvl < 3; lvl++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 1.7), shelfMatF);
    plank.position.set(-9.6, 0.45 + lvl * 0.55, 3.3); group.add(plank);
    for (let b = 0; b < 3; b++) {
      const bx = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.42), boxMatF);
      bx.position.set(-9.6, 0.65 + lvl * 0.55, 2.75 + b * 0.55); bx.castShadow = true; group.add(bx);
    }
  }

  // ---------- 13. Kitchen completion: fridge, microwave, fruit bowl, second café table ----------
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.9, 0.75), new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.35, metalness: 0.3 }));
  fridge.position.set(-9.35, 0.95, -0.35); fridge.castShadow = true; group.add(fridge);
  const microwave = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.4), new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.4, metalness: 0.4 }));
  microwave.position.set(-9.05, 1.08, -2.75); group.add(microwave);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.13, 0.12, 12), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }));
  bowl.position.set(-8.25, 0.84, 1.8); group.add(bowl);
  for (const [fx, fz, fc] of [[-8.35, 1.72, '#ef4444'], [-8.15, 1.88, '#f59e0b'], [-8.25, 1.95, '#22c55e']] as Array<[number, number, string]>) {
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.6 }));
    fruit.position.set(fx, 0.94, fz); group.add(fruit);
  }
  const cafe2 = cafeTable.clone(); cafe2.position.set(-5.2, 0, 1.9); group.add(cafe2);
  for (const [sx, sz] of [[-8.0, 1.8], [-8.25, 2.5], [-5.2, 2.6]] as Array<[number, number]>) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.5 }));
    stool.position.set(sx, 0.46, sz); group.add(stool);
    const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8), new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.4, metalness: 0.5 }));
    sLeg.position.set(sx, 0.21, sz); group.add(sLeg);
  }

  // ---------- 14. Restroom completion: stall partition, mirrors, dispenser, second basin ----------
  const stall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 1.5), rrWallMat);
  stall.position.set(8.35, 0.85, 5.6); group.add(stall);
  for (const mz of [2.85, 4.4]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.7), new THREE.MeshStandardMaterial({ color: '#bae6fd', metalness: 0.7, roughness: 0.12 }));
    mirror.position.set(9.78, 1.35, mz); group.add(mirror);
  }
  const basin2 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.85), whiteCeramic);
  basin2.position.set(9.1, 0.425, 4.4); group.add(basin2);
  const dispenser = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.4, 0.3), new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.5 }));
  dispenser.position.set(9.55, 1.15, 3.6); group.add(dispenser);

  // ---------- 15. Server cooling unit + meeting presentation screen ----------
  const cooling = new THREE.Group(); cooling.position.set(4.55, 0, -6.9);
  const coolBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.55), new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.35 }));
  coolBody.position.y = 0.75; coolBody.castShadow = true;
  const vent = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.06), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 }));
  vent.position.set(0, 1.05, 0.3);
  cooling.add(coolBody, vent); group.add(cooling);
  const meetScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.05, 1.7),
    new THREE.MeshStandardMaterial({ map: monitorTextures[0], emissive: '#3b82f6', emissiveMap: monitorTextures[0], emissiveIntensity: 0.55, roughness: 0.3 })
  );
  meetScreen.position.set(-9.85, 1.9, 5.1); group.add(meetScreen);

  // ---------- 16. Elevator shaft (floor 1 segment; cabins per floor) ----------
  const makeElevatorCabin = (floorId: string): THREE.Group => {
    const shaft = new THREE.Group();
    const glassM = new THREE.MeshStandardMaterial({ color: '#bfdbfe', transparent: true, opacity: 0.35, roughness: 0.12, depthWrite: false });
    const frameM = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4, metalness: 0.3 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 1.5), frameM); back.position.set(-9.82, 1.55, 6.75);
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 1.3), glassM); front.position.set(-9.32, 1.3, 6.75);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 1.5), frameM); topBar.position.set(-9.57, 2.5, 6.75);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.0, 1.1), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.45 }));
    cabin.position.set(-9.57, 1.05, 6.75); cabin.castShadow = true;
    const doorLight = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.5), new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.9 }));
    doorLight.position.set(-9.3, 2.25, 6.75);
    shaft.add(back, front, topBar, cabin, doorLight);
    shaft.userData.floorId = floorId;
    return shaft;
  };
  const elevatorCabins: Record<string, THREE.Group> = { floor_1: makeElevatorCabin('floor_1') };
  group.add(elevatorCabins.floor_1);

  return {
    group,
    plantSet: {
      floorGroups: {},
      elevatorCabins,
      upperFloors: {},
      decorMeshes,
      nightWindowMats,
      lampMats,
      serverLedMats,
      serverExtraRack,
      meetingUpgradeProps,
      securityTerminal,
      swayPlants,
      movingCars,
    },
    monitorTextures,
    shadowTex,
  };
}


export function buildUpperFloorEnvironment(level: 2 | 3, anisotropy = 4): UpperFloorSet {
  const group = new THREE.Group();
  const serverLedMats: THREE.MeshStandardMaterial[] = [];
  const screenMats: THREE.MeshStandardMaterial[] = [];
  const tileTex = createOfficeTileTexture(anisotropy);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 15), new THREE.MeshStandardMaterial({ map: tileTex, color: level === 2 ? 0xffffff : 0xf5f0ff, roughness: 0.55, metalness: 0.04 }));
  slab.position.y = -0.1; slab.receiveShadow = true; group.add(slab);
  // Slab edge fascia so floor separation reads clearly from isometric view
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(20.3, 0.34, 15.3), new THREE.MeshStandardMaterial({ color: level === 2 ? '#2563eb' : '#7c3aed', roughness: 0.5 }));
  fascia.position.y = -0.28; group.add(fascia);
  const wallMat = new THREE.MeshStandardMaterial({ color: level === 2 ? '#dbeafe' : '#ede9fe', roughness: 0.8 });
  const trimMat = new THREE.MeshStandardMaterial({ color: level === 2 ? '#2563eb' : '#7c3aed', roughness: 0.42, metalness: 0.14 });
  const north = new THREE.Mesh(new THREE.BoxGeometry(20, 3.4, 0.28), wallMat); north.position.set(0, 1.7, -7.6); group.add(north);
  const capN = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.14, 0.36), trimMat); capN.position.set(0, 3.42, -7.6); group.add(capN);
  const west = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.4, 15), wallMat); west.position.set(-10.1, 1.7, 0); group.add(west);
  const capW = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 15.2), trimMat); capW.position.set(-10.1, 3.42, 0); group.add(capW);
  const southRail = new THREE.Mesh(new THREE.BoxGeometry(20, 0.5, 0.24), wallMat); southRail.position.set(0, 0.25, 7.55); group.add(southRail);
  const eastRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.6, 15), wallMat); eastRail.position.set(10.05, 0.3, 0); group.add(eastRail);
  const glassMatU = new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#38bdf8', emissiveIntensity: 0.22, transparent: true, opacity: 0.42, roughness: 0.12, depthWrite: false });
  for (const wx of [-6, -2.5, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 0.18), trimMat); frame.position.set(wx, 2.0, -7.46);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(2.34, 1.64, 0.22), glassMatU); pane.position.set(wx, 2.0, -7.46);
    group.add(frame, pane);
  }
  // Elevator shaft segment for this floor
  const frameM = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4, metalness: 0.3 });
  const eBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 1.5), frameM); eBack.position.set(-9.82, 1.55, 6.75);
  const eGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 1.3), new THREE.MeshStandardMaterial({ color: '#bfdbfe', transparent: true, opacity: 0.35, roughness: 0.12, depthWrite: false }));
  eGlass.position.set(-9.32, 1.3, 6.75);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.0, 1.1), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.45 }));
  cabin.position.set(-9.57, 1.05, 6.75); cabin.castShadow = true;
  group.add(eBack, eGlass, cabin);

  const std = (c: string, r = 0.6, m = 0.05) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const bx = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh;
  };

  if (level === 2) {
    // R&D Lab corner (beside ws_11 at 2.6,0.4): lab benches, display screens, glass cabinet, specimen units
    const labMat = std('#334155', 0.4, 0.4);
    bx(2.6, 0.1, 0.8, std('#e2e8f0', 0.35), 2.6, 0.85, -1.6);
    bx(2.4, 0.8, 0.7, labMat, 2.6, 0.42, -1.6);
    bx(2.6, 0.1, 0.8, std('#e2e8f0', 0.35), 5.6, 0.85, 0.4, Math.PI / 2);
    bx(2.4, 0.8, 0.7, labMat, 5.6, 0.42, 0.4, Math.PI / 2);
    for (const [sx, sz, col] of [[2.0, -1.6, '#4ade80'], [2.9, -1.55, '#38bdf8'], [5.6, 0.0, '#f472b6']] as Array<[number, number, string]>) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.4, roughness: 0.25 }));
      tube.position.set(sx, 1.12, sz); group.add(tube);
    }
    const dispTex = createMonitorScreenTexture('charts', anisotropy);
    const dispMat = new THREE.MeshStandardMaterial({ map: dispTex, emissive: '#3b82f6', emissiveMap: dispTex, emissiveIntensity: 0.6, roughness: 0.3 });
    screenMats.push(dispMat);
    const disp = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.0, 0.08), [std('#1e293b'), std('#1e293b'), std('#1e293b'), std('#1e293b'), dispMat, std('#1e293b')] as any);
    disp.position.set(2.6, 1.9, -2.15); group.add(disp);
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.9, 0.5), new THREE.MeshStandardMaterial({ color: '#bfdbfe', transparent: true, opacity: 0.4, roughness: 0.15, depthWrite: false }));
    cabinet.position.set(7.6, 0.95, -1.2); group.add(cabinet);
    bx(1.4, 0.08, 0.4, labMat, 7.6, 0.06, -1.2);
    // IT workshop (beside ws_12 at 0.2,-6.0): parts shelves + tool bench + spare towers
    bx(2.2, 0.08, 0.5, std('#92400e', 0.7), -2.2, 1.15, -6.9);
    bx(2.2, 0.08, 0.5, std('#92400e', 0.7), -2.2, 0.65, -6.9);
    for (let i = 0; i < 4; i++) bx(0.4, 0.36, 0.4, std(i % 2 ? '#0ea5e9' : '#334155', 0.5, 0.3), -3.0 + i * 0.55, 0.83, -6.9);
    bx(1.8, 0.09, 0.7, std('#e2e8f0', 0.4), -2.2, 0.82, -5.9);
    bx(1.6, 0.75, 0.6, std('#475569', 0.5, 0.4), -2.2, 0.4, -5.9);
    // Storage racks along west wall (Floor 2 storage wing)
    const shelfM = std('#92400e', 0.75); const boxM = std('#d6a35c', 0.85);
    for (let lvlI = 0; lvlI < 3; lvlI++) {
      bx(0.5, 0.06, 2.4, shelfM, -9.55, 0.45 + lvlI * 0.55, -2.5);
      for (let bI = 0; bI < 4; bI++) bx(0.38, 0.34, 0.42, boxM, -9.55, 0.65 + lvlI * 0.55, -3.45 + bI * 0.62);
    }
    // One server cabinet with status LEDs on Floor 2
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.95, 0.78), std('#1e293b', 0.35, 0.55));
    cab.position.set(4.4, 0.98, -6.78); cab.castShadow = true; group.add(cab);
    for (let row = 0; row < 4; row++) {
      const ledMat = new THREE.MeshStandardMaterial({ color: row % 2 ? '#38bdf8' : '#22c55e', emissive: row % 2 ? '#38bdf8' : '#22c55e', emissiveIntensity: 1.1, roughness: 0.2 });
      serverLedMats.push(ledMat);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.05), ledMat);
      led.position.set(4.54, 0.42 + row * 0.36, -6.38); group.add(led);
    }
    // Floor 2 lounge corner
    bx(1.65, 0.42, 0.72, std('#334155', 0.84), 8.6, 0.21, 3.4);
    bx(1.65, 0.62, 0.16, std('#334155', 0.84), 8.6, 0.52, 3.68);
    bx(2.2, 0.025, 2.2, std('#7dd3fc', 0.95), 8.2, 0.012, 4.6);
  } else {
    // Floor 3 Executive Boardroom: long table, chairs, big screen, gold-trim desk already ws_13
    bx(3.4, 0.1, 1.3, std('#78350f', 0.35, 0.15), 5.4, 0.78, -5.6);
    bx(2.6, 0.72, 0.7, std('#451a03', 0.5, 0.1), 5.4, 0.38, -5.6);
    const chairM = std('#1e293b', 0.65);
    for (const cxOff of [-1.2, 0, 1.2]) for (const czOff of [-0.95, 0.95]) {
      bx(0.44, 0.08, 0.42, chairM, 5.4 + cxOff, 0.46, -5.6 + czOff);
      bx(0.44, 0.5, 0.08, chairM, 5.4 + cxOff, 0.75, -5.6 + czOff + (czOff > 0 ? 0.18 : -0.18));
    }
    const bigTex = createMonitorScreenTexture('pie', anisotropy);
    const bigMat = new THREE.MeshStandardMaterial({ map: bigTex, emissive: '#8b5cf6', emissiveMap: bigTex, emissiveIntensity: 0.65, roughness: 0.3 });
    screenMats.push(bigMat);
    const bigScreen = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, 0.09), [std('#1e293b'), std('#1e293b'), std('#1e293b'), std('#1e293b'), bigMat, std('#1e293b')] as any);
    bigScreen.position.set(5.4, 2.0, -7.35); group.add(bigScreen);
    // Support hub (beside ws_14 at -5.4,-3.6): headset wall board + queue display + couch
    const qTex = createMonitorScreenTexture('doc', anisotropy);
    const qMat = new THREE.MeshStandardMaterial({ map: qTex, emissive: '#0d9488', emissiveMap: qTex, emissiveIntensity: 0.6, roughness: 0.3 });
    screenMats.push(qMat);
    const qDisp = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 0.08), [std('#134e4a'), std('#134e4a'), std('#134e4a'), std('#134e4a'), qMat, std('#134e4a')] as any);
    qDisp.position.set(-5.4, 1.85, -5.2); group.add(qDisp);
    bx(1.8, 0.42, 0.72, std('#0f766e', 0.84), -8.8, 0.21, -3.2);
    bx(1.8, 0.62, 0.16, std('#0f766e', 0.84), -8.8, 0.52, -2.92);
    // Executive lounge sofas + trophy shelf (Floor 3)
    bx(1.65, 0.42, 0.72, std('#581c87', 0.84), 8.6, 0.21, 2.5);
    bx(1.65, 0.62, 0.16, std('#581c87', 0.84), 8.6, 0.52, 2.22);
    bx(1.2, 1.9, 0.45, std('#92400e', 0.65), 9.3, 0.95, -6.9);
    const trophy = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.09, 0.32, 10), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.2, metalness: 0.85 }));
    trophy.position.set(9.3, 2.05, -6.9); group.add(trophy);
    // Reception wing seating (Floor 3, near ws_15 stand point 0.2,6.2)
    for (const vx of [-1.4, -0.5, 0.4]) {
      bx(0.55, 0.09, 0.48, std('#c4b5fd', 0.8), vx, 0.44, 7.0);
      bx(0.55, 0.4, 0.08, std('#c4b5fd', 0.8), vx, 0.68, 7.22);
    }
    bx(1.6, 0.95, 0.7, std('#6d28d9', 0.5), 2.6, 0.48, 6.6);
    bx(1.7, 0.06, 0.78, std('#f8fafc', 0.35), 2.6, 0.98, 6.6);
  }
  return { group, serverLedMats, screenMats };
}
