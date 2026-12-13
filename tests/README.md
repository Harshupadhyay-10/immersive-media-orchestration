# Security tests

pytest suite for the security gate in `worker.py`. It imports the worker and calls its checks and task handlers directly. Conductor is never contacted: the call that reports a task result back to Conductor is replaced with a recorder, so the suite needs no Docker and runs in under a second. `conftest.py` sets random 32-byte secrets. It runs on every push and pull request in [GitHub Actions](../.github/workflows/tests.yml).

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

The suite found 3 bugs. All are **fixed** (#5), and their tests now run as ordinary regression tests.

| ID | Severity | Bug | Fix | Test |
| -- | -------- | --- | --- | ---- |
| [BUG-01](https://github.com/Harshupadhyay-10/immersive-media-orchestration/issues/2) | High | A token with no `session_id` claim skipped session binding | `session_id` is a required claim, an empty value is rejected, and the session is always compared | `test_token_without_session_id_is_rejected_after_init` |
| [BUG-02](https://github.com/Harshupadhyay-10/immersive-media-orchestration/issues/3) | Medium | A token with no `exp` claim never expired (PyJWT only checks `exp` when present) | `jwt.decode()` requires `exp`, `iat`, `jti`, `session_id`, `stage` and `worker_id` | `test_token_without_expiry_is_rejected` |
| [BUG-03](https://github.com/Harshupadhyay-10/immersive-media-orchestration/issues/4) | Medium | The HS256 secret was 19 bytes and hardcoded in `worker.py` and `demo_trigger.py` | Secrets come from `IMX_JWT_SECRET` / `IMX_WORKER_SECRET` (`imx_config.py`), which refuses missing or shorter-than-32-byte values | `test_jwt_secret_meets_hs256_minimum_length`, `test_no_secrets_are_hardcoded` |
