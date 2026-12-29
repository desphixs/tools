import { validateTemplate } from "./catalog";
import type { MockupTemplate } from "./model";

const MAX_EMBEDDED_SCENE_LENGTH = 56 * 1024 * 1024;

/** Custom project scenes use embedded data, not catalog URLs. */
export function validateEmbeddedTemplate(value: unknown): value is MockupTemplate {
  if (!value || typeof value !== "object") return false;
  const template = value as MockupTemplate;
  return typeof template.id === "string" && template.id.startsWith("custom-") &&
    typeof template.sceneSrc === "string" && template.sceneSrc.length <= MAX_EMBEDDED_SCENE_LENGTH &&
    /^data:image\/(png|jpeg|webp);base64,/i.test(template.sceneSrc) && template.previewSrc === template.sceneSrc &&
    !template.screenMaskSrc && !template.foregroundSrc &&
    validateTemplate({ ...template, sceneSrc: "/mockups/custom-scene", previewSrc: "/mockups/custom-preview" });
}

export function sameEmbeddedTemplate(a: MockupTemplate, b: MockupTemplate) {
  if (a.sceneSrc !== b.sceneSrc || a.previewSrc !== b.previewSrc) return false;
  const canonical = (value: unknown): string => JSON.stringify(value, (key, item: unknown) => {
    if (key === "sceneSrc" || key === "previewSrc") return undefined;
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    return Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right)));
  });
  return canonical(a) === canonical(b);
}
