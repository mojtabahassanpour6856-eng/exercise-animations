import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { exercises } from '../src/data/exercises';
import { samplePose } from '../src/engine/motion';
import { handRotation, gripPosition } from '../src/character/grip';
import { handBinding } from '../src/character/proportions';
import profiles from '../src/character/generated/grips.json';

test('Fitted grips share the rendered anchor and meet mesh contact tolerances',()=>{
  for(const profile of profiles.profiles){
    assert.deepEqual(profile.offset,handBinding.right.offset.toArray());
    assert.ok(profile.validation.maxDepth<.002);
    assert.ok(profile.validation.gaps.slice(1).every(gap=>gap<.003));
  }
});

test('Both hands align with the shared shaft throughout barbell and goblet motion',()=>{
  for(const e of exercises.filter(e=>['rdl','back-squat','goblet-squat'].includes(e.motion)))for(let i=0;i<=100;i++){
    const pose=samplePose(e,i/100),vertical=e.motion==='goblet-squat';
    const axis=new Vector3(vertical?0:1,vertical?1:0,0);
    for(const side of ['left','right'] as const){
      const arm=side==='left'?pose.leftArm:pose.rightArm;
      const actual=handBinding[side].across.clone().applyQuaternion(handRotation(arm,side));
      assert.ok(Math.abs(actual.dot(axis))>1-1e-9);
    }
    if(vertical){
      const left=gripPosition(pose.leftArm,'left'),right=gripPosition(pose.rightArm,'right');
      assert.ok(Math.hypot(left.x-right.x,left.z-right.z)<1e-7);
      assert.ok(Math.abs(right.y-left.y-.10)<1e-7,'Hands occupy separate stretches of the handle');
    }
  }
});

test('Supine neutral grip keeps palms inward and dumbbell axes perpendicular and continuous',()=>{
  const exercise=exercises.find(e=>e.motion==='supine-triceps-extension')!;
  const previous=new Map<'left'|'right',Vector3>();
  let firstAxis:Vector3|undefined,midAxis:Vector3|undefined;
  for(let frame=0;frame<=100;frame++){
    const pose=samplePose(exercise,frame/100);
    const axes=new Map<'left'|'right',Vector3>();
    for(const side of ['left','right'] as const){
      const arm=side==='left'?pose.leftArm:pose.rightArm;
      const binding=handBinding[side],rotation=handRotation(arm,side);
      const forearm=arm.end.clone().sub(arm.joint).normalize();
      const palmNormal=binding.normal.clone().applyQuaternion(rotation).normalize();
      const inward=new Vector3(side==='left'?1:-1,0,0);
      const handleAxis=binding.across.clone().applyQuaternion(rotation).normalize();
      assert.ok(palmNormal.dot(inward)>.98,side+' palm must remain facing inward');
      assert.ok(Math.abs(handleAxis.dot(forearm))<.25,side+' dumbbell handle must remain transverse to the forearm');
      const before=previous.get(side);
      if(before)assert.ok(before.angleTo(handleAxis)<.10,side+' handle axis must not flip between adjacent frames');
      previous.set(side,handleAxis.clone());
      axes.set(side,handleAxis);
      if(side==='left'){
        if(frame===0)firstAxis=handleAxis.clone();
        if(frame===50)midAxis=handleAxis.clone();
      }
    }
    assert.ok(Math.abs(axes.get('left')!.dot(axes.get('right')!))>.99,'left and right dumbbells remain parallel');
  }
  assert.ok(firstAxis&&midAxis&&firstAxis.angleTo(midAxis)>1.2,'the handle axis should follow the forearm arc smoothly rather than remain world-locked');
});

test('Squat knees open outward at depth with planted, outward-facing feet',()=>{
  for(const e of exercises.filter(e=>e.motion.includes('squat'))){
    const first=samplePose(e,0),deep=samplePose(e,.5);
    for(const side of ['left','right'] as const){
      const sign=side==='left'?-1:1,key=side==='left'?'leftLeg':'rightLeg',leg=deep[key];
      assert.ok(sign*(leg.joint.x-leg.end.x)>.075);
      const angle=Math.atan2(sign*(leg.joint.x-leg.end.x),leg.joint.z-leg.end.z)*180/Math.PI;
      assert.ok(angle>15&&angle<33);
      const toe=new Vector3(0,0,1).applyQuaternion(leg.rotation!);
      assert.ok(Math.abs(Math.atan2(toe.x,toe.z)*180/Math.PI-sign*25)<1e-8);
      assert.ok(leg.end.distanceTo(first[key].end)<1e-8);
      assert.ok(leg.rotation!.angleTo(first[key].rotation!)<1e-8);
    }
  }
});
