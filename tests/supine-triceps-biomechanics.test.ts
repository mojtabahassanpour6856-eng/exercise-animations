import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { getExercise } from '../src/data/exercises';
import { samplePose } from '../src/engine/motion';
import { movementProgress } from '../src/engine/timing';
import { handBinding } from '../src/character/proportions';
import { handRotation } from '../src/character/grip';

const exercise=getExercise('supine-dumbbell-triceps-extension');
const inward=(side:'left'|'right')=>new Vector3(side==='left'?1:-1,0,0);

test('Supine extension keeps both upper arms fixed and preserves both bone lengths',()=>{
  const first=samplePose(exercise,0);
  for(const side of ['left','right'] as const){
    const initial=side==='left'?first.leftArm:first.rightArm;
    const upperLength=initial.start.distanceTo(initial.joint);
    const forearmLength=initial.joint.distanceTo(initial.end);
    for(let i=0;i<=120;i++){
      const pose=samplePose(exercise,i/120),arm=side==='left'?pose.leftArm:pose.rightArm;
      assert.ok(arm.start.distanceTo(initial.start)<1e-10,`${side} shoulder moved at sample ${i}`);
      assert.ok(arm.joint.distanceTo(initial.joint)<1e-10,`${side} elbow moved at sample ${i}`);
      assert.ok(Math.abs(arm.start.distanceTo(arm.joint)-upperLength)<1e-10);
      assert.ok(Math.abs(arm.joint.distanceTo(arm.end)-forearmLength)<1e-10);
    }
  }
});

test('Neutral grip keeps the wrist aligned, palms facing inward, and handle transverse to the forearm',()=>{
  for(const side of ['left','right'] as const){
    let previous:ReturnType<typeof handRotation>|undefined;
    for(let i=0;i<=120;i++){
      const pose=samplePose(exercise,i/120),arm=side==='left'?pose.leftArm:pose.rightArm;
      const rotation=handRotation(arm,side);
      const axis=arm.end.clone().sub(arm.joint).normalize();
      const handAxis=handBinding[side].direction.clone().applyQuaternion(rotation).normalize();
      const palm=handBinding[side].normal.clone().applyQuaternion(rotation).normalize();
      const handle=handBinding[side].across.clone().applyQuaternion(rotation).normalize();
      assert.ok(handAxis.dot(axis)>0.999999,`${side} wrist deviates from forearm at sample ${i}`);
      assert.ok(palm.dot(inward(side))>0.98,`${side} palm turns away from the opposing hand at sample ${i}`);
      assert.ok(Math.abs(handle.dot(axis))<0.25,`${side} dumbbell handle is not transverse to the forearm at sample ${i}`);
      if(previous)assert.ok(previous.angleTo(rotation)<0.02,`${side} wrist rotation jumps at sample ${i}`);
      previous=rotation;
    }
  }
});

test('Elbow flexion progresses smoothly while the shoulder and upper arm remain stationary',()=>{
  let maximum=0;
  for(let i=0;i<=120;i++){
    const phase=i/120,progress=movementProgress(exercise.motion,phase,{duration:exercise.duration}),pose=samplePose(exercise,phase);
    const arm=pose.rightArm;
    const upper=arm.joint.clone().sub(arm.start).normalize();
    const forearm=arm.end.clone().sub(arm.joint).normalize();
    const flexion=Math.acos(Math.max(-1,Math.min(1,upper.dot(forearm))));
    assert.ok(flexion>=-1e-8&&flexion<=Math.PI/2+1e-5,`Elbow angle outside anatomical range at sample ${i}`);
    assert.ok(Math.abs(flexion-progress*Math.PI/2)<1e-5,`Unexpected elbow angle at sample ${i}`);
    maximum=Math.max(maximum,flexion);
  }
  assert.ok(maximum>1.4,`Elbow never reached the intended deep-flexion range: ${maximum}`);
});
