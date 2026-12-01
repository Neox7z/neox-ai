export function AboutPanel() {
  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h2 className="text-base font-medium">About Neox AI</h2>
        <p className="mt-1 text-sm text-surface-400">
          AI Agent Workstation / AI Harness
        </p>
      </div>

      <div className="neox-card space-y-3 p-4 text-sm">
        <div className="flex justify-between">
          <span className="text-surface-400">Version</span>
          <span>0.1.0</span>
        </div>
        <div className="flex justify-between">
          <span className="text-surface-400">License</span>
          <span>MIT</span>
        </div>
        <div className="flex justify-between">
          <span className="text-surface-400">Repository</span>
          <a
            href="https://github.com/Neox7z/neox-ai"
            target="_blank"
            rel="noreferrer"
            className="text-neox-400 hover:underline"
          >
            github.com/Neox7z/neox-ai
          </a>
        </div>
      </div>

      <div className="text-sm text-surface-400 leading-relaxed">
        <p>
          Neox AI is an independent project built from scratch. It aims to provide a
          unified environment for models, specialized agents, tools, MCP servers, skills
          and workflows across desktop and mobile platforms.
        </p>
        <p className="mt-3">
          This early version focuses on a solid foundation: multi-provider chat,
          agent definitions, skills system, permissions and a modern multiplatform UI.
        </p>
      </div>
    </div>
  );
}
