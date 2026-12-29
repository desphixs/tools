# GIF maker improvement plan

## Goal and approach

Make the GIF maker a fast, approachable visual editor: add media, preview the actual animation, adjust it, and export with confidence. Preserve local processing and accessible alternatives to dragging. Implement and verify each section in coherent slices, committing each verified slice separately. Start with a baseline: record load, scrubbing and export times, output size, and responsiveness for representative short and long videos, mixed-size images, and a lower-powered phone. Do not assume a performance bottleneck before measuring it.

## 1. Cleaner interface and responsive workflow

- Redesign the empty state around one prominent upload area with clear video and image choices, drag-and-drop, and a conventional file picker. Show supported formats and relevant limits near the action; handle unsupported files and partial failures with actionable messages.
- Reveal source-specific editing controls after media is loaded. Establish a clear hierarchy around preview, timeline and the primary export action; place less common settings in an accessible advanced section. Remove duplicate upload actions and unnecessary explanatory copy.
- Use the shared semantic tokens and components for light and dark themes, with restrained decoration, readable type, comfortable spacing, clear focus and feedback. Make file replacement and clearing deliberate and easy to find.
- On mobile, keep preview, timing controls and the primary action reachable without awkward nested scrolling. Check small and large screens, touch targets, zoom, keyboard use, screen readers and reduced motion. Every drag operation needs a keyboard and non-drag pointer alternative.
- Verify both source modes and empty, loading, error, editing and export states on desktop and mobile.

## 2. Accurate live preview and video trimming

- Build a preview that plays and loops the selected clip, reflects aspect ratio, fit and crop, and responds immediately when settings change. Provide play, pause, seek and a clear current time; distinguish a responsive editing preview from the final encoded GIF where color or frame rate may differ.
- Replace disconnected trim controls with a thumbnail timeline, playhead and start/end handles. Seek when clicking or adjusting the range; show selection duration. Retain precise time inputs and keyboard-accessible controls, and handle short clips, long sources and boundary changes predictably.
- Show a crop boundary and allow repositioning the crop with pointer, keyboard and explicit controls. Preview the same crop and fit used in export. Keep original aspect, contain and fill options clear.
- Verify preview and export agree on range, orientation, crop and timing with portrait and landscape videos, including seeking near the end and clips at the supported limits.

## 3. Image sequence editing

- Play the image sequence in the same preview with its selected timing, crop and fit. Provide playback controls and a visible selected frame.
- Allow adding files to an existing sequence, removing and duplicating individual frames, and reordering with drag, keyboard and non-drag controls. Keep selection stable as frames move; handle invalid files and capacity limits without discarding the existing sequence.
- Support per-frame duration as well as an easy shared duration applied to all frames. Show total duration and communicate when a frame differs from the shared value. Ensure preview and export use identical ordering and timings.
- Verify mixed dimensions, transparency behavior, ordering, duplicate frames, limits and keyboard operation. Preserve the current sequence if an addition fails.

## 4. Export quality, feedback and recovery

- Before export show dimensions, frame count and an explicitly approximate file size where a useful estimate is possible. Offer simple smaller-file, balanced and higher-quality presets, with advanced controls for frame rate, dimensions and looping. Explain the quality, size and speed tradeoffs in plain language.
- Retain cancellation and worker-based encoding. Show meaningful preparation, frame-processing and encoding stages with accurate progress where available. On failure provide an actionable explanation and retry while preserving the edit.
- Make the finished GIF and its actual size, dimensions and duration prominent. Allow downloading, changing settings and regenerating without losing the source. Prevent a previous result from being mistaken for the current settings; preserve or clearly mark it as outdated when practical.
- Add a navigation warning for an unsaved active edit. Investigate optional local draft recovery separately, with explicit storage limits, privacy and cleanup behavior; do not promise recovery until it is implemented and tested.
- Test cancellation at each stage, retry, repeated exports, resource cleanup, invalid media and output playback in common viewers. Preserve local processing and explain any browser compatibility limits.

## 5. Performance, limits and reliability

- Profile source loading, thumbnail generation, timeline interaction, preview and export against the baseline. Investigate sequential video seeking and canvas work only where measurements identify a bottleneck. Keep the interface responsive, bound memory use, clean up workers and object URLs, and avoid redundant decoding or renders.
- Review the current 10-second, 15 fps, 640 px and 30-image limits against measured browser and device capabilities. Clearly communicate limits before a user hits them; adjust them only when testing shows the experience remains reliable. Consider adaptive limits or graceful warnings for large workloads.
- Check long videos, large and mixed-size images, low-memory devices, unsupported codecs, background tabs and interrupted operations. Measure before and after with the same media and devices; record remaining limitations rather than claiming a speed improvement without evidence.

## 6. Differentiation and completion

- After the core workflow is reliable, add optional text overlays with placement, styling and timing controls; keep them legible and editable through keyboard and non-drag controls. Evaluate stickers, transitions and templates as later enhancements based on actual user needs, without crowding the main workflow.
- Evaluate GIF optimization options such as palette and frame reduction, and compare size and visual quality on representative content. Consider additional animated formats only as a separate, tested extension with clear compatibility guidance. Preserve the local-first privacy advantage.
- Complete an end-to-end acceptance pass: upload video and images, trim or reorder, preview, crop, change timing, export, download and inspect the result. Include desktop and mobile, light and dark, keyboard and screen-reader checks, failure recovery and performance comparisons. Document supported formats, constraints and any outstanding issues.
