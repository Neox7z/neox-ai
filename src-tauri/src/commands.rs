//! Tauri IPC commands — bridge between frontend and native core.
//!
//! Secrets (API keys) go exclusively through the OS keyring.
//! All other persistent data goes through SQLite via the managed Database state.

use crate::db::{
    ConversationRow, Database, DbError, MemoryRow, MessageRow, ProviderRow, UsageRow,
};
use keyring::Entry;
use serde::{Deserialize, Serialize};
use tauri::State;

const SERVICE: &str = "ai.neox.app";

fn map_db_err(e: DbError) -> String {
    e.to_string()
}

// ---------- Health / utility ----------

#[tauri::command]
pub fn greet(name: &str) -> String {
    format!("Hello, {}! Welcome to Neox AI.", name)
}

#[tauri::command]
pub fn get_db_path(db: State<'_, Database>) -> String {
    db.path().display().to_string()
}

// ---------- Secrets (OS keyring — never SQLite) ----------

#[tauri::command]
pub fn store_secret(key: String, value: String) -> Result<(), String> {
    if key.is_empty() || value.is_empty() {
        return Err("key and value must not be empty".into());
    }
    let entry_key = format!("provider_key_{}", key);
    let entry = Entry::new(SERVICE, &entry_key).map_err(|e| e.to_string())?;
    entry.set_password(&value).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_secret(key: String) -> Result<Option<String>, String> {
    let entry_key = format!("provider_key_{}", key);
    let entry = Entry::new(SERVICE, &entry_key).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn delete_secret(key: String) -> Result<(), String> {
    let entry_key = format!("provider_key_{}", key);
    let entry = Entry::new(SERVICE, &entry_key).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn has_secret(key: String) -> Result<bool, String> {
    let entry_key = format!("provider_key_{}", key);
    let entry = Entry::new(SERVICE, &entry_key).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(_) => Ok(true),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}

// ---------- Conversations ----------

#[tauri::command]
pub fn list_conversations(
    db: State<'_, Database>,
    limit: Option<i64>,
) -> Result<Vec<ConversationRow>, String> {
    db.list_conversations(limit.unwrap_or(100))
        .map_err(map_db_err)
}

#[tauri::command]
pub fn get_conversation(
    db: State<'_, Database>,
    id: String,
) -> Result<Option<ConversationRow>, String> {
    db.get_conversation(&id).map_err(map_db_err)
}

#[tauri::command]
pub fn save_conversation(db: State<'_, Database>, conv: ConversationRow) -> Result<(), String> {
    db.upsert_conversation(&conv).map_err(map_db_err)
}

#[tauri::command]
pub fn delete_conversation(db: State<'_, Database>, id: String) -> Result<(), String> {
    db.delete_conversation(&id).map_err(map_db_err)
}

// ---------- Messages ----------

#[tauri::command]
pub fn list_messages(
    db: State<'_, Database>,
    conversation_id: String,
) -> Result<Vec<MessageRow>, String> {
    db.list_messages(&conversation_id).map_err(map_db_err)
}

#[tauri::command]
pub fn save_message(db: State<'_, Database>, message: MessageRow) -> Result<(), String> {
    db.insert_message(&message).map_err(map_db_err)
}

#[derive(Debug, Deserialize)]
pub struct SaveConversationPayload {
    pub conversation: ConversationRow,
    pub messages: Vec<MessageRow>,
}

#[tauri::command]
pub fn save_conversation_full(
    db: State<'_, Database>,
    payload: SaveConversationPayload,
) -> Result<(), String> {
    db.upsert_conversation(&payload.conversation)
        .map_err(map_db_err)?;
    for m in &payload.messages {
        let _ = db.insert_message(m);
    }
    Ok(())
}

// ---------- Providers (metadata only) ----------

#[tauri::command]
pub fn list_providers(db: State<'_, Database>) -> Result<Vec<ProviderRow>, String> {
    db.list_providers().map_err(map_db_err)
}

#[tauri::command]
pub fn save_provider(db: State<'_, Database>, provider: ProviderRow) -> Result<(), String> {
    db.upsert_provider(&provider).map_err(map_db_err)
}

#[tauri::command]
pub fn delete_provider(db: State<'_, Database>, id: String) -> Result<(), String> {
    let _ = delete_secret(id.clone());
    db.delete_provider(&id).map_err(map_db_err)
}

// ---------- Settings ----------

#[tauri::command]
pub fn get_setting(db: State<'_, Database>, key: String) -> Result<Option<String>, String> {
    db.get_setting(&key).map_err(map_db_err)
}

#[tauri::command]
pub fn set_setting(db: State<'_, Database>, key: String, value: String) -> Result<(), String> {
    db.set_setting(&key, &value).map_err(map_db_err)
}

// ---------- Usage ----------

#[tauri::command]
pub fn record_usage(db: State<'_, Database>, usage: UsageRow) -> Result<(), String> {
    db.insert_usage(&usage).map_err(map_db_err)
}

// ---------- Memory ----------

#[tauri::command]
pub fn list_memory(
    db: State<'_, Database>,
    mem_type: Option<String>,
    project_id: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<MemoryRow>, String> {
    db.list_memory(
        mem_type.as_deref(),
        project_id.as_deref(),
        limit.unwrap_or(50),
    )
    .map_err(map_db_err)
}

#[tauri::command]
pub fn save_memory(db: State<'_, Database>, entry: MemoryRow) -> Result<(), String> {
    db.upsert_memory(&entry).map_err(map_db_err)
}

#[tauri::command]
pub fn delete_memory(db: State<'_, Database>, id: String) -> Result<(), String> {
    db.delete_memory(&id).map_err(map_db_err)
}

// ---------- Provider connectivity test ----------

#[derive(Debug, Serialize)]
pub struct ConnectionTestResult {
    pub ok: bool,
    pub message: String,
    pub models: Option<Vec<String>>,
}

#[tauri::command]
pub async fn test_provider_connection(
    provider_id: String,
    provider_type: String,
    base_url: Option<String>,
) -> Result<ConnectionTestResult, String> {
    let api_key = match get_secret(provider_id.clone())? {
        Some(k) => k,
        None if provider_type == "ollama" => String::new(),
        None => {
            return Ok(ConnectionTestResult {
                ok: false,
                message: "No API key found in secure storage for this provider".into(),
                models: None,
            });
        }
    };

    match provider_type.as_str() {
        "ollama" => test_ollama(base_url.as_deref().unwrap_or("http://localhost:11434")).await,
        "openai" | "openrouter" | "groq" | "deepseek" | "custom" => {
            test_openai_compatible(&provider_type, base_url.as_deref(), &api_key).await
        }
        "anthropic" => test_anthropic(&api_key).await,
        other => Ok(ConnectionTestResult {
            ok: false,
            message: format!("Provider type '{}' does not have a connection test yet", other),
            models: None,
        }),
    }
}

async fn test_ollama(base: &str) -> Result<ConnectionTestResult, String> {
    let url = format!("{}/api/tags", base.trim_end_matches('/'));
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;
    match client.get(&url).send().await {
        Ok(res) if res.status().is_success() => {
            let body: serde_json::Value = res.json().await.unwrap_or_default();
            let models: Vec<String> = body
                .get("models")
                .and_then(|m| m.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|m| m.get("name").and_then(|n| n.as_str()).map(String::from))
                        .collect()
                })
                .unwrap_or_default();
            Ok(ConnectionTestResult {
                ok: true,
                message: format!("Ollama reachable — {} model(s)", models.len()),
                models: Some(models),
            })
        }
        Ok(res) => Ok(ConnectionTestResult {
            ok: false,
            message: format!("Ollama returned HTTP {}", res.status()),
            models: None,
        }),
        Err(e) => Ok(ConnectionTestResult {
            ok: false,
            message: format!("Cannot reach Ollama at {}: {}", base, e),
            models: None,
        }),
    }
}

async fn test_openai_compatible(
    provider_type: &str,
    base_url: Option<&str>,
    api_key: &str,
) -> Result<ConnectionTestResult, String> {
    let base = base_url.unwrap_or(match provider_type {
        "openrouter" => "https://openrouter.ai/api/v1",
        "groq" => "https://api.groq.com/openai/v1",
        "deepseek" => "https://api.deepseek.com",
        _ => "https://api.openai.com/v1",
    });
    let url = format!("{}/models", base.trim_end_matches('/'));
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .build()
        .map_err(|e| e.to_string())?;
    match client
        .get(&url)
        .header("Authorization", format!("Bearer {}", api_key))
        .send()
        .await
    {
        Ok(res) if res.status().is_success() => {
            let body: serde_json::Value = res.json().await.unwrap_or_default();
            let models: Vec<String> = body
                .get("data")
                .and_then(|d| d.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|m| m.get("id").and_then(|n| n.as_str()).map(String::from))
                        .take(30)
                        .collect()
                })
                .unwrap_or_default();
            Ok(ConnectionTestResult {
                ok: true,
                message: format!("Connected — {} model(s) visible", models.len()),
                models: Some(models),
            })
        }
        Ok(res) => {
            let status = res.status();
            let text = res.text().await.unwrap_or_default();
            Ok(ConnectionTestResult {
                ok: false,
                message: format!(
                    "HTTP {}: {}",
                    status,
                    text.chars().take(200).collect::<String>()
                ),
                models: None,
            })
        }
        Err(e) => Ok(ConnectionTestResult {
            ok: false,
            message: format!("Network error: {}", e),
            models: None,
        }),
    }
}

