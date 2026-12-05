//! Neox AI — SQLite persistence layer
//!
//! All local data (conversations, messages, providers metadata, agents,
//! skills, tasks, memory, usage) lives here. API keys are NEVER stored
//! in SQLite; they go through the OS keyring via `commands::store_secret`.

use rusqlite::{params, Connection, OptionalExtension, Result as SqlResult};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum DbError {
    #[error("sqlite: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("json: {0}")]
    Json(#[from] serde_json::Error),
    #[error("not initialized")]
    NotInitialized,
    #[error("{0}")]
    Other(String),
}

pub type DbResult<T> = Result<T, DbError>;

/// Thread-safe connection holder. Opened once at app startup.
pub struct Database {
    conn: Mutex<Connection>,
    path: PathBuf,
}

impl Database {
    pub fn open(path: &Path) -> DbResult<Self> {
        let conn = Connection::open(path)?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             PRAGMA busy_timeout = 5000;",
        )?;
        let db = Self {
            conn: Mutex::new(conn),
            path: path.to_path_buf(),
        };
        db.migrate()?;
        Ok(db)
    }

    /// Isolated in-memory DB for unit tests (avoids SQLITE_BUSY on parallel runners).
    #[cfg(test)]
    pub fn open_in_memory() -> DbResult<Self> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA busy_timeout = 5000;",
        )?;
        let db = Self {
            conn: Mutex::new(conn),
            path: PathBuf::from(":memory:"),
        };
        db.migrate()?;
        Ok(db)
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    fn migrate(&self) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS schema_version (
                version INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                project_id TEXT,
                model_id TEXT,
                provider_id TEXT,
                mode TEXT NOT NULL DEFAULT 'balanced',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                archived INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                model_id TEXT,
                provider_id TEXT,
                agent_id TEXT,
                tokens_input INTEGER,
                tokens_output INTEGER,
                latency_ms INTEGER,
                status TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT,
                path TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS providers (
                id TEXT PRIMARY KEY,
                provider_id TEXT NOT NULL,
                name TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                base_url TEXT,
                is_default INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'unknown',
                models_json TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS agents (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT,
                system_prompt TEXT,
                model_id TEXT,
                tools_json TEXT,
                skills_json TEXT,
                is_builtin INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS skills (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT,
                version TEXT,
                category TEXT,
                content TEXT,
                tools_json TEXT,
                is_builtin INTEGER NOT NULL DEFAULT 0,
                enabled INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                status TEXT NOT NULL,
                agent_id TEXT,
                progress REAL NOT NULL DEFAULT 0,
                result_json TEXT,
                error TEXT,
                created_at TEXT NOT NULL,
                started_at TEXT,
                finished_at TEXT
            );

            CREATE TABLE IF NOT EXISTS memory (
                id TEXT PRIMARY KEY,
                type TEXT NOT NULL,
                project_id TEXT,
                conversation_id TEXT,
                key TEXT,
                content TEXT NOT NULL,
                metadata_json TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

CREATE TABLE IF NOT EXISTS agent_executions (
  id TEXT PRIMARY KEY,
  conversation_id TEXT,
  title TEXT NOT NULL,
  input TEXT NOT NULL,
  status TEXT NOT NULL,
  plan TEXT,
  final_report TEXT,
  error TEXT,
  coordinator_agent_id TEXT,
  subtasks_json TEXT,
  events_json TEXT,
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS mcp_servers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  transport TEXT NOT NULL,
  command_or_url TEXT,
  env_json TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  trusted INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'disconnected',
  tools_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);


            CREATE TABLE IF NOT EXISTS usage (
                id TEXT PRIMARY KEY,
                provider_id TEXT,
                model_id TEXT,
                conversation_id TEXT,
                agent_id TEXT,
                input_tokens INTEGER,
                output_tokens INTEGER,
                cost_estimate REAL,
                latency_ms INTEGER,
                timestamp TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
            CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at);
            CREATE INDEX IF NOT EXISTS idx_memory_project ON memory(project_id);
            CREATE INDEX IF NOT EXISTS idx_memory_type ON memory(type);
            CREATE INDEX IF NOT EXISTS idx_usage_timestamp ON usage(timestamp);
            CREATE INDEX IF NOT EXISTS idx_conversations_updated ON conversations(updated_at DESC);
            "#,
        )?;

        // Ensure schema_version row exists
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM schema_version",
            [],
            |r| r.get(0),
        )?;
        if count == 0 {
            conn.execute("INSERT INTO schema_version (version) VALUES (1)", [])?;
        }

        Ok(())
    }

    // ---------- Conversations ----------

    pub fn list_conversations(&self, limit: i64) -> DbResult<Vec<ConversationRow>> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        let mut stmt = conn.prepare(
            "SELECT id, title, project_id, model_id, provider_id, mode, created_at, updated_at, archived
             FROM conversations
             WHERE archived = 0
             ORDER BY updated_at DESC
             LIMIT ?1",
        )?;
        let rows = stmt
            .query_map(params![limit], |r| {
                Ok(ConversationRow {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    project_id: r.get(2)?,
                    model_id: r.get(3)?,
                    provider_id: r.get(4)?,
                    mode: r.get(5)?,
                    created_at: r.get(6)?,
                    updated_at: r.get(7)?,
                    archived: r.get::<_, i32>(8)? != 0,
                })
            })?
            .collect::<SqlResult<Vec<_>>>()?;
        Ok(rows)
    }

    pub fn get_conversation(&self, id: &str) -> DbResult<Option<ConversationRow>> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        let row = conn
            .query_row(
                "SELECT id, title, project_id, model_id, provider_id, mode, created_at, updated_at, archived
                 FROM conversations WHERE id = ?1",
                params![id],
                |r| {
                    Ok(ConversationRow {
                        id: r.get(0)?,
                        title: r.get(1)?,
                        project_id: r.get(2)?,
                        model_id: r.get(3)?,
                        provider_id: r.get(4)?,
                        mode: r.get(5)?,
                        created_at: r.get(6)?,
                        updated_at: r.get(7)?,
                        archived: r.get::<_, i32>(8)? != 0,
                    })
                },
            )
            .optional()?;
        Ok(row)
    }

    pub fn upsert_conversation(&self, c: &ConversationRow) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        conn.execute(
            "INSERT INTO conversations (id, title, project_id, model_id, provider_id, mode, created_at, updated_at, archived)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET
               title = excluded.title,
               project_id = excluded.project_id,
               model_id = excluded.model_id,
               provider_id = excluded.provider_id,
               mode = excluded.mode,
               updated_at = excluded.updated_at,
               archived = excluded.archived",
            params![
                c.id,
                c.title,
                c.project_id,
                c.model_id,
                c.provider_id,
                c.mode,
                c.created_at,
                c.updated_at,
                if c.archived { 1 } else { 0 },
            ],
        )?;
        Ok(())
    }

    pub fn delete_conversation(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        // messages cascade via FK
        conn.execute("DELETE FROM conversations WHERE id = ?1", params![id])?;
        Ok(())
    }

    // ---------- Messages ----------

    pub fn list_messages(&self, conversation_id: &str) -> DbResult<Vec<MessageRow>> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        let mut stmt = conn.prepare(
            "SELECT id, conversation_id, role, content, model_id, provider_id, agent_id,
                    tokens_input, tokens_output, latency_ms, status, created_at
             FROM messages
             WHERE conversation_id = ?1
             ORDER BY created_at ASC",
        )?;
        let rows = stmt
            .query_map(params![conversation_id], |r| {
                Ok(MessageRow {
                    id: r.get(0)?,
                    conversation_id: r.get(1)?,
                    role: r.get(2)?,
                    content: r.get(3)?,
                    model_id: r.get(4)?,
                    provider_id: r.get(5)?,
                    agent_id: r.get(6)?,
                    tokens_input: r.get(7)?,
                    tokens_output: r.get(8)?,
                    latency_ms: r.get(9)?,
                    status: r.get(10)?,
                    created_at: r.get(11)?,
                })
            })?
            .collect::<SqlResult<Vec<_>>>()?;
        Ok(rows)
    }

    pub fn insert_message(&self, m: &MessageRow) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        conn.execute(
            "INSERT INTO messages (
                id, conversation_id, role, content, model_id, provider_id, agent_id,
                tokens_input, tokens_output, latency_ms, status, created_at
             ) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
            params![
                m.id,
                m.conversation_id,
                m.role,
                m.content,
                m.model_id,
                m.provider_id,
                m.agent_id,
                m.tokens_input,
                m.tokens_output,
                m.latency_ms,
                m.status,
                m.created_at,
            ],
        )?;
        // Bump conversation updated_at
        conn.execute(
            "UPDATE conversations SET updated_at = ?1 WHERE id = ?2",
            params![m.created_at, m.conversation_id],
        )?;
        Ok(())
    }

    /// Atomically upsert conversation + all messages. Any failure rolls back the whole unit.
    pub fn save_conversation_full(
        &self,
        conversation: &ConversationRow,
        messages: &[MessageRow],
    ) -> DbResult<()> {
        let mut conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        let tx = conn.unchecked_transaction()?;

        tx.execute(
            "INSERT INTO conversations (id, title, project_id, model_id, provider_id, mode, created_at, updated_at, archived)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET
               title = excluded.title,
               project_id = excluded.project_id,
               model_id = excluded.model_id,
               provider_id = excluded.provider_id,
               mode = excluded.mode,
               updated_at = excluded.updated_at,
               archived = excluded.archived",
            params![
                conversation.id,
                conversation.title,
                conversation.project_id,
                conversation.model_id,
                conversation.provider_id,
                conversation.mode,
                conversation.created_at,
                conversation.updated_at,
                if conversation.archived { 1 } else { 0 },
            ],
        )?;

        for m in messages {
            tx.execute(
                "INSERT INTO messages (
                    id, conversation_id, role, content, model_id, provider_id, agent_id,
                    tokens_input, tokens_output, latency_ms, status, created_at
                 ) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
                 ON CONFLICT(id) DO UPDATE SET
                   conversation_id = excluded.conversation_id,
                   role = excluded.role,
                   content = excluded.content,
                   model_id = excluded.model_id,
                   provider_id = excluded.provider_id,
                   agent_id = excluded.agent_id,
                   tokens_input = excluded.tokens_input,
                   tokens_output = excluded.tokens_output,
                   latency_ms = excluded.latency_ms,
                   status = excluded.status,
                   created_at = excluded.created_at",
                params![
                    m.id,
                    m.conversation_id,
                    m.role,
                    m.content,
                    m.model_id,
                    m.provider_id,
                    m.agent_id,
                    m.tokens_input,
                    m.tokens_output,
                    m.latency_ms,
                    m.status,
                    m.created_at,
                ],
            )?;
        }

        tx.commit()?;
        Ok(())
    }

    // ---------- Providers (metadata only — no API keys) ----------

    pub fn list_providers(&self) -> DbResult<Vec<ProviderRow>> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        let mut stmt = conn.prepare(
            "SELECT id, provider_id, name, enabled, base_url, is_default, status, models_json, created_at
             FROM providers ORDER BY created_at ASC",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(ProviderRow {
                    id: r.get(0)?,
                    provider_id: r.get(1)?,
                    name: r.get(2)?,
                    enabled: r.get::<_, i32>(3)? != 0,
                    base_url: r.get(4)?,
                    is_default: r.get::<_, i32>(5)? != 0,
                    status: r.get(6)?,
                    models_json: r.get(7)?,
                    created_at: r.get(8)?,
                })
            })?
            .collect::<SqlResult<Vec<_>>>()?;
        Ok(rows)
    }

    pub fn upsert_provider(&self, p: &ProviderRow) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        conn.execute(
            "INSERT INTO providers (id, provider_id, name, enabled, base_url, is_default, status, models_json, created_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               enabled = excluded.enabled,
               base_url = excluded.base_url,
               is_default = excluded.is_default,
               status = excluded.status,
               models_json = excluded.models_json",
            params![
                p.id,
                p.provider_id,
                p.name,
                if p.enabled { 1 } else { 0 },
                p.base_url,
                if p.is_default { 1 } else { 0 },
                p.status,
                p.models_json,
                p.created_at,
            ],
        )?;
        Ok(())
    }

    pub fn delete_provider(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        conn.execute("DELETE FROM providers WHERE id = ?1", params![id])?;
        Ok(())
    }

    // ---------- Settings ----------

    pub fn get_setting(&self, key: &str) -> DbResult<Option<String>> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        let val = conn
            .query_row(
                "SELECT value FROM settings WHERE key = ?1",
                params![key],
                |r| r.get(0),
            )
            .optional()?;
        Ok(val)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )?;
        Ok(())
    }

    // ---------- Usage ----------

    pub fn insert_usage(&self, u: &UsageRow) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        conn.execute(
            "INSERT INTO usage (id, provider_id, model_id, conversation_id, agent_id,
                                input_tokens, output_tokens, cost_estimate, latency_ms, timestamp)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            params![
                u.id,
                u.provider_id,
                u.model_id,
                u.conversation_id,
                u.agent_id,
                u.input_tokens,
                u.output_tokens,
                u.cost_estimate,
                u.latency_ms,
                u.timestamp,
            ],
        )?;
        Ok(())
    }

    // ---------- Memory ----------

    pub fn list_memory(
        &self,
        mem_type: Option<&str>,
        project_id: Option<&str>,
        limit: i64,
    ) -> DbResult<Vec<MemoryRow>> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        let mut sql = String::from(
            "SELECT id, type, project_id, conversation_id, key, content, metadata_json, created_at, updated_at
             FROM memory WHERE 1=1",
        );
        if mem_type.is_some() {
            sql.push_str(" AND type = ?1");
        }
        if project_id.is_some() {
            sql.push_str(if mem_type.is_some() {
                " AND project_id = ?2"
            } else {
                " AND project_id = ?1"
            });
        }
        sql.push_str(" ORDER BY updated_at DESC LIMIT ?");

        // Simpler approach: filter in Rust for clarity
        let mut stmt = conn.prepare(
            "SELECT id, type, project_id, conversation_id, key, content, metadata_json, created_at, updated_at
             FROM memory ORDER BY updated_at DESC LIMIT ?1",
        )?;
        let all: Vec<MemoryRow> = stmt
            .query_map(params![limit * 2], |r| {
                Ok(MemoryRow {
                    id: r.get(0)?,
                    type_: r.get(1)?,
                    project_id: r.get(2)?,
                    conversation_id: r.get(3)?,
                    key: r.get(4)?,
                    content: r.get(5)?,
                    metadata_json: r.get(6)?,
                    created_at: r.get(7)?,
                    updated_at: r.get(8)?,
                })
            })?
            .collect::<SqlResult<Vec<_>>>()?;

        let filtered: Vec<_> = all
            .into_iter()
            .filter(|m| {
                if let Some(t) = mem_type {
                    if m.type_ != t {
                        return false;
                    }
                }
                if let Some(pid) = project_id {
                    if m.project_id.as_deref() != Some(pid) {
                        return false;
                    }
                }
                true
            })
            .take(limit as usize)
            .collect();
        Ok(filtered)
    }

    pub fn upsert_memory(&self, m: &MemoryRow) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        conn.execute(
            "INSERT INTO memory (id, type, project_id, conversation_id, key, content, metadata_json, created_at, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)
             ON CONFLICT(id) DO UPDATE SET
               content = excluded.content,
               metadata_json = excluded.metadata_json,
               updated_at = excluded.updated_at",
            params![
                m.id,
                m.type_,
                m.project_id,
                m.conversation_id,
                m.key,
                m.content,
                m.metadata_json,
                m.created_at,
                m.updated_at,
            ],
        )?;
        Ok(())
    }

    pub fn delete_memory(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|e| DbError::Other(e.to_string()))?;
        conn.execute("DELETE FROM memory WHERE id = ?1", params![id])?;
        Ok(())
    }
}

