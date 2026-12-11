# Form — Exercise motion studio

A local, reusable system for making consistent fitness animations. The versioned anatomical figure, dumbbells, barbell, bench, and rack are shared across every exercise. Target muscle surfaces are orange. Authored joint motion creates a continuous, deterministic repetition.

![The animation studio](exports/studio-preview.png)

## Run the studio

Requires Node.js 22.12+ and a browser with WebGL 2 support.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Choose an exercise, adjust its duration and range, inspect it from any angle, and export a looping GIF or a still PNG. Fonts and rendering assets are bundled locally; no API key or external service is required.

- **Playback:** play/pause, scrub, and change preview speed. Preview speed does not change export duration.
- **Camera:** front, side, back, and three-quarter presets; drag to orbit and scroll to zoom. The current camera is used for image exports.
- **Highlights:** toggle the exercise's primary muscles in orange. Rear muscle groups are easiest to inspect using the back view.
- **Background:** studio, white, or transparent. PNG preserves smooth alpha; GIF uses binary transparency.
- **Export:** 512, 768, or 1024 pixel square images. GIFs run at 50 fps and repeat indefinitely. PNG exports the current pose.
- **Recipes:** save or import JSON to reproduce exercise, duration, range, camera preset, background, target muscles, and timing profile. Free-orbit camera adjustments are not saved in a recipe; select a preset before saving when you need exact reproducibility.

The figure uses a continuous anatomical surface derived from MakeHuman core CC0 assets, with project-specific sculpt refinement, skinning, and muscle paint. The nine exercises combine authored motion with a deterministic damped load response. Additional movements can be added through the motion API below. Asset provenance is recorded in [THIRD_PARTY_ASSETS.md](THIRD_PARTY_ASSETS.md).

## Included movements

| Exercise | Shared equipment | Orange target areas |
| --- | --- | --- |
| Incline dumbbell curl | Dumbbells, incline bench | Biceps |
| Standing dumbbell curl | Dumbbells | Biceps |
| Dumbbell lateral raise | Dumbbells | Deltoids |
| Dumbbell shoulder press | Dumbbells | Deltoids, triceps |
| Goblet squat | One dumbbell | Quadriceps, glutes |
| Barbell back squat | Barbell, squat rack | Quadriceps, glutes |
| Romanian deadlift | Barbell | Hamstrings, glutes |
| Bent-over dumbbell row | Dumbbells | Lats, upper back |
| Supine dumbbell triceps extension | Dumbbells, flat bench | Triceps |

Each export is one complete repetition. The frame at phase 1 is omitted because it duplicates phase 0. Separate effort and return phases use minimum-jerk target curves and a periodic critically damped response. The loop has matching pose and velocity at its seam. An analytic two-bone solver preserves limb lengths and planted feet through the squat and seated movements.

## Refine the base human separately

Open **Character lab** from the studio header, or visit `/character.html`. Review front, side, rear, and three-quarter views; neutral, bind, elbow, overhead, and squat poses; individual muscle regions; topology; and finger grip.

The human is a single connected surface with 53,514 vertices, 107,024 triangles, and 45 source deformation bones, plus eight runtime forearm twist controls. Its proportions, source assets, sculpt profile, build, and tests live independently from the exercise catalog. The studio uses this same asset after the foundation checks pass.

```sh
npm run character:build   # Rebuild the checked-in asset sources offline
```

See the [character acceptance criteria](public/docs/character-acceptance.md) and [motion design](docs/motion-design.md). The profile is `assets/character-profile.json`; the baked asset and its hash are under `src/character/generated/`.

### Independent muscle highlighting

Open **Muscle lab** from the studio or Character Lab, or visit `/muscles.html`. Review all 11 regions from the front and back, combine or isolate groups, inspect raw mask boundaries, change poses, and export a standalone PNG or versioned selection JSON.

```ts
import { createHighlightedForm, renderHighlightedForm } from './src/highlighting';

const form = await createHighlightedForm(['biceps', 'quads']);
scene.add(form.group);
// Later: scene.remove(form.group); form.dispose();

const png = await renderHighlightedForm(['glutes', 'hamstrings'], {
  view: 'back', background: 'transparent', size: 768,
});
```

