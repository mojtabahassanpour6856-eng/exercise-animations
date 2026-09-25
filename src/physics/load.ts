import { Quaternion, Vector3 } from 'three';
import type { Exercise, Pose } from '../engine/types';
import { handBinding } from '../character/proportions';

import { handRotation, gripPosition } from '../character/grip';

import { dumbbellDimensions } from '../engine/equipment-dimensions';

export const GRAVITY = 9.81;
export const BODY_MASS_KG = 80;
export interface LoadSettings { loadKg?: number; bodyMassKg?: number }
export interface MassPoint { id: string; mass: number; position: Vector3 }
export function defaultLoadKg(exercise: Exercise): number {
  return exercise.motion === 'back-squat' ? 60 : exercise.equipment.includes('barbell') ? 40 : exercise.motion === 'goblet-squat' ? 16 : exercise.motion === 'lateral-raise' ? 5 : 8;
}
export function resolveLoad(exercise: Exercise, settings: LoadSettings = {}) {
  const loadKg = settings.loadKg ?? defaultLoadKg(exercise), bodyMassKg = settings.bodyMassKg ?? BODY_MASS_KG;
  if (!Number.isFinite(loadKg) || loadKg < 0 || loadKg > 200) throw new RangeError('Equipment mass must be between 0 and 200 kg.');
  if (!Number.isFinite(bodyMassKg) || bodyMassKg < 30 || bodyMassKg > 200) throw new RangeError('Body mass must be between 30 and 200 kg.');
  return { loadKg, bodyMassKg };
}
/** Same wrist-to-grip transform used by the rendered hand. */
export function palmPosition(pose: Pose, side: 'left' | 'right'): Vector3 {
  return gripPosition(side === 'left' ? pose.leftArm : pose.rightArm,side);
}
export function equipmentMassPoints(exercise: Exercise, pose: Pose, settings: LoadSettings = {}): MassPoint[] {
  const { loadKg } = resolveLoad(exercise, settings);
  if (exercise.equipment.includes('barbell')) return [{ id: 'barbell', mass: loadKg, position: pose.bar!.clone() }];
  if (!exercise.equipment.includes('dumbbells')) return [];
  if (exercise.motion === 'goblet-squat') return [{ id: 'goblet-dumbbell', mass: loadKg, position: palmPosition(pose, 'left').add(palmPosition(pose, 'right')).multiplyScalar(.5) }];
  return ['left', 'right'].map(side => ({ id: side + '-dumbbell', mass: loadKg, position: palmPosition(pose, side as 'left' | 'right') }));
}
/** Reduced segment model: explicit engineering mass fractions, summing to one. */
export function bodyMassPoints(pose: Pose, mass = BODY_MASS_KG): MassPoint[] {
  const up = new Vector3(0,1,0).applyAxisAngle(new Vector3(1,0,0),pose.torsoTilt);
  const points: MassPoint[] = [
    { id:'pelvis', mass:mass*.10, position:pose.hip.clone() },
    { id:'torso', mass:mass*.32, position:pose.hip.clone().addScaledVector(up,.29) },
    { id:'head', mass:mass*.08, position:pose.hip.clone().addScaledVector(up,.70) },
  ];
  for (const side of ['left','right'] as const) {
    const arm=side==='left'?pose.leftArm:pose.rightArm,leg=side==='left'?pose.leftLeg:pose.rightLeg;
    for (const [name,fraction,a,b] of [
      ['upper-arm',.03,arm.start,arm.joint],['forearm',.02,arm.joint,arm.end],
      ['thigh',.14,leg.start,leg.joint],['shin',.04,leg.joint,leg.end],
    ] as [string,number,Vector3,Vector3][]) {
      // Two masses represent each segment's translation and rotational inertia.
      for(const [index,t] of [.2113248654,.7886751346].entries())points.push({id:side+'-'+name+'-'+index,mass:mass*fraction/2,position:a.clone().lerp(b,t)});
    }
    points.push({id:side+'-hand',mass:mass*.01,position:palmPosition(pose,side)});
    points.push({id:side+'-foot',mass:mass*.01,position:leg.end.clone().add(new Vector3(0,-.055,.045).applyQuaternion(leg.rotation ?? new Quaternion()))});
  }
  return points;
}
export function systemMassPoints(exercise: Exercise, pose: Pose, settings: LoadSettings = {}): MassPoint[] {
  const { bodyMassKg } = resolveLoad(exercise,settings);
  const equipment=equipmentMassPoints(exercise,pose,settings).flatMap(point=>{
    if(point.id==='barbell')return [point]; // The bar keeps a fixed horizontal orientation.
    let axis=new Vector3(0,1,0);
    if(exercise.motion!=='goblet-squat'){
      const side=point.id.startsWith('left')?'left':'right',arm=side==='left'?pose.leftArm:pose.rightArm,binding=handBinding[side];
      const rotation=handRotation(arm,side);
      axis=binding.across.clone().applyQuaternion(rotation);
    }
    return [-1,1].map(sign=>({id:point.id+'-head-'+sign,mass:point.mass/2,position:point.position.clone().addScaledVector(axis,sign*dumbbellDimensions.headOffset)}));
  });
  return [...bodyMassPoints(pose,bodyMassKg),...equipment];
}
export function centerOfMass(points: MassPoint[]): Vector3 {
  const mass=points.reduce((sum,p)=>sum+p.mass,0);
  return points.reduce((sum,p)=>sum.addScaledVector(p.position,p.mass),new Vector3()).divideScalar(mass);
}
