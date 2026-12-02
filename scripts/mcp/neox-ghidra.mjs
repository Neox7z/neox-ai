#!/usr/bin/env node
/**
 * Neox MCP: optional Ghidra headless bridge (authorized lab only).
 * Does not ship Ghidra. If analyzeHeadless is not on PATH / GHIDRA_HOME, tools report unavailable.
 */
import readline from "node:readline";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

function findAnalyzeHeadless() {
  if (process.env.GHIDRA_HEADLESS && fs.existsSync(process.env.GHIDRA_HEADLESS)) {
    return process.env.GHIDRA_HEADLESS;
  }
  if (process.env.GHIDRA_HOME) {
    const candidate = path.join(
      process.env.GHIDRA_HOME,
      "support",
      process.platform === "win32" ? "analyzeHeadless.bat" : "analyzeHeadless"
    );
    if (fs.existsSync(candidate)) return candidate;
  }
  const r = spawnSync(process.platform === "win32" ? "where" : "which", ["analyzeHeadless"], {
    encoding: "utf8",
  });
  if (r.status === 0) return (r.stdout || "").trim().split(/\r?\n/)[0];
  return null;
}

const tools = [
  {
    name: "ghidra_status",
    description: "Report whether Ghidra analyzeHeadless is available on this machine.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "ghidra_analyze_file",
    description:
      "Run Ghidra headless import/analyze on a local file into a project dir (authorized samples only). Requires Ghidra installed.",
    inputSchema: {
      type: "object",
      properties: {
        inputPath: { type: "string" },
        projectDir: { type: "string" },
        projectName: { type: "string" },
        timeoutMs: { type: "number" },
      },
      required: ["inputPath", "projectDir", "projectName"],
    },
  },
];

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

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
          serverInfo: { name: "neox-ghidra", version: "0.1.0" },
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
      const args = params?.arguments || {};
      if (name === "ghidra_status") {
        const bin = findAnalyzeHeadless();
        send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  { available: !!bin, analyzeHeadless: bin, hint: bin ? "ok" : "Install Ghidra and set GHIDRA_HOME or PATH" },
                  null,
                  2
                ),
              },
            ],
            isError: false,
          },
        });
        return;
      }
      if (name === "ghidra_analyze_file") {
        const bin = findAnalyzeHeadless();
        if (!bin) {
          send({
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: "Ghidra analyzeHeadless not found. Set GHIDRA_HOME." }],
              isError: true,
            },
          });
          return;
        }
        const inputPath = path.resolve(String(args.inputPath || ""));
        const projectDir = path.resolve(String(args.projectDir || ""));
        const projectName = String(args.projectName || "neox").replace(/[^\w.-]/g, "_");
        if (!fs.existsSync(inputPath)) throw new Error("input not found");
        fs.mkdirSync(projectDir, { recursive: true });
        const timeoutMs = Math.min(600_000, Math.max(10_000, Number(args.timeoutMs) || 120_000));
        const r = spawnSync(
          bin,
          [projectDir, projectName, "-import", inputPath, "-analysisTimeoutPerFile", "60"],
          { encoding: "utf8", timeout: timeoutMs, maxBuffer: 4_000_000 }
        );
        send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    status: r.status,
                    stdoutTail: (r.stdout || "").slice(-4000),
                    stderrTail: (r.stderr || "").slice(-4000),
                  },
                  null,
                  2
                ),
              },
            ],
            isError: r.status !== 0,
          },
        });
        return;
      }
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown tool" } });
      return;
    }
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } });
  } catch (e) {
    send({
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: String(e?.message || e) }], isError: true },
    });
  }
});
