"use client";

import Link from "next/link";
import {
  ArrowDownToLine, ArrowLeft, ChevronDown, ChevronUp, Crop, Download, Eye, EyeOff,
  FileUp, Grid2X2, ImagePlus, LoaderCircle, Move, Plus, Redo2, RotateCcw, Trash2, Undo2, X,
} from "lucide-react";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ToolBrandMark } from "@/components/tool-brand-mark";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  MAX_CANVAS_DIMENSION, MAX_CANVAS_PIXELS, MAX_CELLS, MAX_PHOTOS, MAX_PROJECT_BYTES, MAX_SOURCE_DIMENSION,
  MAX_SOURCE_PIXELS, MAX_UPLOAD_BYTES, createDefaultComposition,
  photoIdsFor, projectAssetIds, validateComposition, validateProject,
  type CollageAsset, type CollageCell, type CollageComposition, type CollageProjectFile,
} from "./model";
import { blobToDataUrl, collageStorage, createAssetId, dataUrlToBlob, type RecoveryDraft } from "./storage";
import { hitTestCell, renderComposition, type LoadedImage } from "./render";
import { CELL_DRAG, PHOTO_DRAG, CellList, PhotoTray } from "./photo-library";
import { layoutCells } from "./layouts";
import { TemplateGallery } from "./template-gallery";
import { moveCell, resizeCell, resizeHandle, rotatePoint, type SnapGuides } from "./canvas-interactions";

type EditPanel = "layout" | "cell" | "background" | "photos" | "cells";
type HistoryEntry = { composition: CollageComposition; selectedId: string | null };
type LocalSaveStatus = "loading" | "saving" | "saved" | "failed" | "recovery";
type CanvasDrag = {
  pointerId: number; cellId: string; startX: number; startY: number;
  initial: CollageCell; mode: "move" | "resize" | "crop"; started: boolean;
};

const canvasPresets = [
  { name: "Square", width: 1080, height: 1080 },
  { name: "Portrait", width: 1080, height: 1350 },
  { name: "Landscape", width: 1200, height: 675 },
  { name: "Story", width: 1080, height: 1920 },
] as const;

function readImage(file: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve({ width: image.naturalWidth, height: image.naturalHeight }); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This image could not be opened. Try a PNG, JPEG, or WebP file.")); };
    image.src = url;
  });
}

function loadImage(blob: Blob): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve({ image, width: image.naturalWidth, height: image.naturalHeight }); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("A saved image could not be loaded.")); };
    image.src = url;
  });
}

function isTextInput(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  return Boolean(element && (element.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName)));
}

function localSaveError(cause: unknown) {
  if (cause instanceof Error && cause.name === "QuotaExceededError") return "Browser storage is full. Free space or download a project file to keep your work.";
  return cause instanceof Error && /missing|damaged|unsupported|close other|blocked/i.test(cause.message) ? cause.message : "Could not save locally. Check browser storage and download a project file to keep your work.";
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="block min-w-0 space-y-1.5"><span className="flex items-center justify-between gap-2 text-xs font-medium"><span>{label}</span>{hint && <span className="font-normal text-muted-foreground">{hint}</span>}</span>{children}</label>;
}

function NumberField({ label, value, min, max, step = 1, suffix, onChange, onStart, onEnd }: {
  label: string; value: number; min: number; max: number; step?: number; suffix?: string;
  onChange: (value: number) => void; onStart?: () => void; onEnd?: () => void;
}) {
  return <Field label={label}><div className="flex h-10 items-center overflow-hidden rounded-[var(--radius-control)] border border-input bg-background focus-within:ring-2 focus-within:ring-ring/50"><input aria-label={label} type="number" value={Math.round(value * 100) / 100} min={min} max={max} step={step} onFocus={onStart} onBlur={onEnd} onPointerDown={onStart} onPointerUp={onEnd} onKeyDown={(event) => { if (event.key === "ArrowUp" || event.key === "ArrowDown") onStart?.(); }} onKeyUp={onEnd} onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(Math.max(min, Math.min(max, next))); }} className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none" />{suffix && <span className="pr-3 text-xs text-muted-foreground">{suffix}</span>}</div></Field>;
}

function RangeField({ label, value, min, max, step = 1, format = (number: number) => `${Math.round(number)}`, onChange, onStart, onEnd }: {
  label: string; value: number; min: number; max: number; step?: number; format?: (value: number) => string;
  onChange: (value: number) => void; onStart?: () => void; onEnd?: () => void;
}) {
  return <Field label={label} hint={format(value)}><input aria-label={label} type="range" value={value} min={min} max={max} step={step} onPointerDown={onStart} onPointerUp={onEnd} onKeyDown={(event) => { if (event.key.startsWith("Arrow")) onStart?.(); }} onKeyUp={onEnd} onBlur={onEnd} onChange={(event) => onChange(Number(event.target.value))} className="h-5 w-full cursor-pointer accent-primary" /></Field>;
}

