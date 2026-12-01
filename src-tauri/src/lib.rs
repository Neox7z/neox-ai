use tauri::Manager;

mod commands;
mod db;
mod terminal;
mod mcp;

use db::Database;
use terminal::TerminalManager;
use mcp::McpManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info")).init();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_os::init())
        .setup(|app| {
            let app_data = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("app_data_dir: {}", e))?;
            std::fs::create_dir_all(&app_data)?;
            let db_path = app_data.join("neox.db");
            let database = Database::open(&db_path).map_err(|e| e.to_string())?;
            log::info!("Neox AI database ready at {:?}", db_path);
            app.manage(database);
            app.manage(TerminalManager::new());
            app.manage(McpManager::new());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // utility
            commands::greet,
            commands::get_db_path,
            // secrets
            commands::store_secret,
            commands::get_secret,
            commands::delete_secret,
            commands::has_secret,
            // conversations
            commands::list_conversations,
            commands::get_conversation,
            commands::save_conversation,
            commands::delete_conversation,
            commands::save_conversation_full,
            // messages
            commands::list_messages,
            commands::save_message,
            // providers
            commands::list_providers,
            commands::save_provider,
            commands::delete_provider,
            commands::test_provider_connection,
            // settings
            commands::get_setting,
            commands::set_setting,
            // usage & memory
            commands::record_usage,
            commands::list_memory,
            commands::save_memory,
            commands::delete_memory,
            commands::list_terminal_processes,
            commands::cancel_terminal,
            commands::run_terminal,
            commands::mcp_call_tool,
            commands::mcp_list_sessions,
            commands::mcp_stop,
            commands::mcp_start,
            commands::delete_mcp_server,
            commands::list_mcp_servers,
            commands::save_mcp_server,
            commands::get_agent_execution,
            commands::list_agent_executions,
            commands::save_agent_execution,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Neox AI");
}
