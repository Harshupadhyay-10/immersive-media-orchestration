const CHECKS = [
  { id: "worker",   label: "Worker Identity",     detail: "Only trusted workers may execute tasks" },
  { id: "token",    label: "HMAC Token Integrity", detail: "HS256 signature bound to workflow + stage" },
  { id: "replay",   label: "Replay Prevention",    detail: "Each JWT single-use via jti claim" },
  { id: "sequence", label: "Task Sequence Lock",   detail: "Tasks must run in correct pipeline order" },
  { id: "device",   label: "Device Authentication",detail: "Per-session HMAC token per device" },
];

export default function SecurityPanel({ lastAttack, auditLines }) {
  const feedRef = { current: null };

  return (
    <div style={{ background: "#04101E", padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10, overflow: "hidden" }}>
      <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: 2.5, color: "#00C896", textTransform: "uppercase", paddingBottom: 9, borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
        Session-Bound Security Layer
      </div>

      {/* Security checks */}
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {CHECKS.map(({ id, label, detail }) => {
          const pass = lastAttack === null;
          return (
            <div key={id} style={{ display: "flex", alignItems: "flex-start", gap: 9, padding: "8px 11px", borderRadius: 7, background: pass ? "rgba(0,200,150,0.05)" : "rgba(255,255,255,0.02)", border: `1px solid ${pass ? "rgba(0,200,150,0.3)" : "rgba(255,255,255,0.07)"}`, transition: "all 0.4s" }}>
              <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, color: pass ? "#00C896" : "rgba(255,255,255,0.25)", flexShrink: 0, marginTop: 1 }}>
                {pass ? "[OK]" : "[ ]"}
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 500, color: pass ? "#fff" : "rgba(255,255,255,0.35)" }}>{label}</div>
                <div style={{ fontSize: 9.5, color: "rgba(255,255,255,0.35)", marginTop: 2 }}>{detail}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Attack banner */}
      {lastAttack && (
        <div style={{ background: "rgba(255,68,68,0.12)", border: "1px solid rgba(255,68,68,0.5)", borderRadius: 8, padding: "10px 13px" }}>
          <div style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: 1, color: "#FF4444", fontWeight: 700, marginBottom: 5 }}>
            ATTACK BLOCKED
          </div>
          <div style={{ fontSize: 10.5, color: "rgba(255,150,150,0.85)", lineHeight: 1.5 }}>{lastAttack}</div>
        </div>
      )}

      {/* Audit feed */}
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: 2, color: "rgba(255,255,255,0.3)", textTransform: "uppercase" }}>
          Live Audit Log
        </div>
        <div
          ref={feedRef}
          style={{ flex: 1, overflowY: "auto", fontFamily: "monospace", fontSize: 9, lineHeight: 1.8, display: "flex", flexDirection: "column", gap: 1 }}
        >
          {auditLines.length === 0 && (
            <div style={{ color: "rgba(255,255,255,0.25)" }}>Waiting for workflow execution...</div>
          )}
          {auditLines.map((line, i) => {
            const isOk   = line.text?.includes("[OK]") || line.text?.includes("GRANTED");
            const isFail = line.text?.includes("[FAIL]") || line.text?.includes("BLOCKED") || line.text?.includes("REJECTED");
            const isWarn = line.text?.includes("[WARN]");
            const isSync = line.text?.includes("SYNC") || line.text?.includes("MONITOR");
            const color  = isOk ? "#00C896" : isFail ? "#FF4444" : isWarn ? "#F5A623" : isSync ? "#3B9EFF" : "rgba(255,255,255,0.4)";
            return (
              <div key={i} style={{ color, padding: "1px 5px", borderRadius: 2 }}>
                {line.time}{"  "}{line.text?.slice(0, 80)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}