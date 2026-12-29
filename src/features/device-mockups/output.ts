import type { MockupComposition, MockupTemplate } from "./model";
import { renderMockup, type LoadedMockupImage, type MockupLayers } from "./render";

export const MAX_OUTPUT_DIMENSION = 4096;
export const MAX_OUTPUT_PIXELS = 16_777_216;
const MAX_INTERMEDIATE_PIXELS = 32_000_000;

export const OUTPUT_PRESETS = [
  { id: "scene", label: "Scene size" },
  { id: "square", label: "Social square · 1080 × 1080" },
  { id: "story", label: "Story · 1080 × 1920" },
  { id: "presentation", label: "Presentation · 1920 × 1080" },
  { id: "website", label: "Website · 1200 × 630" },
  { id: "custom", label: "Custom size" },
] as const;

export function outputSize(template: MockupTemplate, composition: MockupComposition) {
  switch (composition.outputPreset ?? "scene") {
    case "square": return { width: 1080, height: 1080 };
    case "story": return { width: 1080, height: 1920 };
    case "presentation": return { width: 1920, height: 1080 };
    case "website": return { width: 1200, height: 630 };
    case "custom": return { width: composition.outputWidth ?? 1920, height: composition.outputHeight ?? 1080 };
    default: return { width: template.sceneWidth * composition.outputScale, height: template.sceneHeight * composition.outputScale };
  }
}

export function outputLayout(template: MockupTemplate, composition: MockupComposition, width: number, height: number) {
  const fit = composition.outputFit ?? "contain";
  const scale = (fit === "cover" ? Math.max : Math.min)(width / template.sceneWidth, height / template.sceneHeight);
  const drawWidth = template.sceneWidth * scale;
  const drawHeight = template.sceneHeight * scale;
  return {
    width: drawWidth,
    height: drawHeight,
    x: (width - drawWidth) / 2 + Math.abs(width - drawWidth) / 2 * (composition.outputPanX ?? 0) / 100,
    y: (height - drawHeight) / 2 + Math.abs(height - drawHeight) / 2 * (composition.outputPanY ?? 0) / 100,
  };
}

export function hasTransparentBackground(template: MockupTemplate, composition: MockupComposition) {
  return Boolean(template.supportsBackground && composition.backgroundMode === "transparent");
}

export function renderOutput(canvas: HTMLCanvasElement, template: MockupTemplate, scene: LoadedMockupImage, screenshot: LoadedMockupImage | null, composition: MockupComposition, layers: MockupLayers, showGuide = false, previewScale = 1) {
  const size = outputSize(template, composition);
  if (size.width > MAX_OUTPUT_DIMENSION || size.height > MAX_OUTPUT_DIMENSION || size.width * size.height > MAX_OUTPUT_PIXELS) {
    throw new Error(`Output is too large. Use dimensions up to ${MAX_OUTPUT_DIMENSION} pixels per side and 16 megapixels total.`);
  }
  const width = Math.max(1, Math.round(size.width * previewScale));
  const height = Math.max(1, Math.round(size.height * previewScale));
  const layout = outputLayout(template, composition, width, height);
  if (Math.ceil(layout.width) * Math.ceil(layout.height) > MAX_INTERMEDIATE_PIXELS || Math.max(layout.width, layout.height) > 8192) {
    throw new Error("This crop requires too much memory. Choose a smaller output or use Fit scene.");
  }
  const image = document.createElement("canvas");
  renderMockup(image, template, scene, screenshot, composition, showGuide, layout.width / template.sceneWidth, layers, Boolean(template.supportsBackground));
  // Preserve an existing canvas stream when consecutive video frames have the same size.
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("Image rendering is not available in this browser.");
  ctx.clearRect(0, 0, width, height);
  if (!hasTransparentBackground(template, composition)) {
    if (template.supportsBackground && composition.backgroundMode === "gradient") {
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, composition.backgroundColor ?? "#f4f4f2");
      gradient.addColorStop(1, composition.backgroundEndColor ?? "#dce7e3");
      ctx.fillStyle = gradient;
    } else ctx.fillStyle = template.supportsBackground ? composition.backgroundColor ?? "#f4f4f2" : "#f4f4f2";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.save();
  if (template.supportsBackground && composition.backgroundShadow) {
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = Math.max(2, Math.min(width, height) * 0.035);
    ctx.shadowOffsetY = Math.min(width, height) * 0.015;
  }
  ctx.drawImage(image, layout.x, layout.y, layout.width, layout.height);
  ctx.restore();
  image.width = 1; image.height = 1;
}
