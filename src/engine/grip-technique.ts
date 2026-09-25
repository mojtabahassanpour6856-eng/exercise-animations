import type { Exercise, GripTechnique } from './types';
import { coordinatedProgress } from './timing';

export const gripTechniques = {
  supinated: { label: 'Underhand grip', supinationDegrees: 80 },
  supinating: { label: 'Rotating underhand grip', supinationDegrees: 80 },
  neutral: { label: 'Neutral grip', supinationDegrees: 0 },
  pronated: { label: 'Overhand grip', supinationDegrees: -80 },
  'double-overhand': { label: 'Double overhand grip' },
  stacked: { label: 'Two-hand stacked grip' },
} as const;

/** Refuse ambiguous technique instead of falling back to the bind-pose wrist. */
export function validateGripTechnique(exercise: Exercise, recipeGrip?: GripTechnique) {
  if(!Object.hasOwn(gripTechniques,exercise.grip))throw new Error('Each exercise must declare a known grip technique.');
  if(recipeGrip!==undefined&&recipeGrip!==exercise.grip)throw new Error('The recipe grip does not match this exercise. Choose a separately defined variation with its own muscle targets.');
  const required=exercise.motion==='goblet-squat'?'stacked':['rdl','back-squat'].includes(exercise.motion)?'double-overhand':undefined;
  if(required&&exercise.grip!==required)throw new Error(`${exercise.motion} requires the ${required} grip.`);
  if(['curl','incline-curl','row','lateral-raise','shoulder-press'].includes(exercise.motion)&&!('supinationDegrees' in gripTechniques[exercise.grip]))throw new Error('This dumbbell motion requires a supinated, neutral, or pronated grip.');
}

/** Complete the turn before the forearm reaches horizontal; reverse it on lowering. */
export function gripSupination(technique:GripTechnique,progress:number):number {
  const profile=gripTechniques[technique];
  if(!('supinationDegrees' in profile))throw new Error('A supported shaft grip has no free forearm rotation.');
  if(technique!=='supinating')return profile.supinationDegrees;
  return profile.supinationDegrees*coordinatedProgress(progress,.56);
}
