import { useState, useRef, useEffect } from "react";
import { Send, Square, Paperclip } from "lucide-react";
import { useAppStore } from "@/stores/appStore";
import { ModelSelector } from "@/components/providers/ModelSelector";
import { MessageList } from "./MessageList";
import { sendChatMessage } from "@/core/engine/chatEngine";
import { coordinate } from "@/core/agents/coordinator";
import { ExecutionPanel } from "@/components/agents/ExecutionPanel";
import type { Message, ExecutionMode, Conversation } from "@/types";

const MODES: { id: ExecutionMode; label: string }[] = [
  { id: "fast", label: "Fast" },
  { id: "balanced", label: "Balanced" },
  { id: "reasoning", label: "Reasoning" },
  { id: "coding", label: "Coding" },
  { id: "research", label: "Research" },
  { id: "multi-agent", label: "Multi-Agent" },
  { id: "local", label: "Local" },
];

export function ChatView() {
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | undefined>(undefined);
  const [mode, setMode] = useState<ExecutionMode>("balanced");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeConversationId = useAppStore((s) => s.activeConversationId);
  const conversations = useAppStore((s) => s.conversations);
  const providers = useAppStore((s) => s.providers);
  const agents = useAppStore((s) => s.agents);
  const skills = useAppStore((s) => s.skills);
  const settings = useAppStore((s) => s.settings);
  const updateConversation = useAppStore((s) => s.updateConversation);
  const addConversation = useAppStore((s) => s.addConversation);
  const setActiveConversationId = useAppStore((s) => s.setActiveConversationId);

  const conversation = conversations.find((c) => c.id === activeConversationId);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  }, [input]);

  const ensureConversation = (): Conversation => {
    if (conversation) return conversation;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const newConv: Conversation = {
      id,
      title: "New conversation",
      mode,
      messages: [],
      modelId: settings.defaultModelId,
      providerId: settings.defaultProviderId,
      createdAt: now,
      updatedAt: now,
    };
    addConversation(newConv);
    setActiveConversationId(id);
    return newConv;
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isStreaming) return;

    const conv = ensureConversation();
    setInput("");
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setIsStreaming(true);

    const userMsg: Message = {
      id: crypto.randomUUID(),
      conversationId: conv.id,
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };

    const updatedMessages = [...(conv.messages || []), userMsg];
    updateConversation(conv.id, {
      messages: updatedMessages,
      title: conv.messages.length === 0 ? text.slice(0, 60) : conv.title,
    });

    try {
      const onStream = (partial: string) => {
        const withPartial = [
          ...updatedMessages,
          {
            id: "streaming",
            conversationId: conv.id,
            role: "assistant" as const,
            content: partial,
            createdAt: new Date().toISOString(),
            status: "streaming" as const,
          },
        ];
        updateConversation(conv.id, { messages: withPartial });
      };

      let assistantMsg: Message;

      if (mode === "multi-agent") {
        const mainAgent =
          agents.find((a) => /main|coordinator|neox/i.test(a.name) || a.id.includes("main")) ||
          agents[0];
        if (!mainAgent) {
          throw new Error("No agents available. Open Agents view or reload the app.");
        }
        const cancelBridge = { cancelled: false };
        const onAbort = () => {
          cancelBridge.cancelled = true;
        };
        ac.signal.addEventListener("abort", onAbort);

        const result = await coordinate({
          input: text,
          conversationId: conv.id,
          mainAgent,
          agents: agents.length ? agents : [mainAgent],
          providers,
          skills,
          mode,
          onStream,
          signal: cancelBridge,
          abortSignal: ac.signal,
        });
        setActiveTaskId(result.task.id);
        assistantMsg = result.message;
        ac.signal.removeEventListener("abort", onAbort);
      } else {
        assistantMsg = await sendChatMessage({
          conversationId: conv.id,
          messages: updatedMessages,
          mode,
          modelId: conv.modelId || settings.defaultModelId,
          providerId: conv.providerId || settings.defaultProviderId,
          providers,
          customSystemPrompt: settings.customSystemPrompt,
          signal: ac.signal,
          onStream,
        });
      }

      updateConversation(conv.id, {
        messages: [...updatedMessages, assistantMsg],
      });

      // Persist to SQLite when running in Tauri
      try {
        const { persistConversation, persistMessage } = await import("@/lib/persistence");
        const updated = useAppStore.getState().conversations.find((c) => c.id === conv.id);
        if (updated) await persistConversation(updated);
        await persistMessage(userMsg);
        await persistMessage(assistantMsg);
      } catch (persistErr) {
        console.debug("Persist skipped:", persistErr);
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (/cancelad|aborted|AbortError/i.test(raw)) {
        // Stop pressed — no error bubble required
        return;
      }
      const friendly =
        /api key|ajustes|provider|load failed|failed to fetch|401|403/i.test(raw)
          ? raw.includes("Ajustes")
            ? raw
            : "No hay API Key configurada para este proveedor. Ve a Ajustes para agregarla."
          : raw;
      const errorMsg: Message = {
        id: crypto.randomUUID(),
        conversationId: conv.id,
        role: "assistant",
        content: friendly,
        createdAt: new Date().toISOString(),
        status: "error",
        error: raw,
      };
      updateConversation(conv.id, {
        messages: [...updatedMessages, errorMsg],
      });
    } finally {
      setIsStreaming(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-full flex-col pt-12 md:pt-0 pb-14 md:pb-0">
      {/* Header */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-surface-800 px-4">
        <div className="flex items-center gap-3">
          <h1 className="truncate text-sm font-medium">
            {conversation?.title || "New session"}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as ExecutionMode)}
            className="neox-input w-auto py-1.5 text-xs"
          >
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <ModelSelector
            conversationId={conversation?.id}
            currentModelId={conversation?.modelId}
            currentProviderId={conversation?.providerId}
          />
        </div>
      </header>

      {/* Messages + multi-agent execution dock */}
      <div className="flex min-h-0 flex-1">
      <div className="flex-1 overflow-y-auto">
        {conversation && conversation.messages.length > 0 ? (
          <MessageList messages={conversation.messages} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-8 px-6 text-center animate-fade-in">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                ¿En qué puedo ayudarte hoy?
              </h2>
              <p className="mt-2 max-w-md text-sm text-surface-400">
                Workstation multi-modelo. Elige un proveedor y empieza.
              </p>
            </div>
            <div className="grid w-full max-w-lg grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { title: "Programar", hint: "Código limpio y revisiones", prompt: "Ayúdame a programar: " },
                { title: "Analizar código", hint: "Explica y encuentra bugs", prompt: "Analiza este código:\n```\n\n```" },
                { title: "Crear archivo", hint: "Estructura y contenido", prompt: "Crea un archivo con: " },
              ].map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => setInput(card.prompt)}
                  className="neox-card group px-4 py-3 text-left transition hover:border-neox-500/40 hover:bg-surface-900/90"
                >
                  <div className="text-sm font-medium text-white group-hover:text-neox-300">{card.title}</div>
                  <div className="mt-1 text-[11px] text-surface-500">{card.hint}</div>
                </button>
              ))}
            </div>
            {providers.length === 0 && (
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-200">
                No providers configured. Go to Settings → Providers to add an API key.
              </p>
            )}
          </div>
        )}
      </div>
      {mode === "multi-agent" && (
        <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-surface-800 bg-surface-950 p-3 md:block">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-surface-500">
            Execution
          </div>
          <ExecutionPanel taskId={activeTaskId} />
        </aside>
      )}
      </div>

      {/* Input */}
      <div className="shrink-0 border-t border-surface-800 bg-surface-950/90 p-2 sm:p-3 md:p-4 backdrop-blur safe-area-pb">
        <div className="neox-composer mx-auto flex max-w-3xl items-end gap-2 p-2 sm:p-2.5">
          <button className="neox-btn-ghost p-2" title="Attach (coming soon)">
            <Paperclip className="h-4 w-4" />
          </button>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message Neox AI..."
            rows={1}
            className="max-h-[200px] flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none placeholder:text-surface-500"
            disabled={isStreaming}
          />
          {isStreaming ? (
            <button
              onClick={() => {
                abortRef.current?.abort();
                setIsStreaming(false);
              }}
              className="neox-btn-danger p-2"
              title="Stop"
            >
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={handleSend}
              disabled={!input.trim()}
              className="neox-send"
              title="Send"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </div>
        <p className="mt-1.5 text-center text-[10px] text-surface-600">
          Neox AI can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}
