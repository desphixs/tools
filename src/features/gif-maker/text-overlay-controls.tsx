"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import type { TextOverlay } from "./text-overlay";

function SecondsInput({ label, value, max, disabled, onChange }: { label: string; value: number; max: number; disabled: boolean; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState(value.toFixed(2));
  useEffect(() => setDraft(value.toFixed(2)), [value]);
  return <label className="block space-y-1 text-xs font-medium">{label}<Input type="number" min={0} max={max} step={0.05} value={draft} disabled={disabled} onChange={(event) => setDraft(event.target.value)} onBlur={() => { const parsed = Number(draft); const next = draft.trim() && Number.isFinite(parsed) ? Math.max(0, Math.min(max, parsed)) : value; setDraft(next.toFixed(2)); onChange(next); }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>;
}

export function TextOverlayControls({ value, duration, disabled, onChange }: { value: TextOverlay; duration: number; disabled: boolean; onChange: (change: Partial<TextOverlay>) => void }) {
  return <details className="rounded-[var(--radius-control)] border border-border">
    <summary className="cursor-pointer px-3 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Add text</summary>
    <div className="space-y-4 border-t border-border p-3">
      <label className="block space-y-1.5 text-xs font-medium">Text<Input value={value.text} maxLength={80} disabled={disabled} placeholder="Write a caption" onChange={(event) => onChange({ text: event.target.value })} /></label>
      <p className="text-xs text-muted-foreground">Drag the text in the preview or use the position controls. Long text is condensed to fit.</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1.5 text-xs font-medium">Color<Input type="color" value={value.color} disabled={disabled} onChange={(event) => onChange({ color: event.target.value })} className="h-10 w-full p-1" /></label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={value.outline} disabled={disabled} onChange={(event) => onChange({ outline: event.target.checked })} className="size-4 accent-primary" /> Black outline</label>
      </div>
      <label className="block space-y-1 text-xs font-medium">Text size <span className="font-normal text-muted-foreground">{value.size}%</span><input type="range" min={4} max={20} step={1} value={value.size} disabled={disabled} onChange={(event) => onChange({ size: Number(event.target.value) })} className="h-6 w-full accent-primary" /></label>
      <label className="block space-y-1 text-xs font-medium">Horizontal position <span className="font-normal text-muted-foreground">{Math.round(value.x * 100)}%</span><input type="range" min={0} max={100} value={Math.round(value.x * 100)} disabled={disabled} onChange={(event) => onChange({ x: Number(event.target.value) / 100 })} className="h-6 w-full accent-primary" /></label>
      <label className="block space-y-1 text-xs font-medium">Vertical position <span className="font-normal text-muted-foreground">{Math.round(value.y * 100)}%</span><input type="range" min={0} max={100} value={Math.round(value.y * 100)} disabled={disabled} onChange={(event) => onChange({ y: Number(event.target.value) / 100 })} className="h-6 w-full accent-primary" /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.timed} disabled={disabled} onChange={(event) => onChange({ timed: event.target.checked, start: 0, end: duration })} className="size-4 accent-primary" /> Show for part of the GIF</label>
      {value.timed && <><div className="grid grid-cols-2 gap-3"><SecondsInput label="Start (seconds)" value={Math.min(value.start, duration)} max={duration} disabled={disabled} onChange={(start) => onChange({ start, end: Math.max(start, Math.min(value.end, duration)) })} /><SecondsInput label="End (seconds)" value={Math.min(value.end, duration)} max={duration} disabled={disabled} onChange={(end) => onChange({ end, start: Math.min(value.start, end) })} /></div><p className="text-xs text-muted-foreground">Time starts at the beginning of the GIF. Text is visible from start until end.</p></>}
    </div>
  </details>;
}
