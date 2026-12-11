import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { dumbbellDimensions as db, barbellHandleRadius } from './equipment-dimensions';

const metal = new THREE.MeshStandardMaterial({ color: '#424b49', metalness: 0.72, roughness: 0.34 });
const chrome = new THREE.MeshStandardMaterial({ color: '#a5adab', metalness: 0.86, roughness: 0.26 });
const rubber = new THREE.MeshStandardMaterial({ color: '#252d2a', roughness: 0.85 });
const pad = new THREE.MeshStandardMaterial({ color: '#35413a', roughness: 0.94 });
function box(parent: THREE.Object3D, size: number[], position: number[], material = metal, radius = 0.015): THREE.Mesh {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(size[0], size[1], size[2], 3, radius), material);
  mesh.position.set(position[0], position[1], position[2]); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function cylinder(parent: THREE.Object3D, radius: number, length: number, position: number[], material = metal, sides = 32): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, sides), material);
  mesh.position.set(position[0], position[1], position[2]); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
export function createDumbbell(): THREE.Group {
  const group = new THREE.Group(); group.name='dumbbell';
  const grip = cylinder(group, db.handleRadius, db.handleLength, [0, 0, 0], chrome); grip.rotation.z = Math.PI / 2; grip.name='handle';grip.userData.contactRole='handle';
  for (const side of [-1, 1]) {
    const weight = cylinder(group, db.headRadius, db.headLength, [side * db.headOffset, 0, 0], rubber, 12); weight.rotation.z = Math.PI / 2;weight.name=side<0?'left-head':'right-head';
    const cap = cylinder(group, .037, .003, [side * (db.headOffset + db.headLength/2 + .003), 0, 0], metal); cap.rotation.z = Math.PI / 2;cap.name=side<0?'left-cap':'right-cap';
    for (let i = 0; i < 6; i++) {
      const ring = cylinder(group, .019, .002, [side * .014 * i, 0, 0], metal); ring.rotation.z = Math.PI / 2;ring.userData.contactIgnore=true;
    }
  }
  return group;
}
export function createBarbell(): THREE.Group {
  const group = new THREE.Group();group.name='barbell';
  const shaft=cylinder(group, barbellHandleRadius, 1.93, [0, 0, 0], chrome);shaft.rotation.z=Math.PI/2;shaft.name='shaft';shaft.userData.contactRole='bar';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) cylinder(group, .195 - i * .016, .042, [side * (.72 + i * .044), 0, 0], rubber).rotation.z = Math.PI / 2;
    cylinder(group, .026, .03, [side * .84, 0, 0], chrome).rotation.z = Math.PI / 2;
    cylinder(group, .042, .008, [side * .677, 0, 0], metal).rotation.z = Math.PI / 2;
  }
  return group;
}
export function createBench(): THREE.Group {
  const group = new THREE.Group();group.name='bench';
  box(group, [.12, .085, .95], [0, .055, -.05]);
  for (const z of [-.43, .28]) box(group, [.62, .07, .105], [0, .04, z]);
  box(group, [.073, .40, .073], [0, .26, .075]);
  const seat=box(group, [.32, .07, .31], [0, .49, .055], pad, .035);seat.name='seat-pad';seat.userData.contactRole='seat-pad';
  const back = new THREE.Group(); group.add(back); back.position.set(0, .59, -.19); back.rotation.x = -18 * Math.PI / 180;
  const backPad=box(back, [.335, .72, .08], [0, .28, 0], pad, .036);backPad.name='back-pad';backPad.userData.contactRole='back-pad';
  box(back, [.064, .66, .055], [0, .26, -.068]);
  const support = box(group, [.06, .49, .06], [0, .275, -.32]); support.rotation.x = -.43;
  return group;
}
export function createFlatBench(): THREE.Group {
  const group = new THREE.Group();group.name='flat-bench';
  const top=box(group,[.48,.10,.88],[0,.69,-.42],pad,.035);
  top.name='flat-pad';top.userData.contactRole='flat-pad';
  for(const z of [-.57,-.02]) {
    box(group,[.07,.55,.075],[0,.34,z],metal,.012);
    box(group,[.72,.065,.16],[0,.055,z],metal,.012);
  }
  box(group,[.58,.07,.07],[0,.16,-.57],metal,.012);
  box(group,[.58,.07,.07],[0,.16,-.02],metal,.012);
  return group;
}
export function createRack(): THREE.Group {
  const group = new THREE.Group();group.name='rack';
  for (const side of [-1, 1]) {
    box(group, [.065, 1.95, .065], [side * .70, .985, -.55]);
    box(group, [.16, .065, .85], [side * .70, .045, -.36]);
    box(group, [.065, .065, .55], [side * .70, .74, -.28]);
    box(group, [.045, .045, .12], [side * .70, 1.42, -.46]);
    for (let i = 0; i < 14; i++) {
      const hole = cylinder(group, .007, .003, [side * .70, .62 + .075 * i, -.516], rubber, 12); hole.rotation.x = Math.PI / 2;hole.userData.contactIgnore=true;
    }
  }
  box(group, [1.46, .065, .065], [0, 1.94, -.55]);
  box(group, [1.46, .065, .065], [0, .15, -.55]);
  return group;
}
