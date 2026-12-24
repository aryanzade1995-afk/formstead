# Formstead interactive 3D plan

Keep the accepted design intact. Use the existing model, walkthrough and finish catalogue. Treat scene experiments and furniture moves as previews unless explicitly saved.

1. Construction time-lapse — classify model parts and animate construction in order. Add play, pause and scrubbing. Check that completion restores the finished house.
2. Exploded view — spread floors and separate envelopes, roofs and services. Check that closing the view restores exact transforms.
3. Day to night — coordinate the sun, shadows, sky and warm lights with a time slider. Check noon and night.
4. Furniture placement — release pointer lock without leaving the room. Drag, rotate and replace furniture. Update collision geometry and reject invalid drops.
5. Live materials — expose room floor, wall and furniture choices in the active walkthrough. Check changes without losing the camera.
6. Weather — add summer, rain and winter presets to the realistic scene. Check motion stops when rain ends.
7. Eye height — offer adult, child and wheelchair perspectives. Preserve navigation and floor transitions.
8. Architectural section — clip the building across selectable axes. Check both extremes and restore the whole model.
9. Neighbourhood — vary streetscape, planting and distant terrain for urban, rural, coastal and hillside settings. Preserve plot scale and framing.

## Verification
Run focused regression tests, type checks and a production build. Check the available local preview. Record any remaining verification limits.

## Implementation record

All nine steps are implemented. The studio uses one reversible inspection layer for steps 1, 2 and 8. Realistic view holds steps 3, 6 and 9. Press F or choose Finishes & Cost for steps 4 and 5. The panel opens on the right and follows the current room while walking. Drag empty space to look. Flooring and paint choices update a temporary project estimate. Pinning a direction requests the matching massing model in the background. Step 7 is available before entry and while editing.

- Construction stages are illustrative. The model uses exported names, material roles and elevations to group components. Services follow the project network.
- Lighting, weather and neighbourhoods are visual simulations. They do not change solar or engineering calculations.
- Room edits last for the current preview. Replacement requires another compatible catalogue model. Reset restores original choices. The eye-level selector leaves the walking collider unchanged.
- TypeScript and Vite passed. The focused suite with Blender enabled passed 84 tests. One separate test requires an accepted massing GLB and matching metadata and collision files.
- Chromium tested the interaction controls in a small WebGL scene. Full-villa visual review across layouts and physical mobile devices remains outstanding.
- Local Blender integration produced a 12,157,912-byte test model with 242,077 stored triangles. Matching finish variants share meshes. Source coordinates, room updates and cache recovery passed.

## Next phase — mobile inspection
- [x] Review a generated two-storey villa in Chromium mobile emulation at 390 × 844.
- [x] Move inline inspection controls below the model on small screens, keep the slider clear of bottom navigation, and retain the desktop shortcuts.
- [x] Verify the four modes and check Section control widths after resizing.
- [ ] Validate on a physical phone and compare additional layouts. No Android device was connected during this pass.

## Architectural variation rollout
One brief and one style must produce genuinely different spatial solutions. Keep the submitted room programme, site orientation and required checks. Never count a recolour as another house. Report a shortfall if fewer than four valid alternatives exist.

1. Compare room topology and projected building envelopes across every pair. Preserve the selected recipe on replay and pinning.
2. Organise reusable facade, opening, balcony, shading, roof and landscape options by compatibility with the generated geometry.
3. Show plans and lightweight spatial previews before full Blender work. Reuse completed assets. Measure generation separately from display.
4. Rank feasible candidates for function, composition, diversity, daylight, structural plausibility, privacy and budget. Document any proxies.
5. Refine materials, shadowing, planting and time-of-day presentation while retaining responsive camera movement.
6. Extend the five house styles with seven regional and contemporary treatments. Carry preferences through the brief, previews and generated model.
7. Add independent variation controls, locking and undo. Recheck costs and geometry for structural edits.

Verification includes all six pairs, same-style replay, constrained plots, TypeScript, production build and visual inspection. Speed and FPS goals require hardware measurements.

### Implementation and verification

1. Plan selection checks adjacency or moves of at least two room centres, plan distance above 0.10 and building-relative floor plate difference of at least 12%. Replay carries the composition and the wide-frontage flag. An 18 × 24 m example is used for blank projects on both platforms. Existing measurements are retained. Compact ring plans try narrower galleries without moving the parking strip.
2. Ten existing detail families now offer 120 combinations of material and intensity. These are parameterised variants, not 120 separately authored meshes. The selected accent gets first chance at a compatible wall bay.
3. A lightweight SVG of the actual plates appears while the existing progressive Blender pipeline runs. This is a schematic, not an interactive mesh. Cache and final export paths are retained.
4. Candidate ranking compares families, occupied room area, spatial distance, sunlight preferences, support review flags, entrance privacy and BOQ fit. Budget is neutral if unset. Scores guide selection only after hard checks.
5. Updated sunlight transitions, shadow extent and softness, planting variation and close vegetation shadows. Existing texture assets and renderer remain in use.
6. Seven additional named presets use existing character keys for pricing and themes, tailored architectural family pools, accent preferences, material palettes and illustrative elevations.
7. Massing offers an alternate shape search with Modern Box form preferences. Mixed facades can remix unlocked settings and use the existing facade undo. Locks apply to detail preference, materials and intensity during remix, not to fixed pieces of geometry. Shape changes replace the current version. Save before changing shape.

Validation covered 12 styles with 4 source plans and 4 generated mass models each on the sample site, 6 comparisons per style, starter pinning, constrained-site behaviour, facade checks, Chromium preview selection, TypeScript and production build. Full Blender image review for every combination, mobile GPU benchmarks, physical load checks, new texture packs and exact component locks remain outside the verified results. Avoid promising four options when constraints exclude them.
