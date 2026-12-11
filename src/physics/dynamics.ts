import { Vector3 } from 'three';
import type { Exercise, Pose } from '../engine/types';
import { samplePose, anatomy } from '../engine/motion';
import type { MotionSettings } from '../engine/timing';
import { GRAVITY, centerOfMass, equipmentMassPoints, systemMassPoints, type MassPoint } from './load';

export interface SupportPoint { x: number; z: number }
export interface MovingLoad { id: string; mass: number; position: Vector3; velocity: Vector3; acceleration: Vector3; force: Vector3; power: number }
export interface Dynamics {
  centerOfMass: Vector3;
  centerOfPressure: Vector3;
  groundForce: Vector3;
  support: SupportPoint[];
  margin: number;
  frictionRatio: number;
  loads: MovingLoad[];
  supported: boolean;
  supportType: 'feet' | 'feet-and-bench' | 'bench';
}
const cross=(a:SupportPoint,b:SupportPoint,c:SupportPoint)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
export function convexHull(points: SupportPoint[]): SupportPoint[] {
  const sorted=points.slice().sort((a,b)=>a.x-b.x||a.z-b.z),lower:SupportPoint[]=[],upper:SupportPoint[]=[];
  for(const p of sorted){while(lower.length>=2&&cross(lower.at(-2)!,lower.at(-1)!,p)<=0)lower.pop();lower.push(p);}
  for(const p of sorted.slice().reverse()){while(upper.length>=2&&cross(upper.at(-2)!,upper.at(-1)!,p)<=0)upper.pop();upper.push(p);}
  return [...lower.slice(0,-1),...upper.slice(0,-1)];
}
export function supportPolygon(exercise: Exercise, pose: Pose): SupportPoint[] {
  const points:SupportPoint[]=[];
  // Supine poses are supported by the bench only; their feet must not enlarge the stance.
  if(!exercise.equipment.includes('flat-bench'))for(const leg of [pose.leftLeg,pose.rightLeg])for(const dx of [-.042,.042])for(const dz of [-.052,.18]){
    const offset=new Vector3(dx,0,dz);if(leg.rotation)offset.applyQuaternion(leg.rotation);
    points.push({x:leg.end.x+offset.x,z:leg.end.z+offset.z});
  }
  if(exercise.equipment.includes('incline-bench'))for(const x of [-.30,.30])for(const z of [-.47,.32])points.push({x,z});
  if(exercise.equipment.includes('flat-bench'))for(const x of [-.24,.24])for(const z of [-.835,.115])points.push({x,z});
  return convexHull(points);
}
export function supportMargin(point: Vector3, polygon: SupportPoint[]): number {
  return Math.min(...polygon.map((a,i)=>{const b=polygon[(i+1)%polygon.length];return cross(a,b,{x:point.x,z:point.z})/Math.hypot(b.x-a.x,b.z-a.z);}));
}
/** Newton–Euler inverse dynamics of the reduced mass model. SI units throughout. */
export function groundReaction(before:MassPoint[],current:MassPoint[],after:MassPoint[],dt:number) {
  const force=new Vector3(),moment=new Vector3();
  for(let i=0;i<current.length;i++){
    const p=current[i],a=after[i].position.clone().add(before[i].position).addScaledVector(p.position,-2).divideScalar(dt*dt);
    const required=a.add(new Vector3(0,GRAVITY,0)).multiplyScalar(p.mass);
    force.add(required);moment.add(p.position.clone().cross(required));
  }
  return {force,centerOfPressure:new Vector3(moment.z/force.y,0,-moment.x/force.y)};
}
export function analyzeMotion(exercise:Exercise,phase:number,range=1,settings:MotionSettings={},pose?:Pose):Dynamics {
  const duration=settings.duration??exercise.duration,dt=.01,h=dt/duration;
  const currentPose=pose??samplePose(exercise,phase,range,settings),before=samplePose(exercise,phase-h,range,settings),after=samplePose(exercise,phase+h,range,settings);
  const points=[before,currentPose,after].map(p=>systemMassPoints(exercise,p,settings));
  const seated=exercise.equipment.includes('incline-bench'),supine=exercise.equipment.includes('flat-bench');
  if(seated)for(const list of points)list.push({id:'bench',mass:20,position:new Vector3(0,.35,-.08)});
  const reaction=groundReaction(points[0],points[1],points[2],dt),support=supportPolygon(exercise,currentPose);
  const margin=supportMargin(reaction.centerOfPressure,support),frictionRatio=Math.hypot(reaction.force.x,reaction.force.z)/reaction.force.y;
  const loadPoints=[before,currentPose,after].map(p=>equipmentMassPoints(exercise,p,settings));
  const loads=loadPoints[1].map((p,i)=>{
    const velocity=loadPoints[2][i].position.clone().sub(loadPoints[0][i].position).divideScalar(2*dt);
    const acceleration=loadPoints[2][i].position.clone().add(loadPoints[0][i].position).addScaledVector(p.position,-2).divideScalar(dt*dt);
    const force=acceleration.clone().add(new Vector3(0,GRAVITY,0)).multiplyScalar(p.mass);
    return {...p,velocity,acceleration,force,power:force.dot(velocity)};
  });
  const planted=(["leftLeg","rightLeg"] as const).every(key=>Math.abs(currentPose[key].end.y-anatomy.ankleHeight)<.002&&before[key].end.distanceTo(after[key].end)/(2*dt)<.002);
  return {centerOfMass:centerOfMass(points[1]),centerOfPressure:reaction.centerOfPressure,groundForce:reaction.force,support,margin,frictionRatio,loads,supported:(supine||planted)&&Number.isFinite(margin)&&margin>=.005&&reaction.force.y>0&&frictionRatio<=.7,supportType:supine?'bench':seated?'feet-and-bench':'feet'};
}
export class BalanceError extends Error {
  constructor(readonly dynamics:Dynamics,readonly exerciseId:string,readonly phase:number){
    super('This load and tempo require support outside the stance. Slow the repetition or reduce the weight.');this.name='BalanceError';
  }
}
