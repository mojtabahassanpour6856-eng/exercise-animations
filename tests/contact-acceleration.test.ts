import test from 'node:test';
import assert from 'node:assert/strict';
import { Bone, Box3, Float32BufferAttribute, Group, Ray, Skeleton, SkinnedMesh, SphereGeometry, Triangle, Uint16BufferAttribute, Vector3 } from 'three';
import { prepareSkinning } from '../src/contact/skinning';
import { createSurfaceIndex } from '../src/contact/spatial-index';

test('Batched skinning matches the reference skin exactly after joint and world transforms change',()=>{
  const geometry=new SphereGeometry(1,32,24),positions=geometry.getAttribute('position'),count=positions.count;
  const indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
  for(let i=0;i<count;i++){indices[4*i+1]=1;weights[4*i]=.3;weights[4*i+1]=.7+(i%3)*.005;}
  geometry.setAttribute('skinIndex',new Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new Float32BufferAttribute(weights,4));
  const body=new SkinnedMesh(geometry),root=new Group(),bones=[new Bone(),new Bone()];
  root.add(body);body.add(...bones);body.bind(new Skeleton(bones));
  for(let pose=0;pose<4;pose++){
    root.position.set(.2*pose,.1,-.3);root.rotation.set(.1*pose,.2,.3);root.scale.set(1.2,.8,1.1);
    bones[0].rotation.set(.1,pose*.5,-.3);bones[1].position.set(.2,.1*pose,0);bones[1].rotation.set(.1,-.2*pose,.4);
    root.updateMatrixWorld(true);
    const skin=prepareSkinning(body),actual=new Vector3(),expected=new Vector3();
    for(let i=0;i<count;i++){
      skin(i,actual);expected.fromBufferAttribute(positions,i);body.applyBoneTransform(i,expected).applyMatrix4(body.matrixWorld);
      assert.ok(actual.distanceTo(expected)<1e-12,`Pose ${pose}, vertex ${i}`);
    }
  }
});

test('Refitted surface queries retain every exact box and ray hit under large deformations',()=>{
  const geometry=new SphereGeometry(1,40,24),positions=geometry.getAttribute('position'),indices=geometry.getIndex()!.array,index=createSurfaceIndex(geometry);
  const world=new Float64Array(positions.count*3),a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3();
  for(let pose=0;pose<3;pose++){
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
      world.set([x+pose*Math.sin(y*4),y+pose*.4*z,z+pose*.3*x],i*3);
    }
    index.refit(world);
    for(let sample=0;sample<16;sample++){
      const angle=sample*Math.PI/8,center=new Vector3(Math.cos(angle),Math.sin(angle),.1*pose);
      const shapes=[new Box3().setFromCenterAndSize(center,new Vector3(.4,.4,.4)),new Ray(center.clone().multiplyScalar(3),center.clone().negate().normalize())];
      for(const shape of shapes){
        const candidates=new Set(index.query(shape).flatMap(leaf=>leaf.faces));
        for(let face=0;face<indices.length;face+=3){
          a.fromArray(world,indices[face]*3);b.fromArray(world,indices[face+1]*3);c.fromArray(world,indices[face+2]*3);
          const intersects=shape instanceof Ray?shape.intersectTriangle(a,b,c,false,hit)!==null:shape.intersectsTriangle(new Triangle(a,b,c));
          if(intersects)assert.ok(candidates.has(face),`Missed ${shape.constructor.name} hit in pose ${pose}, face ${face}`);
        }
      }
    }
  }
});
