import { MAX_PROJECT_BYTES, MAX_SOURCE_DIMENSION, MAX_SOURCE_PIXELS, MAX_UPLOAD_BYTES, validateProjectFile, type MockupAsset, type MockupTemplate } from "../model";
import { blobToDataUrl, dataUrlToBlob } from "../storage";
import { loadMockupImage } from "../render";
import { sameEmbeddedTemplate, validateEmbeddedTemplate } from "../project-template";
import { outputLayout, outputSize } from "../output";
import { MAX_STUDIO_DIMENSION, newLayer, newStudioDocument, pruneAssets, validStudioDocument, type StudioDocument } from "./model";

type PortableAsset = Omit<MockupAsset, "blob"> & { dataUrl: string };
type StudioFile = { kind: "device-mockup-studio"; version: 1; document: Omit<StudioDocument, "assets"> & { assets: PortableAsset[] }; customTemplates: MockupTemplate[] };

export async function writeStudioProject(document: StudioDocument, templates: readonly MockupTemplate[]): Promise<Blob> {
  const doc = pruneAssets(document);
  if (!validStudioDocument(doc)) throw new Error("This composition contains invalid settings and cannot be saved.");
  const settings = [...doc.layers.map((item) => item.settings), ...doc.batchItems.map((item) => item.settings)];
  const customTemplates: MockupTemplate[] = [];
  for (const item of settings) {
    const template = templates.find((t) => t.id === item.templateId && t.version === item.templateVersion);
    if (!template) throw new Error(`Mockup ${item.templateId} is unavailable. Restore it before saving.`);
    if (template.id.startsWith("custom-") && !customTemplates.some((t) => t.id === template.id && t.version === template.version)) {
      if (!validateEmbeddedTemplate(template)) throw new Error("A custom mockup cannot be included in this project.");
      customTemplates.push(template);
    }
  }
  const estimatedSize = doc.assets.reduce((sum, asset) => sum + Math.ceil(asset.blob.size / 3) * 4, 0) + customTemplates.reduce((sum, template) => sum + template.sceneSrc.length * 2, 0);
  if (estimatedSize > MAX_PROJECT_BYTES - 100000) throw new Error("The project is too large to save. Use smaller screenshots or custom scenes.");
  const assets = await Promise.all(doc.assets.map(async ({ blob, ...asset }) => ({ ...asset, dataUrl: await blobToDataUrl(blob) })));
  const file: StudioFile = { kind: "device-mockup-studio", version: 1, document: { ...doc, assets }, customTemplates };
  const result = new Blob([JSON.stringify(file)], { type: "application/json" });
  if (result.size > MAX_PROJECT_BYTES) throw new Error("The project exceeds 80 MB. Use smaller screenshots or custom scenes.");
  return result;
}

async function restoreAsset(raw: PortableAsset): Promise<MockupAsset> {
  const blob = await dataUrlToBlob(raw.dataUrl);
  if (blob.size > MAX_UPLOAD_BYTES || blob.type !== raw.mimeType) throw new Error("A project screenshot is unsupported or exceeds 40 MB.");
  const url = URL.createObjectURL(blob);
  try {
    const image = await loadMockupImage(url);
    if (image.width !== raw.width || image.height !== raw.height || image.width > MAX_SOURCE_DIMENSION || image.height > MAX_SOURCE_DIMENSION || image.width * image.height > MAX_SOURCE_PIXELS) throw new Error("A project screenshot has invalid dimensions.");
  } finally { URL.revokeObjectURL(url); }
  const { dataUrl: ignored, ...metadata } = raw;
  void ignored;
  return { ...metadata, blob };
}

