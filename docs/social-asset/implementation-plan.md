# Social assets and mockups: implementation plan

## Goal and scope

Make it easy to turn one source image into a consistent social asset pack, review every output, and present selected assets in realistic device mockups. Improve the existing Social Asset Pack and Device Mockups tools together, including a cleaner interface, reliable exports, and an extensible mockup library. Treat app store screenshots and other new placements as catalog additions whose specifications must be verified before release.

The current exporter has four placements and a four-output limit. Device Mockups has two bundled scenes with manually defined screen geometry. It already supports perspective rendering, fit and fill, zoom, pan, keyboard adjustment, project files, and image export. Preserve these capabilities and existing projects while extending them.

## 1. Establish the baseline and fix screen alignment

**Implementation status:** screen geometry and compositing support have been implemented, and calibration inputs and a browser regression harness have been added. End-to-end baseline, visual calibration review, automated checks, and preview/export verification are deferred until the final section at the user's request. Do not treat the alignment or exports as verified until those checks are complete.

- [ ] Exercise both tools end to end with representative images; record existing behavior, mobile and desktop issues, performance, and export results. Preserve user drafts during testing.
- [ ] Inspect each existing mockup at native resolution using a high-contrast grid, edge lines, and distinct corner markers. Calibrate all four screen corners, screen aspect ratio, and corner radius against the visible display; check for distortion, exposed screen, and bezel overlap.
- [ ] Extend the template and renderer to support a precise screen mask and optional foreground overlay. Use them for irregular edges, rounded screens, notches, reflections, or foreground objects where required. Retain the existing perspective mapping and provide a compatible path for existing templates and projects.
- [ ] Check anti-aliasing and seams, transparency, and compositing at both preview and export sizes. Confirm that the same calibrated geometry is used in both.
- [ ] Add meaningful renderer and geometry tests, plus visual regression fixtures for both bundled scenes. Manually inspect light, dark, transparent, portrait, and landscape images at 1× and 2× export.

**Done when:** both existing screens fit convincingly at their edges, preview and export agree, and regression coverage catches alignment changes. Fit, fill, zoom, and pan continue to adjust the screenshot without changing template geometry.

## 2. Build a scalable mockup library

**Implementation status:** the catalog now includes 16 curated scenes, including a two-screen scene that repeats the same screenshot and crop. The manifest, catalog validation, calibration tools, filters, and browser-local custom scenes are in place. Scene geometry, asset checks, accessibility, performance, and export review remain unverified until the final section. Custom scenes are stored only in the current browser and are not embedded in project files; independent content per screen is not yet supported.

- [ ] Define a versioned template manifest with stable IDs, device category, orientation, scene dimensions, screen geometry, aspect ratio, optional masks and overlays, thumbnail, descriptive tags, and asset provenance and usage rights. Validate missing assets, invalid geometry, dimensions, and duplicate IDs.
- [ ] Create an internal authoring and calibration workflow: import scene and assets, set screen corners by pointer and keyboard, zoom and nudge precisely, preview test patterns and real screenshots, and export or save a validated manifest. Include a visual checklist before publishing a template.
- [ ] Grow the curated library in stages toward roughly 15–20 quality scenes: phones, tablets, laptops, monitors, portrait and landscape screens, front-on and angled views, light and dark settings, and selected multi-device compositions. Add multi-screen support to the model and renderer before offering those scenes.
- [ ] Produce or acquire scene assets with explicit rights for app distribution and user exports; document provenance and license terms alongside each asset. Compress scenes and thumbnails without visible degradation, and load them on demand.
- [ ] Add searchable cards and filters for device, orientation, style, and screen count; consider favorites and recent scenes once the catalog warrants them. Provide clear loading, empty, and error states.
- [ ] In a later slice, let users import a scene, define its screen area, and save a custom template locally. Keep custom templates distinct from the curated catalog and make their portability and limitations clear.

**Done when:** a new template can be added and verified without editing rendering logic, curated scenes have documented rights, and the library is easy to browse.

## 3. Expand social packs and connect the workflow

**Implementation status:** the catalog includes the original placements, two LinkedIn ad sizes, and iPhone and iPad App Store sizes. Pack selection supports up to 12 outputs and 64 megapixels total, subject to a 16-megapixel per-image and 100 MB archive limit. These limits are provisional, not performance measurements. Whole-pack previews include quality warnings and per-size focal controls. A locally stored, 24-hour transfer connects the selected placement to the single mockup editor or batch studio. The studio supports per-scene crop review, progress, partial results, and a ZIP. Brand presets are stored locally and project format version 2 carries them; version 1 projects remain readable. Testing, browser performance measurements, and end-to-end verification remain deferred until section 5.

The generic design inset is not a platform safe zone. No platform-specific safe-zone overlay has been added without a verified applicable specification. App Store selections currently require JPEG export to guarantee an opaque image; platform file-size limits may require lowering JPEG quality. Custom presets and transfers depend on browser storage, and projects exceeding 72 MB must be reduced before saving.

