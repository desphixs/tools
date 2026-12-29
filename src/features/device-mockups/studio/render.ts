import { loadMockupImage, renderMockup, type LoadedMockupImage, type MockupLayers } from "../render";
import type { MockupAsset, MockupTemplate } from "../model";
import type { StudioDocument, StudioLayer } from "./model";

type SceneResources = { scene: LoadedMockupImage; layers: MockupLayers };

/** Caches decoded sources for the current studio session, including user-owned blobs. */
export class StudioResources {
  private scenes = new Map<string, Promise<SceneResources>>();
  private images = new Map<string, Promise<LoadedMockupImage>>();

  scene(template: MockupTemplate): Promise<SceneResources> {
    const key = `${template.id}@${template.version}`;
    let task = this.scenes.get(key);
    if (!task) {
      task = Promise.all([
        loadMockupImage(template.sceneSrc),
        template.screenMaskSrc ? loadMockupImage(template.screenMaskSrc) : Promise.resolve(undefined),
        template.foregroundSrc ? loadMockupImage(template.foregroundSrc) : Promise.resolve(undefined),
      ]).then(([scene, screenMask, foreground]) => {
        if (scene.width !== template.sceneWidth || scene.height !== template.sceneHeight || (foreground && (foreground.width !== scene.width || foreground.height !== scene.height))) throw new Error("Scene layer dimensions do not match the template.");
        return { scene, layers: { screenMask, foreground } };
      }).catch((error) => { this.scenes.delete(key); throw error; });
      this.scenes.set(key, task);
    }
    return task;
  }

  image(asset: MockupAsset): Promise<LoadedMockupImage> {
    let task = this.images.get(asset.id);
    if (!task) {
      const url = URL.createObjectURL(asset.blob);
      task = loadMockupImage(url).finally(() => URL.revokeObjectURL(url)).catch((error) => { this.images.delete(asset.id); throw error; });
      this.images.set(asset.id, task);
    }
    return task;
  }

  clear() { this.scenes.clear(); this.images.clear(); }
  retainAssets(ids: ReadonlySet<string>) { for (const id of this.images.keys()) if (!ids.has(id)) this.images.delete(id); }
}

export function layerRect(layer: StudioLayer, template: MockupTemplate, width: number, height: number) {
  const w = layer.width * width;
  const h = w * template.sceneHeight / template.sceneWidth;
  return { x: layer.x * width - w / 2, y: layer.y * height - h / 2, width: w, height: h };
}

export async function renderStudio(doc: StudioDocument, templates: readonly MockupTemplate[], resources: StudioResources, scale = 1): Promise<{ canvas: HTMLCanvasElement; errors: string[] }> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(doc.width * scale));
  canvas.height = Math.max(1, Math.round(doc.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas rendering is unavailable. Try a current browser.");
  if (doc.background !== "transparent") {
    if (doc.background === "gradient") {
      const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      gradient.addColorStop(0, doc.color); gradient.addColorStop(1, doc.endColor); ctx.fillStyle = gradient;
    } else ctx.fillStyle = doc.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const errors: string[] = [];
  for (const layer of doc.layers) {
    const template = templates.find((item) => item.id === layer.settings.templateId && item.version === layer.settings.templateVersion);
    if (!template) { errors.push(`Mockup ${layer.settings.templateId} version ${layer.settings.templateVersion} is unavailable.`); continue; }
    try {
      const rect = layerRect(layer, template, canvas.width, canvas.height);
      if (rect.width * rect.height > 16_777_216 || Math.max(rect.width, rect.height) > 6144) throw new Error("Device image is too large. Reduce its size or output dimensions.");
      const asset = layer.settings.assetId ? doc.assets.find((item) => item.id === layer.settings.assetId) : null;
      if (layer.settings.assetId && !asset) throw new Error("Screenshot is missing.");
      const [{ scene, layers }, image] = await Promise.all([resources.scene(template), asset ? resources.image(asset) : Promise.resolve(null)]);
      const device = document.createElement("canvas");
      renderMockup(device, template, scene, image, layer.settings, false, rect.width / template.sceneWidth, layers, Boolean(template.supportsBackground));
      ctx.save();
      if (layer.shadow && template.supportsBackground) { ctx.shadowColor = "rgba(0,0,0,0.28)"; ctx.shadowBlur = Math.max(2, canvas.width * 0.025); ctx.shadowOffsetY = canvas.height * 0.012; }
      ctx.drawImage(device, rect.x, rect.y, rect.width, rect.height);
      ctx.restore();
      device.width = 1; device.height = 1;
    } catch (error) { errors.push(`${template.name}: ${error instanceof Error ? error.message : "Could not render this device."}`); }
  }
  return { canvas, errors };
}

export function canvasBlob(canvas: HTMLCanvasElement, format: "image/png" | "image/jpeg", quality = 0.92): Promise<Blob> {
  if (typeof canvas.toBlob !== "function") return Promise.reject(new Error("Image export is unavailable in this browser."));
  return new Promise((resolve, reject) => canvas.toBlob((blob) => !blob ? reject(new Error("Could not create the image. Try a smaller output.")) : blob.type !== format ? reject(new Error("This browser does not support the selected format.")) : resolve(blob), format, quality));
}
