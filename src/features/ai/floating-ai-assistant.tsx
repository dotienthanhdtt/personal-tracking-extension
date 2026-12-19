import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, GripHorizontal, KeyRound, RotateCcw, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import { isSubmitEnter, useAiShortcut } from "../../lib/keyboard";
import { STATUS_META, type Task, type TaskTag } from "../todo/task-types";
import { AiConfigPanel } from "./ai-config-panel";
import { AiMessageList } from "./ai-message-list";
import { useAiChat } from "./use-ai-chat";
import { useFloatingPosition } from "./use-floating-position";

type FloatingAiAssistantProps = {
  tasks: Task[];
  tags: TaskTag[];
  tasksHidden: boolean;
  onCreateTag: (name: string) => TaskTag | null;
  mutateTasks: Dispatch<SetStateAction<Task[]>>;
  onOpenTask: (taskId: string) => void;
};

export function FloatingAiAssistant({
  tasks,
  tags,
  tasksHidden,
  onCreateTag,
  mutateTasks,
  onOpenTask,
}: FloatingAiAssistantProps) {
  const [open, setOpen] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const {
    left,
    top,
    panelW,
    panelH,
    dragging,
    dragHandlers,
    consumeDragClick,
  } = useFloatingPosition(open);

  const focusInput = () => {
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const {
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
  } = useAiChat({
    panelOpen: open && !tasksHidden,
    tasks,
    tags,
    onCreateTag,
    mutateTasks,
    onRequireConfig: () => setShowConfig(true),
    onAfterReply: focusInput,
  });

  useAiShortcut(() => {
    if (tasksHidden || document.querySelector('[role="dialog"]')) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) setShowConfig(!config.apiKey.trim());
      return next;
    });
  });

  useEffect(() => {
    if (tasksHidden) {
      abortActive();
      setOpen(false);
    }
  }, [tasksHidden, abortActive]);

  useEffect(() => {
    if (open && !showConfig) focusInput();
  }, [open, showConfig]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (document.querySelector('[role="dialog"], [data-radix-popper-content-wrapper]')) {
        return;
      }
      setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy, open]);

  if (tasksHidden) return null;

  return createPortal(
    <div
      style={{ left, top }}
      className="fixed z-40 select-none"
    >
      <AnimatePresence initial={false}>
        {open ? (
          <motion.section
            key="ai-panel"
            aria-label="Trợ lý AI quản lý task"
            style={{ width: panelW, height: panelH }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.14, ease: [0.2, 0.8, 0.2, 1] }}
            onAnimationComplete={() => {
              if (open && !showConfig && !busy) inputRef.current?.focus();
            }}
            className="flex flex-col overflow-hidden rounded-[1.5rem] border border-line bg-surface/95 select-text backdrop-blur-md"
          >
            <header
              {...dragHandlers}
              className={cn(
                "flex touch-none items-center justify-between border-b border-line px-3.5 py-2.5 select-none",
                dragging ? "cursor-grabbing" : "cursor-grab",
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-ink">
                  <Sparkles size={14} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-semibold leading-tight text-ink">
                      Task AI
                    </p>
                    <GripHorizontal size={13} className="text-ink-faint" />
                  </div>
                  <p className="max-w-[220px] truncate text-[10px] text-ink-faint">
                    {config.model.split("/").pop()}
                    {config.apiKey
                      ? vectorStatus.syncing
                        ? ` · Index ${vectorStatus.indexed}/${vectorStatus.total}`
                        : ` · Vector ${vectorStatus.indexed}/${vectorStatus.total}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {messages.length > 0 ? (
                  <Tooltip label="Làm mới đoạn chat">
                    <button
                      type="button"
                      aria-label="Làm mới đoạn chat"
                      onClick={clearMessages}
                      className="grid h-7 w-7 place-items-center rounded-full text-ink-faint hover:bg-surface-muted hover:text-ink"
                    >
                      <RotateCcw size={13} />
                    </button>
                  </Tooltip>
                ) : null}
                <Tooltip label="Cấu hình OpenRouter">
                  <button
                    type="button"
                    aria-label="Cấu hình OpenRouter"
                    onClick={() => setShowConfig((s) => !s)}
                    className={cn(
                      "grid h-7 w-7 place-items-center rounded-full transition-colors",
                      showConfig || !config.apiKey
                        ? "bg-accent-soft text-accent-ink"
                        : "text-ink-faint hover:bg-surface-muted hover:text-ink",
                    )}
                  >
                    <KeyRound size={13} />
                  </button>
                </Tooltip>
                <Tooltip label="Đóng (⌘I / Esc)">
                  <button
                    type="button"
                    aria-label="Đóng AI"
                    onClick={() => {
                      abortActive();
                      setOpen(false);
                    }}
                    className="grid h-7 w-7 place-items-center rounded-full text-ink-faint hover:bg-surface-muted hover:text-ink"
                  >
                    <X size={15} />
                  </button>
                </Tooltip>
              </div>
            </header>

            {showConfig ? (
              <AiConfigPanel
                config={config}
                onSave={setConfig}
                onDone={() => {
                  setShowConfig(false);
                  focusInput();
                }}
              />
            ) : null}

            <AiMessageList
              scrollRef={scrollRef}
              messages={messages}
              busy={busy}
              onOpenTask={onOpenTask}
              onPickCandidate={(c) =>
                void submitPrompt(
                  `Áp dụng yêu cầu trước đó cho đúng task [T1] ("${c.title}", cột ${STATUS_META[c.status].label})`,
                  c.taskId,
                )
              }
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPrompt();
              }}
              className="flex items-center gap-1.5 border-t border-line bg-surface p-2.5"
            >
              <input
                ref={inputRef}
                autoFocus={!showConfig}
                type="text"
                value={input}
                disabled={busy}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (isSubmitEnter(e)) {
                    e.preventDefault();
                    void submitPrompt();
                  }
                }}
                placeholder="Nhập lệnh quản lý task... (⌘I để ẩn)"
                className="h-9 flex-1 rounded-full bg-surface-sunken px-3.5 text-[13px] text-ink outline-none ring-1 ring-inset ring-transparent placeholder:text-ink-faint focus:ring-accent/50"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Gửi lệnh"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-btn text-btn-ink transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <ArrowUp size={16} />
              </button>
            </form>
          </motion.section>
        ) : (
          <motion.button
            key="ai-trigger"
            type="button"
            {...dragHandlers}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.14 }}
            onClick={() => {
              if (consumeDragClick()) return;
              setShowConfig(!config.apiKey.trim());
              setOpen(true);
            }}
            aria-label="Mở trợ lý Task AI (Command + I, kéo để đổi vị trí)"
            className={cn(
              "flex h-11 touch-none items-center gap-2 rounded-full border border-line bg-btn pl-3.5 pr-3 text-[13px] font-semibold text-btn-ink",
              dragging ? "cursor-grabbing scale-[1.03]" : "cursor-pointer hover:scale-[1.02]",
            )}
          >
            <Sparkles size={15} />
            <span>AI</span>
            <kbd className="rounded-full bg-white/15 px-1.5 py-0.5 font-sans text-[10px] font-medium opacity-85 dark:bg-black/15">
              ⌘I
            </kbd>
          </motion.button>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
