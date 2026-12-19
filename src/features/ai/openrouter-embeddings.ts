import type { Task, TaskStatus, TaskTag } from "../todo/task-types";
import { DEFAULT_EMBEDDING_MODEL, type AiConfig } from "./ai-types";
import {
  hydrateVectorStore,
  l2Normalize,
  pruneOrphanVectors,
  putTaskVectors,
  type StoredTaskVector,
} from "./vector-store";

const OPENROUTER_EMBEDDINGS_URL = "https://openrouter.ai/api/v1/embeddings";
const BATCH_SIZE = 64;
const INLINE_SYNC_LIMIT = 48;

const INDEX_PRIORITY: Record<TaskStatus, number> = {
  doing: 0,
  today: 1,
  this_week: 2,
  this_month: 3,
  backlog: 4,
  done: 5,
};

type DirtyTaskEntry = {
  task: Task;
  doc: string;
  hash: string;
};

/** Fast deterministic 32-bit FNV-1a hash to detect task text edits without re-embedding. */
export function hashTextFnv1a(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Build semantic document string from a task's title, tags, description and checklist. */
export function buildTaskSemanticDoc(
  task: Task,
  tagMap: Map<string, TaskTag>,
): string {
  const tags = (task.tagIds ?? [])
    .map((id) => tagMap.get(id)?.name)
    .filter(Boolean)
    .join(", ");
  const checklist = (task.checklist ?? []).map((c) => c.text).join("; ");
  return [
    task.title,
    tags ? `Tag: ${tags}` : "",
    task.description ? `Mô tả: ${task.description}` : "",
    checklist ? `Việc con: ${checklist}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
}

export function resolveEmbeddingModel(config: AiConfig): string {
  return config.embeddingModel?.trim() || DEFAULT_EMBEDDING_MODEL;
}

async function fetchEmbeddingsBatch(params: {
  apiKey: string;
  model: string;
  inputs: string[];
  signal?: AbortSignal;
}): Promise<Float32Array[]> {
  const res = await fetch(OPENROUTER_EMBEDDINGS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
      "HTTP-Referer": window.location.origin || "https://personal-tracker.local",
      "X-Title": "Personal Tracker",
    },
    body: JSON.stringify({
      model: params.model,
      input: params.inputs,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Embeddings HTTP ${res.status}: ${text.slice(0, 120)}`);
  }

  const json = (await res.json()) as {
    data?: { index?: number; embedding?: number[] }[];
  };
  if (!Array.isArray(json.data) || json.data.length !== params.inputs.length) {
    throw new Error("Phản hồi vector từ OpenRouter không hợp lệ.");
  }

  const ordered = [...json.data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return ordered.map((item) => l2Normalize(item.embedding ?? []));
}

async function collectDirtyTasks(
  tasks: Task[],
  tags: TaskTag[],
  model: string,
): Promise<{ dirty: DirtyTaskEntry[]; store: Map<string, StoredTaskVector> }> {
  const store = await hydrateVectorStore();
  await pruneOrphanVectors(new Set(tasks.map((t) => t.id)));
  const tagMap = new Map(tags.map((t) => [t.id, t]));

  const dirty: DirtyTaskEntry[] = [];
  const sorted = [...tasks].sort(
    (a, b) =>
      INDEX_PRIORITY[a.status] - INDEX_PRIORITY[b.status] ||
      b.createdAt - a.createdAt,
  );

  for (const task of sorted) {
    const doc = buildTaskSemanticDoc(task, tagMap);
    const hash = hashTextFnv1a(`${model}::${doc}`);
    const existing = store.get(task.id);
    if (!existing || existing.hash !== hash || existing.model !== model) {
      dirty.push({ task, doc, hash });
    }
  }
  return { dirty, store };
}

/** Background batch sync of all unindexed/edited tasks into local IndexedDB. */
export async function syncAllTaskVectors(params: {
  tasks: Task[];
  tags: TaskTag[];
  config: AiConfig;
  signal?: AbortSignal;
  onProgress?: (indexed: number, total: number) => void;
}): Promise<number> {
  const apiKey = params.config.apiKey.trim();
  if (!apiKey || params.tasks.length === 0) return 0;
  const model = resolveEmbeddingModel(params.config);
  const { dirty, store } = await collectDirtyTasks(params.tasks, params.tags, model);

  let readyCount = params.tasks.length - dirty.length;
  params.onProgress?.(readyCount, params.tasks.length);
  if (dirty.length === 0) return store.size;

  for (let i = 0; i < dirty.length; i += BATCH_SIZE) {
    if (params.signal?.aborted) break;
    const chunk = dirty.slice(i, i + BATCH_SIZE);
    const vectors = await fetchEmbeddingsBatch({
      apiKey,
      model,
      inputs: chunk.map((c) => c.doc),
      signal: params.signal,
    });
    const now = Date.now();
    await putTaskVectors(
      chunk.map((entry, idx) => ({
        id: entry.task.id,
        model,
        hash: entry.hash,
        vector: vectors[idx],
        updatedAt: now,
      })),
    );
    readyCount += chunk.length;
    params.onProgress?.(readyCount, params.tasks.length);
  }
  return store.size;
}

/**
 * Embed the user's query AND opportunistically index up to 48 dirty tasks in
 * a single `/api/v1/embeddings` round-trip so freshly added/edited tasks are
 * immediately searchable by vector without extra network latency.
 */
export async function embedQueryWithDeltaSync(params: {
  queryText: string;
  tasks: Task[];
  tags: TaskTag[];
  config: AiConfig;
  signal?: AbortSignal;
}): Promise<{
  queryVector: Float32Array | null;
  vectorsById: ReadonlyMap<string, StoredTaskVector>;
  remainingDirty: number;
}> {
  const apiKey = params.config.apiKey.trim();
  const model = resolveEmbeddingModel(params.config);
  const { dirty, store } = await collectDirtyTasks(params.tasks, params.tags, model);
  if (!apiKey) {
    return { queryVector: null, vectorsById: store, remainingDirty: dirty.length };
  }

  const inlineDirty = dirty.slice(0, INLINE_SYNC_LIMIT);
  const vectors = await fetchEmbeddingsBatch({
    apiKey,
    model,
    inputs: [params.queryText, ...inlineDirty.map((d) => d.doc)],
    signal: params.signal,
  });

  const [queryVector, ...taskVectors] = vectors;
  if (inlineDirty.length > 0) {
    const now = Date.now();
    await putTaskVectors(
      inlineDirty.map((entry, idx) => ({
        id: entry.task.id,
        model,
        hash: entry.hash,
        vector: taskVectors[idx],
        updatedAt: now,
      })),
    );
  }

  return {
    queryVector,
    vectorsById: store,
    remainingDirty: Math.max(0, dirty.length - inlineDirty.length),
  };
}
