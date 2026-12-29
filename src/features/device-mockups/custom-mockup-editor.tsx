"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { deleteCustomTemplate, listCustomTemplates, saveCustomTemplate } from "./custom-templates";
import { blobToDataUrl } from "./storage";
import { loadMockupImage } from "./render";
import type { MockupCategory, MockupTemplate, NormalizedPoint } from "./model";

const names = ["Top left", "Top right", "Bottom right", "Bottom left"];
const input = "w-full rounded-[var(--radius-control)] border border-border bg-background px-2 py-2 text-sm text-foreground";

export function CustomMockupEditor() {
  const [template, setTemplate] = useState<MockupTemplate | null>(null);
  const [saved, setSaved] = useState<MockupTemplate[]>([]);
  const [message, setMessage] = useState("");
  const preview = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const refresh = async () => { try { setSaved(await listCustomTemplates()); } catch { setMessage("Could not load custom mockups from browser storage."); } };
  useEffect(() => { void refresh(); }, []);

  async function importScene(file?: File) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 40 * 1024 * 1024) { setMessage("Choose a PNG, JPEG, or WebP image under 40 MB."); return; }
    try {
      const data = await blobToDataUrl(file);
      const image = await loadMockupImage(data);
      if (image.width > 16000 || image.height > 16000 || image.width * image.height > 32000000) throw new Error("The scene image is too large.");
      setTemplate({ id: `custom-${crypto.randomUUID()}`, version: 1, name: file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Custom mockup", category: "phone", orientation: "portrait", tags: ["custom"], license: "User supplied", description: "Custom scene saved in this browser.", sceneSrc: data, previewSrc: data, sceneWidth: image.width, sceneHeight: image.height, screenCorners: [{ x: 0.25, y: 0.2 }, { x: 0.75, y: 0.2 }, { x: 0.75, y: 0.8 }, { x: 0.25, y: 0.8 }], screenAspectRatio: 0.75, screenCornerRadius: 0 });
      setMessage("Move the four corners to the visible screen edges.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not open the image."); }
  }
  function corner(index: number, point: NormalizedPoint) {
    setTemplate((current) => { if (!current) return current; const corners = [...current.screenCorners] as MockupTemplate["screenCorners"]; corners[index] = { x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) }; return { ...current, screenCorners: corners }; });
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    if (dragging.current === null || !preview.current) return;
    const rect = preview.current.getBoundingClientRect();
    corner(dragging.current, { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height });
  }
  async function save() {
    if (!template) return;
    try { await saveCustomTemplate(template); setTemplate(null); await refresh(); setMessage("Custom mockup saved. Open the editor to use it."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save the custom mockup."); }
  }
  async function remove(item: MockupTemplate) {
    if (!window.confirm(`Remove ${item.name}? Projects using it will need this mockup restored.`)) return;
    try { await deleteCustomTemplate(item.id); await refresh(); setMessage("Custom mockup removed."); } catch { setMessage("Could not remove the custom mockup."); }
  }

  return <main className="min-h-screen bg-background p-5 text-foreground">
    <div className="mx-auto max-w-6xl space-y-5"><header><Link className="text-sm underline" href="/tools/device-mockups">Back to mockups</Link><h1 className="mt-2 text-xl font-semibold">Custom mockups</h1><p className="mt-1 text-sm text-muted-foreground">Choose your own scene and mark its screen. Custom mockups stay in this browser; project files do not include the scene.</p></header>
      <label className="block text-sm">Scene image <input className="mt-2 block" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void importScene(event.target.files?.[0])} /></label>
      {message && <p role="status" className="text-sm">{message}</p>}
      {template && <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]"><div ref={preview} className="relative h-fit w-full" style={{ aspectRatio: `${template.sceneWidth}/${template.sceneHeight}` }}><img src={template.sceneSrc} alt="Scene with screen corner handles" className="block size-full" /><svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1 1" preserveAspectRatio="none"><polygon points={template.screenCorners.map((p) => `${p.x},${p.y}`).join(" ")} fill="rgba(80,110,240,.25)" stroke="#4263eb" strokeWidth="0.004" /></svg>{template.screenCorners.map((point, index) => <button key={names[index]} type="button" aria-label={`Move ${names[index]} corner`} className="absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary focus-visible:outline-2 focus-visible:outline-ring" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%`, touchAction: "none" }} onPointerDown={(event) => { dragging.current = index; event.currentTarget.setPointerCapture(event.pointerId); move(event); }} onPointerMove={move} onPointerUp={() => { dragging.current = null; }} onPointerCancel={() => { dragging.current = null; }} />)}</div>
        <div className="space-y-4"><label className="block text-sm">Name<input className={input} value={template.name} maxLength={80} onChange={(event) => setTemplate({ ...template, name: event.target.value })} /></label><label className="block text-sm">Device<select className={input} value={template.category} onChange={(event) => setTemplate({ ...template, category: event.target.value as MockupCategory })}>{["phone", "tablet", "laptop", "monitor"].map((value) => <option key={value}>{value}</option>)}</select></label><label className="block text-sm">Screen orientation<select className={input} value={template.orientation} onChange={(event) => setTemplate({ ...template, orientation: event.target.value as MockupTemplate["orientation"] })}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label><label className="block text-sm">Screen width ÷ height<input className={input} type="number" min="0.1" max="10" step="0.01" value={template.screenAspectRatio} onChange={(event) => setTemplate({ ...template, screenAspectRatio: event.target.valueAsNumber })} /></label><label className="block text-sm">Corner radius<input className={input} type="number" min="0" max="0.2" step="0.005" value={template.screenCornerRadius} onChange={(event) => setTemplate({ ...template, screenCornerRadius: event.target.valueAsNumber })} /></label><fieldset><legend className="text-sm font-semibold">Screen corners (0–1)</legend>{template.screenCorners.map((point, index) => <div key={names[index]} className="mt-2 grid grid-cols-[1fr_80px_80px] items-center gap-2 text-xs"><span>{names[index]}</span>{(["x", "y"] as const).map((axis) => <label key={axis}><span className="sr-only">{names[index]} {axis}</span><input className={input} type="number" min="0" max="1" step="0.001" value={point[axis]} onChange={(event) => { if (Number.isFinite(event.target.valueAsNumber)) corner(index, { ...point, [axis]: event.target.valueAsNumber }); }} /></label>)}</div>)}</fieldset><Button onClick={() => void save()}>Save custom mockup</Button></div></div>}
      <section><h2 className="text-base font-semibold">Saved in this browser</h2>{saved.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No custom mockups yet.</p> : <ul className="mt-2 space-y-2">{saved.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 rounded border border-border p-3 text-sm"><span>{item.name}</span><Button variant="outline" size="sm" onClick={() => void remove(item)}>Remove</Button></li>)}</ul>}</section>
    </div>
  </main>;
}
