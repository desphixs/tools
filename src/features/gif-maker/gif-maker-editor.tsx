"use client";

import Image from "next/image";
import Link from "next/link";
import {
  Download,
  Copy,
  ArrowLeft,
  FileImage,
  FileVideo,
  GripVertical,
  Images,
  LoaderCircle,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import type { DragEndEvent } from "@dnd-kit/react";
import { Button } from "@/components/ui/button";
import { ToolBrandMark } from "@/components/tool-brand-mark";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DEFAULT_GIF_SETTINGS,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_FRAMES,
  MAX_FRAME_DURATION,
  MAX_IMAGE_PIXELS,
  MAX_OUTPUT_DIMENSION,
  MAX_SEQUENCE_PIXELS,
  MAX_TOTAL_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_CLIP_SECONDS,
  MAX_VIDEO_FPS,
  MIN_FRAME_DURATION,
  MIN_IMAGE_FRAMES,
  MIN_VIDEO_FPS,
  getOutputDimensions,
  getVideoFrameCount,
  getVideoFrameDelay,
  formatBytes,
  formatTime,
  isSupportedImageFile,
  isSupportedVideoFile,
  type Dimensions,
  type GifAspect,
  type GifFit,
  type GifMode,
  type GifSettings,
} from "./model";
import type React from "react";
import { createFrameCanvas, drawMediaFrame } from "./render";
import { createGifEncoderSession, type GifEncoderSession } from "./encoder";
import { loadExportVideo, loadImage, readVideoMetadata, seekVideoFrame } from "./media";
import { VideoClipEditor } from "./video-clip-editor";
import { CropPositionEditor } from "./crop-position-editor";
import { ImageSequencePreview } from "./image-sequence-preview";
import { TextOverlayControls } from "./text-overlay-controls";
import { DEFAULT_TEXT_OVERLAY, drawTextOverlay, type TextOverlay } from "./text-overlay";

type VideoSource = {
  file: File;
  url: string;
  width: number;
  height: number;
  duration: number;
};

type ImageFrame = {
  id: string;
  file: File;
  url: string;
  width: number;
  height: number;
  image: HTMLImageElement;
  duration: number;
};

type GeneratedGif = { url: string; size: number; dimensions: Dimensions; frames: number; duration: number; filename: string; sourceKey: string; outdated: boolean };
type ActiveExport = { controller: AbortController; session: GifEncoderSession | null };

const selectClassName = "h-9 w-full rounded-[var(--radius-control)] border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";
const fieldClassName = "block space-y-1.5 text-sm";
const labelClassName = "block text-xs font-medium text-foreground";
const rangeClassName = "h-5 w-full cursor-pointer accent-primary";

const EXPORT_PRESETS = {
  small: { label: "Smaller file", outputSize: 320, fps: 8 },
  balanced: { label: "Balanced", outputSize: 480, fps: 12 },
  quality: { label: "Higher quality", outputSize: 640, fps: 15 },
} as const;

function GeneratedGifResult({ generated, onDownload }: { generated: GeneratedGif; onDownload: () => void }) {
  return <Card>
    <CardHeader className="gap-1 border-b border-border/70 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>{generated.outdated ? "Previous GIF" : "Generated GIF"}</CardTitle>
          <CardDescription className="mt-1">{generated.dimensions.width} × {generated.dimensions.height} · {generated.frames} frames · {(generated.duration / 1000).toFixed(2)}s · {formatBytes(generated.size)}</CardDescription>
          {generated.outdated && <p className="mt-2 text-sm text-muted-foreground">Your edit has changed. Create a new GIF to include the latest changes.</p>}
        </div>
        <Button onClick={onDownload}><Download data-icon="inline-start" /> {generated.outdated ? "Download previous GIF" : "Download GIF"}</Button>
      </div>
    </CardHeader>
    <CardContent><div className="flex min-h-48 items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-border bg-muted/40 p-4 sm:min-h-64"><Image src={generated.url} alt={generated.outdated ? "Previous animated GIF" : "Generated animated GIF"} width={generated.dimensions.width} height={generated.dimensions.height} unoptimized className="max-h-[28rem] max-w-full object-contain" /></div></CardContent>
  </Card>;
}

function SourceLimits({ mode }: { mode: GifMode }) {
  return <details className="rounded-[var(--radius-control)] border border-border text-sm">
    <summary className="cursor-pointer px-3 py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Source limits</summary>
    <div className="space-y-2 border-t border-border px-3 py-3 text-xs leading-relaxed text-muted-foreground">
      {mode === "video" ? <p>One MP4 or WebM up to {formatBytes(MAX_VIDEO_BYTES)}. Select up to {MAX_VIDEO_CLIP_SECONDS} seconds per GIF. Playback depends on the codecs supported by your browser.</p> : <p>Up to {MAX_IMAGE_FRAMES} PNG, JPEG or WebP frames, {formatBytes(MAX_IMAGE_BYTES)} per file and {formatBytes(MAX_TOTAL_IMAGE_BYTES)} combined. Two frames are required to export.</p>}
      <p>Each source can be up to {MAX_IMAGE_DIMENSION.toLocaleString()} pixels per side and {MAX_IMAGE_PIXELS / 1_000_000} megapixels. {mode === "images" && `The sequence can contain up to ${MAX_SEQUENCE_PIXELS / 1_000_000} megapixels in total.`}</p>
      <p>GIF output is limited to {MAX_OUTPUT_DIMENSION} pixels on its longest side{mode === "video" ? ` and ${MAX_VIDEO_FPS} frames per second` : ""}. Larger sources and longer sequences may take more time and memory.</p>
    </div>
  </details>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className={fieldClassName}>
      <span className="flex items-center justify-between gap-2">
        <span className={labelClassName}>{label}</span>
        {hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds - minutes * 60;
  return minutes > 0 ? `${minutes}:${remaining.toFixed(1).padStart(4, "0")}` : `${remaining.toFixed(1)}s`;
}

function safeFileBase(name: string) {
  const base = name.replace(/\.[^.]+$/, "").trim().replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "");
  return base || "gif-maker";
}

