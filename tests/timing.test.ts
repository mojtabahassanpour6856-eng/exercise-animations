import {test} from 'node:test';
import assert from 'node:assert/strict';
import {minimumJerk,movementProgress,tempoFor,motionTelemetry,coordinatedProgress} from '../src/engine/timing';

test('Minimum-jerk trajectory rests with zero velocity and acceleration at the endpoints',()=>{
  assert.equal(minimumJerk(0),0);assert.equal(minimumJerk(1),1);
  const h=1e-5;assert.ok(minimumJerk(h)/h<1e-6);assert.ok((1-minimumJerk(1-h))/h<1e-6);
  assert.ok(minimumJerk(h)/(h*h)<.001);
});
for(const motion of ['curl','back-squat','rdl','row'])test(`${motion}: damped response loops with continuous velocity, stays bounded, and reproduces arbitrary frame sampling`,()=>{
  for(const duration of [2,4,8]){
    const settings={duration};
    for(let i=0;i<1000;i++){const value=movementProgress(motion,i/1000,settings);assert.ok(value>=0&&value<=1);}
    assert.equal(movementProgress(motion,0,settings),movementProgress(motion,1,settings));
    const h=1e-4;const before=motionTelemetry(motion,1-h,duration),after=motionTelemetry(motion,h,duration);
    assert.ok(Math.abs(before.velocity-after.velocity)<.002);assert.ok(Math.abs(before.acceleration-after.acceleration)<.06);
    for(const phase of [.11,.35,.71,.90])assert.equal(movementProgress(motion,phase,settings),movementProgress(motion,phase,settings));
  }
});
test('Curl lowering is slower than lifting and original timing remains available',()=>{
  const tempo=tempoFor('curl');assert.ok(tempo.returning>tempo.outward*1.5);
  assert.equal(movementProgress('curl',.5,{profile:'original'}),1);
  assert.notEqual(movementProgress('curl',.5),movementProgress('curl',.5,{profile:'original'}));
});

test('All shared motor curves retain continuous acceleration between samples and across the loop seam',()=>{
  for(const motion of ['curl','incline-curl','lateral-raise','shoulder-press','back-squat','goblet-squat','rdl','row'])for(const duration of [2,4,8]){
    const h=1e-5,step=1/960,settings={duration};
    const acceleration=(p:number)=>(movementProgress(motion,p+h,settings)-2*movementProgress(motion,p,settings)+movementProgress(motion,p-h,settings))/(h*duration)**2;
    for(let i=0;i<960;i++){
      const p=i*step,left=acceleration(p-2*h),right=acceleration(p+2*h);
      assert.ok(Math.abs(right-left)<.06,`${motion}/${duration}s acceleration jump at sample ${i}: ${right-left}`);
    }
  }
});

test('Secondary joint coordination is bounded and monotone and settles without an abrupt stop',()=>{
  for(const completeAt of [.35,.56,1]){
    let previous=0;
    for(let i=0;i<=1000;i++){const value=coordinatedProgress(i/1000,completeAt);assert.ok(value>=previous&&value<=1);previous=value;}
    assert.equal(coordinatedProgress(0,completeAt),0);
    assert.equal(coordinatedProgress(completeAt,completeAt),1);
    const h=1e-5;
    assert.ok((1-coordinatedProgress(completeAt-h,completeAt))/(h*h)<.001);
  }
  for(const end of [0,-1,1.1,NaN,Infinity])assert.throws(()=>coordinatedProgress(.2,end));
  assert.throws(()=>coordinatedProgress(NaN));
});
