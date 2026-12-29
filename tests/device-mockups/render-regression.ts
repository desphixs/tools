/** Browser-side regression checks. Run from a browser test harness after verification resumes. */
import { listMockupTemplates } from "../../src/features/device-mockups/catalog";
import { createDefaultComposition, type MockupTemplate } from "../../src/features/device-mockups/model";
import { loadMockupImage, renderMockup, type LoadedMockupImage } from "../../src/features/device-mockups/render";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function image(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): LoadedMockupImage {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  assert(context, "Canvas is unavailable");
  draw(context);
  return { image: canvas, width, height };
}

function pixel(canvas: HTMLCanvasElement, x: number, y: number) {
  const context = canvas.getContext("2d");
  assert(context, "Canvas is unavailable");
  return Array.from(context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data);
}

function near(actual: number[], expected: number[], tolerance = 3) {
  return actual.every((channel, index) => Math.abs(channel - expected[index]) <= tolerance);
}

export async function runDeviceMockupRegression() {
  const templates = await listMockupTemplates();
  const expectedIds = ["laptop-desk-01", "monitor-room-01"];
  const composition = createDefaultComposition();
  const red = image(320, 180, (ctx) => { ctx.fillStyle = "#ff0000"; ctx.fillRect(0, 0, 320, 180); });

  for (const id of expectedIds) {
    const template = templates.find((item) => item.id === id);
    assert(template, `Missing bundled template: ${id}`);
    const points = template.screenCorners;
    assert(points.length === 4 && points.every(({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1), `${id}: invalid screen coordinates`);
    const cross = points.map((point, index) => {
      const next = points[(index + 1) % 4];
      const after = points[(index + 2) % 4];
      return (next.x - point.x) * (after.y - next.y) - (next.y - point.y) * (after.x - next.x);
    });
    assert(cross.every((value) => value > 0), `${id}: screen corners must be convex and clockwise`);
    const scene = await loadMockupImage(template.sceneSrc);
    assert(scene.width === template.sceneWidth && scene.height === template.sceneHeight, `${id}: scene dimensions differ from catalog`);
    const canvas = document.createElement("canvas");
    renderMockup(canvas, template, scene, red, composition, false, 1);
    const cx = points.reduce((sum, point) => sum + point.x, 0) / 4;
    const cy = points.reduce((sum, point) => sum + point.y, 0) / 4;
    assert(near(pixel(canvas, cx * canvas.width, cy * canvas.height), [255, 0, 0, 255]), `${id}: screen center did not render`);
    const before = pixel(canvas, 0, 0);
    const doubled = document.createElement("canvas");
    renderMockup(doubled, template, scene, red, composition, false, 2);
    assert(doubled.width === canvas.width * 2 && doubled.height === canvas.height * 2, `${id}: incorrect 2× dimensions`);
    assert(near(pixel(doubled, cx * doubled.width, cy * doubled.height), [255, 0, 0, 255]), `${id}: 2× screen center differs`);
    assert(near(pixel(doubled, 0, 0), before, 8), `${id}: outside scene differs at 2×`);
  }

  const template: MockupTemplate = {
    id: "regression", version: 1, name: "Regression", category: "monitor", orientation: "landscape", tags: [], license: "test", description: "",
    previewSrc: "/mockups/test", sceneSrc: "/mockups/test", sceneWidth: 100, sceneHeight: 100,
    screenCorners: [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }],
    screenAspectRatio: 1, screenCornerRadius: 0,
  };
  const scene = image(100, 100, (ctx) => { ctx.fillStyle = "#0000ff"; ctx.fillRect(0, 0, 100, 100); });
  const mask = image(100, 100, (ctx) => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 50, 100); });
  const foreground = image(100, 100, (ctx) => { ctx.fillStyle = "#00ff00"; ctx.fillRect(45, 45, 10, 10); });
  const result = document.createElement("canvas");
  renderMockup(result, template, scene, red, composition, false, 1, { screenMask: mask, foreground });
  assert(near(pixel(result, 25, 25), [255, 0, 0, 255]), "Opaque mask should show screen content");
  assert(near(pixel(result, 75, 25), [0, 0, 255, 255]), "Transparent mask should reveal scene");
  assert(near(pixel(result, 50, 50), [0, 255, 0, 255]), "Foreground should cover screen content");
  renderMockup(result, { ...template, screenMaskInvert: true }, scene, red, composition, false, 1, { screenMask: mask });
  assert(near(pixel(result, 25, 25), [0, 0, 255, 255]), "Inverted mask should hide opaque area");
  assert(near(pixel(result, 75, 25), [255, 0, 0, 255]), "Inverted mask should show transparent area");
}
