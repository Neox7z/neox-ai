#!/usr/bin/env node
/**
 * Neox MCP: PCAP summary via tshark (authorized captures only).
 */
import readline from "node:readline";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

function hasTshark() {
  const cmd = process.platform === "win32" ? "where" : "which";
  const r = spawnSync(cmd, ["tshark"], { encoding: "utf8" });
  return r.status === 0;
}

const tools = [
  {
    name: "tshark_status",
    description: "Whether tshark is available on PATH.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "pcap_summary",
    description: "High-level protocol hierarchy and packet count for a local PCAP (authorized lab captures).",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    },
  },
  {
    name: "pcap_endpoints",
    description: "Sample IP conversation endpoints from a PCAP using tshark.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" }, maxRows: { type: "number" } },
      required: ["path"],
    },
  },
];

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function resolvePcap(p) {
  const fp = path.resolve(p);
  if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) throw new Error("PCAP not found: " + fp);
  return fp;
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
          serverInfo: { name: "neox-pcap-triage", version: "0.1.0" },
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
      if (name === "tshark_status") {
        send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify({ available: hasTshark() }, null, 2) }],
            isError: false,
          },
        });
        return;
      }
      if (!hasTshark()) {
        send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "tshark not found on PATH. Install Wireshark CLI tools." }],
            isError: true,
          },
        });
        return;
      }
      if (name === "pcap_summary") {
        const fp = resolvePcap(String(args.path || ""));
        const r = spawnSync("tshark", ["-r", fp, "-q", "-z", "io,phs"], {
          encoding: "utf8",
          timeout: 60_000,
          maxBuffer: 2_000_000,
        });
        send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  { status: r.status, report: (r.stdout || r.stderr || "").slice(0, 8000) },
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
      if (name === "pcap_endpoints") {
        const fp = resolvePcap(String(args.path || ""));
        const maxRows = Math.min(50, Math.max(5, Number(args.maxRows) || 20));
        const r = spawnSync(
          "tshark",
          ["-r", fp, "-q", "-z", "conv,ip"],
          { encoding: "utf8", timeout: 60_000, maxBuffer: 2_000_000 }
        );
        const text = (r.stdout || "").split(/\r?\n/).slice(0, maxRows + 10).join("\n");
        send({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text }],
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
