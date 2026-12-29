import { createDefaultComposition, validateComposition, validateAssetMetadata, type BrandSettings, type SocialImageAsset } from "./model";
import type { PlacementId } from "./catalog";

export type BrandPreset = { id: string; name: string; brand: BrandSettings; selectedPlacementIds: PlacementId[]; logo: SocialImageAsset | null };
const DB = "social-asset-brand-presets";
const STORE = "presets";
export const MAX_PRESETS = 5;

export function validateBrandPreset(value: unknown): value is BrandPreset {
  if (!value || typeof value !== "object") return false;
  const preset = value as BrandPreset;
  if (typeof preset.id !== "string" || !preset.id || preset.id.length > 80 || typeof preset.name !== "string" || !preset.name.trim() || preset.name.length > 80) return false;
  if (preset.logo !== null && (!validateAssetMetadata(preset.logo) || !(preset.logo.blob instanceof Blob) || preset.logo.blob.size > 10 * 1024 * 1024 || preset.logo.blob.type !== preset.logo.mimeType)) return false;
  return validateComposition({ ...createDefaultComposition(), brand: preset.brand, selectedPlacementIds: preset.selectedPlacementIds, logoId: preset.logo?.id ?? null });
}
async function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
    request.onerror = () => reject(request.error ?? new Error("Could not open brand preset storage."));
  });
}
async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode); const request = action(tx.objectStore(STORE)); let result: T;
    request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error("Could not save brand presets.")); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("Brand preset storage was interrupted.")); };
  });
}
export async function listBrandPresets() {
  const values = await transact<unknown[]>("readonly", (store) => store.getAll());
  return values.filter(validateBrandPreset).slice(0, MAX_PRESETS);
}
export async function saveBrandPreset(preset: BrandPreset) {
  if (!validateBrandPreset(preset)) throw new Error("The brand preset is invalid or too large.");
  const existing = await listBrandPresets();
  if (!existing.some((item) => item.id === preset.id) && existing.length >= MAX_PRESETS) throw new Error(`Keep up to ${MAX_PRESETS} presets. Remove one first.`);
  await transact("readwrite", (store) => store.put(preset));
}
export async function deleteBrandPreset(id: string) { await transact("readwrite", (store) => store.delete(id)); }
