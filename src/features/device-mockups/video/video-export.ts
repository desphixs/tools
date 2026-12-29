import type { MockupComposition, MockupTemplate } from "../model";
import { hasTransparentBackground, renderOutput } from "../output";
import type { LoadedMockupImage, MockupLayers } from "../render";
import { loadVideoSource, MAX_CLIP_SECONDS, releaseVideoSource, scheduleFrames, seekVideo, type VideoSource } from "./video-source";

const MAX_EXPORT_BYTES = 160 * 1024 * 1024;
export type VideoContainer = "webm" | "mp4";

export function supportedVideoContainers(): VideoContainer[] {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function" || typeof HTMLCanvasElement === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") return [];
  return (["webm", "mp4"] as const).filter((container) => Boolean(recorderMime(container, false)));
}

function recorderMime(container: VideoContainer, audio: boolean) {
  const choices = container === "webm"
    ? audio ? ["video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus", "video/webm"] : ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm"]
    : ["video/mp4"];
  return choices.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function waitForAudio(context: AudioContext, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); signal.removeEventListener("abort", aborted); };
    const aborted = () => { cleanup(); reject(new Error("Video export cancelled.")); };
    const timer = setTimeout(() => { cleanup(); reject(new Error("Audio could not start. Turn off audio or try another browser.")); }, 10000);
    signal.addEventListener("abort", aborted, { once: true });
    void context.resume().then(() => { cleanup(); if (context.state === "running") resolve(); else reject(new Error("Audio could not start. Turn off audio or try another browser.")); }, () => { cleanup(); reject(new Error("Audio could not start. Turn off audio or try another browser.")); });
    if (signal.aborted) aborted();
  });
}

function startPlayback(video: HTMLVideoElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); signal.removeEventListener("abort", aborted); };
    const aborted = () => { cleanup(); reject(new Error("Video export cancelled.")); };
    const timer = setTimeout(() => { cleanup(); reject(new Error("Playback could not start. Try another browser or video.")); }, 10000);
    signal.addEventListener("abort", aborted, { once: true });
    void video.play().then(() => { cleanup(); resolve(); }, () => { cleanup(); reject(new Error("Playback could not start. Try another browser or video.")); });
    if (signal.aborted) aborted();
  });
}

