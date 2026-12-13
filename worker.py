"""
Secure Immersive Media Worker — JWT Edition
============================================
Session-bound security using signed JWT tokens.
 
Each task receives a JWT containing:
  - session_id   : binds token to this specific workflow run
  - stage        : binds token to this specific pipeline stage
  - worker_id    : identifies the authorised worker
  - devices      : list of devices authorised for this session
  - exp          : token expiry (auto-rejects stale/replayed tokens)
  - iat          : issued-at timestamp
 
Security enforced at EVERY task:
  1. JWT signature verification    (tampered tokens rejected)
  2. Expiry check                  (expired tokens rejected)
  3. Stage claim validation        (token must match current task)
  4. Worker identity check         (must be in trusted registry)
  5. Session ID binding            (token tied to this workflow run)
  6. Replay prevention             (each JWT single-use via jti claim)
  7. Task sequence enforcement     (must run in correct order)
  8. Device authentication         (per-session HMAC device tokens)
"""
 
import requests
import time
import hashlib
import logging
import uuid
import threading
import sqlite3
import jwt
from imx_config import JWT_SECRET, WORKER_SECRET
from datetime import datetime, timezone, timedelta
 
# ── Config ─────────────────────────────────────────────────────────────────────
BASE_URL      = "http://localhost:8080/api"
WORKER_ID     = "secure-worker-001"
POLL_INTERVAL = 2
JWT_ALGORITHM = "HS256"
# Every token must carry these claims. PyJWT only checks exp when it is present,
# so without this list a token with no exp would never expire.
REQUIRED_CLAIMS = ["exp", "iat", "jti", "session_id", "stage", "worker_id"]
 
TASK_TYPES = [
    "imx_session_init",
    "imx_device_registration",
    "imx_content_preparation",
    "imx_sync_command",
    "imx_playback_monitor",
    "imx_session_teardown",
]
 
TRUSTED_WORKERS = {"secure-worker-001", "secure-worker-002"}
 
# ── Device Registry ─────────────────────────────────────────────────────────────
DEVICES = {
    "vr_headset": {
        "name": "VR Headset",
        "capabilities": ["6dof_tracking", "stereoscopic_4k", "eye_tracking"],
        "latency_target_ms": 20,
    },
    "mobile_companion": {
        "name": "Mobile Companion",
        "capabilities": ["touch_input", "gyroscope", "haptic_feedback"],
        "latency_target_ms": 50,
    },
    "haptic_suit": {
        "name": "Haptic Suit",
        "capabilities": ["full_body_haptics", "temperature_zones", "pressure_mapping"],
        "latency_target_ms": 30,
    },
    "spatial_audio": {
        "name": "Spatial Audio System",
        "capabilities": ["8ch_spatial", "head_tracking_audio", "binaural_render"],
        "latency_target_ms": 10,
    },
    "ambient_display": {
        "name": "Ambient LED Display",
        "capabilities": ["rgb_sync", "scene_reactive", "bias_lighting"],
        "latency_target_ms": 100,
    },
}
 
# ── Security State ──────────────────────────────────────────────────────────────
used_jti_set  = set()          # replay prevention via JWT ID (jti)
session_store = {}             # workflow_id -> session data
token_lock    = threading.Lock()
TASK_ORDER    = {t: i for i, t in enumerate(TASK_TYPES)}
 
# ── Logging ─────────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler("execution_audit.log"),
    ],
)
log = logging.getLogger(__name__)
 
 
def ts():
    return datetime.now(timezone.utc).isoformat()
 
 
# ==============================================================================
# SQLITE DATABASE LAYER
# ==============================================================================
 
