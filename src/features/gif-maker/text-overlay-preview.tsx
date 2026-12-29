"use client";

import { useEffect, useRef } from "react";
import type { Dimensions } from "./model";
import { drawTextOverlay, type TextOverlay } from "./text-overlay";

export function TextOverlayPreview({ overlay, dimensions, timeMs, disabled, onMove }: { overlay: TextOverlay; dimensions: Dimensions; timeMs: number; disabled: boolean; onMove: (x: number, y: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, dimensions.width, dimensions.height);
    drawTextOverlay(context, overlay, timeMs);
  }, [overlay, dimensions.width, dimensions.height, timeMs]);

  const visible = Boolean(overlay.text.trim()) && (!overlay.timed || (timeMs >= overlay.start * 1000 && timeMs < overlay.end * 1000));
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    onMove(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)));
  };
  return <canvas ref={canvasRef} width={dimensions.width} height={dimensions.height} aria-hidden="true" className={`absolute inset-0 h-full w-full ${visible && !disabled ? "cursor-move touch-none" : "pointer-events-none"}`} onPointerDown={(event) => { if (!visible || disabled) return; event.currentTarget.setPointerCapture(event.pointerId); move(event); }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event); }} />;
}
