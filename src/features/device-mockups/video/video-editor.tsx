"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { BackgroundControls } from "../background-controls";
import { listMockupTemplates } from "../catalog";
import { cropLimits } from "../crop";
import { createDefaultComposition, type MockupComposition, type MockupTemplate } from "../model";
import { hasTransparentBackground, renderOutput } from "../output";
import { loadMockupImage, type LoadedMockupImage, type MockupLayers } from "../render";
import { exportMockupVideo, supportedVideoContainers, type VideoContainer } from "./video-export";
import { ACCEPTED_VIDEO_TYPES, loadVideoSource, MAX_CLIP_SECONDS, releaseVideoSource, scheduleFrames, seekVideo, type VideoSource } from "./video-source";

const fieldClass = "h-9 w-full rounded-[var(--radius-control)] border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60";
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const templateKey = (item: MockupTemplate) => `${item.id}@${item.version}`;
const timestamp = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, "0")}`;

function videoSize(template: MockupTemplate, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(template.sceneWidth, template.sceneHeight));
  return { width: Math.max(2, Math.floor(template.sceneWidth * scale / 2) * 2), height: Math.max(2, Math.floor(template.sceneHeight * scale / 2) * 2) };
}

function saveBlob(blob: Blob, filename: string) {
  if (typeof URL.createObjectURL !== "function") throw new Error("Downloads are unavailable in this browser.");
  const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
  if (!("download" in anchor)) { URL.revokeObjectURL(url); throw new Error("Downloads are unavailable in this browser."); }
  anchor.href = url; anchor.download = filename; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function errorMessage(cause: unknown, fallback: string) {
  return cause instanceof DOMException && cause.name === "SecurityError" ? "A mockup image blocks export. Use a same-origin or CORS-enabled scene." : cause instanceof Error ? cause.message : fallback;
}

export function VideoMockupEditor() {
  const [templates, setTemplates] = useState<MockupTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [scene, setScene] = useState<LoadedMockupImage | null>(null);
  const [sceneKey, setSceneKey] = useState("");
  const [layers, setLayers] = useState<MockupLayers>({});
  const [source, setSource] = useState<VideoSource | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [settings, setSettings] = useState<MockupComposition>(createDefaultComposition);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [previewAudio, setPreviewAudio] = useState(false);
  const [includeAudio, setIncludeAudio] = useState(false);
  const [containers, setContainers] = useState<VideoContainer[]>([]);
  const [container, setContainer] = useState<VideoContainer>("webm");
  const [maxSide, setMaxSide] = useState(960);
  const [busy, setBusy] = useState<"loading" | "export" | "poster" | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const loadAbort = useRef<AbortController | null>(null);
  const exportAbort = useRef<AbortController | null>(null);
  const posterAbort = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const drawRef = useRef<() => void>(() => {});
  const latest = templates.filter((item) => !templates.some((other) => other.id === item.id && other.version > item.version));
  const template = templates.find((item) => templateKey(item) === templateId) ?? null;
  const size = useMemo(() => template ? videoSize(template, maxSide) : null, [template, maxSide]);
  const composition = useMemo(() => template && size ? { ...settings, templateId: template.id, templateVersion: template.version, outputPreset: "custom" as const, outputWidth: size.width, outputHeight: size.height, outputFit: "contain" as const, outputPanX: 0, outputPanY: 0 } : null, [settings, template, size]);
  const transparent = Boolean(template && composition && hasTransparentBackground(template, composition));
  const limits = template && source && composition ? cropLimits(template, source, composition) : { x: 100, y: 100 };

  useEffect(() => {
    mounted.current = true;
    void listMockupTemplates().then((items) => { if (!mounted.current) return; setTemplates([...items]); if (items[0]) setTemplateId(templateKey(items[0])); }).catch(() => { if (mounted.current) setError("The mockup library could not be loaded. Refresh to try again."); });
    const formats = supportedVideoContainers(); setContainers(formats); if (formats[0]) setContainer(formats[0]);
    return () => { mounted.current = false; loadAbort.current?.abort(); exportAbort.current?.abort(); posterAbort.current?.abort(); };
  }, []);
  useEffect(() => () => { if (source) releaseVideoSource(source); }, [source]);
  useEffect(() => {
    if (!file) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [file]);
  useEffect(() => {
    if (!template) return;
    let active = true; setScene(null); setSceneKey("");
    void Promise.all([loadMockupImage(template.sceneSrc), template.screenMaskSrc ? loadMockupImage(template.screenMaskSrc) : Promise.resolve(undefined), template.foregroundSrc ? loadMockupImage(template.foregroundSrc) : Promise.resolve(undefined)])
      .then(([image, screenMask, foreground]) => {
        if (!active) return;
        if (image.width !== template.sceneWidth || image.height !== template.sceneHeight || (foreground && (foreground.width !== image.width || foreground.height !== image.height))) throw new Error("The mockup scene dimensions are invalid.");
        setScene(image); setLayers({ screenMask, foreground }); setSceneKey(templateKey(template));
      }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "This mockup could not be loaded."); });
    return () => { active = false; };
  }, [template?.id, template?.version]);

  const draw = useCallback(() => {
    if (!canvas.current || !source || !template || !composition || !scene || sceneKey !== templateKey(template) || source.video.readyState < 2) return;
    try {
      const scale = Math.min(1, 800 / Math.max(composition.outputWidth ?? 1, composition.outputHeight ?? 1));
      renderOutput(canvas.current, template, scene, { image: source.video, width: source.width, height: source.height }, composition, layers, false, scale);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The video preview could not be rendered."); source.video.pause(); setPlaying(false); }
  }, [source, template, composition, scene, sceneKey, layers]);
  drawRef.current = draw;
  useEffect(() => { draw(); }, [draw]);
  useEffect(() => {
    if (!source) return;
    const video = source.video;
    const onSeeked = () => { setTime(video.currentTime); drawRef.current(); };
    const onEnd = () => { setTime(Math.min(video.currentTime, end)); setPlaying(false); drawRef.current(); };
    const onError = () => { setPlaying(false); setError("This video could not be decoded. Try another MP4 or WebM file."); };
    video.addEventListener("seeked", onSeeked); video.addEventListener("ended", onEnd); video.addEventListener("error", onError);
    return () => { video.removeEventListener("seeked", onSeeked); video.removeEventListener("ended", onEnd); video.removeEventListener("error", onError); };
  }, [source, end]);
  useEffect(() => {
    if (!source || !playing) return;
    let lastUpdate = 0;
    let lastDraw = 0;
    return scheduleFrames(source.video, () => {
      if (source.video.currentTime >= end) { source.video.pause(); setPlaying(false); setTime(end); void seekVideo(source.video, end).catch(() => undefined); return; }
      const now = performance.now();
      if (now - lastDraw >= 1000 / 24) { lastDraw = now - ((now - lastDraw) % (1000 / 24)); drawRef.current(); }
      if (now - lastUpdate > 150) { lastUpdate = now; setTime(source.video.currentTime); }
    });
  }, [source, playing, end]);

  const updateSettings = (patch: Partial<MockupComposition>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      if (template && source && next.fit === "fill") {
        const bound = cropLimits(template, source, next);
        next.panX = clamp(next.panX, -bound.x, bound.x); next.panY = clamp(next.panY, -bound.y, bound.y);
      }
      return next;
    });
  };
  const openVideo = async (chosen: File) => {
    if (!ACCEPTED_VIDEO_TYPES.includes(chosen.type)) { setError("Choose an MP4 or WebM video supported by your browser."); return; }
    loadAbort.current?.abort();
    const controller = new AbortController(); loadAbort.current = controller;
    setBusy("loading"); setError(""); setNotice("");
    try {
      const result = await loadVideoSource(chosen, controller.signal);
      if (!mounted.current || controller.signal.aborted) { releaseVideoSource(result); return; }
      source?.video.pause(); setPlaying(false); setSource(result); setFile(chosen); setStart(0); setEnd(Math.min(result.duration, MAX_CLIP_SECONDS)); setTime(0); setPreviewAudio(false);
      setSettings((current) => ({ ...current, fit: "fill", zoom: 1, panX: 0, panY: 0 }));
    } catch (cause) { if (mounted.current && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : "The video could not be opened."); }
    finally { if (mounted.current && loadAbort.current === controller) { loadAbort.current = null; setBusy(null); } }
  };
  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => { const chosen = event.target.files?.[0]; if (chosen) void openVideo(chosen); event.currentTarget.value = ""; };
  const changeTemplate = (value: string) => { setTemplateId(value); setSettings((current) => ({ ...current, zoom: 1, panX: 0, panY: 0 })); };
  const seek = (value: number) => { if (!source) return; source.video.pause(); setPlaying(false); setTime(value); void seekVideo(source.video, value).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not seek the video.")); };
  const setClipStart = (value: number) => {
    if (!source) return;
    const next = clamp(value, 0, Math.max(0, source.duration - 0.2));
    const nextEnd = end < next + 0.2 ? Math.min(source.duration, next + Math.max(0.2, Math.min(MAX_CLIP_SECONDS, end - start))) : Math.min(end, next + MAX_CLIP_SECONDS);
    setStart(next); setEnd(nextEnd);
    if (source.video.currentTime < next || source.video.currentTime > nextEnd) seek(next);
  };
  const setClipEnd = (value: number) => {
    if (!source) return;
    const next = clamp(value, 0.2, source.duration);
    const nextStart = next < start + 0.2 ? Math.max(0, next - Math.max(0.2, Math.min(MAX_CLIP_SECONDS, end - start))) : Math.max(start, next - MAX_CLIP_SECONDS);
    setStart(nextStart); setEnd(next);
    if (source.video.currentTime < nextStart || source.video.currentTime > next) seek(nextStart);
  };
  const togglePlayback = async () => {
    if (!source) return;
    if (!source.video.paused) { source.video.pause(); setPlaying(false); return; }
    try { if (source.video.currentTime < start || source.video.currentTime >= end) await seekVideo(source.video, start); source.video.muted = !previewAudio; await source.video.play(); setPlaying(true); }
    catch { setError("Playback could not start. Try another browser or video file."); }
  };
  const exportPoster = async () => {
    if (!source || !template || !composition || !scene || sceneKey !== templateKey(template)) return;
    source.video.pause(); setPlaying(false); setBusy("poster"); setError("");
    const controller = new AbortController(); posterAbort.current = controller;
    try {
      await seekVideo(source.video, clamp(time, start, end), controller.signal);
      const output = document.createElement("canvas");
      renderOutput(output, template, scene, { image: source.video, width: source.width, height: source.height }, composition, layers);
      if (typeof output.toBlob !== "function") throw new Error("Image export is unavailable in this browser.");
      const blob = await new Promise<Blob>((resolve, reject) => output.toBlob((result) => result ? resolve(result) : reject(new Error("The poster could not be created.")), "image/png"));
      if (mounted.current && !controller.signal.aborted) { saveBlob(blob, `${template.id}-poster.png`); setNotice("Poster download started. Check your browser’s downloads."); }
    } catch (cause) { if (mounted.current && !controller.signal.aborted) setError(errorMessage(cause, "The poster could not be exported.")); }
    finally { if (mounted.current) setBusy(null); if (posterAbort.current === controller) posterAbort.current = null; }
  };
  const exportVideo = async () => {
    if (!source || !file || !template || !composition || !scene || sceneKey !== templateKey(template) || !containers.includes(container)) return;
    source.video.pause(); setPlaying(false); setError(""); setNotice(""); setProgress(0); setBusy("export");
    const controller = new AbortController(); exportAbort.current = controller;
    try {
      const blob = await exportMockupVideo({ blob: file, template, scene, layers, composition, start, end, container, includeAudio, signal: controller.signal, onProgress: (fraction) => { if (mounted.current) setProgress(fraction); } });
      if (!controller.signal.aborted && mounted.current) { saveBlob(blob, `${template.id}-video.${container}`); setNotice("Video download started. Check your browser’s downloads."); }
    } catch (cause) { if (mounted.current) { if (controller.signal.aborted) setNotice("Video export cancelled."); else setError(errorMessage(cause, "Video export failed. Try another browser.")); } }
    finally { if (mounted.current) { setBusy(null); setProgress(0); } if (exportAbort.current === controller) exportAbort.current = null; }
  };
  const ready = Boolean(source && template && scene && sceneKey === templateKey(template));

  return <main className="min-h-screen bg-background text-foreground">
    <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 sm:px-6"><Link href="/tools/device-mockups" onClick={(event) => { if (busy === "export") { event.preventDefault(); setError("Cancel the export before leaving this page."); } else if (file && !window.confirm("Leave video mockups? Your video edits will be lost.")) event.preventDefault(); }} className="text-sm text-muted-foreground underline">Back to mockups</Link><div className="min-w-0 flex-1"><h1 className="text-sm font-semibold">Video mockups</h1><p className="text-xs text-muted-foreground">Place a screen recording in a device scene.</p></div><Button variant="outline" size="sm" disabled={!ready || busy !== null} onClick={() => void exportPoster()}>Export poster</Button><Button size="sm" disabled={!ready || busy !== null || !containers.length || transparent} onClick={() => void exportVideo()}>Export video</Button>{busy === "export" && <Button variant="outline" size="sm" onClick={() => exportAbort.current?.abort()}>Cancel export</Button>}</header>
    <div className="mx-auto grid max-w-[1600px] gap-4 p-4 lg:grid-cols-[250px_minmax(0,1fr)_320px] sm:p-6">
      <aside className="space-y-3 rounded-[var(--radius-card)] border border-border bg-card p-4"><h2 className="text-sm font-semibold">1. Choose a mockup</h2><label className="block space-y-1 text-xs text-muted-foreground">Device scene<select className={fieldClass} disabled={busy !== null} value={templateId} onChange={(event) => changeTemplate(event.target.value)}>{latest.map((item) => <option key={templateKey(item)} value={templateKey(item)}>{item.name}</option>)}</select></label>{template && <img src={template.previewSrc} alt="" className="w-full rounded-[var(--radius-control)] bg-muted object-contain" />}<p className="text-xs text-muted-foreground">Multiple-screen scenes use the same recording on each screen.</p></aside>
      <section className="min-w-0 space-y-3" aria-label="Video mockup preview">
        <div className="checkerboard flex min-h-[260px] items-center justify-center rounded-[var(--radius-card)] p-4 sm:p-6">{ready ? <canvas ref={canvas} role="img" aria-label="Video mockup preview" className="block max-h-[60vh] max-w-full rounded-[var(--radius-control)] shadow-[var(--shadow-card)]" style={{ aspectRatio: size ? `${size.width}/${size.height}` : undefined }} /> : <div className="space-y-2 text-center"><p className="text-sm font-medium">{busy === "loading" ? "Loading video…" : "Add a recording to preview it"}</p><p className="text-xs text-muted-foreground">Your video stays on this device.</p><Button size="sm" disabled={busy !== null} onClick={() => input.current?.click()}>Choose recording</Button></div>}</div>
        {source && <div className="space-y-3 rounded-[var(--radius-card)] border border-border bg-card p-4"><div className="flex flex-wrap items-center gap-3"><Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void togglePlayback()}>{playing ? "Pause" : "Play"}</Button><span className="text-xs tabular-nums text-muted-foreground">{timestamp(time)} / {timestamp(source.duration)}</span><label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={previewAudio} disabled={busy !== null} onChange={(event) => { setPreviewAudio(event.target.checked); source.video.muted = !event.target.checked; }} />Play sound</label></div><label className="block space-y-1 text-xs text-muted-foreground">Poster frame and playback position<input type="range" min={start} max={end} step="0.01" value={clamp(time, start, end)} disabled={busy !== null} onChange={(event) => seek(Number(event.target.value))} className="w-full accent-primary" /></label><p className="text-xs text-muted-foreground">Move the playhead to choose the frame used for the PNG poster.</p></div>}
        {busy === "export" && <div role="status" className="space-y-1 text-sm"><p>Exporting in real time: {Math.round(progress * 100)}%</p><progress max="1" value={progress} className="w-full" /><p className="text-xs text-muted-foreground">Keep this tab visible until the download starts.</p></div>}
        {(error || notice) && <div role={error ? "alert" : "status"} className="flex items-start justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-card p-3 text-sm"><span>{error || notice}</span><button type="button" onClick={() => { setError(""); setNotice(""); }} className="underline">Dismiss</button></div>}
      </section>
      <aside className="space-y-5 rounded-[var(--radius-card)] border border-border bg-card p-4"><section className="space-y-2"><h2 className="text-sm font-semibold">2. Add a recording</h2><input ref={input} type="file" accept="video/mp4,video/webm" className="sr-only" onChange={chooseFile} /><Button variant="outline" className="w-full" disabled={busy !== null} onClick={() => input.current?.click()}>{file ? "Replace recording" : "Choose recording"}</Button>{file && <p className="break-all text-xs text-muted-foreground">{file.name} · {source?.width} × {source?.height}</p>}<p className="text-xs leading-5 text-muted-foreground">MP4 or WebM, up to 80 MB and 10 minutes. Browser codec support varies. Processing stays in your browser; the video is not uploaded. Video edits are not saved after leaving this page.</p></section>
        <fieldset disabled={!source || busy !== null} className="space-y-4 border-t border-border pt-4 disabled:opacity-60"><legend className="sr-only">Video settings</legend><div><h2 className="text-sm font-semibold">3. Trim and fit</h2><p className="mt-1 text-xs text-muted-foreground">Export a clip from 0.2 to 30 seconds. Moving a boundary adjusts the other if needed.</p></div><div className="grid grid-cols-2 gap-2"><label className="space-y-1 text-xs text-muted-foreground">Start (seconds)<input className={fieldClass} type="number" min="0" max={Math.max(0, (source?.duration ?? 0) - 0.2)} step="0.1" value={Number(start.toFixed(2))} onChange={(event) => { if (Number.isFinite(event.target.valueAsNumber)) setClipStart(event.target.valueAsNumber); }} /></label><label className="space-y-1 text-xs text-muted-foreground">End (seconds)<input className={fieldClass} type="number" min="0.2" max={source?.duration ?? 0} step="0.1" value={Number(end.toFixed(2))} onChange={(event) => { if (Number.isFinite(event.target.valueAsNumber)) setClipEnd(event.target.valueAsNumber); }} /></label></div><div role="group" aria-label="Video fit" className="grid grid-cols-2 gap-2"><Button size="sm" variant={settings.fit === "fill" ? "secondary" : "outline"} aria-pressed={settings.fit === "fill"} onClick={() => updateSettings({ fit: "fill", zoom: 1, panX: 0, panY: 0 })}>Fill screen</Button><Button size="sm" variant={settings.fit === "fit" ? "secondary" : "outline"} aria-pressed={settings.fit === "fit"} onClick={() => updateSettings({ fit: "fit", zoom: 1, panX: 0, panY: 0 })}>Fit video</Button></div>
          {([ ["zoom", "Zoom", 1, 3, 0.01], ["panX", "Horizontal crop", -limits.x, limits.x, 0.1], ["panY", "Vertical crop", -limits.y, limits.y, 0.1] ] as const).map(([key, label, min, max, step]) => <label key={key} className="block space-y-1 text-xs text-muted-foreground"><span className="flex justify-between"><span>{label}</span><span>{key === "zoom" ? `${Math.round(settings[key] * 100)}%` : `${Math.round(settings[key])}%`}</span></span><input type="range" min={max <= min ? 0 : min} max={max <= min ? 1 : max} step={step} value={max <= min ? 0 : settings[key]} disabled={max <= min} onChange={(event) => updateSettings({ [key]: Number(event.target.value) })} className="w-full accent-primary" /></label>)}<Button size="sm" variant="outline" onClick={() => updateSettings({ zoom: 1, panX: 0, panY: 0 })}>Reset crop</Button>
          <details className="border-t border-border pt-3"><summary className="cursor-pointer text-xs font-semibold">Screen lighting</summary><div className="mt-3 space-y-3">{([ ["reflection", "Reflection", 0, 1], ["brightness", "Brightness", -1, 1], ["colorBlend", "Warmth", 0, 1] ] as const).map(([key, label, min, max]) => <label key={key} className="block space-y-1 text-xs text-muted-foreground"><span className="flex justify-between"><span>{label}</span><span>{Math.round((settings[key] ?? 0) * 100)}%</span></span><input type="range" min={min} max={max} step="0.01" value={settings[key] ?? 0} onChange={(event) => updateSettings({ [key]: Number(event.target.value) })} className="w-full accent-primary" /></label>)}</div></details>
          {template && <details className="border-t border-border pt-3"><summary className="cursor-pointer text-xs font-semibold">Background</summary><div className="mt-3"><BackgroundControls template={template} composition={settings} onChange={updateSettings} /></div></details>}
          <section className="space-y-3 border-t border-border pt-4"><h2 className="text-sm font-semibold">4. Export</h2><label className="block space-y-1 text-xs text-muted-foreground">Video format<select className={fieldClass} value={container} onChange={(event) => setContainer(event.target.value as VideoContainer)}>{containers.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}</select></label><label className="block space-y-1 text-xs text-muted-foreground">Maximum output side<select className={fieldClass} value={maxSide} onChange={(event) => setMaxSide(Number(event.target.value))}><option value={960}>960 px</option><option value={1280}>1280 px</option></select></label>{size && <p className="text-xs tabular-nums text-muted-foreground">{size.width} × {size.height} px · up to 24 fps</p>}<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={includeAudio} onChange={(event) => setIncludeAudio(event.target.checked)} />Include source audio when available</label><p className="text-xs leading-5 text-muted-foreground">Export runs in real time. Keep this tab visible. Complex scenes or slower devices may drop frames.</p></section>
        </fieldset>{!containers.length && <p role="status" className="text-xs text-muted-foreground">Video export is unavailable in this browser. Try a current desktop browser. PNG poster export may still work.</p>}{transparent && <p role="status" className="text-xs text-muted-foreground">Choose a solid or gradient background to export video. PNG posters can remain transparent.</p>}</aside>
    </div>
  </main>;
}
