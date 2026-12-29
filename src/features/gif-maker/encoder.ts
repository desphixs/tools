import type { EncoderRequest, EncoderResponse } from "./encoder-protocol";

export type GifEncoderSession = {
  addFrame: (pixels: Uint8ClampedArray, delay: number) => Promise<void>;
  finish: () => Promise<Blob>;
  cancel: () => void;
};

export function createGifEncoderSession(options: {
  width: number;
  height: number;
  totalFrames: number;
  loop: boolean;
  signal: AbortSignal;
  onProgress: (completed: number, total: number) => void;
}): Promise<GifEncoderSession> {
  return new Promise((resolve, reject) => {
    if (options.signal.aborted) return reject(new DOMException("GIF creation cancelled.", "AbortError"));
    const worker = new Worker(new URL("./gif-encoder.worker.ts", import.meta.url), { type: "module" });
    let ready = false;
    let closed = false;
    let frameResolve: (() => void) | null = null;
    let frameReject: ((error: Error) => void) | null = null;
    let finishResolve: ((blob: Blob) => void) | null = null;
    let finishReject: ((error: Error) => void) | null = null;
    const startupTimer = window.setTimeout(() => fail(new Error("The GIF encoder took too long to start. Try again or reload this page.")), 30_000);

    const terminate = () => {
      if (closed) return;
      closed = true;
      window.clearTimeout(startupTimer);
      options.signal.removeEventListener("abort", onAbort);
      worker.terminate();
    };

    const fail = (error: Error) => {
      if (closed) return;
      if (!ready) reject(error);
      frameReject?.(error);
      finishReject?.(error);
      terminate();
    };

    const onAbort = () => fail(new DOMException("GIF creation cancelled.", "AbortError"));
    options.signal.addEventListener("abort", onAbort, { once: true });

    worker.onerror = (event) => fail(new Error(event.message || "The GIF encoder stopped. Try a smaller output."));
    worker.onmessageerror = () => fail(new Error("The GIF encoder could not read a frame. Try creating the GIF again."));
    worker.onmessage = (event: MessageEvent<EncoderResponse>) => {
      const message = event.data;
      if (message.type === "ready") {
        window.clearTimeout(startupTimer);
        ready = true;
        resolve({
          addFrame: (pixels, delay) => new Promise<void>((frameResolvePromise, frameRejectPromise) => {
            if (closed) return frameRejectPromise(new Error("GIF encoding was cancelled."));
            frameResolve = frameResolvePromise;
            frameReject = frameRejectPromise;
            const request: EncoderRequest = { type: "frame", pixels, delay };
            try { worker.postMessage(request, [pixels.buffer as ArrayBuffer]); }
            catch { fail(new Error("The frame could not be sent to the GIF encoder. Try a smaller output.")); }
          }),
          finish: () => new Promise<Blob>((finishResolvePromise, finishRejectPromise) => {
            if (closed) return finishRejectPromise(new Error("GIF encoding was cancelled."));
            finishResolve = finishResolvePromise;
            finishReject = finishRejectPromise;
            const request: EncoderRequest = { type: "finish" };
            try { worker.postMessage(request); }
            catch { fail(new Error("The GIF could not be finalized. Try creating it again.")); }
          }),
          cancel: () => {
            fail(new Error("GIF encoding was cancelled."));
          },
        });
        return;
      }
      if (message.type === "frame-encoded") {
        options.onProgress(message.completedFrames, message.totalFrames);
        frameResolve?.();
        frameResolve = null;
        frameReject = null;
        return;
      }
      if (message.type === "finished") {
        const blob = new Blob([message.bytes], { type: "image/gif" });
        finishResolve?.(blob);
        finishResolve = null;
        finishReject = null;
        terminate();
        return;
      }
      fail(new Error(message.message));
    };

    const request: EncoderRequest = {
      type: "init",
      width: options.width,
      height: options.height,
      totalFrames: options.totalFrames,
      loop: options.loop,
    };
    try { worker.postMessage(request); }
    catch { fail(new Error("The GIF encoder could not start. Try creating the GIF again.")); }
  });
}

