# Supine Dumbbell Triceps Extension — implementation design

Status: implementation plan for the prototype branch. Initial runtime code and regression tests are now present; CI verification is tracked separately.

Target exercise
- Display name: Supine dumbbell triceps extension (lying dumbbell triceps extension).
- Exercise ID: `supine-dumbbell-triceps-extension`.
- Motion ID: `supine-triceps-extension`.
- Equipment: two dumbbells and a dedicated flat bench.
- Target muscles: triceps brachii; primary highlight may use the existing triceps region if present in the atlas.
- This is a controlled elbow-extension movement performed lying supine. It is not a skull-crusher variant with a barbell, nor a seated overhead extension.

## Scope and safety boundaries

Implement only in this repository and the branch `prototype/supine-triceps-extension`. Do not change upstream `blwsk/exercise-animations`, any Fitness Seh Galeh application repository, production data, or Supabase. Do not modify existing exercise behavior as a shortcut for this movement.

This document does not grant permission to deploy or integrate the result into another application. Integration requires a separate review and approval.

## Existing architecture constraints

The project uses a shared anatomical character and equipment, authored deterministic pose samplers, scene-level equipment placement, explicit body/equipment contact auditing, and load/support analysis. A new movement must use those systems rather than introduce a separate character or bypass validation.

Relevant constraints established by the current project:
- A sampler returns a complete `Pose` in world-space landmarks, including pelvis, torso angle, both arms, and both legs.
- The anatomical human applies torso rotation and then places limbs from the supplied landmarks. A supine pose therefore requires all landmarks to be authored consistently in world space; changing torso angle alone is insufficient.
- Existing bench geometry is inclined. Do not silently repurpose or globally alter it. Add a dedicated horizontal flat bench for this exercise.
- Grip checks are strict (approximately 2 mm tolerance) and require all five fingers to close around each handle. Keep dumbbell placement tied to the hand/palm transforms.
- Contact auditing rejects unapproved body/equipment intersections. Existing planted-feet assumptions and incline-bench support proxies are not valid for a supine support pose.
- Motion is procedural and deterministic, not a complete rigid-body or muscle-force simulation. Do not claim otherwise.

## Coordinate and pose convention

Use the engine's established world axes after confirming them in code. The initial design assumption is:
- X: left/right.
- Y: vertical.
- Z: head-to-foot direction.
- Head points toward -Z; feet toward +Z. This orientation matches the implemented face-up torso rotation.

The body lies face-up on a horizontal pad. The torso, pelvis, head, and only the proximal thigh region may contact the pad. Legs angle toward the foot end and the support calculation must not count their feet as planted.

The torso rotation must be validated against the actual character rig convention. Do not hard-code a nominal quarter-turn until a neutral-pose test confirms the sign and axis.

## Motion requirements

1. Both upper arms remain relatively stable, with shoulders and elbows held in a controlled position throughout the repetition.
2. The principal movement is elbow flexion/extension. Forearms and dumbbells travel together in a smooth arc toward the forehead/upper-head region and return to the extended start position.
3. Left and right sides are mirrored, with matching range and timing unless the engine's established coordinate convention requires a sign inversion.
4. Preserve anatomical segment lengths using the existing limb solver or equivalent shared helper. No hand teleportation or arm-length changes.
5. Maintain a neutral, aligned wrist and a valid closed grip on each dumbbell handle.
6. Avoid dumbbell-to-head, dumbbell-to-bench, dumbbell-to-torso, dumbbell-to-opposite-hand, and hand-to-hand collisions.
7. The repetition must be deterministic and periodic. Position and velocity must match across the phase 0/1 seam; acceleration should be checked for an obvious snap.
8. The sampler must respect range and motion settings and must not mutate shared input objects.

## Dedicated flat bench

Create a separate flat-bench model or exercise-scoped equipment configuration:
- Horizontal back pad with visible thickness and support structure.
- Current prototype pad: 0.48 m wide, 0.95 m long, centered at z = -0.36 m, with its top at y = 0.74 m. Re-check against rendered body contact before release.
- The bench must be visible from front, side, back, and three-quarter camera presets.
- Do not change the existing incline bench dimensions, angle, or other exercise recipes.
- Bench geometry must be included in equipment collision auditing.

