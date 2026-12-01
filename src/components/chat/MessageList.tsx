import type { Message } from "@/types";
import { clsx } from "clsx";
import { Bot, User, AlertCircle } from "lucide-react";

interface MessageListProps {
  messages: Message[];
}

export function MessageList({ messages }: MessageListProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={clsx(
            "flex gap-3",
            msg.role === "user" ? "justify-end" : "justify-start"
          )}
        >
          {msg.role !== "user" && (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neox-600/20">
              {msg.status === "error" ? (
                <AlertCircle className="h-4 w-4 text-red-400" />
              ) : (
                <Bot className="h-4 w-4 text-neox-400" />
              )}
            </div>
          )}

          <div
            className={clsx(
              "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
              msg.role === "user"
                ? "bg-neox-600 text-white"
                : msg.status === "error"
                ? "border border-red-500/30 bg-red-500/10 text-red-200"
                : "bg-surface-800 text-surface-100"
            )}
          >
            <div className="whitespace-pre-wrap break-words">{msg.content}</div>
            {msg.status === "streaming" && (
              <span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-accent" />
            )}
            {(msg.tokens || msg.latencyMs) && msg.status === "complete" && (
              <div className="mt-2 flex gap-3 text-[10px] text-surface-500">
                {msg.modelId && <span>{msg.modelId}</span>}
                {msg.tokens && (
                  <span>
                    {msg.tokens.input}→{msg.tokens.output} tok
                  </span>
                )}
                {msg.latencyMs && <span>{(msg.latencyMs / 1000).toFixed(1)}s</span>}
              </div>
            )}
          </div>

          {msg.role === "user" && (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-700">
              <User className="h-4 w-4 text-surface-300" />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
