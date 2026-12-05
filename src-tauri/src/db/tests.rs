//! Unit tests for the SQLite layer. Run with:
//!   cd src-tauri && cargo test --lib
//! (requires dependencies to resolve)

#[cfg(test)]
mod tests {
    use crate::db::{ConversationRow, Database, MessageRow, ProviderRow};
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::{SystemTime, UNIX_EPOCH};

    static TEST_SEQ: AtomicU64 = AtomicU64::new(1);

    /// Each test gets a private in-memory connection (no shared file → no SQLITE_BUSY).
    fn tmp_db() -> Database {
        match Database::open_in_memory() {
            Ok(db) => db,
            Err(_) => {
                // Fallback: unique on-disk path (nanos + counter + thread)
                let ts = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .unwrap()
                    .as_nanos();
                let n = TEST_SEQ.fetch_add(1, Ordering::SeqCst);
                let tid = format!("{:?}", std::thread::current().id());
                let safe: String = tid.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '_' }).collect();
                let path = std::env::temp_dir().join(format!("neox_test_{}_{}_{}.db", ts, n, safe));
                let _ = std::fs::remove_file(&path);
                Database::open(&path).expect("open test db")
            }
        }
    }

    #[test]
    fn init_and_conversation_roundtrip() {
        let db = tmp_db();
        let now = "2026-12-01T10:00:00Z".to_string();
        let conv = ConversationRow {
            id: "c1".into(),
            title: "Test chat".into(),
            project_id: None,
            model_id: Some("gpt-4o".into()),
            provider_id: Some("p1".into()),
            mode: "balanced".into(),
            created_at: now.clone(),
            updated_at: now.clone(),
            archived: false,
        };
        db.upsert_conversation(&conv).unwrap();

        let list = db.list_conversations(10).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].title, "Test chat");

        let got = db.get_conversation("c1").unwrap().unwrap();
        assert_eq!(got.model_id.as_deref(), Some("gpt-4o"));
    }

    #[test]
    fn messages_cascade_and_order() {
        let db = tmp_db();
        let now = "2026-12-01T10:00:00Z".to_string();
        db.upsert_conversation(&ConversationRow {
            id: "c1".into(),
            title: "M".into(),
            project_id: None,
            model_id: None,
            provider_id: None,
            mode: "fast".into(),
            created_at: now.clone(),
            updated_at: now.clone(),
            archived: false,
        })
        .unwrap();

        for (i, role) in [("m1", "user"), ("m2", "assistant")].iter().enumerate() {
            db.insert_message(&MessageRow {
                id: role.0.into(),
                conversation_id: "c1".into(),
                role: role.1.into(),
                content: format!("msg {}", i),
                model_id: None,
                provider_id: None,
                agent_id: None,
                tokens_input: None,
                tokens_output: None,
                latency_ms: None,
                status: Some("complete".into()),
                created_at: format!("2026-12-01T10:00:0{}Z", i),
            })
            .unwrap();
        }

        let msgs = db.list_messages("c1").unwrap();
        assert_eq!(msgs.len(), 2);
        assert_eq!(msgs[0].role, "user");
        assert_eq!(msgs[1].role, "assistant");

        db.delete_conversation("c1").unwrap();
        let msgs_after = db.list_messages("c1").unwrap();
        assert!(msgs_after.is_empty());
    }

    #[test]
    fn provider_metadata_no_secrets() {
        let db = tmp_db();
        let p = ProviderRow {
            id: "prov1".into(),
            provider_id: "openai".into(),
            name: "OpenAI".into(),
            enabled: true,
            base_url: Some("https://api.openai.com/v1".into()),
            is_default: true,
            status: "connected".into(),
            models_json: Some(r#"[{"id":"gpt-4o","name":"GPT-4o"}]"#.into()),
            created_at: "2026-12-01T10:00:00Z".into(),
        };
        db.upsert_provider(&p).unwrap();
        let list = db.list_providers().unwrap();
        assert_eq!(list.len(), 1);
        assert!(list[0].models_json.as_ref().unwrap().contains("gpt-4o"));
        db.delete_provider("prov1").unwrap();
        assert!(db.list_providers().unwrap().is_empty());
    }

    #[test]
    fn settings_roundtrip() {
        let db = tmp_db();
        db.set_setting("theme", "dark").unwrap();
        assert_eq!(db.get_setting("theme").unwrap().as_deref(), Some("dark"));
        db.set_setting("theme", "light").unwrap();
        assert_eq!(db.get_setting("theme").unwrap().as_deref(), Some("light"));
    }
}
