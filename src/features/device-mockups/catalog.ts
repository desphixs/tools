import type { MockupCategory, MockupTemplate, NormalizedPoint } from "./model";

import { catalogEntries } from "./catalog-manifest";

export type MockupCatalog = {
  list(): Promise<readonly MockupTemplate[]>;
  get(id: string, version?: number): Promise<MockupTemplate | null>;
};

function validPoint(point: NormalizedPoint) {
  return Number.isFinite(point.x) && Number.isFinite(point.y) && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
}

function validScreenQuad(points: MockupTemplate["screenCorners"]) {
  if (!Array.isArray(points) || points.length !== 4 || !points.every((point) => point && validPoint(point))) return false;

  let direction = 0;
  let doubledArea = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    const afterNext = points[(index + 2) % points.length];
    const cross = (next.x - current.x) * (afterNext.y - next.y) - (next.y - current.y) * (afterNext.x - next.x);
    if (Math.abs(cross) < 1e-6) return false;
    if (direction && Math.sign(cross) !== direction) return false;
    direction = Math.sign(cross);
    doubledArea += current.x * next.y - next.x * current.y;
  }

  const topY = (points[0].y + points[1].y) / 2;
  const bottomY = (points[2].y + points[3].y) / 2;
  const leftX = (points[0].x + points[3].x) / 2;
  const rightX = (points[1].x + points[2].x) / 2;
  return Math.abs(doubledArea) > 1e-4 && topY < bottomY && leftX < rightX;
}

function validAssetSource(source: string) {
  if (source.startsWith("/mockups/") && !source.split("/").includes("..")) return true;
  try {
    const url = new URL(source);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function validateTemplate(template: MockupTemplate) {
  return Boolean(template.id && /^[a-z0-9-]+$/.test(template.id) && Number.isInteger(template.version) && template.version > 0 && template.name && template.description &&
    ["laptop", "monitor", "phone", "tablet"].includes(template.category) &&
    ["portrait", "landscape"].includes(template.orientation) && Array.isArray(template.tags) && template.tags.every((tag) => typeof tag === "string" && tag.length > 0) &&
    typeof template.license === "string" && template.license.length > 0 &&
    validAssetSource(template.previewSrc) && validAssetSource(template.sceneSrc) &&
    (!template.screenMaskSrc || validAssetSource(template.screenMaskSrc)) &&
    (!template.foregroundSrc || validAssetSource(template.foregroundSrc)) &&
    (template.screenMaskInvert === undefined || typeof template.screenMaskInvert === "boolean") &&
    (template.foregroundOpacity === undefined || (Number.isFinite(template.foregroundOpacity) && template.foregroundOpacity >= 0 && template.foregroundOpacity <= 1)) &&
    (template.supportsBackground === undefined || typeof template.supportsBackground === "boolean") &&
    Number.isInteger(template.sceneWidth) && template.sceneWidth > 0 &&
    Number.isInteger(template.sceneHeight) && template.sceneHeight > 0 &&
    Number.isFinite(template.screenAspectRatio) && template.screenAspectRatio > 0 &&
    Number.isFinite(template.screenCornerRadius) && template.screenCornerRadius >= 0 && template.screenCornerRadius <= 0.2 &&
    validScreenQuad(template.screenCorners) &&
    (template.additionalScreens === undefined || (Array.isArray(template.additionalScreens) && template.additionalScreens.length <= 4 && template.additionalScreens.every((screen) => screen && validScreenQuad(screen.screenCorners) && Number.isFinite(screen.screenAspectRatio) && screen.screenAspectRatio > 0 && Number.isFinite(screen.screenCornerRadius) && screen.screenCornerRadius >= 0 && screen.screenCornerRadius <= 0.2))));
}

const bundledCatalog: MockupCatalog = {
  async list() {
    return catalogEntries.filter(validateTemplate).sort((a, b) => b.version - a.version);
  },
  async get(id, version) {
    return catalogEntries.filter((template) => template.id === id && (version === undefined || template.version === version) && validateTemplate(template)).sort((a, b) => b.version - a.version)[0] ?? null;
  },
};

export function listMockupTemplates() {
  return bundledCatalog.list().then(async (items) => {
    const { listCustomTemplates } = await import("./custom-templates");
    const custom = await listCustomTemplates().catch(() => []);
    return [...items, ...custom];
  });
}

export async function getMockupTemplate(id: string, version?: number) {
  if (id.startsWith("custom-")) {
    const { listCustomTemplates } = await import("./custom-templates");
    return (await listCustomTemplates()).find((item) => item.id === id && (version === undefined || item.version === version)) ?? null;
  }
  return bundledCatalog.get(id, version);
}

export function getMockupCategories(templates: readonly MockupTemplate[]): MockupCategory[] {
  return [...new Set(templates.map((template) => template.category))];
}
