import { useAppStore } from "@/stores/appStore";
import { Puzzle } from "lucide-react";

export function SkillsView() {
  const skills = useAppStore((s) => s.skills);

  const byCategory = skills.reduce<Record<string, typeof skills>>((acc, s) => {
    (acc[s.category] ||= []).push(s);
    return acc;
  }, {});

  return (
    <div className="flex h-full flex-col pt-12 md:pt-0 pb-14 md:pb-0">
      <header className="flex h-12 shrink-0 items-center border-b border-surface-800 px-4">
        <h1 className="text-sm font-semibold">Skills</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <p className="mb-6 text-sm text-surface-400">
          Modular skills that agents can use. Install, create and assign skills
          to control specialized behavior.
        </p>

        {Object.entries(byCategory).map(([category, list]) => (
          <div key={category} className="mb-8">
            <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-surface-500">
              {category}
            </h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {list.map((skill) => (
                <div key={skill.id} className="neox-card flex items-start gap-3 p-3">
                  <Puzzle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <div>
                    <div className="text-sm font-medium">{skill.name}</div>
                    <div className="mt-0.5 text-xs text-surface-500">
                      {skill.description}
                    </div>
                    <div className="mt-1 text-[10px] text-surface-600">
                      v{skill.version}
                      {skill.isBuiltin && " · built-in"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
