import { useMemo } from "react";
import { createId } from "../../lib/id";
import { useLocalStorage } from "../../lib/use-local-storage";
import { TAG_COLORS, type TaskTag } from "./task-types";

export const DEFAULT_TAGS: TaskTag[] = [
  { id: "tag-work", name: "Công việc", color: "#2563eb" },
  { id: "tag-personal", name: "Cá nhân", color: "#059669" },
  { id: "tag-family", name: "Gia đình", color: "#d97706" },
  { id: "tag-urgent", name: "Quan trọng", color: "#e11d48" },
];

function pickRandomTagColor(existing: TaskTag[]): string {
  const used = new Set(existing.map((t) => t.color.toLowerCase()));
  const pool = TAG_COLORS.filter((c) => !used.has(c.toLowerCase()));
  const candidates = pool.length > 0 ? pool : TAG_COLORS;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/** Persistent store of colour-coded task tags (`pt.todo-tags`). */
export function useTags() {
  const [tags, setTags] = useLocalStorage<TaskTag[]>(
    "pt.todo-tags",
    DEFAULT_TAGS,
  );

  const tagMap = useMemo(() => {
    const map = new Map<string, TaskTag>();
    for (const tag of tags) map.set(tag.id, tag);
    return map;
  }, [tags]);

  function addTag(name: string): TaskTag | null {
    const clean = name.trim();
    if (!clean) return null;
    const existing = tags.find(
      (t) => t.name.toLowerCase() === clean.toLowerCase(),
    );
    if (existing) return existing;

    const created: TaskTag = {
      id: createId(),
      name: clean,
      color: pickRandomTagColor(tags),
    };
    setTags((prev) => [...prev, created]);
    return created;
  }

  function removeTag(id: string) {
    setTags((prev) => prev.filter((t) => t.id !== id));
  }

  return { tags, tagMap, addTag, removeTag };
}