async fn test_anthropic(api_key: &str) -> Result<ConnectionTestResult, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;
    let body = serde_json::json!({
        "model": "claude-sonnet-4-20250514",
        "max_tokens": 1,
        "messages": [{"role": "user", "content": "ping"}]
    });
    match client
        .post("https://api.anthropic.com/v1/messages")
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .header("content-type", "application/json")
        .json(&body)
        .send()
        .await
    {
        Ok(res) if res.status().is_success() || res.status().as_u16() == 400 => {
            Ok(ConnectionTestResult {
                ok: true,
                message: "Anthropic API key accepted".into(),
                models: Some(vec![
                    "claude-sonnet-4-20250514".into(),
                    "claude-opus-4-20250514".into(),
                ]),
            })
        }
        Ok(res) => {
            let status = res.status();
            let text = res.text().await.unwrap_or_default();
            Ok(ConnectionTestResult {
                ok: false,
                message: format!(
                    "HTTP {}: {}",
                    status,
                    text.chars().take(200).collect::<String>()
                ),
                models: None,
            })
        }
        Err(e) => Ok(ConnectionTestResult {
            ok: false,
            message: format!("Network error: {}", e),
            models: None,
        }),
    }
}


// ---------- Terminal (native) ----------

use crate::terminal::{ProcessInfo, RunTerminalRequest, TerminalManager, TerminalResult};
use tauri::State as TauriState;

