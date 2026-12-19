import {
  endOfCalendarMonthIso,
  endOfCalendarWeekIso,
  toIsoDate,
} from "../../lib/date";
import type { Task, TaskStatus, TaskTag } from "../todo/task-types";
import { dotCosine, type StoredTaskVector } from "./vector-store";
import {
  extractQueryTerms,
  normalizeVi,
  scoreTaskRelevance,
} from "./vi-text-score";

export { normalizeVi } from "./vi-text-score";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_DONE_MS = 7 * DAY_MS;
const MIN_VECTOR_COSINE = 0.22;
const MAX_TOP_MATCHES = 20;
const MAX_ACTIVE_BOARD = 75;
const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS_PRIORITY: Record<TaskStatus, number> = {
  doing: 0,
  today: 1,
  this_week: 2,
  this_month: 3,
  backlog: 4,
  done: 5,
};

export type AiQueryContext = {
  promptBlock: string;
  refToTask: Map<string, Task>;
  checklistRefToId: Map<string, Map<string, string>>;
  stats: {
    totalTasks: number;
    topMatched: number;
    activeIncluded: number;
    usedVectors: boolean;
  };
};

export type BuildAiContextParams = {
  tasks: Task[];
  tags: TaskTag[];
  userMessage: string;
  recentHistoryText?: string;
  queryVector?: Float32Array | null;
  vectorsById?: ReadonlyMap<string, StoredTaskVector>;
  now?: Date;
  pinnedTaskId?: string;
};

/** Clean command verbs/column names so the query embedding focuses on task semantics. */
export function buildSemanticQueryInput(
  userMessage: string,
  recentHistoryText = "",
): string {
  const { phrase } = extractQueryTerms(userMessage);
  const norm = normalizeVi(userMessage);
  const isAnaphoric =
    phrase.length < 4 || /\b(no|task do|viec do|cai do|vua roi)\b/.test(norm);
  if (isAnaphoric && recentHistoryText) {
    return `${userMessage} (${recentHistoryText.slice(-180)})`;
  }
  return phrase.length >= 3 ? `${phrase} — ${userMessage}` : userMessage;
}

function isActiveBoardTask(task: Task, nowMs: number): boolean {
  if (task.status === "backlog") return false;
  if (task.status !== "done") return true;
  return nowMs - (task.doneAt ?? task.createdAt) <= RECENT_DONE_MS;
}

/**
 * Hybrid Local Vector + Vietnamese Lexical RRF Context Builder:
 * - Ranks ALL tasks (including `backlog` & years-old `done`) using Reciprocal Rank
 *   Fusion over local IndexedDB cosine similarity + diacritic-insensitive lexical score.
 * - Places `TOP_MATCHED_TASKS` first (`[T1..Tk]`) with full details so specific commands
 *   never get drowned out by unrelated active tasks.
 * - Appends remaining `ACTIVE_BOARD_TASKS` in a secondary section for batch commands.
 */
