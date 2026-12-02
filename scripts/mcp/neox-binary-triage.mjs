#!/usr/bin/env node
/**
 * Neox MCP: binary triage helpers (authorized lab use only).
 * Tools: file_info, strings_sample, entropy_estimate
 * No network I/O. Paths must be readable files.
 */
import readline from "node:readline";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const tools = [
  {
    name: "file_info",
    description: "Basic metadata for a local file (size, extension). Optional `file` CLI if present.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    },
  },
  {
    name: "strings_sample",
    description: "Sample printable ASCII/UTF-8 strings from a file (cap length). Lab triage only.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
        minLength: { type: "number" },
        maxStrings: { type: "number" },
      },
      required: ["path"],
    },
  },
  {
    name: "entropy_estimate",
    description: "Shannon entropy of file bytes (0-8). High values may indicate compression/encryption.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" }, maxBytes: { type: "number" } },
      required: ["path"],
    },
  },
];

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function resolvePath(p) {
  const resolved = path.resolve(p);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error("Not a readable file: " + resolved);
  }
  return resolved;
}

function toolFileInfo(args) {
  const fp = resolvePath(String(args.path || ""));
  const st = fs.statSync(fp);
  let fileCmd = null;
  try {
    const r = spawnSync("file", ["-b", fp], { encoding: "utf8", timeout: 5000 });
    if (r.status === 0) fileCmd = (r.stdout || "").trim();
  } catch {
    /* optional */
  }
  return {
    path: fp,
    size: st.size,
    mtime: st.mtime.toISOString(),
    fileCommand: fileCmd,
  };
}

function toolStrings(args) {
  const fp = resolvePath(String(args.path || ""));
  const minLen = Math.max(4, Math.min(32, Number(args.minLength) || 4));
  const maxStrings = Math.max(1, Math.min(500, Number(args.maxStrings) || 100));
  const buf = fs.readFileSync(fp);
  const out = [];
  let cur = "";
  for (let i = 0; i < buf.length && out.length < maxStrings; i++) {
    const c = buf[i];
    if (c >= 32 && c <= 126) cur += String.fromCharCode(c);
    else {
      if (cur.length >= minLen) out.push(cur);
      cur = "";
    }
  }
  if (cur.length >= minLen && out.length < maxStrings) out.push(cur);
  return { path: fp, count: out.length, strings: out };
}

function toolEntropy(args) {
  const fp = resolvePath(String(args.path || ""));
  const maxBytes = Math.max(1024, Math.min(8_000_000, Number(args.maxBytes) || 1_000_000));
  const fd = fs.openSync(fp, "r");
  const buf = Buffer.alloc(Math.min(maxBytes, fs.statSync(fp).size));
  const n = fs.readSync(fd, buf, 0, buf.length, 0);
  fs.closeSync(fd);
  const counts = new Array(256).fill(0);
  for (let i = 0; i < n; i++) counts[buf[i]]++;
  let entropy = 0;
  for (const c of counts) {
    if (!c) continue;
    const p = c / n;
    entropy -= p * Math.log2(p);
  }
  return { path: fp, bytesRead: n, shannonEntropy: Number(entropy.toFixed(4)) };
}

const handlers = {
  file_info: toolFileInfo,
  strings_sample: toolStrings,
  entropy_estimate: toolEntropy,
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
          serverInfo: { name: "neox-binary-triage", version: "0.1.0" },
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
      send({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], isError: false },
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
