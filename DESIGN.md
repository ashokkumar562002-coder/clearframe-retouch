---
version: alpha
name: Clearframe
description: A focused, local image retouching workspace.
colors:
  primary: "#bd412e"
  on-primary: "#ffffff"
  surface: "#fdfdfb"
  background: "#efeee9"
  text: "#232725"
  muted: "#626b67"
  border: "#d9ded9"
  canvas: "#242a29"
typography:
  heading:
    fontFamily: system-ui
    fontSize: 30px
    fontWeight: 650
    lineHeight: 1.1
  body:
    fontFamily: system-ui
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: system-ui
    fontSize: 13px
    fontWeight: 600
spacing:
  compact: 8px
  regular: 16px
  section: 24px
  workspace: 40px
rounded:
  control: 6px
  panel: 10px
---
# Clearframe

## Overview
A compact image edit desk for removing unwanted marks on images the user owns or has permission to modify. The central canvas is the primary interface, not an advertising hero. A dark neutral canvas contrasts with clean paper-colored controls.

## Colors
Use warm off-white page chrome and charcoal canvas. Vermilion marks the active editing action and selection. Prefer quiet neutral borders; no gradients, floating badges, decorative cards, invented testimonials or claims.

## Typography
Use system sans-serif throughout. Compact precise labels and clear titles. Keep the workspace visually quiet; the uploaded image is the main visual.

## Layout
At large widths join the canvas and a 300px control column into one continuous workbench. Keep the tool rail and canvas controls grouped; stack the controls at phone widths. The opening view presents the real upload action and an optional working sample.

## Interaction
Show disabled controls until image selection; accessible buttons have clear names and keyboard focus. Selection is visible and reversible. Processing runs off the main thread with progress and cancellation. Preview and export are distinct states. Show an on-image comparison handle, keyboard and arrow controls, and clear Original / Compare / Processed modes. Once processing completes, replace selection controls with focused export controls. Retain original resolution and disclose limits. Respect reduced motion.
