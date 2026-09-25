/** Standalone highlighting API. No exercise selection or studio DOM is required. */
export { createHighlightedForm, renderHighlightedForm } from './form';
export type { HighlightedFormOptions, HighlightRenderOptions, HighlightView, HighlightBackground } from './form';
export { muscleNames, muscleGroups, muscleDetails, normalizeMuscles } from './groups';
export type { Muscle } from './groups';
export { highlightMetadata } from './atlas';
export { highlightRecipe, parseHighlightRecipe } from './recipe';
export type { HighlightRecipe } from './recipe';
