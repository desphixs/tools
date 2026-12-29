import type { MockupAsset, MockupComposition, MockupTemplate } from "./model";

/** Pan values are percentages of the unwarped screen, not of the source image. */
export function cropLimits(template: MockupTemplate, asset: Pick<MockupAsset, "width" | "height">, composition: MockupComposition) {
  if (composition.fit === "fit") return { x: 100, y: 100 };
  const sourceAspect = asset.width / asset.height;
  const screenAspect = template.screenAspectRatio;
  return {
    x: Math.min(100, Math.max(0, (Math.max(1, sourceAspect / screenAspect) * composition.zoom - 1) * 50)),
    y: Math.min(100, Math.max(0, (Math.max(1, screenAspect / sourceAspect) * composition.zoom - 1) * 50)),
  };
}

export function constrainCrop(composition: MockupComposition, template: MockupTemplate | null, asset: MockupAsset | null): MockupComposition {
  if (!template || !asset || composition.fit !== "fill") return composition;
  const limits = cropLimits(template, asset, composition);
  return { ...composition, panX: Math.max(-limits.x, Math.min(limits.x, composition.panX)), panY: Math.max(-limits.y, Math.min(limits.y, composition.panY)) };
}
