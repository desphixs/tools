"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { ToolBrandMark } from "@/components/tool-brand-mark";
import { GalleryCanvas } from "./components/gallery-canvas";
import { LayoutPicker } from "./components/layout-picker";
import { ScreenStrip } from "./components/screen-strip";
import { GalleryOverview } from "./components/gallery-overview";
import { ExportReview } from "./components/export-review";
import {
  ArrowLeft, ArrowRight, ChevronDown, Download, Eye, FolderOpen,
  ImagePlus, LoaderCircle, Redo2, RotateCcw, Trash2, Undo2, Upload, X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent, type ReactNode } from "react";
import {
  APP_STORE_SPEC_VERSION, getRequirementForSpec, getScreenshotSpec, getSpecDimensions, getSpecOptions,
} from "./catalog";
import {
  createDefaultProject, createId, formatFileSize, MAX_IMAGE_BYTES,
  MAX_PROJECT_FILE_BYTES, MAX_SCREEN_COUNT, MAX_SOURCE_DIMENSION, MAX_SOURCE_PIXELS,
  MAX_TOTAL_SOURCE_BYTES, MAX_ZIP_FILE_BYTES, validatePortableProject, validateProject,
  type ElementTransform, type ExportFormat, type GalleryElement, type GalleryProject, type GalleryScreen, type GalleryStyle,
  type PortableAsset, type PortableProject, type ScreenshotAsset,
} from "./model";
import { screenshotStorage } from "./storage";
import { createGalleryBlob, inspectCrop, inspectResolution, type RenderedElement } from "./render";
import { createZip, type ZipEntry } from "./zip";
import { createSampleScreens } from "./sample";

type LiveAsset = ScreenshotAsset & { url: string };
type EditorTab = "design" | "screenshot" | "object";
const projectAssetIds = (candidate: GalleryProject) => [...candidate.screens.map((screen) => screen.assetId), ...(candidate.style.backgroundAssetId ? [candidate.style.backgroundAssetId] : [])];
const selectClass = "h-9 w-full rounded-[var(--radius-control)] border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50";
const fieldClass = "block space-y-1.5 text-sm";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className={fieldClass}><span className="flex items-center justify-between gap-2"><span className="text-xs font-medium">{label}</span>{hint && <span className="text-xs text-muted-foreground">{hint}</span>}</span>{children}</label>;
}

