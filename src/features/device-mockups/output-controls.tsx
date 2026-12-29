"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { MockupComposition, MockupTemplate } from "./model";
import { MAX_OUTPUT_DIMENSION, OUTPUT_PRESETS, outputSize } from "./output";

const fieldClass = "h-9 w-full rounded-[var(--radius-control)] border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring";

export function OutputControls({ template, composition, onChange, onBegin, onEnd }: { template: MockupTemplate; composition: MockupComposition; onChange: (patch: Partial<MockupComposition>, grouped?: boolean) => void; onBegin: () => void; onEnd: () => void }) {
  const size = outputSize(template, composition);
  const [width, setWidth] = useState(String(composition.outputWidth ?? 1920));
  const [height, setHeight] = useState(String(composition.outputHeight ?? 1080));
  useEffect(() => { setWidth(String(composition.outputWidth ?? 1920)); setHeight(String(composition.outputHeight ?? 1080)); }, [composition.outputWidth, composition.outputHeight]);
  const commitDimension = (axis: "outputWidth" | "outputHeight", value: string) => {
    const parsed = Number(value);
    const fallback = axis === "outputWidth" ? composition.outputWidth ?? 1920 : composition.outputHeight ?? 1080;
    const next = value.trim() && Number.isFinite(parsed) ? Math.max(1, Math.min(MAX_OUTPUT_DIMENSION, Math.round(parsed))) : fallback;
    if (axis === "outputWidth") setWidth(String(next)); else setHeight(String(next));
    onChange({ [axis]: next });
  };
  const divisor = (a: number, b: number): number => b ? divisor(b, a % b) : a;
  const gcd = divisor(size.width, size.height);
  return <div className="space-y-4">
    <label className="block space-y-1 text-xs font-medium text-muted-foreground">Preset<select className={fieldClass} value={composition.outputPreset ?? "scene"} onChange={(event) => onChange({ outputPreset: event.target.value as NonNullable<MockupComposition["outputPreset"]>, outputPanX: 0, outputPanY: 0 })}>{OUTPUT_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}</select></label>
    {composition.outputPreset === "custom" && <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1 text-xs text-muted-foreground">Width (px)<input type="number" min="1" max={MAX_OUTPUT_DIMENSION} inputMode="numeric" className={fieldClass} value={width} onChange={(event) => setWidth(event.target.value)} onBlur={() => commitDimension("outputWidth", width)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>
      <label className="space-y-1 text-xs text-muted-foreground">Height (px)<input type="number" min="1" max={MAX_OUTPUT_DIMENSION} inputMode="numeric" className={fieldClass} value={height} onChange={(event) => setHeight(event.target.value)} onBlur={() => commitDimension("outputHeight", height)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>
    </div>}
    {(composition.outputPreset ?? "scene") === "scene" && <div className="space-y-2"><div role="group" aria-label="Scene output scale" className="grid grid-cols-2 gap-2"><Button variant={composition.outputScale === 1 ? "secondary" : "outline"} size="sm" aria-pressed={composition.outputScale === 1} onClick={() => onChange({ outputScale: 1 })}>1×</Button><Button variant={composition.outputScale === 2 ? "secondary" : "outline"} size="sm" aria-pressed={composition.outputScale === 2} onClick={() => onChange({ outputScale: 2 })}>2×</Button></div><p className="text-xs text-muted-foreground">2× increases pixel dimensions; it does not add photographic detail.</p></div>}
    <p className="text-xs tabular-nums text-muted-foreground">{size.width} × {size.height} px · {size.width / gcd}:{size.height / gcd} · up to {MAX_OUTPUT_DIMENSION} px per side</p>
    {(composition.outputPreset ?? "scene") !== "scene" && <div className="space-y-3 border-t border-border pt-3">
      <div role="group" aria-label="Scene placement" className="grid grid-cols-2 gap-2"><Button size="sm" variant={(composition.outputFit ?? "contain") === "contain" ? "secondary" : "outline"} aria-pressed={(composition.outputFit ?? "contain") === "contain"} onClick={() => onChange({ outputFit: "contain", outputPanX: 0, outputPanY: 0 })}>Fit scene</Button><Button size="sm" variant={composition.outputFit === "cover" ? "secondary" : "outline"} aria-pressed={composition.outputFit === "cover"} onClick={() => onChange({ outputFit: "cover", outputPanX: 0, outputPanY: 0 })}>Fill output</Button></div>
      <p className="text-xs text-muted-foreground">Fit shows the full scene; Fill may crop its edges.</p>
      {([ ["outputPanX", "Horizontal scene position"], ["outputPanY", "Vertical scene position"] ] as const).map(([key, label]) => <label key={key} className="block space-y-1 text-xs text-muted-foreground"><span className="flex justify-between"><span>{label}</span><span>{composition[key] ?? 0}%</span></span><input aria-label={label} type="range" min="-100" max="100" step="1" value={composition[key] ?? 0} onPointerDown={onBegin} onPointerUp={onEnd} onPointerCancel={onEnd} onKeyDown={onBegin} onKeyUp={onEnd} onBlur={onEnd} onChange={(event) => onChange({ [key]: Number(event.target.value) }, true)} className="w-full accent-primary" /></label>)}
      <Button variant="outline" size="sm" onClick={() => onChange({ outputPanX: 0, outputPanY: 0 })}>Center scene</Button>
    </div>}
  </div>;
}
