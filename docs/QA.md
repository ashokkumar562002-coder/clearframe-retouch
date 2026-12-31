# Release QA

The initial release was tested against the original built-in sample and synthetic images with known clean pixels.

## Local verification

- Engine: 5/5 tests passed (masked reconstruction, exact unselected pixels, empty selection, invalid whole-image mask, edge and alpha behavior, progress).
- Chromium smoke: image upload, sample, rectangle selection, undo/redo, worker processing, PNG/JPG/WebP downloads, continuing/resetting edits, invalid-file validation, 390px mobile viewport without horizontal overflow, and no script errors.
- Visual review: desktop opening state, mobile opening state and desktop comparison state inspected.
- Google DESIGN.md lint: 0 errors, 0 warnings.
- Design Slop Cop: 0/100, 0 of 14 patterns flagged on the local opening state.

Design audit scores are heuristic, not a guarantee of quality. Inpainting tests are for small marks on a smooth background, not a benchmark on real-world watermarks or complex textures. Original-resolution export and local processing are tested capabilities; Safari/Firefox and every mobile device were not independently tested.

No new software or runtime dependencies were installed in order to build the project. Existing approved design and Chromium/Playwright tooling was reused.
