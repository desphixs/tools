import { createDefaultComposition, fitScreenshotToImage, type Composition } from "@/features/framecraft/model";

export type RecordingCrop = { width: number; height: number; x: number; y: number; fit?: "contain" };
export const HANDOFF_KEY = "framecraft:recording-handoff:v1";

/** Fit the entire source within the recorder's output limits without cropping. */
export function fullSourceCrop(width: number, height: number): RecordingCrop {
  const scale = Math.min(1, 3840 / width, 3840 / height, Math.sqrt(8294400 / (width * height)));
  return {
    width: Math.max(200, Math.floor(width * scale / 2) * 2),
    height: Math.max(200, Math.floor(height * scale / 2) * 2),
    x: 50, y: 50, fit: "contain",
  };
}

export function cropComposition(assetId: string, sourceWidth: number, sourceHeight: number, crop: RecordingCrop, styled: boolean): Composition {
  const initial = createDefaultComposition();
  const canvas = styled ? initial.canvas : { ...initial.canvas, width: crop.width, height: crop.height, preset: "custom" as const };
  const scaled = Math.max(crop.width / sourceWidth, crop.height / sourceHeight);
  const cropX = (0.5 - crop.x / 100) * (sourceWidth * scaled - crop.width) / crop.width * 100;
  const cropY = (0.5 - crop.y / 100) * (sourceHeight * scaled - crop.height) / crop.height * 100;
  const base: Composition = { ...initial, canvas, screenshot: { ...initial.screenshot, assetId, aspectLocked: false, width: crop.width, height: crop.height, fit: crop.fit ?? "cover", cropX, cropY } };
  if (styled) return fitScreenshotToImage(base, crop.width, crop.height);
  return { ...base, screenshot: { ...base.screenshot, x: 0, y: 0, cornerRadius: 0, shadowEnabled: false, shadowWidth: crop.width, shadowHeight: crop.height } };
}
