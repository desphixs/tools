"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { BrandPreset } from "./brand-presets";

export function BrandPresetsPanel({ presets, onSave, onApply, onUpdate, onRename, onDelete, onReset }: {
  presets: BrandPreset[];
  onSave: (name: string) => Promise<boolean>;
  onApply: (preset: BrandPreset) => void;
  onUpdate: (preset: BrandPreset) => Promise<void>;
  onRename: (preset: BrandPreset, name: string) => Promise<void>;
  onDelete: (preset: BrandPreset) => Promise<void>;
  onReset: () => void;
}) {
  const [name, setName] = useState("");
  return <details className="social-details group rounded-[var(--radius-card)] border border-border bg-card p-3">
    <summary className="cursor-pointer text-sm font-semibold">Brand presets</summary>
    <p className="mt-2 text-xs text-muted-foreground">Save brand settings, logo, and selected sizes locally. Project files include saved presets.</p>
    <div className="mt-3 flex gap-2"><input aria-label="New preset name" maxLength={80} className="min-w-0 flex-1 rounded border border-input bg-background px-2 text-sm" placeholder="Preset name" value={name} onChange={(event) => setName(event.target.value)} /><Button size="sm" disabled={!name.trim()} onClick={() => void onSave(name.trim()).then((success) => { if (success) setName(""); })}>Save current</Button></div>
    <Button className="mt-2" size="sm" variant="ghost" onClick={onReset}>Reset current brand</Button>
    <ul className="mt-3 space-y-2">{presets.map((preset) => <li key={preset.id} className="rounded border border-border p-2"><p className="truncate text-xs font-medium">{preset.name}</p><div className="mt-2 flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={() => onApply(preset)}>Apply</Button><Button size="sm" variant="outline" onClick={() => void onUpdate(preset)}>Update from current</Button><Button size="sm" variant="outline" onClick={() => { const next = window.prompt("Rename preset", preset.name); if (next?.trim()) void onRename(preset, next.trim().slice(0, 80)); }}>Rename</Button><Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Remove ${preset.name}?`)) void onDelete(preset); }}>Remove</Button></div></li>)}</ul>
    {presets.length === 0 && <p className="mt-2 text-xs text-muted-foreground">No saved presets yet.</p>}
  </details>;
}
