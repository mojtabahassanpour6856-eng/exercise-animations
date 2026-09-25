import { Vector3 } from 'three';
import { rest,characterAnatomy as a } from './proportions';
import { solveLimb } from '../engine/motion';
import type { Pose } from '../engine/types';
export type ReviewPose='neutral'|'rest'|'elbow'|'overhead'|'squat';
export function reviewPose(kind:ReviewPose):Pose {
  const limb=(list:Vector3[])=>({start:list[0].clone(),joint:list[1].clone(),end:list[2].clone()});
  const pose:Pose={hip:rest.hip.clone(),torsoTilt:0,leftArm:limb(rest.leftArm),rightArm:limb(rest.rightArm),leftLeg:limb(rest.leftLeg),rightLeg:limb(rest.rightLeg)};
  if(kind==='rest')return pose;
  if(kind==='squat'){pose.hip.set(0,.60,-.24);pose.torsoTilt=.36;}
  for(const side of [-1,1]) {
    const key=side<0?'left':'right';
    const shoulder=(side<0?rest.leftArm[0]:rest.rightArm[0]).clone().sub(rest.hip).applyAxisAngle(new Vector3(1,0,0),pose.torsoTilt).add(pose.hip);
    const upper=new Vector3(side*.08,-.996,0).normalize();
    let lower=new Vector3(side*.025,-.999,.025).normalize();
    if(kind==='elbow')lower.set(side*.02,.55,.835).normalize();
    if(kind==='overhead'){upper.set(side*.36,.91,.11).normalize();lower.set(side*.08,.996,0).normalize();}
    const joint=shoulder.clone().addScaledVector(upper,a.upperArm);
    pose[key+'Arm' as 'leftArm'|'rightArm']={start:shoulder,joint,end:joint.clone().addScaledVector(lower,a.forearm)};
    if(kind==='squat') {
      const start=pose.hip.clone().add(new Vector3(side*a.hipWidth,0,0));
      const ankle=(side<0?rest.leftLeg[2]:rest.rightLeg[2]).clone();
      pose[key+'Leg' as 'leftLeg'|'rightLeg']=solveLimb(start,ankle,a.thigh,a.shin,new Vector3(side*.1,0,1));
    }
  }
  return pose;
}
