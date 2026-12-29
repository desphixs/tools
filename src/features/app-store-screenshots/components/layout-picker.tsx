import type { LayoutPreset } from "../model";

const layouts: { value: LayoutPreset; label: string; description: string }[] = [
  { value: "device-frame", label: "Device frame", description: "Screenshot inside a device" },
  { value: "caption-led", label: "Caption-led", description: "Text above a large image" },
  { value: "full-bleed", label: "Full-bleed", description: "Image fills the background" },
];

function LayoutPreview({ layout }: { layout: LayoutPreset }) {
  return <span aria-hidden="true" className="relative mx-auto block aspect-[3/4] w-full max-w-20 overflow-hidden rounded-[var(--radius-control)] border border-border bg-muted">
    {layout === "full-bleed" ? <>
      <span className="absolute inset-0 bg-primary/15" />
      <span className="absolute inset-x-2 bottom-2 h-1/2 rounded-sm bg-primary/20" />
      <span className="absolute left-2 top-3 h-1 w-2/3 rounded-full bg-foreground/75" />
      <span className="absolute left-2 top-5 h-1 w-1/2 rounded-full bg-foreground/35" />
    </> : <>
      <span className="absolute left-1/2 top-3 h-1 w-1/2 -translate-x-1/2 rounded-full bg-foreground/75" />
      <span className="absolute left-1/2 top-5 h-1 w-1/3 -translate-x-1/2 rounded-full bg-foreground/35" />
      <span className={`absolute bottom-0 left-1/2 -translate-x-1/2 bg-primary/20 ${layout === "device-frame" ? "h-2/3 w-1/2 rounded-t-lg border-2 border-b-0 border-foreground/70" : "h-1/2 w-4/5 rounded-t-sm"}`} />
    </>}
  </span>;
}

export function LayoutPicker({ value, disabled, onChange }: { value: LayoutPreset; disabled?: boolean; onChange: (layout: LayoutPreset) => void }) {
  return <fieldset disabled={disabled} className="min-w-0 space-y-2">
    <legend className="mb-2 text-xs font-medium">Layout</legend>
    <div className="grid grid-cols-3 gap-2">
      {layouts.map((layout) => <label key={layout.value} className={`relative flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-[var(--radius-control)] border p-2 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring ${value === layout.value ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted/50"} ${disabled ? "cursor-not-allowed opacity-50" : ""}`}>
        <input type="radio" name="gallery-layout" value={layout.value} checked={value === layout.value} onChange={() => onChange(layout.value)} className="sr-only" />
        <LayoutPreview layout={layout.value} />
        <span className="text-xs font-medium leading-tight">{layout.label}</span>
        <span className="sr-only">{layout.description}</span>
      </label>)}
    </div>
  </fieldset>;
}
