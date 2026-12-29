"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { listMockupTemplates } from "../catalog";
import { constrainCrop } from "../crop";
import { MAX_SOURCE_DIMENSION, MAX_SOURCE_PIXELS, MAX_UPLOAD_BYTES, type MockupAsset, type MockupComposition, type MockupTemplate } from "../model";
import { loadMockupImage } from "../render";
import { createMockupAssetId } from "../storage";
import { batchDocument } from "./batch";
import { BatchPanel } from "./batch-panel";
import { CanvasControls } from "./canvas-controls";
import { MAX_BATCH_ITEMS, MAX_STUDIO_ASSET_BYTES, MAX_STUDIO_LAYERS, newLayer, newStudioDocument, pruneAssets, settingsForTemplate, validStudioDocument, type StudioDocument, type StudioLayer } from "./model";
import { readStudioProject, writeStudioProject } from "./project";
import { StudioPreview } from "./preview";
import { canvasBlob, renderStudio, StudioResources } from "./render";
import { ScreenControls } from "./screen-controls";
import { studioStorage } from "./storage";
import { makeZip } from "./zip";
import { SocialTransferBanner } from "../social-transfer-banner";

const inputClass = "h-9 w-full rounded-[var(--radius-control)] border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring";
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const templateKey = (template: MockupTemplate) => `${template.id}@${template.version}`;

