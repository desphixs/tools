"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadExportVideo, seekVideoFrame } from "./media";
import { formatTime, MAX_VIDEO_CLIP_SECONDS, type Dimensions, type GifSettings } from "./model";
import { TextOverlayPreview } from "./text-overlay-preview";
import type { TextOverlay } from "./text-overlay";

type Props = {
  url: string;
  duration: number;
  start: number;
  end: number;
  settings: GifSettings;
  stageStyle: React.CSSProperties;
  disabled: boolean;
  onStartChange: (time: number) => void;
  onEndChange: (time: number) => void;
  onTimeChange: (time: number) => void;
  overlay: TextOverlay;
  dimensions: Dimensions;
  onMoveOverlay: (x: number, y: number) => void;
};

function TimeInput({ label, value, min, max, disabled, onChange }: { label: string; value: number; min: number; max: number; disabled: boolean; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState(value.toFixed(2));
  useEffect(() => setDraft(value.toFixed(2)), [value]);
  return <label className="block space-y-1 text-xs font-medium">{label}
    <Input type="number" min={min} max={max} step={0.05} value={draft} disabled={disabled} onChange={(event) => setDraft(event.target.value)} onBlur={() => { const next = Number(draft); if (draft.trim() && Number.isFinite(next)) onChange(Math.max(min, Math.min(max, next))); else setDraft(value.toFixed(2)); }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
  </label>;
}

export function VideoClipEditor({ url, duration, start, end, settings, stageStyle, disabled, onStartChange, onEndChange, onTimeChange, overlay, dimensions, onMoveOverlay }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(start);
  const [playing, setPlaying] = useState(false);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const rangeRef = useRef({ start, end });
  rangeRef.current = { start, end };

  const seek = useCallback((next: number) => {
    const value = Math.max(0, Math.min(duration, next));
    if (videoRef.current) videoRef.current.currentTime = Math.min(value, Math.max(0, duration - 0.001));
    setTime(value);
    onTimeChange(value);
  }, [duration, onTimeChange]);

  useEffect(() => {
    setTime(start);
    onTimeChange(start);
    if (videoRef.current) videoRef.current.currentTime = start;
  }, [url]); // A new source starts at its selected beginning.

  useEffect(() => {
    const controller = new AbortController();
    let source: HTMLVideoElement | null = null;
    setThumbnails([]);
    void (async () => {
      try {
        source = await loadExportVideo(url, controller.signal);
        const canvas = document.createElement("canvas");
        canvas.width = 120;
        canvas.height = 68;
        const context = canvas.getContext("2d");
        if (!context) return;
        const images: string[] = [];
        for (let index = 0; index < 10; index++) {
          await seekVideoFrame(source, duration * index / 10, controller.signal);
          context.fillStyle = "#000";
          context.fillRect(0, 0, canvas.width, canvas.height);
          const scale = Math.min(canvas.width / source.videoWidth, canvas.height / source.videoHeight);
          const width = source.videoWidth * scale;
          const height = source.videoHeight * scale;
          context.drawImage(source, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
          images.push(canvas.toDataURL("image/jpeg", 0.65));
          if (!controller.signal.aborted) setThumbnails([...images]);
        }
      } catch {
        // The timeline remains usable when thumbnails cannot be decoded.
      } finally {
        if (source) { source.pause(); source.removeAttribute("src"); source.load(); }
      }
    })();
    return () => { controller.abort(); };
  }, [url, duration]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let lastUpdate = 0;
    const tick = (now: number) => {
      const video = videoRef.current;
      if (!video) return;
      const range = rangeRef.current;
      if (video.currentTime >= range.end || video.currentTime < range.start) video.currentTime = range.start;
      if (now - lastUpdate >= 100) {
        setTime(video.currentTime);
        onTimeChange(video.currentTime);
        lastUpdate = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, onTimeChange]);

  const timeAtPointer = (clientX: number) => {
    const rect = timelineRef.current?.getBoundingClientRect();
    return rect ? Math.max(0, Math.min(duration, (clientX - rect.left) / rect.width * duration)) : 0;
  };
  const changeHandle = (kind: "start" | "end", requested: number) => {
    if (kind === "start") {
      const next = Math.max(0, Math.min(duration - 0.05, requested));
      onStartChange(next);
      seek(next);
    } else {
      const next = Math.max(start + 0.05, Math.min(duration, start + MAX_VIDEO_CLIP_SECONDS, requested));
      onEndChange(next);
      seek(Math.max(start, next - 0.001));
    }
  };
  const handleKey = (event: React.KeyboardEvent<HTMLButtonElement>, kind: "start" | "end") => {
    const current = kind === "start" ? start : end;
    const step = event.shiftKey ? 1 : 0.1;
    const next = event.key === "ArrowLeft" || event.key === "ArrowDown" ? current - step : event.key === "ArrowRight" || event.key === "ArrowUp" ? current + step : event.key === "Home" ? (kind === "start" ? 0 : start + 0.05) : event.key === "End" ? (kind === "start" ? duration - 0.05 : Math.min(duration, start + MAX_VIDEO_CLIP_SECONDS)) : null;
    if (next !== null) { event.preventDefault(); changeHandle(kind, next); }
  };
  const percent = (value: number) => `${Math.max(0, Math.min(100, value / duration * 100))}%`;

  return <div className="space-y-4">
    <div className="overflow-hidden rounded-[var(--radius-control)] border border-border bg-muted/40 p-2 sm:p-4">
      <div className="relative mx-auto flex max-w-3xl overflow-hidden rounded-[calc(var(--radius-control)-2px)] bg-white" style={stageStyle}>
        <video ref={videoRef} key={url} src={url} muted playsInline preload="auto" aria-label="Selected clip preview" className="h-full w-full" style={{ objectFit: settings.aspect === "original" ? "contain" : settings.fit, objectPosition: `${settings.cropX * 100}% ${settings.cropY * 100}%` }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { if (videoRef.current) { videoRef.current.currentTime = rangeRef.current.start; void videoRef.current.play().catch(() => setPlaying(false)); } }} onTimeUpdate={(event) => { if (!playing) { setTime(event.currentTarget.currentTime); onTimeChange(event.currentTarget.currentTime); } }} />
        <TextOverlayPreview overlay={overlay} dimensions={dimensions} timeMs={Math.max(0, time - start) * 1000} disabled={disabled} onMove={onMoveOverlay} />
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => { const video = videoRef.current; if (!video) return; if (!video.paused) video.pause(); else { if (video.currentTime < start || video.currentTime >= end) seek(start); void video.play().catch(() => setPlaying(false)); } }}>
        {playing ? <Pause data-icon="inline-start" /> : <Play data-icon="inline-start" />}{playing ? "Pause" : "Play clip"}
      </Button>
      <span className="text-sm tabular-nums text-muted-foreground">{formatTime(time)} / {formatTime(duration)}</span>
      <span className="text-xs text-muted-foreground">Preview may differ from the GIF in color and frame rate.</span>
    </div>
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium">Clip range</h3><span className="text-xs tabular-nums text-muted-foreground">{formatTime(end - start)} selected · up to {MAX_VIDEO_CLIP_SECONDS}s</span></div>
      <div ref={timelineRef} className="relative mx-3 h-16 cursor-pointer select-none rounded-[var(--radius-control)] bg-muted" onClick={(event) => { if (!disabled) seek(timeAtPointer(event.clientX)); }}>
        <div className="absolute inset-0 flex overflow-hidden rounded-[var(--radius-control)]" aria-hidden="true">{Array.from({ length: 10 }, (_, index) => <div key={index} className="min-w-0 flex-1 bg-muted">{thumbnails[index] && <img src={thumbnails[index]} alt="" className="h-full w-full object-cover" />}</div>)}</div>
        <div className="pointer-events-none absolute inset-y-0 left-0 bg-background/70" style={{ width: percent(start) }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 bg-background/70" style={{ width: percent(duration - end) }} />
        <div className="pointer-events-none absolute inset-y-0 border-y-2 border-primary" style={{ left: percent(start), right: percent(duration - end) }} />
        <div className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-foreground" style={{ left: percent(time) }} />
        {(["start", "end"] as const).map((kind) => <button key={kind} type="button" role="slider" aria-label={`Clip ${kind}`} aria-valuemin={kind === "start" ? 0 : start + 0.05} aria-valuemax={kind === "start" ? duration - 0.05 : Math.min(duration, start + MAX_VIDEO_CLIP_SECONDS)} aria-valuenow={kind === "start" ? start : end} aria-valuetext={formatTime(kind === "start" ? start : end)} disabled={disabled} onKeyDown={(event) => handleKey(event, kind)} onPointerDown={(event) => { event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); changeHandle(kind, timeAtPointer(event.clientX)); }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) changeHandle(kind, timeAtPointer(event.clientX)); }} onClick={(event) => event.stopPropagation()} className="absolute top-0 z-20 flex h-16 w-6 -translate-x-1/2 touch-none items-center justify-center rounded-[var(--radius-control)] bg-primary text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50" style={{ left: percent(kind === "start" ? start : end) }}><span aria-hidden="true" className="h-5 w-1 rounded-full bg-current" /></button>)}
      </div>
      <div className="flex justify-between text-xs tabular-nums text-muted-foreground"><span>0:00</span><span>{formatTime(duration)}</span></div>
      <label className="block text-xs font-medium">Playhead <span className="font-normal tabular-nums text-muted-foreground">{formatTime(time)}</span><input type="range" min={0} max={duration} step={0.05} value={Math.min(time, duration)} disabled={disabled} onChange={(event) => seek(Number(event.target.value))} className="h-6 w-full accent-primary" /></label>
      <div className="grid grid-cols-2 gap-3"><TimeInput label="Start (seconds)" value={start} min={0} max={Math.max(0, duration - 0.05)} disabled={disabled} onChange={(value) => changeHandle("start", value)} /><TimeInput label="End (seconds)" value={end} min={start + 0.05} max={Math.min(duration, start + MAX_VIDEO_CLIP_SECONDS)} disabled={disabled} onChange={(value) => changeHandle("end", value)} /></div>
    </div>
  </div>;
}
