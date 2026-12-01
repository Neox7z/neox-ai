import { GitBranch, Plus } from "lucide-react";

export function WorkflowsView() {
  return (
    <div className="flex h-full flex-col pt-12 md:pt-0 pb-14 md:pb-0">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-surface-800 px-4">
        <h1 className="text-sm font-semibold">Workflows</h1>
        <button className="neox-btn-primary text-xs">
          <Plus className="h-3.5 w-3.5" />
          New workflow
        </button>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-800">
          <GitBranch className="h-6 w-6 text-surface-400" />
        </div>
        <div>
          <h2 className="font-medium">Workflow Engine</h2>
          <p className="mt-1 max-w-sm text-sm text-surface-400">
            Create multi-step workflows with agents, tools, conditions and
            retries. A visual node editor is planned for a later release.
          </p>
        </div>
      </div>
    </div>
  );
}
