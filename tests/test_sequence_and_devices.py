"""Task ordering in validate_task_sequence() and device checks in authenticate_device()."""
import hashlib

import pytest

import worker
from conftest import SESSION, make_token, start_session

STAGES = worker.TASK_TYPES


def device_token(device_id, session_id=SESSION):
    raw = f"{device_id}:{session_id}:{worker.WORKER_SECRET}".encode()
    return hashlib.sha256(raw).hexdigest()[:16]


# --- task sequence ----------------------------------------------------------

def test_first_task_must_be_session_init():
    ok, reason = worker.validate_task_sequence("wf-new", "imx_session_init")
    assert ok, reason


@pytest.mark.parametrize("stage", STAGES[1:])
def test_any_other_first_task_is_rejected(stage):
    ok, reason = worker.validate_task_sequence("wf-new", stage)
    assert not ok
    assert "First task must be" in reason


@pytest.mark.parametrize("done,nxt", list(zip(STAGES, STAGES[1:])))
def test_each_next_stage_in_order_is_allowed(done, nxt):
    worker.session_store["wf-1"] = {"last_completed_task": done}
    ok, reason = worker.validate_task_sequence("wf-1", nxt)
    assert ok, reason


@pytest.mark.parametrize("done,nxt", [
    ("imx_session_init", "imx_content_preparation"),   # skips a stage
    ("imx_session_init", "imx_session_teardown"),      # jumps to the end
    ("imx_sync_command", "imx_device_registration"),   # goes backwards
    ("imx_sync_command", "imx_sync_command"),          # repeats a stage
])
def test_out_of_order_stages_are_rejected(done, nxt):
    worker.session_store["wf-1"] = {"last_completed_task": done}
    ok, reason = worker.validate_task_sequence("wf-1", nxt)
    assert not ok
    assert "sequence violation" in reason


def test_valid_token_is_still_denied_when_the_stage_is_out_of_order():
    start_session("wf-1")
    token = make_token("imx_sync_command")
    ok, reason, _ = worker.authorize_execution(
        {"session_token": token}, "wf-1", "imx_sync_command")
    assert not ok
    assert "sequence violation" in reason


# --- device authentication --------------------------------------------------

@pytest.mark.parametrize("device", sorted(worker.DEVICES))
def test_known_device_with_its_session_token_is_accepted(device):
    assert worker.authenticate_device(device, device_token(device), SESSION)


def test_unknown_device_is_rejected_even_with_a_valid_looking_token():
    assert not worker.authenticate_device("smart_fridge", device_token("smart_fridge"), SESSION)


def test_device_token_from_another_session_is_rejected():
    token = device_token("vr_headset", session_id="other-session")
    assert not worker.authenticate_device("vr_headset", token, SESSION)


def test_another_devices_token_is_rejected():
    assert not worker.authenticate_device("vr_headset", device_token("haptic_suit"), SESSION)


def test_registration_splits_registered_and_rejected_devices():
    init = start_session("wf-1")
    tokens = dict(init["device_tokens"])
    tokens["haptic_suit"] = "0000000000000000"
    out = worker.handle_device_registration(
        {"devices": list(tokens), "device_tokens": tokens}, "wf-1", {})
    assert "haptic_suit" in out["rejected"]
    assert out["registered_count"] == len(tokens) - 1
