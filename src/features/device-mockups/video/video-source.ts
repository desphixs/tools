export const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
export const MAX_SOURCE_SECONDS = 600;
export const MAX_CLIP_SECONDS = 30;
export const MAX_VIDEO_SIDE = 3840;
export const MAX_VIDEO_PIXELS = 8_294_400;
export const ACCEPTED_VIDEO_TYPES = ["video/mp4", "video/webm"];

export type VideoSource = { video: HTMLVideoElement; url: string; width: number; height: number; duration: number };

export async function loadVideoSource(blob: Blob, signal?: AbortSignal): Promise<VideoSource> {
  if (blob.size > MAX_VIDEO_BYTES) throw new Error("Choose a video under 80 MB.");
  if (!ACCEPTED_VIDEO_TYPES.includes(blob.type)) throw new Error("Choose an MP4 or WebM video supported by your browser.");
  if (signal?.aborted) throw new Error("Video export cancelled.");
  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.preload = "auto"; video.playsInline = true;
  try {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => { clearTimeout(timer); video.removeEventListener("loadeddata", loaded); video.removeEventListener("error", failed); signal?.removeEventListener("abort", aborted); };
      const loaded = () => { cleanup(); resolve(); };
      const failed = () => { cleanup(); reject(new Error("This video could not be decoded. Try another MP4 or WebM file.")); };
      const aborted = () => { cleanup(); reject(new Error("Video export cancelled.")); };
      const timer = setTimeout(() => { cleanup(); reject(new Error("The video took too long to load. Try a shorter file.")); }, 15000);
      video.addEventListener("loadeddata", loaded); video.addEventListener("error", failed); signal?.addEventListener("abort", aborted, { once: true });
      video.src = url; video.load();
      if (signal?.aborted) aborted();
    });
    if (!Number.isFinite(video.duration) || video.duration < 0.2 || video.duration > MAX_SOURCE_SECONDS) throw new Error("Choose a video between 0.2 seconds and 10 minutes long.");
    if (!video.videoWidth || !video.videoHeight || video.videoWidth > MAX_VIDEO_SIDE || video.videoHeight > MAX_VIDEO_SIDE || video.videoWidth * video.videoHeight > MAX_VIDEO_PIXELS) throw new Error("Choose a video up to 3840 pixels per side and 8.3 megapixels.");
    return { video, url, width: video.videoWidth, height: video.videoHeight, duration: video.duration };
  } catch (error) { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); throw error; }
}

export function releaseVideoSource(source: VideoSource) {
  source.video.pause(); source.video.removeAttribute("src"); source.video.load(); URL.revokeObjectURL(source.url);
}

export async function seekVideo(video: HTMLVideoElement, time: number, signal?: AbortSignal) {
  if (signal?.aborted) throw new Error("Video export cancelled.");
  if (Math.abs(video.currentTime - time) < 0.01 && video.readyState >= 2 && !video.seeking) return;
  await new Promise<void>((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); video.removeEventListener("seeked", done); video.removeEventListener("error", failed); signal?.removeEventListener("abort", aborted); };
    const done = () => { cleanup(); resolve(); };
    const failed = () => { cleanup(); reject(new Error("The video could not seek to that time.")); };
    const aborted = () => { cleanup(); reject(new Error("Video export cancelled.")); };
    const timer = setTimeout(() => { cleanup(); reject(new Error("The video could not seek. Try a different file.")); }, 10000);
    video.addEventListener("seeked", done); video.addEventListener("error", failed); signal?.addEventListener("abort", aborted, { once: true });
    try { video.currentTime = time; } catch { failed(); }
    if (signal?.aborted) aborted();
  });
}

export function scheduleFrames(video: HTMLVideoElement, draw: () => void) {
  let active = true;
  let handle = 0;
  if (typeof video.requestVideoFrameCallback === "function") {
    const next = () => { if (!active || video.paused || video.ended) return; draw(); if (active && !video.paused && !video.ended) handle = video.requestVideoFrameCallback(next); };
    handle = video.requestVideoFrameCallback(next);
    return () => { active = false; video.cancelVideoFrameCallback(handle); };
  }
  let last = -1;
  const next = () => { if (!active || video.paused || video.ended) return; if (video.currentTime !== last) { last = video.currentTime; draw(); } if (active && !video.paused && !video.ended) handle = requestAnimationFrame(next); };
  handle = requestAnimationFrame(next);
  return () => { active = false; cancelAnimationFrame(handle); };
}