export async function readStudioProject(file: File, available: readonly MockupTemplate[]): Promise<{ document: StudioDocument; templates: MockupTemplate[] }> {
  if (file.size > MAX_PROJECT_BYTES) throw new Error("The project exceeds 80 MB.");
  const raw: unknown = JSON.parse(await file.text());
  let doc: StudioDocument;
  let custom: MockupTemplate[];
  if (validateProjectFile(raw)) {
    const asset = raw.asset ? await restoreAsset(raw.asset) : null;
    doc = newStudioDocument();
    const legacy = available.find((item) => item.id === raw.composition.templateId && item.version === raw.composition.templateVersion) ?? raw.embeddedTemplate;
    if (!legacy) throw new Error("This project uses a missing mockup version. Restore it before opening.");
    if (raw.embeddedTemplate && !validateEmbeddedTemplate(raw.embeddedTemplate)) throw new Error("The embedded custom mockup is invalid.");
    const size = outputSize(legacy, raw.composition);
    if (size.width > MAX_STUDIO_DIMENSION || size.height > MAX_STUDIO_DIMENSION) throw new Error("This project exceeds the studio's 2048 px limit. Reduce its output size in the single-device editor and save it again.");
    doc.width = size.width; doc.height = size.height;
    if (legacy.supportsBackground) {
      doc.background = raw.composition.backgroundMode ?? "solid";
      doc.color = raw.composition.backgroundColor ?? doc.color;
      doc.endColor = raw.composition.backgroundEndColor ?? doc.endColor;
    }
    doc.format = doc.background === "transparent" ? "image/png" : raw.composition.outputFormat ?? "image/png";
    doc.quality = raw.composition.jpegQuality ?? 0.92;
    const layer = newLayer(legacy, asset?.id ?? null);
    const placement = outputLayout(legacy, raw.composition, doc.width, doc.height);
    layer.width = placement.width / doc.width;
    layer.x = (placement.x + placement.width / 2) / doc.width;
    layer.y = (placement.y + placement.height / 2) / doc.height;
    if (layer.width < 0.1 || layer.width > 1.5 || layer.x < 0 || layer.x > 1 || layer.y < 0 || layer.y > 1) throw new Error("This scene placement is outside the studio's limits. Adjust its placement in the single-device editor and save it again.");
    layer.shadow = Boolean(legacy.supportsBackground && raw.composition.backgroundShadow);
    layer.settings = raw.composition;
    doc.layers = [layer]; doc.selectedId = layer.id; doc.assets = asset ? [asset] : [];
    custom = raw.embeddedTemplate ? [raw.embeddedTemplate] : [];
  } else {
    if (!raw || typeof raw !== "object") throw new Error("This is not a Device Mockups studio project.");
    const project = raw as StudioFile;
    if (project.kind !== "device-mockup-studio" || project.version !== 1 || !project.document || !Array.isArray(project.document.assets) || project.document.assets.length > 32 || !Array.isArray(project.customTemplates) || project.customTemplates.length > 20) throw new Error("This is not a supported studio project.");
    const assets = await Promise.all(project.document.assets.map(restoreAsset));
    doc = { ...project.document, assets };
    custom = project.customTemplates;
  }
  if (!validStudioDocument(doc)) throw new Error("The studio project has invalid settings or missing screenshots.");
  const restored = [...available];
  const pending: MockupTemplate[] = [];
  for (const template of custom) {
    if (!validateEmbeddedTemplate(template)) throw new Error("An embedded custom mockup is invalid.");
    const existing = restored.find((item) => item.id === template.id && item.version === template.version);
    if (existing && !sameEmbeddedTemplate(existing, template)) throw new Error("A different custom mockup with the same ID already exists. Remove the conflict before opening this project.");
    if (!existing) {
      const blob = await dataUrlToBlob(template.sceneSrc);
      if (blob.size > MAX_UPLOAD_BYTES) throw new Error("An embedded custom scene exceeds 40 MB.");
      const image = await loadMockupImage(template.sceneSrc);
      if (image.width !== template.sceneWidth || image.height !== template.sceneHeight || image.width > MAX_SOURCE_DIMENSION || image.height > MAX_SOURCE_DIMENSION || image.width * image.height > MAX_SOURCE_PIXELS) throw new Error("An embedded custom scene has invalid dimensions.");
      restored.push(template); pending.push(template);
    }
  }
  for (const settings of [...doc.layers.map((item) => item.settings), ...doc.batchItems.map((item) => item.settings)]) {
    if (!restored.some((item) => item.id === settings.templateId && item.version === settings.templateVersion)) throw new Error(`Mockup ${settings.templateId} version ${settings.templateVersion} is missing. Restore it before opening the project.`);
  }
  if (pending.length) {
    const { saveCustomTemplate } = await import("../custom-templates");
    for (const template of pending) await saveCustomTemplate(template).catch(() => { throw new Error("A custom mockup could not be saved locally. Free browser storage and try again."); });
  }
  return { document: doc, templates: restored };
}
