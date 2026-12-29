# Device Mockup Asset Notes

These two initial scene images were generated specifically for this application with OpenAI ImageGen on 2026-11-23. They were not sourced from third-party mockup sites. The generated originals contained blank screens; the repo copies are compressed WebP scenes and smaller WebP previews.

The following scenes were generated for this application with OpenAI ImageGen on 2026-12-29, with blank screens for user content. They were not sourced from third-party mockup libraries. Their generated outputs are intended for inclusion in the application and user exports under the applicable OpenAI output terms; no attribution is required by the application. Repo copies are compressed WebP assets.

| Template | Source prompt summary |
| --- | --- |
| `phone-hand-01` | Unbranded portrait phone held in a bright interior, front-facing blank screen. |
| `tablet-desk-01` | Unbranded landscape tablet on a warm desk, front-facing blank screen. |
| `laptop-dark-01` | Unbranded angled dark laptop in a moody workspace, blank screen. |
| `tablet-isolated-01` | Isolated unbranded portrait tablet, front view, blank screen and transparent surroundings. |
| `phone-isolated-01` | Isolated unbranded landscape phone, front view, blank screen and transparent surroundings. |
| `desktop-desk-01` | Unbranded desktop monitor and tower on a bright desk, blank screen. |

| Template | Scene | Preview | Display corners (normalized) |
| --- | --- | --- | --- |
| `laptop-desk-01` | `laptop-desk-01/scene.webp` | `laptop-desk-01/preview.webp` | `(0.2194, 0.1387)`, `(0.7773, 0.1387)`, `(0.7773, 0.6338)`, `(0.2194, 0.6338)` |
| `monitor-room-01` | `monitor-room-01/scene.webp` | `monitor-room-01/preview.webp` | `(0.1654, 0.0713)`, `(0.8177, 0.1484)`, `(0.8255, 0.6758)`, `(0.1758, 0.7275)` |

The display geometry, screen aspect ratios, tags, and license notes are defined in `src/features/device-mockups/catalog-manifest.ts`. Keep those values aligned with the visible display area when replacing an asset. New catalog assets must also have distribution and export rights documented here.

## Adding or revising a template

1. Obtain or create a scene with documented rights for distribution and end-user exports. Record its source, attribution requirements, license, and permitted uses here and in the manifest. Never assume a third-party asset may be redistributed.
2. Place the high-resolution scene and a smaller, representative WebP preview in `public/mockups/<template-id>/`. Prepare a screen-space alpha mask and scene-sized foreground layer if the image needs them. For an isolated device, retain transparent surroundings and set `supportsBackground: true` in its manifest entry so users can choose a transparent, solid, or gradient background and an optional shadow. Leave this flag unset for full photographic scenes.
3. Add a manifest entry with a unique lowercase ID and positive integer version, device category, screen orientation, searchable tags, descriptive name, dimensions, screen aspect ratio, corner radius and normalized screen corners in top-left, top-right, bottom-right, bottom-left order. Provide layer paths when needed. Only use same-origin `/mockups/` paths or HTTPS images with CORS enabled.
4. Use the development calibration view to place the screen and export the metadata and a grid preview. Add the resulting values to the manifest. Run `npm run mockups:validate` before publishing to check metadata, unique ID/version pairs, asset availability, image dimensions and alpha layers. The command uses the project's TypeScript and Next.js image dependencies.
5. Review the preview and exported result with varied screenshots and orientations. Verify that the thumbnail represents the scene and that the file size and dimensions are appropriate. This review is deferred for the current implementation until the planned final verification phase.

When changing a scene or geometry in a way that could alter existing work, create a new version and retain the old manifest entry and its assets at immutable paths. The library shows the newest version, while projects and recovered drafts resolve their exact saved version. If a version or its assets are unavailable, the editor reports the problem instead of silently substituting another version. Restore those assets and the manifest entry to recover the project. Do not overwrite or delete old assets that projects may depend on.

## Generation prompts for the 2026-12-29 assets

- `phone-hand-01`: “Photorealistic unbranded smartphone held upright in one hand in a minimal softly lit interior, landscape-format scene. Phone screen faces the camera nearly straight on, with a flat solid light gray blank rectangular display with gently rounded corners, no UI, no text, no notch, fully unobstructed. Include the full phone, realistic hand and subtle surroundings, no logos or watermark. Designed to replace the blank screen with a screenshot.”
- `tablet-desk-01`: “Photorealistic unbranded tablet in landscape orientation resting on a clean warm desk, viewed almost straight on, landscape-format scene. Entire tablet visible, its screen an empty solid light gray rectangle with no UI, no text, no notch or objects covering it. Soft natural light, restrained props, no logos or watermark. Intended as a calibrated replaceable-screen mockup.”
- `laptop-dark-01`: “Photorealistic unbranded dark laptop on a dark modern workspace, viewed from a modest angle with entire laptop visible in a landscape-format photograph. Screen is a perfectly blank flat solid light gray rectangle, no UI, no text, no notch, fully unobstructed. Natural moody lighting, no logos or watermark. Intended as a calibrated replaceable-screen mockup.”
- `tablet-isolated-01`: “An isolated unbranded modern silver tablet in portrait orientation, straight-on front view, product photography, complete device centered with space around it, transparent background. Its display is a solid flat light gray blank rounded rectangle, no text, no icons, no notch, no logos, no watermark. Screen will be replaced with a screenshot.”
- `phone-isolated-01`: “An isolated unbranded modern dark smartphone in landscape orientation, straight-on front view, product photography, complete device centered with space around it, transparent background. Its display is a solid flat light gray blank rounded rectangle, no text, no icons, no notch, no logos, no watermark. Screen will be replaced with a screenshot.”
- `desktop-desk-01`: “Photorealistic unbranded modern desktop monitor with a computer tower on a neutral bright desk, landscape-format scene, front view with entire monitor visible. Screen is a solid flat light gray blank rectangle, no text, no UI, no notch, no logos, no watermark, nothing obscures the screen. Product screen will be replaced with a screenshot.”

## Calibration and layers

In development, open `/tools/device-mockups/calibrate` to load a bundled template. Adjust its corners by dragging the handles or entering normalized coordinates, set the screen aspect ratio and corner radius, and preview a high-contrast, light, or dark grid. Reset returns to the bundled definition. Scene and layer paths can point to assets under `/mockups/` or CORS-enabled HTTPS assets. Set the scene dimensions to match the image. Export downloads the validated template metadata; review and add it to the catalog separately. It does not modify the catalog or user projects. The calibration route is unavailable in production.

An optional `screenMaskSrc` is an alpha image mapped to the unwarped screen: opaque areas show content, transparent areas hide it. `screenMaskInvert` reverses that behavior. Use an optional transparent `foregroundSrc` at the exact scene dimensions to draw bezels or occluding objects above screen content; `foregroundOpacity` controls its strength. Templates without these layers continue to use their screen quadrilateral and corner radius. Both preview and export use the same renderer and layers. Avoid baking reflections into foregrounds if users should be able to adjust them separately.
