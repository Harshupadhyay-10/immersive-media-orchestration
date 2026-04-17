import { useEffect, useRef } from "react";

const CHECKS = [
  { label: "Worker Identity",       detail: "Trusted registry check on every poll" },
  { label: "JWT Signature (HS256)", detail: "Bound to workflow ID + stage" },
  { label: "Replay Prevention",     detail: "Single-use jti — reuse blocked instantly" },
  { label: "Task Sequence Lock",    detail: "Correct pipeline order enforced" },
  { label: "Device Authentication", detail: "Per-session HMAC token per device" },
];

export default function SecurityPanel({ lastAttack, auditLines }) {
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [auditLines]);

  const attacked = !!lastAttack;

  return (
    <div style={{ background:"rgba(15,23,42,0.8)", padding:"16px 18px", display:"flex", flexDirection:"column", gap:9, overflow:"hidden" }}>

      <div style={{ flexShrink:0 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
          <div style={{ width:3, height:16, background:"#22c55e", borderRadius:2, flexShrink:0 }} />
          <div style={{ fontFamily:"'Bebas Neue',sans-serif", fontSize:16, letterSpacing:3, color:"#fff" }}>
            SECURITY LAYER
          </div>
        </div>
        <div style={{ fontSize:9, color:"#64748b", paddingLeft:11 }}>
          7 checks enforced at every task execution
        </div>
      </div>

      {/* Checks */}
      <div style={{ display:"flex", flexDirection:"column", gap:5, flexShrink:0 }}>
        {CHECKS.map(({ label, detail }, i) => (
          <div key={i} style={{
            display:"flex", alignItems:"center", gap:10,
            padding:"7px 10px", borderRadius:6,
            background: attacked ? "rgba(229,9,20,0.06)" : "rgba(34,197,94,0.05)",
            border:`1px solid ${attacked ? "rgba(229,9,20,0.25)" : "rgba(34,197,94,0.2)"}`,
            transition:"all 0.5s ease",
          }}>
            <div style={{
              fontFamily:"monospace", fontSize:8, fontWeight:700,
              color: attacked ? "#E50914" : "#22c55e",
              background: attacked ? "rgba(229,9,20,0.15)" : "rgba(34,197,94,0.12)",
              padding:"2px 6px", borderRadius:3, letterSpacing:1,
              flexShrink:0, minWidth:30, textAlign:"center",
              transition:"all 0.5s",
            }}>
              {attacked ? "!!" : "OK"}
            </div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:11, fontWeight:600,
                color: attacked ? "#ff9999" : "#fff",
                transition:"color 0.5s" }}>{label}</div>
              <div style={{ fontSize:9, color:"#64748b", marginTop:1 }}>{detail}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Attack banner */}
      {attacked && (
        <div style={{
          background:"rgba(229,9,20,0.10)",
          border:"1px solid rgba(229,9,20,0.5)",
          borderRadius:6, padding:"10px 12px", flexShrink:0,
          animation:"attackglow 1s ease-in-out infinite",
        }}>
          <div style={{ fontFamily:"monospace", fontSize:9, letterSpacing:2,
            color:"#E50914", fontWeight:700, marginBottom:5 }}>
            ⚠ ATTACK BLOCKED
          </div>
          <div style={{ fontSize:10, color:"#ffaaaa", lineHeight:1.5 }}>{lastAttack}</div>
        </div>
      )}

      {/* Audit log */}
      <div style={{ flex:1, minHeight:0, display:"flex", flexDirection:"column", gap:5 }}>
        <div style={{ fontFamily:"monospace", fontSize:7, letterSpacing:3, color:"#475569", flexShrink:0 }}>
          LIVE AUDIT LOG
        </div>
        <div ref={feedRef} style={{
          flex:1, overflowY:"auto",
          fontFamily:"monospace", fontSize:9, lineHeight:1.9,
          background:"rgba(0,0,0,0.25)", borderRadius:6,
          padding:"8px 10px", border:"1px solid rgba(255,255,255,0.08)",
        }}>
          {auditLines.length === 0 && (
            <div style={{ color:"rgba(255,255,255,0.2)" }}>Waiting for workflow execution...</div>
          )}
          {auditLines.map((line, i) => {
            const t = line.text || "";
            const color =
              t.includes("[OK]") || t.includes("GRANTED") || t.includes("complete") ? "#22c55e" :
              t.includes("[BLOCKED]") || t.includes("[FAIL]") || t.includes("REJECTED") ? "#E50914" :
              t.includes("[WARN]") ? "#f59e0b" :
              "rgba(255,255,255,0.4)";
            return (
              <div key={i} style={{ color }}>
                <span style={{ color:"rgba(96,165,250,0.5)", marginRight:6 }}>{line.time}</span>
                {t.slice(0,85)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
