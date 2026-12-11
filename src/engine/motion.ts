import { Vector3, Quaternion } from 'three';
import type { Exercise, LimbPose, Pose } from './types';
import { movementProgress, type MotionSettings } from './timing';
import { characterAnatomy, handBinding } from '../character/proportions';
import { centerOfMass, systemMassPoints, resolveLoad } from '../physics/load';

import { alignHand, handRotation, gripPosition, forearmGripRotation, forearmGripTwist, forearmGripFrame } from '../character/grip';

import { gripTechniques, validateGripTechnique, gripSupination } from './grip-technique';

export const anatomy = characterAnatomy;
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const radians = (angle: number) => angle * Math.PI / 180;
export type MotionSampler = (exercise: Exercise, phase: number, range: number, settings: MotionSettings) => Pose;
const customMotions = new Map<string, MotionSampler>();
const builtInMotions = new Set(['incline-curl', 'curl', 'lateral-raise', 'shoulder-press', 'goblet-squat', 'back-squat', 'rdl', 'row', 'supine-triceps-extension']);

/** Register additional authored motion without replacing any shared visual assets. */
export function registerMotion(id: string, sampler: MotionSampler) {
  if (!id.trim() || builtInMotions.has(id) || customMotions.has(id)) throw new Error(`Motion ID is empty or already registered: ${id}`);
  customMotions.set(id, sampler);
}

/** Analytic two-bone IK keeps every limb the same length, including through a squat. */
export function solveLimb(start: Vector3, target: Vector3, upper: number, lower: number, hint: Vector3): LimbPose {
  const delta = target.clone().sub(start);
  const distance = Math.max(Math.abs(upper - lower) + 0.00001, Math.min(delta.length(), upper + lower - 0.00001));
  const direction = delta.normalize();
  const end = start.clone().addScaledVector(direction, distance);
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
  const height = Math.sqrt(Math.max(0, upper * upper - along * along));
  const bend = hint.clone().addScaledVector(direction, -hint.dot(direction)).normalize();
  const joint = start.clone().addScaledVector(direction, along).addScaledVector(bend, height);
  return { start, joint, end };
}

function direction(flex: number, abduction: number, side: number): Vector3 {
  const f = radians(flex), a = radians(abduction);
  return v(side * Math.sin(a), -Math.cos(f) * Math.cos(a), Math.sin(f) * Math.cos(a));
}

/** Constrain the palm's actual grip center, rather than treating the wrist as the hand. */
export function solveArmGrip(start:Vector3,target:Vector3,hint:Vector3,side:number,axis?:Vector3,forward?:Vector3):LimbPose {
  const binding=handBinding[side<0?'left':'right'];let wrist=target.clone();
  for(let iteration=0;iteration<12;iteration++) {
    const limb=solveLimb(start,wrist,anatomy.upperArm,anatomy.forearm,hint);
    const rotation=axis?alignHand(limb,side<0?'left':'right',axis,forward):handRotation(limb,side<0?'left':'right');
    wrist=target.clone().sub(binding.offset.clone().applyQuaternion(rotation));
  }
  const limb=solveLimb(start,wrist,anatomy.upperArm,anatomy.forearm,hint);
  if(axis)limb.rotation=alignHand(limb,side<0?'left':'right',axis,forward);
  return limb;
}

/** A cosine cycle gives the same pose AND velocity at the loop seam. */
export function repetition(phase: number): number {
  return (1 - Math.cos(2 * Math.PI * phase)) / 2;
}

export function samplePose(exercise: Exercise, phase: number, range = 1, settings: MotionSettings = {}): Pose {
  validateGripTechnique(exercise);
  const custom = customMotions.get(exercise.motion);
  if (custom) return custom(exercise, phase, Math.max(0.5, Math.min(1, range)), settings);
  if (!builtInMotions.has(exercise.motion)) throw new Error(`No motion sampler registered for: ${exercise.motion}`);
  const t = movementProgress(exercise.motion, phase, { duration: exercise.duration, ...settings }) * Math.max(0.5, Math.min(1, range));
  const load=resolveLoad(exercise,settings);
  if(exercise.motion==='incline-curl')return poseAtProgress(exercise,t);
  if(exercise.motion==='supine-triceps-extension')return supineTricepsPose(t);
  // Keep the combined body/load mass above the planted support. The bar path
  // remains fixed; the articulated body, not the weight, supplies the correction.
  const target=exercise.motion==='back-squat' ? .025 : .06;
  const squat=exercise.motion==='back-squat';
  const track=squat?backSquatTrack(exercise,load):.025;
  let low=squat?0:-.3,high=squat?58:.18;
  for(let i=0;i<28;i++){
    const value=(low+high)/2,pose=poseAtProgress(exercise,t,squat?0:value,squat?value:undefined,track);
    const error=centerOfMass(systemMassPoints(exercise,pose,load)).z-target;
    if(squat ? error>0 : error<0)low=value;else high=value;
  }
  const value=(low+high)/2;
  return poseAtProgress(exercise,t,squat?0:value,squat?value:undefined,track);
}

