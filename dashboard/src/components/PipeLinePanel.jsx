const STAGES = [
  "Session Initialisation",
  "Device Registration",
  "Content Preparation",
  "Sync Command",
  "Playback Monitoring",
  "Session Teardown",
];

export default function PipelinePanel({ stage, stageName }) {
  return (
    <div style={{ background: "#04101E", padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10, overflow: "hidden" }}>
      <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: 2.5, color: "#00C896", textTransform: "uppercase", paddingBottom: 9, borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
        Netflix Conductor — Workflow Pipeline
      </div>

      {/* Conductor badge */}
      <div style={{ background: "#0C2040", border: "1px solid rgba(245,166,35,0.25)", borderRadius: 8, padding: "9px 12px", display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, color: "#F5A623", letterSpacing: 1 }}>CONDUCTOR</div>
        <div style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", flex: 1 }}>Orkes Community · localhost:8080</div>
        <div style={{ fontFamily: "monospace", fontSize: 9, color: "#00C896" }}>{stage > 0 ? "RUNNING" : "READY"}</div>
      </div>

      {/* Stage list */}
      {STAGES.map((name, i) => {
        const done   = i < stage;
        const active = i === stage;
        const border = done ? "rgba(0,200,150,0.3)" : active ? "rgba(59,158,255,0.5)" : "rgba(255,255,255,0.07)";
        const bg     = done ? "rgba(0,200,150,0.05)" : active ? "rgba(59,158,255,0.08)" : "rgba(255,255,255,0.02)";
        const numCol = done ? "#00C896" : active ? "#3B9EFF" : "rgba(255,255,255,0.25)";
        const txtCol = done ? "rgba(255,255,255,0.75)" : active ? "#fff" : "rgba(255,255,255,0.3)";
        const badge  = done ? "DONE" : active ? "RUNNING" : "PENDING";
        const badgeBg = done ? "rgba(0,200,150,0.15)" : active ? "rgba(59,158,255,0.15)" : "rgba(255,255,255,0.05)";
        const badgeCol = done ? "#00C896" : active ? "#3B9EFF" : "rgba(255,255,255,0.2)";

        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 8, border: `1px solid ${border}`, background: bg, transition: "all 0.5s" }}>
            <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, color: numCol, width: 22, flexShrink: 0 }}>
              {String(i + 1).padStart(2, "0")}
            </div>
            <div style={{ fontSize: 12, fontWeight: 500, flex: 1, color: txtCol }}>{name}</div>
            <div style={{ fontFamily: "monospace", fontSize: 8, padding: "3px 7px", borderRadius: 10, background: badgeBg, color: badgeCol, letterSpacing: 1 }}>
              {badge}
            </div>
          </div>
        );
      })}

      {/* Formula */}
      <div style={{ background: "#0C2040", border: "1px solid rgba(0,200,150,0.2)", borderRadius: 8, padding: "11px 14px", marginTop: "auto" }}>
        <div style={{ fontFamily: "monospace", fontSize: 10, color: "#00C896", lineHeight: 1.9 }}>
          Execution <span style={{ color: "rgba(255,255,255,0.4)" }}>=</span> f(<br />
          &nbsp;&nbsp;Session Token + Worker Identity<br />
          &nbsp;&nbsp;+ Task Sequence + Device Auth<br />
          )
        </div>
      </div>
    </div>
  );
}