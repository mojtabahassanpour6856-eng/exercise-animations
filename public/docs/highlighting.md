# Muscle highlighting — independent foundation v1.0

The highlighting subsystem accepts muscle IDs and produces the shared Form figure with those surfaces colored orange. It is independent of exercise selection and equipment. Character Lab, Muscle Lab, and exercise animations use the same atlas and application path.

## Public API

```ts
import {
  createHighlightedForm,
  renderHighlightedForm,
  muscleGroups,
  type Muscle,
} from './src/highlighting';

const muscles: Muscle[] = ['biceps', 'quads'];
const form = await createHighlightedForm(muscles, { pose: 'neutral' });
scene.add(form.group);

form.highlight(['chest', 'deltoids']); // Replace the selection.
form.highlight([]);                  // Restore the neutral figure.
form.highlight(['biceps'], false);    // Disable highlights.
form.update(customPose);              // Existing Pose / THREE.Vector3 contract.

// Remove from your scene and release per-instance resources when finished.
scene.remove(form.group);
form.dispose();

// Or produce a standalone image, without mounting a UI or creating a scene:
const png = await renderHighlightedForm(['glutes', 'hamstrings'], {
  pose: 'neutral',
  view: 'back',
  background: 'transparent',
  size: 768,
}); // Blob, image/png
```

The factory is asynchronous and returns a ready `AnatomicalHuman` with its own geometry, skeleton, and highlight attribute. The caller owns it and must call `dispose()`. The PNG function owns and disposes its rendering resources. It runs in a browser with WebGL; the CLI below supplies a headless browser for scripts.

| Input | Accepted values / behavior |
| --- | --- |
| `muscles` | An array of exact IDs below. Empty means neutral. Duplicates are removed and sorted into catalog order. |
| `pose` | `neutral` (default), `rest`, `elbow`, `overhead`, `squat`, or a valid `Pose` with finite Three.js joint vectors. |
| PNG `view` | `front` (default), `back`, `three-quarter`, `side`. |
| PNG `background` | `transparent` (default), `white`, `studio`. |
| PNG `size` | An integer from 128 to 2048; default 768. |

Unknown IDs, wrong input types, invalid review options, and stale/corrupt atlases throw descriptive errors. An invalid replacement selection leaves the existing form unchanged. Arrays are copied; updates on one figure do not recolor another. Selecting multiple groups takes the maximum of their coverage, so overlaps and duplicates never intensify the orange.

## Supported regions

| ID | Surface interpretation | Review view |
| --- | --- | --- |
| `biceps` | Biceps brachii, anterior upper arms | Front |
| `triceps` | Triceps brachii, posterior upper arms | Back |
| `deltoids` | Shoulder caps | Front and back |
| `chest` | Pectoralis major region | Front |
| `back` | Superficial trapezius region; deep rhomboids are not drawn separately | Back |
| `lats` | Latissimus dorsi region | Back |
| `abs` | Rectus abdominis surface; not every deep core muscle | Front |
| `glutes` | Gluteal surfaces; visible over the shorts material | Back |
| `quads` | Quadriceps surface group, stopping above the kneecaps | Front |
| `hamstrings` | Posterior thigh group | Back |
| `calves` | Gastrocnemius / soleus surface region, tapering before the ankle | Back |

Every ID selects both sides of the body. Individual heads, deep layers, unilateral selection, and activation intensity are not part of v1. The region shapes are authored surface approximations for exercise illustrations, not clinical segmentation. The orange denotes the requested target group, not measured activation.

Placement references: OpenStax [upper limbs and shoulder girdle](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs), [pelvic girdle and lower limbs](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-6-appendicular-muscles-of-the-pelvic-girdle-and-lower-limbs), and [abdominal wall](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-4-axial-muscles-of-the-abdominal-wall-and-thorax). No illustrations or segmentation assets from these references are copied.

## Authoring and asset identity

- `assets/muscle-regions.json`: versioned region definitions, boundary softness, and orange color.
- `src/highlighting/bake.ts`: deterministic offline builder; bone-weight constraints, surface-facing checks, joint-relative limb masks, and authored torso outlines.
- `src/highlighting/generated/atlas.bin`: 11 coverage values per body vertex, quantized to bytes (588,654 bytes).
- `src/highlighting/generated/atlas.json`: character hash, profile hash, authoring-code hash, atlas hash, public group order, and per-region coverage statistics.
- `src/highlighting/core.ts`: input-independent combination and compatibility rules.
- `src/highlighting/form.ts`: figure factory and standalone PNG renderer.

The atlas is computed in the bind pose. Its single per-vertex highlight attribute deforms with the body; highlighting never moves vertices, changes skin weights, or places orange objects over the body. The shader mixes the fixed orange with neutral gray and lets selected surfaces remain visible over the shorts material.

Baking is offline. Runtime fetches the bundled atlas once, verifies its SHA-256 and the body identity, and shares the immutable source map. Each figure owns its combined coverage buffer. A body update requires a new atlas: `npm run character:build` rebuilds both. `npm run build` refuses stale source/profile/atlas combinations.

```sh
npm run highlights:build    # Rebuild the atlas after changing region definitions.
npm run highlights:check    # Verify all identities and hashes without rebuilding.
npm run character:build     # Rebuild the figure, then its compatible atlas.
```

Bump the atlas version when releasing a material region change. The exact binary hash also pins the visual result. Saved highlighted-form recipes pin both the character and atlas hashes; importing a recipe made for different assets fails explicitly. Animation recipes keep their existing muscle-ID contract and use the current atlas.

## Review and acceptance

Open `/muscles.html`. Use **Only** to inspect each group, **Front / back** and **¾ views** to check its location, **Inspect mask boundaries** to view raw coverage, and the pose selector to inspect deformation. Combine adjacent and opposing groups. The preview always shows the same selection on both views. PNG export uses the chosen export view, background, and pose; it always exports the orange surface, even while the diagnostic mask is visible.

Before integrating an atlas revision:

1. Rebuild and verify the manifest against the exact character, profile, and authoring code.
2. Run `npm test`: deterministic bytes, canonical input handling, bounded/order-independent unions, empty/disabled behavior, bilateral coverage, protected surfaces, connected patches, opposing-group separation, and recipe identity.
3. Run `npm run test:browser`: factory isolation, atomic rejection, geometry/weight preservation, paint stability through five poses, visible orange for all eleven regions, real PNG generation, UI recipes, and mobile layout; existing animation checks also run.
4. Review every group from the front and back, and inspect deltoids, biceps, quads, hamstrings, and glutes in bent poses. Check seams, tiny islands, color spill, and orange extending onto joints.
5. Inspect combinations. Check empty selection and return from diagnostic mode.
6. Run `npm run build` and verify a real PNG download from the production page.
7. Generate and inspect the standalone catalog and representative exercise exports.

These checks establish consistency and catch implementation defects. Anatomical judgment still requires visual review; test success alone is not anatomical certification.

## CLI and reproducible artifacts

```sh
npm run highlight -- --muscles biceps,quads --view front
npm run highlight -- --muscles glutes,hamstrings --view back --pose squat
npm run highlight -- --muscles ''                         # Neutral figure
npm run highlight -- --catalog --size 512                # All regions, both views
```

Each PNG has an accompanying versioned selection JSON. The catalog command writes an HTML review gallery under `exports/highlights/`. The CLI uses the same `renderHighlightedForm` function as the Muscle Lab export, without an exercise recipe.