## Contact and support policy

Introduce a narrow, explicit support-contact policy for this movement:
- Permit only intended shallow contact between the flat pad and posterior torso, pelvis, and head surfaces.
- Permit proximal thigh contact only in the bounded region near the pelvis; distal thigh and all other body/equipment intersections remain forbidden.
- Keep the allowed contact region bounded to the pad surface and expected body areas.
- Do not whitelist the entire torso, all bench geometry, or arbitrary intersections.
- Preserve strict dumbbell grip validation and all unrelated collision checks.
- Replace the planted-feet requirement for this exercise with a bench-support evaluation. The support model should establish that the supported body mass is plausibly over the bench footprint and that the pose is not relying on floor reaction from feet.
- Do not weaken global validation rules. Scope any policy changes to this exercise or an explicit support/contact type.

## Load and dynamics

Use the existing dumbbell mass and hand attachment pathway. The dumbbells must remain attached to the hands through the palm/handle transform. Add or adapt a supine support analysis that understands the bench as the primary support surface. Do not fabricate force-plate precision or calibrated triceps force; report only quantities the current procedural model can support.

## Integration points to inspect before coding

Re-read current branch versions of these files immediately before editing and follow their actual exported APIs:
- `src/engine/types.ts`
- `src/engine/motion.ts`
- `src/engine/scene.ts`
- `src/engine/models.ts`
- `src/data/exercises.ts`
- `src/contact/audit.ts`
- `src/contact/geometry.ts`
- `src/physics/dynamics.ts`
- `src/character/human.ts`
- `src/engine/recipe.ts`
- `src/engine/timing.ts`

Also inspect the relevant existing exercise sampler, bench construction, dumbbell grip placement, camera defaults, export path, and current tests. Do not rely on this document as a substitute for source inspection.

## Acceptance criteria

### Motion and anatomy
- [ ] Exercise appears in the catalog with a unique stable ID and correct equipment/muscle metadata.
- [ ] Torso is visibly supine on the flat bench in all relevant camera views.
- [ ] Elbows remain stable within a documented tolerance; elbow flexion drives the movement.
- [ ] Left/right arm paths are mirrored and consistent.
- [ ] Upper-arm, forearm, and hand segment lengths remain within the same tolerance used by existing limb tests.
- [ ] Wrists remain aligned with handles and all five fingers close around each handle.
- [ ] Dumbbells follow a safe, smooth arc without intersecting the head or body.

### Bench, contacts, and support
- [ ] Flat bench is distinct from the existing incline bench and does not change other exercises.
- [ ] Intended posterior support contacts pass.
- [ ] Unintended body/bench contacts still fail.
- [ ] Dumbbell/equipment collisions still fail.
- [ ] Supine support passes without relying on planted feet.
- [ ] Existing exercises retain their prior support/contact behavior.

### Loop, rendering, and exports
- [ ] Pose and velocity match at the loop seam; acceleration is inspected for discontinuity.
- [ ] Front, side, back, and three-quarter views are legible.
- [ ] Studio preview, PNG export, GIF export, and CLI export all render the movement.
- [ ] Recipe save/import preserves the exercise identity and relevant settings.

### Regression and verification
- [ ] Add focused unit tests for symmetry, elbow stability, limb lengths, grip alignment, and loop seam.
- [ ] Add contact tests for allowed bench support and forbidden collisions.
- [ ] Add support/dynamics tests for a supine body on the flat bench.
- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Run `npm run test:browser` where the required browser runtime is available.
- [ ] Verify existing exercise catalog, recipes, and representative exports remain unchanged.

## Licensing and release gate

The repository README identifies MakeHuman core character assets as CC0 and refers to `THIRD_PARTY_ASSETS.md` for asset provenance. That does not establish the license of this repository's own source code. No root `LICENSE` file was found during the earlier inspection. Before commercial redistribution or embedding, identify and resolve the repository source-code license and verify all third-party asset/dependency terms.

## Non-goals

- No 3D lab or anatomy redesign.
- No change to existing exercises or shared character proportions merely to make this pose fit.
- No global relaxation of collision, grip, or support validation.
- No full rigid-body simulation, clinical biomechanics, or calibrated muscle-force claims.
- No integration into Fitness Seh Galeh or any production system in this task.
