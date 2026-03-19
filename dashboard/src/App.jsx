import { useState, useEffect, useRef } from "react";
import DevicePanel from "./components/DevicePanel";
import PipelinePanel from "./components/PipelinePanel";
import SecurityPanel from "./components/SecurityPanel";

const WS_URL = "ws://localhost:8765";

const INITIAL_DEVICES = {
  vr_headset:       { name: "VR Headset",       color: "#7AB8F5", status: "WAITING", latency: 0, target: 20 },
  mobile_companion: { name: "Mobile Companion",  color: "#00C896", status: "WAITING", latency: 0, target: 50 },
  haptic_suit:      { name: "Haptic Suit",       color: "#F5A623", status: "WAITING", latency: 0, target: 30 },
  spatial_audio:    { name: "Spatial Audio",     color: "#F5908F", status: "WAITING", latency: 0, target: 10 },
  ambient_display:  { name: "Ambient Display",   color: "#5DE88A", status: "WAITING", latency: 0, target: 100 },
};

export default function App() {
  const [devices, setDevices]               = useState(INITIAL_DEVICES);
  const [stage, setStage]                   = useState(0);
  const [stageName, setStageName]           = useState("Waiting for session...");
  const [sessionsComplete, setSessionsComplete] = useState(0);
  const [attacksBlocked, setAttacksBlocked] = useState(0);
  const [lastAttack, setLastAttack]         = useState(null);
  const [auditLines, setAuditLines]         = useState([]);
  const [connected, setConnected]           = useState(false);
  const ws = useRef(null);

  const addAuditLine = (text) => {
    const time = new Date().toTimeString().slice(0, 8);
    setAuditLines(prev => [...prev.slice(-59), { time, text }]);
  };

  const updateDevice = (id, updates) => {
    setDevices(prev => ({
      ...prev,
      [id]: { ...prev[id], ...updates }
    }));
  };

  useEffect(() => {
    function connect() {
      ws.current = new WebSocket(WS_URL);

      ws.current.onopen = () => setConnected(true);

      ws.current.onclose = () => {
        setConnected(false);
        setTimeout(connect, 2000);
      };

      ws.current.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);

          // Full state sync
          if (msg.type === "state") {
            if (msg.state.devices) {
              setDevices(prev => {
                const updated = { ...prev };
                Object.entries(msg.state.devices).forEach(([id, dev]) => {
                  if (updated[id]) updated[id] = { ...updated[id], ...dev };
                });
                return updated;
              });
            }
            if (msg.state.workflow_stage !== undefined) setStage(msg.state.workflow_stage);
            if (msg.state.stage_name) setStageName(msg.state.stage_name);
            if (msg.state.sessions_completed !== undefined) setSessionsComplete(msg.state.sessions_completed);
            if (msg.state.attacks_blocked !== undefined) setAttacksBlocked(msg.state.attacks_blocked);
            if (msg.state.last_attack !== undefined) setLastAttack(msg.state.last_attack);
            if (msg.state.audit_lines) setAuditLines(msg.state.audit_lines);
            setConnected(true);
            return;
          }

          // Stage change
          if (msg.type === "stage") {
            setStage(msg.stage);
            setStageName(msg.name);
            addAuditLine(`Stage ${msg.stage}: ${msg.name}`);
          }

          // Device registered
          if (msg.type === "device_registered") {
            updateDevice(msg.device, { status: "REGISTERED" });
            addAuditLine(`[OK] ${msg.device} registered`);
          }

          // Device synced
          if (msg.type === "device_synced") {
            updateDevice(msg.device, { status: "SYNCED", latency: msg.latency || 0 });
            addAuditLine(`[SYNC] ${msg.device} synchronised`);
          }

          // Telemetry
          if (msg.type === "telemetry") {
            const target = INITIAL_DEVICES[msg.device]?.target || 50;
            const status = msg.latency > target * 1.5 ? "DEGRADED" : "HEALTHY";
            updateDevice(msg.device, { latency: msg.latency, status });
            addAuditLine(`[MONITOR] ${msg.device} ${msg.latency}ms ${status}`);
          }

          // Attack blocked
          if (msg.type === "attack_blocked") {
            setAttacksBlocked(msg.count);
            setLastAttack(msg.reason);
            addAuditLine(`[BLOCKED] ${msg.reason}`);
            // Clear attack banner after 8s
            setTimeout(() => setLastAttack(null), 8000);
          }

          // Session complete
          if (msg.type === "session_complete") {
            setSessionsComplete(msg.count);
            setStage(0);
            setStageName("Session complete — ready for next");
            setDevices(prev => {
              const reset = { ...prev };
              Object.keys(reset).forEach(id => { reset[id] = { ...reset[id], status: "WAITING", latency: 0 }; });
              return reset;
            });
            addAuditLine(`Session complete (${msg.count} total)`);
          }

          // Individual log lines
          if (msg.type === "log") {
            addAuditLine(msg.text);
          }

        } catch (err) {
          console.error("WS parse error:", err);
        }
      };
    }

    connect();
    return () => ws.current?.close();
  }, []);

  return (
    <div style={{ background: "#04101E", minHeight: "100vh", color: "#fff", fontFamily: "DM Sans, sans-serif" }}>
      {/* Header */}
      <div style={{ background: "#081828", borderBottom: "1px solid rgba(255,255,255,0.07)", padding: "12px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 10, height: 10, borderRadius: "50%", background: connected ? "#00C896" : "#FF4444", boxShadow: connected ? "0 0 12px #00C896" : "none", transition: "all 0.3s" }} />
          <div>
            <div style={{ fontSize: 17, fontWeight: 600 }}>IMX <span style={{ color: "#00C896" }}>Secure</span> Orchestration</div>
            <div style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", letterSpacing: 2 }}>IMMERSIVE MEDIA · NETFLIX CONDUCTOR · SESSION SECURITY</div>
          </div>
          <div style={{ display: "flex", gap: 8, marginLeft: 16 }}>
            {["Immersive Media", "Netflix Conductor", "Session Security"].map((p, i) => (
              <span key={i} style={{ padding: "4px 12px", borderRadius: 20, fontSize: 11, border: `1px solid ${["rgba(59,158,255,0.5)","rgba(245,166,35,0.5)","rgba(0,200,150,0.5)"][i]}`, color: ["#7AB8F5","#F5A623","#00C896"][i], background: ["rgba(59,158,255,0.08)","rgba(245,166,35,0.08)","rgba(0,200,150,0.08)"][i] }}>{p}</span>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 28 }}>
          {[["Sessions", sessionsComplete, "#00C896"], ["Attacks Blocked", attacksBlocked, "#FF4444"], ["Connected", connected ? "YES" : "NO", connected ? "#00C896" : "#FF4444"]].map(([label, val, color]) => (
            <div key={label} style={{ textAlign: "center" }}>
              <div style={{ fontFamily: "monospace", fontSize: 22, fontWeight: 700, color }}>{val}</div>
              <div style={{ fontSize: 9, color: "rgba(255,255,255,0.4)", marginTop: 2 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Main panels */}
      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr 0.9fr", gap: 1, background: "rgba(255,255,255,0.07)", height: "calc(100vh - 65px)" }}>
        <DevicePanel devices={devices} />
        <PipelinePanel stage={stage} stageName={stageName} />
        <SecurityPanel lastAttack={lastAttack} auditLines={auditLines} />
      </div>
    </div>
  );
}