import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { getExercise, exercises } from '../src/data/exercises';
import { samplePose } from '../src/engine/motion';
import { defaultRecipe, parseRecipe } from '../src/engine/recipe';
import { handBinding } from '../src/character/proportions';
import { forearmGripRotation, handRotation } from '../src/character/grip';
import { gripSupination, validateGripTechnique } from '../src/engine/grip-technique';
import type { GripTechnique } from '../src/engine/types';
import { movementProgress } from '../src/engine/timing';

test('Underhand, hammer and reverse grips give distinct anatomical palm directions',()=>{
  const curl=getExercise('standing-dumbbell-curl');
  for(const side of ['left','right'] as const){
    const normals=new Map<string,Vector3>();
    for(const grip of ['supinated','neutral','pronated'] as const){
      const pose=samplePose({...curl,grip},.25,1,{profile:'original'});
      const arm=side==='left'?pose.leftArm:pose.rightArm;
      const q=handRotation(arm,side),palm=handBinding[side].normal.clone().applyQuaternion(q);
      normals.set(grip,palm);
      assert.ok(q.angleTo(arm.forearmRotation!)<1e-7,'The forearm supplies the turn, without twisting the wrist independently');
      assert.ok(handBinding[side].direction.clone().applyQuaternion(q).dot(arm.end.clone().sub(arm.joint).normalize())>1-1e-9);
    }
    assert.ok(normals.get('supinated')!.y>.85,'An underhand curl faces the palm upward in mid-lift');
    assert.ok(normals.get('pronated')!.y<-.85,'A reverse curl faces the palm downward in mid-lift');
    assert.ok(normals.get('neutral')!.x*(side==='left'?1:-1)>.9,'Hammer grip faces inward');
    assert.ok(normals.get('supinated')!.dot(normals.get('pronated')!)<-.9);
  }
});

test('Standing curl turns inward palms upward and toward the torso; incline stays underhand',()=>{
  for(const id of ['standing-dumbbell-curl','incline-dumbbell-curl'])for(const side of ['left','right'] as const){
    const e=getExercise(id);
    const normal=(phase:number)=>{const p=samplePose(e,phase,1,{profile:'original'}),a=side==='left'?p.leftArm:p.rightArm;return handBinding[side].normal.clone().applyQuaternion(handRotation(a,side));};
    if(id==='standing-dumbbell-curl')assert.ok(normal(0).x*(side==='left'?1:-1)>.9);
    else assert.ok(normal(0).z>.9);
    assert.ok(normal(.25).y>.85);
    assert.ok(normal(.5).z<-.7,'At the top, palms face the torso rather than away');
    assert.ok(normal(0).distanceTo(normal(1))<1e-8);
  }
});

test('Rotating grip completes before horizontal with smooth joins and deterministic reversal',()=>{
  assert.equal(gripSupination('supinating',0),0);
  assert.equal(gripSupination('supinating',.56),80);
  assert.equal(gripSupination('supinating',1),80);
  assert.ok(Math.abs(gripSupination('supinating',.56001)-gripSupination('supinating',.55999))<1e-6);
  const arm=samplePose(getExercise('standing-dumbbell-curl'),0).rightArm;
  for(const value of [NaN,Infinity,-91,91])assert.throws(()=>forearmGripRotation(arm,'right',value));
});

test('Coordinated curl turn avoids the concentrated angular acceleration of nested easing',()=>{
  for(const duration of [2,4,8]){
    const dt=.001,count=Math.round(duration/dt),angles=Array.from({length:count},(_,i)=>gripSupination('supinating',movementProgress('curl',i/count,{duration})));
    let speed=0,acceleration=0;
    for(let i=0;i<count;i++){
      const before=angles[(i+count-1)%count],after=angles[(i+1)%count];
      speed=Math.max(speed,Math.abs((after-before)/(2*dt)));
      acceleration=Math.max(acceleration,Math.abs((after-2*angles[i]+before)/(dt*dt)));
    }
    // Physical-time limits apply to both directions and the loop seam. The old
    // double easing exceeded 1,400 deg/rep and 50,000 deg/rep² at every tempo.
    assert.ok(speed*duration<1080,`Peak rotation speed at ${duration}s: ${speed}`);
    assert.ok(acceleration*duration*duration<22000,`Peak rotation acceleration at ${duration}s: ${acceleration}`);
  }
});

test('Exercise identity pins technique and muscles; legacy recipes adopt the explicit grip',()=>{
  for(const e of exercises){
    validateGripTechnique(e);
    const recipe=defaultRecipe(e),legacy={...recipe};delete legacy.grip;
    assert.equal(recipe.grip,e.grip);assert.deepEqual(recipe.primaryMuscles,e.primary);
    assert.deepEqual(parseRecipe(legacy),recipe);
    for(const grip of ['wrong',null,3,e.grip==='neutral'?'pronated':'neutral'])assert.throws(()=>parseRecipe({...recipe,grip}));
  }
  const curl=getExercise('standing-dumbbell-curl');
  assert.throws(()=>samplePose({...curl,grip:undefined as unknown as GripTechnique},.2));
  assert.throws(()=>samplePose({...getExercise('romanian-deadlift'),grip:'supinated'},.2));
});
