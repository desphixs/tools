# App Store Screenshots: improvement plan

## Goal and approach

Make creating a polished App Store gallery feel straightforward: add screenshots, arrange the story, edit the design, review the set, and download it. Improve responsiveness and visual clarity while preserving local-first storage, existing projects, accessible alternatives, and accurate output. This plan extends the existing tool described in `docs/milestone-5.md`; validate its assumptions against the current implementation before changing behavior.

The earlier review covered the empty editor and source code, but did not complete an upload-to-export session or measure production performance. Treat performance causes as hypotheses until profiled. Implement in the following coherent slices, verify and commit each slice separately, and keep unrelated changes out of commits.

## 1. Baseline and first-run experience

- Exercise the existing tool with multiple representative iPhone and iPad screenshots: upload, paste and drop; reorder; edit; undo/redo; replace and remove; save, reload and import a project; preview and export. Record friction, failures, and current timings before making changes. Include large images and a ten-screen set.
- Make the empty state lead with one prominent upload/drop target and concise format and size guidance. Keep the primary action visible at common desktop and mobile sizes. Offer an optional sample project that can be explored without user files; clearly distinguish sample content from the user's own project and avoid overwriting a draft.
- Defer secondary settings until needed. Start with a sensible existing output default and explain it briefly; move alternate device sizes, orientation, and technical details into clearly discoverable output settings. Preserve access to all existing supported choices and distinguish required, alternative, and upcoming options accurately.
- Make loading, local recovery, storage failure, invalid files, limits, and partial upload failures understandable and actionable. Keep the user's work intact when an operation fails.

**Done when:** a new user can find the upload action immediately, add several images, understand the next step, and recover or open an existing project without losing data. Verify with desktop and mobile first-run walkthroughs and error cases.

## 2. Cleaner editor and visual design

- Rework the workspace around a large, legible canvas, a nearby screen strip, and a contextual inspector. Establish a clear hierarchy for project actions, current selection, editing controls, and download. Reduce redundant cards, explanatory copy, and competing actions while retaining useful feedback.
- Use the project's semantic tokens and shared component conventions for colors, typography, spacing, borders, radii, shadows, and focus states. Refine both light and dark themes; avoid decorative effects that distract from the screenshots.
- Replace the layout dropdown with compact visual previews of the existing presets. Make selection, hover, focus, disabled, saving, and error states consistent. Keep labels concise and distinguish project backup from image download.
- Design mobile deliberately: prioritize the preview and common actions, use an accessible expandable inspector, provide a safe-area-aware action area, and avoid horizontal page overflow or obscured controls. Preserve usable canvas and touch targets on narrow screens.
- Keep feature logic and components organized under the screenshot feature; keep routes thin and shared UI genuinely shared. Consult the relevant installed Next.js guides before implementation.

**Done when:** the interface is coherent in light and dark modes at desktop, tablet, and mobile widths, with the canvas and next action easy to find. Review actual rendered states, including empty, populated, selected, busy, error, and long-content states.

## 3. Editing and gallery workflow

- Make the scope of every relevant control explicit: **All screens** for gallery defaults and **This screen** for overrides. Show when a value is overridden and provide an unambiguous reset to the shared value. Keep existing project data and override semantics compatible.
- Selecting an element on the canvas should reveal its most useful controls; provide a discoverable selection list for overlapping or hard-to-select objects. Keep direct manipulation, precise numeric position/scale/rotation controls, keyboard movement, and a non-drag pointer alternative. Clearly label reset and apply-to-all actions and make bulk changes undoable.
- Keep a screen strip close to the canvas with identifiable thumbnails, clear selected state, add/replace/remove actions, and intuitive ordering. Preserve keyboard and button alternatives to drag, with announcements after changes.
- Add a gallery overview showing the ordered set together, with selection and navigation back to editing. Retain a focused presentation view where useful. Make crop/fit choices and warnings visible in context; prevent accidental distortion or silent loss of content.
- Check undo grouping for typing, sliders, gestures, reordering, and bulk edits so a single intentional action can be reversed predictably. Preserve selection and useful context after edits.

**Done when:** users can tell which screens a change affects, edit each supported element, reorder without dragging, review the entire story, and undo meaningful actions. Test existing projects as well as new sets.

## 4. Responsiveness and reliability

- Profile a production build on representative desktop and mobile hardware with one and ten screens, large source images, typing, crop sliders, canvas dragging, resizing, rotation, switching screens, and export. Record input latency, frame behavior, memory, and export time; separate startup and development-server effects from editor performance.
- Investigate the current full-output-resolution canvas redraw on project updates as a potential bottleneck. Render the interactive preview at an appropriate display resolution while preserving the renderer's geometry, aspect ratio, diagnostics, and visual agreement with full-resolution export. Keep export at exact target dimensions.
- Coalesce pointer updates to animation frames and avoid unnecessary React updates, canvas resets, image decoding, and redraws. Cache safely and release image resources when no longer needed. Consider off-main-thread work only if profiling shows it is warranted and browser support/fallbacks are addressed.
- Keep interactions responsive during import and export; show meaningful progress and errors, and avoid blocking or losing edits. Verify local storage recovery and session-only fallback, including quota failures and reloads.
- Reprofile against the baseline and document results and remaining limitations. Check preview/export parity for all layouts, orientations, crop modes, transforms, text, and backgrounds.

**Done when:** measured interaction performance improves on the same test cases, no obvious drag or typing stalls remain in those cases, and exact-size exports and project recovery remain correct. Do not claim a universal performance target without measurement.

## 5. Export, accessibility, and final validation

- Keep a clear download action available once screens exist. Label single-screen and set downloads explicitly. Before export, provide a concise per-screen readiness check for text overflow, crop, low resolution, output size, and other existing diagnostics, with a way to select and fix each affected screen. Distinguish warnings from blockers and avoid promising App Store approval.
- Preserve opaque PNG/JPEG output, exact catalog dimensions, stable ordering and filenames, ZIP contents, and portable project backup. Recheck Apple's current published specifications before changing catalog guidance; record the source and date. Do not silently change a user's chosen target.
- Audit keyboard and screen-reader use end to end: logical focus order, visible focus, labeled controls, tab semantics, selection and status announcements, and presentation dialog focus management and return. Test pointer-only and touch operation without requiring dragging. Reconcile the safe-area guide's displayed description with its actual horizontal and vertical insets, and state that it is a guide rather than an export or approval guarantee.
- Run appropriate lint, type checks, and meaningful regression checks. Walk through empty and populated states, all layouts and output orientations, iPhone/iPad, light/dark, desktop/mobile, import/export, storage failures, undo/redo, and large sets. Inspect downloaded image dimensions, opacity, order, content, and preview parity. Record manual coverage, measured performance, known limitations, and any follow-up issues.

**Done when:** the complete journey works from first upload through a verified download and project restore, accessibility alternatives are usable, and results and limitations are documented. Commit this final verified slice separately.
