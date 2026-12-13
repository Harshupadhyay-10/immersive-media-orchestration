"""Shared fixtures for the worker security tests.

The tests import worker.py directly and call its security gate and task
handlers. Conductor is never contacted: complete_task() is replaced with a
recorder, so the suite runs anywhere in a few seconds, including CI.
"""
import os
import sys
import tempfile
import uuid
from datetime import datetime, timedelta, timezone

import jwt
import pytest
import secrets

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

# Secrets come from the environment (imx_config.py). Use random 32-byte ones.
os.environ.setdefault("IMX_JWT_SECRET", secrets.token_hex(32))
os.environ.setdefault("IMX_WORKER_SECRET", secrets.token_hex(32))

# worker.py opens execution_audit.log in the current directory at import time.
# Import it from a scratch directory so a test run never writes into the repo.
_cwd = os.getcwd()
os.chdir(tempfile.mkdtemp(prefix="imx-tests-"))
import worker  # noqa: E402
os.chdir(_cwd)

SESSION = "sess-test-0001"


@pytest.fixture(autouse=True)
def clean_worker(tmp_path, monkeypatch):
    """Fresh database, replay cache and session store for every test."""
    monkeypatch.setattr(worker, "DB_FILE", str(tmp_path / "imx_sessions.db"))
    worker.init_db()
    worker.used_jti_set.clear()
    worker.session_store.clear()
    yield
    worker.used_jti_set.clear()
    worker.session_store.clear()


@pytest.fixture
def conductor(monkeypatch):
    """Records every task result the worker would send back to Conductor."""
    calls = []

    def fake_complete(task_id, workflow_id, output, status="COMPLETED"):
        calls.append({"task_id": task_id, "workflow_id": workflow_id,
                      "output": output, "status": status})

    monkeypatch.setattr(worker, "complete_task", fake_complete)
    return calls


def make_token(stage, session_id=SESSION, worker_id=worker.WORKER_ID,
               secret=worker.JWT_SECRET, algorithm=worker.JWT_ALGORITHM,
               ttl=300, drop=(), **extra):
    """Build a JWT the same way demo_trigger.py does, with knobs for attacks."""
    now = datetime.now(timezone.utc)
    claims = {
        "session_id": session_id,
        "stage": stage,
        "worker_id": worker_id,
        "devices": list(worker.DEVICES),
        "jti": uuid.uuid4().hex,
        "iat": now,
        "exp": now + timedelta(seconds=ttl),
    }
    claims.update(extra)
    for key in drop:
        claims.pop(key, None)
    return jwt.encode(claims, secret, algorithm=algorithm)


def audit_rows(result=None):
    with worker.get_db() as conn:
        sql = "SELECT * FROM jwt_audit"
        args = ()
        if result:
            sql += " WHERE result = ?"
            args = (result,)
        return [dict(r) for r in conn.execute(sql, args)]


def start_session(workflow_id="wf-1", session_id=SESSION):
    """Run the first stage through the gate so later stages have a session."""
    token = make_token("imx_session_init", session_id=session_id)
    ok, reason, claims = worker.authorize_execution(
        {"session_token": token}, workflow_id, "imx_session_init")
    assert ok, reason
    return worker.handle_session_init({}, workflow_id, claims)
