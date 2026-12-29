import { projectAssetIds, validateComposition, type CollageAsset, type CollageComposition } from "./model";

const DB_NAME = "collage-maker-local";
const DB_VERSION = 1;
const ASSETS = "assets";
const DRAFTS = "drafts";
const DRAFT_VERSION = 2;

export type RecoveryDraft = { composition: CollageComposition; updatedAt: number; schemaVersion?: number };

export interface CollageStorage {
  saveAsset(asset: CollageAsset): Promise<void>;
  getAsset(id: string): Promise<CollageAsset | undefined>;
  saveDraft(composition: CollageComposition, sessionAssets: Map<string, CollageAsset>): Promise<number>;
  getDraft(): Promise<RecoveryDraft | undefined>;
  clearDraft(): Promise<void>;
  cleanupUnused(protectedIds: string[]): Promise<number>;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ASSETS)) db.createObjectStore(ASSETS, { keyPath: "id" });
      if (!db.objectStoreNames.contains(DRAFTS)) db.createObjectStore(DRAFTS, { keyPath: "key" });
    };
    request.onsuccess = () => {
      if (blocked) { request.result.close(); return; }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onblocked = () => { blocked = true; reject(new Error("Local storage is blocked. Close other tabs and retry.")); };
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
  });
}

async function request<T>(storeName: string, mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const req = operation(tx.objectStore(storeName));
    let result: T;
    req.onsuccess = () => { result = req.result; };
    req.onerror = () => reject(req.error ?? new Error("Local storage operation failed."));
    tx.oncomplete = () => { db.close(); resolve(result!); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("Local storage transaction was interrupted.")); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error("Local storage transaction failed.")); };
  });
}

export const collageStorage: CollageStorage = {
  async saveAsset(asset) { await request(ASSETS, "readwrite", (store) => store.put(asset)); },
  getAsset(id) { return request(ASSETS, "readonly", (store) => store.get(id)); },
  async saveDraft(composition, sessionAssets) {
    const db = await openDatabase();
    const updatedAt = Date.now();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([ASSETS, DRAFTS], "readwrite");
      const assets = tx.objectStore(ASSETS);
      const ids = projectAssetIds(composition);
      let pending = ids.length;
      let failure: Error | undefined;
      const saveRecord = () => tx.objectStore(DRAFTS).put({ key: "active", schemaVersion: DRAFT_VERSION, composition, updatedAt });
      if (!pending) saveRecord();
      for (const id of ids) {
        const sessionAsset = sessionAssets.get(id);
        const get = assets.get(id);
        get.onsuccess = () => {
          if (!(get.result?.blob instanceof Blob)) {
            if (sessionAsset?.blob instanceof Blob) assets.put(sessionAsset);
            else { failure = new Error("A photo is missing. Restore it or open a project file containing it before saving locally."); tx.abort(); return; }
          }
          if (--pending === 0) saveRecord();
        };
      }
      tx.oncomplete = () => { db.close(); resolve(updatedAt); };
      tx.onabort = () => { db.close(); reject(failure ?? tx.error ?? new Error("Saving the local draft was interrupted.")); };
      tx.onerror = () => { /* onabort reports the failure */ };
    });
  },
  async getDraft() {
    const draft = await request<RecoveryDraft | undefined>(DRAFTS, "readonly", (store) => store.get("active"));
    if (draft && ((draft.schemaVersion !== undefined && draft.schemaVersion !== 1 && draft.schemaVersion !== DRAFT_VERSION) || !validateComposition(draft.composition) || !Number.isFinite(new Date(draft.updatedAt).getTime()))) throw new Error("The local recovery draft is unsupported or damaged. Open a saved project file instead.");
    return draft;
  },
  async clearDraft() { await request(DRAFTS, "readwrite", (store) => store.delete("active")); },
  async cleanupUnused(protectedIds) {
    const db = await openDatabase();
    const cutoff = Date.now() - 5 * 60 * 1000;
    return new Promise((resolve, reject) => {
      const tx = db.transaction([ASSETS, DRAFTS], "readwrite");
      const keep = new Set(protectedIds);
      let removed = 0;
      let failure: Error | undefined;
      const draft = tx.objectStore(DRAFTS).get("active");
      draft.onsuccess = () => {
        if (draft.result) {
          if (!validateComposition(draft.result.composition) || (draft.result.schemaVersion !== undefined && draft.result.schemaVersion !== 1 && draft.result.schemaVersion !== DRAFT_VERSION)) { failure = new Error("The local draft cannot be read, so no images were removed."); tx.abort(); return; }
          projectAssetIds(draft.result.composition).forEach((id) => keep.add(id));
        }
        const cursor = tx.objectStore(ASSETS).openCursor();
        cursor.onsuccess = () => {
          const item = cursor.result;
          if (!item) return;
          const asset = item.value as CollageAsset;
          if (!keep.has(asset.id) && typeof asset.updatedAt === "number" && asset.updatedAt < cutoff) { item.delete(); removed += 1; }
          item.continue();
        };
      };
      tx.oncomplete = () => { db.close(); resolve(removed); };
      tx.onabort = () => { db.close(); reject(failure ?? tx.error ?? new Error("Could not clean up local images.")); };
      tx.onerror = () => { /* onabort reports the failure */ };
    });
  },
};

export function createAssetId() { return crypto.randomUUID(); }

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read image data."));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read image data."));
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string) {
  if (!/^data:image\/(png|jpeg|webp);base64,/i.test(dataUrl)) throw new Error("Project images must be PNG, JPEG, or WebP data.");
  const response = await fetch(dataUrl);
  if (!response.ok) throw new Error("Project image could not be restored.");
  return response.blob();
}
