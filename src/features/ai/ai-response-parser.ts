import { isTaskStatus, type TaskStatus } from "../todo/task-types";
import type {
  AiChecklistToggle,
  AiOperation,
  AiStructuredResponse,
} from "./ai-types";

export function normalizeRef(ref: string): string {
  const clean = ref.trim().replace(/^[#[\]]+|[[\]]+$/g, "").toUpperCase();
  return /^\d+$/.test(clean) ? `T${clean}` : clean;
}

export function normalizeChecklistRef(ref: string): string {
  const clean = ref.trim().replace(/^[#[\]]+|[[\]]+$/g, "").toUpperCase();
  return /^\d+$/.test(clean) ? `C${clean}` : clean;
}

function extractFirstJsonObject(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}

function normalizeIsoDate(val: unknown): string | undefined {
  if (typeof val !== "string") return undefined;
  const clean = val.trim();
  if (clean === "" || clean.toLowerCase() === "none") return "";
  return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : undefined;
}

function normalizeStatus(val: unknown): TaskStatus | undefined {
  if (typeof val !== "string") return undefined;
  const clean = val.trim().toLowerCase();
  return isTaskStatus(clean) ? clean : undefined;
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Extract and validate JSON even if a model wraps output in ```json fences. */
export function parseAiStructuredResponse(raw: string): AiStructuredResponse {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : extractFirstJsonObject(trimmed);

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    throw new Error("AI trả về định dạng JSON không hợp lệ. Vui lòng thử lại.");
  }

  const reply =
    typeof parsed.reply === "string" && parsed.reply.trim()
      ? parsed.reply.trim()
      : "Đã xử lý yêu cầu.";

  const operations: AiOperation[] = [];
  if (Array.isArray(parsed.operations)) {
    for (const item of parsed.operations) {
      const normalized = normalizeOperation(item);
      if (normalized) operations.push(normalized);
    }
  }

  let clarification: AiStructuredResponse["clarification"] = null;
  if (parsed.clarification && typeof parsed.clarification === "object") {
    const c = parsed.clarification as Record<string, unknown>;
    const question = typeof c.question === "string" ? c.question.trim() : "";
    const candidateRefs = toStringArray(c.candidateRefs).map(normalizeRef);
    if (question && candidateRefs.length > 0) {
      clarification = { question, candidateRefs };
    }
  }

  return { reply, operations, clarification };
}

function normalizeOperation(raw: unknown): AiOperation | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  if (obj.op === "create") {
    const src =
      obj.task && typeof obj.task === "object"
        ? (obj.task as Record<string, unknown>)
        : obj;
    const title = typeof src.title === "string" ? src.title.trim() : "";
    if (!title) return null;
    return {
      op: "create",
      task: {
        title,
        description: typeof src.description === "string" ? src.description.trim() : "",
        dueDate: normalizeIsoDate(src.dueDate),
        status: normalizeStatus(src.status),
        tags: toStringArray(src.tags ?? src.addTags),
        checklist: toStringArray(src.checklist ?? src.addChecklist),
      },
    };
  }

  // Strictly reject any `delete` op — only `update` is permitted on existing tasks.
  if (obj.op === "update" && typeof obj.ref === "string") {
    const ref = normalizeRef(obj.ref);
    const src =
      obj.patch && typeof obj.patch === "object"
        ? (obj.patch as Record<string, unknown>)
        : obj;
    const toggleChecklist: AiChecklistToggle[] = Array.isArray(src.toggleChecklist)
      ? src.toggleChecklist
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
          .map((x) => ({
            ref: typeof x.ref === "string" ? normalizeChecklistRef(x.ref) : "",
            done: Boolean(x.done),
          }))
          .filter((x) => Boolean(x.ref))
      : [];

    return {
      op: "update",
      ref,
      patch: {
        title: typeof src.title === "string" && src.title.trim() ? src.title.trim() : undefined,
        description: typeof src.description === "string" ? src.description.trim() : undefined,
        dueDate: normalizeIsoDate(src.dueDate),
        status: normalizeStatus(src.status),
        addTags: toStringArray(src.addTags ?? src.tags),
        removeTags: toStringArray(src.removeTags),
        addChecklist: toStringArray(src.addChecklist ?? src.checklist),
        toggleChecklist,
      },
    };
  }

  return null;
}
