#!/usr/bin/env node
/**
 * Neox MCP: Windows host tools (authorized local machine only).
 *
 * Trust-first: Neox keeps new MCP servers untrusted/disabled until the user
 * explicitly Trust → Enable → Connect in Settings. This process does nothing
 * until the app spawns it after that authorization.
 *
 * Tools:
 *  - get_system_info
 *  - list_drivers
 *  - run_command (timeout + output cap; local shell only)
 */
import readline from "node:readline";
import { spawnSync } from "node:child_process";
import os from "node:os";

const MAX_OUTPUT = 32_000;
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_TIMEOUT_MS = 60_000;

function isWindows() {
  return process.platform === "win32";
}

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function truncate(s, max = MAX_OUTPUT) {
  const t = String(s ?? "");
  if (t.length <= max) return t;
  return t.slice(0, max) + `\n… [truncated ${t.length - max} chars]`;
}

function runPs(script, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
    {
      encoding: "utf8",
      timeout: timeoutMs,
      maxBuffer: MAX_OUTPUT * 2,
      windowsHide: true,
    }
  );
}

function runCmd(commandLine, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return spawnSync("cmd.exe", ["/d", "/s", "/c", commandLine], {
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: MAX_OUTPUT * 2,
    windowsHide: true,
  });
}

/** Soft guardrails — not a security boundary; user still owns the host. */
function isBlockedCommand(cmd) {
  const c = cmd.toLowerCase();
  const blocked = [
    /format\s+[a-z]:/,
    /diskpart/,
    /remove-item\s+.*-recurse.*\s+(c:\\|\\)/,
    /rmdir\s+\/s\s+\/q\s+c:\\/,
    /shutdown\s/,
    /bcdedit/,
    /reg\s+delete\s+hk(lm|cu)\\software\\microsoft\\windows\\currentversion\\run/,
  ];
  return blocked.some((re) => re.test(c));
}

const tools = [
  {
    name: "get_system_info",
    description:
      "Windows version, architecture, hostname, uptime, and basic OS info (local machine).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_drivers",
    description:
      "List installed drivers and status (sample capped). Uses pnputil or WMI when available.",
    inputSchema: {
      type: "object",
      properties: {
        maxRows: { type: "number", description: "Max driver rows (default 40, max 120)" },
      },
    },
  },
  {
    name: "run_command",
    description:
      "Run a local shell command with timeout and output limit. Prefer PowerShell. Authorized machine only.",
    inputSchema: {
      type: "object",
      properties: {
        command: { type: "string", description: "Command line to execute" },
        shell: {
          type: "string",
          description: "'powershell' (default) or 'cmd'",
        },
        timeoutMs: { type: "number", description: "Timeout in ms (max 60000)" },
      },
      required: ["command"],
    },
  },
];

function toolSystemInfo() {
  if (!isWindows()) {
    return {
      ok: false,
      error: "This MCP only runs on Windows (process.platform=" + process.platform + ")",
      nodePlatform: process.platform,
      arch: process.arch,
    };
  }
  const script = `
$os = Get-CimInstance Win32_OperatingSystem
$cs = Get-CimInstance Win32_ComputerSystem
$boot = $os.LastBootUpTime
$uptime = (Get-Date) - $boot
[pscustomobject]@{
  Caption = $os.Caption
  Version = $os.Version
  Build = $os.BuildNumber
  Architecture = $os.OSArchitecture
  Hostname = $env:COMPUTERNAME
  Manufacturer = $cs.Manufacturer
  Model = $cs.Model
  TotalPhysicalMemoryGB = [math]::Round($cs.TotalPhysicalMemory / 1GB, 2)
  LastBootUpTime = $boot.ToString('o')
  UptimeHours = [math]::Round($uptime.TotalHours, 2)
  UserName = $env:USERNAME
} | ConvertTo-Json -Compress
`;
  const r = runPs(script, 20_000);
  if (r.error && r.error.code === "ETIMEDOUT") {
    return { ok: false, error: "PowerShell timed out" };
  }
  if (r.status !== 0) {
    // fallback lighter
    const r2 = runCmd("ver & echo ARCH=%PROCESSOR_ARCHITECTURE% & hostname", 10_000);
    return {
      ok: r2.status === 0,
      fallback: true,
      stdout: truncate(r2.stdout),
      stderr: truncate(r2.stderr),
      status: r2.status,
    };
  }
  try {
    return { ok: true, ...JSON.parse((r.stdout || "").trim()) };
  } catch {
    return { ok: true, raw: truncate(r.stdout), stderr: truncate(r.stderr) };
  }
}

