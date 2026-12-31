"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronDown, Circle, Download, Settings2, Square } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ToolBrandMark } from "@/components/tool-brand-mark";
import { createAssetId, framecraftStorage } from "@/features/framecraft/storage";
import { downloadBlob, loadVideo, MAX_VIDEO_BYTES, recorderMimeType, type RecordingFormat } from "@/features/framecraft/video";
import { exportStyledVideo } from "@/features/framecraft/video-export";
import { cropComposition, fullSourceCrop, HANDOFF_KEY, type RecordingCrop } from "@/features/framecraft/recording-crop";
import { isUncutTimeline, positionedClips, timelineDuration, type VideoClip } from "@/features/shared/video-timeline";
import { RecordingTimeline } from "./components/recording-timeline";
import { RecordingChunks } from "./recording-chunks";
import { convertRecordingFormat } from "./recording-format";
import { chooseRecordingDestination, type RecordingDestination } from "./recording-destination";

const presets: Record<string, [number, number]> = { "1440 × 900": [1440, 900], "1920 × 1080": [1920, 1080], "1080 × 1920": [1080, 1920], "1080 × 1080": [1080, 1080] };
const bitrates: Record<string, number> = { high: 8000000, medium: 4000000, low: 2000000 };

export function TabRecorder() {
  const router = useRouter();
  const previewRef = useRef<HTMLVideoElement>(null);
  const resultVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<RecordingChunks | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recording, setRecording] = useState(false);
  const [preparingRecording, setPreparingRecording] = useState(false);
  const [result, setResult] = useState<Blob | null>(null);
  const [sourceDuration, setSourceDuration] = useState<number | null>(null);
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [inGap, setInGap] = useState(false);
  const [resultUrl, setResultUrl] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [audio, setAudio] = useState(false);
  const [hasAudio, setHasAudio] = useState(false);
  const [quality, setQuality] = useState("high");
  const [format, setFormat] = useState<RecordingFormat>("mp4");
  const [preset, setPreset] = useState("1440 × 900");
  const [crop, setCrop] = useState<RecordingCrop>({ width: 1440, height: 900, x: 50, y: 50 });
  const [sourceSize, setSourceSize] = useState<{ width: number; height: number } | null>(null);
  const fullSource = preset === "Full screen";
  const activeCrop = fullSource && sourceSize ? fullSourceCrop(sourceSize.width, sourceSize.height) : crop;
  const validSize = fullSource || (Number.isInteger(crop.width) && Number.isInteger(crop.height) && crop.width >= 200 && crop.height >= 200 && crop.width <= 3840 && crop.height <= 3840 && crop.width * crop.height <= 8294400 && crop.width % 2 === 0 && crop.height % 2 === 0);
  const updateSourceSize = (video: HTMLVideoElement) => {
    if (video.videoWidth && video.videoHeight) setSourceSize((current) =>
      current?.width === video.videoWidth && current.height === video.videoHeight ? current : { width: video.videoWidth, height: video.videoHeight });
  };

  useEffect(() => {
    const video = previewRef.current;
    if (!video) return;
    video.srcObject = stream;
    return () => { video.srcObject = null; };
  }, [stream]);
  useEffect(() => () => { if (resultUrl) URL.revokeObjectURL(resultUrl); }, [resultUrl]);
  useEffect(() => () => {
    abortRef.current?.abort();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);
  useEffect(() => {
    if (!recording && !preparingRecording) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [recording, preparingRecording]);

  const chooseSource = async () => {
    setError(""); setNotice("");
    if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) { setError("Screen recording is unavailable here. Try Chrome or Edge on a desktop over HTTPS."); return; }
    try {
      const chosen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio });
      const settings = chosen.getVideoTracks()[0].getSettings();
      setSourceSize(settings.width && settings.height ? { width: settings.width, height: settings.height } : null);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = chosen; setStream(chosen); setResult(null); setSourceDuration(null); setResultUrl(""); setClips([]); setHasAudio(chosen.getAudioTracks().length > 0); setInGap(false);
      chosen.getVideoTracks()[0].addEventListener("ended", () => {
        if (recorderRef.current?.state === "recording") recorderRef.current.stop();
        chosen.getTracks().forEach((track) => track.stop());
        if (streamRef.current === chosen) { streamRef.current = null; setStream(null); }
      }, { once: true });
      if (audio && !chosen.getAudioTracks().length) setNotice("Audio was not shared. Audio availability depends on the source, browser, and operating system.");
    } catch (cause) { if (!(cause instanceof DOMException && cause.name === "NotAllowedError")) setError(cause instanceof Error ? cause.message : "Could not share that screen or window."); }
  };

  const start = async () => {
    const chosen = streamRef.current;
    if (!chosen || !validSize || preparingRecording) return;
    const mimeType = recorderMimeType(format);
    if (!mimeType) { setError("This browser has no supported video encoder."); return; }
    setPreparingRecording(true);
    let chunks: RecordingChunks | null = null;
    try {
      chunks = await RecordingChunks.create(() => {
        setError("Recording stopped because browser storage is full or too slow. You can download the portion captured so far.");
        if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      });
      if (streamRef.current !== chosen || chosen.getVideoTracks()[0]?.readyState !== "live") {
        await chunks.discard();
        return;
      }
      chunksRef.current = chunks;
      if (!chunks.diskBacked) setNotice("Browser storage is unavailable. This recording will use memory and may stop if memory runs out.");
      const recorder = new MediaRecorder(chosen, { mimeType, videoBitsPerSecond: bitrates[quality], audioBitsPerSecond: 128000 });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => { if (event.data.size) chunks?.append(event.data); };
      recorder.onerror = () => setError("Recording failed. Try again with a lower quality.");
      recorder.onstop = async () => {
        setPreparingRecording(true);
        const type = recorder.mimeType.startsWith("video/mp4") ? "video/mp4" : "video/webm";
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null; recorderRef.current = null; setStream(null); setRecording(false);
        let collected = false;
        try {
          const blob = await chunks!.finish(type);
          collected = true;
          if (blob.size) {
            setResult(blob); setResultUrl(URL.createObjectURL(blob));
            try {
              const source = await loadVideo(blob);
              URL.revokeObjectURL(source.url);
              if (Number.isFinite(source.duration) && source.duration > 0) {
                setSourceDuration(source.duration);
                setClips((current) => current.length ? current : [{ id: crypto.randomUUID(), start: 0, end: source.duration }]);
              }
            } catch {
              setNotice("The recording is available to download, but its preview could not be prepared.");
            }
          } else setError("No video was recorded. Try again.");
        } catch {
          setError("Could not read the captured recording from browser storage.");
        } finally {
          if (collected) await chunks!.discard().catch(() => undefined);
          if (chunksRef.current === chunks) chunksRef.current = null;
          setPreparingRecording(false);
        }
      };
      recorder.start(5000); setRecording(true); setError("");
    } catch (cause) {
      await chunks?.discard().catch(() => undefined);
      chunksRef.current = null;
      recorderRef.current = null;
      setError(cause instanceof Error ? cause.message : "Could not start recording.");
    } finally {
      setPreparingRecording(false);
    }
  };

  const download = async () => {
    if (!result || !validSize) return;
    setBusy(true); setProgress(0); setError(""); const controller = new AbortController(); abortRef.current = controller;
    let destination: RecordingDestination | null = null;
    let saved = false;
    const abortDestination = () => { if (destination) void destination.abort().catch(() => undefined); };
    try {
      if (result.size > MAX_VIDEO_BYTES) {
        destination = await chooseRecordingDestination(format);
        controller.signal.addEventListener("abort", abortDestination, { once: true });
        if (controller.signal.aborted) throw new Error("Video export cancelled.");
      }
      const source = await loadVideo(result);
      URL.revokeObjectURL(source.url);
      const outputCrop = fullSource ? fullSourceCrop(source.width, source.height) : crop;
      if ((fullSource || (source.width === outputCrop.width && source.height === outputCrop.height)) && (!clips.length || isUncutTimeline(clips, source.duration))) {
        const sourceFormat = result.type.includes("mp4") ? "mp4" : "webm";
        if (destination) {
          if (sourceFormat === format) await destination.writeOriginal(result);
          else await convertRecordingFormat(result, format, controller.signal, (value) => setProgress(Math.round(value * 100)), destination.target, bitrates[quality]);
          if (controller.signal.aborted) throw new Error("Video export cancelled.");
          await destination.close(); saved = true;
        } else {
          const blob = sourceFormat === format ? result : await convertRecordingFormat(result, format, controller.signal, (value) => setProgress(Math.round(value * 100)), undefined, bitrates[quality]);
          if (!blob) throw new Error("Could not finish preparing the video.");
          downloadBlob(blob, `screen-recording-${source.width}x${source.height}.${format}`);
        }
        setNotice("Recording downloaded.");
        return;
      }
      const id = "recording";
      const composition = cropComposition(id, source.width, source.height, outputCrop, false);
      const options = { blob: result, assetId: id, composition, images: new Map(), bitsPerSecond: bitrates[quality], clips: clips.length && !isUncutTimeline(clips, source.duration) ? clips : undefined, outputFormat: format, signal: controller.signal, onProgress: (value: number) => setProgress(Math.round(value * 100)) };
      if (destination) {
        await exportStyledVideo({ ...options, outputTarget: destination.target });
        if (controller.signal.aborted) throw new Error("Video export cancelled.");
        await destination.close(); saved = true;
      } else {
        const blob = await exportStyledVideo(options);
        downloadBlob(blob, `screen-recording-${outputCrop.width}x${outputCrop.height}.${format}`);
      }
      setNotice("Recording downloaded.");
    } catch (cause) {
      if (controller.signal.aborted || (cause instanceof DOMException && cause.name === "AbortError")) setNotice("Download cancelled.");
      else setError(cause instanceof Error ? cause.message : "Could not prepare the recording.");
    } finally {
      controller.signal.removeEventListener("abort", abortDestination);
      if (destination && !saved) await destination.abort().catch(() => undefined);
      abortRef.current = null; setBusy(false);
    }
  };

  const openInFramecraft = async () => {
    if (!result || !validSize) return;
    if (result.size > MAX_VIDEO_BYTES) { setError("This recording is larger than 80 MB. Download it or record a shorter clip before styling."); return; }
    setBusy(true); setError("");
    try {
      const draft = await framecraftStorage.getDraft();
      if (draft && !window.confirm("Opening this recording will replace your Media Styler recovery draft. Continue?")) return;
      const source = await loadVideo(result); URL.revokeObjectURL(source.url);
      const outputCrop = fullSource ? fullSourceCrop(source.width, source.height) : crop;
      const positioned = positionedClips(clips);
      let elapsed = 0;
      const hasGaps = positioned.some((clip) => {
        const gap = Math.abs(clip.at - elapsed) > 0.001;
        elapsed = clip.at + clip.end - clip.start;
        return gap;
      }) || (clips.length > 0 && timelineDuration(clips) > elapsed + 0.001);
      let handoffBlob = result;
      let handoffWidth = source.width;
      let handoffHeight = source.height;
      if (hasGaps) {
        const controller = new AbortController();
        abortRef.current = controller;
        setProgress(0);
        const fullCrop = fullSourceCrop(source.width, source.height);
        handoffBlob = await exportStyledVideo({
          blob: result, assetId: "recording", images: new Map(),
          composition: cropComposition("recording", source.width, source.height, fullCrop, false),
          bitsPerSecond: bitrates[quality], clips, signal: controller.signal,
          onProgress: (value) => setProgress(Math.round(value * 100)),
        });
        handoffWidth = fullCrop.width;
        handoffHeight = fullCrop.height;
        if (handoffBlob.size > MAX_VIDEO_BYTES) throw new Error("The edited recording is larger than 80 MB. Download it or record a shorter clip before styling.");
      }
      const id = createAssetId();
      await framecraftStorage.saveAsset({ id, blob: handoffBlob, name: "Screen recording", mimeType: handoffBlob.type, width: handoffWidth, height: handoffHeight, updatedAt: Date.now(), ...(!hasGaps && clips.length && !isUncutTimeline(clips, source.duration) ? { timeline: clips } : {}) });
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ id, crop: outputCrop }));
      if (draft) await framecraftStorage.clearDraft();
      router.push("/tools/framecraft");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not open the recording in Media Styler. Download it and try importing it instead."); }
    finally { abortRef.current = null; setBusy(false); }
  };

  return <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground">
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:gap-4 sm:px-5">
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <Link href="/" aria-label="Back to tools" className="rounded p-1 text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /></Link>
        <ToolBrandMark />
        <h1 className="hidden text-sm font-semibold sm:block">Screen Recorder &amp; Editor</h1>
      </div>
      <div className="ml-auto flex min-w-0 items-center gap-1.5 overflow-x-auto py-1">
        <Popover>
          <PopoverTrigger className={buttonVariants({ variant: "outline", size: "sm" })}><Settings2 /><span className="hidden sm:inline">Settings</span><span className="sr-only sm:hidden">Recording settings</span></PopoverTrigger>
          <PopoverContent align="end" className="max-h-[min(75dvh,680px)] space-y-4 overflow-y-auto">
            <h2 className="text-sm font-semibold">Recording settings</h2>
            <div className="space-y-2"><Label htmlFor="preset">Output size</Label><select id="preset" value={preset} disabled={recording || busy} onChange={(event) => { const value = event.target.value; setPreset(value); if (presets[value]) setCrop((current) => ({ ...current, width: presets[value][0], height: presets[value][1] })); }} className="h-9 w-full rounded-[var(--radius-control)] border bg-background px-3 text-sm"><option value="Full screen">Full screen (no crop)</option>{Object.keys(presets).map((value) => <option key={value}>{value}</option>)}<option>Custom</option></select></div>
            <div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label htmlFor="width">Width (px)</Label><Input id="width" type="number" min={200} max={3840} step={2} value={fullSource && !sourceSize ? "" : activeCrop.width} disabled={recording || busy || fullSource} onChange={(event) => { setPreset("Custom"); setCrop({ ...crop, width: Number(event.target.value) }); }} /></div><div className="space-y-2"><Label htmlFor="height">Height (px)</Label><Input id="height" type="number" min={200} max={3840} step={2} value={fullSource && !sourceSize ? "" : activeCrop.height} disabled={recording || busy || fullSource} onChange={(event) => { setPreset("Custom"); setCrop({ ...crop, height: Number(event.target.value) }); }} /></div></div>
            {!validSize && <p className="text-xs text-destructive">Use even dimensions from 200 to 3840 pixels, up to 8.3 megapixels.</p>}
            <p className="text-xs leading-5 text-muted-foreground">{fullSource ? "Keeps the entire selected source visible. Edited exports may be scaled to fit." : "Size and crop are applied after recording."}</p>
            <div className="space-y-2"><Label htmlFor="format">Download format</Label><select id="format" value={format} disabled={recording || preparingRecording || busy} onChange={(event) => setFormat(event.target.value as RecordingFormat)} className="h-9 w-full rounded-[var(--radius-control)] border bg-background px-3 text-sm"><option value="mp4">MP4</option><option value="mkv">MKV</option><option value="webm">WebM</option></select><p className="text-xs text-muted-foreground">Some formats are prepared after recording.</p></div>
            <div className="space-y-2"><Label htmlFor="quality">Quality</Label><select id="quality" value={quality} disabled={recording || preparingRecording || busy} onChange={(event) => setQuality(event.target.value)} className="h-9 w-full rounded-[var(--radius-control)] border bg-background px-3 text-sm"><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></div>
            <div className="space-y-1"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={audio} disabled={Boolean(stream) || recording || busy} onChange={(event) => setAudio(event.target.checked)} /> Include shared audio</label><p className="text-xs text-muted-foreground">Availability depends on the source, browser, and operating system.</p></div>
            {!fullSource && <div className="space-y-3 border-t pt-4"><h3 className="text-sm font-medium">Crop position</h3><label className="block text-xs">Horizontal<input className="mt-2 w-full accent-primary" type="range" min="0" max="100" value={crop.x} disabled={recording || busy} onChange={(event) => setCrop({ ...crop, x: Number(event.target.value) })} /></label><label className="block text-xs">Vertical<input className="mt-2 w-full accent-primary" type="range" min="0" max="100" value={crop.y} disabled={recording || busy} onChange={(event) => setCrop({ ...crop, y: Number(event.target.value) })} /></label></div>}
          </PopoverContent>
        </Popover>
        {!stream && !recording && <Button size="sm" variant={result ? "outline" : "default"} onClick={() => void chooseSource()} disabled={busy || preparingRecording}>{result ? "New recording" : "Choose what to record"}</Button>}
        {stream && !recording && <Button size="sm" onClick={() => void start()} disabled={!validSize || preparingRecording}><Circle /> Start recording</Button>}
        {recording && <Button size="sm" variant="destructive" onClick={() => recorderRef.current?.stop()}><Square /> Stop recording</Button>}
        {result && <>
          <Popover open={downloadMenuOpen} onOpenChange={setDownloadMenuOpen}>
            <PopoverTrigger disabled={busy} className={buttonVariants({ variant: "outline", size: "sm" })}><Download /> Download <ChevronDown /></PopoverTrigger>
            <PopoverContent align="end" className="w-52 space-y-1 p-1">
              <Button className="w-full justify-start" size="sm" variant="ghost" onClick={() => { setDownloadMenuOpen(false); void download(); }} disabled={busy || !validSize}>Download recording</Button>
              <Button className="w-full justify-start" size="sm" variant="ghost" onClick={() => { setDownloadMenuOpen(false); downloadBlob(result, "screen-original." + (result.type.includes("mp4") ? "mp4" : "webm")); }} disabled={busy}>Download original ({result.type.includes("mp4") ? "MP4" : "WebM"})</Button>
            </PopoverContent>
          </Popover>
          <Button size="sm" onClick={() => void openInFramecraft()} disabled={busy || !validSize}>Style in Media Styler</Button>
        </>}
        {busy && <Button size="sm" variant="outline" onClick={() => abortRef.current?.abort()}>Cancel</Button>}
      </div>
    </header>
    {(error || notice || busy || preparingRecording || recording || (resultUrl && clips.length === 0)) && <div role={error ? "alert" : "status"} className="shrink-0 border-b px-4 py-2 text-xs text-muted-foreground">
      {error || (busy ? "Preparing video: " + progress + "%." : preparingRecording ? "Preparing recording..." : recording ? notice || "Recording. Available time depends on your device and browser storage." : notice || "This recording cannot be trimmed until its duration is available. You can still download the original.")}
    </div>}
    <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 items-center justify-center bg-muted/20 p-3 sm:p-5" style={{ containerType: "size" }}>
        {stream || resultUrl ? <div className="relative max-h-full max-w-full overflow-hidden rounded-[var(--radius-control)] bg-black" style={{ aspectRatio: validSize ? activeCrop.width + " / " + activeCrop.height : "16 / 9", width: "min(100%, calc(100cqh * " + (validSize ? activeCrop.width / activeCrop.height : 16 / 9) + "))" }}>
          {stream ? <video ref={previewRef} autoPlay muted playsInline onLoadedMetadata={(event) => updateSourceSize(event.currentTarget)} onResize={(event) => updateSourceSize(event.currentTarget)} className={"absolute inset-0 size-full " + (fullSource ? "object-contain" : "object-cover")} style={{ objectPosition: activeCrop.x + "% " + activeCrop.y + "%" }} /> : <video ref={resultVideoRef} src={resultUrl} playsInline onLoadedMetadata={(event) => updateSourceSize(event.currentTarget)} onResize={(event) => updateSourceSize(event.currentTarget)} onDurationChange={(event) => { const duration = event.currentTarget.duration; if (Number.isFinite(duration) && duration > 0) { setSourceDuration(duration); setClips((current) => current.length ? current : [{ id: crypto.randomUUID(), start: 0, end: duration }]); } }} className={"absolute inset-0 size-full " + (fullSource ? "object-contain" : "object-cover")} style={{ objectPosition: activeCrop.x + "% " + activeCrop.y + "%", visibility: inGap ? "hidden" : "visible" }} />}
        </div> : <div className="space-y-3 text-center"><p className="text-sm text-muted-foreground">Choose a screen, window, or tab to start.</p><Button size="sm" variant="outline" onClick={() => void chooseSource()} disabled={busy || preparingRecording}>Choose what to record</Button></div>}
      </div>
      {result && resultUrl && clips.length > 0 && <div className="shrink-0"><RecordingTimeline key={resultUrl} videoRef={resultVideoRef} recording={result} sourceDuration={sourceDuration} hasAudio={hasAudio} clips={clips} onChange={setClips} onGapChange={setInGap} disabled={busy || preparingRecording} /></div>}
    </main>
  </div>;
}
