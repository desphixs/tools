import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, WebMOutputFormat } from "mediabunny";
import type { Composition } from "./model";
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
  signal: AbortSignal;
  onProgress?: (progress: number) => void;
}): Promise<Blob> {
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") {
    throw new Error("Video export is unavailable in this browser. Try a current version of Chrome or Edge.");
  }
  if (options.signal.aborted) throw new Error("Video export cancelled.");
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
      trim: { ...(options.startTime !== undefined ? { start: options.startTime } : {}), ...(options.endTime !== undefined ? { end: options.endTime } : {}) },
      video: {
        bitrate: options.bitsPerSecond,
        processedWidth: options.composition.canvas.width,
        processedHeight: options.composition.canvas.height,
        process(sample) {
          if (options.signal.aborted) throw new Error("Video export cancelled.");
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
