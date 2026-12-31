"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { Keyboard, Magnet, Maximize2, MousePointer2, MoveLeft, PanelLeftClose, PanelRightClose, Pause, Play, Redo2, Scissors, Split, Trash2, Undo2, Volume2, VolumeX, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { positionedClips, splitTimeline, timelineDuration, trimOuterTimelineGaps, type VideoClip } from "@/features/shared/video-timeline";
import { TimelineTool } from "./timeline-tool";

function clock(time: number) {
  const seconds = Math.max(0, time);
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
}

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  recording: Blob;
  sourceDuration: number | null;
  hasAudio: boolean;
  clips: VideoClip[];
  onChange: (clips: VideoClip[]) => void;
  onGapChange: (gap: boolean) => void;
  disabled: boolean;
};

type Drag = { id: string; kind: "move" | "left" | "right"; x: number; original: ReturnType<typeof positionedClips>; latest: ReturnType<typeof positionedClips>; duration: number; changed: boolean };
const MIN_CLIP = 0.05;

export function RecordingTimeline({ videoRef, recording, sourceDuration, hasAudio, clips, onChange, onGapChange, disabled }: Props) {
  const [position, setPosition] = useState(0);
  const positionRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [razor, setRazor] = useState(false);
  const [selected, setSelected] = useState("");
  const [snap, setSnap] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [help, setHelp] = useState(false);
  const [past, setPast] = useState<VideoClip[][]>([]);
  const [future, setFuture] = useState<VideoClip[][]>([]);
  const [message, setMessage] = useState("");
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [waveform, setWaveform] = useState<number[]>([]);
  const laneRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const scrub = useRef(false);
  const duration = timelineDuration(clips);
  const items = positionedClips(clips);

  useEffect(() => {
    let cancelled = false;
    const url = URL.createObjectURL(recording);
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.src = url;
    const generate = async () => {
      const length = sourceDuration ?? videoRef.current?.duration;
      if (!length || !Number.isFinite(length)) return;
      const canvas = document.createElement("canvas");
      canvas.width = 120; canvas.height = 68;
      const context = canvas.getContext("2d");
      if (!context) return;
      const frames: string[] = [];
      for (let index = 0; index < 12 && !cancelled; index++) {
        const time = Math.min(length - 0.01, (index + 0.5) * length / 12);
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          video.addEventListener("seeked", done, { once: true });
          video.addEventListener("error", done, { once: true });
          video.currentTime = Math.max(0, time);
        });
        if (cancelled) return;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        frames.push(canvas.toDataURL("image/jpeg", 0.55));
      }
      if (!cancelled) setThumbnails(frames);
    };
    void generate().catch(() => undefined);
    if (hasAudio && recording.size <= 80 * 1024 * 1024 && typeof AudioContext !== "undefined") {
      const audioContext = new AudioContext();
      void recording.arrayBuffer().then((buffer) => audioContext.decodeAudioData(buffer)).then((buffer) => {
        const channel = buffer.getChannelData(0);
        const count = 800, samples: number[] = [];
        const block = Math.max(1, Math.floor(channel.length / count));
        for (let i = 0; i < count; i++) {
          let peak = 0;
          for (let j = i * block; j < Math.min(channel.length, (i + 1) * block); j += 16) peak = Math.max(peak, Math.abs(channel[j]));
          samples.push(peak);
        }
        if (!cancelled) setWaveform(samples);
      }).catch(() => undefined).finally(() => { void audioContext.close(); });
    }
    return () => { cancelled = true; video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); };
  }, [recording, sourceDuration, hasAudio, videoRef]);

  const seek = useCallback((time: number, pause = false) => {
    const value = Math.max(0, Math.min(duration, time));
    positionRef.current = value;
    setPosition(value);
    const positioned = positionedClips(clips);
    const last = positioned.at(-1);
    const clip = positioned.find((item) => value >= item.at && value < item.at + item.end - item.start) ??
      (last && value === duration && Math.abs(last.at + last.end - last.start - duration) < 0.00001 ? last : undefined);
    const video = videoRef.current;
    onGapChange(!clip);
    if (video) {
      if (pause) { video.pause(); setPlaying(false); }
      if (clip) {
        const sourceTime = Math.min(clip.end - 0.001, clip.start + value - clip.at);
        if (Math.abs(video.currentTime - sourceTime) > 0.025) video.currentTime = Math.max(0, sourceTime);
      } else video.pause();
    }
  }, [clips, duration, onGapChange, videoRef]);

  useEffect(() => { seek(positionRef.current); }, [seek]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const value = Math.min(duration, positionRef.current + (now - previous) / 1000);
      previous = now;
      if (value >= duration) { seek(duration, true); return; }
      positionRef.current = value;
      setPosition(value);
      const clip = positionedClips(clips).find((item) => value >= item.at && value < item.at + item.end - item.start);
      const video = videoRef.current;
      onGapChange(!clip);
      if (video) {
        if (!clip) video.pause();
        else {
          const target = clip.start + value - clip.at;
          if (Math.abs(video.currentTime - target) > 0.15) video.currentTime = target;
          if (video.paused) void video.play().catch(() => setPlaying(false));
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); videoRef.current?.pause(); };
  }, [playing, clips, duration, onGapChange, seek, videoRef]);

  const commitClips = (next: VideoClip[]) => {
    const firstPosition = positionedClips(next)[0]?.at ?? 0;
    if (firstPosition !== 0) {
      positionRef.current = Math.max(0, positionRef.current - firstPosition);
      setPosition(positionRef.current);
    }
    onChange(trimOuterTimelineGaps(next));
  };
  const apply = (next: VideoClip[]) => {
    if (next === clips) return;
    setPast((history) => [...history.slice(-49), clips]);
    setFuture([]);
    commitClips(next);
  };
  const undo = () => {
    const previous = past.at(-1);
    if (!previous) return;
    setPast(past.slice(0, -1)); setFuture([clips, ...future]); onChange(previous); setSelected("");
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture(future.slice(1)); setPast([...past, clips]); onChange(next); setSelected("");
  };
  const remove = () => {
    if (!selected) return;
    if (clips.length === 1) { setMessage("Keep at least one clip in the recording."); return; }
    const index = items.findIndex((clip) => clip.id === selected);
    const next = items.filter((clip) => clip.id !== selected);
    setPlaying(false); videoRef.current?.pause(); apply(next); setSelected("");
    setMessage(index > 0 && index < items.length - 1 ? "Clip removed. The gap between clips remains." : "Clip removed.");
  };
  const split = (time: number) => {
    const next = splitTimeline(clips, time);
    if (next === clips) { setMessage("Move the playhead inside a clip to split it."); return; }
    apply(next); setSelected(next.find((clip) => Math.abs((clip.at ?? 0) - time) < 0.001)?.id ?? "");
    setMessage("Clip split.");
  };
  const togglePlay = () => {
    if (playing) { setPlaying(false); videoRef.current?.pause(); }
    else { if (positionRef.current >= duration - 0.001) seek(0); setPlaying(true); }
  };
  const joinLeft = () => {
    const index = items.findIndex((clip) => clip.id === selected);
    if (index < 0) return;
    const at = index ? items[index - 1].at + items[index - 1].end - items[index - 1].start : 0;
    if (Math.abs(items[index].at - at) < 0.001) return;
    const newEnd = index === items.length - 1 && Math.abs(items[index].at + items[index].end - items[index].start - duration) < 0.001
      ? at + items[index].end - items[index].start : duration;
    apply(items.map((clip, i) => ({ ...clip, at: i === index ? at : clip.at, timelineEnd: newEnd })));
    setMessage("Clip joined to the left.");
  };
  const trimToPlayhead = (edge: "start" | "end") => {
    const clip = items.find((item) => item.id === selected);
    const time = positionRef.current;
    if (!clip || time <= clip.at + MIN_CLIP || time >= clip.at + clip.end - clip.start - MIN_CLIP) {
      setMessage("Select a clip and place the playhead inside it to trim.");
      return;
    }
    const amount = time - clip.at;
    apply(items.map((item) => item.id !== clip.id ? item : edge === "start"
      ? { ...item, start: item.start + amount, at: time, timelineEnd: duration }
      : { ...item, end: item.start + amount, timelineEnd: duration }));
    setMessage(edge === "start" ? "Clip start trimmed." : "Clip end trimmed.");
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === "Escape" && help) { setHelp(false); return; }
      if (disabled || target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || help) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); event.shiftKey ? redo() : undo(); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
      else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        if (event.key === " " && target.tagName !== "BUTTON") { event.preventDefault(); togglePlay(); }
        else if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); remove(); }
        else if (event.key.toLowerCase() === "s") { event.preventDefault(); split(positionRef.current); }
        else if (event.key.toLowerCase() === "v") setRazor(false);
        else if (event.key.toLowerCase() === "c") setRazor(true);
        else if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); seek(positionRef.current + (event.key === "ArrowLeft" ? -0.1 : 0.1), true); }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const timeAt = (clientX: number) => {
    const rect = laneRef.current?.getBoundingClientRect();
    return rect ? Math.max(0, Math.min(duration, (clientX - rect.left) / rect.width * duration)) : 0;
  };
  const beginScrub = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId); scrub.current = true;
    seek(timeAt(event.clientX), true);
  };
  const moveScrub = (event: PointerEvent<HTMLDivElement>) => {
    if (scrub.current) seek(timeAt(event.clientX), true);
  };
  const startDrag = (event: PointerEvent<HTMLElement>, id: string, kind: Drag["kind"]) => {
    event.stopPropagation();
    if (disabled) return;
    if (razor && kind === "move") { split(timeAt(event.clientX)); return; }
    setPlaying(false); videoRef.current?.pause(); setSelected(id);
    drag.current = { id, kind, x: event.clientX, original: items, latest: items, duration, changed: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    const state = drag.current, width = laneRef.current?.clientWidth;
    if (!state || !width) return;
    const next = state.original.map((clip) => ({ ...clip, timelineEnd: state.duration }));
    const index = next.findIndex((clip) => clip.id === state.id);
    const clip = next[index];
    const prev = next[index - 1], following = next[index + 1];
    const original = state.original[index];
    const previousEnd = prev ? prev.at + prev.end - prev.start : state.kind === "left" ? -original.start : 0;
    const sourceEnd = following ? following.start : sourceDuration ?? videoRef.current?.duration ?? original.end;
    const nextStart = following ? following.at : state.kind === "right" ? original.at + sourceEnd - original.start : state.duration;
    let delta = (event.clientX - state.x) / width * state.duration;
    const threshold = state.duration / width * 9;
    if (state.kind === "move") {
      let at = Math.max(previousEnd, Math.min(nextStart - (clip.end - clip.start), original.at + delta));
      if (snap && Math.abs(at - previousEnd) < threshold) at = previousEnd;
      if (snap && Math.abs(at + clip.end - clip.start - nextStart) < threshold) at = nextStart - (clip.end - clip.start);
      clip.at = at;
    } else if (state.kind === "left") {
      const sourceLimit = (prev?.end ?? 0) - original.start;
      delta = Math.max(previousEnd - original.at, sourceLimit, Math.min(original.end - original.start - MIN_CLIP, delta));
      if (snap && Math.abs(original.at + delta - previousEnd) < threshold) delta = Math.max(sourceLimit, previousEnd - original.at);
      clip.at = original.at + delta; clip.start = original.start + delta;
    } else {
      delta = Math.max(MIN_CLIP - (original.end - original.start), Math.min(sourceEnd - original.end, nextStart - (original.at + original.end - original.start), delta));
      if (snap && Math.abs(original.at + original.end - original.start + delta - nextStart) < threshold) delta = Math.min(sourceEnd - original.end, nextStart - (original.at + original.end - original.start));
      clip.end = original.end + delta;
    }
    state.changed = true;
    state.latest = next;
    onChange(next);
  };
  const endDrag = () => {
    const state = drag.current;
    if (state?.changed) {
      setPast((history) => [...history.slice(-49), state.original]); setFuture([]);
      commitClips(state.latest);
    }
    drag.current = null;
  };
  const step = duration / (zoom >= 4 ? 20 : zoom >= 2 ? 10 : 5);

  return <section className="min-w-0 border-t bg-card" aria-label="Recording timeline">
    <div className="flex min-w-0 items-center gap-2 border-b bg-muted/20 px-3 py-1 sm:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        <TimelineTool label={playing ? "Pause" : "Play"} description="Play or pause the edited recording. Shortcut: Space.">
          <Button size="icon-sm" variant="ghost" aria-label={playing ? "Pause" : "Play"} onClick={togglePlay} disabled={disabled}>{playing ? <Pause /> : <Play />}</Button>
        </TimelineTool>
        <span className="shrink-0 px-1 text-xs tabular-nums text-muted-foreground">{clock(position)} / {clock(duration)}</span>
        <TimelineTool label={muted ? "Unmute preview" : "Mute preview"} description="Turn preview audio on or off. This does not change the exported audio.">
          <Button size="icon-sm" variant="ghost" aria-label={muted ? "Unmute preview" : "Mute preview"} onClick={() => { const next = !muted; setMuted(next); if (videoRef.current) videoRef.current.muted = next; }}>{muted ? <VolumeX /> : <Volume2 />}</Button>
        </TimelineTool>
        <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />
        <TimelineTool label="Select" description="Select and move clips, or drag their edges to trim them. Shortcut: V.">
          <Button size="icon-sm" variant={!razor ? "secondary" : "ghost"} aria-label="Select tool" aria-pressed={!razor} onClick={() => setRazor(false)}><MousePointer2 /></Button>
        </TimelineTool>
        <TimelineTool label="Razor" description="Click a clip where you want to cut it. Shortcut: C.">
          <Button size="icon-sm" variant={razor ? "secondary" : "ghost"} aria-label="Razor tool" aria-pressed={razor} onClick={() => setRazor(true)}><Scissors /></Button>
        </TimelineTool>
        <TimelineTool label="Split at playhead" description="Split the clip under the playhead into two clips. Shortcut: S.">
          <Button size="icon-sm" variant="ghost" aria-label="Split at playhead" disabled={disabled} onClick={() => split(position)}><Split /></Button>
        </TimelineTool>
        <TimelineTool label="Delete clip" description="Remove the selected clip and leave an empty space. Shortcut: Delete or Backspace.">
          <Button size="icon-sm" variant="ghost" aria-label="Delete selected clip" disabled={disabled || !selected} onClick={remove}><Trash2 /></Button>
        </TimelineTool>
        <TimelineTool label="Undo" description="Undo the last timeline edit. Shortcut: Control or Command plus Z.">
          <Button size="icon-sm" variant="ghost" aria-label="Undo" disabled={disabled || !past.length} onClick={undo}><Undo2 /></Button>
        </TimelineTool>
        <TimelineTool label="Redo" description="Restore an edit you have undone. Shortcut: Control or Command plus Shift and Z.">
          <Button size="icon-sm" variant="ghost" aria-label="Redo" disabled={disabled || !future.length} onClick={redo}><Redo2 /></Button>
        </TimelineTool>
        <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />
        <TimelineTool label="Snap" description="Make clip edges snap together as you move or trim them. Click to turn snapping on or off.">
          <Button size="icon-sm" variant={snap ? "secondary" : "ghost"} aria-label="Toggle snapping" aria-pressed={snap} onClick={() => setSnap(!snap)}><Magnet /></Button>
        </TimelineTool>
        <TimelineTool label="Join left" description="Move the selected clip left to close the gap before it.">
          <Button size="icon-sm" variant="ghost" aria-label="Join selected clip left" disabled={disabled || !selected} onClick={joinLeft}><MoveLeft /></Button>
        </TimelineTool>
        <TimelineTool label="Trim start" description="Trim the start of the selected clip to the playhead.">
          <Button size="icon-sm" variant="ghost" aria-label="Trim clip start to playhead" disabled={disabled || !selected} onClick={() => trimToPlayhead("start")}><PanelLeftClose /></Button>
        </TimelineTool>
        <TimelineTool label="Trim end" description="Trim the end of the selected clip to the playhead.">
          <Button size="icon-sm" variant="ghost" aria-label="Trim clip end to playhead" disabled={disabled || !selected} onClick={() => trimToPlayhead("end")}><PanelRightClose /></Button>
        </TimelineTool>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <TimelineTool label="Zoom out" description="Show more of the timeline at once.">
            <Button size="icon-sm" variant="ghost" aria-label="Zoom out timeline" onClick={() => setZoom(Math.max(1, zoom / 2))}><ZoomOut /></Button>
          </TimelineTool>
          <span className="w-7 text-center text-xs tabular-nums">{zoom}&times;</span>
          <TimelineTool label="Zoom in" description="Expand the timeline to make more precise edits.">
            <Button size="icon-sm" variant="ghost" aria-label="Zoom in timeline" onClick={() => setZoom(Math.min(8, zoom * 2))}><ZoomIn /></Button>
          </TimelineTool>
          <TimelineTool label="Fit timeline" description="Fit the whole timeline in the available width.">
            <Button size="icon-sm" variant="ghost" aria-label="Fit timeline" onClick={() => setZoom(1)}><Maximize2 /></Button>
          </TimelineTool>
        </div>
      </div>
      <div className="shrink-0 border-l pl-2">
        <TimelineTool label="Shortcuts" description="Show the keyboard shortcuts for playback and timeline editing.">
          <Popover open={help} onOpenChange={setHelp}>
            <PopoverTrigger className={buttonVariants({ variant: "ghost", size: "sm" })}><Keyboard /> Shortcuts</PopoverTrigger>
            <PopoverContent side="top" align="end" className="space-y-3 text-xs">
              <h3 className="text-sm font-semibold">Keyboard shortcuts</h3>
              <div className="grid gap-2"><p><kbd>Space</kbd> Play / pause</p><p><kbd>V</kbd> Select; <kbd>C</kbd> Razor</p><p><kbd>S</kbd> Split at playhead</p><p><kbd>Delete</kbd> Remove selected clip</p><p><kbd>Left</kbd> / <kbd>Right</kbd> Move playhead</p><p><kbd>Ctrl/Command Z</kbd> Undo; <kbd>Ctrl/Command Shift Z</kbd> Redo</p></div>
            </PopoverContent>
          </Popover>
        </TimelineTool>
      </div>
    </div>
    <div className="min-w-0">
      <div className="overflow-x-auto px-3 pb-2 sm:px-5">
        <div ref={laneRef} className="relative min-w-[520px] select-none" style={{ width: `${zoom * 100}%` }}>
          <div className="relative h-8 touch-none border-b" onPointerDown={beginScrub} onPointerMove={moveScrub} onPointerUp={() => { scrub.current = false; }} onPointerCancel={() => { scrub.current = false; }} aria-label="Drag to move the playhead">
            {Array.from({ length: zoom >= 4 ? 21 : zoom >= 2 ? 11 : 6 }, (_, i) => <span key={i} className="absolute top-1 text-[10px] tabular-nums text-muted-foreground" style={{ left: `${i * (zoom >= 4 ? 5 : zoom >= 2 ? 10 : 20)}%`, transform: i ? "translateX(-50%)" : undefined }}>{clock(i * step)}</span>)}
          </div>
          <div className="relative mt-2 h-16 rounded bg-muted">
            {items.map((clip, index) => <div key={clip.id} role="button" tabIndex={0} aria-label={`Clip ${index + 1}, ${clock(clip.end - clip.start)} long`} aria-pressed={selected === clip.id} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); setSelected(clip.id); } }} onPointerDown={(event) => startDrag(event, clip.id, "move")} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} style={{ left: `${clip.at / duration * 100}%`, width: `${(clip.end - clip.start) / duration * 100}%` }} className={`absolute inset-y-0 touch-none overflow-hidden rounded border bg-primary/15 px-3 py-2 text-xs text-foreground ${selected === clip.id ? "border-primary ring-2 ring-inset ring-primary" : "border-primary/30"} ${razor ? "cursor-crosshair" : "cursor-grab"}`}>
              <span className="pointer-events-none absolute inset-0 flex overflow-hidden opacity-40">{thumbnails.length > 0 && Array.from({ length: 6 }, (_, frame) => {
                const length = sourceDuration ?? (Number.isFinite(videoRef.current?.duration) ? videoRef.current!.duration : clip.end);
                const time = clip.start + (frame + 0.5) / 6 * (clip.end - clip.start);
                return <span key={frame} className="h-full min-w-0 flex-1 bg-cover bg-center" style={{ backgroundImage: `url("${thumbnails[Math.min(thumbnails.length - 1, Math.floor(time / length * thumbnails.length))]}")` }} />;
              })}</span>
              <span className="pointer-events-none relative rounded bg-background/80 px-1 whitespace-nowrap font-medium">Clip {index + 1}</span>
              {!razor && <><span aria-hidden="true" onPointerDown={(event) => startDrag(event, clip.id, "left")} onPointerMove={moveDrag} onPointerUp={(event) => { event.stopPropagation(); endDrag(); }} onPointerCancel={endDrag} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize bg-primary/30" /><span aria-hidden="true" onPointerDown={(event) => startDrag(event, clip.id, "right")} onPointerMove={moveDrag} onPointerUp={(event) => { event.stopPropagation(); endDrag(); }} onPointerCancel={endDrag} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-primary/30" /></>}
            </div>)}
          </div>
          {hasAudio && <div className="relative mt-1 h-7 rounded bg-muted" aria-label="Linked audio">
            {items.map((clip) => <div key={clip.id} className="absolute inset-y-0 overflow-hidden rounded border border-primary/20 bg-primary/10" style={{ left: `${clip.at / duration * 100}%`, width: `${(clip.end - clip.start) / duration * 100}%` }}>
              {waveform.length > 0 && <svg viewBox="0 0 100 20" preserveAspectRatio="none" className="size-full text-primary/60" aria-hidden="true">{Array.from({ length: 50 }, (_, i) => {
                const length = sourceDuration ?? (Number.isFinite(videoRef.current?.duration) ? videoRef.current!.duration : clip.end);
                const time = clip.start + i / 50 * (clip.end - clip.start);
                const peak = waveform[Math.min(waveform.length - 1, Math.floor(time / length * waveform.length))] || 0;
                return <line key={i} x1={i * 2 + 1} x2={i * 2 + 1} y1={10 - peak * 9} y2={10 + peak * 9} stroke="currentColor" strokeWidth="1" />;
              })}</svg>}
            </div>)}
          </div>}
          <div className="pointer-events-none absolute bottom-0 top-6 z-10 w-0.5 bg-primary" style={{ left: `${position / (duration || 1) * 100}%` }}><span className="absolute -left-1.5 -top-1 size-3 rounded-sm bg-primary" /></div>
          <div className="absolute bottom-0 top-5 z-20 w-5 -translate-x-1/2 cursor-ew-resize touch-none" style={{ left: `${position / (duration || 1) * 100}%` }} onPointerDown={beginScrub} onPointerMove={moveScrub} onPointerUp={() => { scrub.current = false; }} onPointerCancel={() => { scrub.current = false; }} aria-label="Drag playhead" />
        </div>
      </div>
    </div>
    <label className="sr-only" htmlFor="recording-playhead">Playhead position</label><input id="recording-playhead" type="range" min={0} max={duration || 1} step={0.01} value={Math.min(position, duration)} onChange={(event) => seek(Number(event.target.value), true)} className="sr-only" />
    {message && <p className="px-3 pb-1 text-xs text-muted-foreground sm:px-5" role="status">{message}</p>}
  </section>;
}