function toolListDrivers(args) {
  if (!isWindows()) {
    return { ok: false, error: "Windows only" };
  }
  const maxRows = Math.min(120, Math.max(5, Number(args.maxRows) || 40));
  // Prefer pnputil enum
  const pn = runCmd("pnputil /enum-drivers", 30_000);
  if (pn.status === 0 && (pn.stdout || "").trim()) {
    const lines = (pn.stdout || "").split(/\r?\n/);
    return {
      ok: true,
      source: "pnputil /enum-drivers",
      lineCount: lines.length,
      sample: truncate(lines.slice(0, maxRows * 6).join("\n")),
    };
  }
  const script = `
Get-CimInstance Win32_PnPSignedDriver |
  Select-Object -First ${maxRows} DeviceName, DriverVersion, DriverProviderName, IsSigned, InfName |
  ConvertTo-Json -Compress
`;
  const r = runPs(script, 45_000);
  if (r.status !== 0) {
    return {
      ok: false,
      error: "Could not list drivers",
      stderr: truncate(r.stderr || pn.stderr),
      status: r.status,
    };
  }
  try {
    const data = JSON.parse((r.stdout || "[]").trim() || "[]");
    return { ok: true, source: "Win32_PnPSignedDriver", count: Array.isArray(data) ? data.length : 1, drivers: data };
  } catch {
    return { ok: true, source: "Win32_PnPSignedDriver", raw: truncate(r.stdout) };
  }
}

function toolRunCommand(args) {
  if (!isWindows()) {
    return { ok: false, error: "Windows only" };
  }
  const command = String(args.command || "").trim();
  if (!command) return { ok: false, error: "command is required" };
  if (isBlockedCommand(command)) {
    return {
      ok: false,
      error: "Command blocked by soft safety filter (destructive pattern). Run manually in an elevated host shell if intentional and authorized.",
    };
  }
  const shell = String(args.shell || "powershell").toLowerCase() === "cmd" ? "cmd" : "powershell";
  const timeoutMs = Math.min(MAX_TIMEOUT_MS, Math.max(1_000, Number(args.timeoutMs) || DEFAULT_TIMEOUT_MS));
  const started = Date.now();
  const r =
    shell === "cmd"
      ? runCmd(command, timeoutMs)
      : runPs(command, timeoutMs);
  const timedOut = !!(r.error && r.error.code === "ETIMEDOUT");
  return {
    ok: !timedOut && r.status === 0,
    shell,
    timedOut,
    status: r.status,
    durationMs: Date.now() - started,
    stdout: truncate(r.stdout),
    stderr: truncate(r.stderr),
  };
}

const handlers = {
  get_system_info: () => toolSystemInfo(),
  list_drivers: (a) => toolListDrivers(a || {}),
  run_command: (a) => toolRunCommand(a || {}),
};

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line) => {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  if (!msg || msg.id === undefined) return;
  const { id, method, params } = msg;
  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: {
            name: "neox-windows-tools",
            version: "0.1.0",
            platform: process.platform,
          },
        },
      });
      return;
    }
    if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools } });
      return;
    }
    if (method === "tools/call") {
      const name = params?.name;
      const fn = handlers[name];
      if (!fn) {
        send({ jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown tool: " + name } });
        return;
      }
      const result = fn(params?.arguments || {});
      const isError = result && result.ok === false;
      send({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: !!isError,
        },
      });
      return;
    }
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found: " + method } });
  } catch (e) {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: String(e?.message || e) }],
        isError: true,
      },
    });
  }
});
