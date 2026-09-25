import { Matrix4, Quaternion, Vector3 } from 'three';
import { handBinding } from './proportions';
import type { LimbPose } from '../engine/types';

export type HandSide = 'left' | 'right';
export function handRotation(arm: LimbPose, side: HandSide): Quaternion {
  return arm.rotation?.clone() ?? new Quaternion().setFromUnitVectors(handBinding[side].direction, arm.end.clone().sub(arm.joint).normalize());
}
/** Match the palm's transverse axis to the handle while retaining a natural wrist direction. */
export function alignHand(arm: LimbPose, side: HandSide, axis: Vector3, forward?: Vector3): Quaternion {
  const binding=handBinding[side];
  const f=forward?.clone() ?? binding.forward.clone().applyQuaternion(handRotation({...arm,rotation:undefined},side));
  f.addScaledVector(axis,-f.dot(axis)).normalize();
  const source=new Matrix4().makeBasis(binding.across,binding.forward,binding.across.clone().cross(binding.forward));
  const target=new Matrix4().makeBasis(axis,f,axis.clone().cross(f));
  return new Quaternion().setFromRotationMatrix(target.multiply(source.transpose()));
}
export function gripPosition(arm: LimbPose, side: HandSide): Vector3 {
  return arm.end.clone().add(handBinding[side].offset.clone().applyQuaternion(handRotation(arm,side)));
}

/** Twist about the forearm's long axis, preserving the anatomical wrist alignment.
 * Zero is palms-inward; positive angles supinate, negative angles pronate.
 * The frame follows the arm, so palms-up becomes palms-toward-torso as a curl rises.
 */
export function forearmGripTwist(arm:LimbPose,side:HandSide,supinationDegrees:number):number {
  if(!Number.isFinite(supinationDegrees)||Math.abs(supinationDegrees)>90)throw new RangeError('Forearm rotation must be between -90 and 90 degrees.');
  const binding=handBinding[side],axis=arm.end.clone().sub(arm.joint).normalize();
  const swing=new Quaternion().setFromUnitVectors(binding.direction,axis);
  const current=binding.normal.clone().applyQuaternion(swing);current.addScaledVector(axis,-current.dot(axis)).normalize();
  const sign=side==='left'?-1:1;
  const target=new Vector3(-sign,0,0);target.addScaledVector(axis,-target.dot(axis));
  if(target.lengthSq()<1e-8)throw new Error('The forearm is parallel to the inward grip reference; author a distinct palm frame for this pose.');
  target.normalize();
  // Keep the neutral turn and authored supination separate: interpolating a
  // wrapped ±pi angle would flip the intermediate twist controls at the branch.
  const neutral=Math.atan2(axis.dot(current.clone().cross(target)),current.dot(target));
  return neutral-sign*supinationDegrees*Math.PI/180;
}
export function forearmGripRotation(arm:LimbPose,side:HandSide,supinationDegrees:number):Quaternion {
  const axis=arm.end.clone().sub(arm.joint).normalize();
  const swing=new Quaternion().setFromUnitVectors(handBinding[side].direction,axis);
  return new Quaternion().setFromAxisAngle(axis,forearmGripTwist(arm,side,supinationDegrees)).multiply(swing);
}
