import type { Exercise } from '../engine/types';

export const exercises: Exercise[] = [
  {
    id: 'incline-dumbbell-curl', name: 'Incline dumbbell curl', category: 'Arms',
    equipment: ['dumbbells', 'incline-bench'], primary: ['biceps'], secondary: [],
    description: 'A seated curl with the arms hanging behind the torso. The inclined bench keeps the upper body supported throughout the movement.',
    cues: ['Keep upper arms still and use an underhand grip.', 'Curl with palms turning toward the shoulders.', 'Lower slowly to the starting position.'],
    motion: 'incline-curl', grip: 'supinated', duration: 4,
  },
  {
    id: 'standing-dumbbell-curl', name: 'Standing dumbbell curl', category: 'Arms',
    equipment: ['dumbbells'], primary: ['biceps'], secondary: [],
    description: 'A standing curl that begins with palms inward and smoothly turns underhand as the weights rise toward the torso.',
    cues: ['Stand tall with elbows near the ribs.', 'Turn palms upward as you curl toward the shoulders.', 'Return to the starting position.'],
    motion: 'curl', grip: 'supinating', duration: 4,
  },
  {
    id: 'dumbbell-lateral-raise', name: 'Dumbbell lateral raise', category: 'Shoulders',
    equipment: ['dumbbells'], primary: ['deltoids'], secondary: [],
    description: 'Raise the dumbbells out to the sides with a soft bend in the elbows.',
    cues: ['Begin with the weights by the sides.', 'Lift the arms to shoulder height.', 'Lower with control.'],
    motion: 'lateral-raise', grip: 'neutral', duration: 4,
  },
  {
    id: 'dumbbell-shoulder-press', name: 'Dumbbell shoulder press', category: 'Shoulders',
    equipment: ['dumbbells'], primary: ['deltoids', 'triceps'], secondary: ['abs'],
    description: 'Press a pair of dumbbells from shoulder level to overhead, then return along the same path.',
    cues: ['Start with palms forward and wrists above elbows.', 'Press the weights overhead.', 'Return both weights to shoulder level.'],
    motion: 'shoulder-press', grip: 'pronated', duration: 4,
  },
  {
    id: 'goblet-squat', name: 'Goblet squat', category: 'Legs',
    equipment: ['dumbbells'], primary: ['quads', 'glutes'], secondary: ['abs'],
    description: 'A squat holding one dumbbell close to the chest, with the feet planted throughout the repetition.',
    cues: ['Hold one dumbbell at chest height.', 'Bend at the hips and knees.', 'Stand back up with the feet planted.'],
    motion: 'goblet-squat', grip: 'stacked', duration: 4.8,
  },
  {
    id: 'barbell-back-squat', name: 'Barbell back squat', category: 'Legs',
    equipment: ['barbell', 'rack'], primary: ['quads', 'glutes'], secondary: ['abs'],
    description: 'A loaded squat with the bar resting across the upper back. The rack provides a consistent equipment reference.',
    cues: ['Support the bar across the upper back.', 'Sit down between the hips.', 'Extend the hips and knees together.'],
    motion: 'back-squat', grip: 'double-overhand', duration: 4.8,
  },
  {
    id: 'romanian-deadlift', name: 'Romanian deadlift', category: 'Legs',
    equipment: ['barbell'], primary: ['hamstrings', 'glutes'], secondary: ['back'],
    description: 'A barbell hip hinge with softly bent knees and a steady back angle through the torso.',
    cues: ['Use an overhand grip and keep the bar near the legs.', 'Move the hips back as the torso tips.', 'Bring the hips forward to stand.'],
    motion: 'rdl', grip: 'double-overhand', duration: 4.8,
  },
  {
    id: 'bent-over-dumbbell-row', name: 'Bent-over dumbbell row', category: 'Back',
    equipment: ['dumbbells'], primary: ['lats', 'back'], secondary: ['biceps'],
    description: 'Pull both dumbbells toward the hips while maintaining a fixed hip hinge.',
    cues: ['Hinge forward and keep the torso steady.', 'Keep palms facing each other as the elbows pull back.', 'Lower until the arms are extended.'],
    motion: 'row', grip: 'neutral', duration: 4,
  },
  {
    id: 'supine-dumbbell-triceps-extension', name: 'Supine dumbbell triceps extension', category: 'Arms',
    equipment: ['dumbbells', 'flat-bench'], primary: ['triceps'], secondary: ['deltoids'],
    description: 'A lying dumbbell triceps extension with the upper arms held steady while the elbows bend and extend.',
    cues: ['Lie face-up with your head and back supported by the flat bench.', 'Keep the upper arms steady and lower the dumbbells under control toward the forehead.', 'Extend the elbows to return the dumbbells above the shoulders.'],
    motion: 'supine-triceps-extension', grip: 'neutral', duration: 4,
  },
];

export function getExercise(id: string): Exercise {
  const exercise = exercises.find(exercise => exercise.id === id);
  if (!exercise) throw new Error(`Unknown exercise: ${id}`);
  return exercise;
}
