import type { TaskStatus } from "../todo/task-types";

export type AiConfig = {
  apiKey: string;
  model: string;
  embeddingModel?: string;
};

export const DEFAULT_EMBEDDING_MODEL = "openai/text-embedding-3-small";

export const DEFAULT_AI_CONFIG: AiConfig = {
  apiKey: "",
  model: "google/gemini-2.5-flash",
  embeddingModel: DEFAULT_EMBEDDING_MODEL,
};

export const OPENROUTER_MODEL_PRESETS = [
  { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (Nhanh & rẻ)" },
  { id: "openai/gpt-4o-mini", label: "GPT-4o Mini" },
  { id: "anthropic/claude-3.5-haiku", label: "Claude 3.5 Haiku" },
  { id: "deepseek/deepseek-chat", label: "DeepSeek V3" },
] as const;

export const OPENROUTER_EMBEDDING_PRESETS = [
  { id: "openai/text-embedding-3-small", label: "OpenAI Embedding 3 Small" },
  { id: "google/gemini-embedding-001", label: "Gemini Embedding 001" },
] as const;

export type AiCreateTaskDraft = {
  title: string;
  description?: string;
  /** ISO date yyyy-mm-dd, or "" when no deadline is specified. */
  dueDate?: string;
  status?: TaskStatus;
  tags?: string[];
  checklist?: string[];
};

export type AiChecklistToggle = {
  /** Checklist short ref inside the target task, e.g. "C1". */
  ref: string;
  done: boolean;
};

export type AiUpdateTaskPatch = {
  title?: string;
  description?: string;
  /** ISO date yyyy-mm-dd, "" to clear due date, or undefined to keep current. */
  dueDate?: string;
  status?: TaskStatus;
  addTags?: string[];
  removeTags?: string[];
  addChecklist?: string[];
  toggleChecklist?: AiChecklistToggle[];
};

/**
 * Allowed AI mutations. Permanent deletion (`delete`) is intentionally excluded
 * by product policy so AI can never destroy user tasks.
 */
export type AiOperation =
  | { op: "create"; task: AiCreateTaskDraft }
  | { op: "update"; ref: string; patch: AiUpdateTaskPatch };

export type AiClarification = {
  question: string;
  candidateRefs: string[];
};

export type AiStructuredResponse = {
  reply: string;
  operations: AiOperation[];
  clarification: AiClarification | null;
};

export type AiAppliedAction = {
  kind: "created" | "updated";
  taskId: string;
  label: string;
};

export type AiCandidateOption = {
  ref: string;
  taskId: string;
  title: string;
  status: TaskStatus;
};

export type AiChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions?: AiAppliedAction[];
  candidates?: AiCandidateOption[];
  isError?: boolean;
};
