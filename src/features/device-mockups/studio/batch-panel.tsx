"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { MockupComposition, MockupTemplate } from "../model";
import { batchDocument } from "./batch";
import { renderStudio, type StudioResources } from "./render";
import { MAX_BATCH_ITEMS, type StudioDocument } from "./model";
import { ScreenControls } from "./screen-controls";
import { mockupResolutionForWidth } from "../resolution";

export function BatchPanel({ document: doc, templates, resources, onUpload, onToggle, onRemove, onSettings, onExport, onDownload, onCancel, onDownloadPartial, busy, batchRunning, progress, failures, results }: {
  document: StudioDocument; templates: MockupTemplate[]; resources: StudioResources;
  onUpload: (file: File) => void; onToggle: (template: MockupTemplate) => void; onRemove: (id: string) => void; onSettings: (id: string, settings: MockupComposition) => void;
  onExport: () => void; onDownload: (file: { name: string; blob: Blob }) => void; busy: boolean; progress: string; failures: string[]; results: { name: string; blob: Blob }[];
  onCancel: () => void; onDownloadPartial: () => void; batchRunning: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState("");
  const latest = templates.filter((item) => !templates.some((other) => other.id === item.id && other.version > item.version));
  const selected = doc.batchItems.find((item) => item.id === selectedId) ?? doc.batchItems[0] ?? null;
  const template = selected ? templates.find((item) => item.id === selected.settings.templateId && item.version === selected.settings.templateVersion) : null;
  const asset = doc.assets.find((item) => item.id === doc.batchAssetId) ?? null;
  const estimated = selected && template && asset ? mockupResolutionForWidth(template, asset, selected.settings, batchDocument(doc, selected, template).layers[0].width * doc.width) : null;
  useEffect(() => {
    if (!selected || !template || !canvas.current) return;
    let active = true;
    const scale = Math.min(1, 600 / Math.max(doc.width, doc.height));
    void renderStudio(batchDocument(doc, selected, template), templates, resources, scale).then((result) => {
      if (!active || !canvas.current) return;
      canvas.current.width = result.canvas.width; canvas.current.height = result.canvas.height;
      canvas.current.getContext("2d")?.drawImage(result.canvas, 0, 0);
      setPreviewError(result.errors.join(" "));
      result.canvas.width = 1; result.canvas.height = 1;
    }).catch((error: unknown) => { if (active) setPreviewError(error instanceof Error ? error.message : "Preview unavailable."); });
    return () => { active = false; };
  }, [doc, selected, template, templates, resources]);
  return <section className="space-y-5" aria-label="Batch creation">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-semibold">Batch creation</h2><p className="text-sm text-muted-foreground">{doc.batchItems.length} images · {doc.width} × {doc.height} px · PNG. Review each crop before downloading.</p></div><div className="flex gap-2">{batchRunning && <Button variant="outline" onClick={onCancel}>Cancel after current image</Button>}<Button onClick={onExport} disabled={busy || !asset || !doc.batchItems.length}>{batchRunning ? "Exporting…" : "Download ZIP"}</Button></div></div>
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) onUpload(file); event.currentTarget.value = ""; }} />
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_280px]">
      <div className="space-y-3 rounded-[var(--radius-card)] border border-border bg-card p-4"><div><h3 className="text-sm font-semibold">Screenshot</h3><p className="mt-1 break-all text-xs text-muted-foreground">{asset ? asset.name : "Choose one screenshot for the batch."}</p></div><Button variant="outline" className="w-full" disabled={busy} onClick={() => input.current?.click()}>{asset ? "Replace screenshot" : "Choose screenshot"}</Button><h3 className="pt-2 text-sm font-semibold">Mockups <span className="font-normal text-muted-foreground">({doc.batchItems.length}/{MAX_BATCH_ITEMS})</span></h3><div className="max-h-96 space-y-1 overflow-y-auto">{latest.map((item) => { const checked = doc.batchItems.some((entry) => entry.settings.templateId === item.id && entry.settings.templateVersion === item.version); return <label key={`${item.id}@${item.version}`} className="flex items-center gap-2 rounded-[var(--radius-control)] px-1 py-1.5 text-xs"><input type="checkbox" checked={checked} disabled={busy || (!checked && doc.batchItems.length >= MAX_BATCH_ITEMS)} onChange={() => onToggle(item)} className="size-4 accent-primary" />{item.name}</label>; })}</div></div>
      <div className="space-y-3"><div className="flex flex-wrap gap-2" role="group" aria-label="Choose batch preview">{doc.batchItems.map((item, index) => { const itemTemplate = templates.find((entry) => entry.id === item.settings.templateId && entry.version === item.settings.templateVersion); return <span key={item.id} className="flex items-center gap-1"><Button size="sm" variant={selected?.id === item.id ? "secondary" : "outline"} aria-pressed={selected?.id === item.id} onClick={() => setSelectedId(item.id)}>{index + 1}. {itemTemplate?.name ?? "Missing mockup"}</Button><button type="button" aria-label={`Remove ${itemTemplate?.name ?? "missing mockup"} from batch`} disabled={busy} onClick={() => onRemove(item.id)} className="rounded-[var(--radius-control)] px-2 py-1 text-sm text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">×</button></span>; })}</div>{selected && template ? <div className="checkerboard rounded-[var(--radius-card)] p-4"><canvas ref={canvas} className="mx-auto block max-h-[60vh] max-w-full" aria-label={`Batch preview: ${template.name}`} role="img" /></div> : <div className="rounded-[var(--radius-card)] border border-dashed border-border p-12 text-center text-sm text-muted-foreground">Choose mockups to review them here.</div>}{selected && previewError && <p role="alert" className="text-sm text-destructive">{previewError}</p>}</div>
      <div className="space-y-3 rounded-[var(--radius-card)] border border-border bg-card p-4"><h3 className="text-sm font-semibold">{template ? `${template.name} crop` : "Screen crop"}</h3>{estimated?.upscales && <p role="status" className="rounded border border-warning/40 bg-warning/10 p-2 text-xs text-warning-foreground">The screenshot will enlarge about {estimated.scale.toFixed(2)}×. Use a larger source or reduce output size or zoom.</p>}{selected && template ? <ScreenControls template={template} asset={asset} settings={selected.settings} onChange={(settings) => onSettings(selected.id, settings)} /> : <p className="text-xs text-muted-foreground">Choose a mockup to adjust its crop.</p>}</div>
    </div>
    {progress && <p role="status" className="text-sm text-muted-foreground">{progress}</p>}
    {failures.length > 0 && <div role="alert" className="rounded-[var(--radius-control)] border border-destructive/40 bg-destructive-surface p-3 text-sm text-destructive-foreground"><p>Some mockups could not be exported:</p><ul className="mt-1 list-disc pl-5">{failures.map((failure, index) => <li key={index}>{failure}</li>)}</ul></div>}
    {results.length > 0 && <details className="rounded-[var(--radius-control)] border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Completed results ({results.length})</summary><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={onDownloadPartial}>Download completed ZIP</Button>{results.map((file) => <Button key={file.name} size="sm" variant="outline" onClick={() => onDownload(file)}>{file.name}</Button>)}</div></details>}
  </section>;
}
