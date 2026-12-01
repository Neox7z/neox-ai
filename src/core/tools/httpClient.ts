/**
 * HTTP Client tool — outbound requests with SSRF protections.
 */

import type { ToolExecutor, ToolCallRequest, ToolCallResult } from "./types";
import { assertSafeUrl } from "./permissions";

const MAX_BODY_CHARS = 200_000;
const DEFAULT_TIMEOUT_MS = 20_000;

export const httpClientTool: ToolExecutor = {
  definition: {
    id: "http_client",
    name: "HTTP Client",
    description:
      "Make HTTP requests (GET, POST, PUT, PATCH, DELETE) to public URLs. Private/localhost/metadata addresses are blocked.",
    version: "1.0.0",
    permissions: ["network.http"],
    risk: "medium",
    enabled: true,
    platforms: ["desktop", "mobile", "browser"],
    parameters: {
      method: {
        type: "string",
        description: "HTTP method",
        required: true,
        enum: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"],
      },
      url: {
        type: "string",
        description: "Full URL (https preferred)",
        required: true,
      },
      headers: {
        type: "object",
        description: "Optional request headers as key-value object",
        required: false,
      },
      body: {
        type: "string",
        description: "Request body (string or JSON string)",
        required: false,
      },
      timeout_ms: {
        type: "number",
        description: "Timeout in milliseconds (default 20000)",
        required: false,
      },
    },
  },

  async execute(req: ToolCallRequest): Promise<ToolCallResult> {
    const callId = req.callId;
    const toolId = "http_client";
    const method = String(req.arguments.method || "GET").toUpperCase();
    const urlRaw = String(req.arguments.url || "");
    const timeoutMs = Number(req.arguments.timeout_ms) || DEFAULT_TIMEOUT_MS;

    const allowed = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"];
    if (!allowed.includes(method)) {
      return {
        callId,
        toolId,
        success: false,
        error: `Method not allowed: ${method}`,
        errorCode: "validation_error",
        durationMs: 0,
        summary: `HTTP method ${method} not allowed`,
      };
    }

    const safe = assertSafeUrl(urlRaw);
    if (!safe.ok) {
      return {
        callId,
        toolId,
        success: false,
        error: safe.error,
        errorCode: "ssrf_blocked",
        durationMs: 0,
        summary: `SSRF protection: ${safe.error}`,
      };
    }

    const headers: Record<string, string> = {};
    if (req.arguments.headers && typeof req.arguments.headers === "object") {
      for (const [k, v] of Object.entries(
        req.arguments.headers as Record<string, unknown>
      )) {
        // Block hop-by-hop / dangerous headers
        const lk = k.toLowerCase();
        if (
          ["host", "content-length", "transfer-encoding", "connection"].includes(
            lk
          )
        ) {
          continue;
        }
        headers[k] = String(v);
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const init: RequestInit = {
        method,
        headers,
        signal: controller.signal,
      };
      if (
        req.arguments.body !== undefined &&
        method !== "GET" &&
        method !== "HEAD"
      ) {
        init.body = String(req.arguments.body);
        if (!headers["Content-Type"] && !headers["content-type"]) {
          headers["Content-Type"] = "application/json";
          init.headers = headers;
        }
      }

      const res = await fetch(safe.url.toString(), init);
      const text = await res.text();
      const body =
        text.length > MAX_BODY_CHARS
          ? text.slice(0, MAX_BODY_CHARS) + "\n…[truncated]"
          : text;

      let parsed: unknown = body;
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        try {
          parsed = JSON.parse(body);
        } catch {
          /* keep text */
        }
      }

      const responseHeaders: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        responseHeaders[k] = v;
      });

      return {
        callId,
        toolId,
        success: res.ok,
        output: {
          status: res.status,
          statusText: res.statusText,
          headers: responseHeaders,
          body: parsed,
        },
        error: res.ok ? undefined : `HTTP ${res.status} ${res.statusText}`,
        errorCode: res.ok ? undefined : "internal_error",
        durationMs: 0,
        summary: `HTTP ${method} ${safe.url.hostname} → ${res.status}`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAbort = msg.toLowerCase().includes("abort");
      return {
        callId,
        toolId,
        success: false,
        error: msg,
        errorCode: isAbort ? "timeout" : "internal_error",
        durationMs: 0,
        summary: isAbort
          ? `HTTP request timed out after ${timeoutMs}ms`
          : `HTTP error: ${msg}`,
      };
    } finally {
      clearTimeout(timer);
    }
  },
};
