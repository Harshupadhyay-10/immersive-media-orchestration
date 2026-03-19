const STAGES = [
  { label: "Session Initialisation",  detail: "Secure session + device tokens generated" },
  { label: "Device Registration",     detail: "5 devices authenticated via HMAC tokens" },
  { label: "Content Preparation",     detail: "Format-specific assets distributed per device" },
  { label: "Sync Command",            detail: "Latency-compensated PLAY issued to all devices" },
  { label: "Playback Monitoring",     detail: "Real-time health telemetry per device" },
  { label: "Session Teardown",        detail: "Graceful deregister and audit report" },
];

export default function PipelinePanel({ stage, stageName }) {
  return (
    <div style={{ background: "#04101E", padding: "16px 18px", display: "flex",
      flexDirection: "column", gap: 9, overflow: "hidden" }}>

      <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "2.5px",
        color: "#00C896", textTransform: "uppercase", paddingBottom: 9,
        borderBottom: "1px solid rgba(255,255,255,0.07)", flexShrink: 0 }}>
        Netflix Conductor — Workflow Pipeline
      </div>

      {/* Conductor badge */}
      <div style={{ background: "#0C2040", border: "1px solid rgba(245,166,35,0.3)",
        borderRadius: 8, padding: "9px 13px", display: "flex",
        alignItems: "center", gap: 10, flexShrink: 0 }}>
        <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700,
          color: "#F5A623", letterSpacing: 1 }}>CONDUCTOR</div>
        <div style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", flex: 1 }}>
          Orkes Community · localhost:8080
        </div>
        <div style={{ fontFamily: "monospace", fontSize: 9,
          color: stage > 0 ? "#00C896" : "rgba(255,255,255,0.3)",
          transition: "color 0.4s" }}>
          {stage > 0 ? "● RUNNING" : "○ READY"}
        </div>
      </div>

      {/* Stage rows */}
      <div style={{ display: "flex", flexDirection: "column", gap: 5, flex: 1, overflow: "hidden" }}>
        {STAGES.map((s, i) => {
          const done   = i < stage;
          const active = i === stage;

          const border  = done   ? "rgba(0,200,150,0.35)"  : active ? "rgba(59,158,255,0.6)"  : "rgba(255,255,255,0.06)";
          const bg      = done   ? "rgba(0,200,150,0.06)"  : active ? "rgba(59,158,255,0.10)" : "rgba(255,255,255,0.02)";
          const numCol  = done   ? "#00C896"                : active ? "#3B9EFF"               : "rgba(255,255,255,0.2)";
          const txtCol  = done   ? "rgba(255,255,255,0.8)" : active ? "#fff"                  : "rgba(255,255,255,0.25)";
          const badge   = done   ? "DONE"                   : active ? "RUNNING"               : "PENDING";
          const badgeBg = done   ? "rgba(0,200,150,0.15)"  : active ? "rgba(59,158,255,0.18)" : "rgba(255,255,255,0.04)";
          const badgeC  = done   ? "#00C896"                : active ? "#3B9EFF"               : "rgba(255,255,255,0.2)";

          return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 10,
              padding: "9px 12px", borderRadius: 8,
              border: `1px solid ${border}`, background: bg,
              transition: "all 0.5s ease", flexShrink: 0 }}>

              <div style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 700,
                color: numCol, width: 24, flexShrink: 0, transition: "color 0.4s" }}>
                {done ? "✓" : String(i + 1).padStart(2, "0")}
              </div>

              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 500,
                  color: txtCol, transition: "color 0.4s" }}>{s.label}</div>
                {(done || active) && (
                  <div style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", marginTop: 2 }}>
                    {s.detail}
                  </div>
                )}
              </div>

              <div style={{ fontFamily: "monospace", fontSize: 8, padding: "3px 8px",
                borderRadius: 10, background: badgeBg, color: badgeC,
                letterSpacing: 1, flexShrink: 0,
                animation: active ? "stagepulse 1.2s ease-in-out infinite" : "none",
                transition: "all 0.4s" }}>
                {badge}
              </div>
            </div>
          );
        })}
      </div>

      {/* Formula */}
      <div style={{ background: "#0C2040", border: "1px solid rgba(0,200,150,0.2)",
        borderRadius: 8, padding: "10px 14px", flexShrink: 0 }}>
        <div style={{ fontFamily: "monospace", fontSize: 10, color: "#00C896", lineHeight: 1.9 }}>
          Execution <span style={{ color: "rgba(255,255,255,0.35)" }}>= f(</span><br/>
          &nbsp;&nbsp;Session Token + Worker Identity<br/>
          &nbsp;&nbsp;+ Task Sequence + Device Auth<br/>
          <span style={{ color: "rgba(255,255,255,0.35)" }}>)</span>
        </div>
      </div>
    </div>
  );
}