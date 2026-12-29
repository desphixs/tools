"use client";

import { useEffect, useState, type RefObject } from "react";
import { Pause, Play, Redo2, Scissors, Trash2, Undo2, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { scheduleVideoFrames } from "@/features/framecraft/video-frames";
import { keepPlaybackInTimeline, sourceToTimeline, splitTimeline, timelineDuration, timelineToSource, type VideoClip } from "@/features/shared/video-timeline";

function clock(time: number) {
  const seconds = Math.max(0, time);
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
}

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  clips: VideoClip[];
  onChange: (clips: VideoClip[]) => void;
  disabled: boolean;
};

export function RecordingTimeline({ videoRef, clips, onChange, disabled }: Props) {
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [razor, setRazor] = useState(false);
  const [selected, setSelected] = useState("");
  const [past, setPast] = useState<VideoClip[][]>([]);
  const [future, setFuture] = useState<VideoClip[][]>([]);
  const duration = timelineDuration(clips);
  const activeId = clips.some((clip) => clip.id === selected) ? selected : clips[0]?.id;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !clips.length) return;
    let cancelFrames = () => {};
    const update = () => {
      if (!video.paused) keepPlaybackInTimeline(video, clips);
      setPosition(sourceToTimeline(clips, video.currentTime));
      setPlaying(!video.paused && !video.ended);
    };
    const start = () => {
      cancelFrames();
      const last = clips[clips.length - 1];
      if (video.currentTime >= last.end - 0.005) video.currentTime = clips[0].start;
      update();
      cancelFrames = scheduleVideoFrames(video, update);
    };
    video.addEventListener("play", start);
    video.addEventListener("pause", update);
    video.addEventListener("seeked", update);
    video.addEventListener("timeupdate", update);
    video.addEventListener("ended", update);
    if (!video.paused) start();
    else if (video.currentTime < clips[0].start) video.currentTime = clips[0].start;
    return () => {
      cancelFrames();
      video.removeEventListener("play", start);
      video.removeEventListener("pause", update);
      video.removeEventListener("seeked", update);
      video.removeEventListener("timeupdate", update);
      video.removeEventListener("ended", update);
    };
  }, [clips, videoRef]);

  const apply = (next: VideoClip[]) => {
    if (next === clips) return;
    setPast((items) => [...items.slice(-49), clips]);
    setFuture([]);
    onChange(next);
  };
  const undo = () => {
    const previous = past[past.length - 1];
    if (!previous) return;
    setPast(past.slice(0, -1)); setFuture([clips, ...future]); onChange(previous);
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture(future.slice(1)); setPast([...past, clips]); onChange(next);
  };
  const seek = (time: number) => {
    const video = videoRef.current;
    setPosition(time);
    if (video) video.currentTime = timelineToSource(clips, time);
  };
  const splitAt = (time: number) => {
    const next = splitTimeline(clips, time);
    if (next !== clips) {
      const sourceTime = timelineToSource(clips, time);
      const right = next.find((clip) => Math.abs(clip.start - sourceTime) < 0.001);
      apply(next);
      if (right) setSelected(right.id);
      seek(time);
    }
  };
  const remove = () => {
    if (clips.length < 2 || !activeId) return;
    const next = clips.filter((clip) => clip.id !== activeId);
    apply(next);
    setSelected(next[0]?.id ?? "");
    const video = videoRef.current;
    if (video) { video.pause(); video.currentTime = next[0].start; }
    setPosition(0);
  };
  let offset = 0;

  return <section className="space-y-3 rounded-[var(--radius-card)] border bg-card p-4" aria-label="Recording timeline">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="text-sm font-semibold">Timeline</h2><p className="text-xs text-muted-foreground">Use Razor to cut a clip, then select and remove unwanted sections.</p></div>
      <span className="text-xs tabular-nums text-muted-foreground">{clock(position)} / {clock(duration)}</span>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" disabled={disabled || !clips.length} onClick={() => { const video = videoRef.current; if (!video) return; if (video.paused) void video.play().catch(() => undefined); else video.pause(); }}>{playing ? <Pause /> : <Play />}{playing ? "Pause" : "Play"}</Button>
      <Button size="sm" variant={razor ? "secondary" : "outline"} aria-pressed={razor} disabled={disabled || !clips.length} onClick={() => setRazor((value) => !value)}><Scissors /> Razor</Button>
      <Button size="sm" variant="outline" disabled={disabled || !clips.length} onClick={() => splitAt(position)}>Split at playhead</Button>
      <Button size="sm" variant="outline" disabled={disabled || clips.length < 2} onClick={remove}><Trash2 /> Remove clip</Button>
      <Button size="icon-sm" variant="ghost" aria-label="Undo cut" disabled={disabled || !past.length} onClick={undo}><Undo2 /></Button>
      <Button size="icon-sm" variant="ghost" aria-label="Redo cut" disabled={disabled || !future.length} onClick={redo}><Redo2 /></Button>
      <Button size="icon-sm" variant="ghost" aria-label={muted ? "Unmute preview" : "Mute preview"} onClick={() => { const next = !muted; setMuted(next); if (videoRef.current) videoRef.current.muted = next; }}>{muted ? <VolumeX /> : <Volume2 />}</Button>
    </div>
    <div className="flex h-12 gap-1 overflow-hidden rounded-[var(--radius-control)] bg-muted p-1" aria-label="Clips">
      {clips.map((clip, index) => {
        const start = offset; offset += clip.end - clip.start;
        return <button key={clip.id} type="button" aria-label={`${razor ? "Cut" : "Select"} clip ${index + 1}, ${clock(clip.end - clip.start)} long`} aria-pressed={clip.id === activeId} disabled={disabled} onClick={(event) => { if (razor) { const rect = event.currentTarget.getBoundingClientRect(); const fraction = event.detail === 0 ? (position - start) / (clip.end - clip.start) : (event.clientX - rect.left) / rect.width; splitAt(start + Math.max(0, Math.min(1, fraction)) * (clip.end - clip.start)); } else { setSelected(clip.id); seek(start); } }} style={{ flexGrow: clip.end - clip.start, flexBasis: 0 }} className={`min-w-0 overflow-hidden rounded border px-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-ring ${razor ? "cursor-crosshair" : ""} ${clip.id === activeId ? "border-primary bg-primary/20 text-foreground" : "border-border bg-background text-muted-foreground"}`}>Clip {index + 1}</button>;
      })}
    </div>
    <label className="block text-xs text-muted-foreground" htmlFor="recording-playhead">Playhead</label>
    <input id="recording-playhead" type="range" min={0} max={duration || 1} step={0.01} value={Math.min(position, duration)} disabled={disabled || !clips.length} onChange={(event) => seek(Number(event.target.value))} className="w-full accent-primary" />
  </section>;
}
