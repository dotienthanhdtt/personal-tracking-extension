import { Check, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/cn";
import { isSubmitEnter } from "../../lib/keyboard";
import {
  DEFAULT_EMBEDDING_MODEL,
  OPENROUTER_EMBEDDING_PRESETS,
  OPENROUTER_MODEL_PRESETS,
  type AiConfig,
} from "./ai-types";

type AiConfigPanelProps = {
  config: AiConfig;
  onSave: (next: AiConfig) => void;
  onDone: () => void;
};

/** Inline OpenRouter API key, chat model & local-vector embedding model settings. */
export function AiConfigPanel({ config, onSave, onDone }: AiConfigPanelProps) {
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [model, setModel] = useState(config.model);
  const [embeddingModel, setEmbeddingModel] = useState(
    config.embeddingModel || DEFAULT_EMBEDDING_MODEL,
  );
  const [showKey, setShowKey] = useState(false);

  function commit() {
    onSave({
      apiKey: apiKey.trim(),
      model: model.trim() || OPENROUTER_MODEL_PRESETS[0].id,
      embeddingModel: embeddingModel.trim() || DEFAULT_EMBEDDING_MODEL,
    });
    onDone();
  }

  return (
    <div className="space-y-3 border-b border-line bg-surface-sunken/80 p-3.5">
      <div>
        <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
          OpenRouter API Key
        </label>
        <div className="relative flex items-center">
          <input
            autoFocus={!config.apiKey}
            type={showKey ? "text" : "password"}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            onKeyDown={(e) => {
              if (isSubmitEnter(e)) commit();
            }}
            placeholder="sk-or-v1-..."
            className="h-9 w-full rounded-full border border-line bg-surface pl-3 pr-9 text-xs text-ink outline-none focus:border-accent"
          />
          <button
            type="button"
            aria-label={showKey ? "Ẩn API key" : "Hiện API key"}
            onClick={() => setShowKey((s) => !s)}
            className="absolute right-2 grid h-6 w-6 place-items-center rounded-full text-ink-faint hover:bg-surface-muted hover:text-ink"
          >
            {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
          Model Chat (JSON)
        </label>
        <div className="mb-1.5 flex flex-wrap gap-1">
          {OPENROUTER_MODEL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setModel(preset.id)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                model === preset.id
                  ? "bg-accent-strong text-white"
                  : "bg-surface text-ink-soft hover:bg-surface-hover",
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          onKeyDown={(e) => {
            if (isSubmitEnter(e)) commit();
          }}
          placeholder="google/gemini-2.5-flash"
          className="h-8 w-full rounded-full border border-line bg-surface px-3 text-xs text-ink outline-none focus:border-accent"
        />
      </div>

      <div>
        <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
          Model Vector Search (IndexedDB)
        </label>
        <div className="mb-1.5 flex flex-wrap gap-1">
          {OPENROUTER_EMBEDDING_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setEmbeddingModel(preset.id)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                embeddingModel === preset.id
                  ? "bg-accent-strong text-white"
                  : "bg-surface text-ink-soft hover:bg-surface-hover",
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={embeddingModel}
          onChange={(e) => setEmbeddingModel(e.target.value)}
          onKeyDown={(e) => {
            if (isSubmitEnter(e)) commit();
          }}
          placeholder="openai/text-embedding-3-small"
          className="h-8 w-full rounded-full border border-line bg-surface px-3 text-xs text-ink outline-none focus:border-accent"
        />
      </div>

      <button
        type="button"
        onClick={commit}
        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-full bg-btn text-xs font-semibold text-btn-ink transition-opacity hover:opacity-90"
      >
        <Check size={14} />
        Lưu cấu hình
      </button>
    </div>
  );
}
