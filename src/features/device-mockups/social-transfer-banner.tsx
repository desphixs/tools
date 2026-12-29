"use client";

import { useEffect, useState } from "react";
import { deleteMockupTransfer, readMockupTransfer, type MockupTransfer } from "../social-asset-exporter/mockup-transfer";

export function SocialTransferBanner({ onImport, onReturn, disabled }: { onImport: (file: File) => Promise<boolean>; onReturn: () => Promise<void>; disabled: boolean }) {
  const [transfer, setTransfer] = useState<MockupTransfer | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("social-transfer");
    if (!id) return;
    let active = true;
    void readMockupTransfer(id).then((record) => { if (active) { setTransfer(record); if (!record) setMessage("The transfer is missing or expired. Send the image again from Social Asset Pack."); } }).catch(() => { if (active) setMessage("The transfer could not be read from local storage."); });
    return () => { active = false; };
  }, []);
  if (!transfer && !message) return null;
  return <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-4 py-3 text-sm" role="status">
    <span className="flex-1">{transfer ? `From ${transfer.packName}: ${transfer.placementName}. Importing replaces the current screenshot.` : message}</span>
    {transfer && message && <span>{message}</span>}
    {transfer && <button type="button" disabled={disabled} className="rounded border border-border bg-background px-3 py-1.5 disabled:opacity-50" onClick={() => void (async () => {
      const imported = await onImport(new File([transfer.blob], transfer.name, { type: "image/png" }));
      if (imported) { await deleteMockupTransfer(transfer.id).catch(() => {}); setTransfer(null); setMessage("Social image added to this mockup."); }
    })()}>Use image</button>}
    <button type="button" disabled={disabled} className="underline disabled:opacity-50" onClick={() => void (async () => { try { await onReturn(); window.location.assign("/tools/social-asset-exporter"); } catch { setMessage("Could not save this draft locally. Download a project before leaving."); } })()}>Back to social pack</button>
  </div>;
}
