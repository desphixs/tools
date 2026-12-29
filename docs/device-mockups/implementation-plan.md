# Device Mockups improvement plan

## Goal and delivery order

Make Device Mockups a polished, dependable tool for turning screenshots and screen recordings into realistic device imagery. Deliver the work in the order below: accurate rendering first, then a curated library, a cleaner editing experience, flexible output, and finally multi-device and video workflows. Each phase should leave the tool usable and preserve existing projects where possible.

The current foundation includes two photographic scenes, screenshot upload and crop controls, project files and local draft recovery, and PNG/JPEG export. The current screen quadrilaterals are fixed template data, while crop controls move the source image within that screen. Treat screen calibration and crop as separate concerns.

## 1. Accurate screen placement and realistic rendering

- Recalibrate the laptop and monitor screen boundaries against the original full-resolution assets. Use a contrasting grid and inspect all four edges, corners, perspective, and the final exported image.
- Extend the template model to support a screen mask and optional foreground overlay. Let bezels, rounded corners, camera cutouts, and objects in front of the screen cover the inserted content naturally. Keep the current quadrilateral representation usable for existing templates.
- Add optional, individually adjustable reflection and lighting layers, including subtle brightness and color blending. Keep text legible and allow users to turn the effects off.
- Improve edge anti-aliasing and compositing, especially for angled screens. Check for halos, seams, clipping, and distortion at preview and export resolutions. Keep preview and export visually consistent.
- Build an internal template calibration view: load a scene and test grid; adjust four screen corners, aspect ratio, mask, and overlay; preview the result; and save or export validated template metadata. Include keyboard or numeric alternatives to dragging and reset controls. Keep this authoring workflow separate from normal crop controls.
- Add meaningful rendering checks for geometry, masks, and representative exports. Visually review both existing scenes with light, dark, and high-contrast screenshots, including mismatched aspect ratios.

**Done when:** both existing scenes fit cleanly at their edges and corners, overlays and effects behave as intended, and exported output matches the preview.

## 2. Expand and manage the mockup library

- Add a curated initial collection of phones, laptops, tablets, monitors, and desktop workspaces. Cover front-on and angled views, portrait and landscape where appropriate, hand-held and desk scenes, light and dark devices, and clean isolated devices as well as lifestyle photography.
- For each template, prepare a high-resolution source, a clear thumbnail, calibrated screen geometry and aspect ratio, screen mask, and any foreground or reflection layers. Record source, attribution, license, permitted uses, and provenance; only include assets that can be used and distributed in the product.
- Move template metadata into a maintainable manifest or equivalent catalog boundary. Validate IDs, dimensions, asset availability, geometry, masks, categories, and version information before templates are published. Document the complete asset preparation and calibration process.
- Version template definitions and retain or migrate old versions deliberately so saved projects continue to render as expected. Define clear behavior when an asset or version is unavailable.
- Add search, device category and orientation filters, useful scene tags such as clean, desk, hand-held, and dark, and locally saved favorites. Make thumbnails large enough to judge the device and scene. Provide clear empty and loading states.
- Review the collection for consistent quality, variety, performance, and truthful previews. Optimize thumbnails and load full-resolution scene assets on demand.

**Done when:** new templates can be added and validated without renderer changes, the initial collection covers the agreed device categories, and saved projects remain dependable across catalog updates.

## 3. Cleaner UI and a faster editing workflow

