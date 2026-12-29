import type { StudioDocument } from "./model";

const DATABASE = "device-mockups-studio";
const STORE = "drafts";

async function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
    request.onerror = () => reject(request.error ?? new Error("Local studio storage is unavailable."));
  });
}

async function run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE, mode);
    const request = operation(tx.objectStore(STORE));
    let result: T;
    request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => { database.close(); resolve(result); };
    tx.onerror = () => { database.close(); reject(tx.error ?? new Error("Studio draft could not be saved.")); };
    tx.onabort = () => { database.close(); reject(tx.error ?? new Error("Studio draft was interrupted.")); };
  });
}

export const studioStorage = {
  load: () => run<StudioDocument | undefined>("readonly", (store) => store.get("active")),
  save: async (document: StudioDocument) => { await run("readwrite", (store) => store.put(document, "active")); },
  clear: async () => { await run("readwrite", (store) => store.delete("active")); },
};
