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
  const [demoRunning, setDemoRunning]           = useState(false);
  const prevStage   = useRef(0);
  const attackTimer = useRef(null);
  const esRef       = useRef(null);

  // ── Session timer ──────────────────────────────────────────────────────────
  useEffect(() => {
    const iv = setInterval(() => {
      if (sessionStart) setElapsed(s => s + 1);
    }, 1000);
    return () => clearInterval(iv);
  }, [sessionStart]);

  const fmt = (s) =>
    `${Math.floor(s/60).toString().padStart(2,"0")}:${(s%60).toString().padStart(2,"0")}`;

  // ── Poll demo status every 2s ──────────────────────────────────────────────
  useEffect(() => {
    const iv = setInterval(async () => {
      try {
        const r = await fetch("/demo-status");
        const d = await r.json();
        setDemoRunning(d.running);
      } catch(e) {}
    }, 2000);
    return () => clearInterval(iv);
  }, []);

  // ── Demo control functions ─────────────────────────────────────────────────
  const startDemo = async () => {
    await fetch("/run", { method: "POST" });
    setDemoRunning(true);
  };

  const restartDemo = async () => {
    await fetch("/restart", { method: "POST" });
    setDemoRunning(true);
  };

  const stopDemo = async () => {
    await fetch("/stop", { method: "POST" });
    setDemoRunning(false);
  };

  // ── SSE connection ─────────────────────────────────────────────────────────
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

  // ── Button styles ──────────────────────────────────────────────────────────
  const btnBase = {
    fontFamily: "monospace", fontSize: 11, fontWeight: 700,
    letterSpacing: 1, border: "none", borderRadius: 6,
    padding: "6px 18px", cursor: "pointer", transition: "all 0.25s",
  };

  return (
    <div style={{
      background: "linear-gradient(135deg, #0f172a 0%, #1a3a5c 50%, #0f172a 100%)",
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
        body { overflow: hidden; background: #0f172a; }
        @keyframes stagepulse  { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes attackglow  { 0%,100%{box-shadow:0 0 15px rgba(239,68,68,0.4)} 50%{box-shadow:0 0 35px rgba(239,68,68,0.7)} }
        @keyframes livepulse   { 0%,100%{opacity:1} 50%{opacity:0.5} }
        div::-webkit-scrollbar { width: 3px; }
        div::-webkit-scrollbar-track { background: rgba(255,255,255,0.05); }
        div::-webkit-scrollbar-thumb { background: rgba(96,165,250,0.5); border-radius: 2px; }
      `}</style>

      {/* ── Header ── */}
      <div style={{
        background: "rgba(15,23,42,0.95)",
        borderBottom: "2px solid #3b82f6",
        padding: "10px 24px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: 34, color: "#60a5fa", lineHeight: 1 }}>N</div>
          <div style={{ width: 1, height: 30, background: "#334155" }} />
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: "0.5px" }}>
              IMX <span style={{ color: "#60a5fa" }}>SECURE</span> ORCHESTRATION
            </div>
            <div style={{ fontSize: 9, color: "#64748b", letterSpacing: "2.5px", marginTop: 2 }}>
              IMMERSIVE MEDIA · NETFLIX CONDUCTOR · SESSION SECURITY
            </div>
          </div>
          <div style={{ display: "flex", gap: 7, marginLeft: 10 }}>
            {[
              ["Immersive Media",   "rgba(96,165,250,0.4)",  "#93c5fd"],
              ["Netflix Conductor", "rgba(251,191,36,0.4)",  "#fbbf24"],
              ["Session Security",  "rgba(34,197,94,0.4)",   "#4ade80"],
            ].map(([l, border, color]) => (
              <span key={l} style={{
                padding: "3px 10px", borderRadius: 3, fontSize: 10, fontWeight: 600,
                border: `1px solid ${border}`, color,
                background: "rgba(255,255,255,0.05)",
              }}>{l}</span>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
          {sessionStart && (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontFamily: "monospace", fontSize: 22, fontWeight: 700, color: "#60a5fa", lineHeight: 1 }}>{fmt(elapsed)}</div>
              <div style={{ fontSize: 8, color: "#64748b", marginTop: 2, letterSpacing: "2px" }}>SESSION</div>
            </div>
          )}
          {[
            ["SESSIONS", sessionsComplete, "#fff"],
            ["BLOCKED",  attacksBlocked,  "#f87171"],
          ].map(([l, v, c]) => (
            <div key={l} style={{ textAlign: "center" }}>
              <div style={{ fontFamily: "monospace", fontSize: 22, fontWeight: 700, color: c, lineHeight: 1 }}>{v}</div>
              <div style={{ fontSize: 8, color: "#64748b", marginTop: 2, letterSpacing: "2px" }}>{l}</div>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <div style={{
              width: 8, height: 8, borderRadius: "50%",
              background: connected ? "#22c55e" : "#ef4444",
              boxShadow: connected ? "0 0 8px #22c55e" : "0 0 8px #ef4444",
              animation: "livepulse 2s ease-in-out infinite",
            }} />
            <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700,
              color: connected ? "#22c55e" : "#ef4444", letterSpacing: 1 }}>
              {connected ? "LIVE" : "OFF"}
            </div>
          </div>
        </div>
      </div>

      {/* ── Demo Control Bar ── */}
      <div style={{
        background: "rgba(15,23,42,0.9)",
        borderBottom: "1px solid rgba(255,255,255,0.08)",
        padding: "7px 24px",
        display: "flex", alignItems: "center", gap: 10,
        flexShrink: 0,
      }}>
        <span style={{ fontSize: 9, color: "#475569", letterSpacing: "2px", marginRight: 4 }}>DEMO CONTROL</span>

        {/* START — clears log and resets state */}
        <button
          onClick={startDemo}
          disabled={demoRunning}
          style={{
            ...btnBase,
            background: demoRunning ? "rgba(34,197,94,0.1)" : "#22c55e",
            color:      demoRunning ? "#334155" : "#000",
            cursor:     demoRunning ? "not-allowed" : "pointer",
          }}>
          ▶ START
        </button>

        {/* RESTART — runs again without clearing log */}
        <button
          onClick={restartDemo}
          disabled={demoRunning}
          style={{
            ...btnBase,
            background: demoRunning ? "rgba(96,165,250,0.05)" : "rgba(96,165,250,0.15)",
            color:      demoRunning ? "#334155" : "#60a5fa",
            border:     "1px solid rgba(96,165,250,0.4)",
            cursor:     demoRunning ? "not-allowed" : "pointer",
          }}>
          ↺ RESTART
        </button>

        {/* STOP — kills the process */}
        <button
          onClick={stopDemo}
          disabled={!demoRunning}
          style={{
            ...btnBase,
            background: !demoRunning ? "rgba(239,68,68,0.05)" : "#ef4444",
            color:      !demoRunning ? "#334155" : "#fff",
            cursor:     !demoRunning ? "not-allowed" : "pointer",
          }}>
          ■ STOP
        </button>

        {/* Status dot */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: 6 }}>
          <div style={{
            width: 7, height: 7, borderRadius: "50%",
            background: demoRunning ? "#22c55e" : "#475569",
            boxShadow:  demoRunning ? "0 0 8px #22c55e" : "none",
            transition: "all 0.3s",
          }} />
          <span style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: 1,
            color: demoRunning ? "#22c55e" : "#475569" }}>
            {demoRunning ? "DEMO RUNNING" : "READY"}
          </span>
        </div>

        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 8, color: "#334155" }}>
          START clears log · RESTART keeps history · STOP kills trigger
        </span>
      </div>

      {/* ── Panels ── */}
      <div style={{
        flex: 1, minHeight: 0,
        display: "grid",
        gridTemplateColumns: "1.1fr 1fr 0.9fr",
        gap: 1,
        background: "rgba(255,255,255,0.08)",
      }}>
        <DevicePanel devices={devices} />
        <PipelinePanel stage={stage} stageName={stageName} />
        <SecurityPanel lastAttack={lastAttack} auditLines={auditLines} />
      </div>
    </div>
  );
}
