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

## Workbench and texture refinement

- Engine: 6/6 tests passed, including texture reconstruction and exact preservation of unselected pixels.
- Browser: original/compare/processed modes, on-image drag, arrow controls, keyboard adjustment, three individual output formats, selection undo/redo and a real 512 × 600 photograph upload and retouch. Responsive checks at 320px, 390px and 1440px; no horizontal page overflow or script errors.
- Photo test: used a locally available U.S. Navy photograph of Grace Hopper, with an artificially added opaque rectangle. Inside the marked region, mean absolute RGB error versus known clean pixels was 181.54 before retouch, 9.85 using the previous engine, and 9.81 using the revised engine. Average adjacent-pixel RGB difference increased from 2.31 to 3.73 (clean reference 5.45), indicating more retained texture on this one test. This does not establish a general accuracy benchmark.
- Google DESIGN.md lint: 0 errors, 0 warnings.
- Design Slop Cop: 0/100, 0/14 patterns on the local opening state.
- Reviewed desktop and mobile screenshots of the editor and comparison/export state.

Texture restoration is bounded to masks of up to 400,000 pixels and a 3-million-pixel bounding work region; larger masks use the smooth base reconstruction. Large marks, detailed patterns, text over faces and complex structures may still show artifacts. Prefer precise brush selections.

Live deployment audit exposed a cached old JavaScript module paired with the new HTML, resulting in missing-element errors. Versioned stylesheet, editor, worker and engine URLs prevent this mismatch on the updated release.

## Edge and halo cleanup (2.2)

- 8/8 unit tests, including high-contrast edge preservation and a synthetic watermark halo extending outside the manually selected region.
- Edge cleanup defaults to a 2-pixel margin; users can choose Exact area, +5 or +10 pixels. Pixels outside the resulting expanded mask are unchanged. Broad selections remain subject to the existing safety limits.
- Directional interpolation restores coherent boundaries when opposing clean samples agree, without applying it to ambiguous boundaries. Complex content may still be inaccurate.
- Chromium browser smoke, including real photograph upload, retouch, comparison, exports and responsive checks, passed. DESIGN.md lint: 0 errors/warnings. Design Slop Cop opening state: 0/100, 0/14 patterns.
- No new dependencies installed. The user's exact failing image was not provided.

## Coherent texture reconstruction (2.3)

- Automatic regional exemplar matching searches for a clean translated neighborhood with consistent structure. It validates the match on a separate, denser sample, rejects weak matches and masked/transparent donor pixels, and falls back to the 2.2 edge-aware engine when no suitable donor exists.
- Synthetic repeating tile test (288 × 204, translucent mark over 84 × 48 pixels): selected-region mean absolute RGB error fell from 23.20 (2.2) to 0.00 (2.3). Exact recovery here is due to the deliberately repeated pattern, not general watermark removal accuracy.
- Previously used 512 × 600 public-domain photograph fixture: same 10.82 selected-region mean absolute RGB error as 2.2, confirming the fallback was retained for this example.
- 9 unit tests pass, including exact preservation outside the mask; no new dependencies.
- Browser smoke includes an uploaded patterned image, user-style rectangle selection plus default edge expansion, real worker processing, and verification against the known clean tile pattern. Browser smoke and mobile checks passed; Design Slop Cop opening-state score 0/100 (0/14), DESIGN.md lint 0 errors/warnings.
