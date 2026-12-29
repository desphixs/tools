import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, WebMOutputFormat, type AudioSample } from "mediabunny";
import type { Composition } from "./model";
import { isVideoTimeline, sliceTimeline, timelineDuration, type VideoClip } from "@/features/shared/video-timeline";
import { createCompositionRenderCache, renderComposition, type CompositionRenderCache, type LoadedImage } from "./render";

/** Process decoded frames with their original timestamps instead of recording playback in real time. */
export async function exportStyledVideo(options: {
  blob: Blob;
  assetId: string;
  composition: Composition;
  images: Map<string, LoadedImage>;
  bitsPerSecond: number;
  startTime?: number;
  endTime?: number;
  clips?: VideoClip[];
  signal: AbortSignal;
  onProgress?: (progress: number) => void;
}): Promise<Blob> {
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") {
    throw new Error("Video export is unavailable in this browser. Try a current version of Chrome or Edge.");
  }
  if (options.signal.aborted) throw new Error("Video export cancelled.");
  if (options.clips && !isVideoTimeline(options.clips)) throw new Error("The video timeline is invalid.");
  const selectedClips = options.clips ? sliceTimeline(options.clips, options.startTime ?? 0, options.endTime ?? timelineDuration(options.clips)) : undefined;
  if (selectedClips && !selectedClips.length) throw new Error("The selected video range is empty.");
  let elapsed = 0;
  const spans = selectedClips?.map((clip) => { const span = { ...clip, offset: elapsed }; elapsed += clip.end - clip.start; return span; });
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(options.blob) });
  const isMp4 = options.blob.type.startsWith("video/mp4");
  const target = new BufferTarget();
  const output = new Output({ format: isMp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
  let conversion: Conversion | undefined;
  const abort = () => { void conversion?.cancel(); };
  options.signal.addEventListener("abort", abort, { once: true });
  try {
    const [videoTrack, audioTrack] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    if (!videoTrack) throw new Error("The file has no supported video track.");
    if (options.signal.aborted) throw new Error("Video export cancelled.");
    const outputCanvas = document.createElement("canvas");
    const frameCanvas = document.createElement("canvas");
    const frameContext = frameCanvas.getContext("2d");
    if (!frameContext) throw new Error("Canvas rendering is not available in this browser.");
    const images = new Map(options.images);
    let cache: CompositionRenderCache | undefined;
    let cachedWidth = 0;
    let cachedHeight = 0;
    conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      trim: spans ? { start: 0 } : { ...(options.startTime !== undefined ? { start: options.startTime } : {}), ...(options.endTime !== undefined ? { end: options.endTime } : {}) },
      video: {
        bitrate: options.bitsPerSecond,
        processedWidth: options.composition.canvas.width,
        processedHeight: options.composition.canvas.height,
        process(sample) {
          if (options.signal.aborted) throw new Error("Video export cancelled.");
          if (spans) {
            const sourceStart = sample.timestamp;
            const sourceEnd = sourceStart + Math.max(sample.duration, 0.000001);
            const span = spans.find((item) => sourceStart < item.end && sourceEnd > item.start);
            if (!span) return null;
            const start = Math.max(sourceStart, span.start);
            const end = Math.min(sourceEnd, span.end);
            sample.setTimestamp(span.offset + start - span.start);
            sample.setDuration(end - start);
          }
          if (cachedWidth !== sample.displayWidth || cachedHeight !== sample.displayHeight) {
            cachedWidth = sample.displayWidth;
            cachedHeight = sample.displayHeight;
            frameCanvas.width = cachedWidth;
            frameCanvas.height = cachedHeight;
            images.set(options.assetId, { image: frameCanvas, width: cachedWidth, height: cachedHeight });
            cache = createCompositionRenderCache(options.composition, images);
          }
          sample.draw(frameContext, 0, 0, cachedWidth, cachedHeight);
          renderComposition(outputCanvas, options.composition, images, false, false, "#ffffff", false, "#7047eb", 1, false, false, cache);
          return outputCanvas;
        },
      },
      ...(spans ? { audio: {
        forceTranscode: true,
        process(sample: AudioSample) {
          if (options.signal.aborted) throw new Error("Video export cancelled.");
          const kept: typeof sample[] = [];
          for (const span of spans) {
            const first = Math.max(0, Math.ceil((span.start - sample.timestamp) * sample.sampleRate - 0.00001));
            const last = Math.min(sample.numberOfFrames, Math.ceil((span.end - sample.timestamp) * sample.sampleRate - 0.00001));
            if (last <= first) continue;
            const part = sample.trim(first, last);
            part.setTimestamp(span.offset + sample.timestamp + first / sample.sampleRate - span.start);
            kept.push(part);
          }
          return kept.length ? kept : null;
        },
      } } : {}),
    });
    if (!conversion.isValid || !conversion.utilizedTracks.includes(videoTrack)) throw new Error("This browser cannot process this video. Try another MP4 or WebM file.");
    if (audioTrack && !conversion.utilizedTracks.includes(audioTrack)) throw new Error("This browser cannot preserve the video's audio. Try another browser or video format.");
    if (options.signal.aborted) { await conversion.cancel(); throw new Error("Video export cancelled."); }
    conversion.onProgress = options.onProgress;
    await conversion.execute();
    if (!target.buffer) throw new Error("The browser could not finish the video.");
    return new Blob([target.buffer], { type: isMp4 ? "video/mp4" : "video/webm" });
  } catch (cause) {
    if (options.signal.aborted) throw new Error("Video export cancelled.");
    throw cause;
  } finally {
    options.signal.removeEventListener("abort", abort);
    input.dispose();
  }
}
