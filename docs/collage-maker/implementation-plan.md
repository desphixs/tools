# Collage Maker improvement plan

This plan covers the proposed improvements to photo placement, layouts, canvas editing, accessibility, saving, and export. The earlier review was based on source inspection; the development server did not finish loading the editor. Hands-on verification is deferred until section 6 at the user's request.

Deliver the work in the order below, using small, coherent commits. Keep the existing local-first workflow, undo/redo, image limits, project import/export, light and dark themes, and responsive layout working throughout. Use concise copy, shared design tokens, accessible controls, and feature-focused code. Read the relevant installed Next.js documentation before changing application code.

## 1. Establish the baseline and safe editing behavior

- [x] Establish the baseline from source. The current limits are 36 cells, 40 MB per image, 16,000 pixels per source dimension, 32 million source pixels, and 4,096 pixels per canvas dimension with a 16-million-pixel canvas limit. The requested desktop and narrow-screen walkthrough, including recovery and export, is deferred to section 6; no runtime problems have been confirmed in this section.
- [x] Define edits as atomic undoable operations. History stores the composition, image assignments, crop settings, and selected cell, including across layout changes. Image swaps are planned in section 2.
- [x] Make general **Add images** fill empty cells first, independent of the selected occupied cell. Keep cell replacement explicit. When space runs out, offer to add cells and explain that the layout will be rearranged; unplaced images are kept in the photo tray. Report skipped or unsupported files and capacity limits.
- [x] Handle image decoding and storage failures per file, retaining successful placements and reporting failures. Apply uploads to the latest composition after decoding, protect a targeted cell that changed while loading, and process multi-image uploads asynchronously.
- [x] Implement the selecting, adding, replacing, removing, pasting, and dropping flows for the cases described above. Their hands-on verification, including full collages, failures, and undo/redo, is deferred to section 6; this checkbox records implementation, not a test result.

## 2. Photo tray and accessible cell management

- [x] Add a photo tray showing names and placement state, with upload, reuse, replacement, deletion, and reorder actions. Swapping cells moves the photo and its crop settings. Removing a cell image keeps it in the library; deleting a used photo confirms its removal from all cells and the background and remains undoable.
- [x] Provide drag-and-drop and button or select controls for placing, swapping, and reordering. Add action announcements and focus handling, with non-drag controls available for touch, mouse, keyboard, and assistive technology. Hands-on accessibility checks are deferred to section 6.
- [x] Add a cell list exposing each cell's selection and image or empty state. Selecting a cell and opening its editor provides access to position, size, crop, and image controls without using the canvas.
- [x] Place the tray and cell list in the responsive controls panel, keeping the canvas visible and retaining selection when panels change. Mobile and focus behavior still require the section 6 walkthrough.
- [x] Store the ordered photo library separately from cell assignments in the composition and include it in history, drafts, and portable projects. Older compositions derive a library from placed photos. Library deletion retains underlying assets for undo; storage cleanup remains section 5. Keyboard, screen-reader, reuse, swap, deletion, and project round-trip verification is deferred to section 6.

## 3. Layouts and preserving custom work

- [x] Separate generated geometry from manual positions and offer **Reflow layout** and **Keep custom positions** for layout, spacing, padding, and canvas changes. Explain the effect in the controls, and provide a separately confirmed reflow action; layout edits remain undoable. With positions kept, newly added cells can overlap and settings take effect on reflow.
- [x] Identify placed photos removed by a smaller layout and request confirmation. Keep them in the tray, and preserve retained cells' assignments, crop, styles, rotation, and shape. Reflow changes positions and sizes; keeping positions retains them.
- [x] Add a visual template gallery for photo dumps, before-and-after comparisons, stories, banners, and mixed-size editorial layouts, with two to six cells and previews based on the current canvas dimensions. Grid and diagonal layouts remain available.
- [x] Suggest templates using photo count and orientation while keeping every template selectable. Add an undoable shuffle of placed photos and their crop settings without discarding them.
- [x] Implement switching templates, resizing, changing cell counts, retaining custom positions, and history behavior. Hands-on verification of these flows and template previews versus export is deferred to section 6; this checkbox records implementation, not a test result.

## 4. Canvas editing and cropping

- [x] Add a consistent selection outline and resize handle for every cell shape, proportion locking, and alignment guides for snapping to canvas and cell edges and centers. Snapping can be turned off or temporarily bypassed with Alt; numeric controls and keyboard nudging remain available for precise placement.
- [x] Provide crop mode through the toolbar and double-click, with visible exit actions, Escape, zoom and position controls, and an undoable reset. Pointer crop and resize calculations use the cell's rotation and resize around the opposite corner.
- [x] Add a canvas **Swap photos** action that selects a second cell, with cancellation and undo. The Cells panel retains a non-dragging swap control, and the photo tray remains available for placing photos.
- [x] Retain keyboard nudging and numeric position, size, rotation, and crop controls. Render guides and selection handles as editing overlays, omitted from preview and export. Pointer, touch, keyboard, non-drag, zoom, overlapping-cell, canvas-edge, mobile, and preview/export verification is deferred to section 6; this checkbox records implementation, not a test result.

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
