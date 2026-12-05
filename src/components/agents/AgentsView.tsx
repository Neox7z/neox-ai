import { useState } from "react";
import { useAppStore } from "@/stores/appStore";
import { Bot, Play, Loader2 } from "lucide-react";
import { runAgent } from "@/core/agents/runtime";
import { coordinate } from "@/core/agents/coordinator";
import { loadExecutionsFromStorage } from "@/core/agents/executionStore";
import { ExecutionPanel } from "./ExecutionPanel";
import { useEffect } from "react";

export function AgentsView() {
  const agents = useAppStore((s) => s.agents);
  const providers = useAppStore((s) => s.providers);
  const skills = useAppStore((s) => s.skills);
  const settings = useAppStore((s) => s.settings);
  const addConversation = useAppStore((s) => s.addConversation);
  const setActiveConversationId = useAppStore((s) => s.setActiveConversationId);
  const updateConversation = useAppStore((s) => s.updateConversation);

  const [runningId, setRunningId] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | undefined>();

  useEffect(() => {
    void loadExecutionsFromStorage();
  }, []);

  const handleRun = async (agentId: string) => {
    const agent = agents.find((a) => a.id === agentId);
    if (!agent) return;
    if (providers.filter((p) => p.enabled).length === 0) {
      setLastError("Configure at least one provider in Settings first.");
      return;
    }

    const input = window.prompt(
      `Task for ${agent.name}:`,
      agent.id === "neox-main"
        ? "Analyze the architecture and propose improvements."
        : "Summarize your capabilities and how you can help."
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
        setActiveTaskId(result.task.id);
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
    } catch (err) {
      setLastError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-surface-800 px-4 py-3">
        <h2 className="text-lg font-semibold text-surface-50">Agents</h2>
        <p className="text-sm text-surface-400">
          Specialized agents coordinated by Neox Main. Live plan, subtasks and activity appear below
          when Main runs a complex task.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {lastError && (
          <div className="rounded-lg border border-red-900/50 bg-red-950/40 px-3 py-2 text-sm text-red-300">
            {lastError}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => (
            <div
              key={agent.id}
              className="flex flex-col rounded-xl border border-surface-800 bg-surface-900/50 p-4"
            >
              <div className="mb-2 flex items-center gap-2">
                <Bot className="h-5 w-5 text-sky-400" />
                <h3 className="font-medium text-surface-100">{agent.name}</h3>
              </div>
              <p className="mb-3 flex-1 text-xs text-surface-400 line-clamp-3">
                {agent.description}
              </p>
              <div className="mb-3 flex flex-wrap gap-1">
                {(agent.tools || []).slice(0, 4).map((t) => (
                  <span
                    key={t}
                    className="rounded bg-surface-800 px-1.5 py-0.5 text-[10px] text-surface-400"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <button
                type="button"
                className="neox-btn-primary flex items-center justify-center gap-2 text-sm"
                disabled={runningId === agent.id}
                onClick={() => handleRun(agent.id)}
              >
                {runningId === agent.id ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Running…
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" /> Run
                  </>
                )}
              </button>
            </div>
          ))}
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold text-surface-200">Execution monitor</h3>
          <div className="neox-exec-dock min-h-[320px] rounded-xl lg:min-h-0 overflow-hidden border border-surface-800 bg-surface-950 p-3"><ExecutionPanel taskId={activeTaskId} /></div>
        </div>
      </div>
    </div>
  );
}
