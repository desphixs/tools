"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { listMockupTemplates, validateTemplate } from "./catalog";
import { createDefaultComposition, type MockupTemplate, type NormalizedPoint } from "./model";
import { loadMockupImage, renderMockup, type LoadedMockupImage, type MockupLayers } from "./render";

const cornerNames = ["Top left", "Top right", "Bottom right", "Bottom left"] as const;
const inputClass = "w-full rounded-[var(--radius-control)] border border-border bg-background px-2 py-1.5 text-sm text-foreground";

function gridImage(mode: "grid" | "light" | "dark"): LoadedMockupImage {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 800;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  ctx.fillStyle = mode === "dark" ? "#18181b" : "#f8fafc";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = mode === "dark" ? "#a1a1aa" : "#334155";
  ctx.lineWidth = mode === "grid" ? 3 : 1;
  for (let x = 0; x <= canvas.width; x += 100) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
  for (let y = 0; y <= canvas.height; y += 100) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
  ctx.strokeStyle = "#f43f5e";
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
  ctx.fillStyle = mode === "dark" ? "#fff" : "#0f172a";
  ctx.font = "bold 64px sans-serif";
  ctx.fillText("SCREEN CALIBRATION", 50, 100);
  return { image: canvas, width: canvas.width, height: canvas.height };
}

