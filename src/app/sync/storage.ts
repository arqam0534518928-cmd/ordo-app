import { loadDay, storedDay } from "../model";

export const dataKey = /^ordo:(day:\d{4}-\d{1,2}-\d{1,2}|targets:\d{4}-\d{1,2}-\d{1,2}|preferences|finance:v1|body:readings:v1|training:v1|training:thresholds)$/;
export type Records = Record<string, unknown>;

export function writeRecord(key: string, value: unknown) {
  try {
    if (!dataKey.test(key)) throw new Error("Unsupported Ordo record");
    const json = JSON.stringify(value);
    if (localStorage.getItem(key) === json) return;
    localStorage.setItem(key, json);
    window.dispatchEvent(new Event("ordo:write"));
  } catch (error) {
    window.dispatchEvent(new Event("ordo:storage-error"));
    throw error;
  }
}

// Native events cover other tabs. Cloud writes notify the current tab too,
// without entering the outgoing queue again.
export function applyRecords(records: Records) {
  for (const [key, value] of Object.entries(records)) {
    if (!dataKey.test(key)) continue;
    const oldValue = localStorage.getItem(key);
    const newValue = JSON.stringify(value);
    if (newValue === oldValue) continue;
    localStorage.setItem(key, newValue);
    window.dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue, storageArea: localStorage }));
  }
}

export function snapshot() {
  const records: Records = {};
  for (const key of Object.keys(localStorage)) {
    if (dataKey.test(key)) {
      const raw = localStorage.getItem(key);
      if (raw) records[key] = JSON.parse(raw);
    } else if (/^ordo-\d{4}-\d{1,2}-\d{1,2}$/.test(key)) {
      const id = key.slice(5);
      if (!localStorage.getItem("ordo:day:" + id) && storedDay(id)) {
        records["ordo:day:" + id] = loadDay(id, false);
      }
    }
  }
  return records;
}

export function watchRecords(listener: (key: string) => void) {
  const change = (event: StorageEvent) => {
    if (event.key && dataKey.test(event.key)) listener(event.key);
  };
  window.addEventListener("storage", change);
  return () => window.removeEventListener("storage", change);
}