The atlas is versioned separately and pinned to the exact character hash. Invalid names are rejected; empty selection gives neutral gray; combinations never intensify the orange. Its color stays on the deforming skin. See the [highlighting API and acceptance criteria](public/docs/highlighting.md).

```sh
npm run highlights:build
npm run highlight -- --muscles biceps,quads --view front
npm run highlight -- --catalog --size 512
```

**Motion comparison:** select “Original timing” to compare with the previous cosine timing. “Controlled” uses distinct lifting/lowering intervals, cushioned transitions, and a damped unit-mass response. A chart shows both trajectories. This is constrained procedural animation, with no calibrated muscle-force, skin-sliding, or full rigid-body simulation.

## Keep equipment clear of the body

Every preview and exported frame checks the deformed figure against the visible equipment. Grip contact is limited to 2 mm, with separate checks that all five fingers close around the handle. Shallow bench and upper-back support are explicit exceptions; other intersections stop the frame before it is drawn. The studio pauses on a rejected pose and preserves the last valid image. Authored curl, squat, and deadlift paths maintain clearance without snapping weights away from the hands.

Use `scene.update(phase)` followed by `scene.checkContacts()` and `scene.checkGrips()` to inspect a pose, or `auditBodyEquipment(human.mesh, objects)` to check additional equipment. `scene.render(phase)` enforces the check automatically. See the [contact API, supported geometry, and acceptance criteria](public/docs/equipment-contact.md).

Each exercise declares its grip technique. Standing curls turn from neutral to underhand, incline curls stay underhand, and rows use a neutral grip. Forearm rotation carries the wrist and dumbbell together. Recipes pin this technique to the exercise identity, preventing silent changes to another variation while retaining the same muscle targets. See [grip technique and exercise identity](public/docs/grip-technique.md).

The shared grips have independently fitted finger joints for dumbbell and barbell handle radii. Refit them with `node --import tsx scripts/fit-grip.ts`. The goblet uses stacked hands on the same dumbbell model. Squats use outward knee tracking and a matching planted toe angle.

## Load, direction, and balance

The engine assigns mass to the shared body and equipment, solves posture around the load, and evaluates gravity, acceleration, ground reaction, and tipping moments. Deadlift and back-squat bars follow vertical tracks; hands stay attached and feet remain planted. Unsupported load/tempo combinations pause before drawing or export.

Adjust **Weight** in the studio and enable **Show path & balance** to inspect the trajectory, travel direction, center of mass, and ground pressure point. Load settings persist in recipes. The reusable `analyzeMotion()` API returns the physical quantities used by the validation gate. See [the physics model, API, and limitations](public/docs/load-physics.md).

## Generate assets in batches

The command-line renderer starts its own temporary local server and headless Chrome, writes the output and its recipe, then closes both. Install Google Chrome, or set `PLAYWRIGHT_CHANNEL=chromium` after running `npx playwright install chromium`.

```sh
# All eight looping animations
npm run export -- --all --size 512

# One exercise with a transparent background
npm run export -- --exercise incline-dumbbell-curl --background transparent

# Reproduce a saved recipe
npm run export -- --recipe exports/incline-dumbbell-curl.json --size 768

# Rear-view stills for posterior muscle groups
npm run export -- --exercise romanian-deadlift --format png --view back

# Command options
npm run export -- --help
```

The CLI also accepts `--fps 20|25|50`, `--out DIRECTORY`, `--view`, and `--background`. The supported GIF frame rates have exact centisecond delays. CLI stills use phase 0.15. Generated assets are in `exports/`.

## Embed the renderer

Import the public API from `src/engine/index.ts` in a Vite application. Give the container an explicit height.

```ts
import {
  ExerciseScene, getExercise, defaultRecipe, exportGif,
} from './src/engine';

const exercise = getExercise('incline-dumbbell-curl');
const recipe = defaultRecipe(exercise);
const scene = new ExerciseScene(document.querySelector('#preview')!, exercise, recipe);
await scene.ready; // The versioned local character asset has loaded.
const started = performance.now();

scene.renderer.setAnimationLoop(now => {
  scene.render(((now - started) / 1000 / recipe.duration) % 1);
});

const gif = await exportGif(exercise, recipe, {
  size: 512,
  fps: 50,
  onProgress: progress => console.log(Math.round(progress * 100)),
});
// Store/upload the returned Blob in your own application.
// On unmount: scene.dispose().
```