#[tauri::command]
pub async fn run_terminal(
    mgr: TauriState<'_, TerminalManager>,
    request: RunTerminalRequest,
) -> Result<TerminalResult, String> {
    Ok(mgr.run(request).await)
}

#[tauri::command]
pub async fn cancel_terminal(
    mgr: TauriState<'_, TerminalManager>,
    process_id: String,
) -> Result<bool, String> {
    mgr.cancel(&process_id).await
}

#[tauri::command]
pub async fn list_terminal_processes(
    mgr: TauriState<'_, TerminalManager>,
) -> Result<Vec<ProcessInfo>, String> {
    Ok(mgr.list_active().await)
}


// ---------- Agent executions & MCP ----------

use crate::db::{AgentExecutionRow, McpServerRow};

#[tauri::command]
pub fn save_agent_execution(db: State<'_, Database>, row: AgentExecutionRow) -> Result<(), String> {
    db.save_agent_execution(&row)
}

#[tauri::command]
pub fn list_agent_executions(db: State<'_, Database>, limit: Option<i64>) -> Result<Vec<AgentExecutionRow>, String> {
    db.list_agent_executions(limit.unwrap_or(50))
}

#[tauri::command]
pub fn get_agent_execution(db: State<'_, Database>, id: String) -> Result<Option<AgentExecutionRow>, String> {
    db.get_agent_execution(&id)
}

#[tauri::command]
pub fn save_mcp_server(db: State<'_, Database>, row: McpServerRow) -> Result<(), String> {
    db.save_mcp_server(&row)
}

#[tauri::command]
pub fn list_mcp_servers(db: State<'_, Database>) -> Result<Vec<McpServerRow>, String> {
    db.list_mcp_servers()
}

#[tauri::command]
pub fn delete_mcp_server(db: State<'_, Database>, id: String) -> Result<(), String> {
    db.delete_mcp_server(&id)
}


// ---------- MCP stdio ----------
use crate::mcp::{McpManager, McpStartRequest, McpSessionInfo};
use serde_json::Value;

#[tauri::command]
pub async fn mcp_start(
    mgr: State<'_, McpManager>,
    request: McpStartRequest,
) -> Result<McpSessionInfo, String> {
    mgr.start_and_initialize(request).await
}

#[tauri::command]
pub async fn mcp_stop(mgr: State<'_, McpManager>, server_id: String) -> Result<(), String> {
    mgr.stop(&server_id).await
}

#[tauri::command]
pub async fn mcp_list_sessions(mgr: State<'_, McpManager>) -> Result<Vec<String>, String> {
    Ok(mgr.list_sessions().await)
}

#[tauri::command]
pub async fn mcp_call_tool(
    mgr: State<'_, McpManager>,
    server_id: String,
    name: String,
    arguments: Value,
    timeout_ms: Option<u64>,
) -> Result<Value, String> {
    mgr.call_tool(&server_id, &name, arguments, timeout_ms.unwrap_or(30_000)).await
}