function FrameDurationInput({ value, label, disabled, onChange }: { value: number; label: string; disabled: boolean; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return <Input aria-label={label} type="number" min={MIN_FRAME_DURATION} max={MAX_FRAME_DURATION} step={10} value={draft} disabled={disabled} onChange={(event) => setDraft(event.target.value)} onBlur={() => {
    const parsed = Number(draft);
    const next = draft.trim() && Number.isFinite(parsed) ? Math.round(Math.max(MIN_FRAME_DURATION, Math.min(MAX_FRAME_DURATION, parsed)) / 10) * 10 : value;
    setDraft(String(next));
    onChange(next);
  }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} className="h-9 w-24" />;
}

function SortableImageFrameRow({
  image,
  index,
  count,
  disabled,
  onMoveTo,
  onDuplicate,
  onRemove,
  canDuplicate,
  sharedDuration,
  onDurationChange,
}: {
  image: ImageFrame;
  index: number;
  count: number;
  disabled: boolean;
  onMoveTo: (position: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  canDuplicate: boolean;
  sharedDuration: number;
  onDurationChange: (duration: number) => void;
}) {
  const { ref: setSortableRef, handleRef: setHandleRef, isDragging } = useSortable({ id: image.id, index, disabled });

  return (
    <div
      ref={setSortableRef}
      role="listitem"
      aria-posinset={index + 1}
      aria-setsize={count}
      className={`flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-border bg-background p-2 transition-[opacity,border-color,box-shadow] ${isDragging ? "border-primary/70 opacity-60 shadow-[var(--shadow-control)]" : ""}`}
    >
      <div className="relative size-10 shrink-0 overflow-hidden rounded border border-border bg-white">
        <Image src={image.url} alt="" fill unoptimized className="object-contain" sizes="40px" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{index + 1}. {image.file.name}</p>
        <p className="text-[11px] text-muted-foreground">{image.width} × {image.height}</p>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <FrameDurationInput value={image.duration} label={`Duration in milliseconds for frame ${index + 1}`} disabled={disabled} onChange={onDurationChange} />
        <span>ms{image.duration !== sharedDuration ? " · custom" : ""}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          ref={setHandleRef}
          type="button"
          variant="ghost"
          size="icon"
          className="size-10 touch-none"
          aria-label={`Drag to reorder ${image.file.name}`}
          title="Drag to reorder"
          disabled={disabled}
          style={{ touchAction: "none" }}
        >
          <GripVertical aria-hidden="true" />
        </Button>
        <span className="text-xs text-muted-foreground">Position</span>
        <select
          aria-label={`Move ${image.file.name} to position`}
          title="Move to position"
          value={index}
          onChange={(event) => onMoveTo(Number(event.currentTarget.value))}
          disabled={disabled}
          className="h-10 w-16 rounded-[var(--radius-control)] border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
        >
          {Array.from({ length: count }, (_, position) => (
            <option key={position} value={position}>{position + 1}</option>
          ))}
        </select>
        <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={`Duplicate frame ${index + 1}, ${image.file.name}`} title="Duplicate frame" disabled={disabled || !canDuplicate} onClick={onDuplicate}><Copy aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={`Remove frame ${index + 1}, ${image.file.name}`} title="Remove frame" disabled={disabled} onClick={onRemove}><Trash2 aria-hidden="true" /></Button>
      </div>
    </div>
  );
}

function createAbortMessage(error: unknown) {
  return error instanceof Error ? error.message : "GIF creation failed. Try again with a shorter clip or fewer images.";
}

export function GifMakerEditor() {
  const [mode, setMode] = useState<GifMode>("video");
  const [video, setVideo] = useState<VideoSource | null>(null);
  const [images, setImages] = useState<ImageFrame[]>([]);
  const [selectedFrame, setSelectedFrame] = useState(0);
  const [clipStart, setClipStart] = useState(0);
  const [clipEnd, setClipEnd] = useState(0);
  const [previewTime, setPreviewTime] = useState(0);
  const [settings, setSettings] = useState<GifSettings>(DEFAULT_GIF_SETTINGS);
  const [overlay, setOverlay] = useState<TextOverlay>(DEFAULT_TEXT_OVERLAY);
  const [generated, setGenerated] = useState<GeneratedGif | null>(null);
  const [busy, setBusy] = useState(false);
  const [preparingSources, setPreparingSources] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const addImageInputRef = useRef<HTMLInputElement>(null);
  const ownedSourceUrls = useRef(new Set<string>());
  const activeExport = useRef<ActiveExport | null>(null);
  const sourcePreparation = useRef<AbortController | null>(null);

  const clearGenerated = useCallback(() => {
    setGenerated((current) => current && !current.outdated ? { ...current, outdated: true } : current);
    setStatus("");
  }, []);

  useEffect(() => {
    const url = generated?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [generated?.url]);

  useEffect(() => () => {
    sourcePreparation.current?.abort();
    activeExport.current?.controller.abort();
    activeExport.current?.session?.cancel();
    for (const url of ownedSourceUrls.current) URL.revokeObjectURL(url);
    ownedSourceUrls.current.clear();
  }, []);

  useEffect(() => {
    if (!video && images.length === 0) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const onNavigate = (event: Event) => {
      const navigateEvent = event as Event & { navigationType: string; destination: { url: string; sameDocument: boolean } };
      if (navigateEvent.navigationType !== "traverse" || !navigateEvent.destination.sameDocument || !event.cancelable) return;
      const destination = new URL(navigateEvent.destination.url);
      if (destination.pathname === window.location.pathname && destination.search === window.location.search) return;
      if (!window.confirm("Leave the GIF maker? Your current edit will be lost.")) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    navigation?.addEventListener("navigate", onNavigate);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      navigation?.removeEventListener("navigate", onNavigate);
    };
  }, [video, images.length]);

  const trackUrl = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    ownedSourceUrls.current.add(url);
    return url;
  }, []);

  const releaseUrl = useCallback((url: string) => {
    if (!ownedSourceUrls.current.has(url)) return;
    URL.revokeObjectURL(url);
    ownedSourceUrls.current.delete(url);
  }, []);

  const updateSettings = useCallback((change: Partial<GifSettings>) => {
    setSettings((current) => ({ ...current, ...change }));
    clearGenerated();
    setError(null);
  }, [clearGenerated]);

  const updateOverlay = useCallback((change: Partial<TextOverlay>) => {
    setOverlay((current) => ({ ...current, ...change }));
    clearGenerated();
    setError(null);
  }, [clearGenerated]);
  const moveOverlay = useCallback((x: number, y: number) => updateOverlay({ x, y }), [updateOverlay]);

  const onModeChange = useCallback((value: string | null) => {
    if (value !== "video" && value !== "images") return;
    setMode(value);
    setError(null);
    setNotice(null);
    clearGenerated();
  }, [clearGenerated]);

  const handleVideoFile = useCallback(async (file?: File) => {
    if (!file) return;
    setError(null);
    setNotice(null);
    if (!isSupportedVideoFile(file)) {
      setError("Choose an MP4 or WebM video. Other formats are not supported in this version.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError(`This video is larger than ${formatBytes(MAX_VIDEO_BYTES)}. Choose a smaller file.`);
      return;
    }
    const url = trackUrl(file);
    const controller = new AbortController();
    sourcePreparation.current = controller;
    setPreparingSources(true);
    try {
      const metadata = await readVideoMetadata(url, controller.signal);
      if (controller.signal.aborted) throw new DOMException("The operation was cancelled.", "AbortError");
      if (metadata.duration < 2 / MAX_VIDEO_FPS) {
        throw new Error("This video is too short to make a GIF. Choose a video at least 0.14 seconds long.");
      }
      if (metadata.width > MAX_IMAGE_DIMENSION || metadata.height > MAX_IMAGE_DIMENSION || metadata.width * metadata.height > MAX_IMAGE_PIXELS) {
        throw new Error("This video's dimensions are too large to process in the browser. Choose a smaller video.");
      }
      const previous = video;
      clearGenerated();
      setVideo({ file, url, ...metadata });
      setClipStart(0);
      setClipEnd(Math.min(metadata.duration, MAX_VIDEO_CLIP_SECONDS));
      if (previous) releaseUrl(previous.url);
      setNotice("Video loaded. Choose a clip up to 10 seconds long.");
    } catch (loadError) {
      releaseUrl(url);
      if (controller.signal.aborted) setNotice("Loading cancelled. Your previous edit is unchanged.");
      else setError(createAbortMessage(loadError));
    } finally {
      if (sourcePreparation.current === controller) sourcePreparation.current = null;
      setPreparingSources(false);
    }
  }, [clearGenerated, releaseUrl, trackUrl, video]);

  const handleImageFiles = useCallback(async (selectedFiles: File[], append = false) => {
    if (!selectedFiles.length) return;
    setError(null);
    setNotice(null);
    const existing = append ? images : [];
    if (existing.length + selectedFiles.length > MAX_IMAGE_FRAMES) {
      setError(`A GIF can have up to ${MAX_IMAGE_FRAMES} images. Choose fewer images.`);
      return;
    }
    if (selectedFiles.some((file) => !isSupportedImageFile(file))) {
      setError("Choose PNG, JPEG, or WebP images only. The entire selection must use supported formats.");
      return;
    }
    if (selectedFiles.some((file) => file.size > MAX_IMAGE_BYTES)) {
      setError(`Each image must be ${formatBytes(MAX_IMAGE_BYTES)} or smaller.`);
      return;
    }
    if (selectedFiles.reduce((total, file) => total + file.size, existing.reduce((total, frame) => total + frame.file.size, 0)) > MAX_TOTAL_IMAGE_BYTES) {
      setError(`The image sequence would exceed ${formatBytes(MAX_TOTAL_IMAGE_BYTES)}. Choose fewer or smaller files.`);
      return;
    }

    const urls: string[] = [];
    const controller = new AbortController();
    sourcePreparation.current = controller;
    setPreparingSources(true);
    try {
      let totalPixels = existing.reduce((total, frame) => total + frame.width * frame.height, 0);
      const nextImages: ImageFrame[] = [];
      for (const file of selectedFiles) {
        if (controller.signal.aborted) throw new DOMException("The operation was cancelled.", "AbortError");
        const url = trackUrl(file);
        urls.push(url);
        const loaded = await loadImage(url, controller.signal);
        if (controller.signal.aborted) throw new DOMException("The operation was cancelled.", "AbortError");
        if (loaded.width > MAX_IMAGE_DIMENSION || loaded.height > MAX_IMAGE_DIMENSION || loaded.width * loaded.height > MAX_IMAGE_PIXELS) {
          throw new Error(`${file.name} has dimensions that are too large to process in the browser.`);
        }
        totalPixels += loaded.width * loaded.height;
        if (totalPixels > MAX_SEQUENCE_PIXELS) {
          throw new Error("These images contain too many pixels to process together. Choose fewer or smaller images.");
        }
        nextImages.push({ id: crypto.randomUUID(), file, url, width: loaded.width, height: loaded.height, image: loaded.image, duration: settings.frameDuration });
      }
      const previous = images;
      clearGenerated();
      setImages([...existing, ...nextImages]);
      if (!append) {
        setSelectedFrame(0);
        for (const image of previous) releaseUrl(image.url);
      }
      setNotice(`${nextImages.length} ${nextImages.length === 1 ? "image" : "images"} ${append ? "added" : "loaded"}.`);
    } catch (loadError) {
      for (const url of urls) releaseUrl(url);
      if (controller.signal.aborted) setNotice("Loading cancelled. Your previous edit is unchanged.");
      else setError(createAbortMessage(loadError));
    } finally {
      if (sourcePreparation.current === controller) sourcePreparation.current = null;
      setPreparingSources(false);
    }
  }, [clearGenerated, images, releaseUrl, settings.frameDuration, trackUrl]);

  const handleDrop = useCallback((event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDraggingFiles(false);
    if (busy || preparingSources) return;
    const files = Array.from(event.dataTransfer.files);
    if (!files.length) return;
    if (mode === "video") {
      if (files.length !== 1) {
        setError("Choose one MP4 or WebM video.");
        return;
      }
      void handleVideoFile(files[0]);
    } else {
      void handleImageFiles(files);
    }
  }, [busy, handleImageFiles, handleVideoFile, mode, preparingSources]);

  const clearCurrentSource = useCallback(() => {
    clearGenerated();
    setError(null);
    setNotice("Source cleared.");
    if (mode === "video") {
      if (video) releaseUrl(video.url);
      setVideo(null);
      setClipStart(0);
      setClipEnd(0);
    } else {
      for (const image of images) releaseUrl(image.url);
      setImages([]);
      setSelectedFrame(0);
    }
  }, [clearGenerated, images, mode, releaseUrl, video]);

  const canDuplicateImage = useCallback((image: ImageFrame) => (
    images.length < MAX_IMAGE_FRAMES &&
    images.reduce((total, frame) => total + frame.file.size, image.file.size) <= MAX_TOTAL_IMAGE_BYTES &&
    images.reduce((total, frame) => total + frame.width * frame.height, image.width * image.height) <= MAX_SEQUENCE_PIXELS
  ), [images]);

  const duplicateImage = useCallback((index: number) => {
    const image = images[index];
    if (!image || !canDuplicateImage(image)) return;
    const next = [...images];
    next.splice(index + 1, 0, { ...image, id: crypto.randomUUID() });
    setImages(next);
    setSelectedFrame((current) => current > index ? current + 1 : current);
    clearGenerated();
    setError(null);
    setNotice(`Duplicated frame ${index + 1}.`);
  }, [canDuplicateImage, clearGenerated, images]);

  const removeImage = useCallback((index: number) => {
    const image = images[index];
    if (!image) return;
    const next = images.filter((_, frameIndex) => frameIndex !== index);
    setImages(next);
    setSelectedFrame((current) => current > index ? current - 1 : current === index ? Math.min(index, Math.max(0, next.length - 1)) : current);
    if (!next.some((frame) => frame.url === image.url)) releaseUrl(image.url);
    clearGenerated();
    setError(null);
    setNotice(`Removed frame ${index + 1}.`);
  }, [clearGenerated, images, releaseUrl]);

  const setImageDuration = useCallback((id: string, duration: number) => {
    setImages((current) => current.map((frame) => frame.id === id ? { ...frame, duration } : frame));
    clearGenerated();
    setError(null);
  }, [clearGenerated]);

  const applyDurationToAll = useCallback(() => {
    setImages((current) => current.map((frame) => ({ ...frame, duration: settings.frameDuration })));
    clearGenerated();
    setError(null);
    setNotice(`Set all frames to ${settings.frameDuration} ms.`);
  }, [clearGenerated, settings.frameDuration]);

  const moveImage = useCallback((index: number, target: number) => {
    const image = images[index];
    if (!image || target < 0 || target >= images.length || target === index) return;
    setImages((current) => {
      if (!current[index] || !current[target]) return current;
      const next = [...current];
      const [moved] = next.splice(index, 1);
      if (!moved) return current;
      next.splice(target, 0, moved);
      return next;
    });
    setSelectedFrame((current) => {
      if (current === index) return target;
      if (index < current && current <= target) return current - 1;
      if (target <= current && current < index) return current + 1;
      return current;
    });
    clearGenerated();
    setError(null);
    setNotice(`${image.file.name} moved to position ${target + 1} of ${images.length}.`);
  }, [clearGenerated, images]);

  const handleImageDragEnd = useCallback((event: DragEndEvent) => {
    if (event.canceled) return;
    const source = event.operation.source;
    if (!isSortable(source)) return;
    const { initialIndex, index } = source;
    const movedImage = images[initialIndex];
    if (initialIndex === index || !movedImage || index < 0 || index >= images.length) return;

    setImages((current) => {
      const next = [...current];
      const [moved] = next.splice(initialIndex, 1);
      if (!moved) return current;
      next.splice(index, 0, moved);
      return next;
    });
    setSelectedFrame((current) => {
      if (current === initialIndex) return index;
      if (initialIndex < current && current <= index) return current - 1;
      if (index <= current && current < initialIndex) return current + 1;
      return current;
    });
    clearGenerated();
    setError(null);
    setNotice(`${movedImage.file.name} moved to position ${index + 1} of ${images.length}.`);
  }, [clearGenerated, images]);

  const setStartTime = useCallback((value: number) => {
    if (!video || !Number.isFinite(value)) return;
    const maxStart = Math.max(0, video.duration - 0.05);
    const nextStart = Math.max(0, Math.min(maxStart, value));
    const desiredEnd = nextStart >= clipEnd ? nextStart + Math.max(0.05, clipEnd - clipStart) : clipEnd;
    const nextEnd = Math.min(video.duration, nextStart + MAX_VIDEO_CLIP_SECONDS, Math.max(desiredEnd, nextStart + 0.05));
    setClipStart(nextStart);
    setClipEnd(nextEnd);
    clearGenerated();
  }, [clearGenerated, clipEnd, clipStart, video]);

  const setEndTime = useCallback((value: number) => {
    if (!video || !Number.isFinite(value)) return;
    const nextEnd = Math.max(clipStart + 0.05, Math.min(video.duration, clipStart + MAX_VIDEO_CLIP_SECONDS, value));
    setClipEnd(nextEnd);
    clearGenerated();
  }, [clearGenerated, clipStart, video]);

  const sourceDimensions = mode === "video" && video
    ? { width: video.width, height: video.height }
    : mode === "images" && images[0]
      ? { width: images[0].width, height: images[0].height }
      : { width: 16, height: 9 };
  const outputDimensions = getOutputDimensions(sourceDimensions, settings);
  const videoFrames = video ? getVideoFrameCount(clipStart, clipEnd, settings.fps) : 0;
  const frameCount = mode === "video" ? videoFrames : images.length;
  const outputDuration = mode === "video" ? Math.round(videoFrames * 100 / settings.fps) / 100 : images.reduce((total, frame) => total + frame.duration, 0) / 1000;
  const sourceKey = mode === "video" ? video?.url ?? "" : images.map((frame) => frame.id).join("|");
  const sizeEstimate = generated && generated.sourceKey === sourceKey && generated.frames > 0 && frameCount > 0
    ? Math.round(generated.size * (outputDimensions.width * outputDimensions.height) / (generated.dimensions.width * generated.dimensions.height) * frameCount / generated.frames)
    : null;
  const preset = (Object.entries(EXPORT_PRESETS).find(([, value]) => value.outputSize === settings.outputSize && (mode === "images" || value.fps === settings.fps))?.[0] ?? "custom");
  const canCreate = mode === "video"
    ? Boolean(video && videoFrames >= 2 && clipEnd - clipStart <= MAX_VIDEO_CLIP_SECONDS + 0.001)
    : images.length >= MIN_IMAGE_FRAMES && images.length <= MAX_IMAGE_FRAMES;

  const cancelExport = useCallback(() => {
    activeExport.current?.controller.abort();
    activeExport.current?.session?.cancel();
    setStatus("Cancelling GIF creation…");
  }, []);

  const createGif = useCallback(async () => {
    if (!canCreate || busy) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    setProgress(null);
    setStatus("Preparing frames…");
    const controller = new AbortController();
    const active: ActiveExport = { controller, session: null };
    activeExport.current = active;
    let exportVideo: HTMLVideoElement | null = null;
    let session: GifEncoderSession | null = null;

    try {
      const frameCount = mode === "video" ? videoFrames : images.length;
      if (mode === "video" && video && frameCount < 2) {
        throw new Error("Choose a longer clip or a higher frame rate so the GIF has at least two frames.");
      }
      if (frameCount < MIN_IMAGE_FRAMES || frameCount > 150) {
        throw new Error("This GIF would contain too many frames. Shorten the clip or lower the frame rate.");
      }
      if (mode === "video" && video) {
        exportVideo = await loadExportVideo(video.url, controller.signal);
      }
      const firstSource = mode === "video" ? video : images[0];
      if (!firstSource) throw new Error("Add a video or at least two images first.");
      const { canvas, dimensions } = createFrameCanvas(firstSource, settings);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Canvas rendering is not available in this browser.");
      if (dimensions.width > MAX_OUTPUT_DIMENSION || dimensions.height > MAX_OUTPUT_DIMENSION) {
        throw new Error("The output dimensions are too large. Choose a smaller size.");
      }

      session = await createGifEncoderSession({
        width: dimensions.width,
        height: dimensions.height,
        totalFrames: frameCount,
        loop: settings.loop,
        signal: controller.signal,
        onProgress: (completed, total) => setProgress(Math.round((completed / total) * 100)),
      });
      active.session = session;
      setStatus("Processing and encoding frames…");

      if (mode === "video" && video && exportVideo) {
        for (let index = 0; index < frameCount; index += 1) {
          if (controller.signal.aborted) throw new DOMException("The operation was cancelled.", "AbortError");
          const time = clipStart + index / settings.fps;
          await seekVideoFrame(exportVideo, time, controller.signal);
          drawMediaFrame(context, exportVideo, { width: video.width, height: video.height }, settings);
          drawTextOverlay(context, overlay, Math.round(index * 100 / settings.fps) * 10);
          await session.addFrame(context.getImageData(0, 0, dimensions.width, dimensions.height).data, getVideoFrameDelay(index, settings.fps));
        }
      } else {
        let elapsed = 0;
        for (const image of images) {
          if (controller.signal.aborted) throw new DOMException("The operation was cancelled.", "AbortError");
          drawMediaFrame(context, image.image, { width: image.width, height: image.height }, settings);
          drawTextOverlay(context, overlay, elapsed);
          await session.addFrame(context.getImageData(0, 0, dimensions.width, dimensions.height).data, image.duration);
          elapsed += image.duration;
        }
      }

      if (controller.signal.aborted) throw new DOMException("The operation was cancelled.", "AbortError");
      setProgress(null);
      setStatus("Finalizing GIF…");
      const blob = await session.finish();
      if (controller.signal.aborted) throw new DOMException("The operation was cancelled.", "AbortError");
      if (blob.size === 0) throw new Error("The GIF could not be created. Try different settings or smaller source files.");
      const url = URL.createObjectURL(blob);
      const duration = mode === "video" ? Math.round(frameCount * 100 / settings.fps) * 10 : images.reduce((total, frame) => total + frame.duration, 0);
      setGenerated({ url, size: blob.size, dimensions, frames: frameCount, duration, filename: `${mode === "video" && video ? safeFileBase(video.file.name) : "gif-maker"}.gif`, sourceKey, outdated: false });
      setNotice("GIF ready to download.");
      setStatus("GIF created.");
      setProgress(100);
    } catch (exportError) {
      if (controller.signal.aborted || (exportError instanceof DOMException && exportError.name === "AbortError")) {
        setNotice("GIF creation cancelled. Your source and settings are still here.");
        setStatus("GIF creation cancelled.");
      } else {
        setError(`${createAbortMessage(exportError)} Your edit is still here; adjust the settings and try again.`);
        setStatus("GIF creation failed.");
      }
    } finally {
      if (exportVideo) {
        exportVideo.pause();
        exportVideo.removeAttribute("src");
        exportVideo.load();
      }
      session?.cancel();
      if (activeExport.current === active) activeExport.current = null;
      setBusy(false);
      setProgress(null);
    }
  }, [busy, canCreate, clipStart, images, mode, overlay, settings, sourceKey, video, videoFrames]);

  const downloadGif = useCallback(() => {
    if (!generated) return;
    const anchor = document.createElement("a");
    anchor.href = generated.url;
    anchor.download = generated.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }, [generated]);

  const shownImage = images[selectedFrame] ?? images[0] ?? null;
  const stageStyle = { aspectRatio: `${outputDimensions.width} / ${outputDimensions.height}`, width: `min(100%, calc(55dvh * ${outputDimensions.width / outputDimensions.height}))` };
  const hasSource = mode === "video" ? Boolean(video) : images.length > 0;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-7 sm:px-6 lg:px-8 lg:pb-12">
        <input ref={videoInputRef} type="file" accept="video/mp4,video/webm,.mp4,.webm" className="sr-only" tabIndex={-1} onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void handleVideoFile(file); }} />
        <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" multiple className="sr-only" tabIndex={-1} onChange={(event) => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; void handleImageFiles(files); }} />
        <input ref={addImageInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" multiple className="sr-only" tabIndex={-1} onChange={(event) => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; void handleImageFiles(files, true); }} />
        <div className="mb-6 flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <Link href="/" onNavigate={(event) => { if ((video || images.length > 0) && !window.confirm("Leave the GIF maker? Your current edit will be lost.")) event.preventDefault(); }} aria-label="Back to tools" className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><ArrowLeft className="size-4" /></Link>
            <ToolBrandMark className="h-7" />
            <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">GIF Maker</h1>
          </div>
          <p className="ml-10 max-w-2xl text-sm text-muted-foreground">Turn a short video or a set of images into a looping GIF. Your files stay on this device.</p>
        </div>

        {!hasSource ? (
          <section className="mx-auto max-w-2xl space-y-4" aria-label="Add media">
            <Tabs value={mode} onValueChange={onModeChange}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="video" disabled={busy || preparingSources}>Video</TabsTrigger>
                <TabsTrigger value="images" disabled={busy || preparingSources}>Images</TabsTrigger>
              </TabsList>
            </Tabs>
            <div
              onDragOver={(event) => { event.preventDefault(); if (!busy && !preparingSources) setDraggingFiles(true); }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDraggingFiles(false); }}
              onDrop={handleDrop}
              className={`flex min-h-72 flex-col items-center justify-center gap-4 rounded-[var(--radius-card)] border border-dashed p-6 text-center transition-colors ${draggingFiles ? "border-primary bg-primary/5" : "border-border bg-muted/30"}`}
            >
              {preparingSources ? <LoaderCircle className="size-8 animate-spin motion-reduce:animate-none text-muted-foreground" aria-hidden="true" /> : mode === "video" ? <FileVideo className="size-8 text-muted-foreground" aria-hidden="true" /> : <Images className="size-8 text-muted-foreground" aria-hidden="true" />}
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">{preparingSources ? "Loading media…" : mode === "video" ? "Add a video" : "Add images"}</h2>
                <p className="text-sm text-muted-foreground">{mode === "video" ? "Drop one MP4 or WebM here, up to 100 MB." : "Drop up to 30 PNG, JPEG or WebP images here."}</p>
                <p className="text-xs text-muted-foreground">{mode === "video" ? "Choose up to 10 seconds. Supported codecs depend on your browser." : "Up to 40 MB per image and 120 MB total."}</p>
              </div>
              <Button type="button" onClick={() => (mode === "video" ? videoInputRef.current : imageInputRef.current)?.click()} disabled={busy || preparingSources}>
                {mode === "video" ? "Choose video" : "Choose images"}
              </Button>
              {preparingSources && <Button type="button" variant="outline" onClick={() => sourcePreparation.current?.abort()}>Cancel loading</Button>}
              <p className="text-xs text-muted-foreground">Your files stay on this device.</p>
            </div>
            <SourceLimits mode={mode} />
            {error && <p className="rounded-[var(--radius-control)] border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
            {notice && !error && <p className="text-sm text-muted-foreground" role="status">{notice}</p>}
            {generated && <GeneratedGifResult generated={generated} onDownload={downloadGif} />}
          </section>
        ) : <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="space-y-5">
            <Card>
              <CardHeader className="gap-1 border-b border-border/70 pb-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle>Source preview</CardTitle>
                  <CardDescription className="mt-1">
                    {mode === "video" && video
                      ? "Preview and trim your local video."
                      : mode === "images" && images.length > 0
                        ? "Preview and reorder your local image sequence."
                        : "Choose a source to start your animation."}
                  </CardDescription>
                  </div>
                  {mode === "video" && video && <span className="shrink-0 text-xs text-muted-foreground">{video.width} × {video.height}</span>}
                  {mode === "images" && images.length > 0 && <span className="shrink-0 text-xs text-muted-foreground">{images.length} frames</span>}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {mode === "video" && video ? <VideoClipEditor key={video.url} url={video.url} duration={video.duration} start={clipStart} end={clipEnd} settings={settings} stageStyle={stageStyle} disabled={busy || preparingSources} onStartChange={setStartTime} onEndChange={setEndTime} onTimeChange={setPreviewTime} overlay={overlay} dimensions={outputDimensions} onMoveOverlay={moveOverlay} /> : <ImageSequencePreview frames={images} selected={selectedFrame} onSelect={setSelectedFrame} dimensions={outputDimensions} settings={settings} stageStyle={stageStyle} disabled={busy || preparingSources} overlay={overlay} onMoveOverlay={moveOverlay} />}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {mode === "video" && video && <><span>{formatDuration(video.duration)} source</span><span aria-hidden="true">·</span><span>Clip {formatTime(clipEnd - clipStart)}</span></>}
                    {mode === "images" && images.length > 0 && <><span>Frame {selectedFrame + 1} of {images.length}</span><span aria-hidden="true">·</span><span>{(images.reduce((total, frame) => total + frame.duration, 0) / 1000).toFixed(2)}s total</span></>}
                    {!video && mode === "video" && <span>MP4 or WebM · up to 10 seconds per GIF</span>}
                    {!images.length && mode === "images" && <span>2–30 images · one shared frame duration</span>}
                  </div>
                  {(mode === "video" && video || mode === "images" && images.length > 0) && (
                    <div className="flex items-center gap-2">
                      {mode === "video" && <Button variant="outline" size="sm" onClick={() => videoInputRef.current?.click()} disabled={busy || preparingSources}>Replace</Button>}
                      {mode === "images" && <Button variant="outline" size="sm" onClick={() => imageInputRef.current?.click()} disabled={busy || preparingSources}>Replace images</Button>}
                      <Button variant="ghost" size="sm" onClick={clearCurrentSource} disabled={busy || preparingSources}><Trash2 data-icon="inline-start" /> Clear</Button>
                    </div>
                  )}
                </div>

                {mode === "images" && images.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Image sequence preview">
                    {images.map((image, index) => (
                      <button
                        key={image.id}
                        type="button"
                        onClick={() => setSelectedFrame(index)}
                        aria-label={`Show frame ${index + 1}`}
                        aria-pressed={selectedFrame === index}
                        disabled={busy}
                        className={`relative size-16 shrink-0 overflow-hidden rounded-[var(--radius-control)] border bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${selectedFrame === index ? "border-primary ring-2 ring-primary/30" : "border-border"}`}
                      >
                        <Image src={image.url} alt="" fill unoptimized className="object-contain" sizes="64px" />
                        <span className="absolute bottom-0 left-0 right-0 bg-black/60 py-0.5 text-center text-[10px] font-medium text-white">{index + 1}</span>
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {generated && <GeneratedGifResult generated={generated} onDownload={downloadGif} />}
          </div>

          <div data-gif-settings-sidebar className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Edit GIF</CardTitle>
                <CardDescription>Adjust the timing and output for your GIF.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {preparingSources && <div className="flex items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Loading media…</p><Button type="button" size="sm" variant="outline" onClick={() => sourcePreparation.current?.abort()}>Cancel loading</Button></div>}
                <Tabs value={mode} onValueChange={onModeChange}>
                  <TabsList className="grid h-10 w-full grid-cols-2">
                    <TabsTrigger value="video" disabled={busy || preparingSources}><FileVideo data-icon="inline-start" /> From video</TabsTrigger>
                    <TabsTrigger value="images" disabled={busy || preparingSources}><Images data-icon="inline-start" /> From images</TabsTrigger>
                  </TabsList>
                  <TabsContent value="video" className="mt-4 space-y-4 outline-none">
                    {!video ? (
                      <button type="button" onClick={() => videoInputRef.current?.click()} disabled={preparingSources || busy} className="flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-border bg-muted/30 p-4 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60">
                        {preparingSources ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <FileVideo className="size-5" aria-hidden="true" />}
                        <span className="font-medium text-foreground">{preparingSources ? "Loading video…" : "Choose video"}</span>
                        <span className="text-xs">MP4 or WebM, up to {formatBytes(MAX_VIDEO_BYTES)}</span>
                      </button>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-muted/30 p-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FileVideo className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <div className="min-w-0"><p className="truncate text-sm font-medium">{video.file.name}</p><p className="text-xs text-muted-foreground">{formatDuration(video.duration)} · {formatBytes(video.file.size)}</p></div>
                          </div>
                        </div>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="images" className="mt-4 space-y-4 outline-none">
                    {images.length === 0 ? (
                      <button type="button" onClick={() => imageInputRef.current?.click()} disabled={preparingSources || busy} className="flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-border bg-muted/30 p-4 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60">
                        {preparingSources ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <FileImage className="size-5" aria-hidden="true" />}
                        <span className="font-medium text-foreground">{preparingSources ? "Loading images…" : "Choose images"}</span>
                        <span className="text-xs">2–{MAX_IMAGE_FRAMES} PNG, JPEG, or WebP files</span>
                      </button>
                    ) : (
                      <div className="space-y-3">
                        <Button type="button" variant="outline" className="w-full" onClick={() => addImageInputRef.current?.click()} disabled={busy || preparingSources || images.length >= MAX_IMAGE_FRAMES}><Plus data-icon="inline-start" /> Add images</Button>
                        <p className="text-xs text-muted-foreground">{images.length} of {MAX_IMAGE_FRAMES} frames · {formatBytes(images.reduce((total, frame) => total + frame.file.size, 0))} of {formatBytes(MAX_TOTAL_IMAGE_BYTES)}</p>
                        <DragDropProvider onDragEnd={handleImageDragEnd}>
                          <div className="space-y-2 pr-1" role="list" aria-label="Image frame order">
                            {images.map((image, index) => (
                              <SortableImageFrameRow
                                key={image.id}
                                image={image}
                                index={index}
                                count={images.length}
                                disabled={busy || preparingSources}
                                onMoveTo={(position) => moveImage(index, position)}
                                onDuplicate={() => duplicateImage(index)}
                                onRemove={() => removeImage(index)}
                                canDuplicate={canDuplicateImage(image)}
                                sharedDuration={settings.frameDuration}
                                onDurationChange={(duration) => setImageDuration(image.id, duration)}
                              />
                            ))}
                          </div>
                        </DragDropProvider>
                        <p className="text-xs text-muted-foreground">Drag a frame or choose its position. The sequence can contain up to {MAX_IMAGE_FRAMES} frames; file size and pixel limits also apply.</p>
                        <Field label="Shared duration" hint={`${settings.frameDuration} ms`}>
                          <div className="flex items-center gap-3">
                            <input aria-label="Shared duration" type="range" min={MIN_FRAME_DURATION} max={MAX_FRAME_DURATION} step={10} value={settings.frameDuration} onChange={(event) => updateSettings({ frameDuration: Number(event.target.value) })} className={rangeClassName} disabled={busy || preparingSources} />
                            <FrameDurationInput label="Shared duration in milliseconds" value={settings.frameDuration} onChange={(duration) => updateSettings({ frameDuration: duration })} disabled={busy || preparingSources} />
                          </div>
                        </Field>
                        <Button type="button" variant="outline" size="sm" onClick={applyDurationToAll} disabled={busy || preparingSources}>Apply to all frames</Button>
                        <p className="text-xs text-muted-foreground">New frames use the shared duration. Apply it to all frames or set each frame separately.</p>
                      </div>
                    )}
                  </TabsContent>
                </Tabs>

                <SourceLimits mode={mode} />
                <TextOverlayControls value={overlay} duration={outputDuration} disabled={busy || preparingSources} onChange={updateOverlay} />

                <div className="border-t border-border pt-4">
                  <h3 className="mb-3 text-sm font-medium">Output</h3>
                  <div className="space-y-3">
                    <Field label="Export preset">
                      <select aria-label="Export preset" value={preset} disabled={busy || preparingSources} className={selectClassName} onChange={(event) => {
                        const value = EXPORT_PRESETS[event.target.value as keyof typeof EXPORT_PRESETS];
                        if (value) updateSettings({ outputSize: value.outputSize, ...(mode === "video" ? { fps: value.fps } : {}) });
                      }}>
                        {preset === "custom" && <option value="custom">Custom</option>}
                        {Object.entries(EXPORT_PRESETS).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
                      </select>
                    </Field>
                    <p className="text-xs text-muted-foreground">Smaller files use fewer pixels{mode === "video" ? " and frames" : ""}; higher quality can take longer and use more space.</p>
                    <p className="text-xs text-muted-foreground">Keep this tab open while exporting. Background tabs may process more slowly.</p>
                    <div className="rounded-[var(--radius-control)] border border-border bg-muted/30 p-3 text-sm">
                      <p>{outputDimensions.width} × {outputDimensions.height} px · {frameCount} frames</p>
                      <p className="mt-1 text-xs text-muted-foreground">{sizeEstimate !== null ? `Rough estimate: ${formatBytes(sizeEstimate)}. Actual size can vary greatly with content and settings.` : "File size depends on the content and is shown after export."}</p>
                    </div>
                    <Field label="Aspect ratio">
                      <select aria-label="Aspect ratio" value={settings.aspect} onChange={(event) => updateSettings({ aspect: event.target.value as GifAspect })} className={selectClassName} disabled={busy}>
                        <option value="original">Original</option><option value="square">Square</option><option value="portrait">Portrait · 4:5</option><option value="landscape">Landscape · 16:9</option>
                      </select>
                    </Field>
                    {settings.aspect !== "original" && (
                      <Field label="Fit">
                        <select aria-label="Crop or fit" value={settings.fit} onChange={(event) => updateSettings({ fit: event.target.value as GifFit })} className={selectClassName} disabled={busy}>
                          <option value="cover">Fill frame · crop edges</option><option value="contain">Fit whole image · add white space</option>
                        </select>
                      </Field>
                    )}
                    {settings.aspect !== "original" && settings.fit === "cover" && (mode === "video" && video ? (
                      <CropPositionEditor url={video.url} kind="video" source={video} time={previewTime} settings={settings} disabled={busy || preparingSources} onChange={updateSettings} />
                    ) : shownImage ? (
                      <CropPositionEditor url={shownImage.url} kind="image" source={shownImage} time={0} settings={settings} disabled={busy || preparingSources} onChange={updateSettings} />
                    ) : null)}
                    <details className="rounded-[var(--radius-control)] border border-border">
                      <summary className="cursor-pointer px-3 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">More output settings</summary>
                      <div className="space-y-3 border-t border-border p-3">
                    {mode === "video" && <Field label="Frame rate" hint={`${settings.fps} fps`}>
                      <input aria-label="Frame rate" type="range" min={MIN_VIDEO_FPS} max={MAX_VIDEO_FPS} step={1} value={settings.fps} onChange={(event) => updateSettings({ fps: Number(event.target.value) })} className={rangeClassName} disabled={busy || preparingSources} />
                    </Field>}
                    <Field label="Maximum size" hint="No upscaling">
                      <select aria-label="Maximum output size" value={settings.outputSize} onChange={(event) => updateSettings({ outputSize: Number(event.target.value) as GifSettings["outputSize"] })} className={selectClassName} disabled={busy}>
                        <option value={320}>Small · 320 px</option><option value={480}>Medium · 480 px</option><option value={MAX_OUTPUT_DIMENSION}>Large · {MAX_OUTPUT_DIMENSION} px</option>
                      </select>
                    </Field>
                    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border px-3 py-2.5 text-sm">
                      <span><span className="block font-medium">Loop forever</span><span className="text-xs text-muted-foreground">Turn off to play once.</span></span>
                      <input type="checkbox" checked={settings.loop} onChange={(event) => updateSettings({ loop: event.target.checked })} className="size-4 accent-primary" disabled={busy} />
                    </label>
                    <p className="text-xs text-muted-foreground">GIF uses up to 256 colors per frame. Transparent areas are filled with white.</p>
                      </div>
                    </details>
                  </div>
                </div>

                {error && <p className="rounded-[var(--radius-control)] border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
                {notice && !error && <p className="text-sm text-muted-foreground" role="status">{notice}</p>}

                <div className="hidden lg:block">
                  {busy ? (
                    <div className="space-y-3 rounded-[var(--radius-control)] border border-border bg-muted/30 p-3" role="status" aria-live="polite">
                      <div className="flex items-center gap-2 text-sm font-medium"><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />{status || "Creating GIF…"}</div>
                      {progress !== null && <div className="space-y-1"><div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progress}%` }} /></div><p className="text-right text-xs text-muted-foreground">{progress}%</p></div>}
                      <Button variant="outline" className="w-full" onClick={cancelExport}>Cancel</Button>
                    </div>
                  ) : (
                    <Button className="w-full" size="lg" onClick={createGif} disabled={!canCreate || preparingSources}>
                      <Sparkles data-icon="inline-start" /> {generated ? "Create new GIF" : "Create GIF"}
                    </Button>
                  )}
                </div>
                {!canCreate && !busy && !preparingSources && (
                  <p className="text-center text-xs text-muted-foreground">{mode === "video" ? "Add a video and select a clip with at least two frames." : "Add at least two images to create a GIF."}</p>
                )}
              </CardContent>
            </Card>

            <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
              <RotateCcw className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <p>Source files are held in memory while this page is open. Leaving the page clears your current edit.</p>
            </div>
          </div>
        </div>}

      </main>
      {hasSource && <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-control)] lg:hidden">
        <div className="mx-auto flex w-full max-w-xl items-center gap-3">
          {busy ? (
            <div className="flex min-w-0 flex-1 items-center gap-3" role="status" aria-live="polite">
              <LoaderCircle className="size-4 shrink-0 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{status || "Creating GIF…"}</p>
                {progress !== null && <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progress}%` }} /></div>}
              </div>
            </div>
          ) : generated && !generated.outdated ? (
            <><Button className="min-w-0 flex-1" size="lg" onClick={downloadGif}><Download data-icon="inline-start" /> Download</Button><Button className="min-w-0 flex-1" variant="outline" size="lg" onClick={createGif} disabled={!canCreate || preparingSources}>Create again</Button></>
          ) : (
            <Button className="w-full" size="lg" onClick={createGif} disabled={!canCreate || preparingSources}>
              <Sparkles data-icon="inline-start" /> {generated ? "Create new GIF" : "Create GIF"}
            </Button>
          )}
          {busy && <Button variant="outline" onClick={cancelExport}>Cancel</Button>}
        </div>
      </div>}
    </div>
  );
}
