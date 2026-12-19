import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { createId } from "../../lib/id";
import { useLocalStorage } from "../../lib/use-local-storage";
import type { Task, TaskTag } from "../todo/task-types";
import {
  buildAiTaskContext,
  buildSemanticQueryInput,
} from "./ai-context-query";
import { executeAiOperations } from "./ai-task-executor";
import {
  DEFAULT_AI_CONFIG,
  type AiCandidateOption,
  type AiChatMessage,
  type AiConfig,
} from "./ai-types";
import { queryOpenRouterTaskAi, type ConversationTurn } from "./openrouter-client";
import {
  embedQueryWithDeltaSync,
  syncAllTaskVectors,
} from "./openrouter-embeddings";
import { getCachedVectorMap } from "./vector-store";

export type VectorSyncStatus = {
  indexed: number;
  total: number;
  syncing: boolean;
};

export function useAiChat(params: {
  panelOpen: boolean;
  tasks: Task[];
  tags: TaskTag[];
  onCreateTag: (name: string) => TaskTag | null;
  mutateTasks: Dispatch<SetStateAction<Task[]>>;
  onRequireConfig: () => void;
  onAfterReply: () => void;
}) {
  const [config, setConfig] = useLocalStorage<AiConfig>(
    "pt.ai-config",
    DEFAULT_AI_CONFIG,
  );
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [vectorStatus, setVectorStatus] = useState<VectorSyncStatus>({
    indexed: 0,
    total: params.tasks.length,
    syncing: false,
  });

  const abortRef = useRef<AbortController | null>(null);
  const syncAbortRef = useRef<AbortController | null>(null);

  // Warm & delta-sync local IndexedDB vectors whenever the AI panel is opened.
  useEffect(() => {
    if (!params.panelOpen || !config.apiKey.trim()) {
      setVectorStatus((prev) => ({ ...prev, total: params.tasks.length, syncing: false }));
      return;
    }
    const ctrl = new AbortController();
    syncAbortRef.current = ctrl;
    setVectorStatus((prev) => ({ ...prev, total: params.tasks.length, syncing: true }));

    syncAllTaskVectors({
      tasks: params.tasks,
      tags: params.tags,
      config,
      signal: ctrl.signal,
      onProgress: (indexed, total) => {
        setVectorStatus({ indexed, total, syncing: indexed < total });
      },
    })
      .catch(() => {})
      .finally(() => {
        if (!ctrl.signal.aborted) {
          setVectorStatus((prev) => ({ ...prev, syncing: false }));
        }
      });

    return () => ctrl.abort();
  }, [params.panelOpen, params.tasks, params.tags, config]);

  async function submitPrompt(rawText?: string, pinnedTaskId?: string) {
    const prompt = (rawText ?? input).trim();
    if (!prompt || busy) return;
    if (!config.apiKey.trim()) {
      params.onRequireConfig();
      return;
    }

    setInput("");
    setMessages((prev) => [...prev, { id: createId(), role: "user", text: prompt }]);
    setBusy(true);

    const recentHistoryText = messages
      .slice(-3)
      .map((m) => m.text)
      .join(" ");
    const recentTurns: ConversationTurn[] = messages.slice(-4).map((m) => ({
      role: m.role,
      content: m.text,
    }));

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let queryVector: Float32Array | null = null;
      let vectorsById = getCachedVectorMap();

      try {
        syncAbortRef.current?.abort();
        const embedded = await embedQueryWithDeltaSync({
          queryText: buildSemanticQueryInput(prompt, recentHistoryText),
          tasks: params.tasks,
          tags: params.tags,
          config,
          signal: controller.signal,
        });
        queryVector = embedded.queryVector;
        vectorsById = embedded.vectorsById;
        setVectorStatus({
          indexed: params.tasks.length - embedded.remainingDirty,
          total: params.tasks.length,
          syncing: embedded.remainingDirty > 0,
        });
      } catch (embedErr) {
        if ((embedErr as Error).name === "AbortError") throw embedErr;
        // Degrade gracefully to lexical fallback if the embedding model fails.
      }

      const context = buildAiTaskContext({
        tasks: params.tasks,
        tags: params.tags,
        userMessage: prompt,
        recentHistoryText,
        queryVector,
        vectorsById,
        pinnedTaskId,
      });

      const result = await queryOpenRouterTaskAi({
        config,
        contextBlock: context.promptBlock,
        userMessage: prompt,
        recentTurns,
        signal: controller.signal,
      });

      const applied = executeAiOperations({
        operations: result.operations,
        context,
        tags: params.tags,
        onCreateTag: params.onCreateTag,
        mutateTasks: params.mutateTasks,
      });

      const candidates = result.clarification?.candidateRefs
        .map((ref) => {
          const t = context.refToTask.get(ref);
          return t ? { ref, taskId: t.id, title: t.title, status: t.status } : null;
        })
        .filter((x): x is AiCandidateOption => Boolean(x));

      setMessages((prev) => [
        ...prev,
        {
          id: createId(),
          role: "assistant",
          text: result.clarification ? result.clarification.question : result.reply,
          actions: applied.length > 0 ? applied : undefined,
          candidates: candidates?.length ? candidates : undefined,
        },
      ]);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setMessages((prev) => [
          ...prev,
          {
            id: createId(),
            role: "assistant",
            text: err instanceof Error ? err.message : "Không thể xử lý yêu cầu.",
            isError: true,
          },
        ]);
      }
    } finally {
      setBusy(false);
      params.onAfterReply();
    }
  }

  const clearMessages = useCallback(() => setMessages([]), []);
  const abortActive = useCallback(() => {
    abortRef.current?.abort();
    syncAbortRef.current?.abort();
  }, []);

  return {
    config,
    setConfig,
    input,
    setInput,
    busy,
    messages,
    vectorStatus,
    clearMessages,
    abortActive,
    submitPrompt,
  };
}
