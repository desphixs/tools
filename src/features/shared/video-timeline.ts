/** Source range and its optional position on the edited timeline, in seconds. */
export type VideoClip = { id: string; start: number; end: number; at?: number; timelineEnd?: number };

export function positionedClips(clips: VideoClip[]) {
  let offset = 0;
  return clips.map((clip) => {
    const at = clip.at ?? offset;
    offset = at + clip.end - clip.start;
    return { ...clip, at };
  });
}

/** Remove empty timeline space at either end while retaining gaps between clips. */
export function trimOuterTimelineGaps(clips: VideoClip[]): VideoClip[] {
  const positioned = positionedClips(clips);
  if (!positioned.length) return [];
  const start = positioned[0].at;
  return positioned.map((clip) => ({
    id: clip.id,
    start: clip.start,
    end: clip.end,
    at: Math.max(0, clip.at - start),
  }));
}

export function isVideoTimeline(value: unknown): value is VideoClip[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 500) return false;
  const ids = new Set<string>();
  let sourceEnd = 0, timelineEnd = 0;
  for (const item of value) {
    if (!item || typeof item !== "object") return false;
    const clip = item as VideoClip;
    const at = clip.at ?? timelineEnd;
    if (typeof clip.id !== "string" || !clip.id || clip.id.length > 80 || ids.has(clip.id) ||
      !Number.isFinite(clip.start) || !Number.isFinite(clip.end) || clip.start < sourceEnd - 0.00001 ||
      clip.end <= clip.start || !Number.isFinite(at) || at < timelineEnd - 0.00001 ||
      (clip.timelineEnd !== undefined && (!Number.isFinite(clip.timelineEnd) || clip.timelineEnd < 0))) return false;
    ids.add(clip.id);
    sourceEnd = clip.end;
    timelineEnd = at + clip.end - clip.start;
  }
  return true;
}

export function timelineDuration(clips: VideoClip[]): number {
  const positioned = positionedClips(clips);
  return Math.max(0, ...positioned.map((clip) => clip.at + clip.end - clip.start), ...clips.map((clip) => clip.timelineEnd ?? 0));
}

export function timelineToSource(clips: VideoClip[], time: number): number {
  const positioned = positionedClips(clips);
  for (const clip of positioned) {
    if (time < clip.at) return clip.start;
    if (time < clip.at + clip.end - clip.start) return clip.start + time - clip.at;
  }
  return positioned.at(-1)?.end ?? 0;
}

export function sourceToTimeline(clips: VideoClip[], time: number): number {
  const positioned = positionedClips(clips);
  for (const clip of positioned) {
    if (time < clip.start) return clip.at;
    if (time < clip.end) return clip.at + time - clip.start;
  }
  const last = positioned.at(-1);
  return last ? last.at + last.end - last.start : 0;
}

export function splitTimeline(clips: VideoClip[], time: number): VideoClip[] {
  const positioned = positionedClips(clips);
  for (let index = 0; index < positioned.length; index++) {
    const clip = positioned[index];
    const cut = clip.start + time - clip.at;
    if (cut > clip.start + 0.01 && cut < clip.end - 0.01) {
      return [...positioned.slice(0, index), { ...clip, end: cut },
        { ...clip, id: crypto.randomUUID(), start: cut, at: time }, ...positioned.slice(index + 1)];
    }
  }
  return clips;
}

/** Select a portion of an edited timeline, retaining source timestamps and gaps. */
export function sliceTimeline(clips: VideoClip[], start = 0, end = timelineDuration(clips)): VideoClip[] {
  return positionedClips(clips).flatMap((clip) => {
    const from = Math.max(0, start - clip.at);
    const to = Math.min(clip.end - clip.start, end - clip.at);
    return to > from ? [{ ...clip, start: clip.start + from, end: clip.start + to, at: Math.max(clip.at, start) - start, timelineEnd: end - start }] : [];
  });
}

/** Move playback over removed source ranges for legacy, gap-free timelines. */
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
      video.pause(); video.currentTime = clip.end; return true;
    }
  }
  video.pause(); video.currentTime = clips[clips.length - 1].end; return true;
}

export function isUncutTimeline(clips: VideoClip[], duration: number): boolean {
  const positioned = positionedClips(clips);
  return Boolean(positioned.length) && Math.abs(timelineDuration(clips) - duration) < 0.00001 &&
    positioned.every((clip) => Math.abs(clip.at - clip.start) < 0.00001) &&
    Math.abs(positioned[0].start) < 0.00001 && Math.abs(positioned.at(-1)!.end - duration) < 0.00001 &&
    positioned.every((clip, index) => index === 0 || Math.abs(clip.start - positioned[index - 1].end) < 0.00001);
}
