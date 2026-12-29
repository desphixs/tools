export type VideoClip = { id: string; start: number; end: number };

export function isVideoTimeline(value: unknown): value is VideoClip[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 500) return false;
  const ids = new Set<string>();
  let previousEnd = 0;
  for (const item of value) {
    if (!item || typeof item !== "object") return false;
    const clip = item as VideoClip;
    if (typeof clip.id !== "string" || !clip.id || clip.id.length > 80 || ids.has(clip.id) ||
      !Number.isFinite(clip.start) || !Number.isFinite(clip.end) || clip.start < previousEnd - 0.00001 || clip.end <= clip.start) return false;
    ids.add(clip.id);
    previousEnd = clip.end;
  }
  return true;
}

export function timelineDuration(clips: VideoClip[]): number {
  return clips.reduce((total, clip) => total + clip.end - clip.start, 0);
}

export function timelineToSource(clips: VideoClip[], time: number): number {
  let remaining = Math.max(0, time);
  for (const clip of clips) {
    const duration = clip.end - clip.start;
    if (remaining < duration) return clip.start + remaining;
    remaining -= duration;
  }
  return clips.at(-1)?.end ?? 0;
}

export function sourceToTimeline(clips: VideoClip[], time: number): number {
  let elapsed = 0;
  for (const clip of clips) {
    if (time < clip.start) return elapsed;
    if (time < clip.end) return elapsed + time - clip.start;
    elapsed += clip.end - clip.start;
  }
  return elapsed;
}

export function splitTimeline(clips: VideoClip[], time: number): VideoClip[] {
  let offset = 0;
  for (let index = 0; index < clips.length; index++) {
    const clip = clips[index];
    const cut = clip.start + time - offset;
    if (cut > clip.start + 0.01 && cut < clip.end - 0.01) {
      return [...clips.slice(0, index), { ...clip, end: cut }, { id: crypto.randomUUID(), start: cut, end: clip.end }, ...clips.slice(index + 1)];
    }
    offset += clip.end - clip.start;
  }
  return clips;
}

/** Select a portion of an edited timeline, retaining source timestamps. */
export function sliceTimeline(clips: VideoClip[], start = 0, end = timelineDuration(clips)): VideoClip[] {
  let offset = 0;
  const result: VideoClip[] = [];
  for (const clip of clips) {
    const duration = clip.end - clip.start;
    const from = Math.max(0, start - offset);
    const to = Math.min(duration, end - offset);
    if (to > from) result.push({ ...clip, start: clip.start + from, end: clip.start + to });
    offset += duration;
  }
  return result;
}

/** Move playback over deleted spans; return true when a seek or stop was needed. */
export function keepPlaybackInTimeline(video: HTMLVideoElement, clips: VideoClip[]): boolean {
  if (!clips.length) return false;
  const time = video.currentTime;
  for (let index = 0; index < clips.length; index++) {
    const clip = clips[index];
    if (time < clip.start) { video.currentTime = clip.start; return true; }
    if (time < clip.end - 0.005) return false;
    if (time <= clip.end + 0.15) {
      const next = clips[index + 1];
      if (next) { if (next.start > clip.end + 0.001) { video.currentTime = next.start; return true; } return false; }
      video.pause();
      video.currentTime = clip.end;
      return true;
    }
  }
  video.pause();
  video.currentTime = clips[clips.length - 1].end;
  return true;
}

/** Splitting alone does not change which part of the source is kept. */
export function isUncutTimeline(clips: VideoClip[], duration: number): boolean {
  if (!clips.length || !Number.isFinite(duration) || Math.abs(clips[0].start) > 0.00001 || Math.abs(clips[clips.length - 1].end - duration) > 0.00001) return false;
  return clips.every((clip, index) => index === 0 || Math.abs(clip.start - clips[index - 1].end) < 0.00001);
}
