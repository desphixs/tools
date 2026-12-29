import { createId, type GalleryScreen, type ScreenshotAsset } from "./model";

// The sample is generated locally so it never depends on a user's images or a network request.
export async function createSampleScreens(): Promise<{ assets: ScreenshotAsset[]; screens: GalleryScreen[] }> {
  const assets: ScreenshotAsset[] = [];
  const screens: GalleryScreen[] = [];
  for (const [index, title] of ["Today", "Your progress"].entries()) {
    const canvas = document.createElement("canvas");
    canvas.width = 600; canvas.height = 1300;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser could not create the sample. Add your own screenshots instead.");
    ctx.fillStyle = "#f7f7fb"; ctx.fillRect(0, 0, 600, 1300);
    ctx.fillStyle = "#222337"; ctx.font = "bold 42px sans-serif"; ctx.fillText("Example app", 48, 100);
    ctx.font = "bold 54px sans-serif"; ctx.fillText(title, 48, 230);
    ctx.fillStyle = "#e3e0f4"; ctx.fillRect(48, 290, 504, 265);
    ctx.fillStyle = "#6554a8"; ctx.font = "bold 32px sans-serif"; ctx.fillText(index ? "A little progress each day" : "Make space for what matters", 75, 370);
    ctx.font = "24px sans-serif"; ctx.fillText("Sample content", 75, 425);
    for (let row = 0; row < 3; row++) {
      ctx.fillStyle = "#ffffff"; ctx.fillRect(48, 610 + row * 150, 504, 110);
      ctx.fillStyle = "#d8d6e7"; ctx.fillRect(72, 645 + row * 150, 260 + row * 35, 16);
      ctx.fillStyle = "#ecebf3"; ctx.fillRect(72, 675 + row * 150, 180, 12);
    }
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not create the sample image.")), "image/png"));
    const id = createId("sample-image");
    const name = `Sample screen ${index + 1}.png`;
    assets.push({ id, name, blob, mimeType: "image/png", width: canvas.width, height: canvas.height, bytes: blob.size });
    screens.push({ id: createId(), assetId: id, name, mimeType: "image/png", width: canvas.width, height: canvas.height, bytes: blob.size, fit: "cover", zoom: 1, focalX: 0, focalY: 0, overrides: { title: index ? "See your progress" : "Make each day count", subtitle: "Example content — replace with your own" } });
  }
  return { assets, screens };
}
