import { useState, useEffect, useRef } from "react";
import DevicePanel from "./components/DevicePanel";
import PipelinePanel from "./components/PipelinePanel";
import SecurityPanel from "./components/SecurityPanel";

const INITIAL_DEVICES = {
  vr_headset:       { name: "VR Headset",      color: "#7AB8F5", status: "WAITING", latency: 0, target: 20 },
  mobile_companion: { name: "Mobile Companion", color: "#00C896", status: "WAITING", latency: 0, target: 50 },
  haptic_suit:      { name: "Haptic Suit",      color: "#F5A623", status: "WAITING", latency: 0, target: 30 },
  spatial_audio:    { name: "Spatial Audio",    color: "#F5908F", status: "WAITING", latency: 0, target: 10 },
  ambient_display:  { name: "Ambient Display",  color: "#5DE88A", status: "WAITING", latency: 0, target: 100 },
};

export default function App() {
  const [devices, setDevices]                   = useState(INITIAL_DEVICES);
  const [stage, setStage]                       = useState(0);
  const [stageName, setStageName]               = useState("Waiting for session...");
  const [sessionsComplete, setSessionsComplete] = useState(0);
  const [attacksBlocked, setAttacksBlocked]     = useState(0);
  const [lastAttack, setLastAttack]             = useState(null);
  const [auditLines, setAuditLines]             = useState([]);
  const [connected, setConnected]               = useState(false);
  const [sessionStart, setSessionStart]         = useState(null);
  const [elapsed, setElapsed]                   = useState(0);
  const prevStage   = useRef(0);
  const attackTimer = useRef(null);
  const esRef       = useRef(null);

  // Session timer
  useEffect(() => {
    const iv = setInterval(() => {
      if (sessionStart) setElapsed(s => s + 1);
    }, 1000);
    return () => clearInterval(iv);
  }, [sessionStart]);

  const fmt = (s) =>
    `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;

  useEffect(() => {
    function connect() {
      if (esRef.current) esRef.current.close();

      const es = new EventSource("/events");
      esRef.current = es;

      es.onopen = () => {
        setConnected(true);
        console.log("[SSE] Connected");
      };

      es.onerror = () => {
        setConnected(false);
        es.close();
        setTimeout(connect, 2000);
      };

      es.onmessage = (e) => {
        try {
          const s = JSON.parse(e.data);

          // Apply device statuses directly from server
          if (s.devices) {
            setDevices({
              vr_headset:       { ...INITIAL_DEVICES.vr_headset,       status: s.devices.vr_headset?.status       || "WAITING", latency: s.devices.vr_headset?.latency       || 0 },
              mobile_companion: { ...INITIAL_DEVICES.mobile_companion, status: s.devices.mobile_companion?.status || "WAITING", latency: s.devices.mobile_companion?.latency || 0 },
              haptic_suit:      { ...INITIAL_DEVICES.haptic_suit,      status: s.devices.haptic_suit?.status      || "WAITING", latency: s.devices.haptic_suit?.latency      || 0 },
              spatial_audio:    { ...INITIAL_DEVICES.spatial_audio,    status: s.devices.spatial_audio?.status    || "WAITING", latency: s.devices.spatial_audio?.latency    || 0 },
              ambient_display:  { ...INITIAL_DEVICES.ambient_display,  status: s.devices.ambient_display?.status  || "WAITING", latency: s.devices.ambient_display?.latency  || 0 },
            });
          }

          // Stage + session timer
          if (s.workflow_stage !== undefined) {
            const newStage = s.workflow_stage;
            if (newStage === 1 && prevStage.current === 0) {
              setSessionStart(Date.now());
              setElapsed(0);
            }
            if (newStage === 0 && prevStage.current > 0) {
              setSessionStart(null);
              setElapsed(0);
            }
            prevStage.current = newStage;
            setStage(newStage);
          }

          if (s.stage_name)                setStageName(s.stage_name);
          if (s.sessions_completed != null) setSessionsComplete(s.sessions_completed);
          if (s.attacks_blocked != null)    setAttacksBlocked(s.attacks_blocked);

          // Attack banner — auto-clear after 8s
          if (s.last_attack !== undefined) {
            setLastAttack(s.last_attack);
            if (s.last_attack) {
              clearTimeout(attackTimer.current);
              attackTimer.current = setTimeout(() => setLastAttack(null), 8000);
            }
          }

          if (s.audit_lines?.length) setAuditLines([...s.audit_lines]);

          setConnected(true);
        } catch (err) {
          console.error("[SSE] Parse error:", err);
        }
      };
    }

    connect();
    return () => esRef.current?.close();
  }, []);

  return (
    <div style={{ background: "#04101E", height: "100vh", color: "#fff",
      fontFamily: "'DM Sans',sans-serif", display: "flex",
      flexDirection: "column", overflow: "hidden" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&family=Space+Mono:wght@400;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { overflow: hidden; }
        @keyframes pulse2s {
          0%,100% { box-shadow: 0 0 0 3px rgba(0,200,150,0.2), 0 0 8px #00C896; }
          50%      { box-shadow: 0 0 0 7px rgba(0,200,150,0.05), 0 0 22px #00C896; }
        }
        @keyframes attackpulse {
          0%,100% { background: rgba(255,68,68,0.12); }
          50%      { background: rgba(255,68,68,0.28); }
        }
        @keyframes stagepulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
      `}</style>

      {/* ── Header ── */}
      <div style={{ background: "#081828", borderBottom: "1px solid rgba(255,255,255,0.07)",
        padding: "10px 24px", display: "flex", alignItems: "center",
        justifyContent: "space-between", flexShrink: 0 }}>

        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 10, height: 10, borderRadius: "50%",
            background: connected ? "#00C896" : "#FF4444",
            animation: connected ? "pulse2s 2s ease-in-out infinite" : "none",
            transition: "background 0.3s" }} />
          <div>
            <div style={{ fontSize: 17, fontWeight: 600 }}>
              IMX <span style={{ color: "#00C896" }}>Secure</span> Orchestration
            </div>
            <div style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", letterSpacing: "2.5px", marginTop: 1 }}>
              IMMERSIVE MEDIA · NETFLIX CONDUCTOR · SESSION-BOUND SECURITY
            </div>
          </div>
          <div style={{ display: "flex", gap: 7, marginLeft: 12 }}>
            {[
              ["Immersive Media",   "rgba(59,158,255,0.5)",  "#7AB8F5", "rgba(59,158,255,0.08)"],
              ["Netflix Conductor", "rgba(245,166,35,0.5)",  "#F5A623", "rgba(245,166,35,0.08)"],
              ["Session Security",  "rgba(0,200,150,0.5)",   "#00C896", "rgba(0,200,150,0.08)"],
            ].map(([l, b, c, bg]) => (
              <span key={l} style={{ padding: "4px 11px", borderRadius: 20, fontSize: 11,
                border: `1px solid ${b}`, color: c, background: bg }}>{l}</span>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
          {sessionStart && (
            <div style={{ textAlign: "center", background: "rgba(0,200,150,0.08)",
              border: "1px solid rgba(0,200,150,0.25)", borderRadius: 8, padding: "4px 14px" }}>
              <div style={{ fontFamily: "monospace", fontSize: 20, fontWeight: 700,
                color: "#00C896", lineHeight: 1 }}>{fmt(elapsed)}</div>
              <div style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", marginTop: 2 }}>SESSION TIME</div>
            </div>
          )}
          {[
            ["Sessions",        sessionsComplete,       "#00C896"],
            ["Attacks Blocked", attacksBlocked,         "#FF4444"],
            ["Live",            connected ? "YES":"NO", connected ? "#00C896" : "#FF4444"],
          ].map(([l, v, c]) => (
            <div key={l} style={{ textAlign: "center" }}>
              <div style={{ fontFamily: "monospace", fontSize: 22, fontWeight: 700,
                color: c, lineHeight: 1 }}>{v}</div>
              <div style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", marginTop: 3 }}>{l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Panels ── */}
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: "1.1fr 1fr 0.9fr",
        gap: 1, background: "rgba(255,255,255,0.06)", minHeight: 0 }}>
        <DevicePanel devices={devices} />
        <PipelinePanel stage={stage} stageName={stageName} />
        <SecurityPanel lastAttack={lastAttack} auditLines={auditLines} />
      </div>
    </div>
  );
}