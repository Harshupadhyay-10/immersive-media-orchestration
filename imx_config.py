"""Secrets shared by the worker and the demo trigger.

Both are read from the environment, never from source code, and must be at
least 32 bytes (RFC 7518 section 3.2 asks for a key at least as long as the
HS256 hash output). Generate one with:

    python -c "import secrets; print(secrets.token_hex(32))"

then export IMX_JWT_SECRET and IMX_WORKER_SECRET in every terminal that runs
worker.py, demo_trigger.py or imx_dashboard_server.py.
"""
import os

MIN_SECRET_BYTES = 32


def load_secret(name: str) -> str:
    value = os.environ.get(name, "")
    if len(value.encode()) < MIN_SECRET_BYTES:
        raise RuntimeError(
            f"{name} must be set to a secret of at least {MIN_SECRET_BYTES} bytes. "
            'Generate one with: python -c "import secrets; print(secrets.token_hex(32))"'
        )
    return value


JWT_SECRET = load_secret("IMX_JWT_SECRET")
WORKER_SECRET = load_secret("IMX_WORKER_SECRET")
