"use client";
/* eslint-disable @next/next/no-img-element -- The preview is a locally encoded blob URL. */

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { CollageComposition } from "./model";
import { renderComposition, type LoadedImage } from "./render";

type Format = "png" | "jpeg";

function encode(canvas: HTMLCanvasElement, format: Format, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The image could not be encoded. Try a smaller canvas or another format.")), format === "jpeg" ? "image/jpeg" : "image/png", quality / 100);
    } catch { reject(new Error("The image could not be encoded. Try a smaller canvas or another format.")); }
  });
}

function fileSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ExportDialog({ composition, resolveImages, onClose, onDownload, onChangeSize }: {
  composition: CollageComposition;
  resolveImages: (composition: CollageComposition) => Promise<Map<string, LoadedImage>>;
  onClose: () => void;
  onDownload: () => void;
  onChangeSize: () => void;
}) {
  const [format, setFormat] = useState<Format>("png");
  const [quality, setQuality] = useState(92);
  const [preview, setPreview] = useState("");
  const [encoded, setEncoded] = useState<Blob | null>(null);
  const [estimate, setEstimate] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const imagePromiseRef = useRef<Promise<Map<string, LoadedImage>> | null>(null);
  const encodeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const empty = composition.cells.filter((cell) => !cell.assetId).length;

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    const timer = window.setTimeout(() => {
      encodeQueueRef.current = encodeQueueRef.current.catch(() => undefined).then(async () => {
        try {
          if (cancelled) return;
          const images = await (imagePromiseRef.current ??= resolveImages(composition));
          if (cancelled) return;
          const canvas = document.createElement("canvas");
          renderComposition(canvas, composition, images, null, false, format === "jpeg" ? "#ffffff" : undefined);
          const factor = Math.min(1, 720 / Math.max(canvas.width, canvas.height));
          const sample = document.createElement("canvas");
          sample.width = Math.max(1, Math.round(canvas.width * factor));
          sample.height = Math.max(1, Math.round(canvas.height * factor));
          const context = sample.getContext("2d");
          if (!context) throw new Error("Preview is unavailable. Try a smaller canvas or reload the editor.");
          context.drawImage(canvas, 0, 0, sample.width, sample.height);
          const sampleBlob = await encode(sample, format, quality);
          if (cancelled) return;
          const sampleUrl = URL.createObjectURL(sampleBlob);
          urls.push(sampleUrl);
          setPreview(sampleUrl);
          setEstimate(Math.round(sampleBlob.size * canvas.width * canvas.height / (sample.width * sample.height)));
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
          if (cancelled) return;
          const blob = await encode(canvas, format, quality);
          if (cancelled) return;
          const outputUrl = URL.createObjectURL(blob);
          urls.push(outputUrl);
          setPreview(outputUrl);
          setEncoded(blob);
        } catch (cause) {
          if (!cancelled) setError(cause instanceof Error && /missing|replace|smaller|reload|encode/i.test(cause.message) ? cause.message : "Could not prepare the image. Try a smaller canvas or reload the editor.");
        }
      });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [composition, format, quality, resolveImages]);

  const download = () => {
    if (!encoded) return;
    const url = URL.createObjectURL(encoded);
    const link = document.createElement("a");
    link.href = url;
    link.download = `collage-${composition.canvas.width}x${composition.canvas.height}.${format === "jpeg" ? "jpg" : "png"}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onDownload();
  };

  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
    <DialogHeader><DialogTitle>Export image</DialogTitle><DialogDescription>Preview the finished image and choose a format.</DialogDescription></DialogHeader>
    <div className="flex min-h-36 max-h-[35dvh] items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-border bg-workspace p-2">{preview ? <img src={preview} alt="Preview of the exported collage" className="max-h-[32dvh] max-w-full object-contain" /> : <span className="text-xs text-muted-foreground">Preparing preview...</span>}</div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{composition.canvas.width} × {composition.canvas.height} pixels</span><Button size="sm" variant="ghost" onClick={onChangeSize}>Change size</Button></div>
    {empty > 0 && <p role="status" className="rounded-[var(--radius-control)] bg-muted p-3 text-xs">{empty} empty {empty === 1 ? "cell" : "cells"} will show the background. You can export or return to editing.</p>}
    <div className="grid grid-cols-2 gap-3"><label className="space-y-1 text-xs font-medium">Format<select value={format} onChange={(event) => { setEncoded(null); setPreview(""); setEstimate(null); setError(null); setFormat(event.target.value as Format); }} className="h-10 w-full rounded-[var(--radius-control)] border border-input bg-background px-2 text-sm"><option value="png">PNG</option><option value="jpeg">JPEG</option></select></label>{format === "jpeg" && <label className="space-y-1 text-xs font-medium">JPEG quality: {quality}%<input type="range" min={30} max={100} value={quality} onChange={(event) => { setEncoded(null); setPreview(""); setEstimate(null); setError(null); setQuality(Number(event.target.value)); }} className="h-10 w-full accent-primary" /></label>}</div>
    {format === "jpeg" && <p className="text-xs text-muted-foreground">JPEG replaces transparent areas with white. Choose PNG to keep transparency.</p>}
    <p role="status" className="text-xs text-muted-foreground">{error ? error : encoded ? `File size: ${fileSize(encoded.size)}` : estimate !== null ? `Rough estimate: ${fileSize(estimate)}; encoding the final image...` : "Estimating file size..."}</p>
    <DialogFooter><Button variant="outline" onClick={onClose}>Return to editing</Button><Button disabled={!encoded || Boolean(error)} onClick={download}>Download {format.toUpperCase()}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