Specifications reviewed on 2026-12-29: [Pinterest standard image ads](https://help.pinterest.com/en/business/article/pinterest-product-specs), [YouTube thumbnails](https://support.google.com/youtube/answer/72431?hl=en), [LinkedIn single image ads](https://www.linkedin.com/help/linkedin/answer/a427596/), and [Apple screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications). Recheck these sources when releasing or changing placements.

- [ ] Audit existing placement sizes, formats, and platform behavior against current official sources. Add useful social and app store placements incrementally, recording source links and verification dates. Avoid implying that a generic safe inset is an official platform safe area.
- [ ] Replace the fixed four-output assumption throughout selection, validation, preview, persistence, project import, ZIP creation, and export. Set practical per-image, total-pixel, memory, and archive limits based on measured browser performance; explain limits in the UI.
- [ ] Improve the whole-pack view so users can compare selected outputs, see crop loss, upscaling and text-fit warnings, and open each variant for direct focal-point and per-placement adjustments. Add platform-specific safe-area overlays only where verified, clearly labeled and preview-only.
- [ ] Add a “Send to mockup” action for a selected rendered asset. Transfer the image and useful source context through a typed, local boundary; let users return to their pack without losing edits. Define behavior for large images, unavailable storage, and stale transferred assets.
- [ ] Support selecting multiple mockup scenes and exporting a batch ZIP. Show each scene's crop and allow adjustments before export; report per-item progress and failures, with retry or partial-download options.
- [ ] Add reusable local brand presets for logo, colors, font, and preferred placements, with a clear way to edit, reset, and carry them in portable project files. Version project data and provide migrations or explicit compatibility errors for older files.

**Done when:** a user can create and review a larger pack, move an output to a mockup, and export a reviewed set without re-uploading or losing work.

## 4. Cleaner, more intuitive interface

**Implementation status:** the social editor prioritizes size selection and active editing, groups presets and advanced options, exposes save and export blockers, and provides mobile section navigation. Mockup browsing keeps common filters visible, groups additional filters, labels the selected scene, and protects navigation away from undownloaded work. Crop controls retain keyboard and numeric alternatives. The existing optional screen lighting can be adjusted or reset. Template-specific reflections remain deferred until screen geometry has been visually verified in section 5; no unverified reflection assets have been introduced. Keyboard, touch, contrast, responsive layout, and end-to-end reviews have not been run at the user's request.

- [ ] Review both tools as a single journey. Establish a consistent hierarchy: source and placement selection, large preview, essential editing controls, then export. Group advanced controls progressively and reduce redundant explanatory text.
- [ ] Refine spacing, typography, card density, labels, visual states, and alignment using the project's shared semantic tokens and components. Support light and dark themes and avoid decorative effects that distract from the work.
- [ ] Make current selection, crop mode, unsaved changes, loading, errors, and completed exports immediately clear. Use concise labels and actionable error messages.
- [ ] Design desktop and mobile layouts deliberately: preserve a useful preview, keep common actions reachable, and make dialogs and panels usable at small widths. Provide keyboard and non-dragging pointer alternatives for every drag interaction, visible focus, accessible names, and sufficient contrast.
- [ ] Add realistic template-specific reflections or lighting only after geometry is accurate; make the effect optional or adjustable and ensure it does not obscure the artwork.
- [ ] Test the complete flow with keyboard, touch, and pointer, and review real content at common viewport sizes. Refine from findings rather than adding controls by default.

**Done when:** users can understand the next action, review their work, and export on desktop or mobile without relying on drag gestures.

## 5. Export quality, reliability, and delivery

**Implementation status:** social exports show progress, allow cancellation between rendering or ZIP steps, and retain completed images for a partial ZIP. ZIP creation processes checksums in chunks and avoids constructing an additional full archive buffer. Mockup export and batch crop panels estimate source upscaling; batch export shows count, size and format, and supports cancellation and completed downloads. Cancellation cannot interrupt a canvas render already in progress. Limits remain provisional until measured on representative devices.

**Quick checks, 2026-12-29:** `npm run mockups:validate` passed for 16 template versions. The browser regression page passed its checks for the two original scenes, output scales, masks, and foreground compositing. `npm run typecheck` failed on missing route exports in generated `.next/types/validator.ts`. Repository-wide lint was stopped because it was processing generated Cloudflare output; feature-scoped lint reported 27 errors and 10 warnings across the existing mockup and social feature trees. No build was run.

At the user's request, stop after the quick checks. Still required: resolve or isolate the generated route type errors and lint findings; verify ZIPs, cancellation, imports, presets, transfers, storage failures, draft recovery, performance and memory; review representative exports and screen geometry at native size; and review desktop/mobile, themes, keyboard and touch. Template-specific reflections remain conditional on that geometry review. The browser regression checks are not a substitute for visual alignment review.

- [ ] Show output count, dimensions, format, and progress before or during export. Add a mockup source-resolution warning and preserve existing social-pack upscaling and crop warnings. Explain transparency and quality choices where relevant.
- [ ] Keep previews responsive as packs and mockups grow: measure rendering and memory use, avoid unnecessary full-resolution rerenders, and consider worker-based rendering if measurements justify it. Handle cancellation, failed assets, storage limits, and recoverable partial failures without losing edits.
- [ ] Verify downloaded files, filenames, folder structure, dimensions, image quality, and ZIP contents. Test recovery, project round trips, migrations, and browser-storage failure states; ensure downloaded projects remain a practical backup.
- [ ] Deliver in coherent commits: alignment and tests; template authoring and library; catalog and workflow; interface refinement; batch export and final reliability checks. Update documentation and asset rights with each relevant slice.
- [ ] Before release, run appropriate automated checks and end-to-end manual tests across supported browsers, screen sizes, themes, and input methods. Inspect representative exports at full resolution and record any remaining limitations.

**Done when:** exports match reviewed previews, failure states preserve work and explain recovery, and the expanded workflow has been verified end to end.
