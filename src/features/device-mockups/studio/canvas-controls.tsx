"use client";

import type { StudioDocument } from "./model";
import { MAX_STUDIO_DIMENSION } from "./model";

const inputClass = "h-9 w-full rounded-[var(--radius-control)] border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring";

export function CanvasControls({ document: doc, onChange }: { document: StudioDocument; onChange: (patch: Partial<StudioDocument>, grouped?: boolean) => void }) {
  return <section className="rounded-[var(--radius-card)] border border-border bg-card p-4" aria-label="Canvas settings">
    <h2 className="mb-3 text-sm font-semibold">Canvas and output</h2>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="space-y-1 text-xs text-muted-foreground">Size preset<select className={inputClass} value={`${doc.width}x${doc.height}`} onChange={(event) => { const [width, height] = event.target.value.split("x").map(Number); if (width && height) onChange({ width, height }); }}><option value={`${doc.width}x${doc.height}`}>{doc.width} × {doc.height}</option>{["1200x1200", "1920x1080", "1080x1920"].filter((item) => item !== `${doc.width}x${doc.height}`).map((item) => <option key={item} value={item}>{item.replace("x", " × ")}</option>)}</select></label>
      {([ ["width", "Width (px)"], ["height", "Height (px)"] ] as const).map(([key, label]) => <label key={key} className="space-y-1 text-xs text-muted-foreground">{label}<input type="number" min="1" max={MAX_STUDIO_DIMENSION} step="1" className={inputClass} value={doc[key]} onChange={(event) => { const value = event.target.valueAsNumber; if (Number.isFinite(value)) onChange({ [key]: Math.max(1, Math.min(MAX_STUDIO_DIMENSION, Math.round(value))) }, true); }} /></label>)}
      <label className="space-y-1 text-xs text-muted-foreground">Background<select className={inputClass} value={doc.background} onChange={(event) => { const background = event.target.value as StudioDocument["background"]; onChange({ background, ...(background === "transparent" ? { format: "image/png" as const } : {}) }); }}><option value="solid">Solid</option><option value="gradient">Gradient</option><option value="transparent">Transparent</option></select></label>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
      {doc.background !== "transparent" && <label className="flex items-center gap-2">Color <input type="color" value={doc.color} onChange={(event) => onChange({ color: event.target.value }, true)} /></label>}
      {doc.background === "gradient" && <label className="flex items-center gap-2">End color <input type="color" value={doc.endColor} onChange={(event) => onChange({ endColor: event.target.value }, true)} /></label>}
      <label className="flex items-center gap-2"><input type="checkbox" checked={doc.snap} onChange={(event) => onChange({ snap: event.target.checked })} />Snap to center</label>
      <label className="flex items-center gap-2">Image format<select className={inputClass} value={doc.format} onChange={(event) => onChange({ format: event.target.value as StudioDocument["format"] })}><option value="image/png">PNG</option><option value="image/jpeg" disabled={doc.background === "transparent"}>JPEG</option></select></label>
      {doc.format === "image/jpeg" && <label className="flex items-center gap-2">JPEG quality <input type="range" min="0.5" max="1" step="0.01" value={doc.quality} onChange={(event) => onChange({ quality: Number(event.target.value) }, true)} />{Math.round(doc.quality * 100)}%</label>}
    </div>
    <p className="mt-3 text-xs text-muted-foreground">Maximum {MAX_STUDIO_DIMENSION} pixels per side. Batch ZIP files use PNG.</p>
  </section>;
}
