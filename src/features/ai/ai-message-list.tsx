import { CheckCircle2, Loader2, PlusCircle } from "lucide-react";
import type { RefObject } from "react";
import { cn } from "../../lib/cn";
import { STATUS_META } from "../todo/task-types";
import type { AiCandidateOption, AiChatMessage } from "./ai-types";

export function AiMessageList({
  scrollRef,
  messages,
  busy,
  onOpenTask,
  onPickCandidate,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  messages: AiChatMessage[];
  busy: boolean;
  onOpenTask: (id: string) => void;
  onPickCandidate: (c: AiCandidateOption) => void;
}) {
  return (
    <div
      ref={scrollRef}
      className="flex min-h-[140px] flex-1 flex-col gap-2.5 overflow-y-auto p-3.5"
    >
      {messages.length === 0 ? (
        <div className="my-auto space-y-1.5 py-3 text-center">
          <p className="text-xs font-medium text-ink-soft">
            Gõ lệnh để tạo hoặc cập nhật task tức thì
          </p>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            VD: &ldquo;xong task báo cáo tuần&rdquo;, &ldquo;thêm task họp design thứ
            5 tag Công việc&rdquo;, &ldquo;dời việc today sang mai&rdquo;
          </p>
        </div>
      ) : (
        messages.map((m) => (
          <MessageBubble
            key={m.id}
            message={m}
            onOpenTask={onOpenTask}
            onPickCandidate={onPickCandidate}
          />
        ))
      )}

      {busy ? (
        <div className="flex items-center gap-2 self-start rounded-2xl bg-surface-muted px-3 py-2 text-xs text-ink-soft">
          <Loader2 size={13} className="animate-spin text-accent" />
          <span>Đang xử lý task...</span>
        </div>
      ) : null}
    </div>
  );
}

function MessageBubble({
  message,
  onOpenTask,
  onPickCandidate,
}: {
  message: AiChatMessage;
  onOpenTask: (id: string) => void;
  onPickCandidate: (c: AiCandidateOption) => void;
}) {
  const isUser = message.role === "user";
  return (
    <div
      className={cn(
        "flex max-w-[90%] flex-col gap-1.5",
        isUser ? "self-end items-end" : "self-start items-start",
      )}
    >
      <div
        className={cn(
          "rounded-2xl px-3 py-2 text-[12.5px] leading-relaxed",
          isUser
            ? "bg-btn text-btn-ink"
            : message.isError
              ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300"
              : "bg-surface-muted text-ink",
        )}
      >
        {message.text}
      </div>

      {message.actions?.length ? (
        <div className="flex flex-wrap gap-1">
          {message.actions.map((a, i) => (
            <button
              key={`${a.taskId}-${i}`}
              type="button"
              onClick={() => onOpenTask(a.taskId)}
              className="inline-flex max-w-[290px] items-center gap-1 truncate rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent-ink transition-opacity hover:opacity-85"
            >
              {a.kind === "created" ? (
                <PlusCircle size={11} className="shrink-0" />
              ) : (
                <CheckCircle2 size={11} className="shrink-0" />
              )}
              <span className="truncate">{a.label}</span>
            </button>
          ))}
        </div>
      ) : null}

      {message.candidates?.length ? (
        <div className="flex w-full flex-col gap-1">
          {message.candidates.map((c) => (
            <button
              key={c.taskId}
              type="button"
              onClick={() => onPickCandidate(c)}
              className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-left text-xs text-ink transition-colors hover:bg-surface-hover"
            >
              <span className="truncate font-medium">{c.title}</span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                  STATUS_META[c.status].chip,
                )}
              >
                {STATUS_META[c.status].label}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