export function buildAiTaskContext(params: BuildAiContextParams): AiQueryContext {
  const {
    tasks,
    tags,
    userMessage,
    recentHistoryText = "",
    queryVector = null,
    vectorsById,
    now = new Date(),
    pinnedTaskId,
  } = params;

  const nowMs = now.getTime();
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  const primary = extractQueryTerms(userMessage);
  const recent = extractQueryTerms(recentHistoryText);
  const wantsDone = /\b(done|da xong|hoan thanh|mo lai|cu)\b/.test(
    normalizeVi(userMessage),
  );

  const raw = tasks.map((task) => {
    const storedVec = vectorsById?.get(task.id)?.vector;
    const cosine =
      queryVector && storedVec ? dotCosine(queryVector, storedVec) : 0;
    const lexical = scoreTaskRelevance(task, tagMap, primary, recent);
    return { task, cosine, lexical, hybrid: 0 };
  });

  const vecRanked = raw
    .filter((x) => x.cosine >= MIN_VECTOR_COSINE)
    .sort((a, b) => b.cosine - a.cosine);
  vecRanked.forEach((item, rank) => {
    item.hybrid += 1.45 / (16 + rank) + (item.cosine - MIN_VECTOR_COSINE) * 0.28;
  });

  const lexRanked = raw
    .filter((x) => x.lexical > 0)
    .sort((a, b) => b.lexical - a.lexical);
  lexRanked.forEach((item, rank) => {
    item.hybrid += 1.0 / (16 + rank) + Math.min(item.lexical, 30) * 0.004;
  });

  for (const item of raw) {
    if (item.hybrid > 0 && !wantsDone && item.task.status !== "done") {
      item.hybrid += 0.006;
    }
  }

  let topMatches = raw
    .filter((x) => x.hybrid > 0)
    .sort((a, b) => b.hybrid - a.hybrid || b.cosine - a.cosine)
    .slice(0, MAX_TOP_MATCHES);

  if (pinnedTaskId) {
    const pinned = raw.find((x) => x.task.id === pinnedTaskId);
    if (pinned) {
      topMatches = [
        { ...pinned, hybrid: 999 },
        ...topMatches.filter((x) => x.task.id !== pinnedTaskId),
      ];
    }
  }

  const topIds = new Set(topMatches.map((x) => x.task.id));
  const otherActive = raw
    .filter((x) => !topIds.has(x.task.id) && isActiveBoardTask(x.task, nowMs))
    .sort(
      (a, b) =>
        STATUS_PRIORITY[a.task.status] - STATUS_PRIORITY[b.task.status] ||
        (a.task.dueDate || "9999").localeCompare(b.task.dueDate || "9999") ||
        b.task.createdAt - a.task.createdAt,
    )
    .slice(0, MAX_ACTIVE_BOARD);

  const refToTask = new Map<string, Task>();
  const checklistRefToId = new Map<string, Map<string, string>>();
  let seq = 0;

  const formatLine = (
    item: (typeof raw)[number],
    expandDetail: boolean,
    showMatchScore: boolean,
  ): string => {
    const ref = `T${++seq}`;
    const { task } = item;
    refToTask.set(ref, task);

    const tagNames = (task.tagIds ?? [])
      .map((id) => tagMap.get(id)?.name)
      .filter(Boolean)
      .join(", ");
    const clTotal = task.checklist?.length ?? 0;
    const clDone = task.checklist?.filter((c) => c.done).length ?? 0;
    const scoreTag =
      showMatchScore && (item.cosine > 0 || item.lexical > 0)
        ? `sim:${item.cosine > 0 ? item.cosine.toFixed(2) : "kw"}`
        : "";

    const meta = [
      scoreTag,
      task.status,
      task.dueDate ? `due:${task.dueDate}` : "due:none",
      tagNames ? `tags:[${tagNames}]` : "",
      clTotal > 0 ? `checklist:${clDone}/${clTotal}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    const out = [`[${ref}] ${meta} | title: ${JSON.stringify(task.title)}`];
    if (expandDetail) {
      if (task.description) {
        out.push(`  desc: ${JSON.stringify(task.description.replace(/\s+/g, " ").slice(0, 150))}`);
      }
      if (task.checklist?.length) {
        const cMap = new Map<string, string>();
        task.checklist.forEach((c, idx) => {
          const cRef = `C${idx + 1}`;
          cMap.set(cRef, c.id);
          out.push(`  - [${cRef}] [${c.done ? "x" : " "}] ${c.text}`);
        });
        checklistRefToId.set(task.id, cMap);
      }
    }
    return out.join("\n");
  };

  const topLines = topMatches.map((m) => formatLine(m, true, true));
  const activeLines = otherActive.map((m) =>
    formatLine(m, (m.task.checklist?.length ?? 0) > 0 && m.task.status !== "done", false),
  );

  const upcomingDays = Array.from({ length: 8 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    return `${toIsoDate(d)}(${WEEKDAY_NAMES[d.getDay()]})`;
  }).join(", ");

  const promptBlock = [
    `TODAY: ${toIsoDate(now)} (${WEEKDAY_NAMES[now.getDay()]})`,
    `THIS_WEEK_END_SUN: ${endOfCalendarWeekIso(now)} | THIS_MONTH_END: ${endOfCalendarMonthIso(now)}`,
    `NEXT_DAYS: ${upcomingDays}`,
    `AVAILABLE_TAGS: ${tags.map((t) => t.name).join(", ") || "(none)"}`,
    ...(pinnedTaskId ? ["PINNED_TARGET_REF: [T1] (user explicitly chose this exact task)"] : []),
    `TOTAL_STORED_TASKS: ${tasks.length} | RETRIEVAL_MODE: ${queryVector ? "HYBRID_VECTOR_AND_KEYWORD" : "KEYWORD_FALLBACK"}`,
    `TOP_MATCHED_TASKS (Sorted best-first by semantic vector + keyword match — prioritize these for specific task commands):`,
    topLines.length > 0 ? topLines.join("\n") : "(No direct match)",
    `OTHER_ACTIVE_BOARD_TASKS (Use when user asks batch/column/date questions across open tasks):`,
    activeLines.length > 0 ? activeLines.join("\n") : "(None)",
  ].join("\n");

  return {
    promptBlock,
    refToTask,
    checklistRefToId,
    stats: {
      totalTasks: tasks.length,
      topMatched: topMatches.length,
      activeIncluded: otherActive.length,
      usedVectors: Boolean(queryVector),
    },
  };
}
