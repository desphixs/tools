"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Dimensions, GifSettings } from "./model";
import { drawMediaFrame } from "./render";
import { TextOverlayPreview } from "./text-overlay-preview";
import type { TextOverlay } from "./text-overlay";

type PreviewFrame = Dimensions & { id: string; image: HTMLImageElement; duration: number };

type Props = {
  frames: PreviewFrame[];
  selected: number;
  onSelect: (index: number) => void;
  dimensions: Dimensions;
  settings: GifSettings;
  stageStyle: CSSProperties;
  disabled: boolean;
  overlay: TextOverlay;
  onMoveOverlay: (x: number, y: number) => void;
};

export function ImageSequencePreview({ frames, selected, onSelect, dimensions, settings, stageStyle, disabled, overlay, onMoveOverlay }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const frame = frames[selected] ?? frames[0];

  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (context && frame) drawMediaFrame(context, frame.image, frame, settings);
  }, [frame, settings, dimensions.width, dimensions.height]);

  useEffect(() => {
    if (!playing || disabled || !frame || frames.length < 2) return;
    const timer = window.setTimeout(() => {
      if (selected < frames.length - 1) onSelect(selected + 1);
      else if (settings.loop) onSelect(0);
      else setPlaying(false);
    }, frame.duration);
    return () => window.clearTimeout(timer);
  }, [playing, disabled, frame, frames.length, selected, onSelect, settings.loop]);

  useEffect(() => {
    if (disabled || frames.length < 2) setPlaying(false);
  }, [disabled, frames.length]);

  return <div className="space-y-3">
    <div className="overflow-hidden rounded-[var(--radius-control)] border border-border bg-muted/40 p-2 sm:p-4">
      <div className="relative mx-auto flex max-w-3xl overflow-hidden rounded-[calc(var(--radius-control)-2px)] bg-white" style={stageStyle}>
        <canvas ref={canvasRef} width={dimensions.width} height={dimensions.height} role="img" aria-label={`Preview of frame ${selected + 1} of ${frames.length}`} className="h-full w-full" />
        <TextOverlayPreview overlay={overlay} dimensions={dimensions} timeMs={frames.slice(0, selected).reduce((total, item) => total + item.duration, 0)} disabled={disabled} onMove={onMoveOverlay} />
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" size="sm" disabled={disabled || frames.length < 2} onClick={() => {
        if (playing) setPlaying(false);
        else {
          if (!settings.loop && selected === frames.length - 1) onSelect(0);
          setPlaying(true);
        }
      }}>{playing ? <Pause data-icon="inline-start" /> : <Play data-icon="inline-start" />}{playing ? "Pause" : "Play sequence"}</Button>
      <span className="text-xs text-muted-foreground">Preview may differ from the GIF in color.</span>
    </div>
  </div>;
}
