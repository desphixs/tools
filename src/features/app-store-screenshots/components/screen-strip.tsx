import { ArrowLeft, ArrowRight, FileImage, ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import type { DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFileSize, MAX_SCREEN_COUNT, type GalleryScreen } from "../model";

type ScreenStripProps = {
  screens: GalleryScreen[];
  selectedId: string | null;
  imageUrls: Record<string, string>;
  totalBytes: number;
  busy: boolean;
  onAdd: () => void;
  onReplace: () => void;
  onRemove: () => void;
  onSelect: (id: string) => void;
  onMove: (id: string, position: number) => void;
  onDragStart: (event: DragEvent, id: string) => void;
  onDragEnd: () => void;
  onDrop: (event: DragEvent, id: string) => void;
};

export function ScreenStrip({ screens, selectedId, imageUrls, totalBytes, busy, onAdd, onReplace, onRemove, onSelect, onMove, onDragStart, onDragEnd, onDrop }: ScreenStripProps) {
  return <div className="border-t border-border">
    <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
      <div><CardTitle className="text-sm">Screens</CardTitle><CardDescription className="mt-1">Select or reorder your gallery.</CardDescription></div>
      <div className="flex items-center gap-1"><Button variant="ghost" size="icon" aria-label="Replace selected screen" title="Replace selected screen" onClick={onReplace} disabled={!selectedId || busy}><RefreshCw /></Button><Button variant="ghost" size="icon" aria-label="Remove selected screen" title="Remove selected screen" onClick={onRemove} disabled={!selectedId || busy}><Trash2 /></Button><Button variant="outline" size="sm" onClick={onAdd} disabled={screens.length >= MAX_SCREEN_COUNT || busy}><ImagePlus data-icon="inline-start" /> Add</Button></div>
    </CardHeader>
    <CardContent className="min-w-0 px-4 pb-4">
      <div className="flex gap-2 overflow-x-auto pb-2" role="list" aria-label="Screenshot gallery order">
        {screens.map((screen, index) => <div key={screen.id} data-screen-id={screen.id} role="listitem" draggable onDragStart={(event) => onDragStart(event, screen.id)} onDragEnd={onDragEnd} onDragOver={(event) => event.preventDefault()} onDrop={(event) => onDrop(event, screen.id)} className={`relative w-[88px] shrink-0 rounded-[var(--radius-control)] border p-1.5 transition-colors sm:w-[112px] ${selectedId === screen.id ? "border-primary bg-primary/5 ring-2 ring-primary/25" : "border-border bg-muted/20"}`}>
          <button type="button" onClick={() => onSelect(screen.id)} onKeyDown={(event) => {
            if (event.altKey && event.key === "ArrowUp") { event.preventDefault(); onMove(screen.id, index - 1); }
            if (event.altKey && event.key === "ArrowDown") { event.preventDefault(); onMove(screen.id, index + 1); }
          }} aria-label={`Select screen ${index + 1}, ${screen.name}`} aria-pressed={selectedId === screen.id} className="block w-full rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <div className="flex h-24 items-center justify-center overflow-hidden rounded bg-muted/50 sm:h-32">{imageUrls[screen.assetId] ? <img src={imageUrls[screen.assetId]} alt="" className="max-h-full max-w-full object-contain" /> : <FileImage className="size-5 text-muted-foreground" />}</div>
            <span className="mt-1 block truncate text-left text-xs font-medium">{String(index + 1).padStart(2, "0")} · {screen.name}</span>
          </button>
          <div className="mt-1 flex justify-between gap-1">
            <Button size="icon-sm" variant="ghost" className="min-h-10 min-w-10" aria-label={`Move screen ${index + 1} earlier`} disabled={index === 0 || busy} onClick={() => onMove(screen.id, index - 1)}><ArrowLeft /></Button>
            <Button size="icon-sm" variant="ghost" className="min-h-10 min-w-10" aria-label={`Move screen ${index + 1} later`} disabled={index === screens.length - 1 || busy} onClick={() => onMove(screen.id, index + 1)}><ArrowRight /></Button>
          </div>
          <select aria-label={`Move screen ${index + 1} to position`} value={index} onChange={(event) => onMove(screen.id, Number(event.target.value))} className="sr-only">
            {screens.map((item, position) => <option key={item.id} value={position}>{position + 1}</option>)}
          </select>
        </div>)}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>Use the arrows or Alt + ↑ / ↓ to reorder.</span><span>{formatFileSize(totalBytes)} of 80 MB</span></div>
    </CardContent>
  </div>;
}
