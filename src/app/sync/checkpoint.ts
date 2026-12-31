import type { Records } from "./storage";

export type Checkpoint = { revision: number; records: Records };

// Keep the last acknowledged state outside the localStorage quota. Comparing
// it with localStorage also recovers edits made offline or just before a reload.
export async function checkpoint(id: string, value?: Checkpoint) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("ordo-sync", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("checkpoint");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<Checkpoint | undefined>((resolve, reject) => {
      const tx = db.transaction("checkpoint", value ? "readwrite" : "readonly");
      const store = tx.objectStore("checkpoint");
      const request = value ? store.put(value, id) : store.get(id);
      tx.oncomplete = () => resolve(value ?? (request.result as Checkpoint | undefined));
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
