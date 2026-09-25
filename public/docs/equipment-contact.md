# Body–equipment contact

The shared figure and workout equipment are checked together at every rendered pose. `ExerciseScene.render()` updates the pose, audits the deformed skin against visible equipment, and draws only if there are no forbidden contacts. PNG and GIF exports use this same gate. An invalid motion raises `EquipmentIntersectionError`; the studio pauses and keeps the last valid image.

## Shared contact geometry

Collision volumes are derived from the actual equipment mesh parameters in `src/engine/models.ts`: dumbbell handles, heads and caps; barbell shaft and plates; bench pads, frame and feet; and squat rack. Geometry is transformed into the current world position and orientation. Box, rounded box, closed equal-radius cylinder, and sphere geometry are supported, including uniform scaling. Unsupported shapes, nonuniform scales, and shears fail explicitly instead of silently bypassing the check. Hidden equipment is excluded. Decorative rack holes and grip rings have no separate collider; the underlying structural volume represents them.

The audit skins the actual body vertices, refits a hierarchy of triangle bounds to the current pose, then tests vertex penetration and triangle interiors. Only disjoint bounds are skipped. Bone transforms are prepared once per pose, and clipping planes are reused for each equipment shape; unchanged polygons avoid repeated allocation. No previous pose's acceptance result is reused. Triangle clipping catches thin bars crossing between skin vertices. A containment check also detects equipment enclosed entirely inside the body. Measurements are in meters; the default penetration tolerance is 0.002 m. Cylinders conservatively include the small gaps outside their rendered facets.

## Intended contacts

Only explicitly tagged surfaces have contact exceptions. Everything else is solid.

| Surface | Allowed body region | Limit |
| --- | --- | --- |
| Dumbbell handle | Its gripping hand and fingers | 2 mm; plates stay solid |
| Barbell shaft | Hands and fingers | 2 mm |
| Goblet upper head | Hands and fingers | 3 mm shallow contact |
| Back-squat shaft | Posterior upper torso / shoulder, above 1.40 m in the bind pose | 8 mm; enabled only for back squats |
| Bench back pad | Posterior torso and pelvis | 20 mm padding allowance |
| Bench seat pad | Posterior pelvis and proximal thighs | 25 mm padding allowance |

Allowances represent gripping contact and compressed padding on a figure without soft-tissue physics. They do not permit a dumbbell head through a hand, a shaft through a thigh, or a bench frame through a foot. Body-region names come from dominant skin-bone influences; regional and depth checks narrow each exception.

Grip orientation is also part of the exercise definition; see [grip technique and exercise identity](grip-technique.md). Closing a hand is not sufficient to establish the correct exercise variation.

## Handle-conforming grips

The hand has separate fitted thumb and finger chains for the 36 mm dumbbell handle and 34 mm barbell shaft. Wrist orientation aligns the palm's transverse axis with the shaft. The same wrist-to-handle transform drives the rendered equipment, arm IK, and mass model. The goblet uses two stacked grips with 100 mm separation. All exercises reuse the same dumbbell; its handle and head spacing accommodate both hands without intersecting either head.

`scene.checkGrips()` measures the deformed palm and all five fingers against the finite handle. Every finger must approach within 3 mm, the curved palm within 7 mm, and penetration must stay below 2 mm. `render()` raises `GripContactError` if a grip is open, separated, or penetrates the handle. The general collision audit also checks hand triangle interiors; hands no longer exempt a shaft from penetration checks.

`node --import tsx scripts/fit-grip.ts` rebuilds the radius-specific grip poses against the original skin mesh. This changes bone poses, not the approved base body or highlighting atlas. Inspect both palm and back-of-hand views after fitting.

## Corrected motion and placement

- Curl arms have enough lateral clearance for the actual dumbbell heads throughout the repetition.
- The palm anchor follows the center of the closed hand. Head spacing leaves room for the fingers.
- The goblet grip and vertical dumbbell placement clear the chest and fingers.
- The deadlift bar stays in front of the thighs; the squat bar rests against the upper back.
- The bench seat and front support feet clear the thighs and heels while retaining support contact.

These are smooth authored constraints, applied before collision validation. There is no per-frame repulsion or positional snapping that could cause a held weight to slide out of a hand.

## Integration API

```ts
import { auditBodyEquipment, EquipmentIntersectionError } from './src/engine';

await scene.ready;
scene.update(0.25); // Pose the human and equipment without drawing.
const contacts = scene.checkContacts();
const forbidden = contacts.filter(contact => !contact.allowed);
const grips = scene.checkGrips(); // palm/thumb/finger gaps in meters and validity

// Check additional objects built from supported geometry:
const otherContacts = auditBodyEquipment(scene.human.mesh!, [otherObject]);

try {
  scene.render(0.25); // Always validates before drawing.
} catch (error) {
  if (!(error instanceof EquipmentIntersectionError)) throw error;
  // error.exerciseId, error.phase, error.contacts explain the rejected pose.
  // Correct the authored motion before rendering/exporting it again.
}
```

A contact report includes equipment ID, body region, penetration, world-space point, vertex index, source (`vertex` or `triangle`), and `allowed`. It retains the deepest sample for each equipment / body region / allowed-status combination. Containment hits are reported with triangle provenance. `update()` and direct Three.js rendering are low-level operations; integrations should use `render()` to retain enforcement.

## Acceptance checks

Run `npm test`, `npm run test:browser`, and `npm run build` after changing the body, grip, equipment, or motion.

- Unit tests cover transformed shapes, thin bars between vertices, fully enclosed equipment, deformation, hand ownership, shallow support allowances, and unsupported geometry.
- Browser tests audit 561 poses per exercise (4,488 total), covering 50%, 75%, and 100% range, exact movement endpoints, intermediate poses, and controlled timing at 2- and 8-second durations. The same sweep validates 8,976 hand grips. Per-exercise JSON reports are attached to the test results.
- A deliberately invalid custom motion drives a dumbbell into a leg. The test requires preview, PNG, and GIF to reject it, preserve the last drawn image, clean up export resources, and recover with a valid exercise.
- Inspect front and side views at both endpoints and through the movement. Regenerate the eight sample GIFs with `npm run export -- --all --size 512`.

This is frame-by-frame contact validation for authored motion, not continuous rigid-body dynamics. It does not simulate soft-tissue deformation, equipment-to-equipment collisions, or body self-collision. Very fast custom movements still need adequate temporal sampling and visual review between frames. The tests provide regression coverage, not a mathematical proof for every possible future motion or asset.
