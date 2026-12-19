export type StoredTaskVector = {
  id: string;
  model: string;
  hash: string;
  /** L2-normalized embedding vector so cosine similarity equals dot product. */
  vector: Float32Array;
  updatedAt: number;
};

type SerializedTaskVector = Omit<StoredTaskVector, "vector"> & {
  vector: ArrayBuffer | number[];
};

const DB_NAME = "pt.vector-index";
const DB_VERSION = 1;
const STORE_NAME = "task_vectors";

const memoryCache = new Map<string, StoredTaskVector>();
let hydratedPromise: Promise<void> | null = null;
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openVectorDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function toFloat32(raw: ArrayBuffer | Float32Array | number[]): Float32Array {
  if (raw instanceof Float32Array) return raw;
  if (raw instanceof ArrayBuffer) return new Float32Array(raw);
  return new Float32Array(raw);
}

/** Normalize a vector to unit L2 length (`||v|| = 1`). */
export function l2Normalize(values: number[] | Float32Array): Float32Array {
  const out = new Float32Array(values.length);
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    out[i] = v;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm > 1e-12) {
    for (let i = 0; i < out.length; i++) out[i] /= norm;
  }
  return out;
}

/** Fast cosine similarity between two unit-normalized Float32Array vectors. */
export function dotCosine(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

/** Load all persisted vectors from IndexedDB into the in-memory cache once. */
export async function hydrateVectorStore(): Promise<Map<string, StoredTaskVector>> {
  if (!hydratedPromise) {
    hydratedPromise = (async () => {
      const db = await openVectorDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, "readonly");
          const req = tx.objectStore(STORE_NAME).getAll();
          req.onsuccess = () => {
            const rows = (req.result ?? []) as SerializedTaskVector[];
            for (const row of rows) {
              if (!row?.id || !row.vector) continue;
              memoryCache.set(row.id, {
                id: row.id,
                model: row.model,
                hash: row.hash,
                vector: toFloat32(row.vector),
                updatedAt: row.updatedAt ?? 0,
              });
            }
            resolve();
          };
          req.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    })();
  }
  await hydratedPromise;
  return memoryCache;
}

export async function putTaskVectors(records: StoredTaskVector[]): Promise<void> {
  if (records.length === 0) return;
  for (const rec of records) memoryCache.set(rec.id, rec);

  const db = await openVectorDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      for (const rec of records) {
        store.put({
          id: rec.id,
          model: rec.model,
          hash: rec.hash,
          vector: rec.vector.buffer.slice(
            rec.vector.byteOffset,
            rec.vector.byteOffset + rec.vector.byteLength,
          ),
          updatedAt: rec.updatedAt,
        });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Remove vectors whose tasks no longer exist in `pt.todos`. */
export async function pruneOrphanVectors(validTaskIds: Set<string>): Promise<void> {
  await hydrateVectorStore();
  const staleIds: string[] = [];
  for (const id of memoryCache.keys()) {
    if (!validTaskIds.has(id)) {
      staleIds.push(id);
      memoryCache.delete(id);
    }
  }
  if (staleIds.length === 0) return;

  const db = await openVectorDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      for (const id of staleIds) store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getCachedVectorMap(): ReadonlyMap<string, StoredTaskVector> {
  return memoryCache;
}
