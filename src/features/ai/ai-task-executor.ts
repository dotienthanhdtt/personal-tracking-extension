import type { Dispatch, SetStateAction } from "react";
import { createId } from "../../lib/id";
import {
  STATUS_META,
  type ChecklistItem,
  type Task,
  type TaskStatus,
  type TaskTag,
} from "../todo/task-types";
import {
  isPlanningHorizon,
  promoteTaskByDueDate,
  statusForDueDate,
} from "../todo/use-todos";
import type { AiQueryContext } from "./ai-context-query";
import { normalizeChecklistRef, normalizeRef } from "./ai-response-parser";
import type { AiAppliedAction, AiOperation, AiUpdateTaskPatch } from "./ai-types";
import { normalizeVi } from "./vi-text-score";

const HORIZON_ORDER: Partial<Record<TaskStatus, number>> = {
  backlog: 0,
  this_month: 1,
  this_week: 2,
  today: 3,
};

type PreparedPatch = {
  patch: AiUpdateTaskPatch;
  addedTagIds: string[];
  addedChecklistItems: ChecklistItem[];
};

function resolveTagIds(
  names: string[],
  existingTags: TaskTag[],
  onCreateTag: (name: string) => TaskTag | null,
  localCache: Map<string, TaskTag>,
): string[] {
  const ids: string[] = [];
  for (const rawName of names) {
    const clean = rawName.trim();
    if (!clean) continue;
    const key = normalizeVi(clean);
    const matched =
      localCache.get(key) ??
      existingTags.find(
        (t) =>
          t.name.toLowerCase() === clean.toLowerCase() ||
          normalizeVi(t.name) === key,
      ) ??
      onCreateTag(clean) ??
      undefined;
    if (matched) {
      localCache.set(key, matched);
      if (!ids.includes(matched.id)) ids.push(matched.id);
    }
  }
  return ids;
}

function pickCreatedStatus(
  explicit: TaskStatus | undefined,
  dueDate: string,
  now: Date,
): TaskStatus {
  if (explicit === "doing" || explicit === "done") return explicit;
  if (!dueDate) return explicit ?? "today";
  const auto = statusForDueDate(dueDate, now);
  if (!explicit) return auto;
  return (HORIZON_ORDER[explicit] ?? 0) > (HORIZON_ORDER[auto] ?? 0)
    ? explicit
    : auto;
}

/**
 * Atomically apply AI `create` and `update` operations against `pt.todos`.
 * Precomputes IDs/tags outside `mutateTasks` so React StrictMode updaters stay pure.
 */
