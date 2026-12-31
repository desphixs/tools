import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, MkvOutputFormat, Mp4OutputFormat, Output, WebMOutputFormat, type Target } from "mediabunny";
import type { RecordingFormat } from "@/features/framecraft/video";

/** Change containers without re-encoding when the browser supports the source codecs. */
export async function convertRecordingFormat(
  blob: Blob,
  format: RecordingFormat,
  signal: AbortSignal,
  onProgress?: (value: number) => void,
  outputTarget?: Target,
  bitsPerSecond?: number,
): Promise<Blob | undefined> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
  const bufferTarget = outputTarget ? null : new BufferTarget();
  const target = outputTarget ?? bufferTarget!;
  const output = new Output({ format: format === "mp4" ? new Mp4OutputFormat() : format === "mkv" ? new MkvOutputFormat() : new WebMOutputFormat(), target });
  let conversion: Conversion | undefined;
  const abort = () => { void conversion?.cancel(); };
  signal.addEventListener("abort", abort, { once: true });
  try {
    if (signal.aborted) throw new Error("Video export cancelled.");
    const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    if (!video) throw new Error("The recording has no supported video track.");
    conversion = await Conversion.init({
      input, output, tracks: "primary",
      ...(format === "mp4" ? { video: { codec: "avc", ...(bitsPerSecond ? { bitrate: bitsPerSecond } : {}) }, audio: { codec: "aac" } } : {}),
    });
    if (!conversion.isValid || !conversion.utilizedTracks.includes(video) || (audio && !conversion.utilizedTracks.includes(audio))) {
      throw new Error(`This browser cannot export this recording as ${format.toUpperCase()} with its audio. Try WebM or another browser.`);
    }
    if (signal.aborted) { await conversion.cancel(); throw new Error("Video export cancelled."); }
    conversion.onProgress = onProgress;
    await conversion.execute();
    if (!bufferTarget) return;
    if (!bufferTarget.buffer) throw new Error("Could not finish preparing the video.");
    return new Blob([bufferTarget.buffer], { type: format === "mp4" ? "video/mp4" : format === "mkv" ? "video/x-matroska" : "video/webm" });
  } catch (cause) {
    if (signal.aborted) throw new Error("Video export cancelled.");
    throw cause;
  } finally {
    signal.removeEventListener("abort", abort);
    input.dispose();
  }
}