/** Face-up bench-supported pose. The posterior torso faces the pad; head points toward -Z. */
function supineTricepsPose(progress:number):Pose {
  const hip=v(0,.84,0),torsoTilt=radians(-90);
  const alongTorso=(height:number,forward=0)=>v(0,height*Math.cos(torsoTilt)-forward*Math.sin(torsoTilt),height*Math.sin(torsoTilt)+forward*Math.cos(torsoTilt));
  const leg=(side:number):LimbPose=>{
    const start=hip.clone().add(v(side*anatomy.hipWidth,0,0));
    const ankle=v(side*.18,anatomy.ankleHeight,.32);
    return solveLimb(start,ankle,anatomy.thigh,anatomy.shin,v(0,1,0));
  };
  const arm=(side:number):LimbPose=>{
    const start=hip.clone().add(alongTorso(anatomy.shoulderHeight,anatomy.shoulderForward)).add(v(side*anatomy.shoulderWidth,0,0));
    const joint=start.clone().add(v(0,anatomy.upperArm,0));
    const angle=radians(90*progress);
    const forearm=v(0,Math.cos(angle),-Math.sin(angle));
    const end=joint.clone().addScaledVector(forearm,anatomy.forearm);
    const limb:LimbPose={start,joint,end};
    const handSide=side<0?'left':'right';
    const grip=forearmGripFrame(limb,handSide,0);
    limb.rotation=grip.rotation;
    limb.forearmRotation=grip.rotation.clone();
    limb.forearmSwing=grip.swing;
    limb.forearmTwist=grip.twist;
    return limb;
  };
  return {hip,torsoTilt,leftArm:arm(-1),rightArm:arm(1),leftLeg:leg(-1),rightLeg:leg(1)};
}

