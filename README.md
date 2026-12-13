# Secure Session Workflow — Demo Runbook

[![Security tests](https://github.com/Harshupadhyay-10/immersive-media-orchestration/actions/workflows/tests.yml/badge.svg)](https://github.com/Harshupadhyay-10/immersive-media-orchestration/actions/workflows/tests.yml)

## Files
| File | Purpose |
|---|---|
| `docker-compose.yml` | Launches Orkes Conductor (server + UI) |
| `register.py` | Registers task & workflow definitions |
| `worker.py` | Secure polling worker (the main demo) |
| `demo_trigger.py` | Fires 4 demo scenarios during presentation |

---

## Step-by-Step (run in order)

### Terminal 1 — Start Conductor
```bash
docker compose up
# Wait ~60s until you see "Started ConductorApplication"
```
- **UI:** http://localhost:5000
- **API:** http://localhost:8080

---

### Secrets (every terminal)
The worker and the demo trigger read their signing secrets from the environment and refuse to start without them (at least 32 bytes each):
```bash
export IMX_JWT_SECRET=$(python -c "import secrets; print(secrets.token_hex(32))")
export IMX_WORKER_SECRET=$(python -c "import secrets; print(secrets.token_hex(32))")
```
Use the same two values in every terminal below.

---

### Terminal 2 — Register definitions
```bash
pip install requests
python register.py
# Should print: 200 OK for both task and workflow
```

---

### Terminal 3 — Start the secure worker
```bash
python worker.py
# Worker starts polling every 2 seconds
# Leave this running — it shows all security logs live
```

---

### Terminal 4 — Run the demo scenarios
```bash
python demo_trigger.py
```

This fires **4 workflows** in sequence:

| # | Scenario | Expected Result |
|---|---|---|
| 1 | ✅ Valid signed token | Worker processes task — COMPLETED |
| 2 | ❌ Tampered token | Worker REJECTS — FAILED |
| 3 | ❌ Replay attack (same token) | Worker REJECTS — FAILED |
| 4 | ❌ Empty token | Worker REJECTS — FAILED |

Watch **Terminal 3** (worker logs) for real-time security decisions.
Check **http://localhost:5000** (Conductor UI) to see workflow statuses.
Check **`execution_audit.log`** for the full audit trail.

---

## Security Mechanisms Demonstrated

```
Workflow Execution = f(Session + Worker Identity + Authorization Context)
```

1. **Worker Identity Validation** — only trusted worker IDs can process tasks
2. **Session Token Integrity** — HMAC-like signature check on each token
3. **Replay Attack Prevention** — seen tokens are cached and rejected
4. **Authorization Context** — both identity + token must pass before execution
5. **Audit Trail** — every decision (pass/fail) logged with timestamp

---

## Testing

70 pytest tests cover the worker's security gate without needing Conductor or Docker: the 5 demo attacks and their variants, stage ordering, device tokens, and full sessions through `process_task()`. They run in GitHub Actions on every push. The suite found 3 security bugs (a token that skipped session binding, tokens that never expired, and a short hardcoded secret), logged as GitHub Issues and fixed. See [tests/README.md](tests/README.md).

```bash
pip install -r requirements-dev.txt && python -m pytest
```
