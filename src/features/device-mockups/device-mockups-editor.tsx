"use client";

import "./device-mockups.css";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowLeft,
  ChevronDown,
  Download,
  FileDown,
  FileUp,
  ImagePlus,
  LoaderCircle,
  RotateCcw,
  Upload,
  Undo2,
  Redo2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEventHandler, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { ToolBrandMark } from "@/components/tool-brand-mark";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
  MAX_PROJECT_BYTES,
  MAX_SOURCE_DIMENSION,
  MAX_SOURCE_PIXELS,
  MAX_UPLOAD_BYTES,
  createDefaultComposition,
  normalizeComposition,
  validateComposition,
  validateMockupAsset,
  validateProjectFile,
  type MockupAsset,
  type MockupComposition,
  type MockupDraft,
  type MockupTemplate,
} from "./model";
import { getMockupTemplate, listMockupTemplates } from "./catalog";
import { MockupLibrary } from "./mockup-library";
import { constrainCrop, cropLimits } from "./crop";
import { CropPreview } from "./crop-preview";
import { createSampleScreenshot } from "./sample-screenshot";
import { BackgroundControls } from "./background-controls";
import { OutputControls } from "./output-controls";
import { hasTransparentBackground, outputLayout, outputSize, renderOutput } from "./output";
import { sameEmbeddedTemplate, validateEmbeddedTemplate } from "./project-template";
import { deviceMockupStorage, blobToDataUrl, createMockupAssetId, dataUrlToBlob } from "./storage";
import { loadMockupImage, screenBounds, type LoadedMockupImage, type MockupLayers } from "./render";
import { SocialTransferBanner } from "./social-transfer-banner";
import { mockupResolution } from "./resolution";

type EditorSnapshot = { composition: MockupComposition; asset: MockupAsset | null };

const MAX_HISTORY = 60;
const SUPPORTED_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];
function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function imageLabel(mimeType: string) {
  return mimeType === "image/jpeg" ? "JPEG" : mimeType === "image/webp" ? "WebP" : "PNG";
}

