import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { exercises } from '../src/data/exercises';
import { samplePose, anatomy, registerMotion } from '../src/engine/motion';
import { defaultRecipe, parseRecipe } from '../src/engine/recipe';
import { analyzeMotion, groundReaction, supportMargin, convexHull } from '../src/physics/dynamics';
import { bodyMassPoints, centerOfMass, equipmentMassPoints, systemMassPoints, palmPosition, GRAVITY } from '../src/physics/load';

const fixture=(x:number,y:number,z:number,mass=10)=>[{id:'load',mass,position:new Vector3(x,y,z)}];
test('Static ground reactions equal weight and follow the actual load position',()=>{
  for(const z of [-.4,0,.4]){
    const p=fixture(.2,1,z),r=groundReaction(p,p,p,.01);
    assert.ok(Math.abs(r.force.y-10*GRAVITY)<1e-9);
    assert.ok(r.centerOfPressure.distanceTo(new Vector3(.2,0,z))<1e-9);
  }
});
test('Acceleration direction and height change tipping moment, while constant velocity does not',()=>{
  const p=fixture(0,1,.05),dt=.01;
  const constant=groundReaction(fixture(0,1,.05-dt),p,fixture(0,1,.05+dt),dt);
  assert.ok(Math.abs(constant.centerOfPressure.z-.05)<1e-8);
  for(const acceleration of [-2,2]){
    const before=fixture(0,1,.05+.5*acceleration*dt*dt),after=fixture(0,1,.05+.5*acceleration*dt*dt);
    const r=groundReaction(before,p,after,dt);
    assert.ok(Math.abs(r.force.z-10*acceleration)<1e-8);
    assert.ok(Math.abs(r.centerOfPressure.z-(.05-acceleration/GRAVITY))<1e-8);
  }
});
test('Support uses the convex hull and distinguishes interior and tipping points',()=>{
  const hull=convexHull([{x:-.2,z:-.1},{x:.2,z:-.1},{x:.2,z:.2},{x:-.2,z:.2},{x:0,z:0}]);
  assert.equal(hull.length,4);
  assert.ok(supportMargin(new Vector3(0,0,0),hull)>0);
  assert.ok(supportMargin(new Vector3(0,0,-.15),hull)<0);
});
test('Body fractions conserve mass and equipment counts distinguish paired and single loads',()=>{
  for(const e of exercises){
    const pose=samplePose(e,.2),body=bodyMassPoints(pose,80);
    assert.ok(Math.abs(body.reduce((sum,p)=>sum+p.mass,0)-80)<1e-9);
    const loads=equipmentMassPoints(e,pose,{loadKg:10});
    assert.equal(loads.length,e.equipment.includes('barbell')||e.motion==='goblet-squat'?1:2);
    assert.ok(Math.abs(systemMassPoints(e,pose,{loadKg:10}).reduce((s,p)=>s+p.mass,0)-(80+loads.length*10))<1e-8);
  }
});
test('Deadlift and squat bars travel vertically; palms follow them and feet stay planted',()=>{
  for(const e of exercises.filter(e=>e.motion==='rdl'||e.motion==='back-squat'))for(const loadKg of [20,40,80,120]){
    const first=samplePose(e,0,1,{loadKg});
    if(e.motion==='back-squat')assert.ok(first.torsoTilt<.00001,'The squat starts at an upright balanced lockout');
    let minY=Infinity,maxY=-Infinity;
    for(let i=0;i<=100;i++){
      const p=samplePose(e,i/100,1,{loadKg}),bar=p.bar!;
      minY=Math.min(minY,bar.y);maxY=Math.max(maxY,bar.y);
      assert.ok(Math.abs(bar.z-first.bar!.z)<1e-7);assert.ok(Math.abs(bar.x)<1e-7);
      for(const side of ['left','right'] as const){const palm=palmPosition(p,side);
        assert.ok(Math.abs(palm.y-bar.y)<1e-5);assert.ok(Math.abs(palm.z-bar.z)<1e-5);
        assert.ok(p[side==='left'?'leftLeg':'rightLeg'].end.distanceTo(first[side==='left'?'leftLeg':'rightLeg'].end)<1e-7);
      }
      if(e.motion==='rdl')for(const arm of [p.leftArm,p.rightArm])assert.ok(Math.abs(arm.start.distanceTo(arm.end)-(anatomy.upperArm+anatomy.forearm))<1e-8);
    }
    assert.ok(maxY-minY>.3);
  }
});
test('Body position responds to load mass while the deadlift track stays fixed',()=>{
  const e=exercises.find(e=>e.motion==='rdl')!,light=samplePose(e,.3,1,{loadKg:20}),heavy=samplePose(e,.3,1,{loadKg:100});
  assert.ok(heavy.hip.z<light.hip.z-.08);
  assert.ok(Math.abs(heavy.bar!.z-light.bar!.z)<1e-7);
  for(const [pose,loadKg]of [[light,20],[heavy,100]] as const)assert.ok(Math.abs(centerOfMass(systemMassPoints(e,pose,{loadKg})).z-.06)<1e-7);
});
test('Every default exercise has positive support margin and valid reactions throughout its loop',()=>{
  for(const e of exercises)for(const range of [.5,1])for(let i=0;i<=120;i++){
    const d=analyzeMotion(e,i/120,range);
    assert.ok(d.supported,`${e.motion} phase ${i/120}: margin ${d.margin}`);
    assert.ok(d.groundForce.y>0);assert.ok(d.frictionRatio<.7);
  }
});
test('Supine triceps extension uses the bench footprint instead of planted-foot support',()=>{
  const e=exercises.find(e=>e.motion==='supine-triceps-extension')!;
  for(let i=0;i<=100;i++){
    const dynamics=analyzeMotion(e,i/100);
    assert.equal(dynamics.supportType,'bench');
    assert.ok(Math.max(...dynamics.support.map(point=>point.z))<=.115+1e-9,'feet must not enlarge the bench support polygon');
    assert.ok(dynamics.supported,`bench support failed at phase ${i/100}: ${dynamics.margin}`);
    assert.ok(dynamics.margin>=.005);
  }
});

test('Load power distinguishes lifting and lowering and rapid loaded curls can fail balance',()=>{
  const e=exercises.find(e=>e.motion==='rdl')!;
  assert.ok(analyzeMotion(e,.25).loads[0].power<0);
  assert.ok(analyzeMotion(e,.7).loads[0].power>0);
  const curl=exercises.find(e=>e.motion==='curl')!;
  assert.ok(Array.from({length:101},(_,i)=>analyzeMotion(curl,i/100,1,{duration:2,loadKg:16})).some(d=>!d.supported));
});
test('Load recipes remain backward compatible, preserve requested mass, and reject invalid mass',()=>{
  const original=defaultRecipe(exercises[0]),legacy={...original};delete legacy.loadKg;
  assert.equal(parseRecipe(legacy).loadKg,original.loadKg);
  assert.equal(parseRecipe({...original,loadKg:13}).loadKg,13);
  for(const loadKg of [-1,NaN,Infinity,'20',null,201])assert.throws(()=>parseRecipe({...original,loadKg}));
});

test('Custom motion samplers receive load and timing settings',()=>{
  const base=exercises.find(e=>e.motion==='curl')!;
  registerMotion('load-aware-test',(_exercise,phase,range,settings)=>samplePose(base,phase,range,settings));
  const settings={loadKg:16,duration:6,profile:'original' as const};
  assert.deepEqual(samplePose({...base,motion:'load-aware-test'},.2,1,settings),samplePose(base,.2,1,settings));
});
