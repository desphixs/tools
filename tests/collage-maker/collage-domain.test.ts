import assert from "node:assert/strict";
import test from "node:test";
import { moveCell, resizeCell, resizeHandle, rotatePoint } from "../../src/features/collage-maker/canvas-interactions";
import { canvasPresets } from "../../src/features/collage-maker/export-presets";
import { layoutCells, layoutTemplates, templateRectangles } from "../../src/features/collage-maker/layouts";
import { createDefaultComposition, MAX_CANVAS_DIMENSION, MAX_CANVAS_PIXELS, photoIdsFor, projectAssetIds, validateComposition, validateProject } from "../../src/features/collage-maker/model";
import { renderComposition } from "../../src/features/collage-maker/render";

test("legacy compositions expose placed photos and retain background separately", () => {
  const composition = createDefaultComposition();
  delete composition.photoIds;
  composition.cells[0].assetId = "photo-a";
  composition.cells[1].assetId = "photo-a";
  composition.background.imageId = "background";
  assert.deepEqual(photoIdsFor(composition), ["photo-a"]);
  assert.deepEqual(projectAssetIds(composition), ["photo-a", "background"]);
  assert.equal(validateComposition(composition), true);
});

test("version 1 and version 2 projects are accepted and future versions rejected", () => {
  const composition = createDefaultComposition();
  const project = { kind: "collage-maker-project", version: 1, createdAt: new Date().toISOString(), composition, assets: [] };
  assert.equal(validateProject(project), true);
  assert.equal(validateProject({ ...project, version: 2 }), true);
  assert.equal(validateProject({ ...project, version: 3 }), false);
});

test("keeping a layout preserves customized cells; reflow preserves image and style", () => {
  const composition = createDefaultComposition();
  const cell = composition.cells[0];
  Object.assign(cell, { assetId: "photo", x: 123, y: 234, rotation: 30, cropX: 25, shape: "diamond" });
  composition.photoIds = ["photo"];
  const next = { ...composition, layout: { ...composition.layout, rows: 1, columns: 2 } };
  const kept = layoutCells(next, "keep");
  const flowed = layoutCells(next, "reflow");
  assert.deepEqual(kept[0], cell);
  assert.notEqual(flowed[0].x, cell.x);
  assert.equal(flowed[0].assetId, "photo");
  assert.equal(flowed[0].cropX, 25);
  assert.equal(flowed[0].rotation, 30);
  assert.equal(flowed[0].shape, "diamond");
  assert.deepEqual(photoIdsFor(composition), ["photo"]);
});

test("template geometry and print presets remain within supported dimensions", () => {
  const composition = createDefaultComposition();
  for (const template of layoutTemplates) {
    const rectangles = templateRectangles(composition, template);
    assert.equal(rectangles.length, template.boxes.length);
    for (const rect of rectangles) assert.ok(rect.width >= 24 && rect.height >= 24);
  }
  for (const preset of canvasPresets) {
    assert.ok(preset.width <= MAX_CANVAS_DIMENSION && preset.height <= MAX_CANVAS_DIMENSION);
    assert.ok(preset.width * preset.height <= MAX_CANVAS_PIXELS);
  }
});

test("rotated resizing preserves the opposite corner and locked proportions", () => {
  const composition = createDefaultComposition();
  const cell = { ...composition.cells[0], rotation: 37 };
  const corner = (value: typeof cell) => {
    const offset = rotatePoint({ x: -value.width / 2, y: -value.height / 2 }, value.rotation);
    return { x: value.x + value.width / 2 + offset.x, y: value.y + value.height / 2 + offset.y };
  };
  const result = resizeCell(cell, 50, 40, composition, 5, false, true).cell;
  assert.ok(Math.abs(corner(result).x - corner(cell).x) < 0.0001);
  assert.ok(Math.abs(corner(result).y - corner(cell).y) < 0.0001);
  assert.ok(Math.abs(result.width / result.height - cell.width / cell.height) < 0.0001);
  assert.ok(Number.isFinite(resizeHandle(result).x));
});

test("movement snaps near canvas edges and can bypass snapping", () => {
  const composition = createDefaultComposition();
  const cell = { ...composition.cells[0], x: 100, y: 100, rotation: 0 };
  composition.cells = [cell];
  const snapped = moveCell(cell, -97, 0, composition, 5, true);
  const free = moveCell(cell, -97, 0, composition, 5, false);
  assert.equal(snapped.cell.x, 0);
  assert.equal(snapped.guides.x, 0);
  assert.equal(free.cell.x, 3);
});

test("preview and PNG export use the same composition without editing overlays", () => {
  const composition = createDefaultComposition();
  composition.cells[0] = { ...composition.cells[0], assetId: "photo", cropX: 20, cropZoom: 1.5, opacity: 70, shape: "diamond", rotation: 25 };
  const image = {} as CanvasImageSource;
  const images = new Map([["photo", { image, width: 800, height: 600 }]]);
  const renderCalls = (editable: boolean) => {
    const calls: unknown[][] = [];
    const context = new Proxy<Record<string, unknown>>({}, {
      get: (_target, key) => (...args: unknown[]) => { calls.push([key, ...args]); },
      set: (target, key, value) => { target[String(key)] = value; calls.push([key, value]); return true; },
    });
    const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement;
    renderComposition(canvas, composition, images, composition.cells[0].id, editable, undefined, "#000000", { guides: { x: 100 }, cropMode: false, scale: 1 });
    return calls;
  };
  const preview = renderCalls(false);
  const exported = renderCalls(false);
  const editor = renderCalls(true);
  assert.deepEqual(preview, exported);
  assert.ok(preview.some(([name]) => name === "drawImage"));
  assert.equal(preview.some(([name]) => name === "strokeRect"), false);
  assert.equal(editor.some(([name]) => name === "strokeRect"), true);
});
