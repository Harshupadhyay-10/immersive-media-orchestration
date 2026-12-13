"""JWT checks in verify_jwt(): the 5 attacks from the MSc demo, plus edge cases."""
from datetime import datetime, timedelta, timezone

import jwt
import pytest

import worker
from conftest import SESSION, audit_rows, make_token, start_session

INIT = "imx_session_init"


def gate(token, stage=INIT, workflow_id="wf-1"):
    return worker.verify_jwt(token, stage, workflow_id)


# --- valid path -------------------------------------------------------------

def test_valid_token_passes_and_returns_claims():
    ok, reason, claims = gate(make_token(INIT))
    assert ok, reason
    assert claims["session_id"] == SESSION
    assert claims["stage"] == INIT


def test_valid_token_is_written_to_audit_as_pass():
    gate(make_token(INIT))
    rows = audit_rows("PASS")
    assert len(rows) == 1
    assert rows[0]["stage"] == INIT


@pytest.mark.parametrize("trusted", sorted(worker.TRUSTED_WORKERS))
def test_every_trusted_worker_is_accepted(trusted):
    ok, reason, _ = gate(make_token(INIT, worker_id=trusted))
    assert ok, reason


# --- attack 1: tampered token -----------------------------------------------

def test_tampered_payload_is_rejected():
    header, payload, sig = make_token(INIT).split(".")
    forged = make_token(INIT, worker_id="rogue-worker").split(".")[1]
    ok, reason, _ = gate(f"{header}.{forged}.{sig}")
    assert not ok
    assert "tampered" in reason


def test_token_signed_with_another_secret_is_rejected():
    ok, reason, _ = gate(make_token(INIT, secret="an-attacker-key-that-is-at-least-32-bytes"))
    assert not ok
    assert "signature" in reason.lower()


def test_unsigned_alg_none_token_is_rejected():
    claims = jwt.decode(make_token(INIT), options={"verify_signature": False})
    token = jwt.encode(claims, key=None, algorithm="none")
    ok, _, _ = gate(token)
    assert not ok


@pytest.mark.parametrize("garbage", ["not-a-jwt", "a.b.c", "....", "eyJ"])
def test_malformed_tokens_are_rejected(garbage):
    ok, _, _ = gate(garbage)
    assert not ok


# --- attack 2: replayed token -----------------------------------------------

def test_replayed_token_is_rejected_the_second_time():
    token = make_token(INIT)
    assert gate(token)[0]
    ok, reason, _ = gate(token)
    assert not ok
    assert "replay" in reason.lower()


def test_replay_is_written_to_audit():
    token = make_token(INIT)
    gate(token)
    gate(token)
    assert len(audit_rows("REPLAY")) == 1


def test_token_without_jti_is_rejected():
    ok, reason, _ = gate(make_token(INIT, drop=["jti"]))
    assert not ok
    assert "jti" in reason


# --- attack 3: expired token ------------------------------------------------

def test_expired_token_is_rejected():
    ok, reason, _ = gate(make_token(INIT, ttl=-60))
    assert not ok
    assert "expired" in reason


def test_token_still_inside_its_lifetime_is_accepted():
    ok, reason, _ = gate(make_token(INIT, ttl=5))
    assert ok, reason


# --- attack 4: rogue worker -------------------------------------------------

@pytest.mark.parametrize("rogue", ["rogue-worker", "", "secure-worker-999", "SECURE-WORKER-001"])
def test_untrusted_worker_is_rejected(rogue):
    ok, reason, _ = gate(make_token(INIT, worker_id=rogue))
    assert not ok
    assert "trusted registry" in reason


# --- attack 5: stage mismatch -----------------------------------------------

@pytest.mark.parametrize("wrong_stage", worker.TASK_TYPES[1:])
def test_token_for_another_stage_is_rejected(wrong_stage):
    ok, reason, _ = gate(make_token(wrong_stage), stage=INIT)
    assert not ok
    assert "Stage mismatch" in reason


# --- session binding --------------------------------------------------------

def test_token_from_another_session_is_rejected_after_init():
    start_session("wf-1")
    token = make_token("imx_device_registration", session_id="some-other-session")
    ok, reason, _ = gate(token, stage="imx_device_registration")
    assert not ok
    assert "Session ID mismatch" in reason


def test_empty_token_is_rejected():
    ok, reason, _ = gate("")
    assert not ok
    assert "No JWT" in reason


# --- regression tests for bugs found by this suite --------------------------

def test_token_without_session_id_is_rejected_after_init():
    """BUG-01 (#2): a token with no session_id claim used to skip session binding."""
    start_session("wf-1")
    token = make_token("imx_device_registration", drop=["session_id"])
    ok, reason, _ = gate(token, stage="imx_device_registration")
    assert not ok
    assert "session_id" in reason


def test_token_with_empty_session_id_is_rejected():
    ok, reason, _ = gate(make_token(INIT, session_id=""))
    assert not ok
    assert "session_id" in reason


def test_token_without_expiry_is_rejected():
    """BUG-02 (#3): a token with no exp claim used to be accepted forever."""
    ok, reason, _ = gate(make_token(INIT, drop=["exp"]))
    assert not ok
    assert "exp" in reason


@pytest.mark.parametrize("claim", ["iat", "stage", "worker_id"])
def test_token_missing_any_required_claim_is_rejected(claim):
    ok, reason, _ = gate(make_token(INIT, drop=[claim]))
    assert not ok
    assert claim in reason


def test_jwt_secret_meets_hs256_minimum_length():
    """BUG-03 (#4): the secret was 19 bytes and hardcoded in worker.py."""
    assert len(worker.JWT_SECRET.encode()) >= 32


@pytest.mark.parametrize("value", ["", "too-short", "x" * 31])
def test_config_refuses_missing_or_short_secrets(monkeypatch, value):
    import imx_config
    monkeypatch.setenv("IMX_JWT_SECRET", value)
    with pytest.raises(RuntimeError, match="IMX_JWT_SECRET"):
        imx_config.load_secret("IMX_JWT_SECRET")


@pytest.mark.parametrize("path", ["worker.py", "demo_trigger.py"])
def test_no_secrets_are_hardcoded(path):
    import os
    source = open(os.path.join(os.path.dirname(os.path.dirname(__file__)), path)).read()
    assert "imx-jwt-secret-2025" not in source
    assert "msc-demo-secret-2024" not in source
