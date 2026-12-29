# Device Mockup Asset Notes

These two initial scene images were generated specifically for this application with OpenAI ImageGen on 2026-11-23. They were not sourced from third-party mockup sites. The generated originals contained blank screens; the repo copies are compressed WebP scenes and smaller WebP previews.

The following scenes were generated for this application with OpenAI ImageGen on 2026-12-29, with blank screens for user content. They were not sourced from third-party mockup libraries. Their generated outputs are intended for inclusion in the application and user exports under the applicable OpenAI output terms; no attribution is required by the application. Repo copies are compressed WebP assets.

| Template | Source prompt summary |
| --- | --- |
| `phone-hand-01` | Unbranded portrait phone held in a bright interior, front-facing blank screen. |
| `tablet-desk-01` | Unbranded landscape tablet on a warm desk, front-facing blank screen. |
| `laptop-dark-01` | Unbranded angled dark laptop in a moody workspace, blank screen. |

| Template | Scene | Preview | Display corners (normalized) |
| --- | --- | --- | --- |
| `laptop-desk-01` | `laptop-desk-01/scene.webp` | `laptop-desk-01/preview.webp` | `(0.2194, 0.1387)`, `(0.7773, 0.1387)`, `(0.7773, 0.6338)`, `(0.2194, 0.6338)` |
| `monitor-room-01` | `monitor-room-01/scene.webp` | `monitor-room-01/preview.webp` | `(0.1654, 0.0713)`, `(0.8177, 0.1484)`, `(0.8255, 0.6758)`, `(0.1758, 0.7275)` |

The display geometry and screen aspect ratios are defined in `src/features/device-mockups/catalog.ts`. Keep those values aligned with the visible display area when replacing an asset. These images were generated for use in the application and in user exports; new catalog assets must also have distribution and export rights documented here.

## Calibration and layers

In development, open `/tools/device-mockups/calibrate` to load a bundled template. Adjust its corners by dragging the handles or entering normalized coordinates, set the screen aspect ratio and corner radius, and preview a high-contrast, light, or dark grid. Reset returns to the bundled definition. Scene and layer paths can point to assets under `/mockups/` or CORS-enabled HTTPS assets. Set the scene dimensions to match the image. Export downloads the validated template metadata; review and add it to the catalog separately. It does not modify the catalog or user projects. The calibration route is unavailable in production.

An optional `screenMaskSrc` is an alpha image mapped to the unwarped screen: opaque areas show content, transparent areas hide it. `screenMaskInvert` reverses that behavior. Use an optional transparent `foregroundSrc` at the exact scene dimensions to draw bezels or occluding objects above screen content; `foregroundOpacity` controls its strength. Templates without these layers continue to use their screen quadrilateral and corner radius. Both preview and export use the same renderer and layers. Avoid baking reflections into foregrounds if users should be able to adjust them separately.
