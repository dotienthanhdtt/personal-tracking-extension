import type { Task, TaskTag } from "../todo/task-types";

const COMMAND_STOPWORDS = new Set([
  "task",
  "tasks",
  "viec",
  "cong",
  "them",
  "tao",
  "moi",
  "sua",
  "cap",
  "nhat",
  "update",
  "doi",
  "chuyen",
  "sang",
  "vao",
  "qua",
  "cot",
  "trang",
  "thai",
  "status",
  "cho",
  "cua",
  "giup",
  "dum",
  "toi",
  "minh",
  "da",
  "xong",
  "hoan",
  "thanh",
  "chua",
  "cai",
  "nay",
]);

export type QueryTerms = { phrase: string; terms: string[] };

/** Strip Vietnamese diacritics (`đ -> d`) and collapse punctuation for matching. */
export function normalizeVi(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractQueryTerms(query: string): QueryTerms {
  const norm = normalizeVi(query);
  const rawTokens = norm.split(" ").filter((t) => t.length >= 2 || /\d/.test(t));
  const meaningful = rawTokens.filter((t) => !COMMAND_STOPWORDS.has(t));
  const terms = Array.from(new Set(meaningful.length > 0 ? meaningful : rawTokens));
  return { phrase: meaningful.join(" "), terms };
}

function scoreField(fieldNorm: string, terms: string[], phrase: string): number {
  if (!fieldNorm || terms.length === 0) return 0;
  let score = 0;
  if (phrase.length >= 4 && fieldNorm.includes(phrase)) score += 4.5;
  const words = fieldNorm.split(" ");
  for (const term of terms) {
    if (words.includes(term)) score += 2.4;
    else if (term.length >= 3 && words.some((w) => w.startsWith(term))) score += 1.4;
    else if (term.length >= 4 && fieldNorm.includes(term)) score += 0.9;
  }
  return score;
}

/** Field-weighted Vietnamese lexical + prefix relevance score for a task. */
export function scoreTaskRelevance(
  task: Task,
  tagMap: Map<string, TaskTag>,
  primary: QueryTerms,
  recent: QueryTerms,
): number {
  const titleNorm = normalizeVi(task.title);
  const descNorm = normalizeVi(task.description);
  const tagText = normalizeVi(
    (task.tagIds ?? []).map((id) => tagMap.get(id)?.name ?? "").join(" "),
  );
  const checkText = normalizeVi(
    (task.checklist ?? []).map((c) => c.text).join(" "),
  );

  const calc = (q: QueryTerms) =>
    scoreField(titleNorm, q.terms, q.phrase) * 4 +
    scoreField(tagText, q.terms, q.phrase) * 2.5 +
    scoreField(checkText, q.terms, q.phrase) * 2 +
    scoreField(descNorm, q.terms, q.phrase) * 1.2 +
    (task.dueDate && q.terms.some((t) => task.dueDate.includes(t)) ? 5 : 0);

  return calc(primary) + (recent.terms.length > 0 ? calc(recent) * 0.35 : 0);
}
