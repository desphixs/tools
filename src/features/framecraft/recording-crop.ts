import { createDefaultComposition, fitScreenshotToImage, type Composition } from "@/features/framecraft/model";

export type RecordingCrop = { width: number; height: number; x: number; y: number };
export const HANDOFF_KEY = "framecraft:recording-handoff:v1";

export function cropComposition(assetId: string, sourceWidth: number, sourceHeight: number, crop: RecordingCrop, styled: boolean): Composition {
  const initial = createDefaultComposition();
  const canvas = styled ? initial.canvas : { ...initial.canvas, width: crop.width, height: crop.height, preset: "custom" as const };
  const scaled = Math.max(crop.width / sourceWidth, crop.height / sourceHeight);
  const cropX = (0.5 - crop.x / 100) * (sourceWidth * scaled - crop.width) / crop.width * 100;
  const cropY = (0.5 - crop.y / 100) * (sourceHeight * scaled - crop.height) / crop.height * 100;
  const base = { ...initial, canvas, screenshot: { ...initial.screenshot, assetId, aspectLocked: false, width: crop.width, height: crop.height, fit: "cover" as const, cropX, cropY } };
  if (styled) return fitScreenshotToImage(base, crop.width, crop.height);
  return { ...base, screenshot: { ...base.screenshot, x: 0, y: 0, cornerRadius: 0, shadowEnabled: false, shadowWidth: crop.width, shadowHeight: crop.height } };
}