export function executeAiOperations(params: {
  operations: AiOperation[];
  context: AiQueryContext;
  tags: TaskTag[];
  onCreateTag: (name: string) => TaskTag | null;
  mutateTasks: Dispatch<SetStateAction<Task[]>>;
}): AiAppliedAction[] {
  const { operations, context, tags, onCreateTag, mutateTasks } = params;
  if (operations.length === 0) return [];

  const tagCache = new Map<string, TaskTag>();
  const createdTasks: Task[] = [];
  const patchesById = new Map<string, PreparedPatch[]>();
  const targetById = new Map<string, Task>();
  const actions: AiAppliedAction[] = [];
  const now = new Date();
  const baseNowMs = now.getTime();

  operations.forEach((op, idx) => {
    if (op.op === "create") {
      const dueDate = op.task.dueDate ?? "";
      const status = pickCreatedStatus(op.task.status, dueDate, now);
      const tagIds = resolveTagIds(op.task.tags ?? [], tags, onCreateTag, tagCache);
      const checklist: ChecklistItem[] = (op.task.checklist ?? []).map((text) => ({
        id: createId(),
        text,
        done: false,
      }));
      const created: Task = {
        id: createId(),
        title: op.task.title,
        description: op.task.description ?? "",
        dueDate,
        status,
        createdAt: baseNowMs + idx,
        updatedAt: baseNowMs + idx,
        tagIds,
        ...(checklist.length > 0 ? { checklist } : {}),
      };
      createdTasks.push(created);
      actions.push({
        kind: "created",
        taskId: created.id,
        label: `+ ${created.title} (${STATUS_META[status].label})`,
      });
      return;
    }

    const target = context.refToTask.get(normalizeRef(op.ref));
    if (!target) return;
    targetById.set(target.id, target);
    const prepared: PreparedPatch = {
      patch: op.patch,
      addedTagIds: op.patch.addTags?.length
        ? resolveTagIds(op.patch.addTags, tags, onCreateTag, tagCache)
        : [],
      addedChecklistItems: (op.patch.addChecklist ?? []).map((text) => ({
        id: createId(),
        text,
        done: false,
      })),
    };
    patchesById.set(target.id, [...(patchesById.get(target.id) ?? []), prepared]);
  });

  const allKnownTags = [...tags, ...Array.from(tagCache.values())];

  for (const [taskId, preparedList] of patchesById) {
    const original = targetById.get(taskId)!;
    const preview = promoteTaskByDueDate(
      applyPreparedPatches(original, preparedList, context, allKnownTags, now),
      now,
    );
    const suffix =
      preview.status !== original.status
        ? ` -> ${STATUS_META[preview.status].label}`
        : preview.dueDate !== original.dueDate
          ? ` (${preview.dueDate || "bỏ hạn"})`
          : "";
    actions.push({ kind: "updated", taskId, label: `${preview.title}${suffix}` });
  }

  if (createdTasks.length === 0 && patchesById.size === 0) return [];

  mutateTasks((prev) => [
    ...createdTasks,
    ...prev.map((t) => {
      const list = patchesById.get(t.id);
      if (!list) return t;
      return {
        ...applyPreparedPatches(t, list, context, allKnownTags, now),
        updatedAt: baseNowMs,
      };
    }),
  ]);

  return actions;
}

function applyPreparedPatches(
  base: Task,
  preparedList: PreparedPatch[],
  context: AiQueryContext,
  allTags: TaskTag[],
  now: Date,
): Task {
  return preparedList.reduce((next, { patch: p, addedTagIds, addedChecklistItems }) => {
    let nextDue = p.dueDate !== undefined ? p.dueDate : next.dueDate;
    const nextStatus = p.status
      ? p.status
      : p.dueDate && isPlanningHorizon(next.status)
        ? statusForDueDate(p.dueDate, now)
        : next.status;

    // If AI explicitly moves a task backward to an earlier horizon (e.g. `backlog`)
    // without specifying a new future dueDate, clear the old dueDate so one-way
    // auto-promotion doesn't snap the task back to `today`.
    if (
      p.status &&
      p.dueDate === undefined &&
      nextDue &&
      HORIZON_ORDER[p.status] !== undefined &&
      (HORIZON_ORDER[p.status] ?? 0) < (HORIZON_ORDER[statusForDueDate(nextDue, now)] ?? 0)
    ) {
      nextDue = "";
    }

    let nextTagIds = [...(next.tagIds ?? [])];
    if (p.removeTags?.length) {
      const rm = new Set(p.removeTags.map(normalizeVi));
      nextTagIds = nextTagIds.filter((id) => {
        const found = allTags.find((t) => t.id === id);
        return found ? !rm.has(normalizeVi(found.name)) : true;
      });
    }
    for (const id of addedTagIds) {
      if (!nextTagIds.includes(id)) nextTagIds.push(id);
    }

    let nextChecklist = [...(next.checklist ?? [])];
    if (p.toggleChecklist?.length) {
      const refMap = context.checklistRefToId.get(base.id);
      for (const item of p.toggleChecklist) {
        const itemId = refMap?.get(normalizeChecklistRef(item.ref));
        if (itemId) {
          nextChecklist = nextChecklist.map((c) =>
            c.id === itemId ? { ...c, done: item.done } : c,
          );
        }
      }
    }
    if (addedChecklistItems.length > 0) {
      nextChecklist.push(...addedChecklistItems);
    }

    return {
      ...next,
      title: p.title ?? next.title,
      description: p.description !== undefined ? p.description : next.description,
      dueDate: nextDue,
      status: nextStatus,
      tagIds: nextTagIds,
      ...(nextChecklist.length > 0 ? { checklist: nextChecklist } : {}),
    };
  }, base);
}
