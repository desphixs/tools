"use client";

import { Button } from "@/components/ui/button";
import type { MockupComposition, MockupTemplate } from "./model";

export function BackgroundControls({ template, composition, onChange }: { template: MockupTemplate; composition: MockupComposition; onChange: (patch: Partial<MockupComposition>) => void }) {
  if (!template.supportsBackground) return <p className="text-xs leading-5 text-muted-foreground">This scene includes a photographic background.</p>;
  const mode = composition.backgroundMode ?? "solid";
  return <div className="space-y-4">
    <div role="group" aria-label="Background" className="grid grid-cols-3 gap-2">
      {([ ["solid", "Solid"], ["gradient", "Gradient"], ["transparent", "Transparent"] ] as const).map(([value, label]) => <Button key={value} size="sm" variant={mode === value ? "secondary" : "outline"} aria-pressed={mode === value} onClick={() => onChange(value === "transparent" ? { backgroundMode: value, outputFormat: "image/png" } : { backgroundMode: value })}>{label}</Button>)}
    </div>
    {mode !== "transparent" && <div className="grid grid-cols-2 gap-3">
      <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="color" aria-label={mode === "gradient" ? "Gradient start color" : "Background color"} value={composition.backgroundColor ?? "#f4f4f2"} onChange={(event) => onChange({ backgroundColor: event.target.value })} className="h-9 w-10 cursor-pointer rounded-[var(--radius-control)] border border-input bg-background p-1" />{mode === "gradient" ? "Start" : "Color"}</label>
      {mode === "gradient" && <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="color" aria-label="Gradient end color" value={composition.backgroundEndColor ?? "#dce7e3"} onChange={(event) => onChange({ backgroundEndColor: event.target.value })} className="h-9 w-10 cursor-pointer rounded-[var(--radius-control)] border border-input bg-background p-1" />End</label>}
    </div>}
    <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" checked={composition.backgroundShadow ?? false} onChange={(event) => onChange({ backgroundShadow: event.target.checked })} className="size-4 accent-primary" />Device shadow</label>
    {mode === "transparent" && <p className="text-xs text-muted-foreground">Transparent backgrounds export as PNG.</p>}
  </div>;
}
