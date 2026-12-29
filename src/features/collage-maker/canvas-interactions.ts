import { MAX_CANVAS_DIMENSION, type CollageCell, type CollageComposition } from "./model";

export type SnapGuides = { x?: number; y?: number };
type Point = { x: number; y: number };

export function rotatePoint(point: Point, degrees: number): Point {
  const angle = degrees * Math.PI / 180;
  return { x: point.x * Math.cos(angle) - point.y * Math.sin(angle), y: point.x * Math.sin(angle) + point.y * Math.cos(angle) };
}

export function resizeHandle(cell: CollageCell): Point {
  const offset = rotatePoint({ x: cell.width / 2, y: cell.height / 2 }, cell.rotation);
  return { x: cell.x + cell.width / 2 + offset.x, y: cell.y + cell.height / 2 + offset.y };
}

function bounds(cell: CollageCell) {
  const angle = cell.rotation * Math.PI / 180;
  const halfWidth = (Math.abs(Math.cos(angle)) * cell.width + Math.abs(Math.sin(angle)) * cell.height) / 2;
  const halfHeight = (Math.abs(Math.sin(angle)) * cell.width + Math.abs(Math.cos(angle)) * cell.height) / 2;
  const x = cell.x + cell.width / 2;
  const y = cell.y + cell.height / 2;
  return { left: x - halfWidth, right: x + halfWidth, top: y - halfHeight, bottom: y + halfHeight, x, y };
}

function targets(composition: CollageComposition, id: string) {
  const xs = [0, composition.canvas.width / 2, composition.canvas.width];
  const ys = [0, composition.canvas.height / 2, composition.canvas.height];
  for (const cell of composition.cells) {
    if (cell.id === id) continue;
    const box = bounds(cell);
    xs.push(box.left, box.x, box.right);
    ys.push(box.top, box.y, box.bottom);
  }
  return { xs, ys };
}

function nearest(values: number[], candidates: number[], tolerance: number) {
  let best: { delta: number; guide: number } | undefined;
  for (const value of values) for (const guide of candidates) {
    const delta = guide - value;
    if (Math.abs(delta) <= tolerance && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, guide };
  }
  return best;
}

export function moveCell(initial: CollageCell, dx: number, dy: number, composition: CollageComposition, tolerance: number, snap: boolean): { cell: CollageCell; guides: SnapGuides } {
  let cell = { ...initial, x: Math.max(-MAX_CANVAS_DIMENSION, Math.min(MAX_CANVAS_DIMENSION * 2, initial.x + dx)), y: Math.max(-MAX_CANVAS_DIMENSION, Math.min(MAX_CANVAS_DIMENSION * 2, initial.y + dy)) };
  if (!snap) return { cell, guides: {} };
  const box = bounds(cell);
  const candidates = targets(composition, initial.id);
  const x = nearest([box.left, box.x, box.right], candidates.xs, tolerance);
  const y = nearest([box.top, box.y, box.bottom], candidates.ys, tolerance);
  cell = { ...cell, x: cell.x + (x?.delta ?? 0), y: cell.y + (y?.delta ?? 0) };
  return { cell, guides: { x: x?.guide, y: y?.guide } };
}

export function resizeCell(initial: CollageCell, dx: number, dy: number, composition: CollageComposition, tolerance: number, snap: boolean, lockRatio: boolean): { cell: CollageCell; guides: SnapGuides } {
  const local = rotatePoint({ x: dx, y: dy }, -initial.rotation);
  const max = MAX_CANVAS_DIMENSION * 2;
  const minScale = Math.max(32 / initial.width, 32 / initial.height);
  const maxScale = Math.min(max / initial.width, max / initial.height);
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
  let width: number;
  let height: number;
  if (lockRatio) {
    const scale = clamp(1 + (local.x * initial.width + local.y * initial.height) / (initial.width ** 2 + initial.height ** 2), minScale, maxScale);
    width = initial.width * scale;
    height = initial.height * scale;
  } else {
    width = clamp(initial.width + local.x, 32, max);
    height = clamp(initial.height + local.y, 32, max);
  }
  const makeCell = (w: number, h: number) => {
    const shift = rotatePoint({ x: (w - initial.width) / 2, y: (h - initial.height) / 2 }, initial.rotation);
    const centerX = initial.x + initial.width / 2 + shift.x;
    const centerY = initial.y + initial.height / 2 + shift.y;
    return { ...initial, x: centerX - w / 2, y: centerY - h / 2, width: w, height: h };
  };
  let cell = makeCell(width, height);
  if (!snap) return { cell, guides: {} };
  const handle = resizeHandle(cell);
  const candidates = targets(composition, initial.id);
  const x = nearest([handle.x], candidates.xs, tolerance);
  const y = nearest([handle.y], candidates.ys, tolerance);
  if (lockRatio && (x || y)) {
    const vector = rotatePoint({ x: initial.width, y: initial.height }, initial.rotation);
    const useX = Boolean(x && Math.abs(vector.x) > 0.001 && (!y || Math.abs(x.delta) <= Math.abs(y.delta) || Math.abs(vector.y) < 0.001));
    const change = useX ? x!.delta / vector.x : y && Math.abs(vector.y) > 0.001 ? y.delta / vector.y : 0;
    const scale = clamp(width / initial.width + change, minScale, maxScale);
    width = initial.width * scale;
    height = initial.height * scale;
  } else if (!lockRatio && (x || y)) {
    const adjustment = rotatePoint({ x: x?.delta ?? 0, y: y?.delta ?? 0 }, -initial.rotation);
    width = clamp(width + adjustment.x, 32, max);
    height = clamp(height + adjustment.y, 32, max);
  }
  cell = makeCell(width, height);
  const adjusted = resizeHandle(cell);
  return { cell, guides: { x: x && Math.abs(adjusted.x - x.guide) < 0.01 ? x.guide : undefined, y: y && Math.abs(adjusted.y - y.guide) < 0.01 ? y.guide : undefined } };
}
