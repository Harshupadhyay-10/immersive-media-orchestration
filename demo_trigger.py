"""
IMX Demo Trigger — JWT Edition
================================
Generates one signed JWT per pipeline stage, passes all 6 to the workflow.
Conductor routes each stage token to the correct task automatically.
 
Scenarios:
  1. [OK]   Valid session    - correct JWT per stage, all 6 complete
  2. [FAIL] Tampered JWT     - corrupted signature on init token
  3. [FAIL] Replay attack    - same init JWT fired twice
  4. [FAIL] Rogue worker     - untrusted worker_id in JWT claims
  5. [FAIL] Expired JWT      - token already past expiry time
"""
 
import requests
import uuid
import time
import jwt
from datetime import datetime, timezone, timedelta
 
BASE_URL      = "http://localhost:8080/api"
JWT_SECRET    = "imx-jwt-secret-2025"
WORKER_ID     = "secure-worker-001"
JWT_ALGORITHM = "HS256"
TOKEN_TTL_SEC = 120
 
ALL_DEVICES = [
    "vr_headset",
    "mobile_companion",
    "haptic_suit",
    "spatial_audio",
    "ambient_display",
]
 
TASK_STAGES = [
    "imx_session_init",
    "imx_device_registration",
    "imx_content_preparation",
    "imx_sync_command",
    "imx_playback_monitor",
    "imx_session_teardown",
]
 
STAGE_KEYS = [
    "token_init",
    "token_reg",
    "token_content",
    "token_sync",
    "token_monitor",
    "token_teardown",
]
 
 
def make_jwt(session_id: str, stage: str, worker_id: str = WORKER_ID,
             devices: list = None, ttl: int = TOKEN_TTL_SEC) -> str:
    """Generate a signed JWT bound to one specific session and stage."""
    now = datetime.now(timezone.utc)
    payload = {
        "session_id": session_id,
        "stage":      stage,
        "worker_id":  worker_id,
        "devices":    devices or ALL_DEVICES,
        "jti":        uuid.uuid4().hex,
        "iat":        now,
        "exp":        now + timedelta(seconds=ttl),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
 
 
def make_all_tokens(session_id: str, worker_id: str = WORKER_ID,
                    devices: list = None) -> dict:
    """Generate one JWT per stage for a complete valid session."""
    tokens = {}
    for key, stage in zip(STAGE_KEYS, TASK_STAGES):
        tokens[key] = make_jwt(session_id, stage, worker_id, devices)
    return tokens
 
 
def trigger(session_id: str, tokens: dict, worker: str = WORKER_ID,
            devices: list = None, content: str = "imx-experience-001"):
    if devices is None:
        devices = ALL_DEVICES
 
    payload = {
        "name":    "imx_multidevice_workflow",
        "version": 1,
        "input": {
            "worker_id":  worker,
            "content_id": content,
            "devices":    devices,
            "session_id": session_id,
            **tokens,
        },
    }
    r   = requests.post(f"{BASE_URL}/workflow", json=payload)
    wid = r.text.strip().strip('"')
    print(f"  -> Workflow ID: {wid[:28]}...  HTTP {r.status_code}")
    return wid
 
 
def run():
    print("\n" + "="*62)
    print("  IMX JWT SECURE ORCHESTRATION - LIVE DEMO")
    print("="*62)
 
    # ── Scenario 1: Full valid session ────────────────────────────────────────
    print("\n[SCENARIO 1] Full valid session - unique JWT per stage")
    sid1    = uuid.uuid4().hex[:16]
    tokens1 = make_all_tokens(sid1)
    print(f"  Session ID  : {sid1}")
    print(f"  Devices     : {', '.join(ALL_DEVICES)}")
    print(f"  Token (init): {tokens1['token_init'][:55]}...")
    print(f"  Algorithm   : HS256 | TTL: {TOKEN_TTL_SEC}s per token")
    print(f"  Each of 6 stages has its OWN signed JWT")
    trigger(sid1, tokens1)
    print("  Watching: 6 JWT-secured stages executing...")
    time.sleep(12)
 
    # ── Scenario 2: Tampered JWT ──────────────────────────────────────────────
    print("\n[SCENARIO 2] Tampered JWT - corrupted init token signature")
    sid2    = uuid.uuid4().hex[:16]
    tokens2 = make_all_tokens(sid2)
    good    = tokens2["token_init"]
    tokens2["token_init"] = good[:-8] + "XXXXXXXX"
    print(f"  Original : ...{good[-20:]}")
    print(f"  Tampered : ...{tokens2['token_init'][-20:]}")
    trigger(sid2, tokens2)
    time.sleep(4)
 
    # ── Scenario 3: Replay attack ─────────────────────────────────────────────
    print("\n[SCENARIO 3] Replay attack - firing same workflow tokens twice")
    sid3    = uuid.uuid4().hex[:16]
    tokens3 = make_all_tokens(sid3)
    print(f"  Token init JTI embedded in JWT (single-use)")
    print(f"  First fire:")
    trigger(sid3, tokens3)
    time.sleep(2)
    print(f"  Second fire (replay - same JTIs):")
    trigger(sid3, tokens3)
    time.sleep(4)
 
    # ── Scenario 4: Rogue worker ──────────────────────────────────────────────
    print("\n[SCENARIO 4] Rogue worker - untrusted worker_id in JWT claims")
    sid4    = uuid.uuid4().hex[:16]
    tokens4 = make_all_tokens(sid4, worker_id="rogue-worker-999")
    print(f"  All JWTs claim worker_id: 'rogue-worker-999'")
    trigger(sid4, tokens4, worker="rogue-worker-999")
    time.sleep(4)
 
    # ── Scenario 5: Expired JWT ───────────────────────────────────────────────
    print("\n[SCENARIO 5] Expired JWT - tokens expired 5 minutes ago")
    sid5 = uuid.uuid4().hex[:16]
    now  = datetime.now(timezone.utc)
 
    tokens5 = {}
    for key, stage in zip(STAGE_KEYS, TASK_STAGES):
        payload = {
            "session_id": sid5,
            "stage":      stage,
            "worker_id":  WORKER_ID,
            "devices":    ALL_DEVICES,
            "jti":        uuid.uuid4().hex,
            "iat":        now - timedelta(minutes=10),
            "exp":        now - timedelta(minutes=5),
        }
        tokens5[key] = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
 
    print(f"  Tokens expired at: {(now - timedelta(minutes=5)).strftime('%H:%M:%S')} UTC")
    print(f"  Current time:      {now.strftime('%H:%M:%S')} UTC")
    trigger(sid5, tokens5)
    time.sleep(3)
 
    print("\n" + "="*62)
    print("  Demo complete!")
    print("  Worker terminal : JWT security decisions per task")
    print("  localhost:5000  : workflow statuses")
    print("  execution_audit.log : full audit trail")
    print("="*62 + "\n")
 
 
if __name__ == "__main__":
    run()
 