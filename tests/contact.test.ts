import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { equipmentColliders, signedDistance, triangleContact } from '../src/contact/geometry';
import { auditBodyEquipment, intentionalContact } from '../src/contact/audit';
import { createFlatBench } from '../src/engine/models';

function collider(geometry:THREE.BufferGeometry,role='solid',owner='fixture') {
  const root=new THREE.Group();root.name=owner;
  const mesh=new THREE.Mesh(geometry);mesh.name='solid';mesh.userData.contactRole=role;root.add(mesh);
  return {root,mesh,get shape(){return equipmentColliders([root])[0];}};
}
function bodyBox() {
  const geometry=new THREE.BoxGeometry(1,1,1),count=geometry.getAttribute('position').count;
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(count*4),4));
  const weights=new Float32Array(count*4);for(let i=0;i<count;i++)weights[i*4]=1;
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  const bone=new THREE.Bone();bone.name='torso';
  const body=new THREE.SkinnedMesh(geometry);body.add(bone);body.bind(new THREE.Skeleton([bone]));
  return body;
}

test('Collision shapes follow translated, rotated, and uniformly scaled equipment in meters',()=>{
  const fixture=collider(new THREE.CylinderGeometry(.1,.1,.8,32));
  fixture.root.position.set(2,3,4);fixture.root.rotation.z=Math.PI/2;fixture.root.scale.setScalar(2);
  assert.ok(Math.abs(signedDistance(new THREE.Vector3(2,3,4),fixture.shape)+.2)<1e-8);
  assert.ok(signedDistance(new THREE.Vector3(2,3.21,4),fixture.shape)>0);
  assert.ok(fixture.shape.bounds.containsPoint(new THREE.Vector3(2.7,3,4)));
  fixture.root.scale.y=3;assert.throws(()=>fixture.shape,/uniform scale/);
  fixture.root.scale.setScalar(1);fixture.root.position.x=NaN;
  assert.throws(()=>fixture.shape,/finite coordinates/);
});

test('Thin bars crossing a triangle interior are caught even when all vertices are outside',()=>{
  const fixture=collider(new THREE.CylinderGeometry(.017,.017,1,32));
  const a=new THREE.Vector3(-.2,0,-.2),b=new THREE.Vector3(.2,0,-.2),c=new THREE.Vector3(0,0,.3);
  for(const p of [a,b,c])assert.ok(signedDistance(p,fixture.shape)>0);
  const hit=triangleContact(a,b,c,fixture.shape);assert.ok(hit && hit.depth>.01);
  assert.equal(triangleContact(a.clone().addScalar(2),b.clone().addScalar(2),c.clone().addScalar(2),fixture.shape),undefined);
});

test('Fully enclosed equipment is detected without any surface vertex or triangle penetration',()=>{
  const fixture=collider(new THREE.SphereGeometry(.03,24,16));
  const body=bodyBox(),contacts=auditBodyEquipment(body,[fixture.root]);
  assert.ok(contacts.some(c=>!c.allowed && c.bodyRegion==='torso'));
  fixture.root.position.x=1;assert.deepEqual(auditBodyEquipment(body,[fixture.root]),[]);
  // Skin deformation, not the bind-pose surface, determines contact.
  body.skeleton.bones[0].position.x=1;
  assert.ok(auditBodyEquipment(body,[fixture.root]).some(c=>!c.allowed));
});

test('Handles allow the gripping hand, while plates and unrelated body parts remain solid',()=>{
  const handle=collider(new THREE.CylinderGeometry(.018,.018,.18),'handle','left-dumbbell').shape;
  const rest=new THREE.Vector3(0,1.45,-.01);
  assert.equal(intentionalContact(handle,'leftHand',rest,.001),true);
  assert.equal(intentionalContact(handle,'finger2-1.R',rest,.001),true);
  assert.equal(intentionalContact(handle,'rightHand',rest,.015),false);
  assert.equal(intentionalContact(handle,'leftThigh',rest,.015),false);
  assert.equal(intentionalContact(handle,'leftHand',rest,.015),false);
  assert.equal(intentionalContact(handle,'finger2-1.R',rest,.015),false);
  const plate={...handle,role:'solid' as const};assert.equal(intentionalContact(plate,'leftHand',rest,.015),false);
  const goblet={...handle,role:'goblet-head' as const};
  assert.equal(intentionalContact(goblet,'leftHand',rest,.0025),true);
  assert.equal(intentionalContact(goblet,'leftHand',rest,.01),false);
});

test('Support contacts are restricted to the intended body side and shallow penetration',()=>{
  const bar=collider(new THREE.CylinderGeometry(.017,.017,1.93),'bar').shape;
  const back=new THREE.Vector3(0,1.45,-.01);
  assert.equal(intentionalContact(bar,'torso',back,.007),false);
  bar.upperBackSupport=true;
  assert.equal(intentionalContact(bar,'torso',back,.007),true);
  assert.equal(intentionalContact(bar,'torso',back,.02),false);
  assert.equal(intentionalContact(bar,'leftThigh',back,.007),false);
  const seat={...bar,role:'seat-pad' as const};
  assert.equal(intentionalContact(seat,'leftThigh',new THREE.Vector3(0,.9,-.02),.02),true);
  assert.equal(intentionalContact(seat,'leftThigh',new THREE.Vector3(0,.9,.1),.02),false);
  assert.equal(intentionalContact(seat,'leftThigh',new THREE.Vector3(0,.9,-.02),.04),false);
});

test('Flat bench exposes a bounded posterior support surface only',()=>{
  const bench=createFlatBench();
  const pad=equipmentColliders([bench]).find(c=>c.role==='flat-pad');
  assert.ok(pad,'flat bench pad has a collision surface');
  assert.equal(intentionalContact(pad!,'torso',new THREE.Vector3(0,1.2,-.08),.02),true);
  assert.equal(intentionalContact(pad!,'pelvis',new THREE.Vector3(0,.95,-.03),.02),true);
  assert.equal(intentionalContact(pad!,'leftThigh',new THREE.Vector3(0,.9,.03),.02),true);
  assert.equal(intentionalContact(pad!,'leftThigh',new THREE.Vector3(0,.7,.03),.02),false);
  assert.equal(intentionalContact(pad!,'torso',new THREE.Vector3(0,1.2,.08),.02),false);
  assert.equal(intentionalContact(pad!,'torso',new THREE.Vector3(0,1.2,-.08),.04),false);
});

test('Hidden objects are excluded and unsupported visible geometry fails explicitly',()=>{
  const fixture=collider(new THREE.TorusGeometry(.2,.03));
  assert.throws(()=>fixture.shape,/No equipment collision shape/);
  const hidden=new THREE.Group();fixture.root.add(hidden);hidden.add(fixture.mesh);hidden.visible=false;
  assert.deepEqual(equipmentColliders([fixture.root]),[]);
  assert.throws(()=>auditBodyEquipment(bodyBox(),[],NaN),/tolerance/);
});
