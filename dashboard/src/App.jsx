import { useState, useEffect, useRef } from "react";
import DevicePanel from "./components/DevicePanel";
import PipelinePanel from "./components/PipelinePanel";
import SecurityPanel from "./components/SecurityPanel";

const INITIAL_DEVICES = {
  vr_headset:       { name: "VR Headset",      status: "WAITING", latency: 0, target: 20 },
  mobile_companion: { name: "Mobile Companion", status: "WAITING", latency: 0, target: 50 },
  haptic_suit:      { name: "Haptic Suit",      status: "WAITING", latency: 0, target: 30 },
  spatial_audio:    { name: "Spatial Audio",    status: "WAITING", latency: 0, target: 10 },
  ambient_display:  { name: "Ambient Display",  status: "WAITING", latency: 0, target: 100 },
};

export default function App() {
  const [devices, setDevices]                   = useState(INITIAL_DEVICES);
  const [stage, setStage]                       = useState(0);
  const [stageName, setStageName]               = useState("Waiting...");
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

  useEffect(() => {
    const iv = setInterval(() => {
      if (sessionStart) setElapsed(s => s + 1);
    }, 1000);
    return () => clearInterval(iv);
  }, [sessionStart]);

  const fmt = (s) =>
    `${Math.floor(s/60).toString().padStart(2,"0")}:${(s%60).toString().padStart(2,"0")}`;

  useEffect(() => {
    function connect() {
      if (esRef.current) esRef.current.close();
      const es = new EventSource("/events");
      esRef.current = es;
      es.onopen  = () => setConnected(true);
      es.onerror = () => { setConnected(false); es.close(); setTimeout(connect, 2000); };
      es.onmessage = (e) => {
        try {
          const s = JSON.parse(e.data);
          if (s.devices) {
            setDevices({
              vr_headset:       { ...INITIAL_DEVICES.vr_headset,       status: s.devices.vr_headset?.status       || "WAITING", latency: s.devices.vr_headset?.latency       || 0 },
              mobile_companion: { ...INITIAL_DEVICES.mobile_companion, status: s.devices.mobile_companion?.status || "WAITING", latency: s.devices.mobile_companion?.latency || 0 },
              haptic_suit:      { ...INITIAL_DEVICES.haptic_suit,      status: s.devices.haptic_suit?.status      || "WAITING", latency: s.devices.haptic_suit?.latency      || 0 },
              spatial_audio:    { ...INITIAL_DEVICES.spatial_audio,    status: s.devices.spatial_audio?.status    || "WAITING", latency: s.devices.spatial_audio?.latency    || 0 },
              ambient_display:  { ...INITIAL_DEVICES.ambient_display,  status: s.devices.ambient_display?.status  || "WAITING", latency: s.devices.ambient_display?.latency  || 0 },
            });
          }
          if (s.workflow_stage !== undefined) {
            if (s.workflow_stage === 1 && prevStage.current === 0) { setSessionStart(Date.now()); setElapsed(0); }
            if (s.workflow_stage === 0 && prevStage.current > 0)   { setSessionStart(null); setElapsed(0); }
            prevStage.current = s.workflow_stage;
            setStage(s.workflow_stage);
          }
          if (s.stage_name)                setStageName(s.stage_name);
          if (s.sessions_completed != null) setSessionsComplete(s.sessions_completed);
          if (s.attacks_blocked != null)    setAttacksBlocked(s.attacks_blocked);
          if (s.last_attack !== undefined) {
            setLastAttack(s.last_attack);
            if (s.last_attack) {
              clearTimeout(attackTimer.current);
              attackTimer.current = setTimeout(() => setLastAttack(null), 8000);
            }
          }
          if (s.audit_lines?.length) setAuditLines([...s.audit_lines]);
          setConnected(true);
        } catch(err) { console.error(err); }
      };
    }
    connect();
    return () => esRef.current?.close();
  }, []);

  return (
    <div style={{
      background: "#141414",
      height: "100vh",
      color: "#fff",
      fontFamily: "'DM Sans','Helvetica Neue',Arial,sans-serif",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { overflow: hidden; background: #141414; }
        @keyframes stagepulse  { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes attackglow  { 0%,100%{box-shadow:0 0 15px rgba(229,9,20,0.3)} 50%{box-shadow:0 0 30px rgba(229,9,20,0.6)} }
        @keyframes nfpulse     { 0%,100%{opacity:1} 50%{opacity:0.5} }
        div::-webkit-scrollbar { width: 3px; }
        div::-webkit-scrollbar-track { background: #111; }
        div::-webkit-scrollbar-thumb { background: #E50914; border-radius: 2px; }
      `}</style>

      {/* ── Header ── */}
      <div style={{
        background: "#000",
        borderBottom: "2px solid #E50914",
        padding: "10px 24px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{
            fontFamily: "'Bebas Neue',sans-serif",
            fontSize: 34, color: "#E50914", lineHeight: 1,
          }}>N</div>
          <div style={{ width: 1, height: 30, background: "#333" }} />
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: "0.5px" }}>
              IMX <span style={{ color: "#E50914" }}>SECURE</span> ORCHESTRATION
            </div>
            <div style={{ fontSize: 9, color: "#555", letterSpacing: "2.5px", marginTop: 2 }}>
              IMMERSIVE MEDIA · NETFLIX CONDUCTOR · SESSION SECURITY
            </div>
          </div>
          <div style={{ display: "flex", gap: 7, marginLeft: 10 }}>
            {[
              ["Immersive Media",   "rgba(229,9,20,0.4)",   "#ff6b6b"],
              ["Netflix Conductor", "rgba(229,9,20,0.7)",   "#E50914"],
              ["Session Security",  "rgba(255,255,255,0.2)","rgba(255,255,255,0.6)"],
            ].map(([l, border, color]) => (
              <span key={l} style={{
                padding: "3px 10px", borderRadius: 3, fontSize: 10, fontWeight: 600,
                border: `1px solid ${border}`, color, background: "rgba(0,0,0,0.4)",
              }}>{l}</span>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
          {sessionStart && (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontFamily: "monospace", fontSize: 22, fontWeight: 700, color: "#E50914", lineHeight: 1 }}>{fmt(elapsed)}</div>
              <div style={{ fontSize: 8, color: "#555", marginTop: 2, letterSpacing: "2px" }}>SESSION</div>
            </div>
          )}
          {[
            ["SESSIONS", sessionsComplete, "#fff"],
            ["BLOCKED",  attacksBlocked,  "#E50914"],
          ].map(([l, v, c]) => (
            <div key={l} style={{ textAlign: "center" }}>
              <div style={{ fontFamily: "monospace", fontSize: 22, fontWeight: 700, color: c, lineHeight: 1 }}>{v}</div>
              <div style={{ fontSize: 8, color: "#555", marginTop: 2, letterSpacing: "2px" }}>{l}</div>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <div style={{
              width: 8, height: 8, borderRadius: "50%",
              background: connected ? "#22c55e" : "#E50914",
              boxShadow: connected ? "0 0 8px #22c55e" : "0 0 8px #E50914",
              animation: "nfpulse 2s ease-in-out infinite",
            }} />
            <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700,
              color: connected ? "#22c55e" : "#E50914", letterSpacing: 1 }}>
              {connected ? "LIVE" : "OFF"}
            </div>
          </div>
        </div>
      </div>

      {/* ── Panels — same grid as working version ── */}
      <div style={{
        flex: 1, minHeight: 0,
        display: "grid",
        gridTemplateColumns: "1.1fr 1fr 0.9fr",
        gap: 1,
        background: "#222",
      }}>
        <DevicePanel devices={devices} />
        <PipelinePanel stage={stage} stageName={stageName} />
        <SecurityPanel lastAttack={lastAttack} auditLines={auditLines} />
      </div>
    </div>
  );
}