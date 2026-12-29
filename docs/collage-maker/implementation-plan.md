# Collage Maker improvement plan

This plan covers the proposed improvements to photo placement, layouts, canvas editing, accessibility, saving, and export. The earlier review was based on source inspection; the development server did not finish loading the editor. Hands-on verification is deferred until section 6 at the user's request.

Deliver the work in the order below, using small, coherent commits. Keep the existing local-first workflow, undo/redo, image limits, project import/export, light and dark themes, and responsive layout working throughout. Use concise copy, shared design tokens, accessible controls, and feature-focused code. Read the relevant installed Next.js documentation before changing application code.

## 1. Establish the baseline and safe editing behavior

- [x] Establish the baseline from source. The current limits are 36 cells, 40 MB per image, 16,000 pixels per source dimension, 32 million source pixels, and 4,096 pixels per canvas dimension with a 16-million-pixel canvas limit. The requested desktop and narrow-screen walkthrough, including recovery and export, is deferred to section 6; no runtime problems have been confirmed in this section.
- [x] Define edits as atomic undoable operations. History stores the composition, image assignments, crop settings, and selected cell, including across layout changes. Image swaps are planned in section 2.
- [x] Make general **Add images** fill empty cells first, independent of the selected occupied cell. Keep cell replacement explicit. When space runs out, offer to add cells and explain that the layout will be rearranged; unplaced images are reported and can be selected again. A reusable photo tray is planned in section 2. Report skipped or unsupported files and capacity limits.
- [x] Handle image decoding and storage failures per file, retaining successful placements and reporting failures. Apply uploads to the latest composition after decoding, protect a targeted cell that changed while loading, and process multi-image uploads asynchronously.
- [x] Implement the selecting, adding, replacing, removing, pasting, and dropping flows for the cases described above. Their hands-on verification, including full collages, failures, and undo/redo, is deferred to section 6; this checkbox records implementation, not a test result.

## 2. Photo tray and accessible cell management

- [ ] Add a photo tray that shows uploaded images, their names and placement state, and supports adding, reusing, replacing, and removing photos. Allow reordering and swapping placed photos; distinguish removing a photo from a cell from deleting it from the project. Confirm before deleting a photo used in the composition and describe the consequence.
- [ ] Provide both drag-and-drop and clear non-drag actions for placing, swapping, and reordering. Ensure the tray works with touch, mouse, keyboard, and assistive technology, including focus management and announcements of completed actions.
- [ ] Add an accessible cell list exposing each cell's name, selection, assigned image or empty state, and relevant actions. Make it possible to select any cell without using the canvas, then edit its position, size, crop, and image with existing or improved controls.
- [ ] Keep the tray and cell list usable on mobile without obscuring the workspace. Show common actions first and group advanced controls. Preserve selection and avoid trapping focus when panels change.
- [ ] Model project assets and their use separately from the canvas presentation. Ensure reused photos, background images, undo history, and portable project files remain consistent. Verify keyboard-only and screen-reader flows, image reuse, swaps, deletion, and project round trips.

## 3. Layouts and preserving custom work

- [ ] Separate generated layout geometry from manual adjustments sufficiently to offer explicit **Reflow layout** and **Keep custom positions** choices when changing layout, spacing, padding, or canvas size. Explain the effect before an action that would overwrite custom work; keep each choice undoable.
- [ ] When reducing cell count, identify photos that would be removed from cells and ask for confirmation. Keep those photos available in the tray. Preserve image assignments, crop, styles, rotation, and shape wherever the chosen operation permits, and clearly describe unavoidable changes.
- [ ] Add a visual template gallery with previews for photo dumps, before-and-after comparisons, stories, banners, and mixed-size editorial layouts. Support relevant canvas ratios and varying photo counts; keep grid and diagonal options available.
- [ ] Suggest suitable templates based on photo count and orientations, while allowing users to choose any compatible template. Add a one-click shuffle for image placement or layout variation with a clear label and undo support. Do not discard photos or crops silently.
- [ ] Verify switching templates, changing dimensions, reducing and increasing cell counts, custom positions, and undo/redo with partially filled and full collages. Check that template previews and resulting exports match.

## 4. Canvas editing and cropping

- [ ] Add visible, consistent selection and resize handles, aspect-ratio locking, alignment guides, and snapping to canvas edges, centers, and other cells. Make snap feedback understandable, avoid unwanted jumps, and allow precise positioning without snapping.
- [ ] Make crop mode discoverable through a visible action and double-click or equivalent gesture. Provide clear entry and exit, image zoom and position controls, and a reset crop action. Ensure cropping and resizing work correctly for rotated and differently shaped cells.
- [ ] Provide an obvious canvas action for swapping photos, backed by the tray or cell list as a non-drag alternative. Maintain predictable selection and undo behavior.
- [ ] Preserve keyboard nudging and numeric position, size, rotation, and crop controls. Verify pointer, touch, keyboard, non-drag operations, zoom levels, overlapping cells, canvas edges, and small screens. Check that preview and export render the same composition without editor guides.

## 5. Local saving, recovery, and project portability

- [ ] Show an accurate saving state such as **Saving locally**, **Saved locally**, or **Could not save**, based on completed storage operations. Explain that local recovery belongs to the current browser and that downloading a project provides a portable copy. Provide a clear recovery action with its saved timestamp.
- [ ] Handle unavailable storage, quota exhaustion, missing images, interrupted saves, and project import errors with actionable messages. Avoid claiming a draft is safe until both its composition and required assets are persisted. Preserve the current work when recovery or import fails.
- [ ] Add cleanup for unused stored assets without deleting anything referenced by the current draft, tray, background, undo/redo history, or an in-progress operation. Define when cleanup happens and verify it against recovery and project save/open; never delete an asset merely because it is not currently placed.
- [ ] Version and validate any project or storage schema changes; migrate existing drafts and project files or provide a clear compatibility path. Ensure exported project files include all assets needed to restore the intended project, including reusable tray images.
- [ ] Verify reload and recovery, storage failures, quota limits, cleanup, missing assets, and opening existing and newly saved projects. Confirm that portable project files restore image assignments, layouts, crop, styling, and tray contents.

## 6. Export and final verification

- [ ] Add named social and print-oriented size presets, custom dimensions, and a final preview with output dimensions. Clearly communicate pixel limits; where print sizing is offered, show the dimensions and resolution used rather than implying a guaranteed print quality.
- [ ] Add JPEG quality control and a useful estimated file size, identifying it as an estimate until encoding completes. Retain PNG and JPEG, explain the effect of transparency when exporting JPEG, and handle encoding or memory failures with actionable guidance.
- [ ] Warn about empty cells before exporting and let users continue or return to editing. Confirm that the final preview and output reflect the selected crop, background, shapes, opacity, and canvas size without selection outlines or guides.
- [ ] Run focused automated checks for domain rules, migration, storage cleanup, and export behavior where appropriate. Perform end-to-end manual checks for the full journey: upload, arrange, edit, save, reload, reopen, and export; include keyboard-only use, touch and narrow screens, light and dark themes, failure states, and undo/redo.
- [ ] Run the repository's relevant lint and type checks and resolve regressions. Review performance with many large images within supported limits, verify that the interface remains usable, and document any remaining limitations before considering the work complete.
