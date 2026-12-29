"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { getScreenshotSpec, getSpecDimensions } from "../catalog";
import type { GalleryProject } from "../model";
import { drawGalleryScreen, inspectCrop, inspectResolution } from "../render";

type ReviewItem = { id: string; index: number; name: string; warnings: string[]; blocker?: string };

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error("Image could not be loaded")); image.src = url;
  });
}

export function ExportReview({ project, urls, selectedId, mode, onClose, onEdit, onDownload }: { project: GalleryProject; urls: Record<string, string>; selectedId: string | null; mode: "current" | "set"; onClose: () => void; onEdit: (id: string) => void; onDownload: () => void }) {
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButton.current?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const spec = getScreenshotSpec(project.specId);
      const screens = mode === "current" ? project.screens.filter((screen) => screen.id === selectedId) : project.screens;
      const results: ReviewItem[] = [];
      const canvas = document.createElement("canvas");
      for (const screen of screens) {
        const item: ReviewItem = { id: screen.id, index: project.screens.findIndex((entry) => entry.id === screen.id), name: screen.name, warnings: [] };
        try {
          if (!spec) throw new Error("Output size is unavailable. Choose a supported size.");
          const { width, height } = getSpecDimensions(spec, project.orientation);
          const source = urls[screen.assetId];
          const background = project.style.backgroundAssetId ? urls[project.style.backgroundAssetId] : undefined;
          if (!source) throw new Error("Screenshot is missing. Replace it before downloading.");
          if (project.style.background === "image" && !background) throw new Error("Background image is missing. Replace it or choose a color.");
          const [image, backdrop] = await Promise.all([loadImage(source), project.style.background === "image" && background ? loadImage(background) : Promise.resolve(undefined)]);
          if (cancelled) return;
          const scale = Math.min(1, 800 / Math.max(width, height)); canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
          const ctx = canvas.getContext("2d", { alpha: false }); if (!ctx) throw new Error("Could not inspect this screen in your browser.");
          ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
          const result = drawGalleryScreen(ctx, project, screen, { image, width: screen.width, height: screen.height }, width, height, backdrop ? { image: backdrop, width: backdrop.naturalWidth, height: backdrop.naturalHeight } : undefined);
          if (inspectCrop(screen, width, height)) item.warnings.push("Check crop");
          if (inspectResolution(screen, width, height)) item.warnings.push("Source may look soft");
          if (result.textOverflow) item.warnings.push("Text may be truncated");
          if (result.unsafeElements.length) item.warnings.push("Objects extend beyond the preview guide");
        } catch (error) { item.blocker = error instanceof Error ? error.message : "Could not inspect this screen."; }
        results.push(item);
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
      canvas.width = 0; canvas.height = 0;
      if (!cancelled) setItems(results);
    };
    void run(); return () => { cancelled = true; };
  }, [project, urls, selectedId, mode]);
  const spec = getScreenshotSpec(project.specId);
  const dimensions = spec ? getSpecDimensions(spec, project.orientation) : null;
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4" onKeyDown={(event) => {
    if (event.key === "Escape") { event.preventDefault(); onClose(); }
    if (event.key !== "Tab") return;
    const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])') ?? []);
    if (!controls.length) return;
    if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls[controls.length - 1].focus(); }
    else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) { event.preventDefault(); controls[0].focus(); }
  }}>
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="export-review-title" className="flex max-h-[min(90dvh,48rem)] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-card text-card-foreground shadow-[var(--shadow-popover)]">
      <div className="flex items-start justify-between gap-4 border-b border-border p-4 sm:p-5"><div><h2 id="export-review-title" className="text-lg font-semibold">Review before download</h2><p className="mt-1 text-sm text-muted-foreground">{mode === "set" ? "Entire set" : "Current screen"} · {dimensions ? `${dimensions.width} × ${dimensions.height} px` : "Unknown size"} · {project.format.toUpperCase()}</p></div><Button ref={closeButton} variant="outline" onClick={onClose}>Close</Button></div>
      <div className="min-h-0 overflow-y-auto p-4 sm:p-5" aria-live="polite">
        {!items ? <p className="text-sm text-muted-foreground">Checking screens…</p> : <div className="space-y-2">{items.map((item) => <div key={item.id} className="flex flex-wrap items-start justify-between gap-2 rounded-[var(--radius-control)] border border-border p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{item.index + 1}. {item.name}</p><p className={`mt-1 text-xs ${item.blocker ? "text-destructive" : item.warnings.length ? "text-warning-foreground" : "text-muted-foreground"}`}>{item.blocker ? `Blocked: ${item.blocker}` : item.warnings.length ? `Review: ${item.warnings.join(" · ")}` : "No issues detected"}</p></div>{(item.blocker || item.warnings.length > 0) && <Button size="sm" variant="outline" onClick={() => onEdit(item.id)}>Edit screen</Button>}</div>)}</div>}
        <p className="mt-4 text-xs text-muted-foreground">Warnings are advisory. Review each image before uploading; this check cannot guarantee App Store approval.</p>
      </div>
      <div className="flex justify-end gap-2 border-t border-border p-4"><Button onClick={onDownload} disabled={!items || !items.length || items.some((item) => !!item.blocker)}>{mode === "set" ? "Download set" : "Download screen"}</Button></div>
    </div>
  </div>;
}