export function MockupCalibration() {
  const [templates, setTemplates] = useState<MockupTemplate[]>([]);
  const [template, setTemplate] = useState<MockupTemplate | null>(null);
  const [scene, setScene] = useState<LoadedMockupImage | null>(null);
  const [layers, setLayers] = useState<MockupLayers>({});
  const [mode, setMode] = useState<"grid" | "light" | "dark">("grid");
  const [showGuide, setShowGuide] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [sample, setSample] = useState<LoadedMockupImage | null>(null);
  const [sceneOverride, setSceneOverride] = useState<string | null>(null);
  const [maskOverride, setMaskOverride] = useState<string | null>(null);
  const [foregroundOverride, setForegroundOverride] = useState<string | null>(null);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const importedUrls = useRef<string[]>([]);

  useEffect(() => () => { importedUrls.current.forEach((url) => URL.revokeObjectURL(url)); }, []);

  useEffect(() => { void listMockupTemplates().then((items) => { const latest = items.filter((item) => !items.some((other) => other.id === item.id && other.version > item.version)); setTemplates(latest); setTemplate(latest[0] ? structuredClone(latest[0]) : null); }); }, []);
  useEffect(() => {
    if (!template) return;
    let active = true;
    setScene(null);
    Promise.all([
      loadMockupImage(sceneOverride ?? template.sceneSrc),
      maskOverride || template.screenMaskSrc ? loadMockupImage(maskOverride ?? template.screenMaskSrc!) : Promise.resolve(undefined),
      foregroundOverride || template.foregroundSrc ? loadMockupImage(foregroundOverride ?? template.foregroundSrc!) : Promise.resolve(undefined),
    ]).then(([image, screenMask, foreground]) => {
      if (!active) return;
      if (image.width !== template.sceneWidth || image.height !== template.sceneHeight) throw new Error("Scene dimensions do not match the metadata.");
      if (foreground && (foreground.width !== image.width || foreground.height !== image.height)) throw new Error("Foreground dimensions must match the scene.");
      setScene(image); setLayers({ screenMask, foreground }); setError("");
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load the scene or layers."); });
    return () => { active = false; };
  }, [template?.sceneSrc, template?.screenMaskSrc, template?.foregroundSrc, template?.sceneWidth, template?.sceneHeight, sceneOverride, maskOverride, foregroundOverride]);
  useEffect(() => {
    if (!canvas.current || !scene || !template) return;
    if (!validateTemplate(template)) { setError("Enter valid template metadata and a convex screen quadrilateral."); return; }
    try {
      renderMockup(canvas.current, template, scene, sample ?? gridImage(mode), createDefaultComposition(), showGuide, 1, layers);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not render this template."); }
  }, [template, scene, layers, mode, showGuide, sample]);

  if (!template) return <main className="p-8 text-sm">Loading templates…</main>;
  const update = (patch: Partial<MockupTemplate>) => setTemplate((current) => current ? { ...current, ...patch } : current);
  const updateCorner = (index: number, point: NormalizedPoint) => {
    setTemplate((current) => {
      if (!current) return current;
      const corners = [...current.screenCorners] as MockupTemplate["screenCorners"];
      corners[index] = { x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) };
      return { ...current, screenCorners: corners };
    });
  };
  const moveCorner = (event: PointerEvent<HTMLButtonElement>) => {
    if (dragging.current === null || !preview.current) return;
    const rect = preview.current.getBoundingClientRect();
    updateCorner(dragging.current, { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height });
  };
  const reset = () => { const original = templates.find((item) => item.id === template.id); if (original) setTemplate(structuredClone(original)); };
  const importImage = async (file: File | undefined, kind: "scene" | "mask" | "foreground" | "sample") => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 40 * 1024 * 1024) { setError("Choose a PNG, JPEG, or WebP image under 40 MB."); return; }
    const url = URL.createObjectURL(file);
    try {
      const loaded = await loadMockupImage(url);
      if (loaded.width > 16000 || loaded.height > 16000 || loaded.width * loaded.height > 32000000) throw new Error("Image dimensions are too large.");
      importedUrls.current.push(url);
      if (kind === "sample") { setSample(loaded); } else if (kind === "scene") { setSceneOverride(url); update({ sceneWidth: loaded.width, sceneHeight: loaded.height }); } else if (kind === "mask") setMaskOverride(url); else setForegroundOverride(url);
      setError("");
      // The loaded image and layer previews retain the URL until the page is closed.
    } catch (cause) { URL.revokeObjectURL(url); setError(cause instanceof Error ? cause.message : "Could not open image."); }
  };
  const download = () => {
    if (!validateTemplate(template) || !scene) { setError("Fix the template metadata and load its assets before exporting."); return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify(template, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = `${template.id}.json`; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const downloadPreview = () => {
    if (!scene || !validateTemplate(template)) { setError("Fix the template metadata and load its assets before exporting."); return; }
    try {
      const output = document.createElement("canvas");
      renderMockup(output, template, scene, sample ?? gridImage(mode), createDefaultComposition(), false, 1, layers);
      output.toBlob((blob) => {
        if (!blob) { setError("The calibration image could not be created."); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a"); a.href = url; a.download = `${template.id}-calibration.png`; a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, "image/png");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The calibration image could not be created."); }
  };

  return <main className="min-h-screen bg-background text-foreground">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
      <div><Link href="/tools/device-mockups" className="text-xs text-muted-foreground underline">Back to editor</Link><h1 className="mt-1 text-lg font-semibold">Template calibration</h1><p className="text-sm text-muted-foreground">Internal authoring tool · changes are exported, not applied to the catalog.</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={reset}>Reset template</Button><Button variant="outline" onClick={downloadPreview}>Export preview</Button><Button onClick={download}>Export metadata</Button></div>
    </header>
    <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="min-w-0 space-y-3" aria-label="Calibration preview">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label>Test image <select className={`${inputClass} ml-2 w-auto`} value={mode} onChange={(event) => { setSample(null); setMode(event.target.value as typeof mode); }}><option value="grid">High contrast grid</option><option value="light">Light grid</option><option value="dark">Dark grid</option></select></label>
          <label className="text-xs">Use screenshot <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void importImage(event.target.files?.[0], "sample")} /></label>
          <label className="text-xs">Zoom <select className={inputClass} value={zoom} onChange={(event) => setZoom(Number(event.target.value))}><option value={1}>100%</option><option value={1.5}>150%</option><option value={2}>200%</option><option value={3}>300%</option></select></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={showGuide} onChange={(event) => setShowGuide(event.target.checked)} /> Show guides</label>
        </div>
        <div className="max-h-[75vh] overflow-auto"><div ref={preview} className="relative overflow-hidden bg-muted" style={{ width: `${zoom * 100}%`, aspectRatio: `${template.sceneWidth} / ${template.sceneHeight}` }}>
          <canvas ref={canvas} className="block h-full w-full" aria-label="Calibration preview" />
          {showGuide && template.screenCorners.map((point, index) => <button key={cornerNames[index]} type="button" aria-label={`Move ${cornerNames[index]} screen corner`} title={cornerNames[index]} className="absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%`, touchAction: "none" }} onPointerDown={(event) => { dragging.current = index; event.currentTarget.setPointerCapture(event.pointerId); moveCorner(event); }} onPointerMove={moveCorner} onPointerUp={() => { dragging.current = null; }} onPointerCancel={() => { dragging.current = null; }} onKeyDown={(event) => { const step = event.shiftKey ? 0.01 : 0.001; const delta = event.key === "ArrowLeft" ? [-step, 0] : event.key === "ArrowRight" ? [step, 0] : event.key === "ArrowUp" ? [0, -step] : event.key === "ArrowDown" ? [0, step] : null; if (delta) { event.preventDefault(); updateCorner(index, { x: point.x + delta[0], y: point.y + delta[1] }); } }} />)}
        </div></div>
        <p className="text-xs text-muted-foreground">Drag corner handles, nudge with arrow keys (Shift for larger steps), or enter normalized coordinates. Mask alpha is applied in screen space; the foreground is a transparent image matching the scene dimensions.</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </section>
      <aside className="space-y-5">
        <div className="space-y-2 text-xs"><p className="font-semibold">Preview local assets</p>{(["scene", "mask", "foreground"] as const).map((kind) => <label key={kind} className="block capitalize">{kind} <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void importImage(event.target.files?.[0], kind)} /></label>)}<p className="text-muted-foreground">Local files are previews only. Copy them to the project and enter their final paths before exporting metadata.</p><button type="button" className="underline" onClick={() => { setSceneOverride(null); setMaskOverride(null); setForegroundOverride(null); setSample(null); }}>Clear local previews</button></div>
        <fieldset className="space-y-1 text-xs"><legend className="font-semibold">Before publishing</legend>{["Scene and layer rights recorded", "Screen edges and corners aligned", "Light, dark and portrait screenshots reviewed", "Preview and export reviewed at full size"].map((item) => <label key={item} className="flex gap-2"><input type="checkbox" />{item}</label>)}</fieldset>
        <label className="block space-y-1 text-sm">Template<select className={inputClass} value={template.id} onChange={(event) => { const next = templates.find((item) => item.id === event.target.value); if (next) setTemplate(structuredClone(next)); }}>{templates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="block space-y-1 text-sm">Template ID<input className={inputClass} value={template.id} onChange={(event) => update({ id: event.target.value })} /></label>
        <label className="block space-y-1 text-sm">Name<input className={inputClass} value={template.name} onChange={(event) => update({ name: event.target.value })} /></label>
        <label className="block space-y-1 text-sm">Preview path<input className={inputClass} value={template.previewSrc} onChange={(event) => update({ previewSrc: event.target.value })} /></label>
        <label className="block space-y-1 text-sm">Rights and provenance<input className={inputClass} value={template.license} onChange={(event) => update({ license: event.target.value })} /></label>
        <fieldset className="space-y-2"><legend className="mb-2 text-sm font-semibold">Screen corners</legend>{template.screenCorners.map((point, index) => <div key={cornerNames[index]} className="grid grid-cols-[1fr_80px_80px] items-center gap-2 text-xs"><span>{cornerNames[index]}</span>{(["x", "y"] as const).map((axis) => <label key={axis}><span className="sr-only">{cornerNames[index]} {axis}</span><input className={inputClass} type="number" min="0" max="1" step="0.0001" value={point[axis]} onChange={(event) => { const value = event.target.valueAsNumber; if (Number.isFinite(value)) updateCorner(index, { ...point, [axis]: value }); }} /></label>)}</div>)}</fieldset>
        <label className="block space-y-1 text-sm">Screen aspect ratio<input className={inputClass} type="number" min="0.1" max="10" step="0.01" value={template.screenAspectRatio} onChange={(event) => update({ screenAspectRatio: event.target.valueAsNumber })} /></label>
        <label className="block space-y-1 text-sm">Corner radius (relative to shorter side)<input className={inputClass} type="number" min="0" max="0.2" step="0.001" value={template.screenCornerRadius} onChange={(event) => update({ screenCornerRadius: event.target.valueAsNumber })} /></label>
        <label className="block space-y-1 text-sm">Scene path<input className={inputClass} value={template.sceneSrc} onChange={(event) => update({ sceneSrc: event.target.value })} /></label>
        <div className="grid grid-cols-2 gap-2"><label className="block space-y-1 text-sm">Scene width<input className={inputClass} type="number" min="1" step="1" value={template.sceneWidth} onChange={(event) => update({ sceneWidth: event.target.valueAsNumber })} /></label><label className="block space-y-1 text-sm">Scene height<input className={inputClass} type="number" min="1" step="1" value={template.sceneHeight} onChange={(event) => update({ sceneHeight: event.target.valueAsNumber })} /></label></div>
        <label className="block space-y-1 text-sm">Screen mask path (optional)<input className={inputClass} value={template.screenMaskSrc ?? ""} onChange={(event) => update({ screenMaskSrc: event.target.value || undefined })} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={template.screenMaskInvert ?? false} onChange={(event) => update({ screenMaskInvert: event.target.checked })} /> Invert mask alpha</label>
        <label className="block space-y-1 text-sm">Foreground path (optional)<input className={inputClass} value={template.foregroundSrc ?? ""} onChange={(event) => update({ foregroundSrc: event.target.value || undefined })} /></label>
        <label className="block space-y-1 text-sm">Foreground opacity<input className={inputClass} type="number" min="0" max="1" step="0.01" value={template.foregroundOpacity ?? 1} onChange={(event) => update({ foregroundOpacity: event.target.valueAsNumber })} /></label>
      </aside>
    </div>
  </main>;
}
