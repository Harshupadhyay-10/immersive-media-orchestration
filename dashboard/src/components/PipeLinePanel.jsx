const STAGES = [
  { label: "Session Initialisation",  detail: "Secure session + HMAC tokens generated" },
  { label: "Device Registration",     detail: "5 devices authenticated against session" },
  { label: "Content Preparation",     detail: "Format-specific assets distributed" },
  { label: "Sync Command",            detail: "PLAY issued to all devices" },
  { label: "Playback Monitoring",     detail: "Real-time latency + health telemetry" },
  { label: "Session Teardown",        detail: "Deregister + cryptographic audit" },
];

export default function PipelinePanel({ stage }) {
  return (
    <div style={{ background:"rgba(15,23,42,0.8)", padding:"16px 18px", display:"flex", flexDirection:"column", gap:9, overflow:"hidden" }}>

      <div style={{ flexShrink:0 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
          <div style={{ width:3, height:16, background:"#fbbf24", borderRadius:2, flexShrink:0 }} />
          <div style={{ fontFamily:"'Bebas Neue',sans-serif", fontSize:16, letterSpacing:3, color:"#fff" }}>
            WORKFLOW PIPELINE
          </div>
        </div>
        <div style={{ fontSize:9, color:"#64748b", paddingLeft:11 }}>
          Netflix Conductor · Orkes Community · localhost:8080
        </div>
      </div>

      {/* Conductor badge */}
      <div style={{
        background:"rgba(251,191,36,0.08)", border:"1px solid rgba(251,191,36,0.25)",
        borderTop:"2px solid #fbbf24", borderRadius:6,
        padding:"9px 14px", display:"flex", alignItems:"center",
        justifyContent:"space-between", flexShrink:0,
      }}>
        <div style={{ fontFamily:"'Bebas Neue',sans-serif", fontSize:19, letterSpacing:3, color:"#fbbf24" }}>
          CONDUCTOR
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:7 }}>
          <div style={{
            width:6, height:6, borderRadius:"50%",
            background: stage > 0 ? "#22c55e" : "rgba(255,255,255,0.15)",
            boxShadow: stage > 0 ? "0 0 8px #22c55e" : "none",
            transition:"all 0.4s",
          }} />
          <div style={{ fontFamily:"monospace", fontSize:9, letterSpacing:2,
            color: stage > 0 ? "#22c55e" : "#64748b", transition:"color 0.4s" }}>
            {stage > 0 ? "RUNNING" : "READY"}
          </div>
        </div>
      </div>

      {/* Stage rows */}
      <div style={{ display:"flex", flexDirection:"column", gap:5, flex:1, overflow:"hidden" }}>
        {STAGES.map((s, i) => {
          const done   = i < stage;
          const active = i === stage;
          return (
            <div key={i} style={{
              display:"flex", alignItems:"center", gap:10,
              padding:"9px 12px", borderRadius:6,
              background: done   ? "rgba(34,197,94,0.08)"
                        : active ? "rgba(96,165,250,0.1)"
                        : "rgba(255,255,255,0.04)",
              border: done   ? "1px solid rgba(34,197,94,0.3)"
                    : active ? "1px solid rgba(96,165,250,0.4)"
                    : "1px solid rgba(255,255,255,0.08)",
              transition:"all 0.4s ease", flexShrink:0,
              boxShadow: active ? "0 0 15px rgba(96,165,250,0.08)" : "none",
            }}>
              <div style={{
                fontFamily:"monospace", fontSize:12, fontWeight:700,
                color: done ? "#22c55e" : active ? "#60a5fa" : "rgba(255,255,255,0.2)",
                width:24, flexShrink:0, transition:"color 0.4s",
              }}>
                {done ? "✓" : String(i+1).padStart(2,"0")}
              </div>
              <div style={{ flex:1 }}>
                <div style={{
                  fontSize:12, fontWeight:600,
                  color: done ? "rgba(255,255,255,0.6)" : active ? "#fff" : "rgba(255,255,255,0.25)",
                  transition:"color 0.4s",
                }}>{s.label}</div>
                {(done || active) && (
                  <div style={{ fontSize:9, color:"#64748b", marginTop:2 }}>{s.detail}</div>
                )}
              </div>
              <div style={{
                fontFamily:"monospace", fontSize:8, letterSpacing:1,
                padding:"2px 8px", borderRadius:3, flexShrink:0,
                background: done   ? "rgba(34,197,94,0.12)"
                          : active ? "rgba(96,165,250,0.15)"
                          : "rgba(255,255,255,0.04)",
                color: done ? "#22c55e" : active ? "#60a5fa" : "rgba(255,255,255,0.2)",
                animation: active ? "stagepulse 1.2s ease-in-out infinite" : "none",
                transition:"all 0.4s",
              }}>
                {done ? "DONE" : active ? "RUNNING" : "PENDING"}
              </div>
            </div>
          );
        })}
      </div>

      {/* Formula */}
      <div style={{
        background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)",
        borderRadius:6, padding:"10px 14px", flexShrink:0,
      }}>
        <div style={{ fontFamily:"monospace", fontSize:10, color:"rgba(255,255,255,0.35)", lineHeight:1.9 }}>
          <span style={{ color:"#60a5fa" }}>Execution</span>{" = f("}<br/>
          &nbsp;&nbsp;<span style={{ color:"#fff" }}>Session Token</span> + <span style={{ color:"#fff" }}>Worker Identity</span><br/>
          &nbsp;&nbsp;+ <span style={{ color:"#fff" }}>Task Sequence</span> + <span style={{ color:"#fff" }}>Device Auth</span><br/>
          {")"}
        </div>
      </div>
    </div>
  );
}
