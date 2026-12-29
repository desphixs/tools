"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { getAspectRatio, type Dimensions, type GifSettings } from "./model";

type Props = {
  url: string;
  kind: "video" | "image";
  source: Dimensions;
  time: number;
  settings: GifSettings;
  disabled: boolean;
  onChange: (position: { cropX: number; cropY: number }) => void;
};

export function CropPositionEditor({ url, kind, source, time, settings, disabled, onChange }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const sourceRatio = source.width / source.height;
  const targetRatio = getAspectRatio(settings.aspect, source.width, source.height);
  const cropWidth = Math.min(1, targetRatio / sourceRatio);
  const cropHeight = Math.min(1, sourceRatio / targetRatio);
  const left = (1 - cropWidth) * settings.cropX;
  const top = (1 - cropHeight) * settings.cropY;

  useEffect(() => {
    const video = videoRef.current;
    if (video && Number.isFinite(time) && Math.abs(video.currentTime - time) > 0.15) video.currentTime = time;
  }, [time, url]);

  const move = (clientX: number, clientY: number) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;
    onChange({
      cropX: cropWidth < 1 ? Math.max(0, Math.min(1, (x - cropWidth / 2) / (1 - cropWidth))) : settings.cropX,
      cropY: cropHeight < 1 ? Math.max(0, Math.min(1, (y - cropHeight / 2) / (1 - cropHeight))) : settings.cropY,
    });
  };

  return <details className="rounded-[var(--radius-control)] border border-border">
    <summary className="cursor-pointer px-3 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Adjust crop position</summary>
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs text-muted-foreground">Move the frame to choose what stays in the GIF.</p>
      <div ref={frameRef} className="relative mx-auto w-full max-w-64 overflow-hidden bg-muted" style={{ aspectRatio: `${source.width} / ${source.height}` }}>
        {kind === "video" ? <video ref={videoRef} key={url} src={url} muted playsInline preload="auto" onLoadedMetadata={(event) => { event.currentTarget.currentTime = time; }} className="absolute inset-0 h-full w-full" aria-hidden="true" /> : <img src={url} alt="" className="absolute inset-0 h-full w-full" />}
        <div aria-hidden="true" className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_999px_rgba(0,0,0,0.55)]" style={{ left: `${left * 100}%`, top: `${top * 100}%`, width: `${cropWidth * 100}%`, height: `${cropHeight * 100}%` }} />
        <div aria-hidden="true" className={`absolute inset-0 touch-none ${disabled ? "cursor-default" : "cursor-move"}`} onPointerDown={(event) => { if (disabled) return; event.currentTarget.setPointerCapture(event.pointerId); move(event.clientX, event.clientY); }} onPointerMove={(event) => { if (!disabled && event.currentTarget.hasPointerCapture(event.pointerId)) move(event.clientX, event.clientY); }} />
      </div>
      {cropWidth < 1 && <label className="block space-y-1 text-xs font-medium">Horizontal position <span className="font-normal text-muted-foreground">{Math.round(settings.cropX * 100)}%</span><input type="range" min="0" max="100" value={Math.round(settings.cropX * 100)} disabled={disabled} onChange={(event) => onChange({ cropX: Number(event.target.value) / 100, cropY: settings.cropY })} className="h-6 w-full accent-primary" /></label>}
      {cropHeight < 1 && <label className="block space-y-1 text-xs font-medium">Vertical position <span className="font-normal text-muted-foreground">{Math.round(settings.cropY * 100)}%</span><input type="range" min="0" max="100" value={Math.round(settings.cropY * 100)} disabled={disabled} onChange={(event) => onChange({ cropX: settings.cropX, cropY: Number(event.target.value) / 100 })} className="h-6 w-full accent-primary" /></label>}
      {cropWidth === 1 && cropHeight === 1 && <p className="text-xs text-muted-foreground">The source already matches this aspect ratio.</p>}
      <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => onChange({ cropX: 0.5, cropY: 0.5 })}>Center crop</Button>
    </div>
  </details>;
}