DB_FILE = "imx_sessions.db"
db_lock = threading.Lock()
 
 
def get_db():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn
 
 
def init_db():
    with get_db() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS sessions (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id    TEXT NOT NULL,
                workflow_id   TEXT NOT NULL,
                content_id    TEXT,
                devices       TEXT,
                status        TEXT DEFAULT 'ACTIVE',
                created_at    TEXT,
                closed_at     TEXT
            );
            CREATE TABLE IF NOT EXISTS jwt_audit (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                workflow_id   TEXT,
                session_id    TEXT,
                stage         TEXT,
                worker_id     TEXT,
                jti           TEXT,
                result        TEXT,
                reason        TEXT,
                timestamp     TEXT
            );
            CREATE TABLE IF NOT EXISTS device_events (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id    TEXT,
                workflow_id   TEXT,
                device_id     TEXT,
                device_name   TEXT,
                event_type    TEXT,
                latency_ms    REAL,
                health        TEXT,
                timestamp     TEXT
            );
        """)
    log.info(f"[DB] SQLite initialised: {DB_FILE}")
 
 
def db_log_jwt(workflow_id, session_id, stage, worker_id, jti, result, reason):
    with db_lock, get_db() as conn:
        conn.execute(
            "INSERT INTO jwt_audit (workflow_id,session_id,stage,worker_id,jti,result,reason,timestamp) VALUES (?,?,?,?,?,?,?,?)",
            (workflow_id, session_id, stage, worker_id, jti, result, reason, ts())
        )
 
 
def db_create_session(session_id, workflow_id, content_id, devices):
    with db_lock, get_db() as conn:
        conn.execute(
            "INSERT INTO sessions (session_id,workflow_id,content_id,devices,status,created_at) VALUES (?,?,?,?,'ACTIVE',?)",
            (session_id, workflow_id, content_id, ",".join(devices), ts())
        )
    log.info(f"[DB] Session {session_id} saved")
 
 
def db_close_session(session_id, workflow_id):
    with db_lock, get_db() as conn:
        conn.execute(
            "UPDATE sessions SET status='CLOSED', closed_at=? WHERE session_id=? AND workflow_id=?",
            (ts(), session_id, workflow_id)
        )
    log.info(f"[DB] Session {session_id} marked CLOSED")
 
 
def db_log_device_event(session_id, workflow_id, device_id, device_name, event_type, latency_ms=None, health=None):
    with db_lock, get_db() as conn:
        conn.execute(
            "INSERT INTO device_events (session_id,workflow_id,device_id,device_name,event_type,latency_ms,health,timestamp) VALUES (?,?,?,?,?,?,?,?)",
            (session_id, workflow_id, device_id, device_name, event_type, latency_ms, health, ts())
        )
 
 
 
# ==============================================================================
# JWT SECURITY LAYER
# ==============================================================================
 
def verify_jwt(token: str, expected_stage: str, workflow_id: str) -> tuple:
    """
    Full JWT verification:
      1. Decode and verify signature
      2. Check expiry (jwt library does this automatically)
      3. Verify stage claim matches current task
      4. Verify session_id claim matches this workflow
      5. Verify worker_id claim is in trusted registry
      6. Check jti (JWT ID) has not been used before (replay prevention)
 
    Returns (valid: bool, reason: str, claims: dict)
    """
    if not token:
        return False, "No JWT token provided", {}
 
    # 1. Decode — verifies signature + expiry automatically
    try:
        claims = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM],
                            options={"require": REQUIRED_CLAIMS})
    except jwt.MissingRequiredClaimError as e:
        return False, f"JWT missing required claim: {e.claim}", {}
    except jwt.ExpiredSignatureError:
        return False, "JWT token has expired", {}
    except jwt.InvalidSignatureError:
        return False, "JWT signature invalid — token tampered", {}
    except jwt.DecodeError as e:
        return False, f"JWT decode error: {e}", {}
    except Exception as e:
        return False, f"JWT error: {e}", {}
 
    log.info(f"[JWT] Decoded claims: stage={claims.get('stage')} "
             f"session={claims.get('session_id','?')[:8]}... "
             f"worker={claims.get('worker_id')} "
             f"exp={claims.get('exp')}")
 
    # 2. Stage claim must match current task
    token_stage = claims.get("stage", "")
    if token_stage != expected_stage:
        return False, f"Stage mismatch: token has '{token_stage}', expected '{expected_stage}'", {}
 
    # 3. Session ID must match workflow
    token_session = claims.get("session_id", "")
    if not token_session:
        return False, "JWT session_id claim is empty", {}
    wf_session    = session_store.get(workflow_id, {}).get("session_id", workflow_id)
    if token_session != wf_session:
        # For session_init the session hasn't been created yet — skip session check
        if expected_stage != "imx_session_init":
            return False, f"Session ID mismatch: token={token_session[:8]} workflow={wf_session[:8]}", {}
 
    # 4. Worker claim must be trusted
    token_worker = claims.get("worker_id", "")
    if token_worker not in TRUSTED_WORKERS:
        return False, f"Worker '{token_worker}' not in trusted registry", {}
 
    # 5. Replay prevention via jti
    jti = claims.get("jti", "")
    if not jti:
        return False, "JWT missing jti claim — replay protection unavailable", {}
 
    with token_lock:
        if jti in used_jti_set:
            db_log_jwt(workflow_id, claims.get("session_id",""), expected_stage,
                       claims.get("worker_id",""), jti, "REPLAY", "JTI already used")
            return False, f"JWT replay detected — jti '{jti}' already used", {}
        used_jti_set.add(jti)
 
    db_log_jwt(workflow_id, claims.get("session_id",""), expected_stage,
               claims.get("worker_id",""), jti, "PASS", "JWT valid")
    return True, "JWT valid", claims
 
 
def validate_task_sequence(workflow_id: str, task_type: str) -> tuple:
    session   = session_store.get(workflow_id, {})
    last_task = session.get("last_completed_task")
 
    if last_task is None:
        if task_type != "imx_session_init":
            return False, f"First task must be imx_session_init, got {task_type}"
        return True, "Session start authorised"
 
    expected_order = TASK_ORDER.get(task_type, -1)
    last_order     = TASK_ORDER.get(last_task, -1)
 
    if expected_order != last_order + 1:
        return False, f"Task sequence violation: {last_task} -> {task_type}"
 
    return True, f"Sequence valid: {last_task} -> {task_type}"
 
 
def authenticate_device(device_id: str, device_token: str, session_id: str) -> bool:
    if device_id not in DEVICES:
        return False
    expected = hashlib.sha256(
        f"{device_id}:{session_id}:{WORKER_SECRET}".encode()
    ).hexdigest()[:16]
    return device_token == expected
 
 
def authorize_execution(inputs: dict, workflow_id: str, task_type: str) -> tuple:
    """
    Master security gate — ALL checks must pass.
    Returns (authorised: bool, reason: str, claims: dict)
    """
    token = inputs.get("session_token", "")
 
    log.info(f"[SECURITY] === Gate: {task_type} / {workflow_id[:12]}... ===")
 
    # JWT verification (covers signature, expiry, stage, worker, replay)
    jwt_ok, jwt_reason, claims = verify_jwt(token, task_type, workflow_id)
    log.info(f"[SECURITY] JWT check: {'[OK]' if jwt_ok else '[FAIL]'} {jwt_reason}")
    if not jwt_ok:
        db_log_jwt(workflow_id, "", task_type, "", "", "FAIL", jwt_reason)
        log.info(f"[SECURITY] Execution authorization: [FAIL] DENIED")
        return False, jwt_reason, {}
 
    # Task sequence check
    seq_ok, seq_reason = validate_task_sequence(workflow_id, task_type)
    log.info(f"[SECURITY] Sequence:  {'[OK]' if seq_ok else '[FAIL]'} {seq_reason}")
    if not seq_ok:
        log.info(f"[SECURITY] Execution authorization: [FAIL] DENIED")
        return False, seq_reason, {}
 
    log.info(f"[SECURITY] Execution authorization: [OK] GRANTED")
    return True, "All security checks passed", claims
 
 
# ==============================================================================
# TASK HANDLERS
# ==============================================================================
 
def handle_session_init(inputs: dict, workflow_id: str, claims: dict) -> dict:
    session_id = claims.get("session_id", uuid.uuid4().hex[:12])
    content_id = inputs.get("content_id", "imx-experience-001")
    devices    = inputs.get("devices", list(DEVICES.keys()))
 
    device_tokens = {
        d: hashlib.sha256(f"{d}:{session_id}:{WORKER_SECRET}".encode()).hexdigest()[:16]
        for d in devices
    }
 
    session_store[workflow_id] = {
        "session_id":          session_id,
        "content_id":          content_id,
        "devices_requested":   devices,
        "devices_registered":  [],
        "sync_epoch":          time.time(),
        "last_completed_task": "imx_session_init",
        "created_at":          ts(),
    }
 
    db_create_session(session_id, workflow_id, content_id, devices)
    log.info(f"[SESSION] Created session {session_id} for content '{content_id}'")
    log.info(f"[SESSION] Devices: {', '.join(devices)}")
 
    return {
        "session_id":    session_id,
        "content_id":    content_id,
        "devices":       devices,
        "device_tokens": device_tokens,
        "status":        "SESSION_INITIALISED",
        "timestamp":     ts(),
    }
 
 
def handle_device_registration(inputs: dict, workflow_id: str, claims: dict) -> dict:
    session    = session_store.get(workflow_id, {})
    session_id = session.get("session_id", "unknown")
    devices    = inputs.get("devices", list(DEVICES.keys()))
    tokens     = inputs.get("device_tokens", {})
 
    registered = []
    rejected   = []
 
    for device_id in devices:
        token = tokens.get(device_id, "")
        if authenticate_device(device_id, token, session_id):
            registered.append(device_id)
            db_log_device_event(session.get("session_id",""), workflow_id, device_id,
                                DEVICES[device_id]["name"], "REGISTERED")
            log.info(f"[DEVICE] [OK] {DEVICES[device_id]['name']} registered")
        else:
            rejected.append(device_id)
            db_log_device_event(session.get("session_id",""), workflow_id, device_id,
                                device_id, "REJECTED")
            log.warning(f"[DEVICE] [FAIL] {device_id} rejected")
 
    session["devices_registered"]  = registered
    session["last_completed_task"] = "imx_device_registration"
 
    return {
        "registered_count": len(registered),
        "registered":       registered,
        "rejected":         rejected,
        "session_id":       session_id,
        "status":           "DEVICES_REGISTERED",
        "timestamp":        ts(),
    }
 
 
def handle_content_preparation(inputs: dict, workflow_id: str, claims: dict) -> dict:
    session    = session_store.get(workflow_id, {})
    content_id = session.get("content_id", "unknown")
    devices    = session.get("devices_registered", [])
 
    asset_formats = {
        "vr_headset":       {"format": "H265_4K_360",   "size_mb": 2400, "codec": "H.265"},
        "mobile_companion": {"format": "H264_1080p",    "size_mb": 180,  "codec": "H.264"},
        "haptic_suit":      {"format": "HAPTIC_DATA",   "size_mb": 12,   "codec": "HapticML"},
        "spatial_audio":    {"format": "SPATIAL_AUDIO", "size_mb": 340,  "codec": "Ambisonics_8ch"},
        "ambient_display":  {"format": "LED_SEQUENCE",  "size_mb": 8,    "codec": "WLED"},
    }
 
    distributed = []
    for device_id in devices:
        if device_id in asset_formats:
            asset = asset_formats[device_id].copy()
            asset["device_id"]  = device_id
            asset["content_id"] = content_id
            asset["checksum"]   = hashlib.md5(f"{content_id}:{device_id}".encode()).hexdigest()
            distributed.append(asset)
            log.info(f"[CONTENT] Distributed {asset['format']} ({asset['size_mb']} MB) -> {device_id}")
 
    session["last_completed_task"] = "imx_content_preparation"
 
    return {
        "content_id":    content_id,
        "assets_count":  len(distributed),
        "total_size_mb": sum(a["size_mb"] for a in distributed),
        "assets":        distributed,
        "status":        "CONTENT_READY",
        "timestamp":     ts(),
    }
 
 
def handle_sync_command(inputs: dict, workflow_id: str, claims: dict) -> dict:
    session = session_store.get(workflow_id, {})
    devices = session.get("devices_registered", [])
    epoch   = session.get("sync_epoch", time.time())
    play_at = epoch + 2.0
 
    sync_cmds = []
    for device_id in devices:
        target_ms = DEVICES.get(device_id, {}).get("latency_target_ms", 50)
        comp_ms   = max(0, 100 - target_ms)
        sync_cmds.append({
            "device_id":         device_id,
            "command":           "PLAY",
            "playback_start":    play_at,
            "latency_target_ms": target_ms,
            "compensation_ms":   comp_ms,
        })
        log.info(f"[SYNC] PLAY -> {device_id} (target: {target_ms}ms, +{comp_ms}ms compensation)")
 
    session["last_completed_task"] = "imx_sync_command"
 
    return {
        "playback_start": play_at,
        "device_count":   len(sync_cmds),
        "sync_commands":  sync_cmds,
        "status":         "SYNC_ISSUED",
        "timestamp":      ts(),
    }
 
 
def handle_playback_monitor(inputs: dict, workflow_id: str, claims: dict) -> dict:
    session = session_store.get(workflow_id, {})
    devices = session.get("devices_registered", [])
 
    import random
    random.seed(int(time.time()) % 100)
 
    telemetry = []
    alerts    = []
 
    for device_id in devices:
        target_ms = DEVICES.get(device_id, {}).get("latency_target_ms", 50)
        actual_ms = target_ms + random.randint(-3, 12)
        drift_ms  = round(random.uniform(-1.5, 4.0), 2)
        healthy   = actual_ms <= target_ms * 1.5
 
        telemetry.append({
            "device_id":  device_id,
            "latency_ms": round(actual_ms, 1),
            "target_ms":  target_ms,
            "drift_ms":   drift_ms,
            "health":     "HEALTHY" if healthy else "DEGRADED",
        })
 
        db_log_device_event(session.get("session_id",""), workflow_id, device_id,
                            DEVICES.get(device_id,{}).get("name", device_id),
                            "MONITOR", latency_ms=float(actual_ms), health="HEALTHY" if healthy else "DEGRADED")
        tag = "[OK]" if healthy else "[WARN]"
        log.info(f"[MONITOR] {tag} {device_id}: latency={actual_ms}ms drift={drift_ms}ms")
 
        if not healthy:
            alerts.append({"device_id": device_id, "alert": "LATENCY_EXCEEDED"})
 
    session["last_completed_task"] = "imx_playback_monitor"
 
    return {
        "monitored_devices": len(telemetry),
        "healthy_devices":   sum(1 for t in telemetry if t["health"] == "HEALTHY"),
        "telemetry":         telemetry,
        "alerts":            alerts,
        "status":            "MONITORING_COMPLETE",
        "timestamp":         ts(),
    }
 
 
def handle_session_teardown(inputs: dict, workflow_id: str, claims: dict) -> dict:
    session    = session_store.pop(workflow_id, {})
    session_id = session.get("session_id", "unknown")
    devices    = session.get("devices_registered", [])
 
    for device_id in devices:
        log.info(f"[TEARDOWN] Deregistered: {device_id}")
 
    db_close_session(session_id, workflow_id)
    log.info(f"[TEARDOWN] Session {session_id} closed. {len(devices)} devices deregistered.")
 
    return {
        "session_id":     session_id,
        "devices_closed": len(devices),
        "session_start":  session.get("created_at", "unknown"),
        "session_end":    ts(),
        "status":         "SESSION_CLOSED",
        "audit_log":      "execution_audit.log",
        "timestamp":      ts(),
    }
 
 
HANDLERS = {
    "imx_session_init":        handle_session_init,
    "imx_device_registration": handle_device_registration,
    "imx_content_preparation": handle_content_preparation,
    "imx_sync_command":        handle_sync_command,
    "imx_playback_monitor":    handle_playback_monitor,
    "imx_session_teardown":    handle_session_teardown,
}
 
 
# ==============================================================================
# CONDUCTOR COMMUNICATION
# ==============================================================================
 
def complete_task(task_id: str, workflow_id: str, output: dict, status: str = "COMPLETED"):
    payload = {
        "taskId":             task_id,
        "workflowInstanceId": workflow_id,
        "status":             status,
        "outputData":         output,
    }
    r = requests.post(f"{BASE_URL}/tasks", json=payload)
    log.info(f"[CONDUCTOR] Task update -> HTTP {r.status_code} ({status})")
 
 
def process_task(task: dict, task_type: str):
    task_id     = task.get("taskId")
    workflow_id = task.get("workflowInstanceId")
    inputs      = task.get("inputData", {})
 
    log.info(f"\n{'='*60}")
    log.info(f"[WORKER] Task received: {task_type}")
    log.info(f"[WORKER] Workflow: {workflow_id[:16]}...")
 
    authorised, reason, claims = authorize_execution(inputs, workflow_id, task_type)
 
    if not authorised:
        log.error(f"[SECURITY] [BLOCKED] Task REJECTED - {reason}")
        complete_task(task_id, workflow_id, {"error": "Security validation failed", "reason": reason}, "FAILED")
        return
 
    start   = time.time()
    handler = HANDLERS.get(task_type)
 
    try:
        output = handler(inputs, workflow_id, claims)
        output["execution_ms"] = round((time.time() - start) * 1000, 2)
        output["worker_id"]    = WORKER_ID
 
        if workflow_id in session_store:
            session_store[workflow_id]["last_completed_task"] = task_type
 
        complete_task(task_id, workflow_id, output)
        log.info(f"[WORKER] [OK] {task_type} completed in {output['execution_ms']}ms")
 
    except Exception as e:
        log.error(f"[WORKER] Handler error: {e}")
        complete_task(task_id, workflow_id, {"error": str(e)}, "FAILED")
 
 
# ==============================================================================
# POLL LOOP
# ==============================================================================
 
def poll_and_execute():
    init_db()
    log.info(f"[WORKER] [LAUNCH] Starting JWT secure worker '{WORKER_ID}'")
    log.info(f"[WORKER] Algorithm: {JWT_ALGORITHM} | Tasks: {len(TASK_TYPES)} | Devices: {len(DEVICES)}")
    log.info("=" * 60)
 
    while True:
        for task_type in TASK_TYPES:
            try:
                r = requests.get(
                    f"{BASE_URL}/tasks/poll/{task_type}",
                    params={"workerid": WORKER_ID},
                    timeout=5,
                )
                if r.status_code == 200 and r.text.strip() not in ("", "null", "[]"):
                    task = r.json()
                    if isinstance(task, list):
                        task = task[0] if task else None
                    if task:
                        task["taskType"] = task_type
                        process_task(task, task_type)
            except requests.exceptions.ConnectionError:
                log.warning("[WORKER] [WARN] Cannot reach Conductor - is Docker running?")
                break
            except Exception as e:
                log.error(f"[WORKER] Poll error ({task_type}): {e}")
 
        time.sleep(POLL_INTERVAL)
 
 
if __name__ == "__main__":
    poll_and_execute()