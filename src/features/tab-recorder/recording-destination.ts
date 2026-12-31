import { StreamTarget, type StreamTargetChunk } from "mediabunny";
import type { RecordingFormat } from "@/features/framecraft/video";

type SavePicker = (options: {
  suggestedName: string;
  types: Array<{ description: string; accept: Record<string, string[]> }>;
}) => Promise<FileSystemFileHandle>;

export type RecordingDestination = {
  target: StreamTarget;
  writeOriginal: (blob: Blob) => Promise<void>;
  close: () => Promise<void>;
  abort: () => Promise<void>;
};

/** Let supported browsers write large exports directly to a user-selected file. */
export async function chooseRecordingDestination(format: RecordingFormat): Promise<RecordingDestination | null> {
  const picker = (window as Window & { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  if (!picker) return null;
  const mime = format === "mp4" ? "video/mp4" : format === "mkv" ? "video/x-matroska" : "video/webm";
  const handle = await picker.call(window, { suggestedName: `screen-recording.${format}`, types: [{ description: `${format.toUpperCase()} video`, accept: { [mime]: [`.${format}`] } }] });
  const writer = await handle.createWritable();
  const stream = new WritableStream<StreamTargetChunk>({
    write: (chunk) => writer.write({ type: "write", position: chunk.position, data: chunk.data }),
  });
  return {
    target: new StreamTarget(stream, { chunked: true }),
    writeOriginal: (blob) => writer.write(blob),
    close: () => writer.close(),
    abort: () => writer.abort(),
  };
}
