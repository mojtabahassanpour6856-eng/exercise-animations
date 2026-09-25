/** Public rendering API. Import this module without mounting the studio UI. */
export { ExerciseScene } from './scene';
export { samplePose, solveLimb, repetition, anatomy, registerMotion } from './motion';
export type { MotionSampler } from './motion';
export { exportGif, exportPng } from './export';
export { defaultRecipe, parseRecipe } from './recipe';
export { exercises, getExercise } from '../data/exercises';
export { muscleNames } from './types';
export type { AnimationRecipe, Exercise, Pose, Muscle, Motion, Equipment, View, Background } from './types';

export { movementProgress, motionTelemetry, tempoFor, coordinatedProgress } from './timing';
export type { MotionSettings, TimingProfile } from './timing';
export { AnatomicalHuman } from '../character/human';
export { createHighlightedForm, renderHighlightedForm, muscleGroups, muscleDetails, normalizeMuscles, highlightMetadata } from '../highlighting';
export type { HighlightedFormOptions, HighlightRenderOptions, HighlightView, HighlightBackground } from '../highlighting';
export { auditBodyEquipment, EquipmentIntersectionError } from '../contact/audit';
export type { BodyContact } from '../contact/audit';

export { analyzeMotion, groundReaction, supportPolygon, BalanceError } from '../physics/dynamics';
export { defaultLoadKg, centerOfMass, equipmentMassPoints, bodyMassPoints } from '../physics/load';
export type { Dynamics, MovingLoad } from '../physics/dynamics';
export type { LoadSettings, MassPoint } from '../physics/load';

export { auditGrips, GripContactError } from '../contact/grip';
export type { GripContact } from '../contact/grip';
export { alignHand, handRotation, gripPosition } from '../character/grip';

export { forearmGripRotation } from '../character/grip';
export { gripTechniques, gripSupination, validateGripTechnique } from './grip-technique';
export type { GripTechnique } from './types';
