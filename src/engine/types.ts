import type { Vector3, Quaternion } from 'three';

import type { Muscle } from '../highlighting/groups';
export { muscleNames } from '../highlighting/groups';
export type { Muscle } from '../highlighting/groups';
export type Equipment = 'dumbbells' | 'barbell' | 'rack' | 'incline-bench' | 'flat-bench';
export type View = 'three-quarter' | 'front' | 'side' | 'back';
export type Background = 'studio' | 'white' | 'transparent';
/** Exercise technique, independent of how tightly the fingers close. */
export type GripTechnique = 'supinated' | 'supinating' | 'neutral' | 'pronated' | 'double-overhand' | 'stacked';
export type Motion = 'incline-curl' | 'curl' | 'lateral-raise' | 'shoulder-press' | 'goblet-squat' | 'back-squat' | 'rdl' | 'row' | (string & {});

export interface Exercise {
  id: string;
  name: string;
  category: 'Arms' | 'Shoulders' | 'Legs' | 'Back';
  equipment: Equipment[];
  primary: Muscle[];
  secondary: Muscle[];
  description: string;
  cues: [string, string, string];
  motion: Motion;
  grip: GripTechnique;
  duration: number;
}

export interface AnimationRecipe {
  version: 1;
  exerciseId: string;
  duration: number;
  range: number;
  view: View;
  background: Background;
  highlights: boolean;
  primaryMuscles: Muscle[];
  timing?: 'controlled' | 'original';
  /** Kilograms per dumbbell, or total barbell mass. */
  loadKg?: number;
  /** Pinned to the exercise variation; omitted in legacy recipes. */
  grip?: GripTechnique;
}

export interface LimbPose { start: Vector3; joint: Vector3; end: Vector3; rotation?: Quaternion; forearmRotation?: Quaternion; forearmSwing?: Quaternion; forearmTwist?: number }
export interface Pose {
  hip: Vector3;
  torsoTilt: number;
  leftArm: LimbPose;
  rightArm: LimbPose;
  leftLeg: LimbPose;
  rightLeg: LimbPose;
  bar?: Vector3;
}
