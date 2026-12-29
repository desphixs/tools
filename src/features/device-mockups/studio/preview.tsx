"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { MockupTemplate } from "../model";
import { layerRect, renderStudio, type StudioResources } from "./render";
import type { StudioDocument, StudioLayer } from "./model";

const clamp = (n: number) => Math.max(0, Math.min(1, n));

export function StudioPreview({ document, templates, resources, onSelect, onMove, onMoveStart, onMoveEnd }: { document: StudioDocument; templates: MockupTemplate[]; resources: StudioResources; onSelect: (id: string) => void; onMove: (id: string, x: number, y: number) => void; onMoveStart: () => void; onMoveEnd: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ id: string; x: number; y: number; startX: number; startY: number } | null>(null);
  const renderState = useRef({ running: false, revision: 0, requested: false });
  const mounted = useRef(true);
  const latest = useRef({ document, templates });
  const [errors, setErrors] = useState<string[]>([]);
  latest.current = { document, templates };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const state = renderState.current;
    state.revision += 1; state.requested = true;
    const run = async () => {
      if (state.running) return;
      state.running = true;
      while (state.requested) {
        state.requested = false;
        const revision = state.revision;
        const current = latest.current;
        try {
          const scale = Math.min(1, 950 / Math.max(current.document.width, current.document.height));
          const result = await renderStudio(current.document, current.templates, resources, scale);
          if (revision === state.revision && mounted.current && canvas.current) {
            canvas.current.width = result.canvas.width; canvas.current.height = result.canvas.height;
            canvas.current.getContext("2d")?.drawImage(result.canvas, 0, 0);
            setErrors(result.errors);
          }
          result.canvas.width = 1; result.canvas.height = 1;
        } catch (error) { if (revision === state.revision && mounted.current) setErrors([error instanceof Error ? error.message : "Preview could not be rendered."]); }
      }
      state.running = false;
    };
    const frame = requestAnimationFrame(() => { void run(); });
    return () => { cancelAnimationFrame(frame); };
  }, [document, templates, resources]);

  const move = (event: PointerEvent<HTMLButtonElement>, layer: StudioLayer) => {
    const start = pointer.current;
    if (!start || start.id !== layer.id || !wrapper.current) return;
    const rect = wrapper.current.getBoundingClientRect();
    let x = clamp(start.startX + (event.clientX - start.x) / rect.width);
    let y = clamp(start.startY + (event.clientY - start.y) / rect.height);
    if (document.snap) { if (Math.abs(x - 0.5) < 0.015) x = 0.5; if (Math.abs(y - 0.5) < 0.015) y = 0.5; }
    onMove(layer.id, x, y);
  };
  const keyboardMove = (event: KeyboardEvent<HTMLButtonElement>, layer: StudioLayer) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const delta = event.key === "ArrowLeft" ? [-step, 0] : event.key === "ArrowRight" ? [step, 0] : event.key === "ArrowUp" ? [0, -step] : event.key === "ArrowDown" ? [0, step] : null;
    if (!delta) return;
    event.preventDefault(); onMoveStart(); onMove(layer.id, clamp(layer.x + delta[0]), clamp(layer.y + delta[1])); onMoveEnd();
  };
  return <div className="space-y-2">
    <div className="checkerboard rounded-[var(--radius-card)] p-3 sm:p-6">
      <div ref={wrapper} className="relative mx-auto max-w-[950px] overflow-hidden shadow-[var(--shadow-card)]" style={{ aspectRatio: `${document.width}/${document.height}`, width: `min(100%, ${65 * document.width / document.height}vh)` }}>
        <canvas ref={canvas} className="block size-full" aria-label="Composition preview" role="img" />
        {document.layers.map((layer, index) => {
          const template = templates.find((item) => item.id === layer.settings.templateId && item.version === layer.settings.templateVersion);
          if (!template) return null;
          const rect = layerRect(layer, template, document.width, document.height);
          const selected = layer.id === document.selectedId;
          return <button key={layer.id} type="button" aria-label={`${template.name}, layer ${index + 1}. Use arrow keys to move.`} aria-pressed={selected} onClick={() => onSelect(layer.id)} onKeyDown={(event) => keyboardMove(event, layer)} onPointerDown={(event) => { if (event.button !== 0) return; event.preventDefault(); onSelect(layer.id); onMoveStart(); pointer.current = { id: layer.id, x: event.clientX, y: event.clientY, startX: layer.x, startY: layer.y }; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={(event) => move(event, layer)} onPointerUp={() => { pointer.current = null; onMoveEnd(); }} onPointerCancel={() => { pointer.current = null; onMoveEnd(); }} className={`absolute touch-none border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${selected ? "border-primary" : "border-transparent hover:border-primary/50"}`} style={{ left: `${rect.x / document.width * 100}%`, top: `${rect.y / document.height * 100}%`, width: `${rect.width / document.width * 100}%`, height: `${rect.height / document.height * 100}%` }} />;
        })}
      </div>
    </div>
    {errors.length > 0 && <p role="alert" className="text-xs text-destructive">{errors.join(" ")}</p>}
    <p className="text-xs text-muted-foreground">Select a device and drag it, use arrow keys, or enter its position below.</p>
  </div>;
}
