import type { Composition } from "./model";
import { createCompositionRenderCache, renderComposition, type LoadedImage } from "./render";
import { loadVideo, recorderMimeType } from "./video";
import { scheduleVideoFrames } from "./video-frames";

/** Render in real time so the source audio and rendered frames remain synchronized. */
export async function exportStyledVideo(options: {
  blob: Blob;
  assetId: string;
  composition: Composition;
  images: Map<string, LoadedImage>;
  bitsPerSecond: number;
  frameRate?: 30 | 60;
  startTime?: number;
  endTime?: number;
  signal: AbortSignal;
}): Promise<Blob> {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error("Video export is not supported in this browser. Try Chrome or Edge.");
  const mimeType = recorderMimeType();
  if (!mimeType) throw new Error("This browser has no supported video encoder.");
  const source = await loadVideo(options.blob);
  const canvas = document.createElement("canvas");
  const images = new Map(options.images);
  images.set(options.assetId, { image: source.video, width: source.width, height: source.height });
  const cache = createCompositionRenderCache(options.composition, images);
  const draw = () => renderComposition(canvas, options.composition, images, false, false, "#ffffff", false, "#7047eb", 1, false, false, cache);
  draw();
  const videoStream = canvas.captureStream(options.frameRate ?? 30);
  const audioContext = new AudioContext();
  const destination = audioContext.createMediaStreamDestination();
  const audioSource = audioContext.createMediaElementSource(source.video);
  audioSource.connect(destination);
  const output = new MediaStream([...videoStream.getVideoTracks(), ...destination.stream.getAudioTracks()]);
  const recorder = new MediaRecorder(output, { mimeType, videoBitsPerSecond: options.bitsPerSecond, audioBitsPerSecond: 128000 });
  const chunks: Blob[] = [];
  let cancelFrames = () => {};
  let failure: Error | null = null;
  const finished = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => { failure = new Error("Video encoding failed. Try a smaller canvas or lower quality."); };
    recorder.onstop = () => failure ? reject(failure) : resolve(new Blob(chunks, { type: recorder.mimeType }));
  });
  const stop = (error?: Error) => {
    if (error) failure = error;
    if (recorder.state !== "inactive") recorder.stop();
  };
  const abort = () => stop(new Error("Video export cancelled."));
  const hidden = () => { if (document.hidden) stop(new Error("Keep Framecraft visible during video export and try again.")); };
  options.signal.addEventListener("abort", abort, { once: true });
  document.addEventListener("visibilitychange", hidden);
  source.video.onended = () => stop();
  source.video.onerror = () => stop(new Error("The video could not be decoded during export."));
  try {
    if (options.signal.aborted) throw new Error("Video export cancelled.");
    await audioContext.resume();
    if (options.startTime && options.startTime > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => { cleanup(); reject(new Error("The video could not seek to the trim start.")); }, 10000);
        const onSeeked = () => { cleanup(); resolve(); };
        const onAbort = () => { cleanup(); reject(new Error("Video export cancelled.")); };
        const cleanup = () => { clearTimeout(timer); source.video.removeEventListener("seeked", onSeeked); options.signal.removeEventListener("abort", onAbort); };
        source.video.addEventListener("seeked", onSeeked, { once: true });
        options.signal.addEventListener("abort", onAbort, { once: true });
        source.video.currentTime = options.startTime!;
        if (options.signal.aborted) onAbort();
      });
      draw();
    }
    await source.video.play();
    if (options.signal.aborted) throw new Error("Video export cancelled.");
    if (document.hidden) throw new Error("Keep Framecraft visible during video export and try again.");
    draw();
    recorder.start();
    const tick = () => {
      if (recorder.state !== "recording") return;
      try { draw(); if (options.endTime !== undefined && source.video.currentTime >= options.endTime) stop(); }
      catch { stop(new Error("Video rendering failed. Try a smaller canvas.")); }
    };
    cancelFrames = scheduleVideoFrames(source.video, tick);
    return await finished;
  } finally {
    cancelFrames();
    if (recorder.state !== "inactive") recorder.stop();
    source.video.pause();
    source.video.removeAttribute("src");
    source.video.load();
    URL.revokeObjectURL(source.url);
    output.getTracks().forEach((track) => track.stop());
    audioSource.disconnect();
    await audioContext.close();
    options.signal.removeEventListener("abort", abort);
    document.removeEventListener("visibilitychange", hidden);
  }
}
