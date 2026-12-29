"use client";

import { layoutTemplates, suggestTemplates, templateRectangles } from "./layouts";
import type { CollageAsset, CollageComposition } from "./model";

export function TemplateGallery({ composition, assets, onApply }: { composition: CollageComposition; assets: Map<string, CollageAsset>; onApply: (id: string) => void }) {
  const suggested = suggestTemplates(composition, assets);
  const { width, height } = composition.canvas;
  return <section className="space-y-2" aria-labelledby="collage-templates-heading">
    <div><h3 id="collage-templates-heading" className="text-xs font-medium">Templates</h3><p className="mt-1 text-xs text-muted-foreground">Suggestions use your photo count and orientations. Templates use the current canvas size.</p></div>
    <div className="grid grid-cols-2 gap-2">{layoutTemplates.map((template) => {
      const selected = composition.layout.type === "template" && composition.layout.templateId === template.id;
      const rectangles = templateRectangles(composition, template);
      return <button type="button" key={template.id} aria-pressed={selected} onClick={() => onApply(template.id)} className={`space-y-2 rounded-[var(--radius-control)] border p-2 text-left focus-visible:outline-2 focus-visible:outline-ring ${selected ? "border-primary bg-accent" : "border-border bg-background hover:bg-muted"}`}>
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="h-20 w-full rounded bg-muted text-muted-foreground/40" preserveAspectRatio="xMidYMid meet">{rectangles.map((rect, index) => <rect key={index} x={rect.x} y={rect.y} width={rect.width} height={rect.height} fill="currentColor" />)}</svg>
        <span className="block text-xs font-medium">{template.name}</span><span className="block text-[11px] text-muted-foreground">{template.description}{suggested.includes(template.id) ? " · Suggested" : ""}</span>
      </button>;
    })}</div>
  </section>;
}
