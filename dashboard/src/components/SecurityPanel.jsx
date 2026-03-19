import { useEffect, useRef } from "react";

const CHECKS = [
  { label: "Worker Identity",       detail: "Only trusted workers in registry may execute" },
  { label: "JWT Signature (HS256)", detail: "HMAC signature bound to workflow ID + stage" },
  { label: "Replay Prevention",     detail: "Each JWT single-use via jti claim" },
  { label: "Task Sequence Lock",    detail: "Tasks must execute in correct pipeline order" },
  { label: "Device Authentication", detail: "Per-session HMAC token per device" },
];

export default function SecurityPanel({ lastAttack, auditLines }) {
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [auditLines]);

  const attacked = !!lastAttack;

  return (
    <div style={{ background: "#04101E", padding: "16px 18px", display: "flex",
      flexDirection: "column", gap: 9, overflow: "hidden" }}>

      <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "2.5px",
        color: "#00C896", textTransform: "uppercase", paddingBottom: 9,
        borderBottom: "1px solid rgba(255,255,255,0.07)", flexShrink: 0 }}>
        Session-Bound Security Layer
      </div>

      {/* Security checks */}
      <div style={{ display: "flex", flexDirection: "column", gap: 5, flexShrink: 0 }}>
        {CHECKS.map(({ label, detail }, i) => (
          <div key={i} style={{
            display: "flex", alignItems: "flex-start", gap: 9,
            padding: "7px 10px", borderRadius: 7,
            background: attacked ? "rgba(255,68,68,0.05)" : "rgba(0,200,150,0.06)",
            border: `1px solid ${attacked ? "rgba(255,68,68,0.3)" : "rgba(0,200,150,0.25)"}`,
            transition: "all 0.5s ease",
          }}>
            <div style={{ fontFamily: "monospace", fontSize: 10, fontWeight: 700,
              color: attacked ? "#FF4444" : "#00C896",
              flexShrink: 0, marginTop: 1, transition: "color 0.5s" }}>
              {attacked ? "[!!]" : "[OK]"}
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 500,
                color: attacked ? "rgba(255,150,150,0.9)" : "#fff",
                transition: "color 0.5s" }}>{label}</div>
              <div style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", marginTop: 1 }}>{detail}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Attack banner */}
      <div style={{
        background: attacked ? "rgba(255,68,68,0.14)" : "transparent",
        border: `1px solid ${attacked ? "rgba(255,68,68,0.6)" : "transparent"}`,
        borderRadius: 8,
        padding: attacked ? "10px 13px" : "0 13px",
        maxHeight: attacked ? 90 : 0,
        overflow: "hidden",
        transition: "all 0.4s ease",
        flexShrink: 0,
        animation: attacked ? "attackpulse 0.6s ease" : "none",
        boxShadow: attacked ? "0 0 20px rgba(255,68,68,0.25)" : "none",
      }}>
        <div style={{ fontFamily: "monospace", fontSize: 11, letterSpacing: 1,
          color: "#FF4444", fontWeight: 700, marginBottom: 5 }}>
          ⚠ ATTACK BLOCKED
        </div>
        <div style={{ fontSize: 10, color: "rgba(255,160,160,0.9)", lineHeight: 1.5 }}>
          {lastAttack}
        </div>
      </div>

      {/* Live audit log */}
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 5 }}>
        <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: 2,
          color: "rgba(255,255,255,0.25)", textTransform: "uppercase", flexShrink: 0 }}>
          Live Audit Log
        </div>
        <div ref={feedRef} style={{
          flex: 1, overflowY: "auto",
          fontFamily: "monospace", fontSize: 9, lineHeight: 1.8,
          display: "flex", flexDirection: "column", gap: 1,
        }}>
          {auditLines.length === 0 && (
            <div style={{ color: "rgba(255,255,255,0.2)" }}>Waiting for workflow execution...</div>
          )}
          {auditLines.map((line, i) => {
            const t = line.text || "";
            const color =
              t.includes("[OK]") || t.includes("GRANTED") || t.includes("complete") ? "#00C896" :
              t.includes("[BLOCKED]") || t.includes("[FAIL]") || t.includes("REJECTED") ? "#FF4444" :
              t.includes("[WARN]") ? "#F5A623" :
              t.includes("SYNC") || t.includes("MONITOR") || t.includes("Stage") ? "#3B9EFF" :
              "rgba(255,255,255,0.38)";
            return (
              <div key={i} style={{ color, padding: "1px 4px", borderRadius: 2 }}>
                <span style={{ color: "rgba(255,255,255,0.25)", marginRight: 6 }}>{line.time}</span>
                {t.slice(0, 85)}
              </div>
            );
          })}
        </div>
      </div>

      <style>{`
        div::-webkit-scrollbar { width: 3px; }
        div::-webkit-scrollbar-track { background: transparent; }
        div::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
      `}</style>
    </div>
  );
}