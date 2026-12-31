import { ALL_FORMATS, AudioSample, BlobSource, BufferTarget, Conversion, Input, MkvOutputFormat, Mp4OutputFormat, Output, VideoSample, WebMOutputFormat, type Target } from "mediabunny";
import type { Composition } from "./model";
import { isVideoTimeline, positionedClips, sliceTimeline, timelineDuration, trimOuterTimelineGaps, type VideoClip } from "@/features/shared/video-timeline";
import { createCompositionRenderCache, renderComposition, type CompositionRenderCache, type LoadedImage } from "./render";
import type { RecordingFormat } from "./video";

/** Process decoded frames with their original timestamps instead of recording playback in real time. */
type VideoExportOptions = {
  blob: Blob;
  assetId: string;
  composition: Composition;
  images: Map<string, LoadedImage>;
  bitsPerSecond: number;
  startTime?: number;
  endTime?: number;
  clips?: VideoClip[];
  outputFormat?: RecordingFormat;
  outputTarget?: Target;
  signal: AbortSignal;
  onProgress?: (progress: number) => void;
};

export function exportStyledVideo(options: VideoExportOptions & { outputTarget: Target }): Promise<void>;
export function exportStyledVideo(options: VideoExportOptions & { outputTarget?: undefined }): Promise<Blob>;
export async function exportStyledVideo(options: VideoExportOptions): Promise<Blob | void> {
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") {
    throw new Error("Video export is unavailable in this browser. Try a current version of Chrome or Edge.");
  }
  if (options.signal.aborted) throw new Error("Video export cancelled.");
  if (options.clips && !isVideoTimeline(options.clips)) throw new Error("The video timeline is invalid.");
  const selectedClips = options.clips ? trimOuterTimelineGaps(sliceTimeline(options.clips, options.startTime ?? 0, options.endTime ?? timelineDuration(options.clips))) : undefined;
  if (selectedClips && !selectedClips.length) throw new Error("The selected video range is empty.");
  const spans = selectedClips ? positionedClips(selectedClips) : undefined;
  const outputDuration = selectedClips ? timelineDuration(selectedClips) : 0;
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(options.blob) });
  const format = options.outputFormat ?? (options.blob.type.startsWith("video/mp4") ? "mp4" : "webm");
  const bufferTarget = options.outputTarget ? null : new BufferTarget();
  const target = options.outputTarget ?? bufferTarget!;
  const output = new Output({ format: format === "mp4" ? new Mp4OutputFormat() : format === "mkv" ? new MkvOutputFormat() : new WebMOutputFormat(), target });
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
    let videoEnd = 0;
    let audioEnd = 0;
    conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      trim: spans ? { start: 0 } : { ...(options.startTime !== undefined ? { start: options.startTime } : {}), ...(options.endTime !== undefined ? { end: options.endTime } : {}) },
      video: {
        ...(format === "mp4" ? { codec: "avc" as const } : {}),
        bitrate: options.bitsPerSecond,
        processedWidth: options.composition.canvas.width,
        processedHeight: options.composition.canvas.height,
        process(sample) {
          if (options.signal.aborted) throw new Error("Video export cancelled.");
          let timestamp = sample.timestamp;
          let duration = sample.duration;
          let finalSpan = false;
          if (spans) {
            const sourceStart = sample.timestamp;
            const sourceEnd = sourceStart + Math.max(sample.duration, 0.000001);
            const span = spans.find((item) => sourceStart < item.end && sourceEnd > item.start);
            if (!span) return null;
            const start = Math.max(sourceStart, span.start);
            const end = Math.min(sourceEnd, span.end);
            timestamp = span.at + start - span.start;
            duration = end - start;
            finalSpan = span === spans[spans.length - 1] && sourceEnd >= span.end;
          }
          if (cachedWidth !== sample.displayWidth || cachedHeight !== sample.displayHeight) {
            cachedWidth = sample.displayWidth;
            cachedHeight = sample.displayHeight;
            frameCanvas.width = cachedWidth;
            frameCanvas.height = cachedHeight;
            images.set(options.assetId, { image: frameCanvas, width: cachedWidth, height: cachedHeight });
            cache = createCompositionRenderCache(options.composition, images);
          }
          const output: VideoSample[] = [];
          const blank = (start: number, length: number) => {
            if (length <= 0.00001) return;
            frameContext.fillStyle = "#000";
            frameContext.fillRect(0, 0, cachedWidth, cachedHeight);
            renderComposition(outputCanvas, options.composition, images, false, false, "#ffffff", false, "#7047eb", 1, false, false, cache);
            output.push(new VideoSample(outputCanvas, { timestamp: start, duration: length }));
          };
          if (spans && timestamp > videoEnd + 0.001) blank(videoEnd, timestamp - videoEnd);
          sample.draw(frameContext, 0, 0, cachedWidth, cachedHeight);
          renderComposition(outputCanvas, options.composition, images, false, false, "#ffffff", false, "#7047eb", 1, false, false, cache);
          if (!spans) return outputCanvas;
          output.push(new VideoSample(outputCanvas, { timestamp, duration }));
          videoEnd = timestamp + duration;
          if (finalSpan && outputDuration > videoEnd + 0.001) {
            blank(videoEnd, outputDuration - videoEnd);
            videoEnd = outputDuration;
          }
          return output;
        },
      },
      ...(spans ? { audio: {
        ...(format === "mp4" ? { codec: "aac" as const } : {}),
        forceTranscode: true,
        process(sample: AudioSample) {
          if (options.signal.aborted) throw new Error("Video export cancelled.");
          const kept: typeof sample[] = [];
          for (const span of spans) {
            const first = Math.max(0, Math.ceil((span.start - sample.timestamp) * sample.sampleRate - 0.00001));
            const last = Math.min(sample.numberOfFrames, Math.ceil((span.end - sample.timestamp) * sample.sampleRate - 0.00001));
            if (last <= first) continue;
            const part = sample.trim(first, last);
            const timestamp = span.at + sample.timestamp + first / sample.sampleRate - span.start;
            while (timestamp - audioEnd > 1 / sample.sampleRate) {
              const frames = Math.min(sample.sampleRate, Math.round((timestamp - audioEnd) * sample.sampleRate));
              if (!frames) break;
              kept.push(new AudioSample({ data: new Float32Array(frames * sample.numberOfChannels), format: "f32-planar", numberOfChannels: sample.numberOfChannels, sampleRate: sample.sampleRate, timestamp: audioEnd }));
              audioEnd += frames / sample.sampleRate;
            }
            part.setTimestamp(timestamp);
            kept.push(part);
            audioEnd = timestamp + part.duration;
            if (span === spans[spans.length - 1] && sample.timestamp + sample.duration >= span.end) {
              while (outputDuration - audioEnd > 1 / sample.sampleRate) {
                const frames = Math.min(sample.sampleRate, Math.round((outputDuration - audioEnd) * sample.sampleRate));
                if (!frames) break;
                kept.push(new AudioSample({ data: new Float32Array(frames * sample.numberOfChannels), format: "f32-planar", numberOfChannels: sample.numberOfChannels, sampleRate: sample.sampleRate, timestamp: audioEnd }));
                audioEnd += frames / sample.sampleRate;
              }
            }
          }
          return kept.length ? kept : null;
        },
      } } : format === "mp4" ? { audio: { codec: "aac" as const } } : {}),
    });
    if (!conversion.isValid || !conversion.utilizedTracks.includes(videoTrack)) throw new Error("This browser cannot process this video. Try another MP4 or WebM file.");
    if (audioTrack && !conversion.utilizedTracks.includes(audioTrack)) throw new Error("This browser cannot preserve the video's audio. Try another browser or video format.");
    if (options.signal.aborted) { await conversion.cancel(); throw new Error("Video export cancelled."); }
    conversion.onProgress = options.onProgress;
    await conversion.execute();
    if (!bufferTarget) return;
    if (!bufferTarget.buffer) throw new Error("The browser could not finish the video.");
    return new Blob([bufferTarget.buffer], { type: format === "mp4" ? "video/mp4" : format === "mkv" ? "video/x-matroska" : "video/webm" });
  } catch (cause) {
    if (options.signal.aborted) throw new Error("Video export cancelled.");
    throw cause;
  } finally {
    options.signal.removeEventListener("abort", abort);
    input.dispose();
  }
}
