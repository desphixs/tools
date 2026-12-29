export type MockupTransfer = { id: string; blob: Blob; name: string; packName: string; placementName: string; createdAt: number };
const DB = "social-mockup-transfer";
const STORE = "transfers";
const TTL = 24 * 60 * 60 * 1000;

async function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
    request.onerror = () => reject(request.error ?? new Error("Could not open local transfer storage."));
  });
}
async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = action(transaction.objectStore(STORE));
    let result: T;
    request.onsuccess = () => { result = request.result; };
    transaction.oncomplete = () => { db.close(); resolve(result); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("Local transfer failed.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Local transfer was interrupted.")); };
  });
}
export async function saveMockupTransfer(transfer: MockupTransfer) {
  if (!(transfer.blob instanceof Blob) || transfer.blob.type !== "image/png" || transfer.blob.size > 40 * 1024 * 1024) throw new Error("The rendered image exceeds the mockup transfer limit of 40 MB.");
  // Keep only one pending transfer to bound local storage use.
  await transact("readwrite", (store) => store.clear());
  await transact("readwrite", (store) => store.put(transfer));
}
export async function readMockupTransfer(id: string) {
  const record = await transact<MockupTransfer | undefined>("readonly", (store) => store.get(id));
  if (!record) return null;
  if (typeof record.createdAt !== "number" || !Number.isFinite(record.createdAt) || record.createdAt > Date.now() || Date.now() - record.createdAt > TTL || typeof record.name !== "string" || typeof record.packName !== "string" || typeof record.placementName !== "string" || !(record.blob instanceof Blob) || record.blob.type !== "image/png" || record.blob.size > 40 * 1024 * 1024) { await deleteMockupTransfer(id); return null; }
  return record;
}
export async function deleteMockupTransfer(id: string) { await transact("readwrite", (store) => store.delete(id)); }
