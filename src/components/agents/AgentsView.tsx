import { useState } from "react";
import { useAppStore } from "@/stores/appStore";
import { Bot, Play, Loader2 } from "lucide-react";
import { runAgent } from "@/core/agents/runtime";

export function AgentsView() {
  const agents = useAppStore((s) => s.agents);
  const providers = useAppStore((s) => s.providers);
  const skills = useAppStore((s) => s.skills);
  const settings = useAppStore((s) => s.settings);
  const addConversation = useAppStore((s) => s.addConversation);
  const setActiveConversationId = useAppStore((s) => s.setActiveConversationId);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const updateConversation = useAppStore((s) => s.updateConversation);

  const [runningId, setRunningId] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const handleRun = async (agentId: string) => {
    const agent = agents.find((a) => a.id === agentId);
    if (!agent) return;
    if (providers.filter((p) => p.enabled).length === 0) {
      setLastError("Configure at least one provider in Settings first.");
      return;
    }

    const input = window.prompt(
      `Task for ${agent.name}:`,
      "Summarize your capabilities and how you can help."
    );
    if (!input?.trim()) return;

    setRunningId(agentId);
    setLastError(null);

    const convId = crypto.randomUUID();
    const now = new Date().toISOString();
    addConversation({
      id: convId,
      title: `${agent.name}: ${input.slice(0, 40)}`,
      mode: "balanced",
      messages: [],
      createdAt: now,
      updatedAt: now,
    });

    try {
      let message;
      if (agent.id === "neox-main") {
        const result = await coordinate({
          input: input.trim(),
          conversationId: convId,
          mainAgent: agent,
          agents,
          providers,
          skills,
          permissionProfile: settings.permissionProfile,
          workspaceRoot: settings.workspacePath || "/workspace",
        });
        message = result.message;
      } else {
        const result = await runAgent({
          agent,
          input: input.trim(),
          conversationId: convId,
          providers,
          skills,
          permissionProfile: settings.permissionProfile,
          workspaceRoot: settings.workspacePath || "/workspace",
        });
        message = result.message;
      }

      updateConversation(convId, {
        messages: [
          {
            id: crypto.randomUUID(),
            conversationId: convId,
            role: "user",
            content: input.trim(),
            createdAt: now,
          },
          message,
        ],
      });
      setActiveConversationId(convId);
      setActiveView("chat");
    } catch (err) {
      setLastError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="flex h-full flex-col pt-12 md:pt-0 pb-14 md:pb-0">
      <header className="flex h-12 shrink-0 items-center border-b border-surface-800 px-4">
        <h1 className="text-sm font-semibold">Agents</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <p className="mb-4 text-sm text-surface-400">
          Specialized agents coordinated by Neox Main Agent. Each has its own
          system prompt, tools and skills. Run executes a real model turn with
          that agent&apos;s identity (tool loops require the Tool Engine).
        </p>

        {lastError && (
          <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {lastError}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => (
            <div key={agent.id} className="neox-card flex flex-col p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neox-600/20">
                  <Bot className="h-4 w-4 text-neox-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{agent.name}</div>
                  <div className="mt-0.5 text-xs text-surface-500 line-clamp-2">
                    {agent.description}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {agent.tools.slice(0, 4).map((t) => (
                  <span
                    key={t}
                    className="rounded bg-surface-800 px-1.5 py-0.5 text-[10px] text-surface-400"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <div className="mt-auto pt-3">
                <button
                  className="neox-btn-ghost w-full text-xs"
                  disabled={runningId === agent.id}
                  onClick={() => handleRun(agent.id)}
                >
                  {runningId === agent.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  {runningId === agent.id ? "Running…" : "Run"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
