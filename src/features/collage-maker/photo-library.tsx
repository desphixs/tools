"use client";
/* eslint-disable @next/next/no-img-element -- Thumbnails use local user-provided blob URLs. */

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { photoIdsFor, type CollageAsset, type CollageComposition } from "./model";

export const PHOTO_DRAG = "application/x-collage-photo";
export const CELL_DRAG = "application/x-collage-cell";

type LibraryProps = {
  composition: CollageComposition;
  assets: Map<string, CollageAsset>;
  selectedId: string | null;
  onAdd: () => void;
  onPlace: (photoId: string, cellId: string) => void;
  onDelete: (photoId: string) => void;
  onReorder: (photoId: string, targetId: string) => void;
  onSelect: (cellId: string) => void;
  onEdit: () => void;
  onRemove: (cellId: string) => void;
  onSwap: (firstId: string, secondId: string) => void;
};

function Thumbnail({ asset }: { asset?: CollageAsset }) {
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!asset || !imageRef.current) return;
    const objectUrl = URL.createObjectURL(asset.blob);
    imageRef.current.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [asset]);
  return asset ? <img ref={imageRef} alt="" className="size-12 shrink-0 rounded-[var(--radius-control)] object-cover" /> : <span aria-hidden="true" className="size-12 shrink-0 rounded-[var(--radius-control)] bg-muted" />;
}

export function PhotoTray({ composition, assets, selectedId, onAdd, onPlace, onDelete, onReorder }: LibraryProps) {
  const ids = photoIdsFor(composition);
  return <div className="space-y-4 p-4 sm:p-5">
    <div className="flex items-center justify-between gap-2"><div><h2 id="collage-photos-heading" tabIndex={-1} className="text-sm font-semibold">Photos</h2><p className="mt-1 text-xs text-muted-foreground">Use a photo in any cell, or drag it onto the canvas.</p></div><Button size="sm" variant="outline" onClick={onAdd}>Add photos</Button></div>
    {!ids.length && <p className="rounded-[var(--radius-control)] bg-muted/60 p-3 text-xs text-muted-foreground">Add photos to start your library.</p>}
    <ul className="space-y-2" aria-label="Photo library">{ids.map((id, index) => {
      const asset = assets.get(id);
      const uses = composition.cells.filter((cell) => cell.assetId === id).length;
      return <li key={id} draggable onDragStart={(event) => { event.dataTransfer.setData(PHOTO_DRAG, id); event.dataTransfer.effectAllowed = "copyMove"; }} onDragOver={(event) => { if (event.dataTransfer.types.includes(PHOTO_DRAG)) event.preventDefault(); }} onDrop={(event) => { const source = event.dataTransfer.getData(PHOTO_DRAG); if (source) { event.preventDefault(); event.stopPropagation(); onReorder(source, id); } }} className="space-y-2 rounded-[var(--radius-control)] border border-border bg-background p-2">
        <div className="flex min-w-0 items-center gap-2"><Thumbnail asset={asset} /><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium" title={asset?.name}>{asset?.name ?? "Photo unavailable"}</p><p className="text-xs text-muted-foreground">{uses ? `Used in ${uses} ${uses === 1 ? "cell" : "cells"}` : "Not placed"}{composition.background.imageId === id ? " · Background" : ""}</p></div></div>
        <div className="flex flex-wrap gap-1"><Button size="sm" variant="secondary" disabled={!selectedId || !asset} onClick={() => selectedId && onPlace(id, selectedId)}>{composition.cells.find((cell) => cell.id === selectedId)?.assetId ? "Replace selected photo" : "Use in selected cell"}</Button><Button size="sm" variant="outline" disabled={index === 0} aria-label={`Move ${asset?.name ?? "photo"} earlier`} onClick={() => onReorder(id, ids[index - 1])}>↑</Button><Button size="sm" variant="outline" disabled={index === ids.length - 1} aria-label={`Move ${asset?.name ?? "photo"} later`} onClick={() => onReorder(id, ids[index + 1])}>↓</Button><Button size="sm" variant="ghost" aria-label={`Delete ${asset?.name ?? "photo"} from project`} onClick={() => onDelete(id)}>Delete</Button></div>
      </li>;
    })}</ul>
  </div>;
}

export function CellList({ composition, assets, selectedId, onSelect, onEdit, onRemove, onSwap, onPlace }: LibraryProps) {
  return <div className="space-y-4 p-4 sm:p-5"><div><h2 className="text-sm font-semibold">Cells</h2><p className="mt-1 text-xs text-muted-foreground">Select a cell to edit it. Drag a photo or another cell here to place or swap.</p></div>
    <ul className="space-y-2" aria-label="Collage cells">{composition.cells.map((cell, index) => {
      const name = cell.assetId ? assets.get(cell.assetId)?.name ?? "Photo unavailable" : "Empty";
      return <li key={cell.id} draggable onDragStart={(event) => { event.dataTransfer.setData(CELL_DRAG, cell.id); event.dataTransfer.effectAllowed = "move"; }} onDragOver={(event) => { if (event.dataTransfer.types.includes(PHOTO_DRAG) || event.dataTransfer.types.includes(CELL_DRAG)) event.preventDefault(); }} onDrop={(event) => { const photo = event.dataTransfer.getData(PHOTO_DRAG); const source = event.dataTransfer.getData(CELL_DRAG); if (photo || source) { event.preventDefault(); event.stopPropagation(); if (photo) onPlace(photo, cell.id); else onSwap(source, cell.id); } }} className="space-y-2 rounded-[var(--radius-control)] border border-border bg-background p-3">
        <button type="button" aria-pressed={selectedId === cell.id} onClick={() => onSelect(cell.id)} className="block w-full rounded text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">Cell {index + 1}{selectedId === cell.id ? " · Selected" : ""}<span className="mt-1 block truncate text-xs font-normal text-muted-foreground">{name}</span></button>
        <div className="flex flex-wrap items-center gap-2">{selectedId === cell.id && <Button size="sm" variant="secondary" onClick={onEdit}>Edit cell</Button>}{cell.assetId && <Button size="sm" variant="ghost" onClick={() => onRemove(cell.id)}>Remove image</Button>}
          <label className="text-xs text-muted-foreground">Swap with <select aria-label={`Swap cell ${index + 1} with`} value="" onChange={(event) => { if (event.target.value) onSwap(cell.id, event.target.value); }} className="ml-1 max-w-32 rounded-[var(--radius-control)] border border-input bg-background p-1 text-foreground"><option value="">Choose cell</option>{composition.cells.map((other, otherIndex) => other.id !== cell.id && <option key={other.id} value={other.id}>Cell {otherIndex + 1}</option>)}</select></label>
        </div>
      </li>;
    })}</ul>
  </div>;
}
