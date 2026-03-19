"""
IMX Dashboard Server
====================
Run this alongside imx_worker.py.
It reads imx_audit.log in real-time and broadcasts
events to the browser dashboard via WebSocket.

Install: pip install websockets watchdog
Run:     python imx_dashboard_server.py
Then open: imx_dashboard.html in your browser
"""

import asyncio
import json
import os
import time
import re
import threading
import websockets
from datetime import datetime

LOG_FILE  = "execution_audit.log"
WS_PORT   = 8765
clients   = set()

#  State that the dashboard tracks 
state = {
    "devices": {
        "vr_headset":        {"name": "VR Headset",          "color": "#7AB8F5", "status": "WAITING", "latency": 0,  "target": 20},
        "mobile_companion":  {"name": "Mobile Companion",    "color": "#00C896", "status": "WAITING", "latency": 0,  "target": 50},
        "haptic_suit":       {"name": "Haptic Suit",         "color": "#F5A623", "status": "WAITING", "latency": 0,  "target": 30},
        "spatial_audio":     {"name": "Spatial Audio",       "color": "#F5908F", "status": "WAITING", "latency": 0,  "target": 10},
        "ambient_display":   {"name": "Ambient Display",     "color": "#5DE88A", "status": "WAITING", "latency": 0,  "target": 100},
    },
    "workflow_stage": 0,   # 0-6
    "stage_name": "Waiting for session...",
    "sessions_completed": 0,
    "attacks_blocked": 0,
    "last_attack": None,
    "audit_lines": [],
    "active": False,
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

#  Parse log lines into events 
def parse_log_line(line: str):
    events = []
    now = datetime.now().strftime("%H:%M:%S")

    if "[SECURITY] === Gate: imx_session_init" in line:
        state["workflow_stage"] = 1
        state["stage_name"] = STAGE_NAMES[1]
        state["active"] = True
        for d in state["devices"].values():
            d["status"] = "WAITING"
        events.append({"type": "stage", "stage": 1, "name": STAGE_NAMES[1]})

    elif "[SECURITY] === Gate: imx_device_registration" in line:
        state["workflow_stage"] = 2
        state["stage_name"] = STAGE_NAMES[2]
        events.append({"type": "stage", "stage": 2, "name": STAGE_NAMES[2]})

    elif "[SECURITY] === Gate: imx_content_preparation" in line:
        state["workflow_stage"] = 3
        state["stage_name"] = STAGE_NAMES[3]
        events.append({"type": "stage", "stage": 3, "name": STAGE_NAMES[3]})

    elif "[SECURITY] === Gate: imx_sync_command" in line:
        state["workflow_stage"] = 4
        state["stage_name"] = STAGE_NAMES[4]
        events.append({"type": "stage", "stage": 4, "name": STAGE_NAMES[4]})

    elif "[SECURITY] === Gate: imx_playback_monitor" in line:
        state["workflow_stage"] = 5
        state["stage_name"] = STAGE_NAMES[5]
        events.append({"type": "stage", "stage": 5, "name": STAGE_NAMES[5]})

    elif "[SECURITY] === Gate: imx_session_teardown" in line:
        state["workflow_stage"] = 6
        state["stage_name"] = STAGE_NAMES[6]
        events.append({"type": "stage", "stage": 6, "name": STAGE_NAMES[6]})

    elif "[SECURITY] === AUTHORISED:" in line:
        events.append({"type": "authorised"})

    elif "[DEVICE] [OK]" in line:
        for dev_id in state["devices"]:
            if dev_id in line:
                state["devices"][dev_id]["status"] = "REGISTERED"
                events.append({"type": "device_registered", "device": dev_id})

    elif "[SYNC] Issued PLAY ->" in line:
        for dev_id in state["devices"]:
            if dev_id in line:
                state["devices"][dev_id]["status"] = "SYNCED"
                m = re.search(r"latency target: (\d+)ms", line)
                if m:
                    state["devices"][dev_id]["latency"] = int(m.group(1))
                events.append({"type": "device_synced", "device": dev_id})

    elif "[MONITOR]" in line and "latency=" in line:
        for dev_id in state["devices"]:
            if dev_id in line:
                m = re.search(r"latency=(\d+\.?\d*)ms", line)
                if m:
                    lat = float(m.group(1))
                    state["devices"][dev_id]["latency"] = lat
                    state["devices"][dev_id]["status"] = (
                        "HEALTHY" if lat <= state["devices"][dev_id]["target"] * 1.5
                        else "DEGRADED"
                    )
                    events.append({"type": "telemetry", "device": dev_id, "latency": lat})

    elif "[WORKER] [OK] imx_session_teardown" in line:
        state["sessions_completed"] += 1
        state["workflow_stage"] = 0
        state["stage_name"] = "Session complete"
        state["active"] = False
        for d in state["devices"].values():
            d["status"] = "WAITING"
        events.append({"type": "session_complete", "count": state["sessions_completed"]})

    elif "[BLOCKED]" in line or "TASK REJECTED" in line:
        reason = line.split("REJECTED -")[-1].strip() if "REJECTED" in line else line.strip()
        reason = reason.replace("[ERROR]","").replace("[SECURITY]","").strip()
        state["attacks_blocked"] += 1
        state["last_attack"] = reason
        events.append({
            "type": "attack_blocked",
            "reason": reason,
            "count": state["attacks_blocked"],
        })

    elif "[CONTENT] Distributed" in line:
        m = re.search(r"Distributed (\S+) \((\d+) MB\) -> (\S+)", line)
        if m:
            events.append({
                "type": "content_distributed",
                "format": m.group(1),
                "size": m.group(2),
                "device": m.group(3),
            })
            if m.group(3) in state["devices"]:
                state["devices"][m.group(3)]["status"] = "CONTENT_READY"

    # Always add to audit feed
    clean = re.sub(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2},\d+ ", "", line).strip()
    if clean and len(clean) > 5:
        state["audit_lines"].append({"time": now, "text": clean})
        if len(state["audit_lines"]) > 60:
            state["audit_lines"] = state["audit_lines"][-60:]
        events.append({"type": "log", "time": now, "text": clean})

    return events


#  Watch log file and broadcast events 
async def broadcast(msg: dict):
    if clients:
        data = json.dumps(msg)
        await asyncio.gather(*[c.send(data) for c in list(clients)], return_exceptions=True)


async def tail_log():
    """Tail the audit log file and broadcast events."""
    print(f"[SERVER] Watching {LOG_FILE}...")

    # Wait for file to exist
    while not os.path.exists(LOG_FILE):
        await asyncio.sleep(1)

    with open(LOG_FILE, "r", encoding="utf-8", errors="replace") as f:
        f.seek(0, 2)  # seek to end
        while True:
            line = f.readline()
            if line:
                events = parse_log_line(line.rstrip())
                for ev in events:
                    await broadcast(ev)
                # Also broadcast full state periodically
                await broadcast({"type": "state", "state": state})
            else:
                # Send heartbeat with full state every 2s
                await broadcast({"type": "state", "state": state})
                await asyncio.sleep(0.5)


#  WebSocket handler 
async def handler(websocket):
    clients.add(websocket)
    print(f"[SERVER] Client connected ({len(clients)} total)")
    try:
        # Send current state immediately on connect
        await websocket.send(json.dumps({"type": "state", "state": state}))
        await websocket.wait_closed()
    finally:
        clients.discard(websocket)
        print(f"[SERVER] Client disconnected ({len(clients)} total)")


async def main():
    print(f"[SERVER] IMX Dashboard WebSocket server starting on ws://localhost:{WS_PORT}")
    print(f"[SERVER] Open imx_dashboard.html in your browser")
    async with websockets.serve(handler, "localhost", WS_PORT):
        await tail_log()


if __name__ == "__main__":
    asyncio.run(main())