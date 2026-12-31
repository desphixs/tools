export const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
export const VIDEO_TYPES = ["video/webm", "video/mp4"];

export async function loadVideo(blob: Blob): Promise<{ video: HTMLVideoElement; url: string; width: number; height: number; duration: number }> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.preload = "auto";
  video.playsInline = true;
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("Video took too long to load.")), 15000);
      video.onloadeddata = () => { clearTimeout(timer); resolve(); };
      video.onerror = () => { clearTimeout(timer); reject(new Error("This video cannot be decoded by your browser.")); };
    });
    if (!video.videoWidth || !video.videoHeight) throw new Error("This video has no readable dimensions.");
    let duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
      const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
      try {
        const track = await input.getPrimaryVideoTrack();
        if (track) duration = await track.computeDuration();
      } finally {
        input.dispose();
      }
    }
    return { video, url, width: video.videoWidth, height: video.videoHeight, duration };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export type RecordingFormat = "mp4" | "mkv" | "webm";

export function recorderMimeType(preferred: RecordingFormat = "webm"): string {
  const mp4 = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4"];
  const webm = ["video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus", "video/webm"];
  return (preferred === "mp4" ? [...mp4, ...webm] : [...webm, ...mp4]).find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
