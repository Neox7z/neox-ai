//! MCP stdio bridge (JSON-RPC 2.0 over stdin/stdout).
//! Trust-first: only starts processes for servers marked trusted+enabled by the app.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::Mutex;

static REQ_ID: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpStartRequest {
    pub server_id: String,
    pub command: String,
    pub args: Option<Vec<String>>,
    pub env: Option<HashMap<String, String>>,
    pub trusted: bool,
    pub enabled: bool,
    pub cwd: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpToolInfo {
    pub name: String,
    pub description: Option<String>,
    pub input_schema: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpSessionInfo {
    pub server_id: String,
    pub status: String,
    pub tools: Vec<McpToolInfo>,
    pub error: Option<String>,
}

struct LiveSession {
    child: Child,
    stdin: ChildStdin,
    /// Lines from stdout shared buffer
    lines: Arc<Mutex<Vec<String>>>,
}

pub struct McpManager {
    sessions: Mutex<HashMap<String, LiveSession>>,
}

impl McpManager {
    pub fn new() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
        }
    }

    pub async fn stop(&self, server_id: &str) -> Result<(), String> {
        let mut map = self.sessions.lock().await;
        if let Some(mut s) = map.remove(server_id) {
            let _ = s.child.start_kill();
            let _ = s.child.wait().await;
        }
        Ok(())
    }

    pub async fn list_sessions(&self) -> Vec<String> {
        self.sessions.lock().await.keys().cloned().collect()
    }

    pub async fn start_and_initialize(
        &self,
        req: McpStartRequest,
    ) -> Result<McpSessionInfo, String> {
        if !req.trusted {
            return Err("Refusing to start untrusted MCP server".into());
        }
        if !req.enabled {
            return Err("Server is disabled".into());
        }
        if req.command.trim().is_empty() {
            return Err("command is required".into());
        }
        // Block dangerous commands
        let base = std::path::Path::new(&req.command)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or(&req.command)
            .to_lowercase();
        if matches!(
            base.as_str(),
            "rm" | "sudo" | "mkfs" | "dd" | "shutdown" | "reboot"
        ) {
            return Err(format!("Command '{}' is blocked", base));
        }

        // Stop existing
        let _ = self.stop(&req.server_id).await;

        let args = req.args.unwrap_or_default();
        let mut cmd = Command::new(&req.command);
        cmd.args(&args)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        cmd.env_clear();
        if let Ok(path) = std::env::var("PATH") {
            cmd.env("PATH", path);
        }
        cmd.env("HOME", std::env::var("HOME").unwrap_or_default());
        if let Some(env) = &req.env {
            for (k, v) in env {
                let ku = k.to_uppercase();
                if ku.contains("KEY") || ku.contains("TOKEN") || ku.contains("SECRET") || ku.contains("PASSWORD") {
                    // Allow explicitly provided env for MCP but never log values
                    cmd.env(k, v);
                } else {
                    cmd.env(k, v);
                }
            }
        }
        if let Some(cwd) = &req.cwd {
            cmd.current_dir(cwd);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn MCP server: {}", e))?;
        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| "No stdin on MCP process".to_string())?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| "No stdout on MCP process".to_string())?;

        let lines: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
        let lines_reader = lines.clone();
        tokio::spawn(async move {
            let mut reader = BufReader::new(stdout).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                let mut buf = lines_reader.lock().await;
                buf.push(line);
                if buf.len() > 500 {
                    let drain_len = buf.len() - 400;
                    buf.drain(0..drain_len);
                }
            }
        });

        {
            let mut map = self.sessions.lock().await;
            map.insert(
                req.server_id.clone(),
                LiveSession {
                    child,
                    stdin,
                    lines: lines.clone(),
                },
            );
        }

        // initialize
        let init = self
            .rpc(
                &req.server_id,
                "initialize",
                json!({
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": { "name": "neox-ai", "version": "0.1.5" }
                }),
                15_000,
            )
            .await;

        if let Err(e) = init {
            let _ = self.stop(&req.server_id).await;
            return Ok(McpSessionInfo {
                server_id: req.server_id,
                status: "error".into(),
                tools: vec![],
                error: Some(e),
            });
        }

        // notifications/initialized (best-effort, no id)
        let _ = self
            .notify(&req.server_id, "notifications/initialized", json!({}))
            .await;

        // tools/list
        let tools = match self
            .rpc(&req.server_id, "tools/list", json!({}), 15_000)
            .await
        {
            Ok(val) => parse_tools(val),
            Err(e) => {
                return Ok(McpSessionInfo {
                    server_id: req.server_id,
                    status: "connected".into(),
                    tools: vec![],
                    error: Some(format!("tools/list failed: {}", e)),
                });
            }
        };

        Ok(McpSessionInfo {
            server_id: req.server_id,
            status: "connected".into(),
            tools,
            error: None,
        })
    }

    pub async fn call_tool(
        &self,
        server_id: &str,
        name: &str,
        arguments: Value,
        timeout_ms: u64,
    ) -> Result<Value, String> {
        self.rpc(
            server_id,
            "tools/call",
            json!({ "name": name, "arguments": arguments }),
            timeout_ms,
        )
        .await
    }

    async fn notify(
        &self,
        server_id: &str,
        method: &str,
        params: Value,
    ) -> Result<(), String> {
        let msg = json!({
            "jsonrpc": "2.0",
            "method": method,
            "params": params,
        });
        self.write_line(server_id, &msg.to_string()).await
    }

    async fn rpc(
        &self,
        server_id: &str,
        method: &str,
        params: Value,
        timeout_ms: u64,
    ) -> Result<Value, String> {
        let id = REQ_ID.fetch_add(1, Ordering::SeqCst);
        let msg = json!({
            "jsonrpc": "2.0",
            "id": id,
            "method": method,
            "params": params,
        });
        self.write_line(server_id, &msg.to_string()).await?;

        let deadline = tokio::time::Instant::now() + Duration::from_millis(timeout_ms);
        loop {
            if tokio::time::Instant::now() > deadline {
                return Err(format!("MCP RPC timeout on {}", method));
            }
            {
                let map = self.sessions.lock().await;
                let session = map
                    .get(server_id)
                    .ok_or_else(|| "MCP session not found".to_string())?;
                let buf = session.lines.lock().await;
                for line in buf.iter().rev() {
                    if let Ok(v) = serde_json::from_str::<Value>(line) {
                        if v.get("id").and_then(|x| x.as_u64()) == Some(id)
                            || v.get("id").and_then(|x| x.as_i64()) == Some(id as i64)
                        {
                            if let Some(err) = v.get("error") {
                                return Err(err.to_string());
                            }
                            return Ok(v.get("result").cloned().unwrap_or(Value::Null));
                        }
                    }
                }
            }
            tokio::time::sleep(Duration::from_millis(40)).await;
        }
    }

    async fn write_line(&self, server_id: &str, line: &str) -> Result<(), String> {
        let mut map = self.sessions.lock().await;
        let session = map
            .get_mut(server_id)
            .ok_or_else(|| "MCP session not found".to_string())?;
        session
            .stdin
            .write_all(line.as_bytes())
            .await
            .map_err(|e| e.to_string())?;
        session
            .stdin
            .write_all(b"\n")
            .await
            .map_err(|e| e.to_string())?;
        session.stdin.flush().await.map_err(|e| e.to_string())?;
        Ok(())
    }
}

fn parse_tools(val: Value) -> Vec<McpToolInfo> {
    let arr = val
        .get("tools")
        .and_then(|t| t.as_array())
        .cloned()
        .unwrap_or_default();
    arr.into_iter()
        .filter_map(|t| {
            let name = t.get("name")?.as_str()?.to_string();
            Some(McpToolInfo {
                name,
                description: t
                    .get("description")
                    .and_then(|d| d.as_str())
                    .map(|s| s.to_string()),
                input_schema: t.get("inputSchema").cloned(),
            })
        })
        .collect()
}
