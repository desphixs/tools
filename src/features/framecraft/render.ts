import type { Composition, ScreenshotSettings } from "./model";
import type { VideoClip } from "@/features/shared/video-timeline";

export type LoadedImage = { image: CanvasImageSource; width: number; height: number; timeline?: VideoClip[] };

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(Math.max(radius, 0), width / 2, height / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, r);
}

function drawGradient(ctx: CanvasRenderingContext2D, width: number, height: number, from: string, to: string, angle: number) {
  const radians = ((angle - 90) * Math.PI) / 180;
  const length = Math.abs(width * Math.cos(radians)) + Math.abs(height * Math.sin(radians));
  const cx = width / 2;
  const cy = height / 2;
  const dx = Math.cos(radians) * length / 2;
  const dy = Math.sin(radians) * length / 2;
  const gradient = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function fitRect(iw: number, ih: number, x: number, y: number, width: number, height: number, fit: "cover" | "contain", zoom: number, offsetX: number, offsetY: number) {
  const scale = (fit === "cover" ? Math.max(width / iw, height / ih) : Math.min(width / iw, height / ih)) * zoom;
  const drawWidth = iw * scale;
  const drawHeight = ih * scale;
  return {
    x: x + (width - drawWidth) / 2 + offsetX,
    y: y + (height - drawHeight) / 2 + offsetY,
    width: drawWidth,
    height: drawHeight,
  };
}

function drawBackground(ctx: CanvasRenderingContext2D, composition: Composition, images: Map<string, LoadedImage>) {
  const { width, height, transparentCorners } = composition.canvas;
  const bg = composition.background;

  if (transparentCorners) {
    ctx.clearRect(0, 0, width, height);
  } else {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, width, height);
  }

  if (bg.type === "solid") {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, width, height);
  } else if (bg.type === "gradient") {
    drawGradient(ctx, width, height, bg.gradientFrom, bg.gradientTo, bg.gradientAngle);
  } else if (bg.type === "image" && bg.assetId) {
    const loaded = images.get(bg.assetId);
    if (loaded) {
      ctx.save();
      roundedRectPath(ctx, 0, 0, width, height, composition.canvas.radius);
      ctx.clip();
      ctx.globalAlpha = bg.opacity / 100;
      ctx.filter = `blur(${bg.blur}px) brightness(${bg.brightness}%) contrast(${bg.contrast}%) saturate(${bg.saturation}%) grayscale(${bg.grayscale}%)`;
      const rect = fitRect(
        loaded.width,
        loaded.height,
        0,
        0,
        width,
        height,
        bg.fit,
        bg.zoom,
        (bg.x / 100) * width,
        (bg.y / 100) * height,
      );
      ctx.drawImage(loaded.image, rect.x, rect.y, rect.width, rect.height);
      ctx.restore();
      ctx.filter = "none";
    }
  }

  if (bg.texture > 0) {
    ctx.save();
    ctx.globalAlpha = (bg.texture / 100) * 0.14;
    const tile = document.createElement("canvas");
    tile.width = tile.height = 18;
    const tileContext = tile.getContext("2d");
    if (tileContext) {
      tileContext.fillStyle = "rgba(255,255,255,0.75)";
      tileContext.fillRect(2, 2, 1, 1);
      tileContext.fillRect(11, 7, 1, 1);
      tileContext.fillRect(6, 14, 1, 1);
      const pattern = ctx.createPattern(tile, "repeat");
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
      }
    }
    ctx.restore();
  }

  if (bg.vignette > 0) {
    const vignette = ctx.createRadialGradient(width / 2, height / 2, width * 0.14, width / 2, height / 2, Math.max(width, height) * 0.72);
    vignette.addColorStop(0, "#00000000");
    vignette.addColorStop(1, `rgba(10, 8, 20, ${Math.min(0.82, bg.vignette / 100)})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  if (bg.overlayType === "solid" && bg.overlayOpacity > 0) {
    ctx.globalAlpha = bg.overlayOpacity / 100;
    ctx.fillStyle = bg.overlayColor;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  } else if (bg.overlayType === "gradient" && bg.overlayOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = bg.overlayOpacity / 100;
    drawGradient(ctx, width, height, bg.overlayColor, bg.overlayColorEnd, bg.overlayAngle);
    ctx.restore();
  }
}

function drawScreenshotShadow(ctx: CanvasRenderingContext2D, settings: ScreenshotSettings) {
  if (!settings.shadowEnabled || settings.shadowOpacity <= 0) return;
  const { x, y, width, height, rotation } = settings;
  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.globalAlpha = settings.shadowOpacity / 100;
  ctx.fillStyle = settings.shadowColor;
  ctx.shadowColor = settings.shadowColor;
  ctx.shadowBlur = settings.shadowBlur;
  ctx.shadowOffsetX = settings.shadowX;
  ctx.shadowOffsetY = settings.shadowY;
  const shadowWidth = settings.shadowWidth ?? width;
  const shadowHeight = settings.shadowHeight ?? height;
  const spread = settings.shadowSpread;
  roundedRectPath(ctx, -shadowWidth / 2 - spread, -shadowHeight / 2 - spread, shadowWidth + spread * 2, shadowHeight + spread * 2, settings.cornerRadius + spread);
  ctx.fill();
  ctx.restore();
}

function drawScreenshot(ctx: CanvasRenderingContext2D, settings: ScreenshotSettings, loaded: LoadedImage | undefined, selected: boolean, selectionColor: string, showSelectionOutline: boolean, showResizeHandle: boolean) {
  if (!settings.assetId || !loaded) return;
  const { x, y, width, height, rotation } = settings;
  const cx = x + width / 2;
  const cy = y + height / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.globalAlpha = settings.opacity / 100;

  roundedRectPath(ctx, -width / 2, -height / 2, width, height, settings.cornerRadius);
  ctx.clip();
  if (settings.fit === "contain") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-width / 2, -height / 2, width, height);
  }
  const rect = fitRect(
    loaded.width,
    loaded.height,
    -width / 2,
    -height / 2,
    width,
    height,
    settings.fit,
    settings.cropZoom,
    (settings.cropX / 100) * width,
    (settings.cropY / 100) * height,
  );
  ctx.drawImage(loaded.image, rect.x, rect.y, rect.width, rect.height);
  if (settings.innerShadowEnabled && settings.innerShadowOpacity > 0) {
    const spread = Math.min(settings.innerShadowSpread, Math.max(0, Math.min(width, height) / 2 - 1));
    const innerWidth = Math.max(1, width - spread * 2);
    const innerHeight = Math.max(1, height - spread * 2);
    const shadowPadding = settings.innerShadowBlur * 3 + Math.abs(settings.innerShadowX) + Math.abs(settings.innerShadowY) + spread + 1;
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = settings.innerShadowOpacity / 100;
    ctx.shadowColor = settings.innerShadowColor;
    ctx.shadowBlur = settings.innerShadowBlur;
    ctx.shadowOffsetX = settings.innerShadowX;
    ctx.shadowOffsetY = settings.innerShadowY;
    ctx.fillStyle = settings.innerShadowColor;
    ctx.beginPath();
    ctx.rect(-width / 2 - shadowPadding, -height / 2 - shadowPadding, width + shadowPadding * 2, height + shadowPadding * 2);
    ctx.roundRect(-innerWidth / 2, -innerHeight / 2, innerWidth, innerHeight, Math.max(0, settings.cornerRadius - spread));
    ctx.fill("evenodd");
    ctx.restore();
  }
  ctx.restore();

  if (settings.borderWidth > 0 && settings.borderOpacity > 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.globalAlpha = settings.borderOpacity / 100;
    const borderOffset = settings.borderWidth / 2 * (settings.borderPosition === "outside" ? -1 : 1);
    roundedRectPath(
      ctx,
      -width / 2 + borderOffset,
      -height / 2 + borderOffset,
      width - borderOffset * 2,
      height - borderOffset * 2,
      Math.max(0, settings.cornerRadius - borderOffset),
    );
    ctx.strokeStyle = settings.borderColor;
    ctx.lineWidth = settings.borderWidth;
    ctx.stroke();
    ctx.restore();
  }

  if (selected) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.globalAlpha = 1;
    if (showSelectionOutline) {
      ctx.strokeStyle = selectionColor;
      ctx.lineWidth = Math.max(1.5, width / 450);
      ctx.setLineDash([8, 6]);
      roundedRectPath(ctx, -width / 2 - 2, -height / 2 - 2, width + 4, height + 4, settings.cornerRadius);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (showResizeHandle) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = selectionColor;
      ctx.lineWidth = Math.max(2, width / 300);
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, Math.max(7, width / 70), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

export type CompositionRenderCache = { background: HTMLCanvasElement; shadow?: HTMLCanvasElement };

/** Cache static layers once per video render instead of repainting them for each frame. */
export function createCompositionRenderCache(composition: Composition, images: Map<string, LoadedImage>, outputScale = 1): CompositionRenderCache | undefined {
  const { width, height } = composition.canvas;
  const pixelWidth = Math.round(width * outputScale);
  const pixelHeight = Math.round(height * outputScale);
  // Avoid holding two very large extra canvases for unusually large projects.
  if (composition.canvas.transparentCorners || pixelWidth * pixelHeight > 8_000_000) return undefined;
  const makeCanvas = () => {
    const canvas = document.createElement("canvas");
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas rendering is not available in this browser.");
    ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    return { canvas, ctx };
  };
  const background = makeCanvas();
  drawBackground(background.ctx, composition, images);
  const screenshot = composition.screenshot;
  if (!screenshot.assetId || !images.has(screenshot.assetId) || !screenshot.shadowEnabled || screenshot.shadowOpacity <= 0) return { background: background.canvas };
  const shadow = makeCanvas();
  drawScreenshotShadow(shadow.ctx, screenshot);
  return { background: background.canvas, shadow: shadow.canvas };
}

export function renderComposition(
  canvas: HTMLCanvasElement,
  composition: Composition,
  images: Map<string, LoadedImage>,
  selected = false,
  comparison = false,
  jpegMatte?: string,
  showGuides = false,
  selectionColor = "#7047eb",
  outputScale = 1,
  showSelectionOutline = false,
  showResizeHandle = false,
  cache?: CompositionRenderCache,
) {
  const { width, height, radius, transparentCorners } = composition.canvas;
  const outputWidth = Math.round(width * outputScale);
  const outputHeight = Math.round(height * outputScale);
  if (canvas.width !== outputWidth || canvas.height !== outputHeight) {
    canvas.width = outputWidth;
    canvas.height = outputHeight;
  }
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("Canvas rendering is not available in this browser.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0);
  ctx.clearRect(0, 0, width, height);

  if (!transparentCorners || jpegMatte) {
    ctx.fillStyle = jpegMatte ?? (transparentCorners ? "#ffffff" : composition.background.color);
    ctx.fillRect(0, 0, width, height);
  }
  ctx.save();
  roundedRectPath(ctx, 0, 0, width, height, radius);
  ctx.clip();
  if (comparison && composition.screenshot.assetId) {
    const source = images.get(composition.screenshot.assetId);
    if (source) {
      ctx.fillStyle = "#f5f5f5";
      ctx.fillRect(0, 0, width, height);
      const fit = fitRect(source.width, source.height, 0, 0, width, height, "contain", 1, 0, 0);
      ctx.drawImage(source.image, fit.x, fit.y, fit.width, fit.height);
    }
  } else {
    if (cache) ctx.drawImage(cache.background, 0, 0, width, height);
    else drawBackground(ctx, composition, images);
    if (selected && showGuides && composition.screenshot.assetId) {
      const screenshot = composition.screenshot;
      const nearCenterX = Math.abs(screenshot.x + screenshot.width / 2 - width / 2) < width * 0.035;
      const nearCenterY = Math.abs(screenshot.y + screenshot.height / 2 - height / 2) < height * 0.035;
      ctx.save();
      ctx.strokeStyle = selectionColor;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = Math.max(1, width / 1200);
      ctx.setLineDash([10, 9]);
      if (nearCenterX) {
        ctx.beginPath();
        ctx.moveTo(width / 2, 0);
        ctx.lineTo(width / 2, height);
        ctx.stroke();
      }
      if (nearCenterY) {
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    const loadedScreenshot = composition.screenshot.assetId ? images.get(composition.screenshot.assetId) : undefined;
    if (loadedScreenshot && composition.screenshot.assetId) {
      if (cache?.shadow) ctx.drawImage(cache.shadow, 0, 0, width, height);
      else drawScreenshotShadow(ctx, composition.screenshot);
    }
    drawScreenshot(ctx, composition.screenshot, loadedScreenshot, selected, selectionColor, showSelectionOutline, showResizeHandle);
  }
  ctx.restore();

  if (radius > 0 && !transparentCorners) {
    ctx.save();
    roundedRectPath(ctx, 0.5, 0.5, width - 1, height - 1, radius);
    ctx.strokeStyle = "rgba(20,16,34,0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

export type ScreenshotResizeEdge = "left" | "right" | "top" | "bottom" | "corner";

export function hitTestScreenshot(settings: ScreenshotSettings, x: number, y: number, tolerance = 10) {
  const radians = (-settings.rotation * Math.PI) / 180;
  const cx = settings.x + settings.width / 2;
  const cy = settings.y + settings.height / 2;
  const dx = x - cx;
  const dy = y - cy;
  const localX = dx * Math.cos(radians) - dy * Math.sin(radians) + settings.width / 2;
  const localY = dx * Math.sin(radians) + dy * Math.cos(radians) + settings.height / 2;
  const inside = localX >= 0 && localX <= settings.width && localY >= 0 && localY <= settings.height;
  const nearX = localX >= -tolerance && localX <= settings.width + tolerance;
  const nearY = localY >= -tolerance && localY <= settings.height + tolerance;
  let resize: ScreenshotResizeEdge | null = null;
  if (Math.abs(localX - settings.width) <= tolerance && Math.abs(localY - settings.height) <= tolerance) resize = "corner";
  else if (nearY && Math.abs(localX) <= tolerance) resize = "left";
  else if (nearY && Math.abs(localX - settings.width) <= tolerance) resize = "right";
  else if (nearX && Math.abs(localY) <= tolerance) resize = "top";
  else if (nearX && Math.abs(localY - settings.height) <= tolerance) resize = "bottom";
  return { inside, resize };
}