`exportGif` renders deterministic frames in a separate scene and encodes them in a worker. The live preview stays interactive. Pass an `AbortSignal` to cancel. `exportPng` uses the same rendering pipeline.

## Add another exercise

For a variation using an existing motion, add an `Exercise` descriptor in `src/data/exercises.ts`. Reuse a `motion` ID and set the equipment, primary muscle IDs, description, and cues.

For a new movement, register a pure sampler before rendering it:

```ts
import { registerMotion, samplePose, getExercise, defaultRecipe } from './src/engine';
import type { Exercise } from './src/engine';

// Example: alternating curls reuse the exact same body and dumbbell assets.
const base = getExercise('standing-dumbbell-curl');
registerMotion('alternating-curl', (_exercise, phase, range, settings) => {
  const pose = samplePose(base, phase, range, settings);
  pose.rightArm = samplePose(base, phase + 0.5, range, settings).rightArm;
  return pose;
});
const alternating: Exercise = {
  ...base,
  id: 'alternating-dumbbell-curl',
  name: 'Alternating dumbbell curl',
  motion: 'alternating-curl',
};
const recipe = defaultRecipe(alternating);
// Pass alternating and recipe to ExerciseScene or exportGif.
// Add the descriptor to src/data/exercises.ts to include it in the studio/CLI.
// For the studio/CLI, put registration after the catalog in src/data/exercises.ts,
// importing motion helpers directly from src/engine/motion.ts.
```

A sampler receives the loop phase, range, and motion settings (including load mass) and returns a `Pose`: pelvis position, torso angle, shoulder/elbow/wrist and hip/knee/ankle landmarks, and optional bar position. Use `anatomy` and `solveLimb` to retain the shared limb proportions. Keep endpoints within reach. A new motion should match both position and velocity at phase 0/1 and pass the body–equipment contact checks throughout its full range. Equipment placement is shared in `scene.ts`; unusual grips can be added there alongside the existing goblet and barbell placements.

Only primary muscles are highlighted; secondary muscles are retained as exercise metadata. The anatomical asset and skin deformation are isolated in `src/character/`; equipment dimensions are centralized in `src/engine/models.ts`. Bone proportions come from the anatomical asset manifest.

## Project layout

```text
src/character/            Versioned anatomical asset, skinning, and body lab
src/highlighting/         Independent muscle atlas, form/PNG API, and Muscle Lab
assets/muscle-regions.json Authored muscle outlines and boundary parameters
src/physics/              Load mass, inverse dynamics, support checks, and inspection graphics
src/contact/              Deformed-body collision checks and allowed contacts
src/engine/models.ts       Shared workout equipment
src/engine/motion.ts       Authored poses and two-bone IK
src/engine/timing.ts       Per-exercise tempo and damped motion response
src/engine/scene.ts        Lighting, cameras, equipment placement, rendering
src/engine/export.ts       Deterministic GIF/PNG export and cancellation
src/engine/gif.worker.ts   GIF encoding worker
src/engine/recipe.ts       Versioned JSON recipe validation
src/engine/index.ts        Public integration API
src/data/exercises.ts      Exercise catalog and muscle metadata
src/main.ts                Studio interface
scripts/export.mjs         Headless batch renderer
```

## Verify and build

```sh
npm test                  # Limb lengths, planted feet, loop seams, recipes
npm run test:browser      # Chrome: controls, exports, transparency, cancellation, mobile
npm run build             # TypeScript checks and production bundle
npm run preview           # Serve the production bundle
```

Rendering uses [Three.js](https://threejs.org/docs/pages/WebGLRenderer.html); GIF encoding uses [gifenc](https://github.com/mattdesl/gifenc). UI icons use Lucide. Each dependency retains its own license. Character asset provenance and upstream CC0 licenses are included in the project. Workout equipment geometry is authored in this project.
