# Secure Session Workflow — Demo Runbook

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

## Talking Points for Demo

- "Traditional Conductor secures at the API layer — any worker can poll any task"
- "My extension enforces security *at the execution session level*"
- "The worker itself is the enforcement point — not the gateway"
- "This closes gaps: task hijacking, replay attacks, unauthorized polling"
- "The audit log provides cryptographically traceable execution evidence"
