/**
 * Permission manager for tools.
 * Enforcement happens here (and in each tool), not only in the UI.
 */

import type { ToolPermission, ToolRisk } from "./types";

export type PermissionProfileId =
  | "read-only"
  | "assisted"
  | "developer"
  | "lab"
  | "custom";

interface ProfileConfig {
  allowed: Set<ToolPermission>;
  /** Risks that require explicit user confirmation before execution */
  requireConfirm: Set<ToolRisk>;
  maxRiskWithoutConfirm: ToolRisk;
}

const RISK_ORDER: ToolRisk[] = ["low", "medium", "high", "critical"];

function riskAtMost(max: ToolRisk): Set<ToolRisk> {
  const idx = RISK_ORDER.indexOf(max);
  return new Set(RISK_ORDER.slice(0, idx + 1));
}

const PROFILES: Record<PermissionProfileId, ProfileConfig> = {
  "read-only": {
    allowed: new Set(["fs.read", "network.http", "git.read"]),
    requireConfirm: new Set(["medium", "high", "critical"]),
    maxRiskWithoutConfirm: "low",
  },
  assisted: {
    allowed: new Set([
      "fs.read",
      "fs.write",
      "network.http",
      "git.read",
      "git.write",
      "terminal.execute",
    ]),
    requireConfirm: new Set(["high", "critical"]),
    maxRiskWithoutConfirm: "medium",
  },
  developer: {
    allowed: new Set([
      "fs.read",
      "fs.write",
      "fs.delete",
      "network.http",
      "terminal.execute",
      "git.read",
      "git.write",
    ]),
    requireConfirm: new Set(["critical"]),
    maxRiskWithoutConfirm: "high",
  },
  lab: {
    allowed: new Set([
      "fs.read",
      "fs.write",
      "fs.delete",
      "network.http",
      "terminal.execute",
      "git.read",
      "git.write",
    ]),
    requireConfirm: new Set(["critical"]),
    maxRiskWithoutConfirm: "high",
  },
  custom: {
    // Starts restrictive; UI can expand later
    allowed: new Set(["fs.read", "network.http"]),
    requireConfirm: new Set(["medium", "high", "critical"]),
    maxRiskWithoutConfirm: "low",
  },
};

export function profileAllows(
  profile: string,
  permission: ToolPermission
): boolean {
  const p = PROFILES[profile as PermissionProfileId] ?? PROFILES["read-only"];
  return p.allowed.has(permission);
}

export function requiresConfirmation(
  profile: string,
  risk: ToolRisk
): boolean {
  const p = PROFILES[profile as PermissionProfileId] ?? PROFILES["read-only"];
  return p.requireConfirm.has(risk);
}

export function assertPermissions(
  profile: string,
  needed: ToolPermission[]
): { ok: true } | { ok: false; missing: ToolPermission[] } {
  const missing = needed.filter((perm) => !profileAllows(profile, perm));
  if (missing.length > 0) return { ok: false, missing };
  return { ok: true };
}

/**
 * Resolve and normalize a path under workspace / allowlist.
 * Blocks path traversal and absolute escapes.
 */
export function resolveSafePath(
  inputPath: string,
  workspaceRoot: string,
  allowedRoots: string[] = []
): { ok: true; path: string } | { ok: false; error: string } {
  // Reject null bytes
  if (inputPath.includes("\0")) {
    return { ok: false, error: "Invalid path: null byte" };
  }

  const roots = [workspaceRoot, ...allowedRoots].filter(Boolean);
  if (roots.length === 0) {
    return { ok: false, error: "No workspace root configured" };
  }

  // Browser / relative-only resolution helper
  const normalize = (base: string, rel: string): string => {
    const joined = rel.startsWith("/")
      ? rel
      : `${base.replace(/\/$/, "")}/${rel}`;
    const parts: string[] = [];
    for (const part of joined.split(/[/\\]+/)) {
      if (part === "" || part === ".") continue;
      if (part === "..") {
        if (parts.length === 0) return ""; // escaped above root
        parts.pop();
      } else {
        parts.push(part);
      }
    }
    // Preserve leading slash style from base
    const prefix = base.startsWith("/") ? "/" : "";
    return prefix + parts.join("/");
  };

  // Try each root
  for (const root of roots) {
    const resolved = inputPath.startsWith("/") && roots.some((r) => inputPath.startsWith(r))
      ? normalize("/", inputPath)
      : normalize(root, inputPath);

    if (!resolved) continue;

    // Must stay under this root
    const rootNorm = root.replace(/\/$/, "");
    if (
      resolved === rootNorm ||
      resolved.startsWith(rootNorm + "/") ||
      (!root.startsWith("/") && resolved.startsWith(rootNorm))
    ) {
      return { ok: true, path: resolved };
    }
  }

  return {
    ok: false,
    error: `Path "${inputPath}" is outside allowed workspace roots`,
  };
}

/** Block private / link-local / metadata IPs for SSRF protection */
export function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "::1" ||
    h === "0.0.0.0" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local")
  ) {
    return true;
  }

  // IPv4 private / link-local / metadata
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true; // link-local + cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  }

  // IPv6 unique-local / link-local
  if (h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) {
    return true;
  }

  return false;
}

export function assertSafeUrl(
  raw: string
): { ok: true; url: URL } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: `Invalid URL: ${raw}` };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, error: `Protocol not allowed: ${url.protocol}` };
  }

  if (isBlockedHost(url.hostname)) {
    return {
      ok: false,
      error: `Host blocked (private/localhost/metadata): ${url.hostname}`,
    };
  }

  return { ok: true, url };
}
