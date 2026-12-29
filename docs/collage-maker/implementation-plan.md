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

- [x] Show local saving, saved, failure, and pending-recovery states; explain browser-local recovery and portable project downloads. Offer timestamped recovery and an explicit discard action.
- [x] Save a draft and all referenced photos in one storage transaction. Report storage, quota, missing-image, interrupted-save, and import errors; validate recovery images before changing the current collage, and stage imported assets with fresh IDs before applying the project. Newer edits made during import require confirmation before replacement.
- [x] Add an explicit cleanup action that protects the current project, library, background, recovery draft, undo/redo history, and in-progress operations. The storage transaction also protects the persisted draft and recent assets. Cleanup requires browser locks and refuses to run while another Collage Maker tab is open; browsers without locks keep assets and disable cleanup. Cleanup is not automatic.
- [x] Write version 2 project files and version 2 draft records, while accepting supported version 1 project files and legacy draft records. Portable files include placed photos, background images, and the reusable library. Local draft changes are coordinated across supported browser tabs; retry saving after other Collage Maker tabs are closed.
- [x] Implement recovery, storage-failure handling, cleanup, and portable project restoration. Hands-on and automated verification of reload, quota, missing assets, cleanup, compatibility, and project round trips remains deferred to section 6; this checkbox records implementation, not a test result.

## 6. Export and final verification

- [x] Add named social and print size presets, custom dimensions, and an export preview showing output dimensions. Explain the pixel limits and that print presets use dimensions calculated at 300 ppi without promising resolution metadata.
- [x] Add JPEG quality control, a rough file size estimate while encoding, and the actual size when encoding finishes. Support PNG and JPEG, explain JPEG's white transparency matte, and report encoding failures with corrective guidance.
- [x] Warn about empty cells in the export dialog and let users download or return to editing. The final preview uses the same encoded blob as the download, without editor selection or guides. Visual verification is covered below.
- [x] Add and run seven focused checks covering legacy photo references, project version validation, layout preservation, templates and preset limits, rotated resize, snapping, and render-command parity between preview and PNG export. **Still unverified:** actual browser encoding, storage cleanup and recovery, full project round trips, and the desktop/mobile, keyboard, touch, theme, error, and undo/redo walkthrough. The project servers timed out in the collaborative preview; the fallback browser host was unavailable.
- [x] Run lint and type checks and fix collage-specific findings. Collage-scoped ESLint and a collage-scoped TypeScript check excluding generated Next.js files pass. **Remaining limitations:** repository-wide lint reports errors in generated Cloudflare output and other features; repository-wide type checking fails on generated `.next/types/validator.ts` exports. Large-image performance and the complete browser walkthrough remain unverified. No production build was run.

### Core browser check

An isolated browser session successfully added three test photos, saved them to the local draft, undid and redid the upload, edited and undid a crop position, swapped photos through the cell list, downloaded and reopened a project with all three photos, and exported PNG and JPEG files. The PNG dimensions and both file signatures were checked. A narrow mobile viewport was inspected. A sidebar tab overlap and the mobile preview button's missing accessible name were fixed; the tab height adjustment was also checked in the browser. Full reload recovery, pointer gestures, storage cleanup, and large-image performance were not exercised in this bounded pass. The repository-wide type check still reports generated `.next/types/validator.ts` errors.
