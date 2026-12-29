import { createDefaultComposition, validateComposition, validateMockupAsset, type MockupAsset, type MockupComposition, type MockupTemplate } from "../model";

export const MAX_STUDIO_LAYERS = 8;
export const MAX_BATCH_ITEMS = 12;
export const MAX_STUDIO_DIMENSION = 2048;
export const MAX_STUDIO_ASSET_BYTES = 60 * 1024 * 1024;

export type StudioLayer = {
  id: string;
  settings: MockupComposition;
  x: number;
  y: number;
  width: number;
  shadow: boolean;
};

export type BatchItem = { id: string; settings: MockupComposition };
export type StudioDocument = {
  version: 1;
  width: number;
  height: number;
  background: "solid" | "gradient" | "transparent";
  color: string;
  endColor: string;
  format: "image/png" | "image/jpeg";
  quality: number;
  snap: boolean;
  layers: StudioLayer[];
  selectedId: string | null;
  assets: MockupAsset[];
  batchAssetId: string | null;
  batchItems: BatchItem[];
};

export function newStudioDocument(): StudioDocument {
  return { version: 1, width: 1200, height: 1200, background: "solid", color: "#f4f4f2", endColor: "#dce7e3", format: "image/png", quality: 0.92, snap: true, layers: [], selectedId: null, assets: [], batchAssetId: null, batchItems: [] };
}

export function settingsForTemplate(template: MockupTemplate, assetId: string | null = null): MockupComposition {
  return { ...createDefaultComposition(), templateId: template.id, templateVersion: template.version, assetId };
}

export function newLayer(template: MockupTemplate, assetId: string | null = null): StudioLayer {
  return { id: crypto.randomUUID(), settings: settingsForTemplate(template, assetId), x: 0.5, y: 0.5, width: 0.7, shadow: Boolean(template.supportsBackground) };
}

export function validStudioDocument(value: unknown): value is StudioDocument {
  if (!value || typeof value !== "object") return false;
  const doc = value as StudioDocument;
  if (doc.version !== 1 || !Number.isInteger(doc.width) || !Number.isInteger(doc.height) || doc.width < 1 || doc.height < 1 || doc.width > MAX_STUDIO_DIMENSION || doc.height > MAX_STUDIO_DIMENSION ||
    !["solid", "gradient", "transparent"].includes(doc.background) || typeof doc.color !== "string" || !/^#[0-9a-f]{6}$/i.test(doc.color) || typeof doc.endColor !== "string" || !/^#[0-9a-f]{6}$/i.test(doc.endColor) || !["image/png", "image/jpeg"].includes(doc.format) || !Number.isFinite(doc.quality) || doc.quality < 0.5 || doc.quality > 1 || (doc.background === "transparent" && doc.format !== "image/png") || typeof doc.snap !== "boolean" ||
    !Array.isArray(doc.assets) || doc.assets.length > 32 || !doc.assets.every(validateMockupAsset) || !Array.isArray(doc.layers) || doc.layers.length > MAX_STUDIO_LAYERS || !Array.isArray(doc.batchItems) || doc.batchItems.length > MAX_BATCH_ITEMS) return false;
  const ids = new Set(doc.assets.map((asset) => asset.id));
  if (ids.size !== doc.assets.length || doc.assets.reduce((sum, asset) => sum + asset.blob.size, 0) > MAX_STUDIO_ASSET_BYTES || (doc.batchAssetId !== null && !ids.has(doc.batchAssetId))) return false;
  const validSettings = (settings: MockupComposition) => validateComposition(settings) && typeof settings.templateId === "string" && (settings.assetId === null || ids.has(settings.assetId));
  if (!doc.layers.every((layer) => layer && typeof layer.id === "string" && layer.id.length <= 100 && validSettings(layer.settings) && Number.isFinite(layer.x) && layer.x >= 0 && layer.x <= 1 && Number.isFinite(layer.y) && layer.y >= 0 && layer.y <= 1 && Number.isFinite(layer.width) && layer.width >= 0.1 && layer.width <= 1.5 && typeof layer.shadow === "boolean")) return false;
  if (new Set(doc.layers.map((layer) => layer.id)).size !== doc.layers.length || (doc.selectedId !== null && !doc.layers.some((layer) => layer.id === doc.selectedId))) return false;
  if (!doc.batchItems.every((item) => item && typeof item.id === "string" && item.id.length <= 100 && validSettings(item.settings) && item.settings.assetId === doc.batchAssetId)) return false;
  return new Set(doc.batchItems.map((item) => item.id)).size === doc.batchItems.length;
}

/** Discard unused blobs from the current snapshot; undo snapshots retain their own references. */
export function pruneAssets(doc: StudioDocument): StudioDocument {
  const ids = new Set(doc.layers.map((layer) => layer.settings.assetId));
  ids.add(doc.batchAssetId);
  return { ...doc, assets: doc.assets.filter((asset) => ids.has(asset.id)) };
}
