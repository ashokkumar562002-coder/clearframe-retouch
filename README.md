# Clearframe

Clearframe is a focused, privacy-first web editor for removing unwanted marks, dates and distractions from images you own or are authorized to modify.

**Live editor:** https://ashokkumar562002-coder.github.io/clearframe-retouch/

## Features

- Upload or drag and drop JPG, PNG and WebP; paste an image from the clipboard.
- Brush, eraser and rectangular area selection, adjustable brush size, and undo/redo.
- Retouch selected pixels using local neighborhood reconstruction in a Web Worker, with progress and cancellation.
- Drag the on-image comparison handle or use the left/right controls, switch between Original / Compare / Processed; retouch additional areas or reset the image.
- Download individual PNG, JPEG or WebP files at original pixel dimensions, with adjustable JPEG/WebP quality.
- Responsive editor, accessible control labels and keyboard shortcuts.
- No account, paid API, server upload, analytics, CDN or runtime package dependencies.

## Run locally

Serve the repository with any static HTTP server, for example:

```sh
python3 -m http.server 4173
```

Open http://localhost:4173. A local server is needed for the ES modules and worker; opening index.html directly is not supported.

## Architecture

- `index.html` — accessible editor shell, metadata and help.
- `assets/app.mjs` — upload, selection, view state, comparison and export.
- `assets/inpaint.mjs` — deterministic masked-pixel reconstruction, seam relaxation and matched-source texture restoration.
- `assets/worker.mjs` — background processing.
- `assets/styles.css` — responsive workspace design.
- `tests/` — processing and browser smoke tests.
- `DESIGN.md` and `AGENTS.md` — design system and maintainership rules.

## Tests

Run the dependency-free engine tests:

```sh
npm test
```

The browser test requires an approved Playwright installation and Chromium. Run a static server, then use:

```sh
npm run test:browser
```

Use `CLEARFRAME_PLAYWRIGHT`, `CHROMIUM_PATH` and `CLEARFRAME_URL` environment variables to specify an existing Playwright installation, browser binary and test URL.

See [QA notes](docs/QA.md) for the release verification, and `DESIGN.md` for visual conventions. The optional Google DESIGN.md CLI and Design Slop Cop commands require their respective approved tooling; neither is necessary for end users.

## Keyboard shortcuts

- `B` brush, `E` eraser
- `[` or `]` decrease or increase brush size
- `Ctrl/Cmd + Z` undo selection; `Ctrl/Cmd + Shift + Z` redo
- Paste an image directly into the editor

## Limits and responsible use

The original is not overwritten. Image contents are decoded and processed in the browser; exports are newly encoded and may not retain EXIF or other source metadata. Inputs up to 25 MB and 16 megapixels (maximum 8,192 px per side) are supported. Limit a selection to less than 55% of the canvas and 1.8 million pixels.

This algorithm estimates missing pixels from the surrounding image and restores local texture using matched neighboring patches for bounded selections; it is **not generative AI**, and cannot reproduce details hidden under a mark. Small marks on smooth backgrounds work best; complex textures and large selections may produce visible artifacts. Only remove marks from images you own or are authorized to edit.

## Deployment

The site is entirely static. GitHub Pages can deploy from `main` and the repository root. Relative module/asset paths work under the project URL. The included `robots.txt`, sitemap, canonical URL and metadata support basic discovery; search engine indexing is not guaranteed.
