import { useState, useRef, useEffect } from "react";
import { Send, Square, Paperclip } from "lucide-react";
import { useAppStore } from "@/stores/appStore";
import { ModelSelector } from "@/components/providers/ModelSelector";
import { MessageList } from "./MessageList";
import { sendChatMessage } from "@/core/engine/chatEngine";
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
  const [mode, setMode] = useState<ExecutionMode>("balanced");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeConversationId = useAppStore((s) => s.activeConversationId);
  const conversations = useAppStore((s) => s.conversations);
  const providers = useAppStore((s) => s.providers);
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
      const assistantMsg = await sendChatMessage({
        conversationId: conv.id,
        messages: updatedMessages,
        mode,
        modelId: conv.modelId || settings.defaultModelId,
        providerId: conv.providerId || settings.defaultProviderId,
        providers,
        customSystemPrompt: settings.customSystemPrompt,
        onStream: (partial) => {
          // Live update during streaming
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
        },
      });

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
      const errorMsg: Message = {
        id: crypto.randomUUID(),
        conversationId: conv.id,
        role: "assistant",
        content: `Error: ${err instanceof Error ? err.message : "Unknown error"}`,
        createdAt: new Date().toISOString(),
        status: "error",
        error: String(err),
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

      {/* Messages */}
      <div className="flex-1 overflow-y-auto">
        {conversation && conversation.messages.length > 0 ? (
          <MessageList messages={conversation.messages} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-neox-600 to-accent">
              <span className="text-2xl font-bold text-white">N</span>
            </div>
            <div>
              <h2 className="text-lg font-semibold">Neox AI</h2>
              <p className="mt-1 max-w-md text-sm text-surface-400">
                AI Agent Workstation. Configure a provider in Settings, then start a conversation.
              </p>
            </div>
            {providers.length === 0 && (
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-200">
                No providers configured. Go to Settings → Providers to add an API key.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Input */}
      <div className="shrink-0 border-t border-surface-800 bg-surface-950/90 p-2 sm:p-3 md:p-4 backdrop-blur safe-area-pb">
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-xl border border-surface-700 bg-surface-900 p-2">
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
              onClick={() => setIsStreaming(false)}
              className="neox-btn-danger p-2"
              title="Stop"
            >
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={handleSend}
              disabled={!input.trim()}
              className="neox-btn-primary p-2"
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
