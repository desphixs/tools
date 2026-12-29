"use client";

import { useEffect, useRef, useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getScreenshotSpec, getSpecDimensions } from "../catalog";
import type { GalleryProject, GalleryScreen } from "../model";
import { drawGalleryScreen, inspectCrop, inspectResolution } from "../render";

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load image"));
    image.src = url;
  });
}

function GalleryThumbnail({ project, screen, sourceUrl, backgroundUrl }: { project: GalleryProject; screen: GalleryScreen; sourceUrl?: string; backgroundUrl?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    let cancelled = false;
    const draw = async () => {
      setState("loading");
      try {
        if (!sourceUrl || (project.style.background === "image" && !backgroundUrl)) throw new Error("Missing image");
        const spec = getScreenshotSpec(project.specId);
        if (!spec) throw new Error("Missing output size");
        const dimensions = getSpecDimensions(spec, project.orientation);
        const [image, background] = await Promise.all([loadImage(sourceUrl), project.style.background === "image" && backgroundUrl ? loadImage(backgroundUrl) : Promise.resolve(undefined)]);
        if (cancelled) return;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d", { alpha: false });
        if (!canvas || !ctx) throw new Error("Canvas unavailable");
        const scale = Math.min(320 / dimensions.width, 440 / dimensions.height, 1);
        canvas.width = Math.max(1, Math.round(dimensions.width * scale));
        canvas.height = Math.max(1, Math.round(dimensions.height * scale));
        ctx.scale(canvas.width / dimensions.width, canvas.height / dimensions.height);
        drawGalleryScreen(ctx, project, screen, { image, width: screen.width, height: screen.height }, dimensions.width, dimensions.height, background ? { image: background, width: background.naturalWidth, height: background.naturalHeight } : undefined);
        setState("ready");
      } catch { if (!cancelled) setState("error"); }
    };
    void draw();
    return () => { cancelled = true; };
  }, [project, screen, sourceUrl, backgroundUrl]);

  return <div className="relative flex min-h-40 items-center justify-center overflow-hidden rounded-[var(--radius-control)] bg-workspace p-3">
    <canvas ref={canvasRef} aria-hidden="true" className={`max-h-80 max-w-full rounded-sm shadow-[var(--shadow-control)] ${state === "ready" ? "block" : "hidden"}`} />
    {state !== "ready" && <span className="text-xs text-muted-foreground">{state === "loading" ? "Preparing preview…" : "Preview unavailable"}</span>}
  </div>;
}

export function GalleryOverview({ project, imageUrls, selectedId, onEdit, onClose, onPresent }: { project: GalleryProject; imageUrls: Record<string, string>; selectedId: string | null; onEdit: (id: string) => void; onClose: () => void; onPresent: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); }, []);
  const spec = getScreenshotSpec(project.specId);
  const dimensions = spec ? getSpecDimensions(spec, project.orientation) : { width: 1179, height: 2556 };
  const backgroundUrl = project.style.backgroundAssetId ? imageUrls[project.style.backgroundAssetId] : undefined;
  return <section aria-labelledby="gallery-overview-title" className="min-w-0 rounded-[var(--radius-card)] border border-border bg-card p-4 sm:p-6">
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div><h2 ref={headingRef} tabIndex={-1} id="gallery-overview-title" className="text-lg font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Gallery overview</h2><p className="mt-1 text-sm text-muted-foreground">Review the story in order. Choose a screen to edit it.</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={onPresent}><Eye data-icon="inline-start" /> Present</Button><Button variant="outline" onClick={onClose}>Back to editor</Button></div>
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {project.screens.map((screen, index) => {
        const crop = inspectCrop(screen, dimensions.width, dimensions.height);
        const lowResolution = inspectResolution(screen, dimensions.width, dimensions.height);
        return <button key={screen.id} type="button" onClick={() => onEdit(screen.id)} aria-label={`Edit screen ${index + 1}, ${screen.name}${crop ? ", may be cropped" : ""}${lowResolution ? ", low resolution" : ""}`} className={`min-w-0 rounded-[var(--radius-control)] border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${selectedId === screen.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}>
          <GalleryThumbnail project={project} screen={screen} sourceUrl={imageUrls[screen.assetId]} backgroundUrl={backgroundUrl} />
          <span className="mt-2 block text-xs font-semibold">Screen {index + 1}{selectedId === screen.id ? " · Selected" : ""}</span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{screen.name}</span>
          {(crop || lowResolution) && <span className="mt-1 block text-xs text-warning-foreground">{[crop ? "Check crop" : "", lowResolution ? "Low resolution" : ""].filter(Boolean).join(" · ")}</span>}
        </button>;
      })}
    </div>
  </section>;
}
