/** Temporary, incremental recording storage. Each completed chunk is committed separately. */
export class RecordingChunks {
  private readonly id = crypto.randomUUID();
  private nextIndex = 0;
  private pending = Promise.resolve();
  private fallback: Array<{ index: number; data: Blob }> = [];
  private failed = false;
  private pendingBytes = 0;
  private backlogNotified = false;

  private constructor(
    private readonly db: IDBDatabase | null,
    private readonly onStorageFailure: () => void,
  ) {}

  static async create(onStorageFailure: () => void): Promise<RecordingChunks> {
    try {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("screen-recorder-chunks", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("chunks", { keyPath: ["recordingId", "index"] });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error("Recording storage is unavailable."));
      });
      return new RecordingChunks(db, onStorageFailure);
    } catch {
      return new RecordingChunks(null, onStorageFailure);
    }
  }

  get diskBacked(): boolean {
    return this.db !== null;
  }

  append(data: Blob): void {
    if (!data.size) return;
    const index = this.nextIndex++;
    this.pendingBytes += data.size;
    if (this.db && !this.backlogNotified && this.pendingBytes > 64 * 1024 * 1024) {
      this.backlogNotified = true;
      this.onStorageFailure();
    }
    this.pending = this.pending.then(async () => {
      if (!this.db || this.failed) {
        this.fallback.push({ index, data });
        return;
      }
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = this.db!.transaction("chunks", "readwrite");
          transaction.objectStore("chunks").put({ recordingId: this.id, index, data });
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
        });
      } catch {
        this.failed = true;
        this.fallback.push({ index, data });
        this.onStorageFailure();
      }
    }).finally(() => { this.pendingBytes -= data.size; });
  }

  async finish(type: string): Promise<Blob> {
    await this.pending;
    let saved: Array<{ index: number; data: Blob }> = [];
    if (this.db) {
      saved = await new Promise((resolve, reject) => {
        const transaction = this.db!.transaction("chunks", "readonly");
        const range = IDBKeyRange.bound([this.id, 0], [this.id, Number.MAX_SAFE_INTEGER]);
        const request = transaction.objectStore("chunks").getAll(range);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        transaction.onabort = () => reject(transaction.error);
      });
    }
    const chunks = [...saved, ...this.fallback].sort((a, b) => a.index - b.index);
    return new Blob(chunks.map((chunk) => chunk.data), { type });
  }

  async discard(): Promise<void> {
    await this.pending;
    if (this.db) {
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = this.db!.transaction("chunks", "readwrite");
          const range = IDBKeyRange.bound([this.id, 0], [this.id, Number.MAX_SAFE_INTEGER]);
          transaction.objectStore("chunks").delete(range);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
        });
      } finally {
        this.db.close();
      }
    }
    this.fallback = [];
  }
}
