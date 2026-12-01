export type McpTransport = "stdio" | "sse" | "streamable-http";

export type McpServerStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error"
  | "disabled";

export interface McpToolSchema {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpServerConfig {
  id: string;
  name: string;
  description?: string;
  transport: McpTransport;
  /** stdio command or SSE/HTTP URL */
  commandOrUrl?: string;
  env?: Record<string, string>;
  enabled: boolean;
  /** User explicitly trusted this server */
  trusted: boolean;
  status: McpServerStatus;
  tools: McpToolSchema[];
  createdAt: string;
  updatedAt: string;
  lastError?: string;
}
