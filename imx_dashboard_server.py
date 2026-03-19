"""
IMX Dashboard Server — SSE Edition
Reads execution_audit.log and streams full state to the React dashboard.
Run: python imx_dashboard_server.py
"""

import asyncio, json, os, re
from datetime import datetime
from aiohttp import web

PORT     = 8765
LOG_FILE = "execution_audit.log"
clients  = set()

DEVICE_NAME_MAP = {
    "vr headset":           "vr_headset",
    "mobile companion":     "mobile_companion",
    "haptic suit":          "haptic_suit",
    "spatial audio system": "spatial_audio",
    "ambient led display":  "ambient_display",
}

state = {
    "devices": {
        "vr_headset":       {"name": "VR Headset",      "color": "#7AB8F5", "status": "WAITING", "latency": 0, "target": 20},
        "mobile_companion": {"name": "Mobile Companion", "color": "#00C896", "status": "WAITING", "latency": 0, "target": 50},
        "haptic_suit":      {"name": "Haptic Suit",      "color": "#F5A623", "status": "WAITING", "latency": 0, "target": 30},
        "spatial_audio":    {"name": "Spatial Audio",    "color": "#F5908F", "status": "WAITING", "latency": 0, "target": 10},
        "ambient_display":  {"name": "Ambient Display",  "color": "#5DE88A", "status": "WAITING", "latency": 0, "target": 100},
    },
    "workflow_stage":     0,
    "stage_name":         "Waiting for session...",
    "sessions_completed": 0,
    "attacks_blocked":    0,
    "last_attack":        None,
    "audit_lines":        [],
}

STAGE_NAMES = [
    "Waiting...",
    "Session Initialisation",
    "Device Registration",
    "Content Preparation",
    "Sync Command",
    "Playback Monitoring",
    "Session Teardown",
]
STAGE_KEYS = [
    "imx_session_init",
    "imx_device_registration",
    "imx_content_preparation",
    "imx_sync_command",
    "imx_playback_monitor",
    "imx_session_teardown",
]
STATUS_RANK = {
    "WAITING": 0, "REGISTERED": 1, "CONTENT_READY": 2,
    "SYNCED": 3, "HEALTHY": 4, "DEGRADED": 4,
}


def find_device(text):
    t = text.lower()
    for name, dev_id in DEVICE_NAME_MAP.items():
        if name in t:
            return dev_id
    for dev_id in state["devices"]:
        if dev_id in t:
            return dev_id
    return None


def upgrade(dev_id, new_status, latency=None):
    if dev_id not in state["devices"]:
        return
    cur = STATUS_RANK.get(state["devices"][dev_id]["status"], 0)
    new = STATUS_RANK.get(new_status, 0)
    if new >= cur:
        state["devices"][dev_id]["status"] = new_status
    if latency is not None:
        state["devices"][dev_id]["latency"] = latency


def reset_devices():
    for d in state["devices"].values():
        d["status"]  = "WAITING"
        d["latency"] = 0


def any_device_active():
    return any(d["status"] != "WAITING" for d in state["devices"].values())


