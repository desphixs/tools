# GIF maker performance and reliability follow-up

Section 5's measurements and device checks are deferred until the final implementation section. No performance baseline or before-and-after numbers have been collected, and the current limits have not been validated against a device matrix. Do not raise limits or claim a speed improvement on the basis of the changes made so far.

## Measurement protocol

Use the same local source files, output settings, browser versions and devices for the baseline and subsequent runs. Record device model, operating system, browser, available memory where observable, power mode, source characteristics, visibility state, and whether the run is cold or warm. Repeat runs and record individual results rather than only the best result. Never upload private media as part of this work.

Capture time to load a source, time until timeline thumbnails appear, responsiveness while moving the trim handles and playhead, image-sequence preview responsiveness, export duration by stage, output dimensions and bytes, and peak memory where the browser exposes it. Record hangs, errors, cancelled operations and the practical limitations of each measurement. Compare using the same fixture and settings; investigate sequential video seeking and canvas rendering only when the profile identifies them as meaningful costs.

## Fixtures and scenarios

- Short and long MP4 and WebM videos, including portrait and landscape, a clip near the end, mixed codecs and an unsupported codec.
- One image, mixed dimensions and transparency, and sequences near the 30-frame, byte and pixel limits; include a failed addition to an existing sequence.
- The current maximum output size, frame rate and clip length, plus smaller output presets. Check both desktop and a lower-powered mobile device.
- Background and foreground tabs, loading and export cancellation, navigation during work, failed decoding, repeated exports and replacing or clearing sources. Observe cleanup of worker, media elements and object URLs.

After gathering results, assess the 10-second, 15 fps, 640 px and 30-frame limits against failures, latency and memory pressure. Keep them unchanged until evidence supports a safe adjustment; consider device-specific warnings or adaptive limits only if the measurements justify them. Record any unsupported browsers, remaining failures and the actual evidence behind decisions in this document or the final acceptance report.
