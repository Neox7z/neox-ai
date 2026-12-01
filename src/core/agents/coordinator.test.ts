/**
 * Logic tests for multi-agent helpers (no live model).
 * Run with: npx tsx or vitest when available.
 */

import { describe, it, expect } from "vitest";

// Re-implement heuristics under test (exported patterns from coordinator)
function looksSimple(input: string): boolean {
  const t = input.trim();
  if (t.length < 80) return true;
  const complexHints =
    /\b(analiza|analyze|refactor|audita|audit|arregla|fix|implementa|implement|proyecto|project|multi|varios|architecture|seguridad|security)\b/i;
  return !complexHints.test(t);
}

function parsePlanJson(content: string): { strategy: string; subtasks: any[] } | null {
  const fence = content.match(/```json\s*([\s\S]*?)```/i);
  const raw = fence ? fence[1] : content;
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start < 0 || end < 0) return null;
    const obj = JSON.parse(raw.slice(start, end + 1));
    if (!obj || !Array.isArray(obj.subtasks)) return null;
    return obj;
  } catch {
    return null;
  }
}

describe("looksSimple", () => {
  it("treats short prompts as simple", () => {
    expect(looksSimple("hello")).toBe(true);
  });
  it("detects complex analyze requests", () => {
    expect(
      looksSimple(
        "Please analyze the full project architecture and propose a security audit plan for production"
      )
    ).toBe(false);
  });
});

describe("parsePlanJson", () => {
  it("parses fenced json plan", () => {
    const content = 'Here:\n```json\n{"strategy":"parallel","subtasks":[{"title":"A"}]}\n```';
    const p = parsePlanJson(content);
    expect(p?.strategy).toBe("parallel");
    expect(p?.subtasks.length).toBe(1);
  });
  it("returns null on garbage", () => {
    expect(parsePlanJson("no plan here")).toBeNull();
  });
});

describe("dependency ordering", () => {
  it("respects dependsOn", () => {
    const subtasks = [
      { id: "a", dependsOn: [] as string[], status: "completed" },
      { id: "b", dependsOn: ["a"], status: "pending" },
      { id: "c", dependsOn: ["b"], status: "pending" },
    ];
    const completed = new Set(["a"]);
    const ready = subtasks.filter(
      (s) =>
        s.status === "pending" &&
        s.dependsOn.every((d) => completed.has(d))
    );
    expect(ready.map((r) => r.id)).toEqual(["b"]);
  });
});