- Refine the editor into a clean, modern workspace with a clear hierarchy: choose a scene, add content, adjust it, and export. Use shared semantic theme tokens and component styles, readable typography, comfortable spacing, restrained decoration, and consistent light and dark themes.
- Make upload, paste, drop, replace, and remove easy to discover. Offer a sample screenshot and a clear first-use state so users can try a mockup immediately without uploading a file.
- Improve crop editing with a useful crop preview, fill and fit options, zoom, center and reset controls, and precise position adjustments. In fill mode, constrain panning where needed to prevent unintended empty screen areas; allow intentional blank space in fit mode. Explain cropping and show actionable errors when input cannot be used.
- Preserve undo/redo and draft recovery across the improved workflow. Make the selected template, editing state, processing state, and export availability clear. Review the current filter label and other copy for concise, human-readable language.
- Design desktop, tablet, and mobile layouts deliberately: keep common actions visible, group advanced options, and ensure the preview and controls remain usable without excessive scrolling. Provide keyboard operation, visible focus, accessible labels, and non-dragging pointer alternatives for all drag actions.
- Keep rendering responsive during adjustments. Profile large images and slower devices; use appropriate preview resolution, caching, scheduling, or worker-based processing where needed, without changing final output quality.
- Test the complete first-use and returning-user journeys, including upload errors, replacing content, changing templates, undo/redo, recovery, and reopening a project. Review with keyboard and touch as well as pointer input.

**Done when:** a new user can create a good-looking mockup quickly, common controls are easy to find on desktop and mobile, and the interface provides clear feedback throughout.

## 4. Backgrounds, export, and portability

- For isolated devices, support transparent backgrounds and customizable solid colors, gradients, and optional shadows. Keep full photographic scenes intact unless a template explicitly supports background customization.
- Add output presets for common social, presentation, and website uses, with explicit pixel dimensions, aspect ratio, and a custom-size option where practical. Offer appropriate fit and crop controls for the composition.
- Retain PNG and JPEG export and select formats appropriate to transparency. Show output dimensions and quality choices clearly. Explain that scaling a photographic scene to 2× increases pixel dimensions but does not add original photographic detail.
- Verify transparent edges, color, masks, and scene layering in exported files. Handle memory limits, large outputs, failed downloads, and unsupported browser capabilities with actionable feedback.
- Update project serialization and validation for new background, effect, and template settings. Preserve existing project files and drafts through migrations or explicit compatibility handling; test save, reopen, recovery, and missing-template scenarios.

**Done when:** users can export predictable, visually consistent files for common destinations and reopen their projects without losing supported settings.

## 5. Multi-device compositions and batch creation

- Add a composition model that supports multiple device instances, each with its own template, screenshot, crop, and effects. Define layer order and independent selection, replacement, duplication, and removal.
- Provide straightforward move, resize, and alignment tools, with numeric and keyboard alternatives to dragging, snapping that can be disabled, and sensible presets for common device arrangements. Keep small-screen editing usable.
- Support shared backgrounds and shadows while preserving each template's screen masks and foreground layers. Ensure preview and export use the same composition rules.
- Add batch creation: apply one screenshot to multiple selected compatible templates, review results and crops, and download the output together. Show progress and handle individual failures without discarding successful results.
- Extend project storage, versioning, undo/redo, and recovery to compositions and batches. Test different screen aspect ratios, device counts, output sizes, and memory constraints.

**Done when:** users can build and reopen a multi-device composition and generate a reviewed set of mockups from one screenshot reliably.

## 6. Video mockups and release verification

- Add screen recording input after still-image rendering is stable. Define supported video formats, duration and size limits, browser requirements, and clear privacy and processing behavior.
- Reuse calibrated screen geometry, masks, foreground layers, and lighting for video frames. Provide playback, trim, crop, fit, and poster-frame controls; maintain timing and audio only where the chosen export format and browser support it.
- Export an appropriate video or animation format with progress, cancellation, resource limits, and clear failure messages. Verify quality, timing, memory use, and behavior across supported browsers and devices.
- Before each release, run relevant automated checks and manual visual reviews for both themes, responsive layouts, keyboard access, preview/export consistency, template loading, project compatibility, recovery, and performance. Use representative screenshots and recordings, including edge cases.
- Ship in coherent, verified slices. Document supported formats and limitations, template licensing, authoring instructions, migrations, and any deferred work. Review the result against real user tasks before expanding the catalog or feature set further.

**Done when:** video mockups produce reliable, realistic output on supported platforms and the full tool has passed the release checks above.