// ---------- Row types (serde for IPC) ----------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationRow {
    pub id: String,
    pub title: String,
    pub project_id: Option<String>,
    pub model_id: Option<String>,
    pub provider_id: Option<String>,
    pub mode: String,
    pub created_at: String,
    pub updated_at: String,
    pub archived: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageRow {
    pub id: String,
    pub conversation_id: String,
    pub role: String,
    pub content: String,
    pub model_id: Option<String>,
    pub provider_id: Option<String>,
    pub agent_id: Option<String>,
    pub tokens_input: Option<i64>,
    pub tokens_output: Option<i64>,
    pub latency_ms: Option<i64>,
    pub status: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderRow {
    pub id: String,
    pub provider_id: String,
    pub name: String,
    pub enabled: bool,
    pub base_url: Option<String>,
    pub is_default: bool,
    pub status: String,
    pub models_json: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsageRow {
    pub id: String,
    pub provider_id: Option<String>,
    pub model_id: Option<String>,
    pub conversation_id: Option<String>,
    pub agent_id: Option<String>,
    pub input_tokens: Option<i64>,
    pub output_tokens: Option<i64>,
    pub cost_estimate: Option<f64>,
    pub latency_ms: Option<i64>,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryRow {
    pub id: String,
    #[serde(rename = "type")]
    pub type_: String,
    pub project_id: Option<String>,
    pub conversation_id: Option<String>,
    pub key: Option<String>,
    pub content: String,
    pub metadata_json: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}



// ---------- Agent executions ----------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentExecutionRow {
    pub id: String,
    pub conversation_id: Option<String>,
    pub title: String,
    pub input: String,
    pub status: String,
    pub plan: Option<String>,
    pub final_report: Option<String>,
    pub error: Option<String>,
    pub coordinator_agent_id: Option<String>,
    pub subtasks_json: Option<String>,
    pub events_json: Option<String>,
    pub created_at: String,
    pub started_at: Option<String>,
    pub finished_at: Option<String>,
}

impl Database {
    pub fn save_agent_execution(&self, row: &AgentExecutionRow) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO agent_executions (id, conversation_id, title, input, status, plan, final_report, error, coordinator_agent_id, subtasks_json, events_json, created_at, started_at, finished_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)
             ON CONFLICT(id) DO UPDATE SET
               status=excluded.status,
               plan=excluded.plan,
               final_report=excluded.final_report,
               error=excluded.error,
               subtasks_json=excluded.subtasks_json,
               events_json=excluded.events_json,
               started_at=excluded.started_at,
               finished_at=excluded.finished_at",
            rusqlite::params![
                row.id,
                row.conversation_id,
                row.title,
                row.input,
                row.status,
                row.plan,
                row.final_report,
                row.error,
                row.coordinator_agent_id,
                row.subtasks_json,
                row.events_json,
                row.created_at,
                row.started_at,
                row.finished_at,
            ],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_agent_executions(&self, limit: i64) -> Result<Vec<AgentExecutionRow>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn.prepare(
            "SELECT id, conversation_id, title, input, status, plan, final_report, error, coordinator_agent_id, subtasks_json, events_json, created_at, started_at, finished_at
             FROM agent_executions ORDER BY created_at DESC LIMIT ?1"
        ).map_err(|e| e.to_string())?;
        let rows = stmt.query_map([limit], |r| {
            Ok(AgentExecutionRow {
                id: r.get(0)?,
                conversation_id: r.get(1)?,
                title: r.get(2)?,
                input: r.get(3)?,
                status: r.get(4)?,
                plan: r.get(5)?,
                final_report: r.get(6)?,
                error: r.get(7)?,
                coordinator_agent_id: r.get(8)?,
                subtasks_json: r.get(9)?,
                events_json: r.get(10)?,
                created_at: r.get(11)?,
                started_at: r.get(12)?,
                finished_at: r.get(13)?,
            })
        }).map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(|e| e.to_string())?);
        }
        Ok(out)
    }

    pub fn get_agent_execution(&self, id: &str) -> Result<Option<AgentExecutionRow>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn.prepare(
            "SELECT id, conversation_id, title, input, status, plan, final_report, error, coordinator_agent_id, subtasks_json, events_json, created_at, started_at, finished_at
             FROM agent_executions WHERE id = ?1"
        ).map_err(|e| e.to_string())?;
        let mut rows = stmt.query_map([id], |r| {
            Ok(AgentExecutionRow {
                id: r.get(0)?,
                conversation_id: r.get(1)?,
                title: r.get(2)?,
                input: r.get(3)?,
                status: r.get(4)?,
                plan: r.get(5)?,
                final_report: r.get(6)?,
                error: r.get(7)?,
                coordinator_agent_id: r.get(8)?,
                subtasks_json: r.get(9)?,
                events_json: r.get(10)?,
                created_at: r.get(11)?,
                started_at: r.get(12)?,
                finished_at: r.get(13)?,
            })
        }).map_err(|e| e.to_string())?;
        match rows.next() {
            Some(Ok(r)) => Ok(Some(r)),
            Some(Err(e)) => Err(e.to_string()),
            None => Ok(None),
        }
    }
}

