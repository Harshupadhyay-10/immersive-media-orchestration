"""End-to-end through process_task(): what Conductor would receive for each task."""
import worker
from conftest import SESSION, make_token

STAGES = worker.TASK_TYPES


def task(stage, token, workflow_id="wf-1", **inputs):
    return {"taskId": f"t-{stage}", "workflowInstanceId": workflow_id,
            "inputData": {"session_token": token, **inputs}}


def run_valid_session(conductor, workflow_id="wf-1"):
    device_tokens = {}
    for stage in STAGES:
        inputs = {}
        if stage == "imx_device_registration":
            inputs = {"devices": list(worker.DEVICES), "device_tokens": device_tokens}
        worker.process_task(task(stage, make_token(stage), workflow_id, **inputs), stage)
        if stage == "imx_session_init":
            device_tokens = conductor[-1]["output"]["device_tokens"]


def test_full_valid_session_completes_every_stage(conductor):
    run_valid_session(conductor)
    assert [c["status"] for c in conductor] == ["COMPLETED"] * len(STAGES)
    assert conductor[1]["output"]["registered_count"] == len(worker.DEVICES)
    assert conductor[-1]["output"]["status"] == "SESSION_CLOSED"


def test_full_session_is_stored_and_closed_in_the_database(conductor):
    run_valid_session(conductor)
    with worker.get_db() as conn:
        row = conn.execute("SELECT status, closed_at FROM sessions WHERE session_id=?",
                           (SESSION,)).fetchone()
    assert row["status"] == "CLOSED"
    assert row["closed_at"]


def test_rejected_task_is_failed_and_its_handler_never_runs(conductor, monkeypatch):
    ran = []
    monkeypatch.setitem(worker.HANDLERS, "imx_session_init",
                        lambda *a: ran.append(1) or {})
    worker.process_task(task("imx_session_init", make_token("imx_session_init", ttl=-1)),
                        "imx_session_init")
    assert ran == []
    assert conductor[0]["status"] == "FAILED"
    assert conductor[0]["output"]["error"] == "Security validation failed"


def test_replayed_task_fails_without_touching_the_session(conductor):
    token = make_token("imx_session_init")
    worker.process_task(task("imx_session_init", token), "imx_session_init")
    worker.process_task(task("imx_session_init", token, workflow_id="wf-2"), "imx_session_init")
    assert [c["status"] for c in conductor] == ["COMPLETED", "FAILED"]
    assert "wf-2" not in worker.session_store


def test_handler_crash_is_reported_as_failed_not_raised(conductor, monkeypatch):
    def boom(*_):
        raise RuntimeError("disk full")
    monkeypatch.setitem(worker.HANDLERS, "imx_session_init", boom)
    worker.process_task(task("imx_session_init", make_token("imx_session_init")),
                        "imx_session_init")
    assert conductor[0]["status"] == "FAILED"
    assert "disk full" in conductor[0]["output"]["error"]


def test_two_sessions_run_side_by_side_without_mixing(conductor):
    run_valid_session(conductor, "wf-A")
    run_valid_session(conductor, "wf-B")
    assert sum(c["status"] == "COMPLETED" for c in conductor) == 2 * len(STAGES)
