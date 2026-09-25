import { getExercise } from '../data/exercises';
import { defaultLoadKg, resolveLoad } from '../physics/load';
import { muscleNames, type AnimationRecipe, type Exercise } from './types';

import { validateGripTechnique } from './grip-technique';

export function defaultRecipe(exercise: Exercise): AnimationRecipe {
  validateGripTechnique(exercise);
  return { version: 1, grip:exercise.grip, loadKg: defaultLoadKg(exercise), exerciseId: exercise.id, duration: exercise.duration, range: 1, view: ['rdl','row'].includes(exercise.motion) ? 'back' : 'three-quarter', background: 'studio', highlights: true, primaryMuscles: [...exercise.primary], timing: 'controlled' };
}

export function parseRecipe(value: unknown): AnimationRecipe {
  if (!value || typeof value !== 'object') throw new Error('Choose a Form animation recipe JSON file.');
  const r = value as Record<string, unknown>;
  if (r.version !== 1) throw new Error('This recipe version is not supported.');
  if (typeof r.exerciseId !== 'string') throw new Error('The recipe needs an exerciseId.');
  const exercise=getExercise(r.exerciseId);
  validateGripTechnique(exercise,r.grip as AnimationRecipe['grip']);
  if(r.loadKg!==undefined&&typeof r.loadKg!=='number')throw new Error('Equipment mass must be a number in kilograms.');
  const {loadKg}=resolveLoad(exercise,{loadKg:r.loadKg as number|undefined});
  if (typeof r.duration !== 'number' || !Number.isFinite(r.duration) || r.duration < 2 || r.duration > 8) throw new Error('Duration must be between 2 and 8 seconds.');
  if (typeof r.range !== 'number' || !Number.isFinite(r.range) || r.range < 0.5 || r.range > 1) throw new Error('Range must be between 0.5 and 1.');
  if (!['three-quarter', 'front', 'side', 'back'].includes(String(r.view))) throw new Error('Unknown camera view.');
  if (!['studio', 'white', 'transparent'].includes(String(r.background))) throw new Error('Unknown background.');
  if (typeof r.highlights !== 'boolean') throw new Error('Highlights must be true or false.');
  if (!Array.isArray(r.primaryMuscles) || !r.primaryMuscles.every(m => typeof m === 'string' && Object.hasOwn(muscleNames, m))) throw new Error('The recipe contains an unknown muscle.');
  if (r.timing !== undefined && r.timing !== 'controlled' && r.timing !== 'original') throw new Error('Unknown timing profile.');
  return { version: 1, grip:exercise.grip, loadKg, timing: (r.timing ?? 'controlled') as AnimationRecipe['timing'], exerciseId: r.exerciseId, duration: r.duration, range: r.range, view: r.view as AnimationRecipe['view'], background: r.background as AnimationRecipe['background'], highlights: r.highlights, primaryMuscles: [...new Set(r.primaryMuscles)] as AnimationRecipe['primaryMuscles'] };
}
