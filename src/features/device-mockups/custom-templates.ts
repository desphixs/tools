import type { MockupTemplate } from "./model";
import { validateTemplate } from "./catalog";

const DATABASE = "device-mockup-custom-templates";
const STORE = "templates";
const MAX_DATA_LENGTH = 56 * 1024 * 1024;

function validCustom(template: MockupTemplate) {
  return template.id.startsWith("custom-") && typeof template.sceneSrc === "string" &&
    template.sceneSrc.length <= MAX_DATA_LENGTH && /^data:image\/(png|jpeg|webp);base64,/i.test(template.sceneSrc) &&
    template.previewSrc === template.sceneSrc && !template.screenMaskSrc && !template.foregroundSrc &&
    validateTemplate({ ...template, sceneSrc: "/mockups/custom-scene", previewSrc: "/mockups/custom-preview" });
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
    request.onerror = () => reject(request.error ?? new Error("Could not open custom mockup storage."));
  });
}

async function transaction<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = operation(tx.objectStore(STORE));
    let result: T;
    request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error("Custom mockup storage failed.")); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("Custom mockup storage was interrupted.")); };
  });
}

export async function listCustomTemplates(): Promise<MockupTemplate[]> {
  if (typeof indexedDB === "undefined") return [];
  const records = await transaction<MockupTemplate[]>("readonly", (store) => store.getAll());
  return records.filter((record) => record && validCustom(record));
}

export async function saveCustomTemplate(template: MockupTemplate) {
  if (!validCustom(template)) throw new Error("The custom template is invalid. Check its screen corners and image.");
  await transaction("readwrite", (store) => store.add(template));
}

export async function deleteCustomTemplate(id: string) {
  if (!id.startsWith("custom-")) throw new Error("Only custom templates can be removed.");
  await transaction("readwrite", (store) => store.delete(id));
}
