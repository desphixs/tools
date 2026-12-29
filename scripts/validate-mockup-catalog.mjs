// Run explicitly before publishing a catalog update: npm run mockups:validate
import { readFile, realpath } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const sharp = require("sharp");

async function loadModule(relativePath, dependencies = {}) {
  const source = await readFile(resolve(root, relativePath), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function("exports", "module", "require", code)(module.exports, module, (name) => {
    if (!(name in dependencies)) throw new Error(`Unexpected catalog dependency: ${name}`);
    return dependencies[name];
  });
  return module.exports;
}

async function imageMetadata(source) {
  if (source.startsWith("/mockups/")) {
    const publicDir = await realpath(resolve(root, "public", "mockups"));
    const file = await realpath(resolve(root, "public", `.${source}`));
    if (!file.startsWith(publicDir + sep)) throw new Error("Asset escapes the mockups directory");
    return sharp(file).metadata();
  }
  const response = await fetch(source, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return sharp(Buffer.from(await response.arrayBuffer())).metadata();
}

const extraScenes = await loadModule("src/features/device-mockups/extra-scenes.ts");
const manifest = await loadModule("src/features/device-mockups/catalog-manifest.ts", { "./extra-scenes": extraScenes });
const { validateTemplate } = await loadModule("src/features/device-mockups/catalog.ts", { "./catalog-manifest": manifest });
const seen = new Set();
const errors = [];
for (const template of manifest.catalogEntries) {
  const key = `${template.id}@${template.version}`;
  if (seen.has(key)) errors.push(`${key}: duplicate ID and version`);
  seen.add(key);
  if (!validateTemplate(template)) { errors.push(`${key}: invalid metadata or screen geometry`); continue; }
  for (const [kind, source] of Object.entries({ scene: template.sceneSrc, preview: template.previewSrc, mask: template.screenMaskSrc, foreground: template.foregroundSrc })) {
    if (!source) continue;
    try {
      const metadata = await imageMetadata(source);
      if (!metadata.width || !metadata.height) throw new Error("Missing image dimensions");
      if ((kind === "scene" || kind === "foreground") && (metadata.width !== template.sceneWidth || metadata.height !== template.sceneHeight)) throw new Error(`Expected ${template.sceneWidth}×${template.sceneHeight}, got ${metadata.width}×${metadata.height}`);
      if ((kind === "mask" || kind === "foreground") && !metadata.hasAlpha) throw new Error("Layer needs an alpha channel");
    } catch (error) { errors.push(`${key} ${kind}: ${error instanceof Error ? error.message : String(error)}`); }
  }
}
if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; }
else console.log(`Validated ${manifest.catalogEntries.length} template versions and their assets.`);