/** Spatial constraints independent of time, gravity, and recipe serialization. */
function poseAtProgress(exercise:Exercise,t:number,hipShift=0,tiltOverride?:number,barTrackZ=.025):Pose {
  const motion = exercise.motion;
  const seated = motion === 'incline-curl';
  const squat = motion === 'goblet-squat' || motion === 'back-squat';
  let tilt = seated ? -18 : 0;
  let hip = seated ? v(0, 0.64, -0.06) : v(0, 0.956, 0);
  if (squat) { hip = v(0, 0.948 - 0.40 * t, -0.23 * t); tilt = 24 * t; }
  if (motion === 'rdl') { hip = v(0, 0.956 - 0.075 * t, -0.28 * t); tilt = 65 * t; }
  if (motion === 'row') { hip = v(0, 0.93, -0.20); tilt = 50; }
  if(motion==='back-squat')tilt=tiltOverride??(14+26*t);
  hip.z+=hipShift;
  const torsoTilt = radians(tilt);
  const alongTorso = (height: number, forward = 0) => v(0, height * Math.cos(torsoTilt) - forward * Math.sin(torsoTilt), height * Math.sin(torsoTilt) + forward * Math.cos(torsoTilt));
  if(motion==='back-squat')hip.z=barTrackZ-alongTorso(anatomy.shoulderHeight-.01,-.104).z;
  if(motion==='rdl'){
    // A heavier load moves the hips back. Lower them smoothly when needed to
    // preserve leg reach instead of letting the IK solver lift the feet.
    const reach=anatomy.thigh+anatomy.shin-.001;
    const horizontalSquared=(.20-anatomy.hipWidth)**2+(hip.z-.035)**2;
    const limit=anatomy.ankleHeight+Math.sqrt(Math.max(0,reach*reach-horizontalSquared));
    const blend=Math.max(.003-Math.abs(hip.y-limit),0)/.003;
    hip.y=Math.min(hip.y,limit)-blend*blend*.003/4;
  }
  const leg = (side: number) => {
    const start = hip.clone().add(v(side * anatomy.hipWidth, 0, 0));
    const ankle = seated ? v(side * 0.22, anatomy.ankleHeight, 0.47) : v(side * (squat ? 0.255 : 0.20), anatomy.ankleHeight, motion==='back-squat'?-.025:.035);
    const limb=solveLimb(start, ankle, anatomy.thigh, anatomy.shin, v(side * (squat ? .60 : .13), 0, 1));
    if(squat)limb.rotation=new Quaternion().setFromAxisAngle(v(0,1,0),side*radians(25));
    return limb;
  };
  const bar = motion === 'back-squat' ? hip.clone().add(alongTorso(anatomy.shoulderHeight-.01, -.104)) : undefined;
  const arm = (side: number): LimbPose => {
    const start = hip.clone().add(alongTorso(anatomy.shoulderHeight, anatomy.shoulderForward)).add(v(side * anatomy.shoulderWidth, 0, 0));
    let upper = direction(0, 5, side), lower = direction(7, 5, side);
    if (motion === 'curl' || motion === 'incline-curl') {
      // The turn now begins with the lift; leave room for the inner head while
      // the palm is turning beside the thigh, keeping the elbow fixed in place.
      upper = direction(0, 20.5, side); lower = direction(8 + 135 * t, 20.5, side);
    }
    if (motion === 'lateral-raise') {
      upper = direction(0, 10 + 76 * t, side); lower = direction(12, 10 + 76 * t, side);
    }
    if (motion === 'shoulder-press') {
      upper = direction(0, 67 + 95 * t, side); lower = direction(0, 170 + 6 * t, side);
    }
    if (motion === 'row') {
      upper = direction(-48 * t, 9, side); lower = direction(12 + 82 * t, 6, side);
    }
    if (motion === 'goblet-squat') {
      const end = hip.clone().add(alongTorso(0.44, 0.28)).add(v(0, side * .050, 0));
      return solveArmGrip(start, end, v(side, -1, 0.5), side, v(0,1,0), v(0,0,1));
    }
    if (motion === 'back-squat' && bar) {
      const end = bar.clone().add(v(side * 0.48, 0, 0));
      return solveArmGrip(start, end, v(side * 0.2, -1, -1), side, v(-side,0,0), alongTorso(1));
    }
    if (motion === 'rdl') return straightArmOnTrack(start,side*.30,.18,side);
    const joint = start.clone().addScaledVector(upper, anatomy.upperArm);
    const end = joint.clone().addScaledVector(lower, anatomy.forearm);
    const profile=gripTechniques[exercise.grip];
    if(!('supinationDegrees' in profile))throw new Error('Missing forearm grip profile.');
    const rotation=forearmGripRotation({start,joint,end},side<0?'left':'right',gripSupination(exercise.grip,t));
    return { start, joint, end, rotation, forearmRotation:rotation.clone(), forearmTwist:forearmGripTwist({start,joint,end},side<0?'left':'right',gripSupination(exercise.grip,t)) };
  };
  const leftArm = arm(-1), rightArm = arm(1);
  return {
    hip, torsoTilt, leftArm, rightArm, leftLeg: leg(-1), rightLeg: leg(1),
    bar: motion === 'rdl' ? gripPosition(leftArm,'left').add(gripPosition(rightArm,'right')).multiplyScalar(.5) : bar,
  };
}

/** Straight, hanging arms solve around a world-space vertical bar track. */
function straightArmOnTrack(start:Vector3,x:number,z:number,side:number):LimbPose {
  const binding=handBinding[side<0?'left':'right'],length=anatomy.upperArm+anatomy.forearm;
  const direction=new Vector3(0,-1,0);
  for(let i=0;i<16;i++){
    const rotation=alignHand({start,joint:start,end:start.clone().add(direction)},side<0?'left':'right',v(-side,0,0)),offset=binding.offset.clone().applyQuaternion(rotation);
    const dx=x-offset.x-start.x,dz=z-offset.z-start.z;
    direction.set(dx,-Math.sqrt(Math.max(.01,length*length-dx*dx-dz*dz)),dz).normalize();
  }
  const limb={start,joint:start.clone().addScaledVector(direction,anatomy.upperArm),end:start.clone().addScaledVector(direction,length)};
  return {...limb,rotation:alignHand(limb,side<0?'left':'right',v(-side,0,0))};
}

const squatTracks=new Map<string,number>();
/** Calibrate each load's vertical squat track from an upright, balanced lockout. */
function backSquatTrack(exercise:Exercise,load:{loadKg:number;bodyMassKg:number}):number {
  const key=`${exercise.id}:${load.loadKg}:${load.bodyMassKg}`;
  const cached=squatTracks.get(key);if(cached!==undefined)return cached;
  let low=-.16,high=.10;
  for(let i=0;i<32;i++){
    const track=(low+high)/2,pose=poseAtProgress(exercise,0,0,0,track);
    if(centerOfMass(systemMassPoints(exercise,pose,load)).z<.025)low=track;else high=track;
  }
  const track=(low+high)/2;
  if(squatTracks.size>=64)squatTracks.delete(squatTracks.keys().next().value!);
  squatTracks.set(key,track);return track;
}
