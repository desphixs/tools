import type { MockupAsset, MockupComposition, MockupTemplate } from "./model";
import { outputLayout, outputSize } from "./output";

/** Estimate source enlargement at the primary display before perspective warping. */
export function mockupResolution(template: MockupTemplate, asset: MockupAsset, composition: MockupComposition) {
  const size = outputSize(template, composition);
  const layout = outputLayout(template, composition, size.width, size.height);
  return mockupResolutionForWidth(template, asset, composition, layout.width);
}

export function mockupResolutionForWidth(template: MockupTemplate, asset: MockupAsset, composition: MockupComposition, sceneWidth: number) {
  const sceneHeight = sceneWidth * template.sceneHeight / template.sceneWidth;
  const screen = template.screenCorners;
  const distance = (a: typeof screen[number], b: typeof screen[number]) => Math.hypot((a.x - b.x) * sceneWidth, (a.y - b.y) * sceneHeight);
  const width = Math.max(distance(screen[0], screen[1]), distance(screen[3], screen[2]));
  const height = width / template.screenAspectRatio;
  const fitScale = composition.fit === "fill" ? Math.max(width / asset.width, height / asset.height) : Math.min(width / asset.width, height / asset.height);
  const scale = fitScale * composition.zoom;
  return { width: Math.round(width), height: Math.round(height), scale, upscales: scale > 1.01 };
}
