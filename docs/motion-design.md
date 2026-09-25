# Motion system

The original implementation already used a symmetric cosine cycle. Its mechanical appearance came from the uniform timing across exercises, rigid multipart skin, a forearm orientation singularity, and a lack of load response. Adding an unconstrained ragdoll would not solve these authoring problems.

## Controlled trajectory

Each exercise has separate setup, outward movement, transition, return, and settling intervals. For curls, the lifting interval is 29% of the repetition and the lowering interval is 50%; squats have a slower descent and a distinct drive-up interval. The intermediate target uses the minimum-jerk polynomial `10u³ - 15u⁴ + 6u⁵`, so target velocity and acceleration reach zero at the ends of each movement interval.

A critically damped unit-mass spring follows the authored target:

`x'' + 2ω x' + ω²(x - target) = 0`

For each held target sample, the controller uses the exact closed-form state transition. Eight cycles establish the periodic response; the final cycle is cached at 960 samples per repetition. A periodic cubic B-spline provides continuous velocity and acceleration at every sample boundary and the loop seam. Its convex weights retain the motor's bounds without clamping. It smooths the dense samples instead of interpolating each one exactly; preview/export sampling stays deterministic. The spring cushions the timing transitions. Equipment mass, spatial balance, acceleration, and required support forces are handled by the separate physical model below. The timing spring itself does not estimate muscle force.

The `original` timing profile keeps the previous cosine cycle for visual comparison. Saved recipes include the chosen timing profile. Older recipes default to controlled timing.

## Coordinated joint rotation

`coordinatedProgress(parentProgress, completeAt)` maps an already eased parent movement to a secondary joint that finishes earlier. It uses `1 - (1 - u)^3`, where `u` is parent progress divided by the completion point. The secondary joint begins with the parent's eased movement and settles with zero first and second derivatives at completion. Do not feed raw linear time into this helper when a resting start is needed; the parent trajectory supplies that easing.

The standing curl uses this mapping to finish supination at 56% of elbow travel. Applying a second minimum-jerk ease-in to the already eased elbow concentrated the turn into the middle of the lift. Coordinating the two curves spreads that rotation across more of the lift and lowering phase. At a four-second repetition, measured peak supination speed fell from about 378 to 249 degrees/second, and peak acceleration from 3,553 to 1,232 degrees/second². Both curl arms use 20.5° lateral clearance to accommodate the earlier turn with the shared dumbbell heads. Limb lengths, fixed elbows, grip endpoints, and contact gates remain constrained.

The same helper is available to authors of wrist, ankle, or other coordinated joint motion. Existing fixed-grip exercises retain their specified grip, and all controlled movements use the shared acceleration-continuous motor.

## Load-aware spatial and dynamic constraints

The timing motor feeds a separate physical constraint solver. The body and equipment carry explicit masses. Posture responds to load position, and neighboring poses supply physical-time acceleration for Newton–Euler ground reactions and tipping checks. Romanian deadlift and back-squat bars follow fixed vertical tracks. See [load-aware physics](../public/docs/load-physics.md) for equations, assumptions, controls, and acceptance criteria.

## Spatial constraints

Joint positions still use fixed anatomical limb lengths and two-bone inverse kinematics. Feet remain planted. Dumbbells follow anatomical palm positions. Barbell and goblet grips solve for the palm contact point, including the wrist-to-palm offset, rather than pinning the wrist to the equipment. A continuous shortest-arc rotation maps each bone from its bind direction to its pose direction, avoiding the previous reference-axis flip near a horizontal forearm.

The rig uses the baked figure's actual shoulder width, upper-arm/forearm lengths, thigh/shin lengths, and ankle height. Changing the base asset updates those proportions through its manifest.

Each rendered pose also checks the deformed body against equipment volumes derived from the visible geometry. Authored arm spacing, closed-hand grip centers, bar paths, and bench placement provide clearance. Only tagged gripping and shallow support contacts are allowed. A forbidden contact blocks drawing and export rather than moving the equipment independently of the hand. See [equipment contact](../public/docs/equipment-contact.md) for the API and regression gate.

## Playback and export

Preview motion is sampled from elapsed time. Export is sampled at exact frame phases and does not depend on browser frame scheduling. GIF export now defaults to 50 fps, which corresponds exactly to GIF's 20 ms frame delay. The CLI can also use 20 or 25 fps.

Full contact validation still runs before every rendered frame. A refitted triangle hierarchy skips disjoint surface regions, bone matrices are prepared once per pose, and triangle clipping reuses equipment planes and avoids reallocating unchanged polygons. These optimizations reduce CPU work without dropping frames from validation or reusing an old pose's acceptance result.

## Validation

Tests cover bounded trajectories, zero-velocity/acceleration target endpoints, loop pose and velocity continuity, normalized character weights, planted feet, finite deformed vertices, and per-frame bone rotation continuity across every preset. Browser tests also exercise recipe persistence, actual image generation, cancellation, and layout.
