# Grip technique and exercise identity

Closing the fingers around a handle and orienting the forearm are separate constraints. A closed hand can still depict the wrong exercise if its palm faces the wrong direction. Each `Exercise` therefore declares `grip` alongside its motion, name, cues, and muscle targets.

| Technique | Meaning | Current use |
| --- | --- | --- |
| `supinated` | Underhand, with a small inward cant | Incline dumbbell curl |
| `supinating` | Starts neutral and turns underhand during the lift | Standing dumbbell curl |
| `neutral` | Palms toward each other in the arm's moving frame | Dumbbell row and lateral raise |
| `pronated` | Overhand | Dumbbell shoulder press; also available when authoring reverse curls |
| `double-overhand` | Both palms constrained to the bar's overhand grip | Romanian deadlift and back squat |
| `stacked` | Two separated grips around one vertical handle | Goblet squat |

Palm direction is relative to the moving forearm, not fixed in world space. During an underhand curl, the palm faces forward near extension, upward around the middle of the lift, and toward the torso near the shoulder. A neutral hammer grip stays inward. A pronated reverse curl instead presents the back of the hand upward around mid-lift. These distinctions follow the [ACE seated curl guidance](https://www.acefitness.org/resources/everyone/exercise-library/44/seated-biceps-curl/), [hammer curl guidance](https://www.acefitness.org/resources/everyone/exercise-library/10/hammer-curl/), and [reverse curl guidance](https://www.acefitness.org/resources/everyone/exercise-library/310/reverse-bicep-curl/).

## Rendering

`forearmGripRotation(arm, side, degrees)` rotates around the elbow-to-wrist axis and retains the rest hand's wrist alignment. Four intermediate twist controls per forearm distribute the turn from the elbow to the wrist, where the final control matches the hand. This avoids concentrating the whole turn at either joint. The runtime adds these eight controls without changing source vertex positions or the highlighting atlas. The fitted fingers, dumbbell handle, and load mass points all follow this same hand transform.

The authored underhand and overhand settings use ±80° from neutral, leaving a 10° inward cant. These angles are rendering choices for this figure. The standing curl turns from 0° to 80° before the forearm reaches horizontal, then reverses on lowering. `coordinatedProgress(progress, .56)` starts the turn with the already eased elbow movement and settles with zero first and second derivatives at completion. This avoids concentrating two ease-in curves into a short, fast twist. The shared motor supplies smooth starts and loop transitions. The incline curl holds its 80° underhand orientation throughout.

```ts
import { getExercise, samplePose, defaultRecipe } from './src/engine';

const exercise = getExercise('standing-dumbbell-curl');
console.log(exercise.grip); // 'supinating'
const pose = samplePose(exercise, 0.25);
const recipe = defaultRecipe(exercise); // Includes the exercise's grip.
```

New exercise variations must supply their own identity, grip, cues, and explicitly reviewed muscle selections. Grip orientation alone does not calculate muscle activation. The existing catalog contains eight exercises; hammer and reverse curls are supported orientation primitives, not additional catalog entries or newly authored muscle maps. The current surface atlas does not separately identify the brachialis or brachioradialis.

## Recipes and acceptance

Recipes pin `grip` to their `exerciseId`. Old recipes without this field adopt the declared exercise technique. An imported recipe attempting to replace a standard curl's grip with a reverse grip fails before changing the scene. To publish another exercise, define and validate it as a separate variation instead of silently changing an existing exercise's grip and retaining its muscle labels.

Tests check anatomical palm directions, matching forearm and hand rotations, seamless loops, distinct neutral/underhand/overhand outcomes, recipe compatibility, and mismatched-grip rejection. The full mesh sweep additionally checks handle contact and equipment clearance throughout each exercise. Contact and balance validation remain active in previews, PNGs, and GIFs.
