import { createCell, createDiagonalCells, createGridCells, photoIdsFor, type CollageAsset, type CollageCell, type CollageComposition } from "./model";

type Box = { x: number; y: number; width: number; height: number };
export type LayoutTemplate = { id: string; name: string; description: string; boxes: Box[]; preferred: "portrait" | "landscape" | "any" };

export const layoutTemplates: LayoutTemplate[] = [
  { id: "photo-dump", name: "Photo dump", description: "Six moments", preferred: "any", boxes: [{ x: 0, y: 0, width: 0.5, height: 0.5 }, { x: 0.5, y: 0, width: 0.25, height: 0.5 }, { x: 0.75, y: 0, width: 0.25, height: 0.5 }, { x: 0, y: 0.5, width: 0.25, height: 0.5 }, { x: 0.25, y: 0.5, width: 0.25, height: 0.5 }, { x: 0.5, y: 0.5, width: 0.5, height: 0.5 }] },
  { id: "comparison", name: "Before and after", description: "Two side by side", preferred: "any", boxes: [{ x: 0, y: 0, width: 0.5, height: 1 }, { x: 0.5, y: 0, width: 0.5, height: 1 }] },
  { id: "story", name: "Story", description: "Three stacked photos", preferred: "portrait", boxes: [{ x: 0, y: 0, width: 1, height: 0.5 }, { x: 0, y: 0.5, width: 0.5, height: 0.5 }, { x: 0.5, y: 0.5, width: 0.5, height: 0.5 }] },
  { id: "banner", name: "Banner", description: "A wide feature and two details", preferred: "landscape", boxes: [{ x: 0, y: 0, width: 0.6, height: 1 }, { x: 0.6, y: 0, width: 0.4, height: 0.5 }, { x: 0.6, y: 0.5, width: 0.4, height: 0.5 }] },
  { id: "editorial", name: "Editorial", description: "Five mixed-size photos", preferred: "any", boxes: [{ x: 0, y: 0, width: 0.6, height: 0.65 }, { x: 0.6, y: 0, width: 0.4, height: 0.325 }, { x: 0.6, y: 0.325, width: 0.4, height: 0.325 }, { x: 0, y: 0.65, width: 0.5, height: 0.35 }, { x: 0.5, y: 0.65, width: 0.5, height: 0.35 }] },
];

export function templateRectangles(composition: CollageComposition, template: LayoutTemplate): Box[] {
  const { width, height } = composition.canvas;
  const padding = Math.min(composition.layout.padding, Math.max(0, (Math.min(width, height) - 100) / 2));
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;
  return template.boxes.map((box) => {
    const w = box.width * innerWidth;
    const h = box.height * innerHeight;
    const gap = Math.max(0, Math.min(composition.layout.gap, w - 24, h - 24));
    return { x: padding + box.x * innerWidth + gap / 2, y: padding + box.y * innerHeight + gap / 2, width: w - gap, height: h - gap };
  });
}

export function generatedCells(composition: CollageComposition, count?: number): CollageCell[] {
  const { layout, cells } = composition;
  if (layout.type === "diagonal") return createDiagonalCells(composition, count ?? cells.length, cells);
  if (layout.type === "template") {
    const template = layoutTemplates.find((item) => item.id === layout.templateId) ?? layoutTemplates[0];
    return templateRectangles(composition, template).map((rect, index) => ({ ...(cells[index] ?? createCell(index, rect.x, rect.y, rect.width, rect.height)), ...rect }));
  }
  return createGridCells(composition, layout.rows, layout.columns, cells);
}

export function layoutCells(composition: CollageComposition, mode: "reflow" | "keep", count?: number): CollageCell[] {
  const generated = generatedCells(composition, count);
  return mode === "keep" ? generated.map((cell, index) => composition.cells[index] ?? cell) : generated;
}

export function suggestTemplates(composition: CollageComposition, assets: Map<string, CollageAsset>): string[] {
  const placed = composition.cells.filter((cell) => cell.assetId);
  const ids = placed.length ? placed.map((cell) => cell.assetId!) : photoIdsFor(composition);
  const photoCount = ids.length;
  const orientations = ids.map((id) => assets.get(id)).filter((asset): asset is CollageAsset => Boolean(asset));
  const balance = orientations.reduce((sum, asset) => sum + (asset.width > asset.height ? 1 : asset.width < asset.height ? -1 : 0), 0);
  const orientation = balance > 0 ? "landscape" : balance < 0 ? "portrait" : "any";
  return [...layoutTemplates].sort((a, b) => {
    const score = (template: LayoutTemplate) => Math.abs(template.boxes.length - Math.max(2, photoCount)) * 2 + (template.preferred !== "any" && orientation !== "any" && template.preferred !== orientation ? 1 : 0);
    return score(a) - score(b);
  }).slice(0, 2).map((item) => item.id);
}