function ColorField({ label, value, onChange, onStart, onEnd }: { label: string; value: string; onChange: (value: string) => void; onStart?: () => void; onEnd?: () => void }) {
  return <Field label={label}><div className="flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-input bg-background px-2"><input aria-label={`${label} color picker`} type="color" value={value} onPointerDown={onStart} onPointerUp={onEnd} onChange={(event) => onChange(event.target.value)} className="size-7 cursor-pointer rounded border-0 bg-transparent p-0" /><input aria-label={`${label} hex value`} value={value} maxLength={7} onFocus={onStart} onBlur={onEnd} onChange={(event) => /^#[0-9a-f]{0,6}$/i.test(event.target.value) && event.target.value.length === 7 && onChange(event.target.value)} className="min-w-0 flex-1 bg-transparent font-mono text-xs uppercase outline-none" /></div></Field>;
}

function CanvasDimensionField({ label, value, onCommit }: { label: string; value: number; onCommit: (value: number) => boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const commit = (input: HTMLInputElement) => {
    const parsed = Number(input.value);
    if (!Number.isFinite(parsed) || !onCommit(Math.round(parsed))) input.value = String(value);
  };
  return <Field label={label}><div className="flex h-10 items-center overflow-hidden rounded-[var(--radius-control)] border border-input bg-background focus-within:ring-2 focus-within:ring-ring/50"><input ref={inputRef} key={`${label}-${value}`} aria-label={label} type="number" defaultValue={value} min={200} max={MAX_CANVAS_DIMENSION} onBlur={(event) => commit(event.currentTarget)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none" /><span className="pr-3 text-xs text-muted-foreground">px</span></div></Field>;
}

export function CollageEditor() {
  const [composition, setComposition] = useState(createDefaultComposition);
  const compositionRef = useRef(composition);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<CanvasDrag | null>(null);
  const transactionRef = useRef(false);
  const pastRef = useRef<HistoryEntry[]>([]);
  const futureRef = useRef<HistoryEntry[]>([]);
  const volatileAssetsRef = useRef(new Map<string, CollageAsset>());
  const fileImagesRef = useRef<HTMLInputElement>(null);
  const fileCellImageRef = useRef<HTMLInputElement>(null);
  const imageTargetRef = useRef<{ id: string; assetId: string | null } | null>(null);
  const addingImagesRef = useRef(false);
  const openingProjectRef = useRef(false);
  const addingBackgroundRef = useRef(false);
  const projectGenerationRef = useRef(0);
  const revisionRef = useRef(0);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const recoveryRef = useRef<RecoveryDraft | null>(null);
  const recoveryBlockedRef = useRef(false);
  const cleanupInProgressRef = useRef(false);
  const pendingAssetRefs = useRef(new Map<symbol, string[]>());
  const sessionLockNameRef = useRef(`collage-maker-session:${crypto.randomUUID()}`);
  const fileBackgroundRef = useRef<HTMLInputElement>(null);
  const fileProjectRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<Map<string, LoadedImage>>(new Map());
  const [libraryAssets, setLibraryAssets] = useState<Map<string, CollageAsset>>(new Map());
  const [assetRevision, setAssetRevision] = useState(0);
  const [selectedId, setSelectedIdState] = useState<string | null>(composition.cells[0]?.id ?? null);
  const selectedIdRef = useRef(selectedId);
  const setSelectedId = useCallback((id: string | null) => {
    selectedIdRef.current = id;
    setSelectedIdState(id);
  }, []);
  const [panel, setPanel] = useState<EditPanel>("layout");
  const [layoutMode, setLayoutMode] = useState<"keep" | "reflow">("keep");
  const [cropMode, setCropMode] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [lockAspect, setLockAspect] = useState(false);
  const [guides, setGuides] = useState<SnapGuides>({});
  const [swapFrom, setSwapFrom] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [storageReady, setStorageReady] = useState(false);
  const [recovery, setRecovery] = useState<RecoveryDraft | null>(null);
  const [localSaveStatus, setLocalSaveStatus] = useState<LocalSaveStatus>("loading");
  const [saveRetry, setSaveRetry] = useState(0);
  const [recoveryBlocked, setRecoveryBlocked] = useState(false);
  const [cleanupAvailable, setCleanupAvailable] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [availableCanvasHeight, setAvailableCanvasHeight] = useState(520);
  const [canvasDisplayWidth, setCanvasDisplayWidth] = useState(0);
  const selectedCell = composition.cells.find((cell) => cell.id === selectedId) ?? null;

  const updateHistoryButtons = useCallback(() => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, []);

  const setCurrent = useCallback((next: CollageComposition, markDirty = true) => {
    compositionRef.current = next;
    setComposition(next);
    revisionRef.current += 1;
    if (!recoveryRef.current && !recoveryBlockedRef.current) setLocalSaveStatus("saving");
    if (markDirty) { dirtyRef.current = true; setDirty(true); }
  }, []);

  const withDraftLock = useCallback(async <T,>(operation: () => Promise<T>): Promise<T> => {
    if (!navigator.locks) return operation();
    if (!cleanupAvailable) throw new Error("Local storage is blocked. Reload the editor or download a project file.");
    return navigator.locks.request("collage-maker-startup", async () => {
      const locks = await navigator.locks.query();
      if ((locks.held ?? []).some((lock) => lock.name.startsWith("collage-maker-session:") && lock.name !== sessionLockNameRef.current)) throw new Error("Close other Collage Maker tabs to save or change the local draft. Download a project file to keep your work.");
      return operation();
    });
  }, [cleanupAvailable]);

  const beginEdit = useCallback(() => {
    if (transactionRef.current) return;
    transactionRef.current = true;
    pastRef.current = [...pastRef.current.slice(-79), { composition: compositionRef.current, selectedId: selectedIdRef.current }];
    futureRef.current = [];
    updateHistoryButtons();
  }, [updateHistoryButtons]);

  const edit = useCallback((transform: (current: CollageComposition) => CollageComposition) => {
    if (!transactionRef.current) beginEdit();
    setCurrent(transform(compositionRef.current));
  }, [beginEdit, setCurrent]);

  const endEdit = useCallback(() => { transactionRef.current = false; }, []);

  const oneEdit = useCallback((transform: (current: CollageComposition) => CollageComposition) => {
    beginEdit();
    setCurrent(transform(compositionRef.current));
    endEdit();
  }, [beginEdit, endEdit, setCurrent]);

  const undo = useCallback(() => {
    endEdit();
    const previous = pastRef.current.pop();
    if (!previous) return;
    futureRef.current = [...futureRef.current, { composition: compositionRef.current, selectedId: selectedIdRef.current }];
    setCurrent(previous.composition);
    setSelectedId(previous.selectedId);
    updateHistoryButtons();
  }, [endEdit, setCurrent, setSelectedId, updateHistoryButtons]);

  const redo = useCallback(() => {
    endEdit();
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current = [...pastRef.current, { composition: compositionRef.current, selectedId: selectedIdRef.current }];
    setCurrent(next.composition);
    setSelectedId(next.selectedId);
    updateHistoryButtons();
  }, [endEdit, setCurrent, setSelectedId, updateHistoryButtons]);

  useEffect(() => { compositionRef.current = composition; }, [composition]);

  useEffect(() => {
    const updateWorkspaceSize = () => setAvailableCanvasHeight(Math.max(220, window.innerHeight - 330));
    const frame = window.requestAnimationFrame(updateWorkspaceSize);
    window.addEventListener("resize", updateWorkspaceSize);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener("resize", updateWorkspaceSize); };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const updateWidth = () => setCanvasDisplayWidth(canvas.getBoundingClientRect().width);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    let release: (() => void) | undefined;
    if (navigator.locks) {
      void navigator.locks.request("collage-maker-startup", { mode: "shared" }, async () => {
        await new Promise<void>((started, failed) => {
          void navigator.locks.request(sessionLockNameRef.current, async () => {
            if (!active) { started(); return; }
            setCleanupAvailable(true);
            setSessionReady(true);
            started();
            await new Promise<void>((resolve) => { release = resolve; });
          }).catch(failed);
        });
      }).catch(() => { if (active) { setCleanupAvailable(false); setSessionReady(true); } });
    } else setSessionReady(true);
    return () => { active = false; release?.(); };
  }, []);

  useEffect(() => {
    if (!sessionReady) return;
    let active = true;
    collageStorage.getDraft().then((draft) => {
      if (!active) return;
      recoveryBlockedRef.current = false;
      setRecoveryBlocked(false);
      if (draft) { recoveryRef.current = draft; setRecovery(draft); setLocalSaveStatus("recovery"); }
    }).catch((cause: unknown) => {
      if (!active) return;
      recoveryBlockedRef.current = true;
      setRecoveryBlocked(true);
      setLocalSaveStatus("failed");
      setError(localSaveError(cause));
    }).finally(() => { if (active) setStorageReady(true); });
    return () => { active = false; };
  }, [sessionReady]);

  useEffect(() => {
    if (!storageReady || recovery || recoveryBlocked) return;
    const snapshot = composition;
    const revision = revisionRef.current;
    setLocalSaveStatus("saving");
    const timer = window.setTimeout(() => {
      saveQueueRef.current = saveQueueRef.current.catch(() => undefined).then(async () => {
        if (revision !== revisionRef.current || recoveryRef.current || recoveryBlockedRef.current) return;
        try {
          await withDraftLock(async () => {
            if (revision !== revisionRef.current || recoveryRef.current || recoveryBlockedRef.current) return;
            await collageStorage.saveDraft(snapshot, volatileAssetsRef.current);
          });
          if (revision === revisionRef.current && !recoveryRef.current && !recoveryBlockedRef.current) setLocalSaveStatus("saved");
        } catch (cause) {
          if (revision === revisionRef.current) { setLocalSaveStatus("failed"); setError(localSaveError(cause)); }
        }
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [composition, storageReady, recovery, recoveryBlocked, saveRetry, withDraftLock]);

  const assetIdsKey = useMemo(() => JSON.stringify([...new Set([composition.background.imageId, ...composition.cells.map((cell) => cell.assetId)].filter((id): id is string => Boolean(id)))].sort()), [composition.background.imageId, composition.cells]);
  const photoIdsKey = JSON.stringify(photoIdsFor(composition));
  useEffect(() => {
    let cancelled = false;
    const ids = JSON.parse(photoIdsKey) as string[];
    Promise.all(ids.map(async (id) => {
      let asset = volatileAssetsRef.current.get(id);
      if (!asset) { try { asset = await collageStorage.getAsset(id); } catch { /* keep the session available */ } }
      return [id, asset] as const;
    })).then((entries) => {
      if (!cancelled) setLibraryAssets(new Map(entries.filter((entry): entry is readonly [string, CollageAsset] => Boolean(entry[1]))));
    });
    return () => { cancelled = true; };
  }, [photoIdsKey, assetRevision]);
  useEffect(() => {
    let cancelled = false;
    async function loadUsedImages() {
      const ids = JSON.parse(assetIdsKey) as string[];
      const entries = await Promise.all(ids.map(async (id) => {
        let asset = volatileAssetsRef.current.get(id);
        try { asset = await collageStorage.getAsset(id) ?? asset; } catch { /* session copy remains available */ }
        if (!asset) return [id, null] as const;
        return [id, await loadImage(asset.blob)] as const;
      }));
      if (cancelled) return;
      const next = new Map<string, LoadedImage>();
      for (const [id, image] of entries) if (image) next.set(id, image);
      setImages(next);
      if (ids.some((id) => !next.has(id))) setError("An image used by this collage is missing. Replace it or reopen a project file that contains it.");
    }
    loadUsedImages().catch(() => { if (!cancelled) setError("A saved image could not be opened. Replace it from the selected cell controls."); });
    return () => { cancelled = true; };
  }, [assetIdsKey, assetRevision]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let errorTimer: number | undefined;
    const selectionColor = getComputedStyle(document.documentElement).getPropertyValue("--canvas-selection").trim() || "#7047eb";
    const scale = composition.canvas.width / (canvas.getBoundingClientRect().width || composition.canvas.width);
    try { renderComposition(canvas, composition, images, selectedId, !preview, undefined, selectionColor, { guides, cropMode, scale }); }
    catch { errorTimer = window.setTimeout(() => setError("The preview could not be rendered. Try reducing the canvas size or reloading an image."), 0); }
    return () => { if (errorTimer !== undefined) window.clearTimeout(errorTimer); };
  }, [composition, images, selectedId, preview, cropMode, guides, availableCanvasHeight, canvasDisplayWidth]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (isTextInput(event.target)) return;
      if (event.key === "Escape" && (cropMode || swapFrom)) { setCropMode(false); setSwapFrom(null); setGuides({}); setNotice("Back to arrange mode."); return; }
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
      if (mod && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); return; }
      const canvasFocused = event.target === canvasRef.current;
      if (preview || !selectedId) return;
      const step = event.shiftKey ? 10 : 1;
      if (event.key.startsWith("Arrow") && canvasFocused) {
        event.preventDefault();
        oneEdit((current) => ({ ...current, cells: current.cells.map((cell) => cell.id !== selectedId ? cell : { ...cell, x: cell.x + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0), y: cell.y + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0) }) }));
      } else if ((event.key === "Backspace" || event.key === "Delete") && canvasFocused && selectedCell?.assetId) {
        event.preventDefault();
        oneEdit((current) => ({ ...current, cells: current.cells.map((cell) => cell.id === selectedId ? { ...cell, assetId: null } : cell) }));
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [oneEdit, preview, redo, selectedCell?.assetId, selectedId, undo, cropMode, swapFrom]);

  const patchCell = (patch: Partial<CollageCell>) => {
    if (!selectedId) return;
    const transform = (current: CollageComposition) => ({ ...current, cells: current.cells.map((cell) => cell.id === selectedId ? { ...cell, ...patch } : cell) });
    if (transactionRef.current) edit(transform);
    else oneEdit(transform);
  };

  const resizeDimension = (dimension: "width" | "height", value: number) => {
    if (!selectedCell) return;
    if (!lockAspect) { patchCell({ [dimension]: value }); return; }
    const minScale = Math.max(32 / selectedCell.width, 32 / selectedCell.height);
    const maxScale = Math.min(MAX_CANVAS_DIMENSION * 2 / selectedCell.width, MAX_CANVAS_DIMENSION * 2 / selectedCell.height);
    const scale = Math.max(minScale, Math.min(maxScale, value / selectedCell[dimension]));
    patchCell({ width: selectedCell.width * scale, height: selectedCell.height * scale });
  };

  const changeLayout = (next: CollageComposition, mode = layoutMode) => {
    const previous = compositionRef.current;
    const cells = layoutCells(next, mode);
    const removed = previous.cells.slice(cells.length).map((cell, index) => ({ cell, index: cells.length + index + 1 })).filter(({ cell }) => cell.assetId);
    if (removed.length) {
      const names = removed.map(({ cell, index }) => `Cell ${index}: ${libraryAssets.get(cell.assetId!)?.name ?? "photo"}`).join("\n");
      if (!window.confirm(`This layout removes these photos from their cells:\n${names}\n\nThey will remain in Photos. Continue?`)) return false;
    }
    oneEdit(() => ({ ...next, photoIds: photoIdsFor(previous), cells }));
    if (selectedIdRef.current && !cells.some((cell) => cell.id === selectedIdRef.current)) setSelectedId(cells[0]?.id ?? null);
    return true;
  };

  const patchLayout = (patch: Partial<CollageComposition["layout"]>) => {
    edit((current) => {
      const next = { ...current, layout: { ...current.layout, ...patch } };
      return { ...next, cells: layoutCells(next, layoutMode) };
    });
  };

  const setLayoutType = (type: "grid" | "diagonal") => {
    const current = compositionRef.current;
    changeLayout({ ...current, layout: { ...current.layout, type } });
  };

  const setGridSize = (rows: number, columns: number) => {
    const safeRows = Math.max(1, Math.min(6, Math.floor(rows)));
    const safeColumns = Math.max(1, Math.min(6, Math.floor(columns)));
    const current = compositionRef.current;
    if (changeLayout({ ...current, layout: { ...current.layout, type: "grid", rows: safeRows, columns: safeColumns } })) setPanel("layout");
  };

  const applyTemplate = (id: string) => {
    const current = compositionRef.current;
    if (changeLayout({ ...current, layout: { ...current.layout, type: "template", templateId: id } })) {
      setNotice(layoutMode === "keep" ? "Template selected. Existing cell positions were kept; choose Reflow layout to apply its arrangement." : "Template applied. You can undo this change.");
    }
  };

  const shufflePhotos = () => {
    const current = compositionRef.current;
    const occupied = current.cells.filter((cell) => cell.assetId);
    if (occupied.length < 2) return;
    const shuffled = [...occupied];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.every((cell, index) => cell.id === occupied[index].id)) shuffled.push(shuffled.shift()!);
    const photos = new Map(occupied.map((cell, index) => {
      const source = shuffled[index];
      return [cell.id, { assetId: source.assetId, cropZoom: source.cropZoom, cropX: source.cropX, cropY: source.cropY, fit: source.fit }];
    }));
    oneEdit((value) => ({ ...value, cells: value.cells.map((cell) => ({ ...cell, ...photos.get(cell.id) })) }));
    setNotice("Photos shuffled. You can undo this change.");
  };

  const saveAsset = useCallback(async (file: File): Promise<CollageAsset> => {
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) throw new Error(`${file.name}: use a PNG, JPEG, or WebP image.`);
    if (file.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name}: images must be 40 MB or smaller.`);
    const { width, height } = await readImage(file);
    if (width > MAX_SOURCE_DIMENSION || height > MAX_SOURCE_DIMENSION || width * height > MAX_SOURCE_PIXELS) throw new Error(`${file.name}: image dimensions are too large. Use an image under 16,000 pixels per side and 32 million pixels total.`);
    const asset = { id: createAssetId(), blob: file, name: file.name, mimeType: file.type, width, height, updatedAt: Date.now() };
    volatileAssetsRef.current.set(asset.id, asset);
    try { await collageStorage.saveAsset(asset); } catch { setNotice("Image is available for this session, but browser storage is unavailable. Download the collage project to keep it."); }
    return asset;
  }, []);

  const addImages = useCallback(async (files: FileList | File[], target?: { id: string; assetId: string | null }, preferredEmptyId?: string) => {
    const incoming = Array.from(files);
    if (!incoming.length) return;
    if (cleanupInProgressRef.current) { setError("Wait until local image cleanup finishes before adding photos."); return; }
    if (addingImagesRef.current) { setError("Wait for the current photos to finish loading."); return; }
    addingImagesRef.current = true;
    const generation = projectGenerationRef.current;
    setError(null);
    setNotice(null);
    setBusy("Adding images?");
    try {
      const available = Math.max(0, MAX_PHOTOS - photoIdsFor(compositionRef.current).length);
      const candidates = incoming.slice(0, target ? Math.min(1, available) : available);
      const failures: string[] = [];
      if (incoming.length > candidates.length) failures.push(`${incoming.length - candidates.length} file(s) skipped. ${target && available ? "Choose one image for a cell." : `A project can contain up to ${MAX_PHOTOS} photos.`}`);
      const added: CollageAsset[] = [];
      for (const file of candidates) {
        try { added.push(await saveAsset(file)); }
        catch (cause) { failures.push(cause instanceof Error ? cause.message : `${file.name}: could not open image.`); }
      }
      if (generation !== projectGenerationRef.current) { setError("The project changed while photos were loading. Add them again to the current project."); return; }
      if (!added.length) { setError(failures.join(" ") || "No images could be added."); return; }

      let current = compositionRef.current;
      let slots: string[];
      if (target) {
        const cell = current.cells.find((item) => item.id === target.id);
        if (!cell || cell.assetId !== target.assetId) {
          failures.push("The selected cell changed while the image was loading. The photo is in the tray.");
          slots = [];
        } else slots = [cell.id];
      } else {
        const empty = current.cells.filter((cell) => !cell.assetId);
        slots = empty.map((cell) => cell.id);
        if (preferredEmptyId && slots.includes(preferredEmptyId)) slots = [preferredEmptyId, ...slots.filter((id) => id !== preferredEmptyId)];
        const missing = Math.min(added.length - slots.length, MAX_CELLS - current.cells.length);
        if (missing > 0 && window.confirm(`There are ${slots.length} empty cells. Add cells for more photos? ${layoutMode === "reflow" ? "This will rearrange existing cells." : "Existing positions will be kept."} You can undo it.`)) {
          const required = current.cells.length + missing;
          const columns = Math.min(6, Math.ceil(Math.sqrt(required)));
          const rows = Math.ceil(required / columns);
          const layout = { ...current.layout, type: "grid" as const, rows, columns };
          const next = { ...current, layout };
          current = { ...next, cells: layoutCells(next, layoutMode) };
          slots = [...slots, ...current.cells.filter((cell) => !compositionRef.current.cells.some((old) => old.id === cell.id)).map((cell) => cell.id)];
        }
      }
      const count = Math.min(slots.length, added.length);
      if (count < added.length) failures.push(`${added.length - count} image(s) were added to the photo tray without being placed.`);
      {
        const assignments = new Map(slots.slice(0, count).map((id, index) => [id, added[index].id]));
        oneEdit(() => ({ ...current, photoIds: [...photoIdsFor(current), ...added.map((asset) => asset.id)], cells: current.cells.map((cell) => assignments.has(cell.id) ? { ...cell, assetId: assignments.get(cell.id)!, cropZoom: 1, cropX: 0, cropY: 0, fit: "cover" } : cell) }));
        if (count > 0) {
        setSelectedId(slots[0]);
        setPanel("cell");
        }
        setAssetRevision((value) => value + 1);
      }
      if (failures.length) setError(failures.join(" "));
    } finally {
      addingImagesRef.current = false;
      setBusy(null);
    }
  }, [oneEdit, saveAsset, setSelectedId, layoutMode]);

  useEffect(() => {
    const pasteImages = (event: ClipboardEvent) => {
      if (isTextInput(event.target)) return;
      const files = Array.from(event.clipboardData?.files ?? []);
      if (!files.length) return;
      event.preventDefault();
      void addImages(files);
    };
    window.addEventListener("paste", pasteImages);
    return () => window.removeEventListener("paste", pasteImages);
  }, [addImages]);

  const addBackgroundImage = async (file?: File) => {
    if (!file) return;
    if (cleanupInProgressRef.current) { setError("Wait until local image cleanup finishes before adding a background."); return; }
    if (addingBackgroundRef.current) { setError("Wait for the background image to finish loading."); return; }
    addingBackgroundRef.current = true;
    setBusy("Adding background…");
    setError(null);
    try {
      const asset = await saveAsset(file);
      oneEdit((current) => ({ ...current, background: { ...current.background, type: "image", imageId: asset.id } }));
      setAssetRevision((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add the background image."); }
    finally { addingBackgroundRef.current = false; setBusy(null); }
  };

  const createProjectFile = async (current: CollageComposition): Promise<CollageProjectFile> => {
    const ids = projectAssetIds(current);
    const assets: CollageProjectFile["assets"] = [];
    let totalBytes = 0;
    for (const id of ids) {
      const asset = volatileAssetsRef.current.get(id) ?? await collageStorage.getAsset(id);
      if (!asset) throw new Error("An image used in this collage is missing. Replace it before saving the project file.");
      totalBytes += asset.blob.size;
      if (totalBytes > MAX_PROJECT_BYTES) throw new Error("This project is too large to package. Remove some images or use smaller source files.");
      assets.push({ id: asset.id, name: asset.name, mimeType: asset.mimeType, width: asset.width, height: asset.height, updatedAt: asset.updatedAt, dataUrl: await blobToDataUrl(asset.blob) });
    }
    return { kind: "collage-maker-project", version: 2, createdAt: new Date().toISOString(), composition: current, assets };
  };

  const downloadProject = async () => {
    setBusy("Packaging project…");
    setError(null);
    const snapshot = compositionRef.current;
    const revision = revisionRef.current;
    const operationId = Symbol("project download");
    pendingAssetRefs.current.set(operationId, projectAssetIds(snapshot));
    try {
      const project = await createProjectFile(snapshot);
      const blob = new Blob([JSON.stringify(project)], { type: "application/json" });
      if (blob.size > MAX_PROJECT_BYTES * 1.4) throw new Error("The project file is too large to download. Remove some images or use smaller files.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `collage-${new Date().toISOString().slice(0, 10)}.collage`;
      link.click();
      URL.revokeObjectURL(url);
      if (revision === revisionRef.current) { dirtyRef.current = false; setDirty(false); }
      setNotice(revision === revisionRef.current ? "Project file downloaded with your photos. Your local recovery draft stays in this browser." : "Project file downloaded. Newer edits are not included; download again to keep them.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create the project file."); }
    finally { pendingAssetRefs.current.delete(operationId); setBusy(null); }
  };

  const openProject = async (file?: File) => {
    if (!file) return;
    if (cleanupInProgressRef.current) { setError("Wait until local image cleanup finishes before opening a project."); return; }
    if (openingProjectRef.current) { setError("Wait for the project to finish opening."); return; }
    if ((dirtyRef.current || recoveryRef.current) && !window.confirm("Open this project and replace the current collage and recovery draft? Download your current project first if you want a portable copy.")) return;
    if (file.size > MAX_PROJECT_BYTES * 1.4) { setError("This project file is too large to open. Choose a project smaller than 168 MB."); return; }
    const startRevision = revisionRef.current;
    const startGeneration = projectGenerationRef.current;
    openingProjectRef.current = true;
    setBusy("Opening project...");
    setError(null);
    try {
      const raw: unknown = JSON.parse(await file.text());
      if (!validateProject(raw)) throw new Error("This project is damaged or uses an unsupported version. Open a valid Collage Maker project file.");
      const referencedIds = new Set(projectAssetIds(raw.composition));
      const projectIds = new Set(raw.assets.map((asset) => asset.id));
      if (referencedIds.size !== projectIds.size || [...referencedIds].some((id) => !projectIds.has(id))) throw new Error("This project is missing one or more photos. Open a complete project file.");
      let totalBytes = 0;
      const idMap = new Map<string, string>();
      const staged: CollageAsset[] = [];
      for (const item of raw.assets) {
        const blob = await dataUrlToBlob(item.dataUrl);
        if (blob.type.toLowerCase() !== item.mimeType.toLowerCase()) throw new Error("A project image has an invalid file type. Open a complete project file.");
        if (blob.size > MAX_UPLOAD_BYTES) throw new Error("A project image exceeds the 40 MB image limit.");
        totalBytes += blob.size;
        if (totalBytes > MAX_PROJECT_BYTES) throw new Error("The project contains more than 120 MB of source images.");
        const dimensions = await readImage(blob);
        if (dimensions.width > MAX_SOURCE_DIMENSION || dimensions.height > MAX_SOURCE_DIMENSION || dimensions.width * dimensions.height > MAX_SOURCE_PIXELS) throw new Error("A project image has dimensions this browser cannot safely open.");
        const id = createAssetId();
        idMap.set(item.id, id);
        staged.push({ id, name: item.name, mimeType: item.mimeType, width: dimensions.width, height: dimensions.height, updatedAt: Date.now(), blob });
      }
      const remap = (id: string | null) => id ? idMap.get(id) ?? null : null;
      const restored = { ...raw.composition, photoIds: photoIdsFor(raw.composition).map((id) => idMap.get(id)!), background: { ...raw.composition.background, imageId: remap(raw.composition.background.imageId) }, cells: raw.composition.cells.map((cell) => ({ ...cell, assetId: remap(cell.assetId) })) };
      if ((revisionRef.current !== startRevision || projectGenerationRef.current !== startGeneration) && !window.confirm("The collage changed while the project was opening. Replace the newer changes?")) return;
      const acceptedRevision = revisionRef.current;
      const acceptedGeneration = projectGenerationRef.current;
      let storageFailed = false;
      for (const asset of staged) {
        volatileAssetsRef.current.set(asset.id, asset);
        try { await collageStorage.saveAsset(asset); } catch { storageFailed = true; }
      }
      if ((revisionRef.current !== acceptedRevision || projectGenerationRef.current !== acceptedGeneration) && !window.confirm("The collage changed while photos were being saved. Replace the newer changes?")) return;
      projectGenerationRef.current += 1;
      recoveryRef.current = null;
      setRecovery(null);
      setCurrent(restored, false);
      dirtyRef.current = false;
      setDirty(false);
      pastRef.current = [];
      futureRef.current = [];
      endEdit();
      updateHistoryButtons();
      setSelectedId(restored.cells[0]?.id ?? null);
      setPanel("layout");
      setAssetRevision((value) => value + 1);
      if (storageFailed) setNotice("Project opened for this session. Local storage failed; download a project file to keep your work.");
    } catch (cause) { setError(cause instanceof SyntaxError ? "This project file is not valid. Choose a Collage Maker project file." : cause instanceof Error ? cause.message : "Could not open this project file."); }
    finally { openingProjectRef.current = false; setBusy(null); }
  };

  const exportImage = async (format: "png" | "jpeg") => {
    setBusy("Preparing export…");
    setError(null);
    const current = compositionRef.current;
    const operationId = Symbol("image export");
    pendingAssetRefs.current.set(operationId, projectAssetIds(current));
    try {
      if (current.canvas.width > MAX_CANVAS_DIMENSION || current.canvas.height > MAX_CANVAS_DIMENSION || current.canvas.width * current.canvas.height > MAX_CANVAS_PIXELS) throw new Error("The export dimensions are too large. Choose a smaller canvas size.");
      const exportImages = new Map(images);
      const requiredIds = [...new Set([current.background.imageId, ...current.cells.map((cell) => cell.assetId)].filter((id): id is string => Boolean(id)))];
      for (const id of requiredIds) {
        if (exportImages.has(id)) continue;
        const asset = volatileAssetsRef.current.get(id) ?? await collageStorage.getAsset(id);
        if (!asset) throw new Error("An image used in this collage is missing. Replace it before exporting.");
        exportImages.set(id, await loadImage(asset.blob));
      }
      const canvas = document.createElement("canvas");
      renderComposition(canvas, current, exportImages, null, false, format === "jpeg" ? "#ffffff" : undefined);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("The image could not be exported. Try a smaller canvas size.")), format === "png" ? "image/png" : "image/jpeg", 0.92));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `collage-${current.canvas.width}x${current.canvas.height}.${format === "jpeg" ? "jpg" : "png"}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not export this collage."); }
    finally { pendingAssetRefs.current.delete(operationId); setBusy(null); }
  };

  const canvasPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * compositionRef.current.canvas.width, y: ((event.clientY - rect.top) / rect.height) * compositionRef.current.canvas.height };
  };

  const pointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (preview) return;
    const point = canvasPoint(event);
    const current = compositionRef.current;
    const selected = current.cells.find((cell) => cell.id === selectedIdRef.current);
    const scale = current.canvas.width / (event.currentTarget.getBoundingClientRect().width || current.canvas.width);
    const handle = selected && !cropMode && !swapFrom ? resizeHandle(selected) : null;
    const resizing = Boolean(handle && Math.hypot(point.x - handle.x, point.y - handle.y) <= 14 * scale);
    const target = resizing ? selected : [...current.cells].reverse().find((cell) => hitTestCell(cell, point.x, point.y).inside);
    if (swapFrom) {
      if (target && target.id !== swapFrom) { swapCells(swapFrom, target.id); setSelectedId(target.id); setSwapFrom(null); }
      else if (target?.id === swapFrom) { setSwapFrom(null); setNotice("Swap cancelled."); }
      return;
    }
    if (!target) { setSelectedId(null); return; }
    setSelectedId(target.id);
    setPanel("cell");
    dragRef.current = { pointerId: event.pointerId, cellId: target.id, startX: point.x, startY: point.y, initial: target, mode: cropMode && target.assetId ? "crop" : resizing ? "resize" : "move", started: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const pointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = canvasPoint(event);
    const dx = point.x - drag.startX;
    const dy = point.y - drag.startY;
    if (!drag.started) {
      if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
      beginEdit();
      drag.started = true;
    }
    const current = compositionRef.current;
    const scale = current.canvas.width / (event.currentTarget.getBoundingClientRect().width || current.canvas.width);
    if (drag.mode === "crop") {
      const delta = rotatePoint({ x: dx, y: dy }, -drag.initial.rotation);
      setGuides({});
      edit((value) => ({ ...value, cells: value.cells.map((cell) => cell.id !== drag.cellId ? cell : { ...cell, cropX: Math.max(-300, Math.min(300, drag.initial.cropX + delta.x / Math.max(1, drag.initial.width) * 100)), cropY: Math.max(-300, Math.min(300, drag.initial.cropY + delta.y / Math.max(1, drag.initial.height) * 100)) }) }));
      return;
    }
    const result = drag.mode === "resize"
      ? resizeCell(drag.initial, dx, dy, current, 7 * scale, snapEnabled && !event.altKey, lockAspect || event.shiftKey)
      : moveCell(drag.initial, dx, dy, current, 7 * scale, snapEnabled && !event.altKey);
    setGuides(result.guides);
    const { x, y, width, height } = result.cell;
    edit((value) => ({ ...value, cells: value.cells.map((cell) => cell.id !== drag.cellId ? cell : { ...cell, x, y, width, height }) }));
  };

  const pointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    if (dragRef.current.started) endEdit();
    dragRef.current = null;
    setGuides({});
  };

  const doubleClickCanvas = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (preview || swapFrom) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const current = compositionRef.current;
    const x = (event.clientX - rect.left) / rect.width * current.canvas.width;
    const y = (event.clientY - rect.top) / rect.height * current.canvas.height;
    const cell = [...current.cells].reverse().find((item) => hitTestCell(item, x, y).inside);
    if (!cell?.assetId) return;
    setSelectedId(cell.id);
    setPanel("cell");
    setCropMode(true);
    setNotice("Crop mode. Drag the photo within its cell or use the crop controls.");
  };

  const placePhoto = (photoId: string, cellId: string) => {
    const current = compositionRef.current;
    const cell = current.cells.find((item) => item.id === cellId);
    if (!cell || !photoIdsFor(current).includes(photoId) || cell.assetId === photoId) return;
    if (cell.assetId && !window.confirm("Replace the photo in this cell? The existing photo will stay in the photo library.")) return;
    oneEdit((value) => ({ ...value, cells: value.cells.map((item) => item.id === cellId ? { ...item, assetId: photoId, cropZoom: 1, cropX: 0, cropY: 0, fit: "cover" } : item) }));
    setSelectedId(cellId);
    setNotice(`Photo placed in cell ${current.cells.findIndex((item) => item.id === cellId) + 1}.`);
  };

  const swapCells = (firstId: string, secondId: string) => {
    const current = compositionRef.current;
    const first = current.cells.find((cell) => cell.id === firstId);
    const second = current.cells.find((cell) => cell.id === secondId);
    if (!first || !second || firstId === secondId) return;
    const imageSettings = (cell: CollageCell) => ({ assetId: cell.assetId, cropZoom: cell.cropZoom, cropX: cell.cropX, cropY: cell.cropY, fit: cell.fit });
    oneEdit((value) => ({ ...value, cells: value.cells.map((cell) => cell.id === firstId ? { ...cell, ...imageSettings(second) } : cell.id === secondId ? { ...cell, ...imageSettings(first) } : cell) }));
    setNotice(`Swapped photos in cells ${current.cells.indexOf(first) + 1} and ${current.cells.indexOf(second) + 1}.`);
  };

  const removeCellImage = (cellId: string) => {
    const index = compositionRef.current.cells.findIndex((cell) => cell.id === cellId);
    if (index < 0 || !compositionRef.current.cells[index].assetId) return;
    oneEdit((value) => ({ ...value, photoIds: photoIdsFor(value), cells: value.cells.map((cell) => cell.id === cellId ? { ...cell, assetId: null } : cell) }));
    setNotice(`Removed the image from cell ${index + 1}. It remains in Photos.`);
  };

  const deletePhoto = (photoId: string) => {
    const current = compositionRef.current;
    if (!photoIdsFor(current).includes(photoId)) return;
    const count = current.cells.filter((cell) => cell.assetId === photoId).length;
    const background = current.background.imageId === photoId;
    if (!window.confirm(count || background ? `Delete this photo from the project? It will be removed from ${count} cell(s)${background ? " and the background" : ""}. You can undo this.` : "Delete this photo from the project? You can undo this.")) return;
    oneEdit((value) => ({ ...value, photoIds: photoIdsFor(value).filter((id) => id !== photoId), cells: value.cells.map((cell) => cell.assetId === photoId ? { ...cell, assetId: null } : cell), background: value.background.imageId === photoId ? { ...value.background, imageId: null, type: "solid" } : value.background }));
    setNotice("Photo deleted from the project. You can undo this.");
    window.requestAnimationFrame(() => document.getElementById("collage-photos-heading")?.focus());
  };

  const reorderPhoto = (photoId: string, targetId: string) => {
    const ids = photoIdsFor(compositionRef.current);
    const from = ids.indexOf(photoId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(from, 1);
    ids.splice(to, 0, photoId);
    oneEdit((value) => ({ ...value, photoIds: ids }));
    setNotice(`Photo moved to position ${to + 1} of ${ids.length}.`);
  };

  const dropFiles = (event: React.DragEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const point = { x: ((event.clientX - event.currentTarget.getBoundingClientRect().left) / event.currentTarget.getBoundingClientRect().width) * compositionRef.current.canvas.width, y: ((event.clientY - event.currentTarget.getBoundingClientRect().top) / event.currentTarget.getBoundingClientRect().height) * compositionRef.current.canvas.height };
    const hit = [...compositionRef.current.cells].reverse().find((cell) => hitTestCell(cell, point.x, point.y).inside);
    const photoId = event.dataTransfer.getData(PHOTO_DRAG);
    const cellId = event.dataTransfer.getData(CELL_DRAG);
    if (photoId || cellId) {
      if (hit) { if (photoId) placePhoto(photoId, hit.id); else swapCells(cellId, hit.id); }
      else setNotice("Drop onto a cell to place or swap a photo.");
      return;
    }
    void addImages(event.dataTransfer.files, undefined, hit && !hit.assetId ? hit.id : undefined);
  };

  const addGridRow = () => {
    const current = compositionRef.current;
    if (current.cells.length >= MAX_CELLS) { setError(`A collage can contain up to ${MAX_CELLS} cells.`); return; }
    const rows = current.layout.type === "grid" && current.layout.rows < 6 ? current.layout.rows + 1 : current.layout.rows;
    const columns = rows === current.layout.rows && current.layout.columns < 6 ? current.layout.columns + 1 : current.layout.columns;
    setGridSize(rows, columns);
  };

  const selectedIndex = selectedId ? composition.cells.findIndex((cell) => cell.id === selectedId) : -1;
  const changeLayer = (direction: -1 | 1) => {
    if (!selectedId) return;
    oneEdit((current) => {
      const cells = [...current.cells];
      const index = cells.findIndex((cell) => cell.id === selectedId);
      const nextIndex = Math.max(0, Math.min(cells.length - 1, index + direction));
      if (index < 0 || nextIndex === index) return current;
      [cells[index], cells[nextIndex]] = [cells[nextIndex], cells[index]];
      return { ...current, cells };
    });
  };

  const resetCollage = () => {
    if (!window.confirm("Reset the collage and remove all placed images? You can undo this.")) return;
    projectGenerationRef.current += 1;
    oneEdit((current) => ({ ...createDefaultComposition(), photoIds: photoIdsFor(current) }));
    setSelectedId(compositionRef.current.cells[0]?.id ?? null);
    setPanel("layout");
  };

  const chooseCanvasSize = (width: number, height: number) => {
    if (width < 200 || height < 200 || width > MAX_CANVAS_DIMENSION || height > MAX_CANVAS_DIMENSION || width * height > MAX_CANVAS_PIXELS) { setError("Canvas dimensions must be at least 200 px, no more than 4,096 px per side, and no more than 16 megapixels."); return false; }
    oneEdit((current) => {
      const canvas = { ...current.canvas, width, height };
      const next = { ...current, canvas };
      const cells = layoutCells(next, layoutMode);
      return { ...next, cells };
    });
    setError(null);
    return true;
  };

  const restoreRecovery = async () => {
    const draft = recoveryRef.current;
    if (!draft) return;
    if (dirtyRef.current && !window.confirm("Restore the local draft and replace the current collage? You can undo the restore.")) return;
    const revision = revisionRef.current;
    const operationId = Symbol("recovery");
    pendingAssetRefs.current.set(operationId, projectAssetIds(draft.composition));
    setBusy("Checking recovery draft...");
    setError(null);
    try {
      for (const id of projectAssetIds(draft.composition)) {
        const asset = await collageStorage.getAsset(id);
        if (!asset?.blob) throw new Error("A photo in the recovery draft is missing. Open a project file containing it; your current collage is unchanged.");
        await readImage(asset.blob);
      }
      if (recoveryRef.current !== draft) return;
      if (revision !== revisionRef.current && !window.confirm("The collage changed while the draft was loading. Restore the draft and replace those changes? You can undo this.")) return;
      projectGenerationRef.current += 1;
      oneEdit(() => ({ ...draft.composition, photoIds: photoIdsFor(draft.composition) }));
      setSelectedId(draft.composition.cells[0]?.id ?? null);
      recoveryRef.current = null;
      setRecovery(null);
      setPanel("layout");
      setAssetRevision((value) => value + 1);
      setNotice("Recovery draft restored. Save a project file for a portable copy.");
    } catch (cause) { setError(cause instanceof Error ? `Could not restore the draft: ${cause.message}` : "Could not restore the draft. Your current collage is unchanged."); }
    finally { pendingAssetRefs.current.delete(operationId); setBusy(null); }
  };

  const discardRecovery = async () => {
    if (recoveryBlockedRef.current && !window.confirm("Delete the unreadable local recovery draft? This cannot be undone. Your current collage will stay open.")) return;
    setBusy("Discarding local draft...");
    try {
      await saveQueueRef.current;
      await withDraftLock(() => collageStorage.clearDraft());
      recoveryRef.current = null;
      recoveryBlockedRef.current = false;
      setRecovery(null);
      setRecoveryBlocked(false);
      setSaveRetry((value) => value + 1);
      setNotice("Local recovery draft discarded. Your current collage is still open.");
    } catch (cause) { setError(localSaveError(cause)); }
    finally { setBusy(null); }
  };

  const retryLocalSave = async () => {
    if (!recoveryBlockedRef.current) { setSaveRetry((value) => value + 1); return; }
    try {
      const draft = await collageStorage.getDraft();
      recoveryBlockedRef.current = false;
      setRecoveryBlocked(false);
      if (draft) { recoveryRef.current = draft; setRecovery(draft); setLocalSaveStatus("recovery"); }
      else setSaveRetry((value) => value + 1);
      setError(null);
    } catch (cause) { setError(localSaveError(cause)); }
  };

  const cleanupLocalImages = async () => {
    if (!cleanupAvailable || !navigator.locks || busy || addingImagesRef.current || addingBackgroundRef.current || openingProjectRef.current || cleanupInProgressRef.current) return;
    cleanupInProgressRef.current = true;
    setBusy("Cleaning local images...");
    try {
      await saveQueueRef.current;
      await navigator.locks.request("collage-maker-startup", async () => {
        const locks = await navigator.locks.query();
        if ((locks.held ?? []).some((lock) => lock.name.startsWith("collage-maker-session:") && lock.name !== sessionLockNameRef.current)) throw new Error("Close other Collage Maker tabs before cleaning local images.");
        const keep = new Set(projectAssetIds(compositionRef.current));
        for (const entry of [...pastRef.current, ...futureRef.current]) projectAssetIds(entry.composition).forEach((id) => keep.add(id));
        if (recoveryRef.current) projectAssetIds(recoveryRef.current.composition).forEach((id) => keep.add(id));
        for (const ids of pendingAssetRefs.current.values()) ids.forEach((id) => keep.add(id));
        const count = await collageStorage.cleanupUnused([...keep]);
        setNotice(`Removed ${count} unused local image(s). Recent images and any used by the draft or undo history were kept.`);
      });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not clean local images. Your collage is unchanged."); }
    finally { cleanupInProgressRef.current = false; setBusy(null); }
  };

  const renderLayoutControls = () => (
    <div className="space-y-6 p-4 sm:p-5">
      <div><h2 className="text-sm font-semibold">Layout</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Choose how changes affect your existing cells.</p></div>
      <fieldset className="space-y-2 rounded-[var(--radius-control)] border border-border p-3"><legend className="px-1 text-xs font-medium">When changing the layout</legend>
        <label className="flex items-start gap-2 text-xs"><input type="radio" name="layout-mode" checked={layoutMode === "keep"} onChange={() => setLayoutMode("keep")} /><span><strong>Keep custom positions</strong><span className="mt-1 block text-muted-foreground">Existing cells stay where they are. Spacing, padding and templates apply when you reflow. New cells may overlap.</span></span></label>
        <label className="flex items-start gap-2 text-xs"><input type="radio" name="layout-mode" checked={layoutMode === "reflow"} onChange={() => setLayoutMode("reflow")} /><span><strong>Reflow layout</strong><span className="mt-1 block text-muted-foreground">Changes reposition and resize cells, replacing custom geometry. You can undo each change.</span></span></label>
        <Button variant="outline" size="sm" className="w-full" onClick={() => { if (window.confirm("Reflow the current layout? This replaces custom cell positions and sizes. You can undo it.")) changeLayout(compositionRef.current, "reflow"); }}>Reflow now</Button>
      </fieldset>
      <TemplateGallery composition={composition} assets={libraryAssets} onApply={applyTemplate} />
      <Button variant="outline" size="sm" className="w-full" disabled={composition.cells.filter((cell) => cell.assetId).length < 2} onClick={shufflePhotos}>Shuffle photos</Button>
      <div className="grid grid-cols-2 gap-2">
        <Button variant={composition.layout.type === "grid" ? "secondary" : "outline"} className="h-auto flex-col gap-1 py-3" onClick={() => setLayoutType("grid")}><Grid2X2 className="size-4" /><span className="text-xs">Grid</span></Button>
        <Button variant={composition.layout.type === "diagonal" ? "secondary" : "outline"} className="h-auto flex-col gap-1 py-3" onClick={() => setLayoutType("diagonal")}><span className="text-lg leading-none">▨</span><span className="text-xs">Diagonal tiles</span></Button>
      </div>
      {composition.layout.type === "grid" ? <>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Rows" value={composition.layout.rows} min={1} max={6} onChange={(rows) => setGridSize(rows, composition.layout.columns)} />
          <NumberField label="Columns" value={composition.layout.columns} min={1} max={6} onChange={(columns) => setGridSize(composition.layout.rows, columns)} />
        </div>
        <div className="space-y-2"><span className="text-xs font-medium">Quick layouts</span><div className="grid grid-cols-4 gap-1.5">{[[2, 2], [2, 3], [2, 4], [3, 3], [3, 2], [3, 4], [4, 2], [4, 3]].map(([rows, columns]) => <Button key={`${rows}x${columns}`} size="sm" variant={composition.layout.rows === rows && composition.layout.columns === columns ? "secondary" : "outline"} className="px-1 text-xs" onClick={() => setGridSize(rows, columns)}>{rows} × {columns}</Button>)}</div></div>
      </> : composition.layout.type === "diagonal" ? <div className="rounded-[var(--radius-control)] bg-muted/60 p-3 text-xs leading-5 text-muted-foreground">A repeating tile pattern. Drag any tile to make a custom arrangement.</div> : <p className="text-xs text-muted-foreground">The selected template sets the cell count and arrangement when reflowed.</p>}
      {composition.layout.type === "grid" && <Button variant="outline" size="sm" className="w-full" onClick={addGridRow} disabled={composition.cells.length >= MAX_CELLS}>{composition.layout.rows < 6 ? "Add row" : "Add column"}</Button>}
      <RangeField label="Cell spacing" value={composition.layout.gap} min={0} max={120} format={(value) => `${Math.round(value)} px`} onChange={(gap) => patchLayout({ gap })} onStart={beginEdit} onEnd={endEdit} />
      <RangeField label="Outer padding" value={composition.layout.padding} min={0} max={300} format={(value) => `${Math.round(value)} px`} onChange={(padding) => patchLayout({ padding })} onStart={beginEdit} onEnd={endEdit} />
      <div className="space-y-2"><span className="text-xs font-medium">Canvas size</span><div className="grid grid-cols-2 gap-2">{canvasPresets.map((preset) => <Button key={preset.name} size="sm" variant={composition.canvas.width === preset.width && composition.canvas.height === preset.height ? "secondary" : "outline"} className="justify-between" onClick={() => chooseCanvasSize(preset.width, preset.height)}><span>{preset.name}</span><span className="text-[10px] text-muted-foreground">{preset.width}×{preset.height}</span></Button>)}</div></div>
      <div className="grid grid-cols-2 gap-3"><CanvasDimensionField label="Width" value={composition.canvas.width} onCommit={(width) => chooseCanvasSize(width, composition.canvas.height)} /><CanvasDimensionField label="Height" value={composition.canvas.height} onCommit={(height) => chooseCanvasSize(composition.canvas.width, height)} /></div>
      <RangeField label="Canvas corner radius" value={composition.canvas.radius} min={0} max={120} format={(value) => `${Math.round(value)} px`} onChange={(radius) => edit((current) => ({ ...current, canvas: { ...current.canvas, radius } }))} onStart={beginEdit} onEnd={endEdit} />
      <div className="space-y-2"><Button variant="outline" className="w-full" onClick={() => fileImagesRef.current?.click()}><ImagePlus /> Add images</Button><p className="text-center text-[11px] text-muted-foreground">{composition.cells.filter((cell) => cell.assetId).length} of {composition.cells.length} cells filled</p></div>
      <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground" onClick={resetCollage}><RotateCcw /> Reset collage</Button>
      <div className="space-y-2 border-t border-border pt-4"><Button variant="outline" size="sm" className="w-full" disabled={!cleanupAvailable || Boolean(busy)} onClick={() => void cleanupLocalImages()}>Clean up unused local images</Button><p className="text-xs text-muted-foreground">{cleanupAvailable ? "Keeps photos in the draft, library, and undo history. Close other Collage Maker tabs first." : "Cleanup is unavailable in this browser; your local images are kept."}</p></div>
    </div>
  );

  const renderCellControls = () => (
    <div className="space-y-6 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3"><div><h2 id="collage-cell-heading" tabIndex={-1} className="text-sm font-semibold">Selected cell</h2><p className="mt-1 text-xs text-muted-foreground">{selectedCell ? `Cell ${selectedIndex + 1} of ${composition.cells.length}` : "Choose a cell on the canvas."}</p></div>{selectedCell && <div className="flex gap-1"><Button size="icon-sm" variant="ghost" aria-label="Move cell backward" title="Move cell backward" disabled={selectedIndex <= 0} onClick={() => changeLayer(-1)}><ChevronDown /></Button><Button size="icon-sm" variant="ghost" aria-label="Move cell forward" title="Move cell forward" disabled={selectedIndex >= composition.cells.length - 1} onClick={() => changeLayer(1)}><ChevronUp /></Button></div>}</div>
      {!selectedCell ? <p className="rounded-[var(--radius-control)] bg-muted/60 p-3 text-xs text-muted-foreground">Click a cell to edit it, or add a new image to get started.</p> : <>
        <div className="space-y-2"><Button variant="outline" className="w-full" onClick={() => { imageTargetRef.current = { id: selectedCell.id, assetId: selectedCell.assetId }; fileCellImageRef.current?.click(); }}><ImagePlus /> {selectedCell.assetId ? "Replace image" : "Add image to cell"}</Button>{selectedCell.assetId && <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => removeCellImage(selectedCell.id)}><Trash2 /> Remove image</Button>}</div>
        <div className="grid grid-cols-2 gap-3"><Field label="Cell shape"><select value={selectedCell.shape} onChange={(event) => patchCell({ shape: event.target.value as CollageCell["shape"] })} className="h-10 w-full rounded-[var(--radius-control)] border border-input bg-background px-2 text-sm"><option value="rectangle">Rectangle</option><option value="rounded">Rounded</option><option value="circle">Circle</option><option value="diamond">Diamond</option></select></Field><Field label="Image fit"><select value={selectedCell.fit} onChange={(event) => patchCell({ fit: event.target.value as CollageCell["fit"] })} className="h-10 w-full rounded-[var(--radius-control)] border border-input bg-background px-2 text-sm"><option value="cover">Fill frame</option><option value="contain">Fit image</option></select></Field></div>
        {selectedCell.shape === "rounded" && <RangeField label="Corner radius" value={selectedCell.cornerRadius} min={0} max={Math.min(200, selectedCell.width / 2, selectedCell.height / 2)} format={(value) => `${Math.round(value)} px`} onChange={(cornerRadius) => patchCell({ cornerRadius })} onStart={beginEdit} onEnd={endEdit} />}
        {selectedCell.assetId && <><div className="flex items-center justify-between rounded-[var(--radius-control)] bg-muted/60 px-3 py-2.5"><div><span className="text-xs font-medium">Crop image</span><p className="mt-0.5 text-[11px] text-muted-foreground">Drag the image inside its cell</p></div><Button size="sm" variant={cropMode ? "secondary" : "outline"} onClick={() => setCropMode(!cropMode)}><Crop /> {cropMode ? "Done" : "Crop"}</Button></div>
          <RangeField label="Image zoom" value={selectedCell.cropZoom * 100} min={50} max={400} format={(value) => `${Math.round(value)}%`} onChange={(value) => patchCell({ cropZoom: value / 100 })} onStart={beginEdit} onEnd={endEdit} />
          <Button size="sm" variant="outline" className="w-full" onClick={() => oneEdit((current) => ({ ...current, cells: current.cells.map((cell) => cell.id === selectedId ? { ...cell, cropZoom: 1, cropX: 0, cropY: 0 } : cell) }))}>Reset crop</Button>
          <div className="grid grid-cols-2 gap-3"><NumberField label="Crop X" value={selectedCell.cropX} min={-300} max={300} suffix="%" onChange={(cropX) => patchCell({ cropX })} /><NumberField label="Crop Y" value={selectedCell.cropY} min={-300} max={300} suffix="%" onChange={(cropY) => patchCell({ cropY })} /></div>
        </>}
        <div className="space-y-2"><span className="text-xs font-medium">Position and size</span><div className="grid grid-cols-2 gap-3"><NumberField label="X position" value={selectedCell.x} min={-MAX_CANVAS_DIMENSION} max={MAX_CANVAS_DIMENSION * 2} suffix="px" onChange={(x) => patchCell({ x })} /><NumberField label="Y position" value={selectedCell.y} min={-MAX_CANVAS_DIMENSION} max={MAX_CANVAS_DIMENSION * 2} suffix="px" onChange={(y) => patchCell({ y })} /><NumberField label="Width" value={selectedCell.width} min={32} max={MAX_CANVAS_DIMENSION * 2} suffix="px" onChange={(width) => resizeDimension("width", width)} /><NumberField label="Height" value={selectedCell.height} min={32} max={MAX_CANVAS_DIMENSION * 2} suffix="px" onChange={(height) => resizeDimension("height", height)} /></div></div>
        <div className="grid grid-cols-2 gap-3"><NumberField label="Rotation" value={selectedCell.rotation} min={-180} max={180} suffix="°" onChange={(rotation) => patchCell({ rotation })} /><RangeField label="Opacity" value={selectedCell.opacity} min={0} max={100} format={(value) => `${Math.round(value)}%`} onChange={(opacity) => patchCell({ opacity })} onStart={beginEdit} onEnd={endEdit} /></div>
        <div className="space-y-3 border-t border-border pt-4"><h3 className="text-xs font-medium">Cell border</h3><div className="grid grid-cols-2 gap-3"><NumberField label="Border width" value={selectedCell.borderWidth} min={0} max={40} suffix="px" onChange={(borderWidth) => patchCell({ borderWidth })} /><ColorField label="Border color" value={selectedCell.borderColor} onChange={(borderColor) => patchCell({ borderColor })} /></div></div>
        <p className="text-[11px] leading-5 text-muted-foreground">Drag a cell to move it or its corner handle to resize. Arrow keys nudge it; hold Shift for larger steps. Hold Alt while dragging to temporarily disable snapping.</p>
      </>}
    </div>
  );

  const renderBackgroundControls = () => (
    <div className="space-y-6 p-4 sm:p-5">
      <div><h2 className="text-sm font-semibold">Background</h2><p className="mt-1 text-xs text-muted-foreground">Set the canvas color or use an image.</p></div>
      <div className="grid grid-cols-3 gap-2">{(["solid", "gradient", "image"] as const).map((type) => <Button key={type} size="sm" variant={composition.background.type === type ? "secondary" : "outline"} onClick={() => type === "image" && !composition.background.imageId ? fileBackgroundRef.current?.click() : oneEdit((current) => ({ ...current, background: { ...current.background, type } }))}>{type === "solid" ? "Solid" : type === "gradient" ? "Gradient" : "Image"}</Button>)}</div>
      {composition.background.type === "solid" ? <ColorField label="Canvas color" value={composition.background.color} onChange={(color) => edit((current) => ({ ...current, background: { ...current.background, color } }))} onStart={beginEdit} onEnd={endEdit} /> : composition.background.type === "gradient" ? <><div className="grid grid-cols-2 gap-3"><ColorField label="Start color" value={composition.background.gradientFrom} onChange={(gradientFrom) => edit((current) => ({ ...current, background: { ...current.background, gradientFrom } }))} onStart={beginEdit} onEnd={endEdit} /><ColorField label="End color" value={composition.background.gradientTo} onChange={(gradientTo) => edit((current) => ({ ...current, background: { ...current.background, gradientTo } }))} onStart={beginEdit} onEnd={endEdit} /></div><RangeField label="Gradient direction" value={composition.background.gradientAngle} min={0} max={360} format={(value) => `${Math.round(value)}°`} onChange={(gradientAngle) => edit((current) => ({ ...current, background: { ...current.background, gradientAngle } }))} onStart={beginEdit} onEnd={endEdit} /></> : <><Button variant="outline" className="w-full" onClick={() => fileBackgroundRef.current?.click()}><ImagePlus /> {composition.background.imageId ? "Replace background" : "Upload background"}</Button><Field label="Image fit"><select value={composition.background.imageFit} onChange={(event) => oneEdit((current) => ({ ...current, background: { ...current.background, imageFit: event.target.value as "cover" | "contain" } }))} className="h-10 w-full rounded-[var(--radius-control)] border border-input bg-background px-2 text-sm"><option value="cover">Fill canvas</option><option value="contain">Fit image</option></select></Field><RangeField label="Image zoom" value={composition.background.imageZoom * 100} min={50} max={300} format={(value) => `${Math.round(value)}%`} onChange={(imageZoom) => edit((current) => ({ ...current, background: { ...current.background, imageZoom: imageZoom / 100 } }))} onStart={beginEdit} onEnd={endEdit} /><div className="grid grid-cols-2 gap-3"><RangeField label="Position X" value={composition.background.imageX} min={-100} max={100} format={(value) => `${Math.round(value)}%`} onChange={(imageX) => edit((current) => ({ ...current, background: { ...current.background, imageX } }))} onStart={beginEdit} onEnd={endEdit} /><RangeField label="Position Y" value={composition.background.imageY} min={-100} max={100} format={(value) => `${Math.round(value)}%`} onChange={(imageY) => edit((current) => ({ ...current, background: { ...current.background, imageY } }))} onStart={beginEdit} onEnd={endEdit} /></div></>}
      <div className="rounded-[var(--radius-control)] bg-muted/60 p-3 text-xs leading-5 text-muted-foreground">The background shows through the gaps between image cells.</div>
    </div>
  );

  const libraryProps = {
    composition, assets: libraryAssets, selectedId,
    onAdd: () => fileImagesRef.current?.click(),
    onPlace: placePhoto, onDelete: deletePhoto, onReorder: reorderPhoto,
    onSelect: (id: string) => { setSelectedId(id); setNotice(`Selected cell ${compositionRef.current.cells.findIndex((cell) => cell.id === id) + 1}.`); },
    onEdit: () => { setPanel("cell"); window.requestAnimationFrame(() => document.getElementById("collage-cell-heading")?.focus()); },
    onRemove: removeCellImage, onSwap: swapCells,
  };

  const guardHome = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (dirtyRef.current && !window.confirm("Changes were made since the last project download. Leave the editor? Download a project file for a portable copy.")) event.preventDefault();
  };

  return <main className="min-h-screen bg-background">
    <div className="flex min-h-screen flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 px-3 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2"><Link href="/" onClick={guardHome} aria-label="Back to tools" className="rounded-[var(--radius-control)] p-2 text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><ArrowLeft className="size-4" /></Link><ToolBrandMark /><div className="min-w-0"><h1 className="truncate text-sm font-semibold">Collage Maker</h1><p className="hidden text-[11px] text-muted-foreground sm:block">{composition.canvas.width} × {composition.canvas.height} px{dirty ? " · Changes since download" : ""}</p></div></div>
        <div className="flex items-center gap-1 sm:gap-2"><Button size="icon-sm" variant="ghost" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" disabled={!canUndo || Boolean(busy)} onClick={undo}><Undo2 /></Button><Button size="icon-sm" variant="ghost" aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" disabled={!canRedo || Boolean(busy)} onClick={redo}><Redo2 /></Button><span className="mx-1 hidden h-6 w-px bg-border sm:block" /><Button size="sm" variant="outline" className="hidden sm:inline-flex" onClick={() => fileProjectRef.current?.click()}><FileUp /> Open</Button><Button size="sm" variant="outline" className="hidden sm:inline-flex" onClick={() => void downloadProject()} disabled={Boolean(busy)}><Download /> Save project</Button><Button size="icon-sm" variant="ghost" aria-label="Save project" title="Save project" className="sm:hidden" disabled={Boolean(busy)} onClick={() => void downloadProject()}><Download /></Button><Button size="sm" variant={preview ? "secondary" : "outline"} onClick={() => setPreview(!preview)}><Eye className="sm:mr-1" /><span className="hidden sm:inline">{preview ? "Edit" : "Preview"}</span></Button><div className="relative"><select aria-label="Export image" disabled={Boolean(busy)} onChange={(event) => { if (event.target.value) void exportImage(event.target.value as "png" | "jpeg"); event.currentTarget.value = ""; }} className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"><option value="">Export</option><option value="png">PNG</option><option value="jpeg">JPEG</option></select><Button size="sm" disabled={Boolean(busy)}><ArrowDownToLine className="sm:mr-1" /><span className="hidden sm:inline">Export</span><ChevronDown className="ml-1 size-3" /></Button></div><Button size="icon-sm" variant="ghost" aria-label="Open project" title="Open project" className="sm:hidden" onClick={() => fileProjectRef.current?.click()}><FileUp /></Button></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 text-xs text-muted-foreground"><span role="status">{localSaveStatus === "loading" ? "Checking local storage" : localSaveStatus === "saving" ? "Saving locally" : localSaveStatus === "saved" ? "Saved locally" : localSaveStatus === "recovery" ? "Recovery draft awaiting your choice" : "Could not save locally"}. Local recovery stays in this browser; download a project file for a portable copy.</span>{localSaveStatus === "failed" && <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void retryLocalSave()}>Retry</Button>}</div>
      {recovery && <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/20 bg-primary/5 px-4 py-2 text-xs"><span>Recovery draft from {new Date(recovery.updatedAt).toLocaleString()}. Restore it or discard it to continue saving locally.</span><div className="flex gap-2"><Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => void restoreRecovery()}>Restore draft</Button><Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => void discardRecovery()}>Discard draft</Button></div></div>}
      {recoveryBlocked && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-destructive/25 bg-destructive/5 px-4 py-2 text-xs"><span>The local draft could not be read. Retry, or discard it to start a new local draft.</span><Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void discardRecovery()}>Discard local draft</Button></div>}
      {error && <div role="alert" className="flex items-start justify-between gap-3 border-b border-destructive/25 bg-destructive/5 px-4 py-2 text-xs text-destructive"><span>{error}</span><Button size="icon-sm" variant="ghost" aria-label="Dismiss error" onClick={() => setError(null)}><X /></Button></div>}
      {notice && <div role="status" className="flex items-start justify-between gap-3 border-b border-border bg-muted/45 px-4 py-2 text-xs text-muted-foreground"><span>{notice}</span><Button size="icon-sm" variant="ghost" aria-label="Dismiss notice" onClick={() => setNotice(null)}><X /></Button></div>}
      <div className="grid flex-1 md:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-label="Collage workspace" className="flex min-h-[50vh] flex-col bg-workspace md:min-h-[calc(100vh-8rem)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-3 py-2 sm:px-5">
            <div className="flex flex-wrap items-center gap-1"><Button size="sm" variant={!cropMode && !swapFrom ? "secondary" : "ghost"} onClick={() => { setCropMode(false); setSwapFrom(null); }} disabled={preview}><Move className="mr-1 size-3.5" /> Arrange</Button><Button size="sm" variant={cropMode ? "secondary" : "ghost"} onClick={() => { setCropMode(!cropMode); setSwapFrom(null); }} disabled={preview || (!cropMode && !selectedCell?.assetId)}><Crop className="mr-1 size-3.5" /> {cropMode ? "Done cropping" : "Crop"}</Button><Button size="sm" variant={swapFrom ? "secondary" : "ghost"} onClick={() => { if (swapFrom) { setSwapFrom(null); setNotice("Swap cancelled."); } else if (selectedId) { setSwapFrom(selectedId); setCropMode(false); setNotice("Choose another cell on the canvas to swap photos. You can also use Cells to swap without dragging."); } }} disabled={preview || (!swapFrom && !selectedCell)}><span>{swapFrom ? "Cancel swap" : "Swap photos"}</span></Button></div>
            <Button size="sm" variant="outline" onClick={() => fileImagesRef.current?.click()} disabled={Boolean(busy)}><Plus className="mr-1 size-3.5" /> Add photos</Button>
            <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground"><label className="flex items-center gap-1.5"><input type="checkbox" checked={snapEnabled} onChange={(event) => { setSnapEnabled(event.target.checked); setGuides({}); }} /> Snap to guides</label><label className="flex items-center gap-1.5"><input type="checkbox" checked={lockAspect} onChange={(event) => setLockAspect(event.target.checked)} /> Lock proportions</label><span>{swapFrom ? "Choose another cell to swap" : cropMode ? "Drag photo to crop; press Escape to finish" : "Drag to arrange; hold Shift to lock proportions while resizing"}</span></div>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-auto p-4 sm:p-8"><div className="relative max-w-full overflow-hidden rounded-md shadow-[var(--shadow-card)] ring-1 ring-black/10 dark:ring-white/10" style={{ aspectRatio: `${composition.canvas.width} / ${composition.canvas.height}`, width: `min(100%, 980px, ${availableCanvasHeight * composition.canvas.width / composition.canvas.height}px)` }}><canvas ref={canvasRef} aria-label="Collage canvas. Click a cell to select it. Drag to move or drag the corner handle to resize. Double-click an image to crop. Use Cells for keyboard controls." tabIndex={0} onPointerDown={(event) => { event.currentTarget.focus(); pointerDown(event); }} onPointerMove={pointerMove} onDoubleClick={doubleClickCanvas} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onDragOver={(event) => event.preventDefault()} onDrop={dropFiles} className={`absolute inset-0 h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${preview ? "cursor-default" : cropMode ? "cursor-move" : "cursor-grab active:cursor-grabbing"}`} /></div></div>
          <div className="flex min-h-10 items-center justify-between border-t border-border/70 px-3 text-[11px] text-muted-foreground sm:px-5"><span>{composition.cells.filter((cell) => cell.assetId).length} images · {composition.cells.length} cells</span><span className="hidden sm:inline">Ctrl/Cmd + Z to undo · Delete removes an image</span><Button variant="ghost" size="sm" className="h-7 px-2 text-[11px] md:hidden" onClick={() => setPreview(!preview)}>{preview ? <EyeOff /> : <Eye />}{preview ? "Edit" : "Preview"}</Button></div>
        </section>
        <section aria-label="Collage controls" className="border-t border-border bg-card md:min-h-[calc(100vh-8rem)] md:border-l md:border-t-0">
          <Tabs value={panel} onValueChange={(value) => setPanel(value as EditPanel)} className="h-full">
            <div className="sticky top-0 z-10 border-b border-border bg-card px-3 pt-3"><TabsList className="grid h-auto w-full grid-cols-3 gap-1"><TabsTrigger value="photos">Photos</TabsTrigger><TabsTrigger value="cells">Cells</TabsTrigger><TabsTrigger value="cell">Edit cell</TabsTrigger><TabsTrigger value="layout">Layout</TabsTrigger><TabsTrigger value="background">Background</TabsTrigger></TabsList></div>
            <div className="max-h-[calc(100vh-12rem)] overflow-y-auto pb-3"><TabsContent value="photos" className="m-0 outline-none"><PhotoTray {...libraryProps} /></TabsContent><TabsContent value="cells" className="m-0 outline-none"><CellList {...libraryProps} /></TabsContent><TabsContent value="layout" className="m-0 outline-none">{renderLayoutControls()}</TabsContent><TabsContent value="cell" className="m-0 outline-none">{renderCellControls()}</TabsContent><TabsContent value="background" className="m-0 outline-none">{renderBackgroundControls()}</TabsContent></div>
          </Tabs>
        </section>
      </div>
    </div>
    <input ref={fileImagesRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(event) => { if (event.target.files) void addImages(event.target.files); event.currentTarget.value = ""; }} />
    <input ref={fileCellImageRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => { const target = imageTargetRef.current; imageTargetRef.current = null; if (event.target.files && target) void addImages(event.target.files, target); event.currentTarget.value = ""; }} />
    <input ref={fileBackgroundRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => { void addBackgroundImage(event.target.files?.[0]); event.currentTarget.value = ""; }} />
    <input ref={fileProjectRef} type="file" accept=".collage,application/json" className="sr-only" onChange={(event) => { void openProject(event.target.files?.[0]); event.currentTarget.value = ""; }} />
    {busy && <div role="status" className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs shadow-[var(--shadow-popover)]"><LoaderCircle className="size-4 animate-spin" />{busy}</div>}
  </main>;
}
