# Deferred mockup checks

These browser checks are intentionally not run during the current implementation phase. When verification resumes, start the development server and open `/tools/device-mockups/regression`; select **Run checks** and record the result. The route is unavailable in production. The checks cover both bundled scene geometries and render scales, plus synthetic mask, inverse-mask and foreground compositing. They do not replace visual review of screen boundaries or preview/export comparison with the fixtures in `public/mockups/fixtures`.

For visual regression, render each fixture in each bundled scene, at 1× and 2×, and inspect alignment, crop, edge coverage, transparency and seams. Save approved outputs as reference images only after review; compare subsequent renders against those references with an appropriate tolerance for browser rendering differences.
