import { FlaskConical, Shield } from "lucide-react";

export function LabView() {
  return (
    <div className="flex h-full flex-col pt-12 md:pt-0 pb-14 md:pb-0">
      <header className="flex h-12 shrink-0 items-center border-b border-surface-800 px-4">
        <h1 className="text-sm font-semibold">Technical Lab</h1>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-800">
          <FlaskConical className="h-6 w-6 text-surface-400" />
        </div>
        <div>
          <h2 className="font-medium">Technical Laboratory</h2>
          <p className="mt-1 max-w-md text-sm text-surface-400">
            Environment for authorized analysis, debugging, reverse engineering
            of your own software, protocol research and defensive security work.
          </p>
        </div>

        <div className="mt-4 max-w-md rounded-xl border border-surface-700 bg-surface-900/50 p-4 text-left text-xs text-surface-400">
          <div className="mb-2 flex items-center gap-2 font-medium text-surface-300">
            <Shield className="h-3.5 w-3.5" />
            Scope
          </div>
          <ul className="list-inside list-disc space-y-1">
            <li>Analysis of software you own or are authorized to examine</li>
            <li>Static / dynamic analysis in controlled environments</li>
            <li>Protocol and file format research</li>
            <li>Defensive security and secure coding guidance</li>
          </ul>
          <p className="mt-3 text-amber-200/70">
            Tools such as Ghidra, radare2, JADX, etc. will be integrated only
            when properly licensed and available. No offensive capabilities
            against third-party systems.
          </p>
        </div>
      </div>
    </div>
  );
}
