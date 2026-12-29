# Additional scene provenance

The seven scenes below were generated for this application with OpenAI ImageGen on 2026-12-29. They were created as original unbranded mockups with blank screens; the application may distribute the generated outputs and include them in user exports under the applicable OpenAI output terms. No third-party mockup images were used. The repository stores compressed WebP scenes and smaller WebP previews.

| Template | Generation brief |
| --- | --- |
| `office-laptop-01` | Unbranded laptop in a modern office, straight-on blank screen. |
| `dark-monitor-01` | Unbranded monitor on a dark desk, straight-on blank screen. |
| `portrait-tablet-desk-01` | Portrait tablet on a warm desk, blank screen. |
| `bright-laptop-01` | Laptop in a bright studio, blank screen. |
| `dark-landscape-phone-01` | Landscape phone on a dark table, blank screen. |
| `home-monitor-01` | Monitor in a neutral home office, blank screen. |
| `bright-phone-01` | Upright phone on a bright desk, blank screen. |
| `laptop-monitor-01` | Laptop and monitor side by side in an office, both with blank screens. |

Geometry is maintained in `src/features/device-mockups/extra-scenes.ts`. The coordinates are initial authoring values; the full-size calibration and export review are deferred to the final verification phase.

The two-screen scene repeats the same screenshot and crop on both screens. The primary monitor controls the crop; independent screen content is not yet supported.
