import { normalizeMuscles, type Muscle } from './groups';
import atlas from './generated/atlas.json';
import type { ReviewPose } from '../character/review-poses';
import type { HighlightView, HighlightBackground } from './form';
export interface HighlightRecipe {
  version: 1; muscles: Muscle[]; pose: ReviewPose; view: HighlightView; background: HighlightBackground;
  characterSha256: string; atlasSha256: string;
}
export function highlightRecipe(muscles: readonly Muscle[]): HighlightRecipe {
  return {version:1,muscles:normalizeMuscles(muscles),pose:'neutral',view:'front',background:'transparent',characterSha256:atlas.characterSha256,atlasSha256:atlas.sha256};
}
export function parseHighlightRecipe(value: unknown): HighlightRecipe {
  if(!value || typeof value!=='object')throw new TypeError('Choose a highlighted-form recipe JSON file.');
  const recipe=value as Record<string,unknown>;
  if(recipe.version!==1)throw new TypeError('This highlighted-form recipe version is not supported.');
  const muscles=normalizeMuscles(recipe.muscles);
  if(typeof recipe.pose!=='string' || !['neutral','rest','elbow','overhead','squat'].includes(recipe.pose))throw new TypeError('Unknown review pose.');
  if(typeof recipe.view!=='string' || !['front','back','three-quarter','side'].includes(recipe.view))throw new TypeError('Unknown highlighted-form view.');
  if(typeof recipe.background!=='string' || !['studio','white','transparent'].includes(recipe.background))throw new TypeError('Unknown highlighted-form background.');
  if(recipe.characterSha256!==atlas.characterSha256 || recipe.atlasSha256!==atlas.sha256)throw new TypeError('This recipe uses a different figure or muscle atlas. Recreate it with the current assets.');
  return {...highlightRecipe(muscles),pose:recipe.pose as ReviewPose,view:recipe.view as HighlightView,background:recipe.background as HighlightBackground};
}