// ---------- MCP servers ----------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpServerRow {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub transport: String,
    pub command_or_url: Option<String>,
    pub env_json: Option<String>,
    pub enabled: i64,
    pub trusted: i64,
    pub status: String,
    pub tools_json: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

impl Database {
    pub fn save_mcp_server(&self, row: &McpServerRow) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO mcp_servers (id, name, description, transport, command_or_url, env_json, enabled, trusted, status, tools_json, created_at, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
             ON CONFLICT(id) DO UPDATE SET
               name=excluded.name,
               description=excluded.description,
               transport=excluded.transport,
               command_or_url=excluded.command_or_url,
               env_json=excluded.env_json,
               enabled=excluded.enabled,
               trusted=excluded.trusted,
               status=excluded.status,
               tools_json=excluded.tools_json,
               updated_at=excluded.updated_at",
            rusqlite::params![
                row.id, row.name, row.description, row.transport, row.command_or_url,
                row.env_json, row.enabled, row.trusted, row.status, row.tools_json,
                row.created_at, row.updated_at,
            ],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_mcp_servers(&self) -> Result<Vec<McpServerRow>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn.prepare(
            "SELECT id, name, description, transport, command_or_url, env_json, enabled, trusted, status, tools_json, created_at, updated_at FROM mcp_servers ORDER BY name"
        ).map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], |r| {
            Ok(McpServerRow {
                id: r.get(0)?, name: r.get(1)?, description: r.get(2)?, transport: r.get(3)?,
                command_or_url: r.get(4)?, env_json: r.get(5)?, enabled: r.get(6)?, trusted: r.get(7)?,
                status: r.get(8)?, tools_json: r.get(9)?, created_at: r.get(10)?, updated_at: r.get(11)?,
            })
        }).map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for row in rows { out.push(row.map_err(|e| e.to_string())?); }
        Ok(out)
    }

    pub fn delete_mcp_server(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM mcp_servers WHERE id = ?1", [id]).map_err(|e| e.to_string())?;
        Ok(())
    }
}

#[cfg(test)]
#[path = "tests.rs"]
mod tests;
