import type { Message } from "@/types";
import { clsx } from "clsx";
import { Bot, User, AlertCircle, Copy, Check } from "lucide-react";
import { useState, type ReactNode } from "react";

interface MessageListProps {
  messages: Message[];
}

/** Split text into plain + fenced code blocks (```lang\n...\n```) */
function renderRichContent(content: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const fence = /```([\w+-]*)\n?([\s\S]*?)```/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = fence.exec(content)) !== null) {
    if (match.index > last) {
      parts.push(
        <span key={`t-${i++}`} className="whitespace-pre-wrap break-words">
          {inlineCode(content.slice(last, match.index))}
        </span>
      );
    }
    const lang = match[1] || "code";
    const code = match[2].replace(/\n$/, "");
    parts.push(<CodeBlock key={`c-${i++}`} lang={lang} code={code} />);
    last = match.index + match[0].length;
  }
  if (last < content.length) {
    parts.push(
      <span key={`t-${i++}`} className="whitespace-pre-wrap break-words">
        {inlineCode(content.slice(last))}
      </span>
    );
  }
  return parts;
}

function inlineCode(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    nodes.push(
      <code key={`ic-${i++}`} className="neox-code-inline">
        {m[1]}
      </code>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="neox-code-block group relative">
      <div className="mb-2 flex items-center justify-between border-b border-surface-800 pb-1.5">
        <span className="text-[10px] uppercase tracking-wider text-surface-500">{lang}</span>
        <button
          type="button"
          className="rounded p-1 text-surface-500 opacity-70 hover:bg-surface-800 hover:text-surface-200"
          onClick={() => {
            void navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          title="Copy"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-accent-neon" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      </div>
      <pre className="overflow-x-auto">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MessageList({ messages }: MessageListProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 px-3 py-6 sm:px-4">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={clsx(
            "flex gap-3 animate-fade-in",
            msg.role === "user" ? "justify-end" : "justify-start"
          )}
        >
          {msg.role !== "user" && (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neox-500/30 bg-neox-600/15">
              {msg.status === "error" ? (
                <AlertCircle className="h-4 w-4 text-red-400" />
              ) : (
                <Bot className="h-4 w-4 text-neox-400" />
              )}
            </div>
          )}
          <div
            className={clsx(
              "max-w-[min(100%,36rem)]",
              msg.role === "user" ? "neox-bubble-user" : "neox-bubble-assistant",
              msg.status === "error" && "border-red-500/40 bg-red-950/30"
            )}
          >
            {msg.status === "streaming" && !msg.content ? (
              <span className="inline-flex items-center gap-1 text-surface-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neox-400" />
                Thinking…
              </span>
            ) : (
              renderRichContent(msg.content || "")
            )}
            {msg.status === "error" && msg.error && (
              <p className="mt-2 text-xs text-red-400">{msg.error}</p>
            )}
          </div>
          {msg.role === "user" && (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-surface-700 bg-surface-800">
              <User className="h-4 w-4 text-surface-400" />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
