export type TextOverlay = {
  text: string;
  color: string;
  outline: boolean;
  size: number;
  x: number;
  y: number;
  timed: boolean;
  start: number;
  end: number;
};

export const DEFAULT_TEXT_OVERLAY: TextOverlay = {
  text: "",
  color: "#ffffff",
  outline: true,
  size: 10,
  x: 0.5,
  y: 0.85,
  timed: false,
  start: 0,
  end: 1,
};

export function drawTextOverlay(context: CanvasRenderingContext2D, overlay: TextOverlay, timeMs: number) {
  const text = overlay.text.trim();
  if (!text || (overlay.timed && (timeMs < overlay.start * 1000 || timeMs >= overlay.end * 1000))) return;
  const { width, height } = context.canvas;
  const fontSize = Math.max(1, Math.min(width, height) * overlay.size / 100);
  const x = Math.max(0, Math.min(1, overlay.x)) * width;
  const y = Math.max(0, Math.min(1, overlay.y)) * height;
  context.save();
  context.font = `700 ${fontSize}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.fillStyle = overlay.color;
  if (overlay.outline) {
    context.lineWidth = Math.max(1, fontSize * 0.12);
    context.strokeStyle = "#000000";
    context.strokeText(text, x, y, width * 0.9);
  }
  context.fillText(text, x, y, width * 0.9);
  context.restore();
}
