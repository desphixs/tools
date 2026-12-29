/** Draw only when a decoded video frame is available. */
export function scheduleVideoFrames(video: HTMLVideoElement, draw: () => void): () => void {
  let active = true;
  let handle = 0;
  if (typeof video.requestVideoFrameCallback === "function") {
    const next = () => {
      if (!active || video.paused || video.ended) return;
      draw();
      if (active && !video.paused && !video.ended) handle = video.requestVideoFrameCallback(next);
    };
    handle = video.requestVideoFrameCallback(next);
    return () => { active = false; video.cancelVideoFrameCallback(handle); };
  }

  let lastTime = -1;
  const next = () => {
    if (!active || video.paused || video.ended) return;
    if (video.currentTime !== lastTime) { lastTime = video.currentTime; draw(); }
    if (active && !video.paused && !video.ended) handle = requestAnimationFrame(next);
  };
  handle = requestAnimationFrame(next);
  return () => { active = false; cancelAnimationFrame(handle); };
}
