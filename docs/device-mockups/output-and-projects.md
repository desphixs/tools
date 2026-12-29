# Device Mockups output and project files

Isolated device templates support solid and gradient colors, transparent backgrounds, and a device shadow. A template must explicitly opt in with `supportsBackground`; photographic scenes retain their original background. Transparent output uses PNG. JPEG is available for opaque output with adjustable quality.

Output presets include the original scene size, social square, story, presentation, website, and custom dimensions. Fit shows the entire scene; Fill crops the scene to cover the output. Scene position controls change which part of the scene appears within the output, independently of the screenshot crop. The preview uses the same output layout and background settings as export, at a reduced resolution.

Exports are limited to 4096 pixels per side and 16,777,216 pixels in total. An especially wide or tall Fill crop can require an intermediate image larger than the output; the renderer rejects intermediate images over 32 million pixels or 8192 pixels per side. Choose a smaller size or Fit if that limit is reached. A 2× scene export adds pixels, not original photographic detail. Browser memory and supported image encoders can impose lower limits.

Projects remain version 1. Files and browser drafts created before these output controls load with the original scene-size, neutral-background, PNG defaults. New background, output, format, and quality settings are stored with the composition. Bundled templates are identified by exact ID and version; restore missing catalog versions and assets before reopening older projects.

Projects using locally created custom templates embed their scene and template metadata when the complete project fits the 80 MB limit. On another device, opening such a project installs the missing custom template into local browser storage. An existing custom template with the same ID but different content is not overwritten. If storage is unavailable or full, free space or use a browser with local storage enabled and retry. Older projects without an embedded custom template still require that template to exist locally. Screenshots and custom scenes are limited to 40 MB each, and embedding increases project size because image data is encoded as text.

Browsers do not confirm that a download was saved. The editor reports when a download starts and retains the recovery draft and unsaved state; check the browser's downloads before leaving. Export and project reopening, transparency, rendering consistency, memory behavior, and compatibility checks are deferred to the final verification phase.
