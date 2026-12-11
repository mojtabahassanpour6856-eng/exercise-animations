import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exercises } from '../src/data/exercises';
import { anatomy, samplePose, registerMotion } from '../src/engine/motion';
import { defaultRecipe, parseRecipe } from '../src/engine/recipe';

for (const exercise of exercises) {
  test(`${exercise.name}: joint lengths and planted feet throughout the repetition`, () => {
    for (const range of [.5, 1]) {
      const first = samplePose(exercise, 0, range);
      for (let frame = 0; frame <= 100; frame++) {
        const pose = samplePose(exercise, frame / 100, range);
        for (const arm of [pose.leftArm, pose.rightArm]) {
          assert.ok(Math.abs(arm.start.distanceTo(arm.joint) - anatomy.upperArm) < 1e-8);
          assert.ok(Math.abs(arm.joint.distanceTo(arm.end) - anatomy.forearm) < 1e-8);
        }
        for (const [leg, initial] of [[pose.leftLeg, first.leftLeg], [pose.rightLeg, first.rightLeg]]) {
          assert.ok(Math.abs(leg.start.distanceTo(leg.joint) - anatomy.thigh) < 1e-8);
          assert.ok(Math.abs(leg.joint.distanceTo(leg.end) - anatomy.shin) < 1e-8);
          assert.ok(leg.end.distanceTo(initial.end) < 1e-8, `${exercise.id} foot drift at frame ${frame}`);
          assert.ok(leg.joint.y > .1, 'Knees stay above the floor');
        }
      }
    }
  });
  test(`${exercise.name}: seamless pose and velocity; distinct active pose`, () => {
    const start = samplePose(exercise, 0), end = samplePose(exercise, 1), active = samplePose(exercise, .5);
    assert.deepEqual(start, end);
    assert.notDeepEqual(start, active);
    const before = samplePose(exercise, -1e-5), after = samplePose(exercise, 1e-5);
    for (const joint of ['leftArm', 'rightArm', 'leftLeg', 'rightLeg'] as const) assert.ok(before[joint].end.distanceTo(after[joint].end) < 1e-8);
  });
}

test('Supine triceps extension stays face-up with fixed elbows, mirrored arms, and preserved segment lengths', () => {
  const exercise=exercises.find(e=>e.motion==='supine-triceps-extension')!;
  const first=samplePose(exercise,0);
  assert.ok(Math.abs(first.torsoTilt+Math.PI/2)<1e-12);
  let moved=false;
  for(let frame=0;frame<=100;frame++){
    const pose=samplePose(exercise,frame/100);
    for(const side of ['left','right'] as const){
      const arm=side==='left'?pose.leftArm:pose.rightArm;
      const initialArm=side==='left'?first.leftArm:first.rightArm;
      assert.ok(arm.start.distanceTo(initialArm.start)<1e-10,'shoulder remains fixed');
      assert.ok(arm.joint.distanceTo(initialArm.joint)<1e-10,'elbow remains fixed');
      assert.ok(Math.abs(arm.start.distanceTo(arm.joint)-anatomy.upperArm)<1e-8);
      assert.ok(Math.abs(arm.joint.distanceTo(arm.end)-anatomy.forearm)<1e-8);
    }
    assert.ok(Math.abs(pose.leftArm.end.x+pose.rightArm.end.x)<1e-8);
    assert.ok(Math.abs(pose.leftArm.end.y-pose.rightArm.end.y)<1e-8);
    assert.ok(Math.abs(pose.leftArm.end.z-pose.rightArm.end.z)<1e-8);
    moved ||= pose.leftArm.end.distanceTo(first.leftArm.end)>.05;
  }
  assert.ok(moved,'forearms move through a meaningful range');
});

test('Recipes round-trip all presets without changing settings', () => {
  for (const exercise of exercises) {
    const recipe = defaultRecipe(exercise);
    assert.deepEqual(parseRecipe(JSON.parse(JSON.stringify(recipe))), recipe);
  }
});
test('Recipes reject malformed and unsupported input', () => {
  const valid = defaultRecipe(exercises[0]);
  for (const invalid of [null, {}, { ...valid, exerciseId: 'missing' }, { ...valid, duration: -1 }, { ...valid, duration: NaN }, { ...valid, range: 1.2 }, { ...valid, view: 'bad' }, { ...valid, background: '<script>' }, { ...valid, primaryMuscles: ['fake'] }, { ...valid, primaryMuscles: ['toString'] }, { ...valid, version: 2 }, { ...valid, highlights: 'true' }]) assert.throws(() => parseRecipe(invalid));
});


test('Custom motions reuse the shared rig and reject unknown or duplicate IDs', () => {
  const base = exercises[1];
  registerMotion('test-alternating-curl', (_exercise, phase, range) => {
    const pose = samplePose(base, phase, range);
    pose.rightArm = samplePose(base, phase + .5, range).rightArm;
    return pose;
  });
  const custom = { ...base, id: 'test-alternating', motion: 'test-alternating-curl' };
  assert.deepEqual(samplePose(custom, 0).leftArm, samplePose(base, 0).leftArm);
  assert.deepEqual(samplePose(custom, 0).rightArm, samplePose(base, .5).rightArm);
  assert.deepEqual(samplePose(custom, 0), samplePose(custom, 1));
  assert.throws(() => registerMotion('test-alternating-curl', () => samplePose(base, 0)));
  assert.throws(() => samplePose({ ...base, motion: 'unregistered' }, 0));
});

test('Back squat palms stay on the bar instead of floating above the wrist targets',async()=>{
  const {gripPosition}=await import('../src/character/grip');
  const exercise=exercises.find(e=>e.motion==='back-squat')!;
  for(let frame=0;frame<=100;frame++){
    const pose=samplePose(exercise,frame/100);
    for(const side of ['left','right'] as const){const arm=side==='left'?pose.leftArm:pose.rightArm;
      const palm=gripPosition(arm,side);
      assert.ok(Math.abs(palm.y-pose.bar!.y)<.0001);assert.ok(Math.abs(palm.z-pose.bar!.z)<.0001);
    }
  }
});