def parse(line):
    now = datetime.now().strftime("%H:%M:%S")
    ll  = line.lower()

    # ── Pipeline stage detection ──────────────────────────────────────────────
    for i, key in enumerate(STAGE_KEYS, 1):
        if f"=== gate: {key}" in ll:
            # Never reset devices on gate check
            # Only update stage and name
            state["workflow_stage"] = i
            state["stage_name"]     = STAGE_NAMES[i]
            break

    # ── New valid session created (reset devices only here) ──────────────────
    if "[session] created session" in ll:
        reset_devices()
        print("[SERVER] New session - devices reset")

    # ── Device registered ─────────────────────────────────────────────────────
    # Log format: [DEVICE] [OK] VR Headset registered
    if "[device] [ok]" in ll and "registered" in ll:
        dev_id = find_device(ll)
        if dev_id:
            upgrade(dev_id, "REGISTERED")
            print(f"[SERVER] Registered: {dev_id} -> status={state['devices'][dev_id]['status']}")

    # ── Content distributed ───────────────────────────────────────────────────
    # Log format: [CONTENT] Distributed H265_4K_360 (2400 MB) -> vr_headset
    if "[content] distributed" in ll and "->" in ll:
        after  = ll.split("->")[-1].strip().split()[0]
        dev_id = find_device(after) or find_device(ll)
        if dev_id:
            upgrade(dev_id, "CONTENT_READY")
            print(f"[SERVER] Content ready: {dev_id}")

    # ── Sync command ──────────────────────────────────────────────────────────
    # Log format: [SYNC] PLAY -> vr_headset (target: 20ms, +80ms compensation)
    if "[sync] play ->" in ll:
        dev_id = find_device(ll)
        if dev_id:
            m   = re.search(r"target:\s*(\d+)ms", line)
            lat = int(m.group(1)) if m else 0
            upgrade(dev_id, "SYNCED", lat)
            print(f"[SERVER] Synced: {dev_id} at {lat}ms")

    # ── Playback monitor ──────────────────────────────────────────────────────
    # Log format: [MONITOR] [OK] vr_headset: latency=21ms drift=1.5ms
    if "[monitor]" in ll and "latency=" in ll:
        dev_id = find_device(ll)
        if dev_id:
            m = re.search(r"latency=(\d+\.?\d*)ms", line)
            if m:
                lat    = float(m.group(1))
                target = state["devices"][dev_id]["target"]
                upgrade(dev_id, "HEALTHY" if lat <= target * 1.5 else "DEGRADED", lat)

    # ── Session teardown complete ─────────────────────────────────────────────
    if "[worker] [ok] imx_session_teardown" in ll:
        state["sessions_completed"] += 1
        state["workflow_stage"]      = 0
        state["stage_name"]          = "Session complete - ready for next"
        state["last_attack"]         = None
        # Do NOT reset devices here - keep showing last state
        # Devices reset when next session_init gate fires
        print(f"[SERVER] Session complete #{state['sessions_completed']}")

    # ── Attack blocked ────────────────────────────────────────────────────────
    if "[blocked]" in ll or ("task rejected" in ll and "[error]" in ll):
        reason = line
        if "REJECTED -" in line:
            reason = line.split("REJECTED -")[-1]
        reason = re.sub(r"\[.*?\]", "", reason).strip()[:120]
        if reason:
            state["attacks_blocked"] += 1
            state["last_attack"]      = reason
            print(f"[SERVER] Attack blocked: {reason[:60]}")

    # ── Audit log line ────────────────────────────────────────────────────────
    clean = re.sub(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2},\d+\s+", "", line).strip()
    if clean and len(clean) > 4:
        state["audit_lines"].append({"time": now, "text": clean})
        if len(state["audit_lines"]) > 80:
            state["audit_lines"] = state["audit_lines"][-80:]


async def broadcast():
    if not clients:
        return
    statuses = {k: v["status"] for k,v in state["devices"].items()}
    if any(s != "WAITING" for s in statuses.values()):
        print(f"[BROADCAST] {statuses}", flush=True)
    data = f"data: {json.dumps(state)}\n\n".encode()
    dead = set()
    for resp in list(clients):
        try:
            await resp.write(data)
        except Exception:
            dead.add(resp)
    clients.difference_update(dead)


async def sse_handler(request):
    response = web.StreamResponse()
    response.headers["Content-Type"]                = "text/event-stream"
    response.headers["Cache-Control"]               = "no-cache"
    response.headers["Connection"]                  = "keep-alive"
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["X-Accel-Buffering"]           = "no"
    await response.prepare(request)
    clients.add(response)
    print(f"[SERVER] Client connected ({len(clients)} total)")

    # Send current state immediately
    await response.write(f"data: {json.dumps(state)}\n\n".encode())

    try:
        while True:
            await asyncio.sleep(15)
            await response.write(b": ping\n\n")
    except Exception:
        pass
    finally:
        clients.discard(response)
        print(f"[SERVER] Client disconnected ({len(clients)} total)")

    return response


async def tail_log():
    print(f"[SERVER] Watching {LOG_FILE}...")
    while not os.path.exists(LOG_FILE):
        await asyncio.sleep(0.5)

    with open(LOG_FILE, "r", encoding="utf-8", errors="replace") as f:
        f.seek(0, 2)  # Start from end — only new lines
        while True:
            line = f.readline()
            if line:
                parse(line.rstrip())
                await broadcast()
            else:
                await broadcast()
                await asyncio.sleep(0.5)


async def main():
    app = web.Application()
    app.router.add_get("/events", sse_handler)

    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "0.0.0.0", PORT)
    await site.start()

    print(f"[SERVER] SSE running at http://localhost:{PORT}/events")
    print(f"[SERVER] Watching: {LOG_FILE}")
    await tail_log()


if __name__ == "__main__":
    asyncio.run(main())