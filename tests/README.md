# Security tests

pytest suite for the security gate in `worker.py`. It imports the worker and calls its checks and task handlers directly. Conductor is never contacted: the call that reports a task result back to Conductor is replaced with a recorder, so the suite needs no Docker and runs in under a second. It runs on every push and pull request in [GitHub Actions](../.github/workflows/tests.yml).

## Run it

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
python -m pytest            # everything
```

## What is covered

| File | What it checks |
| ---- | -------------- |
| `test_jwt_gate.py` | The 5 attacks from the MSc demo (tampered, replayed and expired tokens, rogue workers, stage mismatches), plus tokens signed with another secret, unsigned `alg: none` tokens, malformed tokens, missing `jti`, and tokens from another session |
| `test_sequence_and_devices.py` | Stage ordering (first stage, every valid next stage, skipped, repeated and backwards stages) and per-session device tokens (unknown devices, tokens from another session or device) |
| `test_pipeline.py` | `process_task()` end to end: a full valid session completes all 6 stages and is closed in SQLite; rejected tasks are reported as FAILED and their handler never runs; replays; handler crashes; two sessions side by side |

Each test gets a fresh SQLite database, replay cache and session store.

The suite was checked against deliberately broken code: disabling the replay check and the trusted-worker check makes 7 tests fail.

## Bugs found

Each bug has a test marked `xfail(strict=True)`. It passes while the bug exists. Once the bug is fixed the test reports XPASS and the run fails, which is the reminder to remove the marker so the test becomes a normal regression guard.

| ID | Severity | Bug | Test |
| -- | -------- | --- | ---- |
| BUG-01 | High | A token with no `session_id` claim skips session binding, so a valid token for one session can be crafted to pass the check for any other session | `test_token_without_session_id_is_rejected_after_init` |
| BUG-02 | Medium | A token with no `exp` claim is accepted and never expires; PyJWT only checks `exp` when it is present | `test_token_without_expiry_is_rejected` |
| BUG-03 | Medium | The HS256 secret is 19 bytes (RFC 7518 asks for at least 32) and is hardcoded in `worker.py` rather than read from the environment | `test_jwt_secret_meets_hs256_minimum_length` |