function download(blob: Blob, name: string) {
  if (typeof URL.createObjectURL !== "function") throw new Error("Downloads are unavailable in this browser.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  if (!("download" in a)) { URL.revokeObjectURL(url); throw new Error("Downloads are unavailable in this browser."); }
  a.href = url; a.download = name; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DeviceMockupStudio() {
  const [doc, setDoc] = useState<StudioDocument>(newStudioDocument);
  const docRef = useRef(doc);
  const [templates, setTemplates] = useState<MockupTemplate[]>([]);
  const [templateChoice, setTemplateChoice] = useState("");
  const [mode, setMode] = useState<"compose" | "batch">("compose");
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState<StudioDocument | null>(null);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [failures, setFailures] = useState<string[]>([]);
  const [batchResults, setBatchResults] = useState<{ name: string; blob: Blob }[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const cancelBatch = useRef(false);
  const [history, setHistory] = useState({ undo: false, redo: false });
  const previous = useRef<StudioDocument[]>([]);
  const future = useRef<StudioDocument[]>([]);
  const group = useRef<StudioDocument | null>(null);
  const groupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resources = useRef(new StudioResources()).current;
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const draftEpoch = useRef(0);
  const layerFile = useRef<HTMLInputElement>(null);
  const projectFile = useRef<HTMLInputElement>(null);

  const refreshHistory = () => setHistory({ undo: previous.current.length > 0, redo: future.current.length > 0 });
  const assign = (next: StudioDocument, markDirty = true) => { docRef.current = next; setDoc(next); if (markDirty) { dirtyRef.current = true; setDirty(true); } };
  const finishGroup = () => {
    if (groupTimer.current) clearTimeout(groupTimer.current);
    groupTimer.current = null;
    if (group.current && JSON.stringify(group.current) !== JSON.stringify(docRef.current)) { previous.current = [...previous.current.slice(-39), group.current]; future.current = []; refreshHistory(); }
    group.current = null;
  };
  const beginGroup = () => { if (!group.current) group.current = docRef.current; };
  const edit = (operation: (current: StudioDocument) => StudioDocument, grouped = false) => {
    const before = docRef.current;
    const next = pruneAssets(operation(before));
    if (JSON.stringify(before) === JSON.stringify(next)) return;
    if (grouped) {
      beginGroup();
      if (groupTimer.current) clearTimeout(groupTimer.current);
      groupTimer.current = setTimeout(finishGroup, 500);
    } else { finishGroup(); previous.current = [...previous.current.slice(-39), before]; future.current = []; refreshHistory(); }
    assign(next);
  };
  const undo = () => { finishGroup(); const item = previous.current.pop(); if (!item) return; future.current.push(docRef.current); assign(item); refreshHistory(); };
  const redo = () => { finishGroup(); const item = future.current.pop(); if (!item) return; previous.current.push(docRef.current); assign(item); refreshHistory(); };

  useEffect(() => {
    let active = true;
    void Promise.all([listMockupTemplates(), studioStorage.load().then((draft) => ({ draft, unavailable: false })).catch(() => ({ draft: undefined, unavailable: true }))]).then(([catalog, saved]) => {
      if (!active) return;
      const { draft, unavailable } = saved;
      if (unavailable) setNotice("Studio recovery is unavailable in this browser. Download a project file to keep your work.");
      setTemplates([...catalog]); setTemplateChoice(catalog[0] ? templateKey(catalog[0]) : "");
      if (draft && validStudioDocument(draft)) setRecovery(draft);
      else { if (draft) setNotice("A previous studio draft could not be restored."); setReady(true); }
    }).catch(() => { if (active) { setError("The mockup library could not be loaded. Refresh to try again."); setReady(true); } });
    return () => { active = false; resources.clear(); if (groupTimer.current) clearTimeout(groupTimer.current); };
  }, [resources]);
  useEffect(() => {
    if (!ready || !dirty) return;
    const epoch = draftEpoch.current;
    const timeout = setTimeout(() => {
      const snapshot = doc;
      saveQueue.current = saveQueue.current.catch(() => undefined).then(() => epoch === draftEpoch.current ? studioStorage.save(snapshot) : undefined).catch(() => setNotice("Studio recovery could not be saved. Download a project file to keep your work."));
    }, 700);
    return () => clearTimeout(timeout);
  }, [doc, dirty, ready]);
  useEffect(() => { resources.retainAssets(new Set(doc.assets.map((asset) => asset.id))); }, [doc.assets, resources]);
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => { if (dirtyRef.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, []);
  useEffect(() => {
    const keydown = (event: globalThis.KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", keydown); return () => window.removeEventListener("keydown", keydown);
  });

  const latest = templates.filter((item) => !templates.some((other) => other.id === item.id && other.version > item.version));
  const selected = doc.layers.find((item) => item.id === doc.selectedId) ?? null;
  const selectedTemplate = selected ? templates.find((item) => item.id === selected.settings.templateId && item.version === selected.settings.templateVersion) ?? null : null;
  const selectedAsset = selected ? doc.assets.find((item) => item.id === selected.settings.assetId) ?? null : null;
  const changeLayer = (id: string, patch: Partial<StudioLayer>, grouped = false) => edit((current) => ({ ...current, layers: current.layers.map((layer) => layer.id === id ? { ...layer, ...patch } : layer) }), grouped);
  const changeSettings = (id: string, settings: MockupComposition, grouped = false) => changeLayer(id, { settings }, grouped);
  const selectLayer = (id: string) => { if (docRef.current.selectedId !== id) assign({ ...docRef.current, selectedId: id }); };
  const addLayer = () => {
    const template = latest.find((item) => templateKey(item) === templateChoice);
    if (!template || docRef.current.layers.length >= MAX_STUDIO_LAYERS) return;
    const layer = newLayer(template);
    edit((current) => ({ ...current, layers: [...current.layers, layer], selectedId: layer.id }));
  };
  const duplicate = () => {
    if (!selected || docRef.current.layers.length >= MAX_STUDIO_LAYERS) return;
    const copy = { ...selected, id: crypto.randomUUID(), x: clamp(selected.x + 0.05, 0, 1), y: clamp(selected.y + 0.05, 0, 1), settings: { ...selected.settings } };
    edit((current) => ({ ...current, layers: [...current.layers, copy], selectedId: copy.id }));
  };
  const removeLayer = () => { if (selected) edit((current) => { const layers = current.layers.filter((item) => item.id !== selected.id); return { ...current, layers, selectedId: layers.at(-1)?.id ?? null }; }); };
  const reorder = (offset: number) => {
    if (!selected) return;
    edit((current) => { const layers = [...current.layers]; const index = layers.findIndex((item) => item.id === selected.id); const next = index + offset; if (index < 0 || next < 0 || next >= layers.length) return current; [layers[index], layers[next]] = [layers[next], layers[index]]; return { ...current, layers }; });
  };
  const align = (where: "left" | "right" | "top" | "bottom" | "center-x" | "center-y") => {
    if (!selected || !selectedTemplate) return;
    const halfW = selected.width / 2;
    const halfH = selected.width * doc.width / doc.height * selectedTemplate.sceneHeight / selectedTemplate.sceneWidth / 2;
    const patch = where === "left" ? { x: clamp(halfW, 0, 1) } : where === "right" ? { x: clamp(1 - halfW, 0, 1) } : where === "top" ? { y: clamp(halfH, 0, 1) } : where === "bottom" ? { y: clamp(1 - halfH, 0, 1) } : where === "center-x" ? { x: 0.5 } : { y: 0.5 };
    changeLayer(selected.id, patch);
  };
  const arrange = (style: "grid" | "stack") => edit((current) => {
    const count = current.layers.length;
    if (!count) return current;
    const columns = Math.ceil(Math.sqrt(count)); const rows = Math.ceil(count / columns);
    return { ...current, layers: current.layers.map((layer, index) => {
      const template = templates.find((item) => item.id === layer.settings.templateId && item.version === layer.settings.templateVersion);
      const width = template ? Math.min(0.85 / columns, 0.85 / rows * current.height / current.width * template.sceneWidth / template.sceneHeight) : 0.85 / columns;
      return style === "grid" ? { ...layer, x: (index % columns + 0.5) / columns, y: (Math.floor(index / columns) + 0.5) / rows, width: Math.max(0.1, width) } : { ...layer, x: clamp(0.5 + (index - (count - 1) / 2) * 0.08, 0, 1), y: clamp(0.5 + (index - (count - 1) / 2) * 0.08, 0, 1), width: 0.6 };
    }) };
  });

  const upload = async (file: File, target: "layer" | "batch", layerId?: string) => {
    setError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { setError("Choose a PNG, JPEG, or WebP image."); return false; }
    if (file.size > MAX_UPLOAD_BYTES) { setError("Choose a screenshot under 40 MB."); return false; }
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const image = await loadMockupImage(url);
      if (image.width > MAX_SOURCE_DIMENSION || image.height > MAX_SOURCE_DIMENSION || image.width * image.height > MAX_SOURCE_PIXELS) throw new Error("Use an image up to 16,000 pixels per side and 32 megapixels total.");
      const asset: MockupAsset = { id: createMockupAssetId(), blob: file, name: file.name || "screenshot", mimeType: file.type, width: image.width, height: image.height, updatedAt: Date.now() };
      const next = target === "batch" ? { ...docRef.current, assets: [...docRef.current.assets, asset], batchAssetId: asset.id, batchItems: docRef.current.batchItems.map((item) => ({ ...item, settings: { ...item.settings, assetId: asset.id, fit: "fill" as const, zoom: 1, panX: 0, panY: 0 } })) } : { ...docRef.current, assets: [...docRef.current.assets, asset], layers: docRef.current.layers.map((layer) => layer.id === layerId ? { ...layer, settings: { ...layer.settings, assetId: asset.id, fit: "fill" as const, zoom: 1, panX: 0, panY: 0 } } : layer) };
      const pruned = pruneAssets(next);
      if (pruned.assets.reduce((sum, item) => sum + item.blob.size, 0) > MAX_STUDIO_ASSET_BYTES) throw new Error("The screenshots exceed the 60 MB studio limit. Use smaller images.");
      edit(() => pruned);
      return true;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The screenshot could not be opened."); return false; }
    finally { URL.revokeObjectURL(url); setBusy(false); }
  };
  const removeScreenshot = () => { if (selected) changeSettings(selected.id, { ...selected.settings, assetId: null, zoom: 1, panX: 0, panY: 0 }); };
  const toggleBatch = (template: MockupTemplate) => edit((current) => {
    const found = current.batchItems.find((item) => item.settings.templateId === template.id && item.settings.templateVersion === template.version);
    if (found) return { ...current, batchItems: current.batchItems.filter((item) => item.id !== found.id) };
    if (current.batchItems.length >= MAX_BATCH_ITEMS) return current;
    return { ...current, batchItems: [...current.batchItems, { id: crypto.randomUUID(), settings: settingsForTemplate(template, current.batchAssetId) }] };
  });
  const setBatchSettings = (id: string, settings: MockupComposition) => edit((current) => ({ ...current, batchItems: current.batchItems.map((item) => item.id === id ? { ...item, settings } : item) }), true);

  const saveProject = async () => { finishGroup(); setBusy(true); setError(""); try { download(await writeStudioProject(docRef.current, templates), "device-mockup-studio.mockupstudio"); setNotice("Project download started. Check your browser’s downloads."); } catch (cause) { setError(cause instanceof Error ? cause.message : "Project could not be saved."); } finally { setBusy(false); } };
  const openProject = async (file: File) => {
    if (dirtyRef.current && !window.confirm("Replace the current studio project?")) return;
    setBusy(true); setError("");
    try { const result = await readStudioProject(file, templates); draftEpoch.current += 1; setTemplates(result.templates); previous.current = []; future.current = []; group.current = null; setBatchResults([]); setFailures([]); setProgress(""); assign(result.document); refreshHistory(); setNotice("Project opened."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Project could not be opened."); }
    finally { setBusy(false); }
  };
  const reset = () => {
    if (dirtyRef.current && !window.confirm("Start a new studio project? Unsaved changes will be lost.")) return;
    draftEpoch.current += 1; finishGroup(); previous.current = []; future.current = []; dirtyRef.current = false; setDirty(false); setBatchResults([]); setFailures([]); setProgress(""); assign(newStudioDocument(), false); refreshHistory();
    saveQueue.current = saveQueue.current.catch(() => undefined).then(() => studioStorage.clear()).catch(() => setNotice("The previous local draft could not be cleared."));
  };
  const exportComposition = async () => {
    const snapshot = docRef.current;
    if (!snapshot.layers.length || snapshot.layers.some((layer) => !layer.settings.assetId)) { setError("Add a screenshot to every device before exporting."); return; }
    if (snapshot.background === "transparent" && snapshot.format !== "image/png") { setError("Choose PNG for a transparent background."); return; }
    setBusy(true); setError(""); setProgress("Rendering composition…");
    try { await new Promise<void>((resolve) => setTimeout(resolve, 0)); const result = await renderStudio(snapshot, templates, resources); if (result.errors.length) throw new Error(result.errors.join(" ")); const blob = await canvasBlob(result.canvas, snapshot.format, snapshot.quality); download(blob, `device-composition.${snapshot.format === "image/png" ? "png" : "jpg"}`); setNotice("Image download started. Check your browser’s downloads."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Export failed. Try a smaller output."); }
    finally { setBusy(false); setProgress(""); }
  };
  const exportBatch = async () => {
    const snapshot = docRef.current;
    if (!snapshot.batchAssetId || !snapshot.batchItems.length) { setError("Choose a screenshot and at least one mockup."); return; }
    setBusy(true); setBatchRunning(true); cancelBatch.current = false; setError(""); setFailures([]); setBatchResults([]);
    const files: { name: string; blob: Blob }[] = []; const errors: string[] = []; let bytes = 0;
    try {
      for (let index = 0; index < snapshot.batchItems.length; index += 1) {
        if (cancelBatch.current) break;
        const item = snapshot.batchItems[index]; const template = templates.find((entry) => entry.id === item.settings.templateId && entry.version === item.settings.templateVersion);
        setProgress(`Rendering ${index + 1} of ${snapshot.batchItems.length}…`); await new Promise<void>((resolve) => setTimeout(resolve, 0));
        try {
          if (!template) throw new Error("Mockup version is missing.");
          const result = await renderStudio(batchDocument(snapshot, item, template), templates, resources);
          if (result.errors.length) throw new Error(result.errors.join(" "));
          const blob = await canvasBlob(result.canvas, "image/png"); result.canvas.width = 1; result.canvas.height = 1;
          if (bytes + blob.size > 100 * 1024 * 1024) throw new Error("ZIP size limit reached. Export fewer mockups or reduce the output size.");
          bytes += blob.size; files.push({ name: `${String(index + 1).padStart(2, "0")}-${template.id}.png`, blob }); setBatchResults([...files]);
        } catch (cause) { errors.push(`${template?.name ?? item.settings.templateId}: ${cause instanceof Error ? cause.message : "Export failed."}`); }
      }
      setFailures(errors);
      if (cancelBatch.current) setProgress(`Export cancelled. ${files.length} completed images are available below.`);
      else if (files.length) { setProgress("Preparing ZIP…"); await new Promise<void>((resolve) => setTimeout(resolve, 0)); download(await makeZip(files, () => cancelBatch.current), "device-mockups.zip"); setProgress(`${files.length} of ${snapshot.batchItems.length} mockups ready. Check your downloads.`); }
      else setProgress("No mockups could be exported.");
    } catch (cause) { if (cause instanceof DOMException && cause.name === "AbortError") setProgress(`Export cancelled. ${files.length} completed images are available below.`); else { setProgress("ZIP could not be created. Download completed images individually."); setError(cause instanceof Error ? cause.message : "The ZIP could not be created. Try fewer mockups."); } }
    finally { setBusy(false); setBatchRunning(false); }
  };

  const numberInput = (label: string, value: number, min: number, max: number, onChange: (value: number) => void) => <label className="block space-y-1 text-xs text-muted-foreground">{label}<input className={inputClass} type="number" min={min} max={max} step="1" value={Math.round(value)} onChange={(event) => { const value = event.target.valueAsNumber; if (Number.isFinite(value)) onChange(clamp(value, min, max)); }} /></label>;
  const projectInput = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (file) void openProject(file); event.currentTarget.value = ""; };

  if (!ready && !recovery) return <main className="p-8 text-sm text-muted-foreground">Loading studio…</main>;
  if (recovery) return <main className="mx-auto max-w-lg space-y-4 p-8"><h1 className="text-lg font-semibold">Recover studio draft?</h1><p className="text-sm text-muted-foreground">A composition or batch from this browser is available.</p><div className="flex gap-2"><Button variant="outline" onClick={() => { setRecovery(null); setReady(true); saveQueue.current = saveQueue.current.catch(() => undefined).then(() => studioStorage.clear()).catch(() => setNotice("The previous local draft could not be cleared.")); }}>Start fresh</Button><Button onClick={() => { assign(recovery, false); dirtyRef.current = true; setDirty(true); setRecovery(null); setReady(true); }}>Restore draft</Button></div></main>;

  return <main className="min-h-screen bg-background text-foreground">
    <SocialTransferBanner disabled={busy} onReturn={async () => { await studioStorage.save(docRef.current); }} onImport={async (file) => { const imported = await upload(file, "batch"); if (imported) setMode("batch"); return imported; }} />
    <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 sm:px-6"><Link href="/tools/device-mockups" onClick={(event) => { if (dirtyRef.current && !window.confirm("Leave the studio? Unsaved changes will be lost.")) event.preventDefault(); }} className="text-sm text-muted-foreground underline">Back to mockups</Link><div className="min-w-0 flex-1"><h1 className="text-sm font-semibold">Device Mockups Studio</h1><p className="text-xs text-muted-foreground">{dirty ? "Unsaved changes · draft kept in this browser" : "Compose and batch mockups"}</p></div><Button variant="outline" size="sm" disabled={!history.undo || busy} onClick={undo}>Undo</Button><Button variant="outline" size="sm" disabled={!history.redo || busy} onClick={redo}>Redo</Button><Button variant="outline" size="sm" disabled={busy} onClick={reset}>New</Button><Button variant="outline" size="sm" disabled={busy} onClick={() => projectFile.current?.click()}>Open project</Button><Button variant="outline" size="sm" disabled={busy} onClick={() => void saveProject()}>Download project</Button><Button size="sm" disabled={busy || !doc.layers.length} onClick={() => void exportComposition()}>Export image</Button><input ref={projectFile} type="file" accept=".mockupstudio,.devicemockup,application/json" className="sr-only" onChange={projectInput} /></header>
    <div className="mx-auto max-w-[1600px] space-y-5 p-4 sm:p-6">
      <div role="group" aria-label="Studio mode" className="flex gap-2"><Button size="sm" variant={mode === "compose" ? "secondary" : "outline"} aria-pressed={mode === "compose"} onClick={() => setMode("compose")}>Compose</Button><Button size="sm" variant={mode === "batch" ? "secondary" : "outline"} aria-pressed={mode === "batch"} onClick={() => setMode("batch")}>Batch</Button></div>
      {mode === "compose" ? <div className="grid gap-4 xl:grid-cols-[250px_minmax(0,1fr)_310px]">
        <aside className="space-y-4 rounded-[var(--radius-card)] border border-border bg-card p-4"><h2 className="text-sm font-semibold">Devices</h2><label className="block space-y-1 text-xs text-muted-foreground">Add a mockup<select className={inputClass} value={templateChoice} onChange={(event) => setTemplateChoice(event.target.value)}>{latest.map((item) => <option key={templateKey(item)} value={templateKey(item)}>{item.name}</option>)}</select></label><Button variant="outline" className="w-full" disabled={busy || !templateChoice || doc.layers.length >= MAX_STUDIO_LAYERS} onClick={addLayer}>Add device ({doc.layers.length}/{MAX_STUDIO_LAYERS})</Button><div className="space-y-2">{doc.layers.map((layer, index) => { const template = templates.find((item) => item.id === layer.settings.templateId && item.version === layer.settings.templateVersion); return <button type="button" key={layer.id} aria-pressed={layer.id === doc.selectedId} onClick={() => selectLayer(layer.id)} className={`block w-full rounded-[var(--radius-control)] border px-3 py-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-ring ${layer.id === doc.selectedId ? "border-primary bg-accent" : "border-border"}`}><span className="block font-medium">{template?.name ?? "Missing mockup"}</span><span className="text-muted-foreground">Layer {index + 1}{layer.settings.assetId ? " · Screenshot added" : " · Needs screenshot"}</span></button>; })}</div>{!doc.layers.length && <p className="text-xs text-muted-foreground">Add devices to build a composition.</p>}<div className="grid grid-cols-2 gap-2"><Button variant="outline" size="sm" disabled={doc.layers.length < 2} onClick={() => arrange("grid")}>Arrange grid</Button><Button variant="outline" size="sm" disabled={doc.layers.length < 2} onClick={() => arrange("stack")}>Stack</Button></div><p className="text-xs text-muted-foreground">Higher numbered layers appear in front.</p></aside>
        <section className="min-w-0 space-y-3"><StudioPreview document={doc} templates={templates} resources={resources} onSelect={selectLayer} onMoveStart={beginGroup} onMoveEnd={finishGroup} onMove={(id, x, y) => changeLayer(id, { x, y }, true)} /><CanvasControls document={doc} onChange={(patch, grouped) => edit((current) => ({ ...current, ...patch }), grouped)} /></section>
        <aside className="space-y-4 rounded-[var(--radius-card)] border border-border bg-card p-4"><h2 className="text-sm font-semibold">Selected device</h2>{selected && selectedTemplate ? <><label className="block space-y-1 text-xs text-muted-foreground">Mockup<select className={inputClass} value={templateKey(selectedTemplate)} onChange={(event) => { const template = templates.find((item) => templateKey(item) === event.target.value); if (template) changeSettings(selected.id, constrainCrop({ ...settingsForTemplate(template, selected.settings.assetId), reflection: selected.settings.reflection, brightness: selected.settings.brightness, colorBlend: selected.settings.colorBlend }, template, selectedAsset)); }}>{!latest.some((item) => templateKey(item) === templateKey(selectedTemplate)) && <option value={templateKey(selectedTemplate)}>{selectedTemplate.name} (saved version)</option>}{latest.map((item) => <option key={templateKey(item)} value={templateKey(item)}>{item.name}</option>)}</select></label><input ref={layerFile} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file, "layer", selected.id); event.currentTarget.value = ""; }} /><div className="flex gap-2"><Button variant="outline" size="sm" disabled={busy} onClick={() => layerFile.current?.click()}>{selectedAsset ? "Replace screenshot" : "Add screenshot"}</Button>{selectedAsset && <Button variant="ghost" size="sm" onClick={removeScreenshot}>Remove</Button>}</div><div className="grid grid-cols-3 gap-2">{numberInput("X (%)", selected.x * 100, 0, 100, (value) => changeLayer(selected.id, { x: value / 100 }, true))}{numberInput("Y (%)", selected.y * 100, 0, 100, (value) => changeLayer(selected.id, { y: value / 100 }, true))}{numberInput("Width (%)", selected.width * 100, 10, 150, (value) => changeLayer(selected.id, { width: value / 100 }, true))}</div><div className="grid grid-cols-3 gap-2">{([ ["left", "Left"], ["center-x", "Center X"], ["right", "Right"], ["top", "Top"], ["center-y", "Center Y"], ["bottom", "Bottom"] ] as const).map(([key, label]) => <Button key={key} variant="outline" size="sm" onClick={() => align(key)}>{label}</Button>)}</div>{selectedTemplate.supportsBackground && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={selected.shadow} onChange={(event) => changeLayer(selected.id, { shadow: event.target.checked })} />Device shadow</label>}<div className="grid grid-cols-2 gap-2"><Button variant="outline" size="sm" onClick={() => reorder(-1)}>Move backward</Button><Button variant="outline" size="sm" onClick={() => reorder(1)}>Move forward</Button><Button variant="outline" size="sm" disabled={doc.layers.length >= MAX_STUDIO_LAYERS} onClick={duplicate}>Duplicate</Button><Button variant="outline" size="sm" onClick={removeLayer}>Remove device</Button></div><div className="border-t border-border pt-4"><ScreenControls template={selectedTemplate} asset={selectedAsset} settings={selected.settings} onChange={(settings) => changeSettings(selected.id, settings, true)} /></div></> : selected ? <div className="space-y-3"><p className="text-xs text-muted-foreground">This mockup version is missing. Restore it or remove this device.</p><Button variant="outline" size="sm" onClick={removeLayer}>Remove missing device</Button></div> : <p className="text-xs text-muted-foreground">Select a device to edit it.</p>}</aside>
      </div> : <div className="space-y-4"><CanvasControls document={doc} onChange={(patch, grouped) => edit((current) => ({ ...current, ...patch }), grouped)} /><BatchPanel document={doc} templates={templates} resources={resources} onUpload={(file) => void upload(file, "batch")} onToggle={toggleBatch} onRemove={(id) => edit((current) => ({ ...current, batchItems: current.batchItems.filter((item) => item.id !== id) }))} onSettings={setBatchSettings} onExport={() => void exportBatch()} onCancel={() => { cancelBatch.current = true; setProgress("Cancelling after the current image…"); }} onDownloadPartial={() => void (async () => { try { setBusy(true); download(await makeZip(batchResults), "device-mockups-partial.zip"); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create the ZIP."); } finally { setBusy(false); } })()} onDownload={(file) => { try { download(file.blob, file.name); setNotice("Download started. Check your browser’s downloads."); } catch (cause) { setError(cause instanceof Error ? cause.message : "Download could not be started."); } }} busy={busy} batchRunning={batchRunning} progress={progress} failures={failures} results={batchResults} /></div>}
      {(error || notice) && <div role={error ? "alert" : "status"} className="flex items-start justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-card p-3 text-sm"><span>{error || notice}</span><button type="button" onClick={() => { setError(""); setNotice(""); }} className="underline">Dismiss</button></div>}
      {busy && progress && mode === "compose" && <p role="status" className="text-sm text-muted-foreground">{progress}</p>}
    </div>
  </main>;
}
