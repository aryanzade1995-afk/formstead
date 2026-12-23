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