function saveBlob(blob: Blob, filename: string) {
  if (typeof URL.createObjectURL !== "function") throw new Error("Downloads are not supported in this browser. Try a current browser.");
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  if (!("download" in anchor)) { URL.revokeObjectURL(url); throw new Error("Downloads are not supported in this browser. Try a current browser."); }
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sameSnapshot(a: EditorSnapshot, b: EditorSnapshot) {
  if (a.asset?.id !== b.asset?.id) return false;
  return Object.keys(a.composition).every((key) =>
    a.composition[key as keyof MockupComposition] === b.composition[key as keyof MockupComposition]
  );
}

function pointInsideQuad(x: number, y: number, corners: MockupTemplate["screenCorners"]) {
  let inside = false;
  for (let index = 0, previous = corners.length - 1; index < corners.length; previous = index, index += 1) {
    const currentPoint = corners[index];
    const previousPoint = corners[previous];
    const intersects = (currentPoint.y > y) !== (previousPoint.y > y) &&
      x < ((previousPoint.x - currentPoint.x) * (y - currentPoint.y)) / (previousPoint.y - currentPoint.y) + currentPoint.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function RangeSetting({
  id,
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
  onStart,
  onEnd,
  precise = false,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
  onStart: () => void;
  onEnd: () => void;
  precise?: boolean;
}) {
  return (
    <div
      className="space-y-2.5"
      onPointerDownCapture={onStart}
      onPointerUpCapture={onEnd}
      onPointerCancelCapture={onEnd}
      onKeyDownCapture={onStart}
      onKeyUpCapture={onEnd}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onEnd();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</Label>
        <div className="flex items-center gap-2"><span className="text-xs tabular-nums text-foreground">{display}</span>{precise && <input type="number" aria-label={`${label} precise value`} className="w-16 rounded-[var(--radius-control)] border border-border bg-background px-1 py-0.5 text-right text-xs text-foreground focus-visible:outline-2 focus-visible:outline-ring" value={Number(value.toFixed(2))} min={min} max={max} step={step} disabled={max <= min} onChange={(event) => { const next = event.target.valueAsNumber; if (Number.isFinite(next)) onChange(clamp(next, min, max)); }} />}</div>
      </div>
      <Slider
        id={id}
        aria-label={label}
        value={[max <= min ? 0 : value]}
        min={max <= min ? 0 : min}
        max={max <= min ? 1 : max}
        step={step}
        disabled={max <= min}
        onValueChange={(values) => onChange(typeof values === "number" ? values : values[0] ?? value)}
        onValueCommitted={onEnd}
      />
    </div>
  );
}

export function DeviceMockupsEditor() {
  const [templates, setTemplates] = useState<MockupTemplate[]>([]);
  const [composition, setComposition] = useState<MockupComposition>(createDefaultComposition());
  const [asset, setAsset] = useState<MockupAsset | null>(null);
  const [sceneImage, setSceneImage] = useState<LoadedMockupImage | null>(null);
  const [sceneLayers, setSceneLayers] = useState<MockupLayers>({});
  const [sceneTemplateId, setSceneTemplateId] = useState<string | null>(null);
  const [sceneFailedId, setSceneFailedId] = useState<string | null>(null);
  const [screenshotImage, setScreenshotImage] = useState<LoadedMockupImage | null>(null);
  const [screenshotAssetId, setScreenshotAssetId] = useState<string | null>(null);
  const [screenshotFailedId, setScreenshotFailedId] = useState<string | null>(null);
  const [catalogReady, setCatalogReady] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [recovery, setRecovery] = useState<MockupDraft | null>(null);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState<"export" | "project" | "sample" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [historyAvailability, setHistoryAvailability] = useState({ canUndo: false, canRedo: false });
  const [previewMode, setPreviewMode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const compositionRef = useRef(composition);
  const assetRef = useRef(asset);
  const dirtyRef = useRef(false);
  const pastRef = useRef<EditorSnapshot[]>([]);
  const futureRef = useRef<EditorSnapshot[]>([]);
  const historyGroupRef = useRef<EditorSnapshot | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);

  const selectedTemplate = templates.find((template) => template.id === composition.templateId && template.version === composition.templateVersion) ?? null;
  const panLimits = selectedTemplate && asset ? cropLimits(selectedTemplate, asset, composition) : { x: 100, y: 100 };
  const dimensions = selectedTemplate ? outputSize(selectedTemplate, composition) : null;
  const resolution = selectedTemplate && asset ? mockupResolution(selectedTemplate, asset, composition) : null;


  const setSavedState = useCallback((next: MockupComposition, nextAsset: MockupAsset | null, markDirty: boolean) => {
    next = constrainCrop(normalizeComposition(next), templates.find((item) => item.id === next.templateId && item.version === next.templateVersion) ?? null, nextAsset);
    compositionRef.current = next;
    assetRef.current = nextAsset;
    dirtyRef.current = markDirty;
    setComposition(next);
    setAsset(nextAsset);
    setDirty(markDirty);
    if (markDirty) {
      setNotice(null);
      setError(null);
    }
  }, [templates]);

  const captureSnapshot = useCallback((): EditorSnapshot => ({
    composition: compositionRef.current,
    asset: assetRef.current,
  }), []);

  const pushHistory = useCallback((stack: EditorSnapshot[], snapshot: EditorSnapshot) => {
    stack.push(snapshot);
    if (stack.length > MAX_HISTORY) stack.shift();
  }, []);

  const refreshHistoryAvailability = useCallback(() => {
    setHistoryAvailability({ canUndo: pastRef.current.length > 0, canRedo: futureRef.current.length > 0 });
  }, []);

  const beginHistoryGroup = useCallback(() => {
    if (!historyGroupRef.current) historyGroupRef.current = captureSnapshot();
  }, [captureSnapshot]);

  const finishHistoryGroup = useCallback(() => {
    const start = historyGroupRef.current;
    if (!start) return;
    if (!sameSnapshot(start, captureSnapshot())) {
      pushHistory(pastRef.current, start);
      futureRef.current = [];
      refreshHistoryAvailability();
    }
    historyGroupRef.current = null;
  }, [captureSnapshot, pushHistory, refreshHistoryAvailability]);

  const applyEdit = useCallback((next: MockupComposition, nextAsset: MockupAsset | null = assetRef.current, grouped = false) => {
    next = constrainCrop(next, templates.find((item) => item.id === next.templateId && item.version === next.templateVersion) ?? null, nextAsset);
    const current = captureSnapshot();
    const nextSnapshot = { composition: next, asset: nextAsset };
    if (sameSnapshot(current, nextSnapshot)) return;
    if (historyGroupRef.current) {
      // The continuous edit will be committed as one history entry when the gesture ends.
    } else if (grouped) {
      historyGroupRef.current = current;
    } else {
      pushHistory(pastRef.current, current);
      futureRef.current = [];
      refreshHistoryAvailability();
    }
    setSavedState(next, nextAsset, true);
  }, [captureSnapshot, pushHistory, refreshHistoryAvailability, setSavedState, templates]);

  const updateComposition = useCallback((patch: Partial<MockupComposition>, grouped = false) => {
    if (!grouped) finishHistoryGroup();
    applyEdit({ ...compositionRef.current, ...patch }, assetRef.current, grouped);
  }, [applyEdit, finishHistoryGroup]);

  const resetHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    historyGroupRef.current = null;
    refreshHistoryAvailability();
  }, [refreshHistoryAvailability]);

  const restoreSnapshot = useCallback((snapshot: EditorSnapshot, markDirty = true) => {
    setSavedState(snapshot.composition, snapshot.asset, markDirty);
  }, [setSavedState]);

  const undo = useCallback(() => {
    finishHistoryGroup();
    const previous = pastRef.current.pop();
    if (!previous) return;
    pushHistory(futureRef.current, captureSnapshot());
    restoreSnapshot(previous);
    refreshHistoryAvailability();
  }, [captureSnapshot, finishHistoryGroup, pushHistory, refreshHistoryAvailability, restoreSnapshot]);

  const redo = useCallback(() => {
    finishHistoryGroup();
    const next = futureRef.current.pop();
    if (!next) return;
    pushHistory(pastRef.current, captureSnapshot());
    restoreSnapshot(next);
    refreshHistoryAvailability();
  }, [captureSnapshot, finishHistoryGroup, pushHistory, refreshHistoryAvailability, restoreSnapshot]);

  useEffect(() => {
    let active = true;
    async function loadInitialState() {
      try {
        const catalog = await listMockupTemplates();
        let draft: MockupDraft | undefined;
        try {
          draft = await deviceMockupStorage.getDraft();
        } catch {
          setNotice("Local draft recovery is unavailable in this browser. Download a project file to keep a copy.");
        }
        if (!active) return;
        setTemplates([...catalog]);
        setCatalogReady(true);
        const recoverable = Boolean(draft && validateComposition(draft.composition) && (!draft.asset || validateMockupAsset(draft.asset)) &&
          draft.composition.assetId === (draft.asset?.id ?? null));
        if (draft && recoverable) {
          setRecovery(draft);
        } else if (draft) {
          setNotice("A previous draft could not be restored. Open a downloaded project file if you have one.");
        }
        if (!recoverable && catalog[0]) {
          const initial = { ...createDefaultComposition(), templateId: catalog[0].id, templateVersion: catalog[0].version };
          compositionRef.current = initial;
          setComposition(initial);
        }
      } catch {
        if (active) setError("The mockup list could not be loaded. Refresh the page to try again.");
      } finally {
        if (active) {
          setCatalogReady(true);
          setStorageReady(true);
        }
      }
    }
    void loadInitialState();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!storageReady || !dirty) return;
    const timeout = window.setTimeout(() => {
      const draft: MockupDraft = {
        key: "active",
        composition,
        asset,
        updatedAt: Date.now(),
      };
      deviceMockupStorage.saveDraft(draft).catch(() => {
        setNotice("The recovery draft could not be saved. Download a project file to keep a copy.");
      });
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [asset, composition, dirty, storageReady]);

  useEffect(() => {
    if (!selectedTemplate) {
      setSceneImage(null);
      setSceneTemplateId(null);
      setSceneFailedId(null);
      return;
    }
    let active = true;
    setSceneImage(null);
    setSceneTemplateId(null);
    setSceneFailedId(null);
    Promise.all([
      loadMockupImage(selectedTemplate.sceneSrc),
      selectedTemplate.screenMaskSrc ? loadMockupImage(selectedTemplate.screenMaskSrc) : Promise.resolve(undefined),
      selectedTemplate.foregroundSrc ? loadMockupImage(selectedTemplate.foregroundSrc) : Promise.resolve(undefined),
    ])
      .then(([image, screenMask, foreground]) => {
        if (!active) return;
        if (image.width !== selectedTemplate.sceneWidth || image.height !== selectedTemplate.sceneHeight) throw new Error("Scene dimensions do not match the catalog.");
        if (foreground && (foreground.width !== image.width || foreground.height !== image.height)) throw new Error("Foreground dimensions must match the scene.");
        setSceneImage(image);
        setSceneLayers({ screenMask, foreground });
        setSceneTemplateId(`${selectedTemplate.id}@${selectedTemplate.version}`);
      })
      .catch(() => {
        if (!active) return;
        setSceneFailedId(selectedTemplate.id);
        setError("This mockup scene or one of its layers is unavailable. Choose another mockup or restore the missing catalog assets.");
      });
    return () => { active = false; };
  }, [selectedTemplate?.id, selectedTemplate?.version]);

  useEffect(() => {
    if (!asset) {
      setScreenshotImage(null);
      setScreenshotAssetId(null);
      setScreenshotFailedId(null);
      return;
    }
    let active = true;
    setScreenshotImage(null);
    setScreenshotAssetId(null);
    setScreenshotFailedId(null);
    const url = URL.createObjectURL(asset.blob);
    loadMockupImage(url)
      .then((image) => {
        if (!active) return;
        setScreenshotImage(image);
        setScreenshotAssetId(asset.id);
      })
      .catch(() => {
        if (!active) return;
        setScreenshotFailedId(asset.id);
        setError("The screenshot could not be opened. Try another PNG, JPEG, or WebP image.");
      });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [asset?.id]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedTemplate || !sceneImage || sceneTemplateId !== `${selectedTemplate.id}@${selectedTemplate.version}` ||
      sceneImage.width !== selectedTemplate.sceneWidth || sceneImage.height !== selectedTemplate.sceneHeight ||
      (asset && (!screenshotImage || screenshotAssetId !== asset.id))) return;
    // Coalesce rapid pointer and slider updates and render the editor at a bounded
    // resolution. Export renders independently at the requested full size.
    const frame = window.requestAnimationFrame(() => {
      try {
        const size = outputSize(selectedTemplate, composition);
        const previewScale = Math.min(1, 1100 / Math.max(size.width, size.height));
        renderOutput(canvas, selectedTemplate, sceneImage, screenshotImage, composition, sceneLayers, !previewMode, previewScale);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "The mockup preview could not be rendered. Try another scene or screenshot.");
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [asset, composition, previewMode, sceneImage, sceneLayers, sceneTemplateId, screenshotImage, screenshotAssetId, selectedTemplate]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey))) {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [redo, undo]);

  const selectTemplate = (template: MockupTemplate) => {
    finishHistoryGroup();
    const transparent = template.supportsBackground && compositionRef.current.backgroundMode === "transparent";
    updateComposition({ templateId: template.id, templateVersion: template.version, ...(transparent ? { outputFormat: "image/png" as const } : {}) });
  };

  const addImage = useCallback(async (file: File) => {
    setError(null);
    setNotice(null);
    if (!SUPPORTED_MIME_TYPES.includes(file.type)) {
      setError("Choose a PNG, JPEG, or WebP image.");
      return false;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("This image is larger than 40 MB. Choose a smaller file.");
      return false;
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const decoded = await loadMockupImage(objectUrl);
      if (decoded.width > MAX_SOURCE_DIMENSION || decoded.height > MAX_SOURCE_DIMENSION || decoded.width * decoded.height > MAX_SOURCE_PIXELS) {
        setError("This image is too large to edit. Use an image up to 16,000 pixels per side and 32 megapixels total.");
        return false;
      }
      const nextAsset: MockupAsset = {
        id: createMockupAssetId(),
        blob: file,
        name: file.name || "screenshot",
        mimeType: file.type,
        width: decoded.width,
        height: decoded.height,
        updatedAt: Date.now(),
      };
      const nextComposition = {
        ...compositionRef.current,
        assetId: nextAsset.id,
        fit: "fill" as const,
        zoom: 1,
        panX: 0,
        panY: 0,
      };
      applyEdit(nextComposition, nextAsset);
      return true;
    } catch {
      setError("This image could not be opened. Try another PNG, JPEG, or WebP file.");
      return false;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }, [applyEdit]);

  const openFilePicker = () => imageInputRef.current?.click();

  const useSample = async () => {
    setBusy("sample");
    try { await addImage(await createSampleScreenshot()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The sample image could not be created. Choose a screenshot instead."); }
    finally { setBusy(null); }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDraggingFile(false);
    const file = [...event.dataTransfer.files].find((candidate) => SUPPORTED_MIME_TYPES.includes(candidate.type));
    if (file) void addImage(file);
    else setError("Drop a PNG, JPEG, or WebP screenshot here.");
  };

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      const file = [...(event.clipboardData?.files ?? [])].find((candidate) => SUPPORTED_MIME_TYPES.includes(candidate.type));
      if (!file) return;
      event.preventDefault();
      void addImage(file);
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [addImage]);

  const removeImage = () => {
    const next = { ...compositionRef.current, assetId: null, zoom: 1, panX: 0, panY: 0 };
    applyEdit(next, null);
  };

  const restoreDraft = () => {
    if (!recovery) return;
    const template = recovery.composition.templateId ? templates.find((item) => item.id === recovery.composition.templateId && item.version === recovery.composition.templateVersion) : null;
    if (!template || template.version !== recovery.composition.templateVersion) {
      setNotice("That draft uses an unavailable mockup version. Restore that catalog version and its assets, or open another project.");
      setRecovery(null);
      return;
    }
    resetHistory();
    setSavedState(recovery.composition, recovery.asset, false);
    setRecovery(null);
    setNotice("Draft restored from this browser.");
  };

  const discardDraft = () => {
    setRecovery(null);
    deviceMockupStorage.clearDraft().catch(() => setNotice("The old recovery draft could not be cleared."));
    const first = templates[0];
    const initial = createDefaultComposition();
    if (first) {
      initial.templateId = first.id;
      initial.templateVersion = first.version;
    }
    resetHistory();
    setSavedState(initial, null, false);
  };

  const saveProject = async () => {
    setProjectMenuOpen(false);
    setBusy("project");
    setError(null);
    try {
      const currentAsset = assetRef.current;
      const embeddedTemplate = selectedTemplate?.id.startsWith("custom-") ? selectedTemplate : undefined;
      if (embeddedTemplate && !validateEmbeddedTemplate(embeddedTemplate)) throw new Error("This custom mockup cannot be included in the project. Recreate it or use a bundled mockup.");
      if ((embeddedTemplate?.sceneSrc.length ?? 0) * 2 + (currentAsset ? Math.ceil(currentAsset.blob.size / 3) * 4 : 0) > MAX_PROJECT_BYTES - 10000) throw new Error("This project is too large to save. Use a smaller screenshot or custom scene.");
      const project = {
        kind: "device-mockup-project" as const,
        version: 1 as const,
        createdAt: new Date().toISOString(),
        composition: compositionRef.current,
        ...(embeddedTemplate ? { embeddedTemplate } : {}),
        asset: currentAsset ? {
          id: currentAsset.id,
          name: currentAsset.name,
          mimeType: currentAsset.mimeType,
          width: currentAsset.width,
          height: currentAsset.height,
          updatedAt: currentAsset.updatedAt,
          dataUrl: await blobToDataUrl(currentAsset.blob),
        } : null,
      };
      const blob = new Blob([JSON.stringify(project)], { type: "application/json" });
      if (blob.size > MAX_PROJECT_BYTES) throw new Error("This project is larger than 80 MB and cannot be downloaded.");
      const date = new Date().toISOString().slice(0, 10);
      saveBlob(blob, `device-mockup-${date}.devicemockup`);
      // Browsers do not report whether a download was actually saved. Keep the
      // recovery draft and dirty state until the user starts fresh or opens a project.
      setNotice("Project download started. Check your browser’s downloads.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The project could not be downloaded.");
    } finally {
      setBusy(null);
    }
  };

  const openProject = async (file: File) => {
    setError(null);
    setNotice(null);
    if (dirtyRef.current && !window.confirm("Replace the current mockup? Unsaved changes will be lost.")) return;
    if (file.size > MAX_PROJECT_BYTES) {
      setError("This project is larger than 80 MB.");
      return;
    }
    setBusy("project");
    try {
      const raw: unknown = JSON.parse(await file.text());
      if (!validateProjectFile(raw)) throw new Error("This is not a valid Device Mockups project file.");
      const embedded = raw.embeddedTemplate;
      if (embedded && (!validateEmbeddedTemplate(embedded) || embedded.id !== raw.composition.templateId || embedded.version !== raw.composition.templateVersion)) throw new Error("The custom mockup embedded in this project is invalid.");
      const template = raw.composition.templateId ? await getMockupTemplate(raw.composition.templateId, raw.composition.templateVersion ?? undefined) : null;
      if (template && embedded && !sameEmbeddedTemplate(template, embedded)) throw new Error("A different custom mockup with this ID already exists. Remove the conflicting mockup or open the project on another device.");
      if (!template && !embedded) {
        throw new Error("This project uses a mockup version that is unavailable. Restore that version of the catalog and its assets, then reopen the project.");
      }
      let restoredAsset: MockupAsset | null = null;
      if (raw.asset) {
        const blob = await dataUrlToBlob(raw.asset.dataUrl);
        if (blob.size > MAX_UPLOAD_BYTES || blob.type !== raw.asset.mimeType) throw new Error("The project contains an unsupported or oversized screenshot.");
        const url = URL.createObjectURL(blob);
        try {
          const image = await loadMockupImage(url);
          if (image.width !== raw.asset.width || image.height !== raw.asset.height) throw new Error("The project screenshot dimensions do not match its metadata.");
        } finally {
          URL.revokeObjectURL(url);
        }
        restoredAsset = {
          id: raw.asset.id,
          name: raw.asset.name,
          mimeType: raw.asset.mimeType,
          width: raw.asset.width,
          height: raw.asset.height,
          updatedAt: raw.asset.updatedAt,
          blob,
        };
      }
      if (embedded && !template) {
        const blob = await dataUrlToBlob(embedded.sceneSrc);
        if (blob.size > MAX_UPLOAD_BYTES) throw new Error("The embedded custom scene is too large. Use a scene under 40 MB.");
        const scene = await loadMockupImage(embedded.sceneSrc);
        if (scene.width !== embedded.sceneWidth || scene.height !== embedded.sceneHeight || scene.width > MAX_SOURCE_DIMENSION || scene.height > MAX_SOURCE_DIMENSION || scene.width * scene.height > MAX_SOURCE_PIXELS) throw new Error("The embedded custom scene dimensions are invalid or too large.");
        const { saveCustomTemplate } = await import("./custom-templates");
        await saveCustomTemplate(embedded).catch(() => { throw new Error("The custom mockup could not be saved in this browser. Free local storage and try again."); });
        setTemplates((items) => [...items, embedded]);
      }
      resetHistory();
      setSavedState(raw.composition, restoredAsset, false);
      await deviceMockupStorage.clearDraft().catch(() => undefined);
      setNotice("Project opened.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The project file could not be opened.");
    } finally {
      setBusy(null);
    }
  };

  const exportImage = async () => {
    if (!selectedTemplate || !sceneImage || sceneTemplateId !== `${selectedTemplate.id}@${selectedTemplate.version}` || !catalogReady) return;
    if (!assetRef.current) { setError("Add a screenshot before exporting."); return; }
    if (assetRef.current && (!screenshotImage || screenshotAssetId !== assetRef.current.id)) {
      setError("The screenshot is still loading. Try exporting again in a moment.");
      return;
    }
    setBusy("export");
    setError(null);
    setExportOpen(false);
    try {
      const settings = compositionRef.current;
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      const canvas = document.createElement("canvas");
      const format = settings.outputFormat ?? "image/png";
      if (format === "image/jpeg" && hasTransparentBackground(selectedTemplate, settings)) throw new Error("JPEG cannot preserve transparency. Choose PNG or an opaque background.");
      renderOutput(canvas, selectedTemplate, sceneImage, screenshotImage, settings, sceneLayers);
      if (typeof canvas.toBlob !== "function") throw new Error("Image download is not supported in this browser. Try a current browser.");
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => !result ? reject(new Error("The image could not be created. Try a smaller output size.")) : result.type !== format ? reject(new Error("This browser does not support the selected format. Choose PNG or another browser.")) : resolve(result), format, format === "image/jpeg" ? settings.jpegQuality ?? 0.92 : undefined);
      });
      const extension = format === "image/jpeg" ? "jpg" : "png";
      saveBlob(blob, `${selectedTemplate.id}.${extension}`);
      setNotice("Image download started. Check your browser’s downloads.");
    } catch (cause) {
      setError(cause instanceof DOMException && cause.name === "SecurityError" ? "An image blocks export. Use a mockup with same-origin or CORS-enabled assets." : cause instanceof Error ? cause.message : "The image could not be exported. Try a smaller size or another browser.");
    } finally {
      setBusy(null);
    }
  };

  const handleHomeNavigation: MouseEventHandler<HTMLAnchorElement> = (event) => {
    if (dirtyRef.current && !window.confirm("You have unsaved changes. Leave this editor?")) event.preventDefault();
  };

  const scenePoint = (clientX: number, clientY: number, rect: DOMRect, template: MockupTemplate) => {
    const size = outputSize(template, compositionRef.current);
    const layout = outputLayout(template, compositionRef.current, size.width, size.height);
    return {
      x: (((clientX - rect.left) / Math.max(1, rect.width)) * size.width - layout.x) / layout.width,
      y: (((clientY - rect.top) / Math.max(1, rect.height)) * size.height - layout.y) / layout.height,
    };
  };

  const handleScreenPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (previewMode || !assetRef.current || !selectedTemplate || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const { x, y } = scenePoint(event.clientX, event.clientY, rect, selectedTemplate);
    if (!pointInsideQuad(x, y, selectedTemplate.screenCorners)) return;
    event.preventDefault();
    beginHistoryGroup();
    pointerRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.style.cursor = "grabbing";
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleScreenPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const previous = pointerRef.current;
    if (!previous || !selectedTemplate) {
      const rect = event.currentTarget.getBoundingClientRect();
      const point = selectedTemplate ? scenePoint(event.clientX, event.clientY, rect, selectedTemplate) : null;
      event.currentTarget.style.cursor = !previewMode && assetRef.current && selectedTemplate && point && pointInsideQuad(point.x, point.y, selectedTemplate.screenCorners) ? "grab" : "default";
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const bounds = screenBounds(selectedTemplate);
    const size = outputSize(selectedTemplate, compositionRef.current);
    const layout = outputLayout(selectedTemplate, compositionRef.current, size.width, size.height);
    const changeX = ((event.clientX - previous.x) / Math.max(1, rect.width * layout.width / size.width * bounds.width)) * 100;
    const changeY = ((event.clientY - previous.y) / Math.max(1, rect.height * layout.height / size.height * bounds.height)) * 100;
    pointerRef.current = { x: event.clientX, y: event.clientY };
    updateComposition({
      panX: clamp(compositionRef.current.panX + changeX, -100, 100),
      panY: clamp(compositionRef.current.panY + changeY, -100, 100),
    }, true);
  };

  const handleScreenPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    pointerRef.current = null;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = selectedTemplate ? scenePoint(event.clientX, event.clientY, rect, selectedTemplate) : null;
    event.currentTarget.style.cursor = !previewMode && assetRef.current && selectedTemplate && point && pointInsideQuad(point.x, point.y, selectedTemplate.screenCorners) ? "grab" : "default";
    finishHistoryGroup();
  };

  const handleCanvasKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (previewMode || !assetRef.current) return;
    const step = event.shiftKey ? 10 : 1;
    const patch = event.key === "ArrowLeft" ? { panX: clamp(compositionRef.current.panX - step, -100, 100) }
      : event.key === "ArrowRight" ? { panX: clamp(compositionRef.current.panX + step, -100, 100) }
        : event.key === "ArrowUp" ? { panY: clamp(compositionRef.current.panY - step, -100, 100) }
          : event.key === "ArrowDown" ? { panY: clamp(compositionRef.current.panY + step, -100, 100) }
            : null;
    if (patch) {
      event.preventDefault();
      updateComposition(patch);
    }
  };

  const beginScreenRangeEdit = () => beginHistoryGroup();
  const endScreenRangeEdit = () => finishHistoryGroup();

  const sceneFailed = Boolean(selectedTemplate && sceneFailedId === selectedTemplate.id);
  const screenshotFailed = Boolean(asset && screenshotFailedId === asset.id);
  const screenImageReady = !asset || screenshotAssetId === asset.id;
  const canExport = Boolean(selectedTemplate && sceneImage && sceneTemplateId === `${selectedTemplate.id}@${selectedTemplate.version}` && asset && screenshotImage && screenshotAssetId === asset.id && busy === null);
  const canvasContent = selectedTemplate && sceneImage && sceneTemplateId === `${selectedTemplate.id}@${selectedTemplate.version}` && screenImageReady ? (
    <canvas
      ref={canvasRef}
      aria-label={`${previewMode ? "Finished preview" : "Editable preview"}: ${selectedTemplate.name}${asset ? ". Use arrow keys to reposition the screenshot." : ""}`}
      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
      role={asset && !previewMode ? "application" : "img"}
      tabIndex={asset && !previewMode ? 0 : -1}
      onPointerDown={handleScreenPointerDown}
      onPointerMove={handleScreenPointerMove}
      onPointerUp={handleScreenPointerUp}
      onPointerCancel={handleScreenPointerUp}
      onKeyDown={handleCanvasKeyDown}
      className={`block max-h-[60vh] max-w-full rounded-[var(--radius-control)] object-contain shadow-[var(--shadow-card)] outline-none focus-visible:ring-2 focus-visible:ring-ring xl:max-h-full ${asset && !previewMode ? "touch-none" : ""}`}
      style={{ width: "auto", height: "auto", aspectRatio: dimensions ? `${dimensions.width}/${dimensions.height}` : undefined }}
    />
  ) : (
    <div className="flex aspect-[3/2] w-full max-w-3xl flex-col items-center justify-center rounded-[var(--radius-card)] border border-border bg-card p-8 text-center shadow-[var(--shadow-card)]">
      {sceneFailed || screenshotFailed || (catalogReady && !selectedTemplate)
        ? <ImagePlus className="mb-3 size-6 text-muted-foreground" aria-hidden="true" />
        : <LoaderCircle className="mb-3 size-5 animate-spin text-muted-foreground" aria-hidden="true" />}
      <p className="font-medium">
        {!catalogReady ? "Loading mockups" : sceneFailed ? "Mockup scene unavailable" : screenshotFailed ? "Screenshot unavailable" : selectedTemplate ? "Loading preview" : "No mockups available"}
      </p>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">
        {sceneFailed ? "Refresh the page to try loading this scene again." : screenshotFailed ? "Choose a different PNG, JPEG, or WebP screenshot." : selectedTemplate ? "The selected preview is loading." : "Refresh the page to try loading the catalog again."}
      </p>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background xl:h-dvh xl:min-h-0 xl:overflow-hidden">
      <SocialTransferBanner onImport={addImage} onReturn={async () => { await deviceMockupStorage.saveDraft({ key: "active", composition: compositionRef.current, asset: assetRef.current, updatedAt: Date.now() }); }} disabled={!storageReady || Boolean(recovery) || busy !== null} />
      <div className="sticky top-0 z-30 flex min-h-16 shrink-0 flex-wrap items-center gap-3 border-b border-border bg-background px-4 py-2 sm:px-6">
        <Link href="/" onClick={handleHomeNavigation} aria-label="Back to tools" className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <ArrowLeft className="size-4" />
        </Link>
        <ToolBrandMark />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">Device Mockup Maker</h1>
          <p className="text-xs text-muted-foreground">{dirty ? "Changes not downloaded" : "Create a device mockup"}</p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Undo" title="Undo" disabled={!historyAvailability.canUndo} onClick={undo}><Undo2 /></Button>
          <Button variant="ghost" size="icon" aria-label="Redo" title="Redo" disabled={!historyAvailability.canRedo} onClick={redo}><Redo2 /></Button>
        </div>
        <Popover open={projectMenuOpen} onOpenChange={setProjectMenuOpen}>
          <PopoverTrigger render={<Button variant="outline" size="sm" className="gap-1.5 max-[420px]:size-8 max-[420px]:px-0" aria-label="Project files" />}>
            <FileDown />
            <span className="max-[420px]:sr-only">Project</span>
            <ChevronDown className="size-3.5 max-[420px]:hidden" />
          </PopoverTrigger>
          <PopoverContent align="end" sideOffset={8} className="space-y-3">
            <div>
              <h2 className="text-sm font-medium">Project files</h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Save your screenshot and settings, or open a project from this device.</p>
            </div>
            <div className="grid gap-2">
              <Button variant="outline" className="h-auto justify-start gap-3 whitespace-normal px-3 py-2.5 text-left" disabled={busy !== null} onClick={() => void saveProject()}>
                <FileDown className="size-4 shrink-0" />
                <span className="grid gap-0.5"><span className="font-medium">Download project</span><span className="text-xs font-normal leading-4 text-muted-foreground">Keep this mockup and its screenshot in a project file.</span></span>
              </Button>
              <Button variant="outline" className="h-auto justify-start gap-3 whitespace-normal px-3 py-2.5 text-left" disabled={busy !== null} onClick={() => { setProjectMenuOpen(false); projectInputRef.current?.click(); }}>
                <FileUp className="size-4 shrink-0" />
                <span className="grid gap-0.5"><span className="font-medium">Open project</span><span className="text-xs font-normal leading-4 text-muted-foreground">Continue from a .devicemockup file.</span></span>
              </Button>
            </div>
          </PopoverContent>
        </Popover>
        <Button size="sm" className="gap-1.5" aria-label="Export image" disabled={!canExport} onClick={() => setExportOpen(true)}>
          {busy === "export" ? <LoaderCircle className="animate-spin" /> : <ArrowDownToLine />}
          <span>Export</span>
        </Button>
      </div>

      <nav aria-label="Editor sections" className="flex gap-2 overflow-x-auto border-b border-border bg-background px-4 py-2 text-xs xl:hidden"><a href="#mockup-library" className="shrink-0 rounded-[var(--radius-control)] border border-border px-3 py-2 focus-visible:outline-2 focus-visible:outline-ring">Choose mockup</a><a href="#screenshot-panel" className="shrink-0 rounded-[var(--radius-control)] border border-border px-3 py-2 focus-visible:outline-2 focus-visible:outline-ring">Screenshot &amp; crop</a></nav>
      <main className="grid flex-1 grid-cols-1 xl:min-h-0 xl:grid-cols-[260px_minmax(0,1fr)_320px] xl:grid-rows-[minmax(0,1fr)] xl:overflow-hidden">
        <MockupLibrary templates={templates} selected={selectedTemplate} loading={!catalogReady} onSelect={selectTemplate} onNavigate={handleHomeNavigation} />

        <section id="mockup-preview" className="order-1 flex min-h-[48vh] scroll-mt-28 flex-col bg-workspace xl:order-2 xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain" aria-label="Mockup preview">
          <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border/70 px-4 text-xs text-muted-foreground">
            <span className="truncate">{selectedTemplate?.name ?? "Preview"}</span>
            <span className="shrink-0 tabular-nums">{dimensions ? `${dimensions.width} × ${dimensions.height}` : ""}</span>
          </div>
          <div
            onDragEnter={(event) => { event.preventDefault(); setDraggingFile(true); }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDraggingFile(false); }}
            onDrop={handleDrop}
            className={`checkerboard relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 sm:p-8 ${draggingFile ? "ring-2 ring-inset ring-primary" : ""}`}
          >
            <div className="flex h-full w-full items-center justify-center overflow-hidden">
              {canvasContent}
            </div>
            {!asset && selectedTemplate && sceneImage && <div className="absolute bottom-5 left-1/2 flex w-[min(90%,24rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-[var(--radius-card)] border border-border bg-background p-3 shadow-[var(--shadow-card)]"><Button size="sm" onClick={openFilePicker} disabled={busy !== null}><ImagePlus /> Choose screenshot</Button><Button variant="outline" size="sm" onClick={() => void useSample()} disabled={busy !== null}>{busy === "sample" ? "Creating sample…" : "Try a sample"}</Button></div>}
            {draggingFile && <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-[var(--radius-card)] border-2 border-dashed border-primary bg-background/75 text-sm font-medium">Drop screenshot to add it</div>}
          </div>
          <div className="flex min-h-9 items-center justify-between gap-3 border-t border-border/70 px-4 py-2 text-[11px] text-muted-foreground">
            <span className="truncate" role="status">{busy === "sample" ? "Creating sample…" : busy === "export" ? "Exporting image…" : !asset ? "Add a screenshot to enable export." : !screenImageReady || !sceneImage ? "Preparing preview…" : previewMode ? "Finished preview" : "Drag the screen or use crop controls to reposition."}</span>
            <div role="group" aria-label="Preview mode" className="flex shrink-0 items-center gap-1">
              <Button size="xs" variant={previewMode ? "ghost" : "secondary"} aria-pressed={!previewMode} onClick={() => setPreviewMode(false)}>Edit</Button>
              <Button size="xs" variant={previewMode ? "secondary" : "ghost"} aria-pressed={previewMode} onClick={() => setPreviewMode(true)}>Finished</Button>
            </div>
          </div>
        </section>

        <aside id="screenshot-panel" className="mockup-sidebar order-2 flex min-w-0 scroll-mt-28 flex-col border-t border-border bg-background xl:order-3 xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:border-l xl:border-t-0">
          <div className="border-b border-border px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Screenshot</h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{asset ? `${asset.width} × ${asset.height} · ${imageLabel(asset.mimeType)}` : "Add a product screenshot to the mockup."}</p>
              </div>
              {asset && <Button variant="ghost" size="icon-sm" aria-label="Remove screenshot" title="Remove screenshot" onClick={removeImage}><X /></Button>}
            </div>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => { const file = event.target.files?.[0]; if (file) void addImage(file); event.currentTarget.value = ""; }}
            />
            <input
              ref={projectInputRef}
              type="file"
              accept=".devicemockup,application/json"
              className="sr-only"
              onChange={(event) => { const file = event.target.files?.[0]; if (file) void openProject(file); event.currentTarget.value = ""; }}
            />
            <Button variant={asset ? "outline" : "default"} className="mt-3 w-full gap-2" onClick={openFilePicker} disabled={busy !== null}>
              {asset ? <Upload /> : <ImagePlus />}{asset ? "Replace screenshot" : "Choose screenshot"}
            </Button>
            {!asset && <Button variant="ghost" className="mt-1 w-full" onClick={() => void useSample()} disabled={busy !== null}>{busy === "sample" ? "Creating sample…" : "Try a sample screenshot"}</Button>}
            <p className="mt-2 text-center text-xs text-muted-foreground">Paste or drop a PNG, JPEG, or WebP image.</p>
          </div>

          <div className="flex-1 space-y-6 px-4 py-4">
            <section className="space-y-3" aria-labelledby="screen-fit-title">
              <div>
                <h3 id="screen-fit-title" className="text-xs font-semibold">Screen fit</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">The screenshot keeps its proportions. Fill crops edges; Fit may leave blank space.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant={composition.fit === "fill" ? "secondary" : "outline"} size="sm" disabled={!asset} aria-pressed={composition.fit === "fill"} onClick={() => updateComposition({ fit: "fill", zoom: 1, panX: 0, panY: 0 })}>Fill screen</Button>
                <Button variant={composition.fit === "fit" ? "secondary" : "outline"} size="sm" disabled={!asset} aria-pressed={composition.fit === "fit"} onClick={() => updateComposition({ fit: "fit", zoom: 1, panX: 0, panY: 0 })}>Fit image</Button>
              </div>
            </section>

            {asset && selectedTemplate && <>
              <CropPreview asset={asset} composition={composition} template={selectedTemplate} />
              <RangeSetting
                id="mockup-zoom"
                label="Zoom"
                value={composition.zoom}
                min={1}
                max={3}
                step={0.01}
                display={`${Math.round(composition.zoom * 100)}%`}
                onChange={(value) => updateComposition({ zoom: value }, true)}
                onStart={beginScreenRangeEdit}
                onEnd={endScreenRangeEdit}
                precise
              />
              <RangeSetting
                id="mockup-position-x"
                label="Horizontal position"
                value={composition.panX}
                min={-panLimits.x}
                max={panLimits.x}
                step={0.1}
                display={`${Math.round(composition.panX)}%`}
                onChange={(value) => updateComposition({ panX: value }, true)}
                onStart={beginScreenRangeEdit}
                onEnd={endScreenRangeEdit}
                precise
              />
              <RangeSetting
                id="mockup-position-y"
                label="Vertical position"
                value={composition.panY}
                min={-panLimits.y}
                max={panLimits.y}
                step={0.1}
                display={`${Math.round(composition.panY)}%`}
                onChange={(value) => updateComposition({ panY: value }, true)}
                onStart={beginScreenRangeEdit}
                onEnd={endScreenRangeEdit}
                precise
              />
              <div className="flex flex-wrap items-center gap-3"><Button variant="outline" size="sm" onClick={() => updateComposition({ panX: 0, panY: 0 })}>Center</Button><Button variant="ghost" size="sm" className="gap-2 text-muted-foreground" onClick={() => updateComposition({ fit: "fill", zoom: 1, panX: 0, panY: 0 })}>
                <RotateCcw /> Reset crop
              </Button></div>
            </>}

            {asset && <details className="border-t border-border pt-5">
              <summary className="cursor-pointer text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring">Screen lighting · optional</summary>
              <div className="mt-4 space-y-4"><p className="text-xs text-muted-foreground">Adjust subtly to suit the scene while keeping screen content readable.</p>
              <RangeSetting id="mockup-reflection" label="Reflection" value={composition.reflection ?? 0} min={0} max={1} step={0.01} display={`${Math.round((composition.reflection ?? 0) * 100)}%`} onChange={(value) => updateComposition({ reflection: value }, true)} onStart={beginScreenRangeEdit} onEnd={endScreenRangeEdit} />
              <RangeSetting id="mockup-brightness" label="Brightness" value={composition.brightness ?? 0} min={-1} max={1} step={0.01} display={`${Math.round((composition.brightness ?? 0) * 100)}%`} onChange={(value) => updateComposition({ brightness: value }, true)} onStart={beginScreenRangeEdit} onEnd={endScreenRangeEdit} />
              <RangeSetting id="mockup-color-blend" label="Warmth" value={composition.colorBlend ?? 0} min={0} max={1} step={0.01} display={`${Math.round((composition.colorBlend ?? 0) * 100)}%`} onChange={(value) => updateComposition({ colorBlend: value }, true)} onStart={beginScreenRangeEdit} onEnd={endScreenRangeEdit} />
              <Button variant="ghost" size="sm" className="gap-2 px-0 text-muted-foreground" onClick={() => updateComposition({ reflection: 0, brightness: 0, colorBlend: 0 })}><RotateCcw /> Reset lighting</Button>
              </div>
            </details>}

            {selectedTemplate && <details className="border-t border-border pt-5">
              <summary className="cursor-pointer text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring">Background</summary>
              <div className="mt-4"><BackgroundControls template={selectedTemplate} composition={composition} onChange={updateComposition} /></div>
            </details>}
            {selectedTemplate && <details className="border-t border-border pt-5">
              <summary className="cursor-pointer text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring">Output size and placement</summary>
              <div className="mt-4"><OutputControls template={selectedTemplate} composition={composition} onChange={updateComposition} onBegin={beginHistoryGroup} onEnd={finishHistoryGroup} /></div>
            </details>}
          </div>

          <p className="border-t border-border px-4 py-3 text-[11px] leading-5 text-muted-foreground">Screenshots and drafts stay in this browser. Download a project file to keep a portable copy.</p>
        </aside>
      </main>

      {(error || notice) && <div role={error ? "alert" : "status"} className={`fixed bottom-4 left-4 right-4 z-40 flex items-center justify-between gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-sm shadow-[var(--shadow-popover)] sm:left-1/2 sm:right-auto sm:w-auto sm:min-w-64 sm:max-w-xl sm:-translate-x-1/2 ${error ? "border-destructive/40 bg-destructive-surface text-destructive-foreground" : "border-border bg-popover text-popover-foreground"}`}>
        <span>{error ?? notice}</span>
        <Button variant="ghost" size="icon-sm" aria-label="Dismiss message" onClick={() => { setError(null); setNotice(null); }}><X /></Button>
      </div>}

      <Dialog open={Boolean(recovery)} onOpenChange={(open) => { if (!open) discardDraft(); }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Recover previous draft?</DialogTitle>
            <DialogDescription>A local draft is available from this browser. Browser storage can be cleared, so download a project file to keep a separate copy.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={discardDraft}>Start fresh</Button>
            <Button onClick={restoreDraft}>Restore draft</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Export image</DialogTitle>
            <DialogDescription>{dimensions ? `${dimensions.width} × ${dimensions.height} pixels` : "Choose a mockup before exporting."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {resolution?.upscales && <p role="status" className="rounded-[var(--radius-control)] border border-warning/40 bg-warning/10 p-3 text-sm text-warning-foreground">The screenshot will be enlarged about {resolution.scale.toFixed(2)}× on the screen and may look soft. Use a larger screenshot or reduce the output size or zoom.</p>}
            <div className="space-y-2">
              <Label htmlFor="export-format">File format</Label>
              <Select value={composition.outputFormat ?? "image/png"} onValueChange={(value) => updateComposition({ outputFormat: value as NonNullable<MockupComposition["outputFormat"]> })}>
                <SelectTrigger id="export-format" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="image/png">PNG</SelectItem>
                  <SelectItem value="image/jpeg" disabled={Boolean(selectedTemplate && hasTransparentBackground(selectedTemplate, composition))}>JPEG</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {composition.outputFormat === "image/jpeg" && <label className="block space-y-2 text-xs text-muted-foreground"><span className="flex justify-between"><span>JPEG quality</span><span>{Math.round((composition.jpegQuality ?? 0.92) * 100)}%</span></span><input type="range" min="0.5" max="1" step="0.01" value={composition.jpegQuality ?? 0.92} onPointerDown={beginHistoryGroup} onPointerUp={finishHistoryGroup} onPointerCancel={finishHistoryGroup} onKeyDown={beginHistoryGroup} onKeyUp={finishHistoryGroup} onBlur={finishHistoryGroup} onChange={(event) => updateComposition({ jpegQuality: Number(event.target.value) }, true)} className="w-full accent-primary" /></label>}
            {selectedTemplate && hasTransparentBackground(selectedTemplate, composition) && <p className="text-xs text-muted-foreground">PNG preserves the transparent background.</p>}
            {selectedTemplate && <OutputControls template={selectedTemplate} composition={composition} onChange={updateComposition} onBegin={beginHistoryGroup} onEnd={finishHistoryGroup} />}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExportOpen(false)}>Cancel</Button>
            <Button onClick={() => void exportImage()} disabled={!canExport}><Download /> Export</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
