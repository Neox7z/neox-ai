/**
 * Unit tests for Tool Engine (permissions, path safety, SSRF, registry).
 * Run: npx vitest run src/core/tools/tools.test.ts
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  assertSafeUrl,
  isBlockedHost,
  resolveSafePath,
  profileAllows,
  assertPermissions,
} from "./permissions";
import { executeTool, listTools } from "./registry";
import { __clearVirtualFs, __seedVirtualFile } from "./fileManager";

describe("permissions — SSRF", () => {
  it("blocks localhost and private IPs", () => {
    expect(isBlockedHost("localhost")).toBe(true);
    expect(isBlockedHost("127.0.0.1")).toBe(true);
    expect(isBlockedHost("10.0.0.1")).toBe(true);
    expect(isBlockedHost("192.168.1.1")).toBe(true);
    expect(isBlockedHost("169.254.169.254")).toBe(true);
    expect(isBlockedHost("172.16.0.1")).toBe(true);
    expect(isBlockedHost("example.com")).toBe(false);
    expect(isBlockedHost("api.openai.com")).toBe(false);
  });

  it("rejects dangerous URLs", () => {
    expect(assertSafeUrl("http://127.0.0.1/admin").ok).toBe(false);
    expect(assertSafeUrl("file:///etc/passwd").ok).toBe(false);
    expect(assertSafeUrl("https://example.com/api").ok).toBe(true);
  });
});

describe("permissions — path traversal", () => {
  it("blocks escape from workspace", () => {
    const r = resolveSafePath("../../etc/passwd", "/workspace");
    expect(r.ok).toBe(false);
  });

  it("allows paths under workspace", () => {
    const r = resolveSafePath("src/main.ts", "/workspace");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.path).toContain("src/main.ts");
  });
});

describe("permissions — profiles", () => {
  it("read-only cannot write or run terminal", () => {
    expect(profileAllows("read-only", "fs.read")).toBe(true);
    expect(profileAllows("read-only", "fs.write")).toBe(false);
    expect(profileAllows("read-only", "terminal.execute")).toBe(false);
  });

  it("developer can use terminal", () => {
    expect(profileAllows("developer", "terminal.execute")).toBe(true);
    expect(assertPermissions("developer", ["fs.write", "terminal.execute"]).ok).toBe(
      true
    );
  });
});

describe("file_manager — virtual FS", () => {
  beforeEach(() => {
    __clearVirtualFs();
  });

  it("writes and reads a file", async () => {
    const write = await executeTool({
      toolId: "file_manager",
      callId: "1",
      arguments: {
        action: "write",
        path: "hello.txt",
        content: "hola neox",
      },
      permissionProfile: "developer",
      workspaceRoot: "/workspace",
    });
    expect(write.success).toBe(true);

    const read = await executeTool({
      toolId: "file_manager",
      callId: "2",
      arguments: { action: "read", path: "hello.txt" },
      permissionProfile: "read-only",
      workspaceRoot: "/workspace",
    });
    expect(read.success).toBe(true);
    expect((read.output as any).content).toBe("hola neox");
  });

  it("denies write on read-only profile", async () => {
    const write = await executeTool({
      toolId: "file_manager",
      callId: "3",
      arguments: { action: "write", path: "x.txt", content: "nope" },
      permissionProfile: "read-only",
      workspaceRoot: "/workspace",
    });
    expect(write.success).toBe(false);
    expect(write.errorCode).toBe("permission_denied");
  });

  it("blocks path traversal", async () => {
    const r = await executeTool({
      toolId: "file_manager",
      callId: "4",
      arguments: { action: "read", path: "../../../etc/passwd" },
      permissionProfile: "developer",
      workspaceRoot: "/workspace",
    });
    expect(r.success).toBe(false);
    expect(r.errorCode).toBe("path_traversal");
  });
});

describe("http_client — SSRF", () => {
  it("blocks requests to localhost", async () => {
    const r = await executeTool({
      toolId: "http_client",
      callId: "5",
      arguments: { method: "GET", url: "http://127.0.0.1:8080/secret" },
      permissionProfile: "developer",
    });
    expect(r.success).toBe(false);
    expect(r.errorCode).toBe("ssrf_blocked");
  });
});

describe("registry", () => {
  it("lists built-in tools", () => {
    const tools = listTools({ enabledOnly: true });
    const ids = tools.map((t) => t.id);
    expect(ids).toContain("file_manager");
    expect(ids).toContain("http_client");
    expect(ids).toContain("terminal");
  });
});
