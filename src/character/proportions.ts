import * as THREE from 'three';
import metadata from './generated/figure.json';

export const rest = {
  hip: new THREE.Vector3(...metadata.rest.hip),
  leftArm: metadata.rest.leftArm.map(p => new THREE.Vector3(...p)),
  rightArm: metadata.rest.rightArm.map(p => new THREE.Vector3(...p)),
  leftLeg: metadata.rest.leftLeg.map(p => new THREE.Vector3(...p)),
  rightLeg: metadata.rest.rightLeg.map(p => new THREE.Vector3(...p)),
};
export const characterAnatomy = {
  thigh: rest.leftLeg[0].distanceTo(rest.leftLeg[1]),
  shin: rest.leftLeg[1].distanceTo(rest.leftLeg[2]),
  upperArm: rest.leftArm[0].distanceTo(rest.leftArm[1]),
  forearm: rest.leftArm[1].distanceTo(rest.leftArm[2]),
  shoulderWidth: Math.abs(rest.leftArm[0].x),
  shoulderHeight: rest.leftArm[0].y - rest.hip.y,
  shoulderForward: rest.leftArm[0].z,
  hipWidth: Math.abs(rest.leftLeg[0].x),
  ankleHeight: rest.leftLeg[2].y,
};

export const handBinding = Object.fromEntries((['left','right'] as const).map(side=>{
  const suffix=side==='left'?'R':'L';
  const arm=side==='left'?rest.leftArm:rest.rightArm;
  const knuckle=metadata.bones.find(b=>b.name===`finger3-1.${suffix}`)!;
  const index=metadata.bones.find(b=>b.name===`finger2-1.${suffix}`)!;
  const little=metadata.bones.find(b=>b.name===`finger5-1.${suffix}`)!;
  const across=new THREE.Vector3(...index.head).sub(new THREE.Vector3(...little.head)).normalize();
  const forward=new THREE.Vector3(...knuckle.head).sub(arm[2]);forward.addScaledVector(across,-forward.dot(across)).normalize();
  const normal=across.clone().cross(forward).multiplyScalar(side==='left'?1:-1);
  return [side,{ direction:arm[2].clone().sub(arm[1]).normalize(), across, forward, normal, offset:across.clone().multiplyScalar(.020).addScaledVector(forward,.110).addScaledVector(normal,.048) }];
})) as Record<'left'|'right',{direction:THREE.Vector3;offset:THREE.Vector3;across:THREE.Vector3;forward:THREE.Vector3;normal:THREE.Vector3}>;
