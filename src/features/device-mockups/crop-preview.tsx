"use client";

import { useEffect, useState } from "react";
import type { MockupAsset, MockupComposition, MockupTemplate } from "./model";
import { constrainCrop } from "./crop";

export function CropPreview({ asset, composition, template }: { asset: MockupAsset; composition: MockupComposition; template: MockupTemplate }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(asset.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [asset]);
  const crop = constrainCrop(composition, template, asset);
  const aspect = asset.width / asset.height / template.screenAspectRatio;
  const width = (composition.fit === "fill" ? Math.max(1, aspect) : Math.min(1, aspect)) * composition.zoom * 100;
  return <div>
    <p className="mb-2 text-xs font-medium text-muted-foreground">Screen crop</p>
    <div className="flex justify-center rounded-[var(--radius-control)] bg-muted p-3">
      <div className="relative max-w-full overflow-hidden bg-background shadow-[var(--shadow-card)]" style={{ aspectRatio: template.screenAspectRatio, width: template.screenAspectRatio >= 1 ? "100%" : undefined, height: template.screenAspectRatio < 1 ? 180 : undefined }}>
        {url && <img src={url} alt="" className="absolute max-w-none" style={{ width: `${width}%`, left: `${50 + crop.panX}%`, top: `${50 + crop.panY}%`, transform: "translate(-50%, -50%)" }} />}
      </div>
    </div>
  </div>;
}
