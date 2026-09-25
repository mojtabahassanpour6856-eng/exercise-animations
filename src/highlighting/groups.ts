/** Stable public muscle IDs. Display labels preserve animation-recipe compatibility. */
export const muscleNames = {
  biceps: 'Biceps', triceps: 'Triceps', deltoids: 'Shoulders',
  chest: 'Chest', back: 'Upper back', lats: 'Lats', abs: 'Core',
  glutes: 'Glutes', quads: 'Quadriceps', hamstrings: 'Hamstrings', calves: 'Calves',
} as const;
export type Muscle = keyof typeof muscleNames;
export const muscleGroups = Object.freeze(Object.keys(muscleNames) as Muscle[]);
export const muscleDetails: Record<Muscle, { anatomy: string; view: 'front' | 'back' | 'both'; description: string }> = {
  biceps: { anatomy: 'Biceps brachii', view: 'front', description: 'Front of the upper arms, between the shoulder cap and elbow.' },
  triceps: { anatomy: 'Triceps brachii', view: 'back', description: 'Back of the upper arms, stopping before the elbow.' },
  deltoids: { anatomy: 'Deltoids', view: 'both', description: 'Shoulder caps, wrapping from the front to the back.' },
  chest: { anatomy: 'Pectoralis major', view: 'front', description: 'The paired chest surfaces, with a narrow separation at the sternum.' },
  back: { anatomy: 'Trapezius region', view: 'back', description: 'The central upper back. Deep rhomboids are not drawn separately.' },
  lats: { anatomy: 'Latissimus dorsi', view: 'back', description: 'Broad outer back surfaces tapering toward the lower back.' },
  abs: { anatomy: 'Rectus abdominis region', view: 'front', description: 'The front abdominal surface; this label does not include every deep core muscle.' },
  glutes: { anatomy: 'Gluteal region', view: 'back', description: 'Buttock surfaces. Orange remains visible over the shorts material.' },
  quads: { anatomy: 'Quadriceps group', view: 'front', description: 'Front and outer thigh surfaces, ending above the kneecaps.' },
  hamstrings: { anatomy: 'Hamstring group', view: 'back', description: 'Back of the thighs, between the gluteal fold and knees.' },
  calves: { anatomy: 'Gastrocnemius / soleus region', view: 'back', description: 'Back of the lower legs, tapering before the ankles.' },
};

/** Validate before mutating a figure; canonical order makes requests reproducible. */
export function normalizeMuscles(value: unknown): Muscle[] {
  if (!Array.isArray(value)) throw new TypeError('Highlighted muscle groups must be an array.');
  for (const item of value) {
    if (typeof item !== 'string' || !Object.hasOwn(muscleNames, item)) {
      throw new TypeError(`Unknown muscle group: ${String(item)}. Use: ${muscleGroups.join(', ')}.`);
    }
  }
  const selected = new Set(value);
  return muscleGroups.filter(id => selected.has(id));
}
