//! Native terminal execution for Neox AI.
//!
//! Security model:
//! - Permission profile checked before spawn
//! - Working directory must stay under workspace root
//! - Prefer argv arrays over shell when possible
//! - Shell mode requires explicit allow_shell + profile
//! - Blocked binary names and dangerous argument patterns
//! - Timeout + cancel via kill
//! - Output size limits
//! - Process registry to avoid orphans

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;
use uuid::Uuid;

const DEFAULT_TIMEOUT_MS: u64 = 30_000;
const MAX_TIMEOUT_MS: u64 = 300_000;
const MAX_OUTPUT_BYTES: usize = 512 * 1024; // 512 KiB total stdout+stderr
const MAX_OUTPUT_CHARS: usize = 200_000;

static NEXT_LOCAL_ID: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ProcessStatus {
    Running,
    Completed,
    Failed,
    TimedOut,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunTerminalRequest {
    pub program: String,
    pub args: Option<Vec<String>>,
    /// If true, run via `sh -c` with `program` as the script body (restricted).
    pub use_shell: Option<bool>,
    pub cwd: Option<String>,
    pub workspace_root: String,
    pub permission_profile: String,
    pub timeout_ms: Option<u64>,
    pub env: Option<HashMap<String, String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerminalResult {
    pub process_id: String,
    pub status: ProcessStatus,
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
    pub duration_ms: u64,
    pub timed_out: bool,
    pub cancelled: bool,
    pub truncated: bool,
    pub program: String,
    pub cwd: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessInfo {
    pub process_id: String,
    pub status: ProcessStatus,
    pub program: String,
    pub started_at_ms: u64,
}

struct ActiveProcess {
    cancel: Arc<AtomicBool>,
    program: String,
    started: Instant,
}

pub struct TerminalManager {
    active: Mutex<HashMap<String, ActiveProcess>>,
}

impl TerminalManager {
    pub fn new() -> Self {
        Self {
            active: Mutex::new(HashMap::new()),
        }
    }

    pub async fn list_active(&self) -> Vec<ProcessInfo> {
        let guard = self.active.lock().await;
        guard
            .iter()
            .map(|(id, p)| ProcessInfo {
                process_id: id.clone(),
                status: ProcessStatus::Running,
                program: p.program.clone(),
                started_at_ms: p.started.elapsed().as_millis() as u64,
            })
            .collect()
    }

    pub async fn cancel(&self, process_id: &str) -> Result<bool, String> {
        let guard = self.active.lock().await;
        if let Some(p) = guard.get(process_id) {
            p.cancel.store(true, Ordering::SeqCst);
            Ok(true)
        } else {
            Ok(false)
        }
    }

    pub async fn run(&self, req: RunTerminalRequest) -> TerminalResult {
        let started = Instant::now();
        let process_id = format!(
            "tp-{}-{}",
            NEXT_LOCAL_ID.fetch_add(1, Ordering::SeqCst),
            &Uuid::new_v4().to_string()[..8]
        );

        // --- Permission gate ---
        if let Err(e) = check_permission(&req.permission_profile) {
            return fail_result(&process_id, &req, started, e, ProcessStatus::Failed);
        }

        // --- Resolve cwd under workspace ---
        let workspace = match normalize_root(&req.workspace_root) {
            Ok(p) => p,
            Err(e) => return fail_result(&process_id, &req, started, e, ProcessStatus::Failed),
        };
        let cwd = match resolve_cwd(req.cwd.as_deref(), &workspace) {
            Ok(p) => p,
            Err(e) => return fail_result(&process_id, &req, started, e, ProcessStatus::Failed),
        };

        let use_shell = req.use_shell.unwrap_or(false);
        if use_shell {
            if let Err(e) = check_shell_allowed(&req.permission_profile) {
                return fail_result(&process_id, &req, started, e, ProcessStatus::Failed);
            }
        }

        // --- Build command safely ---
        let (program, args) = match build_command(&req, use_shell) {
            Ok(v) => v,
            Err(e) => return fail_result(&process_id, &req, started, e, ProcessStatus::Failed),
        };

        if let Err(e) = validate_program(&program, use_shell) {
            return fail_result(&process_id, &req, started, e, ProcessStatus::Failed);
        }

        let timeout_ms = req
            .timeout_ms
            .unwrap_or(DEFAULT_TIMEOUT_MS)
            .min(MAX_TIMEOUT_MS)
            .max(100);

        let cancel_flag = Arc::new(AtomicBool::new(false));
        {
            let mut guard = self.active.lock().await;
            guard.insert(
                process_id.clone(),
                ActiveProcess {
                    cancel: cancel_flag.clone(),
                    program: program.clone(),
                    started: Instant::now(),
                },
            );
        }

        let mut cmd = Command::new(&program);
        cmd.args(&args)
            .current_dir(&cwd)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .stdin(Stdio::null());

        // Minimal env: do not inherit secrets; pass only explicit env + PATH
        cmd.env_clear();
        if let Some(path) = std::env::var_os("PATH") {
            cmd.env("PATH", path);
        }
        cmd.env("HOME", std::env::var_os("HOME").unwrap_or_default());
        cmd.env("LANG", "C.UTF-8");
        if let Some(extra) = &req.env {
            for (k, v) in extra {
                // Block env keys that could inject secrets outward carelessly
                let ku = k.to_uppercase();
                if ku.contains("KEY") || ku.contains("TOKEN") || ku.contains("SECRET") || ku.contains("PASSWORD") {
                    continue;
                }
                cmd.env(k, v);
            }
        }

        let spawn_result = cmd.spawn();
        let mut child = match spawn_result {
            Ok(c) => c,
            Err(e) => {
                self.active.lock().await.remove(&process_id);
                return fail_result(
                    &process_id,
                    &req,
                    started,
                    format!("Failed to spawn '{}': {}", program, e),
                    ProcessStatus::Failed,
                );
            }
        };

        let result = run_with_limits(
            &mut child,
            cancel_flag.clone(),
            Duration::from_millis(timeout_ms),
        )
        .await;

        self.active.lock().await.remove(&process_id);

        let duration_ms = started.elapsed().as_millis() as u64;
        let (status, exit_code, stdout, stderr, timed_out, cancelled, truncated, error) =
            match result {
                Ok(r) => r,
                Err(e) => {
                    // Ensure child is dead
                    let _ = child.start_kill();
                    return TerminalResult {
                        process_id,
                        status: ProcessStatus::Failed,
                        exit_code: None,
                        stdout: String::new(),
                        stderr: String::new(),
                        duration_ms,
                        timed_out: false,
                        cancelled: false,
                        truncated: false,
                        program,
                        cwd: cwd.display().to_string(),
                        error: Some(e),
                    };
                }
            };

        TerminalResult {
            process_id,
            status,
            exit_code,
            stdout: truncate_chars(&stdout, MAX_OUTPUT_CHARS),
            stderr: truncate_chars(&stderr, MAX_OUTPUT_CHARS / 4),
            duration_ms,
            timed_out,
            cancelled,
            truncated,
            program,
            cwd: cwd.display().to_string(),
            error,
        }
    }
}

fn fail_result(
    process_id: &str,
    req: &RunTerminalRequest,
    started: Instant,
    error: String,
    status: ProcessStatus,
) -> TerminalResult {
    TerminalResult {
        process_id: process_id.to_string(),
        status,
        exit_code: None,
        stdout: String::new(),
        stderr: String::new(),
        duration_ms: started.elapsed().as_millis() as u64,
        timed_out: false,
        cancelled: false,
        truncated: false,
        program: req.program.clone(),
        cwd: req.cwd.clone().unwrap_or_default(),
        error: Some(error),
    }
}

fn check_permission(profile: &str) -> Result<(), String> {
    match profile {
        "read-only" | "custom" => Err(format!(
            "Permission denied: profile '{}' cannot execute terminal commands",
            profile
        )),
        "assisted" | "developer" | "lab" => Ok(()),
        other => Err(format!("Unknown permission profile: {}", other)),
    }
}

fn check_shell_allowed(profile: &str) -> Result<(), String> {
    match profile {
        "developer" | "lab" => Ok(()),
        "assisted" => Err(
            "Shell mode requires developer or lab profile (assisted may only use argv form)"
                .into(),
        ),
        other => Err(format!("Shell mode not allowed for profile '{}'", other)),
    }
}

fn normalize_root(root: &str) -> Result<PathBuf, String> {
    if root.is_empty() {
        return Err("workspace_root is required".into());
    }
    let p = PathBuf::from(root);
    if !p.is_absolute() {
        // Allow relative roots resolved from current dir for tests
        let cwd = std::env::current_dir().map_err(|e| e.to_string())?;
        return Ok(cwd.join(p));
    }
    Ok(p)
}

fn resolve_cwd(cwd: Option<&str>, workspace: &Path) -> Result<PathBuf, String> {
    let target = match cwd {
        None | Some("") => workspace.to_path_buf(),
        Some(c) => {
            let raw = PathBuf::from(c);
            if raw.is_absolute() {
                raw
            } else {
                workspace.join(raw)
            }
        }
    };
    let canonical_workspace = workspace
        .canonicalize()
        .unwrap_or_else(|_| workspace.to_path_buf());
    // Best-effort canonicalize target (may not exist yet)
    let target_norm = if target.exists() {
        target.canonicalize().unwrap_or(target)
    } else {
        // Normalize .. components
        normalize_path(&target)
    };

    if !path_under(&target_norm, &canonical_workspace)
        && !path_under(&target_norm, workspace)
    {
        return Err(format!(
            "cwd '{}' is outside workspace '{}'",
            target_norm.display(),
            workspace.display()
        ));
    }
    if !target_norm.exists() {
        return Err(format!("cwd does not exist: {}", target_norm.display()));
    }
    if !target_norm.is_dir() {
        return Err(format!("cwd is not a directory: {}", target_norm.display()));
    }
    Ok(target_norm)
}

fn normalize_path(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for comp in path.components() {
        match comp {
            std::path::Component::ParentDir => {
                out.pop();
            }
            std::path::Component::CurDir => {}
            other => out.push(other.as_os_str()),
        }
    }
    out
}

fn path_under(child: &Path, root: &Path) -> bool {
    let c = child.components().collect::<Vec<_>>();
    let r = root.components().collect::<Vec<_>>();
    if c.len() < r.len() {
        return false;
    }
    c.iter().zip(r.iter()).all(|(a, b)| a == b)
}

fn build_command(
    req: &RunTerminalRequest,
    use_shell: bool,
) -> Result<(String, Vec<String>), String> {
    if use_shell {
        let script = req.program.trim();
        if script.is_empty() {
            return Err("empty shell script".into());
        }
        // Still scan for dangerous patterns
        if let Some(reason) = dangerous_shell_script(script) {
            return Err(reason);
        }
        Ok(("sh".into(), vec!["-c".into(), script.to_string()]))
    } else {
        let program = req.program.trim().to_string();
        if program.is_empty() {
            return Err("program is required".into());
        }
        // Reject shell metacharacters in program name when not in shell mode
        if program.contains(|c: char| ";&|<>$`(){}[]".contains(c) || c.is_whitespace()) {
            return Err(
                "program must be a single executable name without shell metacharacters (use use_shell for scripts)"
                    .into(),
            );
        }
        let args = req.args.clone().unwrap_or_default();
        for a in &args {
            if a.contains('\0') {
                return Err("argument contains NUL".into());
            }
        }
        Ok((program, args))
    }
}

fn validate_program(program: &str, use_shell: bool) -> Result<(), String> {
    let base = Path::new(program)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or(program)
        .to_lowercase();

    const BLOCKED: &[&str] = &[
        "mkfs", "mkfs.ext4", "mkfs.xfs", "fdisk", "parted", "dd", "shutdown", "reboot",
        "poweroff", "halt", "userdel", "useradd", "passwd", "chown", "sudo", "su", "doas",
        "mount", "umount", "systemctl", "service",
    ];
    if BLOCKED.iter().any(|b| base == *b || base.starts_with(&format!("{}.", b))) {
        return Err(format!("Program '{}' is blocked", base));
    }
    if use_shell && base != "sh" && base != "bash" {
        // we always set program to sh in shell mode
    }
    Ok(())
}

fn dangerous_shell_script(script: &str) -> Option<String> {
    let lower = script.to_lowercase();
    let patterns = [
        "rm -rf /",
        "rm -fr /",
        "mkfs",
        "dd if=",
        ":(){",
        "chmod -r 777",
        "chmod 777",
        "> /dev/sd",
        "curl ",
        "wget ",
        "| sh",
        "| bash",
        "shutdown",
        "reboot",
        "mkfs.",
        "/etc/passwd",
        "/etc/shadow",
    ];
    for p in patterns {
        if lower.contains(p) {
            // curl/wget alone not always bad; pipe to shell is
            if p == "curl " || p == "wget " {
                if lower.contains("| sh") || lower.contains("| bash") || lower.contains("|sh") {
                    return Some(format!("Blocked dangerous shell pattern involving '{}'", p));
                }
                continue;
            }
            return Some(format!("Blocked dangerous shell pattern: {}", p));
        }
    }
    None
}

async fn run_with_limits(
    child: &mut Child,
    cancel: Arc<AtomicBool>,
    timeout: Duration,
) -> Result<
    (
        ProcessStatus,
        Option<i32>,
        String,
        String,
        bool,
        bool,
        bool,
        Option<String>,
    ),
    String,
> {
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();

    let stdout_task = tokio::spawn(async move {
        let mut buf = Vec::new();
        if let Some(out) = stdout {
            let mut reader = BufReader::new(out);
            let mut chunk = [0u8; 8192];
            loop {
                match reader.read(&mut chunk).await {
                    Ok(0) => break,
                    Ok(n) => {
                        if buf.len() < MAX_OUTPUT_BYTES {
                            let take = n.min(MAX_OUTPUT_BYTES - buf.len());
                            buf.extend_from_slice(&chunk[..take]);
                        }
                    }
                    Err(_) => break,
                }
            }
        }
        buf
    });

    let stderr_task = tokio::spawn(async move {
        let mut buf = Vec::new();
        if let Some(err) = stderr {
            let mut reader = BufReader::new(err);
            let mut chunk = [0u8; 8192];
            loop {
                match reader.read(&mut chunk).await {
                    Ok(0) => break,
                    Ok(n) => {
                        if buf.len() < MAX_OUTPUT_BYTES / 4 {
                            let take = n.min((MAX_OUTPUT_BYTES / 4) - buf.len());
                            buf.extend_from_slice(&chunk[..take]);
                        }
                    }
                    Err(_) => break,
                }
            }
        }
        buf
    });

    let start = Instant::now();
    loop {
        if cancel.load(Ordering::SeqCst) {
            let _ = child.start_kill();
            let _ = child.wait().await;
            let out = stdout_task.await.unwrap_or_default();
            let err = stderr_task.await.unwrap_or_default();
            return Ok((
                ProcessStatus::Cancelled,
                None,
                String::from_utf8_lossy(&out).into_owned(),
                String::from_utf8_lossy(&err).into_owned(),
                false,
                true,
                out.len() >= MAX_OUTPUT_BYTES,
                Some("Cancelled by user".into()),
            ));
        }

        if start.elapsed() > timeout {
            let _ = child.start_kill();
            let _ = child.wait().await;
            let out = stdout_task.await.unwrap_or_default();
            let err = stderr_task.await.unwrap_or_default();
            return Ok((
                ProcessStatus::TimedOut,
                None,
                String::from_utf8_lossy(&out).into_owned(),
                String::from_utf8_lossy(&err).into_owned(),
                true,
                false,
                out.len() >= MAX_OUTPUT_BYTES,
                Some(format!("Timed out after {}ms", timeout.as_millis())),
            ));
        }

        match child.try_wait() {
            Ok(Some(status)) => {
                let out = stdout_task.await.unwrap_or_default();
                let err = stderr_task.await.unwrap_or_default();
                let code = status.code();
                let ok = status.success();
                return Ok((
                    if ok {
                        ProcessStatus::Completed
                    } else {
                        ProcessStatus::Failed
                    },
                    code,
                    String::from_utf8_lossy(&out).into_owned(),
                    String::from_utf8_lossy(&err).into_owned(),
                    false,
                    false,
                    out.len() >= MAX_OUTPUT_BYTES,
                    if ok {
                        None
                    } else {
                        Some(format!("Exit code {}", code.unwrap_or(-1)))
                    },
                ));
            }
            Ok(None) => {
                tokio::time::sleep(Duration::from_millis(50)).await;
            }
            Err(e) => {
                let _ = child.start_kill();
                return Err(format!("wait error: {}", e));
            }
        }
    }
}

fn truncate_chars(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        let t: String = s.chars().take(max).collect();
        format!("{}…[truncated]", t)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_read_only() {
        assert!(check_permission("read-only").is_err());
        assert!(check_permission("developer").is_ok());
    }

    #[test]
    fn blocks_dangerous_shell() {
        assert!(dangerous_shell_script("rm -rf /").is_some());
        assert!(dangerous_shell_script("echo hello").is_none());
    }

    #[test]
    fn rejects_metachar_program() {
        let req = RunTerminalRequest {
            program: "echo; rm -rf /".into(),
            args: None,
            use_shell: Some(false),
            cwd: None,
            workspace_root: "/tmp".into(),
            permission_profile: "developer".into(),
            timeout_ms: Some(1000),
            env: None,
        };
        assert!(build_command(&req, false).is_err());
    }

    #[test]
    fn path_under_works() {
        assert!(path_under(Path::new("/a/b/c"), Path::new("/a/b")));
        assert!(!path_under(Path::new("/a"), Path::new("/a/b")));
        assert!(!path_under(Path::new("/etc/passwd"), Path::new("/workspace")));
    }
}
