# GIF maker acceptance and optimization notes

## Checks completed

- On the local development server, loaded a synthetic 480 × 270, four-second MP4, trimmed it to three seconds, selected a square crop, added text, exported and downloaded the GIF. Independent inspection reported 270 × 270 pixels, 36 frames and 3.00 seconds. A decoded frame contained the caption.
- Loaded two synthetic images with different orientations, reordered them using the position control, set the first frame to 400 ms, duplicated another frame, and exported. Independent inspection reported three frames and 0.60 seconds. With text limited to 0–0.2 seconds, the decoded GIF showed it on the first 400 ms frame and not on the next two frames; GIF text timing changes at frame boundaries.
- Tried to add an unsupported text file to that image sequence; the editor showed an error and retained all three frames. Cancelled a video export while it was waiting for the encoder; the edit remained available.
- Inspected the video editor at a 390 × 844 browser viewport with dark appearance and checked the image editor at that viewport. The image editor did not show horizontal page overflow. This is desktop browser viewport emulation, not a mobile-device test.
- The GIF maker scoped TypeScript check passed. Its scoped ESLint check had no errors and two warnings about image elements used for local previews. The repository-wide type check reported errors in generated Next types and in other features with concurrent edits; those files were not changed as part of this work.

## Palette and frame-rate experiment

Using `gifenc` on two locally generated, 270 × 270, three-second fixtures at 12 fps, independently encoding each full frame without text produced the following. The color error is mean squared RGB error against each corresponding uncompressed frame; it is not a perceptual quality score. The 6 fps row samples every other frame and the error does **not** measure lost motion. One run per variant is exploratory, not a benchmark or a size guarantee.

| Synthetic fixture | Palette | Frames | GIF bytes | Mean squared RGB error |
| --- | ---: | ---: | ---: | ---: |
| Colorful moving test pattern | 256 | 36 | 323,172 | 2.59 |
| Colorful moving test pattern | 128 | 36 | 261,729 | 4.98 |
| Colorful moving test pattern | 64 | 36 | 202,301 | 11.65 |
| Colorful moving test pattern | 256 | 18 | 161,076 | 2.51 |
| Flat UI-style progress animation | 256 | 36 | 83,091 | 0.02 |
| Flat UI-style progress animation | 128 | 36 | 83,091 | 0.02 |
| Flat UI-style progress animation | 64 | 36 | 83,091 | 0.02 |
| Flat UI-style progress animation | 256 | 18 | 41,542 | 0.02 |

Palette reduction saved space on the colorful fixture and increased color error, but did not help the flat fixture. Reducing frame rate saved space in these examples while necessarily discarding motion samples. The existing frame-rate and output-size controls already expose that tradeoff; do not change palette defaults based on these two synthetic examples. Evaluate real videos, gradients, faces, text and screen recordings, including visual review and timing, before offering a palette option or changing defaults.

## Remaining work and decisions

- A lower-powered physical mobile device, real screen reader, multiple browser engines, reduced-motion settings, long and high-memory files, background behavior, and all cancellation stages still need testing. iOS simulators and Android emulators were unavailable on this machine. No before-change timing baseline was collected, so an app performance improvement cannot be quantified. Follow [the profiling protocol](performance-and-reliability.md) before revising limits.
- Text currently supports one single-line overlay, with color, size, outline, position and optional timing. Timing is evaluated at frame boundaries; color can differ in the encoded GIF because of palette quantization.
- Stickers, transitions and templates are deferred until user needs justify their complexity. Animated WebP, APNG and other formats require a separate implementation and target-platform compatibility testing; no additional format support is claimed.
- Source media and GIF processing remain local. Draft recovery is not implemented; see [the recovery investigation](local-draft-recovery.md). Video codec support and background processing depend on the browser.
