// ============================================================
// Neox AI — Core Type Definitions
// ============================================================

export type Platform = "windows" | "macos" | "linux" | "android" | "ios" | "unknown";

export type ProviderId =
  | "openai"
  | "anthropic"
  | "deepseek"
  | "google"
  | "openrouter"
  | "groq"
  | "ollama"
  | "custom";

export type ModelCapability =
  | "chat"
  | "vision"
  | "tools"
  | "reasoning"
  | "coding"
  | "streaming"
  | "json";

export type ExecutionMode =
  | "fast"
  | "balanced"
  | "reasoning"
  | "coding"
  | "research"
  | "multi-agent"
  | "local"
  | "custom";

export type PermissionProfile = "read-only" | "assisted" | "developer" | "lab" | "custom";

export type AgentStatus = "idle" | "thinking" | "planning" | "executing" | "waiting" | "error" | "completed" | "cancelled";

export type TaskStatus = "pending" | "running" | "paused" | "completed" | "failed" | "cancelled";

export type MessageRole = "user" | "assistant" | "system" | "tool" | "agent";

export interface ProviderConfig {
  id: string;
  providerId: ProviderId;
  name: string;
  enabled: boolean;
  apiKeyEncrypted?: string;
  baseUrl?: string;
  isDefault?: boolean;
  models: ModelInfo[];
  lastChecked?: string;
  status: "unknown" | "connected" | "error" | "disabled";
  errorMessage?: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  providerId: ProviderId;
  contextWindow?: number;
  maxOutputTokens?: number;
  capabilities: ModelCapability[];
  pricing?: {
    inputPer1M?: number;
    outputPer1M?: number;
  };
  isLocal?: boolean;
}

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  modelId?: string;
  providerId?: string;
  agentId?: string;
  toolCalls?: ToolCall[];
  toolResults?: ToolResult[];
  tokens?: { input: number; output: number };
  latencyMs?: number;
  createdAt: string;
  status?: "streaming" | "complete" | "error";
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  projectId?: string;
  modelId?: string;
  providerId?: string;
  mode: ExecutionMode;
  messages: Message[];
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  path?: string;
  createdAt: string;
  updatedAt: string;
  settings?: Record<string, unknown>;
}

export interface AgentDefinition {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  modelId?: string;
  providerId?: string;
  tools: string[];
  skills: string[];
  permissions: string[];
  maxConcurrency?: number;
  isBuiltin: boolean;
  status: AgentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AgentRun {
  id: string;
  agentId: string;
  conversationId?: string;
  taskId?: string;
  status: AgentStatus;
  input: string;
  output?: string;
  steps: AgentStep[];
  startedAt: string;
  finishedAt?: string;
  error?: string;
}

export interface AgentStep {
  id: string;
  type: "plan" | "tool" | "delegate" | "think" | "result";
  content: string;
  toolName?: string;
  agentId?: string;
  status: "pending" | "running" | "done" | "error";
  timestamp: string;
}

export interface ToolDefinition {
  id: string;
  name: string;
  description: string;
  version: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  permissions: string[];
  platforms: Platform[];
  enabled: boolean;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ToolResult {
  callId: string;
  success: boolean;
  output?: unknown;
  error?: string;
}

export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  version: string;
  category: string;
  content: string; // markdown or structured instructions
  tools: string[];
  dependencies?: string[];
  permissions: string[];
  enabled: boolean;
  isBuiltin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description?: string;
  steps: WorkflowStep[];
  triggers?: string[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowStep {
  id: string;
  type: "agent" | "tool" | "condition" | "parallel" | "wait";
  config: Record<string, unknown>;
  next?: string[];
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  agentId?: string;
  workflowId?: string;
  progress: number;
  logs: string[];
  result?: unknown;
  error?: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface MemoryEntry {
  id: string;
  type: "user" | "project" | "conversation" | "decision" | "note" | "preference";
  projectId?: string;
  conversationId?: string;
  key?: string;
  content: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  theme: "dark" | "light" | "system";
  language: string;
  defaultProviderId?: string;
  defaultModelId?: string;
  defaultMode: ExecutionMode;
  permissionProfile: PermissionProfile;
  autoSave: boolean;
  streamResponses: boolean;
  showTokenUsage: boolean;
  maxConcurrentAgents: number;
  workspacePath?: string;
  telemetry: boolean;
  /** User-editable instructions prepended/appended to the mode system prompt */
  customSystemPrompt?: string;
}

export interface UsageRecord {
  id: string;
  providerId: string;
  modelId: string;
  conversationId?: string;
  agentId?: string;
  inputTokens: number;
  outputTokens: number;
  costEstimate?: number;
  latencyMs?: number;
  timestamp: string;
}

export interface McpServerConfig {
  id: string;
  name: string;
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  enabled: boolean;
  status: "disconnected" | "connecting" | "connected" | "error";
  tools?: string[];
  resources?: string[];
}
