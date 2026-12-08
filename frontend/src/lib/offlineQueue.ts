/**
 * Offline log queue (IndexedDB). A log submitted without network is stored with its
 * compressed photo blob and the time it was observed, then auto-submitted when the
 * browser comes back online (the `online` event, app start, and a periodic check).
 */
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { ApiError, uploadForm } from "./api";
import type { SubmitLogResponse } from "./types";

export interface PendingLog {
  id: string;
  site_id: string;
  site_name: string;
  fields: Record<string, string>;
  photo: Blob;
  photo_name: string;
  observed_at: string;
  created_at: number;
  attempts: number;
  last_error?: string;
}

interface QueueDB extends DBSchema {
  pending: { key: string; value: PendingLog };
}

let dbPromise: Promise<IDBPDatabase<QueueDB>> | null = null;
function db() {
  dbPromise ??= openDB<QueueDB>("aquatrace-offline", 1, {
    upgrade(database) {
      database.createObjectStore("pending", { keyPath: "id" });
    },
  });
  return dbPromise;
}

export const QUEUE_EVENT = "aquatrace:queue-changed";
function emit(detail?: unknown) {
  window.dispatchEvent(new CustomEvent(QUEUE_EVENT, { detail }));
}

export async function enqueueLog(entry: Omit<PendingLog, "id" | "created_at" | "attempts">) {
  const item: PendingLog = { ...entry, id: crypto.randomUUID(), created_at: Date.now(), attempts: 0 };
  await (await db()).put("pending", item);
  emit();
  return item;
}

export async function pendingLogs(): Promise<PendingLog[]> {
  try {
    return (await (await db()).getAll("pending")).sort((a, b) => a.created_at - b.created_at);
  } catch {
    return [];
  }
}

export async function removePending(id: string) {
  await (await db()).delete("pending", id);
  emit();
}

let flushing = false;

/** Try to submit every queued log. Returns the number uploaded. */
export async function flushQueue(onUploaded?: (res: SubmitLogResponse, item: PendingLog) => void): Promise<number> {
  if (flushing || !navigator.onLine) return 0;
  flushing = true;
  let uploaded = 0;
  try {
    for (const item of await pendingLogs()) {
      const form = new FormData();
      for (const [k, v] of Object.entries(item.fields)) form.append(k, v);
      form.append("site_id", item.site_id);
      form.append("observed_at", item.observed_at);
      form.append("photo", item.photo, item.photo_name);
      try {
        const res = await uploadForm<SubmitLogResponse>("/logs", form);
        await removePending(item.id);
        uploaded += 1;
        onUploaded?.(res, item);
      } catch (err) {
        const e = err as ApiError;
        if (e.isNetwork || e.status >= 500 || e.status === 401) break; // try again later
        // A permanent rejection (invalid site, too old, bad photo): drop it but keep a record.
        item.attempts += 1;
        item.last_error = e.message;
        if (item.attempts >= 3) await removePending(item.id);
        else await (await db()).put("pending", item);
        emit({ failed: item, message: e.message });
      }
    }
  } finally {
    flushing = false;
  }
  return uploaded;
}