function SaveStatus({ label, warning }: { label: string; warning: boolean }) {
  return <span role="status" className={`inline-flex max-w-full items-center gap-2 rounded-full border px-2.5 py-1 text-xs ${warning ? "border-warning/30 bg-warning/10 text-warning-foreground" : "border-border bg-muted/40 text-muted-foreground"}`}><span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${warning ? "bg-warning" : "bg-primary"}`} /><span>{label}</span></span>;
}

function OverrideField({ label, overridden, onReset, children }: { label: string; overridden: boolean; onReset: () => void; children: ReactNode }) {
  return <div className="space-y-1.5">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs"><span className="font-medium">{label} · This screen</span><span className="text-muted-foreground">{overridden ? "Customized" : "Using all screens"}</span></div>
    {children}
    {overridden && <button type="button" onClick={onReset} className="rounded text-xs text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Use all screens value</button>}
  </div>;
}

function TransformInput({ label, value, min, max, step, onCommit }: { label: string; value: number; min: number; max: number; step: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const [previousValue, setPreviousValue] = useState(value);
  if (value !== previousValue) { setPreviousValue(value); setDraft(String(value)); }
  const commit = () => {
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) { setDraft(String(value)); return; }
    const next = Math.min(max, Math.max(min, parsed));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };
  return <Field label={label}><Input type="number" inputMode="decimal" value={draft} min={min} max={max} step={step} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") { commit(); event.currentTarget.blur(); } }} /></Field>;
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = name; link.rel = "noopener";
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeBase(name: string) {
  return name.trim().replace(/\.[^.]+$/, "").normalize("NFKD").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 60) || "app-store-set";
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not package a source image."));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read a source image."));
    reader.readAsDataURL(blob);
  });
}

async function inspectImage(file: File) {
  if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) throw new Error(`${file.name}: use a PNG, JPEG, or WebP image.`);
  if (file.size > MAX_IMAGE_BYTES) throw new Error(`${file.name}: images must be 40 MB or smaller.`);
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url;
    await image.decode();
    if (image.naturalWidth > MAX_SOURCE_DIMENSION || image.naturalHeight > MAX_SOURCE_DIMENSION || image.naturalWidth * image.naturalHeight > MAX_SOURCE_PIXELS) {
      throw new Error(`${file.name}: use an image under 16,000 pixels per side and 32 million pixels total.`);
    }
    return { width: image.naturalWidth, height: image.naturalHeight };
  } catch (error) {
    if (error instanceof Error && error.message.includes("use an image under")) throw error;
    throw new Error(`${file.name}: this browser could not read the image.`);
  } finally { URL.revokeObjectURL(url); }
}

export function AppStoreScreenshotsEditor() {
  const [project, setProject] = useState<GalleryProject>(() => createDefaultProject());
  const [assets, setAssets] = useState<Record<string, LiveAsset>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedElement, setSelectedElement] = useState<GalleryElement | null>(null);
  const [renderedElements, setRenderedElements] = useState<RenderedElement[]>([]);
  const [unsafeElements, setUnsafeElements] = useState<GalleryElement[]>([]);
  const [tab, setTab] = useState<EditorTab>("design");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [sampleMode, setSampleMode] = useState(false);
  const [saved, setSaved] = useState<"saving" | "saved" | "session">("saving");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(0);
  const [overflow, setOverflow] = useState(false);
  const [showSafeArea, setShowSafeArea] = useState(false);
  const [presentation, setPresentation] = useState(false);
  const [exportReview, setExportReview] = useState<"current" | "set" | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [presentationIndex, setPresentationIndex] = useState(0);
  const projectRef = useRef(project);
  const assetsRef = useRef(assets);
  const undoStack = useRef<GalleryProject[]>([]);
  const redoStack = useRef<GalleryProject[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const previewHeadingRef = useRef<HTMLDivElement>(null);
  const presentationRef = useRef<HTMLDivElement>(null);
  const presentationCloseRef = useRef<HTMLButtonElement>(null);
  const draggedId = useRef<string | null>(null);
  const transformStartProject = useRef<GalleryProject | null>(null);
  const editGroup = useRef<{ input: HTMLInputElement; started: boolean } | null>(null);
  const assetUrls = useRef(new Set<string>());
  const unsavedAssets = useRef(new Set<string>());
  const draftWrites = useRef<Promise<void>>(Promise.resolve());
  const draftRevision = useRef(0);
  const sampleActive = useRef(false);
  const beforeSample = useRef<{ project: GalleryProject; assets: Record<string, LiveAsset>; selectedId: string | null; undo: GalleryProject[]; redo: GalleryProject[] } | null>(null);

  const pruneUndoAssets = useCallback(() => {
    const referenced = () => new Set([
      ...projectAssetIds(projectRef.current),
      ...undoStack.current.flatMap(projectAssetIds),
      ...redoStack.current.flatMap(projectAssetIds),
    ]);
    const totalReferencedBytes = (ids: Set<string>) => [...ids].reduce((sum, id) => sum + (assetsRef.current[id]?.bytes ?? 0), 0);
    while (totalReferencedBytes(referenced()) > MAX_TOTAL_SOURCE_BYTES * 2 && undoStack.current.length) undoStack.current.shift();
    while (totalReferencedBytes(referenced()) > MAX_TOTAL_SOURCE_BYTES * 2 && redoStack.current.length) redoStack.current.shift();
    setCanUndo(undoStack.current.length > 0); setCanRedo(redoStack.current.length > 0);
    const keep = referenced();
    const next: Record<string, LiveAsset> = {};
    for (const [id, asset] of Object.entries(assetsRef.current)) {
      if (keep.has(id)) next[id] = asset;
      else { URL.revokeObjectURL(asset.url); assetUrls.current.delete(asset.url); }
    }
    assetsRef.current = next; setAssets(next);
  }, []);

  useEffect(() => { projectRef.current = project; }, [project]);
  useEffect(() => { assetsRef.current = assets; }, [assets]);

  const commit = useCallback((next: GalleryProject | ((current: GalleryProject) => GalleryProject)) => {
    const current = projectRef.current;
    const updated = typeof next === "function" ? next(current) : next;
    const complete = { ...updated, updatedAt: Date.now() };
    const group = editGroup.current;
    if (!group || document.activeElement !== group.input || !group.started) {
      undoStack.current = [...undoStack.current.slice(-49), current];
      if (group && document.activeElement === group.input) group.started = true;
    }
    redoStack.current = [];
    projectRef.current = complete; setProject(complete); setError(null);
    pruneUndoAssets();
  }, [pruneUndoAssets]);

  useEffect(() => {
    let cancelled = false;
    const urls = assetUrls.current;
    async function restore() {
      const fresh = createDefaultProject();
      try {
        const draft = await screenshotStorage.getDraft();
        if (cancelled) return;
        if (draft && validateProject(draft.project)) {
          const recovered: Record<string, LiveAsset> = {};
          const assetIds = new Set([...draft.project.screens.map((screen) => screen.assetId), ...(draft.project.style.backgroundAssetId ? [draft.project.style.backgroundAssetId] : [])]);
          for (const assetId of assetIds) {
            const asset = await screenshotStorage.getAsset(assetId);
            if (!asset) continue;
            const url = URL.createObjectURL(asset.blob); assetUrls.current.add(url);
            recovered[asset.id] = { ...asset, url };
          }
          if (cancelled) return;
          const validScreens = draft.project.screens.filter((screen) => recovered[screen.assetId]);
          const missingBackground = draft.project.style.background === "image" && !recovered[draft.project.style.backgroundAssetId ?? ""];
          const restored = { ...draft.project, screens: validScreens, style: missingBackground ? { ...draft.project.style, background: "gradient" as const, backgroundAssetId: null } : draft.project.style };
          projectRef.current = restored; setProject(restored); setAssets(recovered);
          setSelectedId(restored.screens[0]?.id ?? null);
          if (validScreens.length !== draft.project.screens.length || missingBackground) {
            setRecoveryPending(true);
            setNotice("Some images are missing from the local draft. Open a project backup, or continue with the recovered screens. The original draft will remain untouched until you choose.");
          }
          else if (validScreens.length) setNotice("Recovered your last local screenshot set.");
        } else if (draft) {
          setRecoveryPending(true);
          setNotice("The local draft could not be read. Open a project backup or start a new set. The original draft will remain untouched until you choose.");
          projectRef.current = fresh; setProject(fresh);
        } else {
          projectRef.current = fresh; setProject(fresh);
        }
      } catch {
        if (!cancelled) { projectRef.current = fresh; setProject(fresh); setSaved("session"); setNotice("Browser storage is unavailable. This set will stay in memory until you close the page; download a project to keep it."); }
      } finally { if (!cancelled) setReady(true); }
    }
    void restore();
    return () => { cancelled = true; for (const url of urls) URL.revokeObjectURL(url); urls.clear(); };
  }, []);

  useEffect(() => {
    const revision = ++draftRevision.current;
    if (!ready || recoveryPending || sampleMode) return;
    const timer = window.setTimeout(() => {
      if (sampleActive.current) return;
      setSaved("saving");
      if (projectAssetIds(project).some((id) => unsavedAssets.current.has(id))) {
        setSaved("session");
        return;
      }
      draftWrites.current = draftWrites.current.catch(() => {}).then(async () => {
        if (revision !== draftRevision.current || sampleActive.current) return;
        await screenshotStorage.saveDraft(project);
        if (revision === draftRevision.current && !sampleActive.current) setSaved("saved");
      }).catch(() => {
        if (revision === draftRevision.current && !sampleActive.current) { setSaved("session"); setNotice("Could not save a local recovery draft. Your current edits remain available; download a project to keep them."); }
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [project, ready, recoveryPending, sampleMode]);

  const selectedIndex = Math.max(0, project.screens.findIndex((screen) => screen.id === selectedId));
  const selected = project.screens[selectedIndex];
  const selectedAsset = selected ? assets[selected.assetId] : undefined;
  const imageUrls = useMemo(() => Object.fromEntries(Object.entries(assets).map(([id, asset]) => [id, asset.url])), [assets]);
  const selectedElementGeometry = selectedElement ? renderedElements.find((element) => element.type === selectedElement) : undefined;
  const selectedStyle = selected ? { ...project.style, ...selected.overrides } : project.style;
  const selectedElementName = selectedElement ? ({ headline: "Headline", subtitle: "Subtitle", device: project.family === "iphone" ? "Phone frame" : "Tablet frame", screenshot: "Screenshot image" } satisfies Record<GalleryElement, string>)[selectedElement] : "";
  const currentElementTransform = selectedElement && selected
    ? selectedElementGeometry
      ? { centerX: selectedElementGeometry.centerX, centerY: selectedElementGeometry.centerY, scale: selectedElementGeometry.scale, rotation: selectedElementGeometry.rotation }
      : selected.elementTransforms?.[selectedElement] ?? { centerX: 50, centerY: 50, scale: 1, rotation: 0 }
    : null;
  const activeSpec = getScreenshotSpec(project.specId);
  const activeRequirement = getRequirementForSpec(project.specId);
  const output = activeSpec ? getSpecDimensions(activeSpec, project.orientation) : { width: 1179, height: 2556 };
  const totalBytes = useMemo(() => project.screens.reduce((sum, screen) => sum + screen.bytes, 0) + (project.style.backgroundAssetId ? assets[project.style.backgroundAssetId]?.bytes ?? 0 : 0), [project.screens, project.style.backgroundAssetId, assets]);
  const undo = () => {
    editGroup.current = null;
    const previous = undoStack.current.pop(); if (!previous) return;
    if (!previous.screens.length) setOverviewOpen(false);
    redoStack.current = [...redoStack.current, projectRef.current];
    const restoredScreen = previous.screens.find((screen) => !projectRef.current.screens.some((item) => item.id === screen.id));
    if (restoredScreen) { setSelectedId(restoredScreen.id); if (restoredScreen.id !== selectedId) { setSelectedElement(null); setTab("design"); } }
    else if (!previous.screens.some((screen) => screen.id === selectedId)) { setSelectedId(previous.screens[0]?.id ?? null); setSelectedElement(null); setTab("design"); }
    const restored = { ...previous, updatedAt: Date.now() }; projectRef.current = restored; setProject(restored); setError(null);
    pruneUndoAssets();
  };
  const redo = () => {
    editGroup.current = null;
    const next = redoStack.current.pop(); if (!next) return;
    if (!next.screens.length) setOverviewOpen(false);
    undoStack.current = [...undoStack.current, projectRef.current];
    const restoredScreen = next.screens.find((screen) => !projectRef.current.screens.some((item) => item.id === screen.id));
    if (restoredScreen) { setSelectedId(restoredScreen.id); if (restoredScreen.id !== selectedId) { setSelectedElement(null); setTab("design"); } }
    else if (!next.screens.some((screen) => screen.id === selectedId)) { setSelectedId(next.screens[0]?.id ?? null); setSelectedElement(null); setTab("design"); }
    const restored = { ...next, updatedAt: Date.now() }; projectRef.current = restored; setProject(restored); setError(null);
    pruneUndoAssets();
  };

  const addFiles = useCallback(async (list: FileList | File[]) => {
    const current = projectRef.current;
    const incoming = Array.from(list);
    if (!incoming.length || !ready || busy || recoveryPending) return;
    setBusy("Adding screenshots…"); setError(null); setNotice(null);
    const slots = MAX_SCREEN_COUNT - current.screens.length;
    if (slots <= 0) { setNotice("A screenshot set can contain up to 10 screens. Remove a screen before adding another."); setBusy(""); return; }
    const chosen = incoming.slice(0, slots);
    let nextScreens = [...current.screens];
    const currentAssets = { ...assetsRef.current };
    const backgroundBytes = current.style.backgroundAssetId ? currentAssets[current.style.backgroundAssetId]?.bytes ?? 0 : 0;
    let added = 0;
    let storageFailed = false;
    const failures: string[] = [];
    for (const [index, file] of chosen.entries()) {
      setBusy(`Adding screenshot ${index + 1} of ${chosen.length}…`);
      setProgress(Math.round(index / chosen.length * 100));
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      try {
        if (nextScreens.reduce((sum, screen) => sum + screen.bytes, backgroundBytes) + file.size > MAX_TOTAL_SOURCE_BYTES) throw new Error("A screenshot set can contain up to 80 MB of source images. Use smaller images or remove a screen.");
        const { width, height } = await inspectImage(file);
        const id = createId("image");
        const asset: ScreenshotAsset = { id, blob: file, name: file.name, mimeType: file.type, width, height, bytes: file.size };
        const url = URL.createObjectURL(file); assetUrls.current.add(url);
        try { await screenshotStorage.saveAsset(asset); unsavedAssets.current.delete(id); } catch { storageFailed = true; unsavedAssets.current.add(id); }
        currentAssets[id] = { ...asset, url };
        nextScreens = [...nextScreens, { id: createId(), assetId: id, name: file.name, mimeType: file.type, width, height, bytes: file.size, fit: "cover", zoom: 1, focalX: 0, focalY: 0, overrides: {} }];
        added += 1;
      } catch (cause) { failures.push(cause instanceof Error ? cause.message : `${file.name}: could not add this image.`); }
    }
    if (added) {
      const mergedAssets = { ...assetsRef.current, ...Object.fromEntries(Object.entries(currentAssets).filter(([id]) => !assetsRef.current[id])) };
      assetsRef.current = mergedAssets; setAssets(mergedAssets);
      const addedScreens = nextScreens.slice(current.screens.length);
      commit((latest) => ({ ...latest, screens: [...latest.screens, ...addedScreens] })); setSelectedId(addedScreens[addedScreens.length - 1]?.id ?? null); setSelectedElement(null); setTab("design");
    }
    if (incoming.length > chosen.length) failures.push(`${incoming.length - chosen.length} file(s) were not added because a set can contain only 10 screens.`);
    if (storageFailed) failures.push("Some images could not be saved in browser storage. Download a project backup to keep them.");
    if (failures.length) setError(`${added ? `Added ${added} screen${added === 1 ? "" : "s"}. ` : ""}${failures.join(" ")}`);
    else if (added) setNotice(`Added ${added} ${added === 1 ? "screen" : "screens"}. Select a screen to edit it, then download your set.`);
    setBusy(""); setProgress(0);
  }, [busy, commit, ready, recoveryPending]);

  const removeSelected = () => {
    if (!selected) return;
    const nextScreens = project.screens.filter((screen) => screen.id !== selected.id);
    if (!nextScreens.length) setOverviewOpen(false);
    commit({ ...project, screens: nextScreens });
    setSelectedId(nextScreens[Math.min(selectedIndex, nextScreens.length - 1)]?.id ?? null);
    setSelectedElement(null); setTab("design");
    setNotice(nextScreens.length ? "Screen removed. Use Undo to restore it." : "The set is empty. Add at least one screenshot to export.");
  };

  const replaceSelectedFile = async (file?: File) => {
    if (busy) { if (replaceInputRef.current) replaceInputRef.current.value = ""; return; }
    const currentScreen = projectRef.current.screens.find((screen) => screen.id === selectedId);
    if (!file || !currentScreen) return;
    try {
      if (totalBytes - currentScreen.bytes + file.size > MAX_TOTAL_SOURCE_BYTES) throw new Error("A screenshot set can contain up to 80 MB of source images.");
      const { width, height } = await inspectImage(file);
      const id = createId("image");
      const asset: ScreenshotAsset = { id, blob: file, name: file.name, mimeType: file.type, width, height, bytes: file.size };
      const url = URL.createObjectURL(file); assetUrls.current.add(url);
      let storageFailed = false;
      try { await screenshotStorage.saveAsset(asset); unsavedAssets.current.delete(id); } catch { unsavedAssets.current.add(id); storageFailed = true; }
      const updatedAssets = { ...assetsRef.current, [id]: { ...asset, url } };
      assetsRef.current = updatedAssets; setAssets(updatedAssets);
      commit((current) => ({ ...current, screens: current.screens.map((screen) => screen.id === currentScreen.id ? { ...screen, assetId: id, name: file.name, mimeType: file.type, width, height, bytes: file.size, fit: "cover", zoom: 1, focalX: 0, focalY: 0 } : screen) }));
      setNotice(storageFailed ? "Replacement is available only in this session. Download a project backup to keep it." : `Replaced screen ${currentScreen.name}. Use Undo to restore it.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not replace this screenshot."); }
    finally { if (replaceInputRef.current) replaceInputRef.current.value = ""; }
  };

  const addBackgroundFile = async (file?: File) => {
    if (busy) { if (backgroundInputRef.current) backgroundInputRef.current.value = ""; return; }
    if (!file) return;
    try {
      const previousBytes = projectRef.current.style.backgroundAssetId ? assetsRef.current[projectRef.current.style.backgroundAssetId]?.bytes ?? 0 : 0;
      if (totalBytes - previousBytes + file.size > MAX_TOTAL_SOURCE_BYTES) throw new Error("Screenshots and background images can total up to 80 MB.");
      const { width, height } = await inspectImage(file);
      const id = createId("background");
      const asset: ScreenshotAsset = { id, blob: file, name: file.name, mimeType: file.type, width, height, bytes: file.size };
      const url = URL.createObjectURL(file); assetUrls.current.add(url);
      let storageFailed = false;
      try { await screenshotStorage.saveAsset(asset); unsavedAssets.current.delete(id); } catch { unsavedAssets.current.add(id); storageFailed = true; }
      const updatedAssets = { ...assetsRef.current, [id]: { ...asset, url } };
      assetsRef.current = updatedAssets; setAssets(updatedAssets);
      commit((current) => ({ ...current, style: { ...current.style, background: "image", backgroundAssetId: id } }));
      setNotice(storageFailed ? "Background is available only in this session. Download a project backup to keep it." : "Added a local background image to the gallery.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add this background image."); }
    finally { if (backgroundInputRef.current) backgroundInputRef.current.value = ""; }
  };

  const moveScreen = (id: string, destination: number) => {
    const from = projectRef.current.screens.findIndex((screen) => screen.id === id);
    const to = Math.max(0, Math.min(projectRef.current.screens.length - 1, destination));
    if (from < 0 || from === to) return;
    const screens = [...projectRef.current.screens]; const [item] = screens.splice(from, 1); screens.splice(to, 0, item);
    commit({ ...projectRef.current, screens }); setSelectedId(id);
    if (id !== selectedId) { setSelectedElement(null); setRenderedElements([]); if (tab === "object") setTab("design"); }
    setNotice(`Moved screen to position ${to + 1} of ${screens.length}.`);
  };

  const changeScreen = (patch: Partial<GalleryScreen>) => {
    if (!selected) return;
    commit((current) => ({ ...current, screens: current.screens.map((screen) => screen.id === selected.id ? { ...screen, ...patch } : screen) }));
  };
  const changeStyle = (patch: Partial<GalleryStyle>) => commit((current) => ({ ...current, style: { ...current.style, ...patch } }));
  const changeSelectedOverride = (key: keyof GalleryScreen["overrides"], value: string | number | undefined) => {
    if (!selected) return;
    commit((current) => ({ ...current, screens: current.screens.map((screen) => {
      if (screen.id !== selected.id) return screen;
      const overrides = { ...screen.overrides };
      if (value === undefined) delete overrides[key]; else Object.assign(overrides, { [key]: value });
      return { ...screen, overrides };
    }) }));
  };

  const selectScreen = (id: string) => { editGroup.current = null; setSelectedId(id); setSelectedElement(null); if (id !== selectedId) setRenderedElements([]); if (tab === "object") setTab("design"); };
  const closeOverview = () => { setOverviewOpen(false); window.requestAnimationFrame(() => previewHeadingRef.current?.focus()); };
  const selectElement = (element: GalleryElement) => { setSelectedElement(element); setTab("object"); setInspectorOpen(true); };
  const showInspector = () => {
    setInspectorOpen(true);
    window.requestAnimationFrame(() => inspectorRef.current?.scrollIntoView({ block: "start" }));
  };
  const editElement = (element: GalleryElement) => {
    selectElement(element);
    if (element === "headline" || element === "subtitle") {
      window.requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[data-object-text="${element}"]`)?.focus());
    }
  };
  const startElementTransform = () => { editGroup.current = null; transformStartProject.current = projectRef.current; };
  const previewElementTransform = (element: GalleryElement, transform: ElementTransform) => {
    if (!selectedId) return;
    const current = projectRef.current;
    const next = {
      ...current,
      screens: current.screens.map((screen) => screen.id === selectedId
        ? { ...screen, elementTransforms: { ...screen.elementTransforms, [element]: transform } }
        : screen),
    };
    projectRef.current = next; setProject(next); setError(null);
  };
  const finishElementTransform = () => {
    const original = transformStartProject.current;
    const current = projectRef.current;
    if (original && current !== original) {
      undoStack.current = [...undoStack.current.slice(-49), original];
      redoStack.current = [];
      const complete = { ...current, updatedAt: Date.now() };
      projectRef.current = complete; setProject(complete); setError(null);
      pruneUndoAssets();
    }
    transformStartProject.current = null;
  };
  const setElementTransform = (element: GalleryElement, transform: ElementTransform) => {
    if (!selected) return;
    commit((current) => ({
      ...current,
      screens: current.screens.map((screen) => screen.id === selected.id
        ? { ...screen, elementTransforms: { ...screen.elementTransforms, [element]: transform } }
        : screen),
    }));
  };
  const copyElementTransformToSet = () => {
    if (!selected || !selectedElement || !selectedElementGeometry) return;
    const transform = { centerX: selectedElementGeometry.centerX, centerY: selectedElementGeometry.centerY, scale: selectedElementGeometry.scale, rotation: selectedElementGeometry.rotation };
    commit((current) => ({
      ...current,
      screens: current.screens.map((screen) => ({ ...screen, elementTransforms: { ...screen.elementTransforms, [selectedElement]: transform } })),
    }));
    setNotice(`${selectedElement === "device" ? "Device frame" : selectedElement === "headline" ? "Headline" : selectedElement === "subtitle" ? "Subtitle" : "Screenshot image"} position, size, and rotation applied to every screen. Use Undo to revert.`);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.currentTarget.files) void addFiles(event.currentTarget.files);
    event.currentTarget.value = "";
  };
  const onDrop = (event: DragEvent) => {
    const files = event.dataTransfer.files;
    if (!files.length) return;
    event.preventDefault();
    if (draggedId.current) {
      const targetId = (event.target as HTMLElement).closest<HTMLElement>("[data-screen-id]")?.dataset.screenId;
      const targetIndex = projectRef.current.screens.findIndex((screen) => screen.id === targetId);
      if (targetIndex >= 0) moveScreen(draggedId.current, targetIndex);
      draggedId.current = null; return;
    }
    void addFiles(files);
  };
  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const files = Array.from(event.clipboardData.items).map((item) => item.getAsFile()).filter((file): file is File => !!file);
    if (files.length) void addFiles(files);
  };
  const screenDragStart = (event: DragEvent, id: string) => { draggedId.current = id; event.dataTransfer.effectAllowed = "move"; };
  const screenDrop = (event: DragEvent, targetId: string) => {
    const from = draggedId.current;
    if (!from) return;
    event.preventDefault(); event.stopPropagation();
    moveScreen(from, project.screens.findIndex((screen) => screen.id === targetId));
    draggedId.current = null;
  };

  const openPresentation = (index = selectedIndex) => { if (!project.screens.length) return; setPresentationIndex(index); setPresentation(true); };
  useEffect(() => {
    if (!presentation) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    presentationCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPresentation(false);
      if (event.key === "ArrowRight") setPresentationIndex((index) => Math.min(projectRef.current.screens.length - 1, index + 1));
      if (event.key === "ArrowLeft") setPresentationIndex((index) => Math.max(0, index - 1));
      if (event.key === "Tab") {
        const buttons = Array.from(presentationRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? []);
        if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons[buttons.length - 1]?.focus(); }
        else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) { event.preventDefault(); buttons[0]?.focus(); }
      }
    };
    window.addEventListener("keydown", onKey); return () => { window.removeEventListener("keydown", onKey); if (previous?.isConnected) previous.focus(); };
  }, [presentation]);

  const outputName = (index: number) => `${String(index + 1).padStart(2, "0")}-${safeBase(project.name)}-${project.specId}-${project.orientation}.${project.format === "jpeg" ? "jpg" : "png"}`;
  const withLoadedImage = async (screen: GalleryScreen, callback: (image: { image: CanvasImageSource; width: number; height: number }, background?: { image: CanvasImageSource; width: number; height: number }) => Promise<Blob>, current = projectRef.current) => {
    const asset = assetsRef.current[screen.assetId];
    if (!asset) throw new Error(`${screen.name} is missing. Replace it before exporting.`);
    const backgroundAsset = current.style.background === "image" && current.style.backgroundAssetId ? assetsRef.current[current.style.backgroundAssetId] : undefined;
    if (current.style.background === "image" && !backgroundAsset) throw new Error("The background image is missing. Replace it or choose a color background.");
    if ("createImageBitmap" in window) {
      const bitmap = await createImageBitmap(asset.blob);
      let backdrop: ImageBitmap | undefined;
      try { backdrop = backgroundAsset ? await createImageBitmap(backgroundAsset.blob) : undefined; return await callback({ image: bitmap, width: bitmap.width, height: bitmap.height }, backdrop ? { image: backdrop, width: backdrop.width, height: backdrop.height } : undefined); }
      finally { bitmap.close(); backdrop?.close(); }
    }
    const image = new Image(); image.src = asset.url; await image.decode();
    if (!backgroundAsset) return callback({ image, width: image.naturalWidth, height: image.naturalHeight });
    const backdrop = new Image(); backdrop.src = backgroundAsset.url; await backdrop.decode();
    return callback({ image, width: image.naturalWidth, height: image.naturalHeight }, { image: backdrop, width: backdrop.naturalWidth, height: backdrop.naturalHeight });
  };

  const exportOne = async (screen = selected, index = selectedIndex) => {
    if (!screen) { setError("Add at least one screenshot before exporting."); return; }
    setBusy("Preparing screenshot…"); setError(null); setProgress(0);
    try {
      const current = projectRef.current;
      const blob = await withLoadedImage(screen, (image, background) => createGalleryBlob(current, screen, image, background), current);
      downloadBlob(blob, outputName(index)); setNotice(`Downloaded ${outputName(index)} · ${output.width} × ${output.height}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not export this screenshot."); }
    finally { setBusy(""); setProgress(0); }
  };

  const exportSet = async () => {
    const current = projectRef.current;
    if (!current.screens.length) { setError("Add at least one screenshot before exporting the set."); return; }
    setBusy("Rendering screenshot set…"); setError(null); setNotice(null); setProgress(0);
    try {
      const entries: ZipEntry[] = [];
      let total = 0;
      for (const [index, screen] of current.screens.entries()) {
        setBusy(`Rendering screenshot ${index + 1} of ${current.screens.length}…`);
        setProgress(Math.round(index / current.screens.length * 100));
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        const blob = await withLoadedImage(screen, (image, background) => createGalleryBlob(current, screen, image, background), current);
        total += blob.size;
        if (total > MAX_ZIP_FILE_BYTES) throw new Error("This set exceeds the 160 MB ZIP limit. Choose JPEG output or download screens individually.");
        entries.push({ name: `${current.family}/${current.specId}/${current.orientation}/${outputName(index)}`, data: new Uint8Array(await blob.arrayBuffer()) });
        setProgress(Math.round((index + 1) / current.screens.length * 100));
      }
      const zip = createZip(entries, MAX_ZIP_FILE_BYTES);
      downloadBlob(zip, `${safeBase(current.name)}-${current.specId}-${current.orientation}.zip`);
      setNotice(`Downloaded ${entries.length} ${entries.length === 1 ? "screenshot" : "screenshots"} at ${output.width} × ${output.height}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not export this screenshot set."); }
    finally { setBusy(""); setProgress(0); }
  };

  const exportProject = async () => {
    const current = projectRef.current;
    if (!current.screens.length) { setError("Add a screenshot before saving a portable project."); return; }
    setBusy("Packaging project…"); setError(null);
    try {
      const packedAssets: PortableAsset[] = [];
      let sum = 0;
      const assetIds = new Set([...current.screens.map((screen) => screen.assetId), ...(current.style.backgroundAssetId ? [current.style.backgroundAssetId] : [])]);
      for (const assetId of assetIds) {
        const asset = assetsRef.current[assetId];
        if (!asset) throw new Error("A source image is missing. Replace it before saving the project.");
        sum += asset.bytes;
        if (sum > MAX_TOTAL_SOURCE_BYTES) throw new Error("This project exceeds the 80 MB source image limit.");
        packedAssets.push({ id: asset.id, name: asset.name, mimeType: asset.mimeType, width: asset.width, height: asset.height, bytes: asset.bytes, dataUrl: await blobToDataUrl(asset.blob) });
      }
      const file: PortableProject = { kind: "app-store-screenshots-project", version: 1, createdAt: new Date().toISOString(), project: current, assets: packedAssets };
      const content = JSON.stringify(file);
      const blob = new Blob([content], { type: "application/json" });
      if (blob.size > MAX_PROJECT_FILE_BYTES) throw new Error("This project file exceeds the 120 MB limit. Remove screens or use smaller source images.");
      downloadBlob(blob, `${safeBase(current.name)}.appshots`); setNotice(`Project backup downloaded · ${formatFileSize(blob.size)}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not package this project."); }
    finally { setBusy(""); }
  };

  const importProject = async (file?: File) => {
    if (!file) return;
    if (projectRef.current.screens.length && !recoveryPending && !window.confirm("Open this project and replace the current set? Save a project backup first if you want to keep the current set.")) {
      if (projectInputRef.current) projectInputRef.current.value = "";
      return;
    }
    setError(null); setBusy("Opening project…");
    const createdUrls: string[] = [];
    try {
      if (file.size > MAX_PROJECT_FILE_BYTES) throw new Error("This project file exceeds the 120 MB limit.");
      const raw: unknown = JSON.parse(await file.text());
      if (!validatePortableProject(raw)) throw new Error("This is not a supported App Store Screenshots project file.");
      const assetTotal = raw.assets.reduce((sum, asset) => sum + asset.bytes, 0);
      if (assetTotal > MAX_TOTAL_SOURCE_BYTES) throw new Error("This project contains more than 80 MB of source images.");
      const nextAssets: Record<string, LiveAsset> = {};
      const remappedIds = new Map<string, string>();
      for (const packed of raw.assets) {
        const comma = packed.dataUrl.indexOf(",");
        if (!packed.dataUrl.startsWith(`data:${packed.mimeType};base64,`) || comma < 0) throw new Error("A project image has an invalid encoding.");
        const binary = atob(packed.dataUrl.slice(comma + 1));
        const bytes = new Uint8Array(binary.length);
        for (let offset = 0; offset < binary.length; offset += 1024 * 1024) {
          const end = Math.min(binary.length, offset + 1024 * 1024);
          for (let index = offset; index < end; index += 1) bytes[index] = binary.charCodeAt(index);
        }
        if (bytes.byteLength !== packed.bytes || bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("A project image does not match its recorded size.");
        const blob = new Blob([bytes], { type: packed.mimeType });
        const fileLike = new File([blob], packed.name, { type: packed.mimeType });
        const measured = await inspectImage(fileLike);
        if (measured.width !== packed.width || measured.height !== packed.height) throw new Error("A project image does not match its recorded dimensions.");
        const url = URL.createObjectURL(blob); assetUrls.current.add(url); createdUrls.push(url);
        const id = createId("image"); remappedIds.set(packed.id, id);
        const asset: ScreenshotAsset = { id, name: packed.name, mimeType: packed.mimeType, width: measured.width, height: measured.height, bytes: blob.size, blob };
        nextAssets[asset.id] = { ...asset, url };
      }
      if (!validateProject(raw.project)) throw new Error("The project composition is invalid.");
      for (const asset of Object.values(nextAssets)) {
        try { await screenshotStorage.saveAsset(asset); unsavedAssets.current.delete(asset.id); } catch { unsavedAssets.current.add(asset.id); }
      }
      const imported = { ...raw.project, screens: raw.project.screens.map((screen) => ({ ...screen, assetId: remappedIds.get(screen.assetId)! })), style: { ...raw.project.style, backgroundAssetId: raw.project.style.backgroundAssetId ? remappedIds.get(raw.project.style.backgroundAssetId)! : null } };
      assetsRef.current = nextAssets; setAssets(nextAssets); commit(imported); setRecoveryPending(false); setSelectedId(imported.screens[0]?.id ?? null); setSelectedElement(null); setTab("design");
      undoStack.current = []; redoStack.current = [];
      pruneUndoAssets();
      setNotice(Object.keys(nextAssets).some((id) => unsavedAssets.current.has(id)) ? `Opened ${raw.project.name} for this session. Browser storage could not save every image; keep your project backup.` : `Opened ${raw.project.name}.`);
    } catch (cause) { for (const url of createdUrls) { URL.revokeObjectURL(url); assetUrls.current.delete(url); } setError(cause instanceof Error ? cause.message : "Could not open this project. Check the file and try again."); }
    finally { setBusy(""); if (projectInputRef.current) projectInputRef.current.value = ""; }
  };

  const reset = () => {
    if (sampleActive.current) { if (window.confirm("Close the sample and discard its changes? Your previous set will be restored.")) exitSample(); return; }
    if (recoveryPending && !window.confirm("Start a new set and replace the incomplete local draft? Open a project backup first if you have one.")) return;
    setRecoveryPending(false); setOverviewOpen(false);
    const fresh = createDefaultProject(); commit(fresh); setSelectedId(null); setSelectedElement(null); setTab("design"); setNotice("Started a new screenshot set. Use Undo to restore the previous set.");
  };

  const exitSample = () => {
    const previous = beforeSample.current;
    if (!previous) return;
    for (const [id, asset] of Object.entries(assetsRef.current)) {
      if (!previous.assets[id]) { URL.revokeObjectURL(asset.url); assetUrls.current.delete(asset.url); }
    }
    projectRef.current = previous.project; setProject(previous.project);
    assetsRef.current = previous.assets; setAssets(previous.assets);
    undoStack.current = previous.undo; redoStack.current = previous.redo; setCanUndo(previous.undo.length > 0); setCanRedo(previous.redo.length > 0);
    setSelectedId(previous.selectedId); setSelectedElement(null); setTab("design"); setOverviewOpen(false);
    beforeSample.current = null; sampleActive.current = false; setSampleMode(false);
    setError(null); setNotice("Sample closed. Your previous set is unchanged.");
  };

  const openSample = async () => {
    if (!ready || busy || recoveryPending || sampleActive.current || projectRef.current.screens.length) return;
    beforeSample.current = { project: projectRef.current, assets: assetsRef.current, selectedId, undo: undoStack.current, redo: redoStack.current };
    sampleActive.current = true; setSampleMode(true); setBusy("Preparing sample…"); setError(null); setNotice(null);
    try {
      const sample = await createSampleScreens();
      const nextAssets: Record<string, LiveAsset> = {};
      for (const asset of sample.assets) {
        const url = URL.createObjectURL(asset.blob); assetUrls.current.add(url);
        nextAssets[asset.id] = { ...asset, url };
      }
      const next = { ...createDefaultProject(), name: "Sample gallery", screens: sample.screens };
      assetsRef.current = nextAssets; setAssets(nextAssets); projectRef.current = next; setProject(next);
      undoStack.current = []; redoStack.current = []; setCanUndo(false); setCanRedo(false); setSelectedId(sample.screens[0].id); setSelectedElement(null); setTab("design");
      setNotice("Explore this sample. Your local set is unchanged until you choose Keep sample.");
    } catch (cause) {
      exitSample(); setError(cause instanceof Error ? cause.message : "Could not create the sample. Add your own screenshots instead.");
    } finally { setBusy(""); }
  };

  const keepSample = async () => {
    if (!sampleActive.current || busy) return;
    setBusy("Saving sample…");
    let failed = false;
    for (const id of new Set(projectAssetIds(projectRef.current))) {
      const asset = assetsRef.current[id];
      if (!asset) { failed = true; continue; }
      try { await screenshotStorage.saveAsset(asset); unsavedAssets.current.delete(id); }
      catch { unsavedAssets.current.add(id); failed = true; }
    }
    beforeSample.current = null; sampleActive.current = false; setSampleMode(false); setBusy("");
    setNotice(failed ? "Sample kept for this session, but some images could not be saved locally. Save a project backup to keep it." : "Sample kept as your local project. Replace the example screens with your own.");
  };

  const availablePixels = output.width * output.height;
  const currentCrop = selected ? inspectCrop(selected, output.width, output.height) : false;
  const lowResolution = selected ? inspectResolution(selected, output.width, output.height) : false;
  const isDirtySet = project.screens.length > 0;
  const saveStatus = sampleMode ? "Sample · not saved" : recoveryPending ? "Recovery paused" : !ready ? "Restoring project…" : saved === "saving" ? "Saving locally…" : saved === "saved" ? "Saved locally" : "Session only · save a backup";
  const saveWarning = recoveryPending || (ready && !sampleMode && saved === "session");
  const selectSpec = (specId: string) => {
    const spec = getScreenshotSpec(specId);
    if (spec) commit((current) => ({ ...current, specId: spec.id, family: spec.family }));
  };

  return (
    <div className="min-h-dvh bg-background" onDrop={onDrop} onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }} onPaste={onPaste}
      onFocusCapture={(event) => { const target = event.target; if (target instanceof HTMLInputElement && (target.type === "text" || target.type === "range")) editGroup.current = { input: target, started: false }; }}
      onBlurCapture={(event) => { if (editGroup.current?.input === event.target) editGroup.current = null; }}
      onPointerDownCapture={(event) => { const target = event.target; if (target instanceof HTMLInputElement && target.type === "range") editGroup.current = { input: target, started: false }; }}
      onPointerUpCapture={(event) => { if (event.target instanceof HTMLInputElement && event.target.type === "range") { const group = editGroup.current; window.setTimeout(() => { if (editGroup.current === group) editGroup.current = null; }, 0); } }}
      onPointerCancelCapture={() => { editGroup.current = null; }}>
      <input ref={backgroundInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" aria-label="Choose a background image" className="sr-only" onChange={(event) => void addBackgroundFile(event.currentTarget.files?.[0])} />
      <input ref={projectInputRef} type="file" accept=".appshots,application/json" aria-label="Open an App Store Screenshots project" className="sr-only" onChange={(event) => void importProject(event.currentTarget.files?.[0])} />
      <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" aria-label="Choose one or more app screenshots" multiple className="sr-only" onChange={handleFileChange} />
      <input ref={replaceInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" aria-label="Replace the selected screenshot" className="sr-only" onChange={(event) => void replaceSelectedFile(event.currentTarget.files?.[0])} />
      <main className="mx-auto w-full max-w-[1600px] min-w-0 px-4 pb-28 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-10">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <Link href="/" aria-label="Back to tools" className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><ArrowLeft className="size-4" /></Link>
              <ToolBrandMark className="h-7" />
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">App Store Screenshots</h1>
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">Create a cohesive gallery from your app screenshots.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={undo} disabled={!canUndo || !!busy} aria-label="Undo"><Undo2 data-icon="inline-start" /> Undo</Button>
            <Button variant="outline" onClick={redo} disabled={!canRedo || !!busy} aria-label="Redo"><Redo2 data-icon="inline-start" /> Redo</Button>
            <Button variant="ghost" onClick={reset} disabled={!ready || !!busy}><RotateCcw data-icon="inline-start" /> {sampleMode ? "Exit sample" : "New set"}</Button>
          </div>
        </div>

        {sampleMode && <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-primary/30 bg-primary/5 p-4 text-sm" role="status"><p className="min-w-[200px] flex-1">Sample project · Your previous local set is unchanged until you keep this sample.</p><Button variant="outline" size="sm" onClick={reset} disabled={!!busy}>Exit sample</Button><Button size="sm" onClick={() => void keepSample()} disabled={!!busy}>Keep sample</Button></div>}

        {ready && !project.screens.length && !recoveryPending && <div className="mb-5 rounded-[var(--radius-control)] border border-dashed border-primary/40 bg-card p-6 text-center sm:p-8" onDragOver={(event) => event.preventDefault()}>
          <div className="mx-auto flex max-w-lg flex-col items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-[var(--radius-control)] bg-primary/10 text-primary"><ImagePlus className="size-6" /></span>
            <h2 className="text-lg font-semibold">Add your app screenshots</h2>
            <p className="text-sm text-muted-foreground">Choose, paste, or drop up to 10 PNG, JPEG, or WebP images. Each image can be up to 40 MB; the set can total 80 MB.</p>
            <div className="flex flex-wrap justify-center gap-2"><Button onClick={() => fileInputRef.current?.click()} disabled={!!busy}><Upload data-icon="inline-start" /> Choose screenshots</Button><Button variant="outline" onClick={() => void openSample()} disabled={!!busy}>Explore a sample</Button></div>
            <p className="text-xs text-muted-foreground">Next, arrange your screens and customize their design. Current output: {project.family === "iphone" ? "iPhone" : "iPad"} {project.orientation}, {output.width} × {output.height} px.</p>
          </div>
        </div>}

        {error && <div className="mb-4 rounded-[var(--radius-control)] border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">{error}</div>}
        {notice && !error && !recoveryPending && <div className="mb-4 rounded-[var(--radius-control)] border border-border bg-muted/35 px-4 py-3 text-sm text-muted-foreground" role="status">{notice}</div>}
        {!ready && <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin" /> Restoring your local project…</div>}
        {busy && <div className="mb-4 rounded-[var(--radius-control)] border border-border bg-card px-4 py-3 text-sm text-muted-foreground" role="status"><div className="flex items-center gap-2"><LoaderCircle className="size-4 animate-spin" /> {busy}{progress > 0 && <span>{progress}%</span>}</div>{progress > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} /></div>}</div>}

        <details className="mb-4">
          <summary className="cursor-pointer rounded-[var(--radius-control)] border border-border bg-card px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring">
            Output settings · {project.family === "iphone" ? "iPhone" : "iPad"} · {output.width} × {output.height} · {project.orientation}
          </summary>
          <Card className="mt-2">
            <CardContent className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4 xl:items-end">
              <Field label="Project name"><Input aria-label="Project name" maxLength={80} value={project.name} onChange={(event) => commit((current) => ({ ...current, name: event.target.value || "Untitled set" }))} /></Field>
              <Field label="Platform"><select className={selectClass} value={project.family} onChange={(event) => selectSpec(event.target.value === "ipad" ? "ipad-13-2064" : "iphone-63-1179")}><option value="iphone">Apple App Store · iPhone</option><option value="ipad">Apple App Store · iPad</option></select></Field>
              <Field label="Display size"><select className={selectClass} value={project.specId} onChange={(event) => selectSpec(event.target.value)}>{getSpecOptions(project.family).map((spec) => <option key={spec.id} value={spec.id}>{spec.display} · {spec.width} × {spec.height}{getRequirementForSpec(spec.id)?.status === "upcoming" ? " · upcoming requirement" : getRequirementForSpec(spec.id) ? " · required set option" : " · alternate"}</option>)}</select></Field>
              <fieldset className="min-w-0 space-y-1.5"><legend className="mb-1.5 text-xs font-medium">Orientation</legend><div className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-border bg-muted/40 p-1">{(["portrait", "landscape"] as const).map((orientation) => <button key={orientation} type="button" aria-pressed={project.orientation === orientation} onClick={() => commit((current) => ({ ...current, orientation }))} className={`h-9 rounded-[var(--radius-control)] px-3 text-sm capitalize focus-visible:outline-2 focus-visible:outline-ring ${project.orientation === orientation ? "bg-background text-foreground shadow-[var(--shadow-control)]" : "text-muted-foreground hover:text-foreground"}`}>{orientation}</button>)}</div></fieldset>
              <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2 xl:col-span-4">{activeRequirement ? activeRequirement.note : "Alternate supported size. App Store Connect may scale down a higher required resolution when app UI is consistent."}</p>
            </CardContent>
          </Card>
        </details>

        {recoveryPending && <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-warning/30 bg-warning/10 text-warning-foreground p-4 text-sm" role="alert"><p className="flex-1 min-w-[200px]">{notice}</p><Button variant="outline" size="sm" onClick={() => projectInputRef.current?.click()}>Open backup</Button><Button size="sm" onClick={() => { setRecoveryPending(false); setNotice("Continuing with the recovered screens. Add any missing images again."); }}>Continue with recovered screens</Button></div>}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 lg:hidden">
          <SaveStatus label={saveStatus} warning={saveWarning} />
          <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" size="sm" onClick={() => projectInputRef.current?.click()} disabled={!ready || !!busy || sampleMode}><FolderOpen data-icon="inline-start" /> Open backup</Button><Button variant="outline" size="sm" onClick={() => void exportProject()} disabled={!isDirtySet || !!busy}><Download data-icon="inline-start" /> Save backup</Button></div>
        </div>

        <div className="mb-4 hidden flex-wrap items-center justify-between gap-2 lg:flex">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-full border border-border bg-muted/40 px-2.5 py-1">{project.screens.length} / {MAX_SCREEN_COUNT} screens</span>
            <span>{output.width} × {output.height} px</span><span aria-hidden="true">·</span>
            <SaveStatus label={saveStatus} warning={saveWarning} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => projectInputRef.current?.click()} disabled={!ready || !!busy || sampleMode}><FolderOpen data-icon="inline-start" /> Open backup</Button>
            <Button variant="outline" size="sm" onClick={() => void exportProject()} disabled={!isDirtySet || !!busy}><Download data-icon="inline-start" /> Save backup</Button>
            <Button size="sm" onClick={() => setExportReview("set")} disabled={!project.screens.length || !!busy || recoveryPending}><Download data-icon="inline-start" /> Download set</Button>
          </div>
        </div>

        {overviewOpen && ready && project.screens.length > 0 && !recoveryPending && <GalleryOverview project={project} selectedId={selectedId} imageUrls={Object.fromEntries(Object.entries(assets).map(([id, asset]) => [id, asset.url]))} onClose={closeOverview} onPresent={() => openPresentation()} onEdit={(id) => { selectScreen(id); closeOverview(); }} />}
        <div className={`${!ready || !project.screens.length || recoveryPending || overviewOpen ? "hidden" : "grid"} min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]`}>
          <div className="min-w-0">
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border/70 pb-3">
                <div ref={previewHeadingRef} tabIndex={-1} className="min-w-0 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><CardTitle>{selected ? `Screen ${selectedIndex + 1} of ${project.screens.length}` : "Gallery preview"}</CardTitle><CardDescription className="mt-1 truncate" title={selected?.name}>{selected ? selected.name : "Add screenshots to see your gallery."}</CardDescription></div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => setOverviewOpen(true)} disabled={!project.screens.length || !!busy}><Eye data-icon="inline-start" /> View gallery</Button>
                  {selected && <Button variant="ghost" size="icon" aria-label="Remove selected screen" onClick={removeSelected} disabled={!!busy}><Trash2 /></Button>}
                </div>
              </CardHeader>
              <CardContent className="p-3 sm:p-5">
                <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden rounded-[var(--radius-control)] bg-workspace p-4 sm:min-h-[420px] lg:min-h-[520px] lg:p-6">
                  {ready ? <GalleryCanvas project={project} screen={selected} sourceUrl={selectedAsset?.url} backgroundUrl={project.style.backgroundAssetId ? assets[project.style.backgroundAssetId]?.url : undefined} showSafeArea={showSafeArea} interactive onOverflow={setOverflow} onUnsafeElements={setUnsafeElements} onElements={setRenderedElements} selectedElement={selectedElement} onSelectElement={selectElement} onTransformStart={startElementTransform} onTransform={previewElementTransform} onTransformEnd={finishElementTransform} onEditElement={editElement} /> : <div className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Restoring local project…</div>}
                  {ready && !selected && <div className="absolute flex max-w-xs flex-col items-center gap-3 px-6 text-center">
                    <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><ImagePlus className="size-6" /></span>
                    <p className="text-sm font-medium">Add your first app screenshot</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">PNG, JPEG, or WebP · up to 40 MB per image</p>
                    <Button onClick={() => fileInputRef.current?.click()} disabled={!!busy}><Upload data-icon="inline-start" /> Choose screenshots</Button>
                  </div>}
                </div>
                {selected && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{project.format.toUpperCase()} · {output.width} × {output.height}</span>
                  {selectedElement && <button type="button" onClick={showInspector} className="rounded text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden">Edit {selectedElementName.toLowerCase()}</button>}
                </div>}
              </CardContent>
              <ScreenStrip screens={project.screens} selectedId={selectedId} imageUrls={Object.fromEntries(Object.entries(assets).map(([id, asset]) => [id, asset.url]))} totalBytes={totalBytes} busy={!!busy} onAdd={() => fileInputRef.current?.click()} onReplace={() => replaceInputRef.current?.click()} onRemove={removeSelected} onSelect={selectScreen} onMove={moveScreen} onDragStart={screenDragStart} onDragEnd={() => { draggedId.current = null; }} onDrop={screenDrop} />
            </Card>
          </div>

          <aside ref={inspectorRef} id="screenshot-inspector" className="min-w-0 scroll-mt-4 space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
            <Card>
              <CardHeader className="hidden pb-3 lg:block"><CardTitle>Design</CardTitle><CardDescription>Edit the gallery or selected screen.</CardDescription></CardHeader>
              <button type="button" aria-expanded={inspectorOpen} aria-controls="screenshot-inspector-content" onClick={() => setInspectorOpen((open) => !open)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring lg:hidden"><span>Design controls{selectedElement ? ` · ${selectedElementName}` : ""}</span><ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform ${inspectorOpen ? "rotate-180" : ""}`} /></button>
              <CardContent id="screenshot-inspector-content" className={`${inspectorOpen ? "block" : "hidden"} space-y-4 lg:block`}>
                <div className={`grid ${selectedElement ? "grid-cols-3" : "grid-cols-2"} gap-1 rounded-[var(--radius-control)] bg-muted p-1`} role="group" aria-label="Design settings">
                  <button type="button" aria-pressed={tab === "design"} onClick={() => setTab("design")} className={`min-h-10 rounded-[var(--radius-control)] px-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring sm:text-sm ${tab === "design" ? "bg-background shadow-[var(--shadow-control)]" : "text-muted-foreground hover:text-foreground"}`}>All screens</button>
                  <button type="button" aria-pressed={tab === "screenshot"} onClick={() => setTab("screenshot")} disabled={!selected} className={`min-h-10 rounded-[var(--radius-control)] px-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 sm:text-sm ${tab === "screenshot" ? "bg-background shadow-[var(--shadow-control)]" : "text-muted-foreground hover:text-foreground"}`}>This screen</button>
                  {selectedElement && <button type="button" aria-pressed={tab === "object"} onClick={() => setTab("object")} className={`min-h-10 rounded-[var(--radius-control)] px-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring sm:text-sm ${tab === "object" ? "bg-background shadow-[var(--shadow-control)]" : "text-muted-foreground hover:text-foreground"}`}>Object</button>}
                </div>

                {selected && renderedElements.length > 0 && <div className="space-y-2"><p className="text-xs font-medium">Objects · This screen</p><div className="flex flex-wrap gap-1.5" role="group" aria-label="Select an object on this screen">{renderedElements.map((element) => <button key={element.type} type="button" aria-pressed={selectedElement === element.type} onClick={() => selectElement(element.type)} className={`min-h-9 rounded-[var(--radius-control)] border px-2.5 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${selectedElement === element.type ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"}`}>{({ headline: "Headline", subtitle: "Subtitle", device: "Device frame", screenshot: "Screenshot" } satisfies Record<GalleryElement, string>)[element.type]}</button>)}</div></div>}

                {tab === "design" ? <div className="space-y-4">
                  <p className="text-xs text-muted-foreground">All screens use these settings unless a screen has its own value.</p>
                  <LayoutPicker value={project.layout} disabled={!!busy} onChange={(layout) => { setSelectedElement(null); setTab("design"); commit((current) => ({ ...current, layout })); }} />
                  <Field label="Headline"><Input maxLength={120} value={project.style.title} onChange={(event) => changeStyle({ title: event.target.value })} /></Field>
                  <Field label="Subtitle"><Input maxLength={200} value={project.style.subtitle} onChange={(event) => changeStyle({ subtitle: event.target.value })} /></Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Typeface"><select className={selectClass} value={project.style.font} onChange={(event) => changeStyle({ font: event.target.value as GalleryStyle["font"] })}><option value="sans">Sans serif</option><option value="serif">Serif</option><option value="mono">Monospace</option></select></Field>
                    <Field label="Alignment"><select className={selectClass} value={project.style.alignment} onChange={(event) => changeStyle({ alignment: event.target.value as GalleryStyle["alignment"] })}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></Field>
                  </div>
                  <Field label="Headline size" hint={`${project.style.fontSize}px`}><input aria-label="Headline size" type="range" min={40} max={120} step={2} value={project.style.fontSize} onChange={(event) => changeStyle({ fontSize: Number(event.target.value) })} className="h-5 w-full accent-primary" /></Field>
                  <Field label="Line spacing" hint={project.style.lineSpacing.toFixed(2)}><input aria-label="Line spacing" type="range" min={0.9} max={1.8} step={0.05} value={project.style.lineSpacing} onChange={(event) => changeStyle({ lineSpacing: Number(event.target.value) })} className="h-5 w-full accent-primary" /></Field>
                  <Field label="Text color"><div className="flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-input px-2"><input aria-label="Text color" type="color" value={project.style.textColor} onChange={(event) => changeStyle({ textColor: event.target.value })} className="size-7 cursor-pointer rounded border-0 bg-transparent" /><span className="text-xs text-muted-foreground">{project.style.textColor}</span></div></Field>
                  <Field label="Background"><select className={selectClass} value={project.style.background} onChange={(event) => {
                    const background = event.target.value as GalleryStyle["background"];
                    if (background === "image" && !project.style.backgroundAssetId) backgroundInputRef.current?.click();
                    else changeStyle({ background });
                  }}><option value="gradient">Soft gradient</option><option value="solid">Solid color</option><option value="image">Image</option></select></Field>
                  {project.style.background === "image" && <div className="space-y-2 rounded-[var(--radius-control)] border border-border bg-muted/30 p-3">
                    <p className="truncate text-xs text-muted-foreground">{project.style.backgroundAssetId ? assets[project.style.backgroundAssetId]?.name ?? "Background image missing" : "No background selected"}</p>
                    <div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={() => backgroundInputRef.current?.click()}><ImagePlus data-icon="inline-start" /> {project.style.backgroundAssetId ? "Replace image" : "Choose image"}</Button><Button variant="ghost" onClick={() => changeStyle({ background: "gradient", backgroundAssetId: null })}>Remove</Button></div>
                    <p className="text-[11px] text-muted-foreground">The image fills the canvas. Choose an image with space behind your copy.</p>
                  </div>}
                  {project.style.background !== "image" && <div className="grid grid-cols-2 gap-3">
                    <Field label={project.style.background === "gradient" ? "Gradient start" : "Background color"}><input aria-label="Background start color" type="color" value={project.style.backgroundStart} onChange={(event) => changeStyle({ backgroundStart: event.target.value })} className="h-9 w-full rounded border border-input bg-background p-1" /></Field>
                    {project.style.background === "gradient" && <Field label="Gradient end"><input aria-label="Background end color" type="color" value={project.style.backgroundEnd} onChange={(event) => changeStyle({ backgroundEnd: event.target.value })} className="h-9 w-full rounded border border-input bg-background p-1" /></Field>}
                  </div>}
                  <div className="grid grid-cols-[1fr_120px] gap-3">
                    <Field label="Accent decoration"><select className={selectClass} value={project.style.decoration} onChange={(event) => changeStyle({ decoration: event.target.value as GalleryStyle["decoration"] })}><option value="none">None</option><option value="orb">Soft orb</option><option value="rule">Short rule</option></select></Field>
                    {project.style.decoration !== "none" && <Field label="Accent color"><input aria-label="Accent decoration color" type="color" value={project.style.decorationColor} onChange={(event) => changeStyle({ decorationColor: event.target.value })} className="h-9 w-full rounded border border-input bg-background p-1" /></Field>}
                  </div>
                </div> : tab === "object" && selected && selectedElement && currentElementTransform ? <div className="space-y-4">
                  <div className="rounded-[var(--radius-control)] border border-border bg-muted/30 p-3">
                    <p className="text-sm font-medium">{selectedElementName}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Changes apply to this screen. Drag on the canvas or enter exact values below.</p>
                  </div>
                  {(selectedElement === "headline" || selectedElement === "subtitle") && <>
                    <OverrideField label={selectedElement === "headline" ? "Headline" : "Subtitle"} overridden={selected.overrides[selectedElement === "headline" ? "title" : "subtitle"] !== undefined} onReset={() => changeSelectedOverride(selectedElement === "headline" ? "title" : "subtitle", undefined)}><Input aria-label={`${selectedElement === "headline" ? "Headline" : "Subtitle"} for this screen`} data-object-text={selectedElement} maxLength={selectedElement === "headline" ? 120 : 200} value={selectedElement === "headline" ? selectedStyle.title : selectedStyle.subtitle} onChange={(event) => changeSelectedOverride(selectedElement === "headline" ? "title" : "subtitle", event.target.value)} /></OverrideField>
                    <OverrideField label="Text color (headline and subtitle)" overridden={selected.overrides.textColor !== undefined} onReset={() => changeSelectedOverride("textColor", undefined)}><div className="flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-input px-2"><input aria-label="Text color for this screen" type="color" value={selectedStyle.textColor} onChange={(event) => changeSelectedOverride("textColor", event.target.value)} className="size-7 cursor-pointer rounded border-0 bg-transparent" /><span className="text-xs text-muted-foreground">{selectedStyle.textColor}</span></div></OverrideField>
                  </>}
                  <div className="grid grid-cols-2 gap-3">
                    <TransformInput label="Center X (%)" value={Number(currentElementTransform.centerX.toFixed(1))} min={-100} max={200} step={0.1} onCommit={(value) => setElementTransform(selectedElement, { ...currentElementTransform, centerX: value })} />
                    <TransformInput label="Center Y (%)" value={Number(currentElementTransform.centerY.toFixed(1))} min={-100} max={200} step={0.1} onCommit={(value) => setElementTransform(selectedElement, { ...currentElementTransform, centerY: value })} />
                    <TransformInput label="Scale (%)" value={Math.round(currentElementTransform.scale * 100)} min={25} max={300} step={1} onCommit={(value) => setElementTransform(selectedElement, { ...currentElementTransform, scale: value / 100 })} />
                    <TransformInput label="Rotation (°)" value={Math.round(currentElementTransform.rotation)} min={-180} max={180} step={1} onCommit={(value) => setElementTransform(selectedElement, { ...currentElementTransform, rotation: value })} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => commit((current) => ({ ...current, screens: current.screens.map((screen) => {
                      if (screen.id !== selected.id) return screen;
                      const elementTransforms = { ...screen.elementTransforms }; delete elementTransforms[selectedElement];
                      return { ...screen, elementTransforms };
                    }) }))}>Reset to layout</Button>
                    <Button variant="outline" onClick={copyElementTransformToSet} disabled={project.screens.length < 2}>Apply transform to all screens</Button>
                  </div>
                </div> : selected ? <div className="space-y-4">
                  <div className="rounded-[var(--radius-control)] border border-border bg-muted/30 p-3"><p className="truncate text-sm font-medium">{selected.name}</p><p className="mt-1 text-xs text-muted-foreground">{selected.width} × {selected.height} · {formatFileSize(selected.bytes)}</p></div>
                  <div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={() => replaceInputRef.current?.click()} disabled={!!busy}><Upload data-icon="inline-start" /> Replace</Button><Button variant="outline" className="flex-1" onClick={removeSelected} disabled={!!busy}><Trash2 data-icon="inline-start" /> Remove</Button></div>
                  <Field label="Image fit · This screen"><select className={selectClass} value={selected.fit} onChange={(event) => changeScreen({ fit: event.target.value as GalleryScreen["fit"] })}><option value="cover">Fill frame · crop edges</option><option value="contain">Fit whole image · add space</option></select></Field>
                  <p className={`rounded-[var(--radius-control)] border px-3 py-2 text-xs leading-relaxed ${currentCrop ? "border-warning/30 bg-warning/10 text-warning-foreground" : "border-border bg-muted/30 text-muted-foreground"}`}>{currentCrop ? "This screenshot may be cropped. Choose ‘Fit whole image’ or adjust the crop, and review the preview." : selected.fit === "contain" ? "The whole screenshot fits inside the frame. Extra space may appear around it." : "Review the preview to check which edges are visible."}</p>
                  <label className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-border px-3 py-2.5 text-xs"><input type="checkbox" checked={showSafeArea} onChange={(event) => setShowSafeArea(event.target.checked)} className="size-4 accent-primary" /><span>Show safe-area guide<span className="mt-0.5 block text-[11px] text-muted-foreground">Preview guide: 6% horizontal and 4.5% vertical inset. It is not exported.</span></span></label>
                  <Field label="Crop zoom" hint={`${selected.zoom.toFixed(2)}×`}><input aria-label="Crop zoom" type="range" min={1} max={2.5} step={0.05} value={selected.zoom} onChange={(event) => changeScreen({ zoom: Number(event.target.value) })} className="h-5 w-full accent-primary" /></Field>
                  <Field label="Horizontal crop position" hint={`${selected.focalX}%`}><input aria-label="Horizontal crop position" type="range" min={-100} max={100} step={1} value={selected.focalX} onChange={(event) => changeScreen({ focalX: Number(event.target.value) })} className="h-5 w-full accent-primary" /></Field>
                  <Field label="Vertical crop position" hint={`${selected.focalY}%`}><input aria-label="Vertical crop position" type="range" min={-100} max={100} step={1} value={selected.focalY} onChange={(event) => changeScreen({ focalY: Number(event.target.value) })} className="h-5 w-full accent-primary" /></Field>
                  <div className="space-y-4 border-t border-border pt-4">
                    <p className="text-xs text-muted-foreground">Customize this screen without changing the rest of the gallery.</p>
                    <OverrideField label="Headline" overridden={selected.overrides.title !== undefined} onReset={() => changeSelectedOverride("title", undefined)}><Input aria-label="Headline for this screen" value={selectedStyle.title} maxLength={120} onChange={(event) => changeSelectedOverride("title", event.target.value)} /></OverrideField>
                    <OverrideField label="Subtitle" overridden={selected.overrides.subtitle !== undefined} onReset={() => changeSelectedOverride("subtitle", undefined)}><Input aria-label="Subtitle for this screen" value={selectedStyle.subtitle} maxLength={200} onChange={(event) => changeSelectedOverride("subtitle", event.target.value)} /></OverrideField>
                    <OverrideField label="Headline size" overridden={selected.overrides.fontSize !== undefined} onReset={() => changeSelectedOverride("fontSize", undefined)}><input aria-label="Headline size for this screen" type="range" min={24} max={160} step={1} value={selectedStyle.fontSize} onChange={(event) => changeSelectedOverride("fontSize", Number(event.target.value))} className="h-5 w-full accent-primary" /><span className="text-xs text-muted-foreground">{selectedStyle.fontSize}px</span></OverrideField>
                    <OverrideField label="Text color" overridden={selected.overrides.textColor !== undefined} onReset={() => changeSelectedOverride("textColor", undefined)}><input aria-label="Text color for this screen" type="color" value={selectedStyle.textColor} onChange={(event) => changeSelectedOverride("textColor", event.target.value)} className="h-9 w-full rounded border border-input bg-background p-1" /></OverrideField>
                    <p className="text-xs text-muted-foreground">Background colors apply when the shared background uses a solid color or gradient.</p>
                    <OverrideField label="Background color / gradient start" overridden={selected.overrides.backgroundStart !== undefined} onReset={() => changeSelectedOverride("backgroundStart", undefined)}><input aria-label="Background color for this screen" type="color" value={selectedStyle.backgroundStart} onChange={(event) => changeSelectedOverride("backgroundStart", event.target.value)} className="h-9 w-full rounded border border-input bg-background p-1" /></OverrideField>
                    <OverrideField label="Gradient end" overridden={selected.overrides.backgroundEnd !== undefined} onReset={() => changeSelectedOverride("backgroundEnd", undefined)}><input aria-label="Gradient end for this screen" type="color" value={selectedStyle.backgroundEnd} onChange={(event) => changeSelectedOverride("backgroundEnd", event.target.value)} className="h-9 w-full rounded border border-input bg-background p-1" /></OverrideField>
                    {Object.keys(selected.overrides).length > 0 && <button type="button" onClick={() => changeScreen({ overrides: {} })} className="rounded text-xs text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Reset all screen style overrides</button>}
                  </div>
                </div> : <p className="text-sm text-muted-foreground" role="status">Add a screen to edit its fit and crop.</p>}

                <div className="space-y-2 border-t border-border pt-4">
                  <p className="text-xs font-medium">Export</p>
                  <Field label="File format"><select className={selectClass} value={project.format} onChange={(event) => commit((current) => ({ ...current, format: event.target.value as ExportFormat }))}><option value="png">PNG</option><option value="jpeg">JPEG</option></select></Field>
                  {project.format === "jpeg" && <Field label="JPEG quality" hint={`${Math.round(project.quality * 100)}%`}><input aria-label="JPEG quality" type="range" min={0.6} max={1} step={0.01} value={project.quality} onChange={(event) => commit((current) => ({ ...current, quality: Number(event.target.value) }))} className="h-5 w-full accent-primary" /></Field>}
                  <p className="text-[11px] leading-relaxed text-muted-foreground">Apple accepts opaque PNG and JPEG screenshots. Exports use the exact catalog dimensions; this tool cannot guarantee App Store approval.</p>
                  <Button variant="outline" className="w-full" onClick={() => setExportReview("current")} disabled={!selected || !!busy}><Download data-icon="inline-start" /> Download current screen</Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Set check</CardTitle><CardDescription>{project.screens.length} of 10 screenshot slots used</CardDescription></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {!project.screens.length ? <p className="text-muted-foreground">Add at least one screen to export.</p> : <>
                  <p className="flex items-center justify-between gap-2"><span>{project.screens.length} screen{project.screens.length === 1 ? "" : "s"} ready</span><span className="text-muted-foreground">{formatFileSize(totalBytes)} source</span></p>
                  {selected && lowResolution && <p className="rounded-[var(--radius-control)] border border-warning/30 bg-warning/10 px-3 py-2 leading-relaxed text-warning-foreground">Source is smaller than the {output.width} × {output.height} export and may look soft.</p>}
                  {selected && currentCrop && <p className="rounded-[var(--radius-control)] border border-warning/30 bg-warning/10 px-3 py-2 leading-relaxed text-warning-foreground">This screen is cropped to fill its frame. Adjust fit, zoom, or position to change the visible area.</p>}
                  {selected && overflow && <p className="rounded-[var(--radius-control)] border border-warning/30 bg-warning/10 px-3 py-2 leading-relaxed text-warning-foreground">Copy is too long for its reserved text area and may be truncated. Shorten the headline or subtitle.</p>}
                  {selected && unsafeElements.length > 0 && <p className="rounded-[var(--radius-control)] border border-warning/30 bg-warning/10 px-3 py-2 leading-relaxed text-warning-foreground">{unsafeElements.map((element) => element === "device" ? "Device frame" : element === "screenshot" ? "Screenshot image" : element === "headline" ? "Headline" : "Subtitle").join(", ")}{unsafeElements.length === 1 ? " extends" : " extend"} outside the recommended safe area. Move or resize {unsafeElements.length === 1 ? "it" : "them"} before export.</p>}
                  <p className="flex items-start gap-2 text-muted-foreground"><span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-primary" />Dimensions and crop are checked locally. Review every screen before upload.</p>
                </>}
              </CardContent>
            </Card>
          </aside>
        </div>

        <p className="mt-4 text-[11px] text-muted-foreground">Sources stay in this browser. Draft recovery uses local browser storage; export a project file for a portable backup. Specification catalog checked {APP_STORE_SPEC_VERSION} · {availablePixels.toLocaleString()} output pixels per screen.</p>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-control)] backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-xl gap-2">{project.screens.length ? <Button variant="outline" className="min-h-11 min-w-0 flex-1" onClick={overviewOpen ? closeOverview : showInspector} disabled={!!busy || recoveryPending}>{overviewOpen ? "Back to editor" : "Edit design"}</Button> : <Button variant="outline" className="min-h-11 min-w-0 flex-1" onClick={() => fileInputRef.current?.click()} disabled={!ready || !!busy || recoveryPending}><ImagePlus data-icon="inline-start" /> Add screenshots</Button>}<Button className="min-h-11 min-w-0 flex-1" onClick={() => setExportReview("set")} disabled={!project.screens.length || !!busy || recoveryPending}>{busy ? <LoaderCircle className="animate-spin" /> : <Download data-icon="inline-start" />} Download set</Button></div>
      </div>

      {exportReview && <ExportReview project={project} urls={imageUrls} selectedId={selected?.id ?? null} mode={exportReview} onClose={() => setExportReview(null)} onEdit={(id) => { setExportReview(null); setOverviewOpen(false); selectScreen(id); setTab("screenshot"); setInspectorOpen(true); window.requestAnimationFrame(() => inspectorRef.current?.scrollIntoView({ block: "start" })); }} onDownload={() => { const mode = exportReview; setExportReview(null); if (mode === "set") void exportSet(); else void exportOne(); }} />}
      {presentation && selected && <div ref={presentationRef} className="fixed inset-0 z-50 flex flex-col bg-background" role="dialog" aria-modal="true" aria-label="Screenshot set presentation">
        <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6"><div><p className="text-sm font-medium">{project.name}</p><p className="text-xs text-muted-foreground" aria-live="polite">Screen {presentationIndex + 1} of {project.screens.length} · {output.width} × {output.height}</p></div><Button ref={presentationCloseRef} variant="outline" onClick={() => setPresentation(false)}><X data-icon="inline-start" /> Close</Button></div>
        <div className="flex min-h-0 flex-1 items-center justify-center gap-3 overflow-hidden p-4 sm:gap-8 sm:p-8">
          <Button variant="outline" size="icon" aria-label="Previous screen" disabled={presentationIndex === 0} onClick={() => setPresentationIndex((index) => Math.max(0, index - 1))}><ArrowLeft /></Button>
          <div className="flex min-h-0 flex-1 items-center justify-center"><GalleryCanvas key={project.screens[presentationIndex]?.id} project={project} screen={project.screens[presentationIndex]} sourceUrl={assets[project.screens[presentationIndex]?.assetId]?.url} backgroundUrl={project.style.backgroundAssetId ? assets[project.style.backgroundAssetId]?.url : undefined} showSafeArea={showSafeArea} onOverflow={() => {}} /></div>
          <Button variant="outline" size="icon" aria-label="Next screen" disabled={presentationIndex === project.screens.length - 1} onClick={() => setPresentationIndex((index) => Math.min(project.screens.length - 1, index + 1))}><ArrowRight /></Button>
        </div>
        <div className="flex flex-wrap justify-center border-t border-border p-1" role="group" aria-label="Presentation screens">{project.screens.map((screen, index) => <button key={screen.id} type="button" aria-label={`Show screen ${index + 1}`} aria-current={index === presentationIndex ? "step" : undefined} onClick={() => setPresentationIndex(index)} className="flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring"><span aria-hidden="true" className={`size-2 rounded-full ${index === presentationIndex ? "bg-primary" : "bg-muted-foreground/45"}`} /></button>)}</div>
      </div>}
    </div>
  );
}
