# Load-aware motion and balance

The motion engine now couples a prescribed exercise trajectory to a reduced physical model of the body and equipment. Weight is a position and mass in world space, rather than a visual object that simply inherits a hand's unconstrained path.

## What the solver does

1. Resolve the simulated load and the figure's body mass (80 kg by default).
2. Define the exercise's spatial constraints. The Romanian deadlift uses a vertical bar track with straight arms; the back squat calibrates a vertical track from an upright, balanced lockout for the requested load while its upper-back contact remains attached.
3. Solve the hips/torso around that track with fixed limb lengths and planted feet. When heavier deadlift loads move the hips farther back, a smooth reach constraint lowers them enough to retain planted feet. A bounded balance solve keeps the combined body/load center of mass over the stance. Other standing exercises counterbalance the changing load position with small hip adjustments. The incline curl retains bench support.
4. Sample neighboring poses 10 ms apart in physical time. Calculate velocity, acceleration, load force, power, and the ground reaction required by gravity and inertia.
5. Check that the pressure point lies inside the ground-support polygon with a 5 mm margin, that the ground is pushing upward, and that horizontal force stays within the modeled friction limit. Feet must remain planted.
6. Apply the existing deformed-skin collision checks. Draw or export only when both contact and balance are valid.

The deterministic sampling supports scrubbing and independent frame exports without a warm-up simulation or accumulating drift. Timing controls remain available. A faster repetition changes acceleration and the required support forces, even when its spatial path is unchanged.

## Units and mass model

All positions are meters, time is seconds, mass is kilograms, and gravity is 9.81 m/s². `loadKg` means one dumbbell's mass for paired exercises, the single goblet dumbbell's mass, or total barbell mass. Default examples use 5 kg per lateral-raise dumbbell, 8 kg per other paired dumbbell, 16 kg for the goblet squat, 40 kg for the Romanian deadlift, and 60 kg for the back squat.

The reduced body model uses explicit approximate mass fractions: pelvis 10%, torso 32%, head 8%, and, per side, upper arm 3%, forearm 2%, hand 1%, thigh 14%, shin 4%, and foot 1%. Fractions sum to 100%. Two quadrature points along each limb segment represent its center and slender-rod rotational inertia. Dumbbell mass is distributed between its two heads, so changing orientation contributes to the moment calculation. The horizontal bar has a fixed orientation. For seated curls, a 20 kg stationary bench and its footprint join the supported system.

These are engineering approximations, not measured properties of this character. Equipment geometry stays consistent across load settings; changing the simulated mass does not add or remove visible plates.

## Ground reactions

For each mass point at position `r`, the required support force is `m × (a + [0, g, 0])`. The engine sums those forces and their moments `r × force`. With Y up, the ground pressure point is:

```
pressure.x = moment.z / totalForce.y
pressure.z = -moment.x / totalForce.y
```

This responds to load position, acceleration direction, and height. Constant velocity does not create a fictitious tipping force. Load power is `force · velocity`, distinguishing lifting from controlled lowering. Squats use an outward knee bend plane and 25-degree toe-out. The foot mesh, foot mass locations, and sole footprints share that planted orientation. The support region is the convex hull of these conservative sole footprints; the seated case also includes bench feet. The modeled ground-friction coefficient is 0.7.

## Use and inspect

The studio's **Weight** control changes the simulated load and is saved in the JSON recipe. Legacy recipes receive the exercise's default mass. **Show path & balance** displays the load path and velocity arrows in blue, the combined center of mass, and the green support region and pressure point. The readout reports the closest support-edge margin and current load speed/direction. Inspection graphics are excluded from PNG and GIF exports.

```ts
import { samplePose, analyzeMotion, defaultRecipe, getExercise } from './src/engine';

const exercise = getExercise('romanian-deadlift');
const settings = { loadKg: 80, bodyMassKg: 80, duration: 4.8 };
const pose = samplePose(exercise, 0.25, 1, settings);
const dynamics = analyzeMotion(exercise, 0.25, 1, settings, pose);
console.log(dynamics.centerOfPressure, dynamics.margin, dynamics.loads);

const recipe = { ...defaultRecipe(exercise), loadKg: 80 };
// Pass the recipe to ExerciseScene, exportPng, or exportGif.
```

`ExerciseScene.render()` enforces balance and collision checks before drawing. `BalanceError` includes the exercise, phase, and dynamics report. If a requested weight and tempo need support outside the stance, the studio pauses and exports reject the unsupported motion. Reducing the load or slowing the repetition can restore support. `update()` is a low-level posing operation and intentionally does not draw or validate.

## Validation and scope

Run `npm test`, `npm run test:browser`, and `npm run build`. Tests cover analytic gravity/inertia cases, mass conservation, support geometry, vertical bar trajectories, grip attachment, fixed feet, load-dependent posture, default-loop balance, rejection of fast unsupported lifting, recipe compatibility, and clean exports. The existing 4,488-pose contact sweep remains part of the browser suite.

The engine uses constrained inverse dynamics. It does not simulate a free ragdoll, falls, muscle-force limits, tendon behavior, skin sliding, or every bench contact force independently. It adjusts posture for gravitational balance and validates the dynamic forces; it does not automatically invent a recovery step or compensate for arbitrarily fast movement. This is an animation model, not a strength prediction or biomechanics certification.

The RDL constraints follow the NSCA's description of a close bar path, straight arms, and hips moving back as the shoulders move forward: [NSCA Romanian Deadlift](https://www.nsca.com/education/articles/kinetic-select/romanian-deadlift-rdl/). A vertical track is the rendering constraint chosen for this exercise, not a claim that all real lifters have an identical bar trajectory.
