import { useEffect } from "react";
import { useAppStore } from "@/stores/appStore";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileNav } from "@/components/layout/MobileNav";
import { ChatView } from "@/components/chat/ChatView";
import { AgentsView } from "@/components/agents/AgentsView";
import { SkillsView } from "@/components/skills/SkillsView";
import { WorkflowsView } from "@/components/workflows/WorkflowsView";
import { TasksView } from "@/components/tasks/TasksView";
import { SettingsView } from "@/components/settings/SettingsView";
import { LabView } from "@/components/lab/LabView";
import { bootstrapBuiltinAgents, bootstrapBuiltinSkills } from "@/core/bootstrap";
import { hydrateWebApiKeys } from "@/lib/persistence";

function App() {
  const activeView = useAppStore((s) => s.activeView);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const setAgents = useAppStore((s) => s.setAgents);
  const setSkills = useAppStore((s) => s.setSkills);
  const agents = useAppStore((s) => s.agents);
  const skills = useAppStore((s) => s.skills);

  useEffect(() => {
    hydrateWebApiKeys();
    // Bootstrap built-in agents & skills on first load
    if (agents.length === 0) {
      setAgents(bootstrapBuiltinAgents());
    }
    if (skills.length === 0) {
      setSkills(bootstrapBuiltinSkills());
    }

    // Load persisted data from SQLite when running inside Tauri
    (async () => {
      try {
        const { loadConversationsFromDb, loadProvidersFromDb } = await import("@/lib/persistence");
        const [convs, provs] = await Promise.all([
          loadConversationsFromDb(),
          loadProvidersFromDb(),
        ]);
        if (convs.length > 0) {
          useAppStore.getState().setConversations(convs);
        }
        if (provs.length > 0) {
          useAppStore.getState().setProviders(provs);
        }
      } catch (err) {
        // Browser mode or DB not ready — non-fatal
        console.debug("Persistence load skipped:", err);
      }
    })();
  }, []);

  const renderView = () => {
    switch (activeView) {
      case "chat":
        return <ChatView />;
      case "agents":
        return <AgentsView />;
      case "skills":
        return <SkillsView />;
      case "workflows":
        return <WorkflowsView />;
      case "tasks":
        return <TasksView />;
      case "lab":
        return <LabView />;
      case "settings":
        return <SettingsView />;
      default:
        return <ChatView />;
    }
  };

  return (
    <div className="flex h-[100dvh] w-screen max-w-[100vw] overflow-hidden bg-surface-950">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex shrink-0">
        <Sidebar collapsed={sidebarCollapsed} />
      </div>

      {/* Mobile top bar + bottom nav */}
      <MobileNav />

      {/* Main Content — top/bottom offsets for mobile chrome */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden pt-12 pb-14 md:pt-0 md:pb-0">
        {renderView()}
      </main>
    </div>
  );
}

export default App;
