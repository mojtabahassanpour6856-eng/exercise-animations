# Form character foundation — v2.1

The human asset is a separate deliverable from the exercise library. Its source assets, sculpt parameters, skin weights, build process, and validation are versioned independently. The studio consumes the same validated asset shown in Character Lab.

## Asset identity

- Profile: `assets/character-profile.json`
- Height: 1.82 m
- Runtime surface: 53,514 vertices / 107,024 triangles
- Deformation: 45 bone transforms, with four normalized influences per vertex
- Topology: one connected body surface; no separate limb or joint primitives
- Runtime asset: `src/character/generated/figure.bin`
- Manifest and SHA-256: `src/character/generated/figure.json`
- Source: MakeHuman core graphical assets at commit `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`, CC0-1.0

## Required checks before integrating an updated body

1. Build deterministically with `npm run character:build`.
2. Verify the binary hash against its manifest.
3. Verify finite coordinates, approximately 1.82 m height, and floor alignment.
4. Verify all indices and weights, with no unweighted vertices or degenerate triangles.
5. Verify the body surface is connected.
6. Inspect front, side, rear, and three-quarter silhouettes in Character Lab.
7. Inspect neutral, bind, elbow-flexion, overhead, and squat poses for gaps, pinching, and excessive stretching.
8. Inspect open and closed fingers; inspect the hand/equipment contact after integration.
9. Rebuild and validate the independent muscle atlas (see [highlighting acceptance](highlighting.md)). Inspect the colored muscle regions from the relevant side of the body. Surface paint must deform with the skin and not extend into neighboring body areas.
10. Run `npm test`, `npm run test:browser`, and `npm run build`.
11. Run the [body–equipment contact sweep](equipment-contact.md) against the updated figure. No forbidden penetration may be present, including at hands, thighs, and bench supports.
12. Review the integrated exercise library, including bench support and planted feet, and generate real image exports.

The current candidate passes the automated geometry, weight, floor, deformation, and rotation-continuity checks. Visual inspection remains part of every asset revision; the checks are engineering tests, not certification of anatomical or biomechanical accuracy.

## Deliberate boundaries

The body uses a continuous anatomical surface with linear-blend skinning. It has individually articulated fingers, a simple neutral gray eye surface, and a surface-based shorts material. It does not simulate skin sliding, muscles bulging under load, or cloth dynamics. Those are separate improvements to evaluate after the base silhouette and deformation are accepted.

## Reproduction

The checked-in source assets make `npm run character:build` work offline. The asset fetch scripts download only the explicitly pinned core mesh, skeleton, weights, licenses, and adult shape targets. They are maintenance tools and are not used by the browser.

Generated geometry includes one Catmull-Clark subdivision pass, a lean athletic adult shape blend, and continuous pectoral/abdominal relief and modest muscle-belly fullness controlled by the profile. Fullness expands the shoulders, upper arms, forearms, thighs, calves, and upper torso while preserving the underlying skeleton and joint locations. Equipment geometry remains in `src/engine/models.ts`.