export async function exportMockupVideo(options: {
  blob: Blob; template: MockupTemplate; scene: LoadedMockupImage; layers: MockupLayers; composition: MockupComposition;
  start: number; end: number; container: VideoContainer; includeAudio: boolean; signal: AbortSignal; onProgress: (fraction: number) => void;
}): Promise<Blob> {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function" || typeof HTMLCanvasElement.prototype.captureStream !== "function") throw new Error("Video export is not supported in this browser. Try a current desktop browser.");
  if (hasTransparentBackground(options.template, options.composition)) throw new Error("Video export does not preserve transparency. Choose a solid or gradient background.");
  if (!Number.isFinite(options.start) || !Number.isFinite(options.end) || options.start < 0 || options.end - options.start < 0.199 || options.end - options.start > MAX_CLIP_SECONDS + 0.001) throw new Error("Choose a clip between 0.2 and 30 seconds.");
  const mimeType = recorderMime(options.container, options.includeAudio);
  if (!mimeType) throw new Error("This browser cannot encode the selected video format and audio combination.");
  const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (options.includeAudio && !Context) throw new Error("Audio export is not supported in this browser. Turn off audio or try another browser.");
  const audioContext = options.includeAudio && Context ? new Context() : null;
  const audioReady = audioContext ? waitForAudio(audioContext, options.signal) : Promise.resolve();
  let source: VideoSource | null = null;
  let stream: MediaStream | null = null;
  let audioSource: MediaElementAudioSourceNode | null = null;
  let recorder: MediaRecorder | null = null;
  let cancelFrames = () => {};
  let watchdog: ReturnType<typeof setInterval> | undefined;
  let stopTimer: ReturnType<typeof setTimeout> | undefined;
  let abort = () => {};
  let hidden = () => {};
  try {
    await audioReady;
    source = await loadVideoSource(options.blob, options.signal);
    if (options.end > source.duration + 0.001) throw new Error("The clip end exceeds the source duration.");
    const video = source.video;
    video.muted = !options.includeAudio;
    await seekVideo(video, options.start, options.signal);
    const canvas = document.createElement("canvas");
    const frame: LoadedMockupImage = { image: video, width: source.width, height: source.height };
    const draw = () => renderOutput(canvas, options.template, options.scene, frame, options.composition, options.layers);
    draw();
    const canvasStream = canvas.captureStream(24);
    stream = new MediaStream(canvasStream.getVideoTracks());
    if (!stream.getVideoTracks().length) throw new Error("This browser could not capture the mockup canvas.");
    if (audioContext) {
      const destination = audioContext.createMediaStreamDestination();
      audioSource = audioContext.createMediaElementSource(video);
      audioSource.connect(destination);
      for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
      if (!stream.getAudioTracks().length) throw new Error("Audio capture is unavailable. Turn off audio or try another browser.");
    }
    await startPlayback(video, options.signal);
    if (options.signal.aborted) throw new Error("Video export cancelled.");
    if (document.hidden) throw new Error("Keep this tab visible while exporting video.");
    draw();
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000, ...(options.includeAudio ? { audioBitsPerSecond: 128_000 } : {}) });
    const currentRecorder = recorder;
    const chunks: Blob[] = [];
    let bytes = 0;
    let failure: Error | null = null;
    let rejectFinished: (error: Error) => void = () => {};
    const stop = (error?: Error) => {
      if (error && !failure) failure = error;
      if (currentRecorder.state !== "inactive") { try { currentRecorder.stop(); } catch { failure ??= new Error("The video encoder could not stop. Try another browser."); } }
      if (!stopTimer) stopTimer = setTimeout(() => rejectFinished(failure ?? new Error("The video encoder did not finish. Try another browser.")), 8000);
    };
    const finished = new Promise<Blob>((resolve, reject) => {
      rejectFinished = reject;
      currentRecorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        bytes += event.data.size;
        if (bytes > MAX_EXPORT_BYTES) { stop(new Error("The video exceeds the 160 MB export limit. Use a shorter clip.")); return; }
        chunks.push(event.data);
      };
      currentRecorder.onerror = () => stop(new Error("Video encoding failed. Try a smaller output or another browser."));
      currentRecorder.onstop = () => {
        if (stopTimer) clearTimeout(stopTimer);
        const actualType = currentRecorder.mimeType || mimeType;
        if (failure) reject(failure);
        else if (!chunks.length) reject(new Error("The browser produced an empty video. Try another format or browser."));
        else if (!actualType.toLowerCase().startsWith(`video/${options.container}`)) reject(new Error("The browser could not encode the selected format. Choose another format."));
        else resolve(new Blob(chunks, { type: actualType }));
      };
    });
    abort = () => stop(new Error("Video export cancelled."));
    hidden = () => { if (document.hidden) stop(new Error("Keep this tab visible while exporting video and try again.")); };
    options.signal.addEventListener("abort", abort, { once: true });
    document.addEventListener("visibilitychange", hidden);
    video.onended = () => stop();
    video.onerror = () => stop(new Error("The source video could not be decoded during export."));
    currentRecorder.start(250);
    if (options.signal.aborted) abort();
    if (document.hidden) hidden();
    const started = performance.now();
    let lastAdvance = started;
    let lastTime = video.currentTime;
    let lastUpdate = 0;
    let lastDraw = 0;
    const tick = () => {
      if (currentRecorder.state !== "recording") return;
      try {
        if (video.currentTime >= options.end) { video.pause(); stop(); return; }
        const now = performance.now();
        if (now - lastDraw >= 1000 / 24) { lastDraw = now - ((now - lastDraw) % (1000 / 24)); draw(); }
        if (now - lastUpdate > 200) { lastUpdate = now; options.onProgress(Math.min(1, Math.max(0, (video.currentTime - options.start) / (options.end - options.start)))); }
      } catch { stop(new Error("A video frame could not be rendered. Try a smaller output.")); }
    };
    cancelFrames = scheduleFrames(video, tick);
    watchdog = setInterval(() => {
      if (video.currentTime !== lastTime) { lastTime = video.currentTime; lastAdvance = performance.now(); }
      if (video.currentTime >= options.end || video.ended) { video.pause(); stop(); }
      else if (performance.now() - lastAdvance > 10000 || performance.now() - started > (options.end - options.start) * 4000 + 15000) stop(new Error("Video playback stalled during export. Try a shorter clip or another browser."));
    }, 250);
    return await finished;
  } finally {
    cancelFrames(); if (watchdog) clearInterval(watchdog); if (stopTimer) clearTimeout(stopTimer);
    options.signal.removeEventListener("abort", abort); document.removeEventListener("visibilitychange", hidden);
    if (recorder && recorder.state !== "inactive") { try { recorder.stop(); } catch { /* The encoder may already be stopping. */ } }
    if (source) { source.video.onended = null; source.video.onerror = null; releaseVideoSource(source); }
    stream?.getTracks().forEach((track) => track.stop());
    audioSource?.disconnect();
    if (audioContext && audioContext.state !== "closed") await audioContext.close().catch(() => undefined);
  }
}
