"""
Register all task definitions and the IMX workflow in Conductor.
Run once after docker compose up, before starting worker.py
 
Each task receives its own JWT via a dedicated input parameter:
  token_init, token_reg, token_content, token_sync, token_monitor, token_teardown
This allows per-stage JWT verification without reusing the same token.
"""
 
import requests
 
BASE_URL = "http://localhost:8080/api"
 
TASK_DEFS = [
    {
        "name": "imx_session_init",
        "description": "Initialise a secure immersive media session",
        "inputKeys":  ["session_token", "worker_id", "content_id", "devices", "session_id"],
        "outputKeys": ["session_id", "content_id", "devices", "device_tokens", "status"],
        "timeoutSeconds": 60, "responseTimeoutSeconds": 30, "retryCount": 0,
    },
    {
        "name": "imx_device_registration",
        "description": "Authenticate and register all immersive media devices",
        "inputKeys":  ["session_token", "worker_id", "devices", "device_tokens"],
        "outputKeys": ["registered_count", "registered", "rejected", "status"],
        "timeoutSeconds": 60, "responseTimeoutSeconds": 30, "retryCount": 0,
    },
    {
        "name": "imx_content_preparation",
        "description": "Distribute format-specific media assets to each device",
        "inputKeys":  ["session_token", "worker_id"],
        "outputKeys": ["content_id", "assets_count", "total_size_mb", "status"],
        "timeoutSeconds": 120, "responseTimeoutSeconds": 60, "retryCount": 0,
    },
    {
        "name": "imx_sync_command",
        "description": "Issue latency-compensated PLAY command to all devices",
        "inputKeys":  ["session_token", "worker_id"],
        "outputKeys": ["playback_start", "device_count", "sync_commands", "status"],
        "timeoutSeconds": 30, "responseTimeoutSeconds": 15, "retryCount": 0,
    },
    {
        "name": "imx_playback_monitor",
        "description": "Monitor playback health, latency and drift per device",
        "inputKeys":  ["session_token", "worker_id"],
        "outputKeys": ["monitored_devices", "healthy_devices", "telemetry", "status"],
        "timeoutSeconds": 60, "responseTimeoutSeconds": 30, "retryCount": 0,
    },
    {
        "name": "imx_session_teardown",
        "description": "Deregister all devices and close the session",
        "inputKeys":  ["session_token", "worker_id"],
        "outputKeys": ["session_id", "devices_closed", "status"],
        "timeoutSeconds": 30, "responseTimeoutSeconds": 15, "retryCount": 0,
    },
]
 
WORKFLOW_DEF = {
    "name": "imx_multidevice_workflow",
    "description": "Secure Multi-Device Immersive Media Orchestration Pipeline",
    "version": 1,
    "schemaVersion": 2,
    "inputParameters": [
        "worker_id", "content_id", "devices", "session_id",
        "token_init", "token_reg", "token_content",
        "token_sync", "token_monitor", "token_teardown",
    ],
    "tasks": [
        {
            "name": "imx_session_init",
            "taskReferenceName": "init_ref",
            "type": "SIMPLE",
            "inputParameters": {
                "session_token": "${workflow.input.token_init}",
                "worker_id":     "${workflow.input.worker_id}",
                "content_id":    "${workflow.input.content_id}",
                "devices":       "${workflow.input.devices}",
                "session_id":    "${workflow.input.session_id}",
            },
        },
        {
            "name": "imx_device_registration",
            "taskReferenceName": "reg_ref",
            "type": "SIMPLE",
            "inputParameters": {
                "session_token": "${workflow.input.token_reg}",
                "worker_id":     "${workflow.input.worker_id}",
                "devices":       "${init_ref.output.devices}",
                "device_tokens": "${init_ref.output.device_tokens}",
            },
        },
        {
            "name": "imx_content_preparation",
            "taskReferenceName": "content_ref",
            "type": "SIMPLE",
            "inputParameters": {
                "session_token": "${workflow.input.token_content}",
                "worker_id":     "${workflow.input.worker_id}",
            },
        },
        {
            "name": "imx_sync_command",
            "taskReferenceName": "sync_ref",
            "type": "SIMPLE",
            "inputParameters": {
                "session_token": "${workflow.input.token_sync}",
                "worker_id":     "${workflow.input.worker_id}",
            },
        },
        {
            "name": "imx_playback_monitor",
            "taskReferenceName": "monitor_ref",
            "type": "SIMPLE",
            "inputParameters": {
                "session_token": "${workflow.input.token_monitor}",
                "worker_id":     "${workflow.input.worker_id}",
            },
        },
        {
            "name": "imx_session_teardown",
            "taskReferenceName": "teardown_ref",
            "type": "SIMPLE",
            "inputParameters": {
                "session_token": "${workflow.input.token_teardown}",
                "worker_id":     "${workflow.input.worker_id}",
            },
        },
    ],
    "outputParameters": {
        "session_id":         "${init_ref.output.session_id}",
        "devices_registered": "${reg_ref.output.registered_count}",
        "content_status":     "${content_ref.output.status}",
        "sync_status":        "${sync_ref.output.status}",
        "healthy_devices":    "${monitor_ref.output.healthy_devices}",
        "session_closed":     "${teardown_ref.output.status}",
    },
}
 
 
def register():
    print("\n=== IMX Conductor Registration ===\n")
 
    r = requests.post(f"{BASE_URL}/metadata/taskdefs", json=TASK_DEFS)
    print(f"Task definitions ({len(TASK_DEFS)} tasks): HTTP {r.status_code}")
    if r.status_code not in (200, 201):
        print(f"  Warning: {r.text[:200]}")
 
    # Delete old workflow version first to allow re-registration
    requests.delete(f"{BASE_URL}/metadata/workflow/imx_multidevice_workflow/1")
 
    r = requests.post(f"{BASE_URL}/metadata/workflow", json=WORKFLOW_DEF)
    print(f"Workflow definition:              HTTP {r.status_code}")
    if r.status_code not in (200, 201):
        print(f"  Warning: {r.text[:200]}")
 
    print("\n[OK] Registration complete.")
    print("     Now run: python worker.py")
    print("     Then:    python demo_trigger.py\n")
 
 
if __name__ == "__main__":
    register()
 