"use client";

import { Button } from "@/components/ui/button";
import { CropPreview } from "../crop-preview";
import { constrainCrop, cropLimits } from "../crop";
import type { MockupAsset, MockupComposition, MockupTemplate } from "../model";

export function ScreenControls({ template, asset, settings, onChange }: { template: MockupTemplate; asset: MockupAsset | null; settings: MockupComposition; onChange: (settings: MockupComposition) => void }) {
  if (!asset) return <p className="text-xs text-muted-foreground">Add a screenshot to adjust the screen.</p>;
  const update = (patch: Partial<MockupComposition>) => onChange(constrainCrop({ ...settings, ...patch }, template, asset));
  const limits = cropLimits(template, asset, settings);
  return <div className="space-y-3">
    <CropPreview asset={asset} composition={settings} template={template} />
    <div role="group" aria-label="Screenshot fit" className="grid grid-cols-2 gap-2"><Button size="sm" variant={settings.fit === "fill" ? "secondary" : "outline"} aria-pressed={settings.fit === "fill"} onClick={() => update({ fit: "fill", zoom: 1, panX: 0, panY: 0 })}>Fill screen</Button><Button size="sm" variant={settings.fit === "fit" ? "secondary" : "outline"} aria-pressed={settings.fit === "fit"} onClick={() => update({ fit: "fit", zoom: 1, panX: 0, panY: 0 })}>Fit image</Button></div>
    {([ ["zoom", "Zoom", 1, 3, 0.01], ["panX", "Horizontal crop", -limits.x, limits.x, 0.1], ["panY", "Vertical crop", -limits.y, limits.y, 0.1] ] as const).map(([key, label, min, max, step]) => <label key={key} className="block space-y-1 text-xs text-muted-foreground"><span className="flex justify-between"><span>{label}</span><span>{key === "zoom" ? `${Math.round(settings[key] * 100)}%` : `${Math.round(settings[key])}%`}</span></span><input type="range" aria-label={label} min={max <= min ? 0 : min} max={max <= min ? 1 : max} step={step} disabled={max <= min} value={max <= min ? 0 : settings[key]} onChange={(event) => update({ [key]: Number(event.target.value) })} className="w-full accent-primary" /></label>)}
    <Button size="sm" variant="outline" onClick={() => update({ zoom: 1, panX: 0, panY: 0 })}>Reset crop</Button>
    <details className="border-t border-border pt-3"><summary className="cursor-pointer text-xs font-semibold">Screen lighting</summary><div className="mt-3 space-y-3">{([ ["reflection", "Reflection", 0, 1], ["brightness", "Brightness", -1, 1], ["colorBlend", "Warmth", 0, 1] ] as const).map(([key, label, min, max]) => <label key={key} className="block space-y-1 text-xs text-muted-foreground"><span className="flex justify-between"><span>{label}</span><span>{Math.round((settings[key] ?? 0) * 100)}%</span></span><input type="range" min={min} max={max} step="0.01" value={settings[key] ?? 0} onChange={(event) => update({ [key]: Number(event.target.value) })} className="w-full accent-primary" /></label>)}</div></details>
  </div>;
}
