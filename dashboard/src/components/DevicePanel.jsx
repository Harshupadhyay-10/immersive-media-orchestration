export default function DevicePanel({ devices }) {
  console.log("DEVICES:", JSON.stringify(Object.entries(devices).map(([id,d])=>({id, status: d.status}))));

  function colors(status) {
    switch (status) {
      case "REGISTERED":
      case "CONTENT_READY":
        return { bg: "rgba(0,200,150,0.10)", border: "rgba(0,200,150,0.55)",
                 dot: "#00C896", text: "#fff", label: "#00C896", lat: "#00C896", bar: "#00C896" };
      case "SYNCED":
        return { bg: "rgba(59,158,255,0.10)", border: "rgba(59,158,255,0.55)",
                 dot: "#3B9EFF", text: "#fff", label: "#3B9EFF", lat: "#3B9EFF", bar: "#3B9EFF" };
      case "HEALTHY":
        return { bg: "rgba(0,200,150,0.10)", border: "rgba(0,200,150,0.55)",
                 dot: "#00C896", text: "#fff", label: "#00C896", lat: "#00C896", bar: "#00C896" };
      case "DEGRADED":
        return { bg: "rgba(245,166,35,0.10)", border: "rgba(245,166,35,0.55)",
                 dot: "#F5A623", text: "#fff", label: "#F5A623", lat: "#F5A623", bar: "#F5A623" };
      default: // WAITING
        return { bg: "rgba(255,255,255,0.03)", border: "rgba(255,255,255,0.08)",
                 dot: "rgba(255,255,255,0.15)", text: "rgba(255,255,255,0.45)",
                 label: "rgba(255,255,255,0.25)", lat: "rgba(255,255,255,0.2)", bar: "rgba(255,255,255,0.08)" };
    }
  }

  
  return (
    <div style={{ background: "#04101E", padding: "16px 18px", display: "flex",
      flexDirection: "column", gap: 10, overflow: "hidden" }}>

      <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: "2.5px",
        color: "#00C896", textTransform: "uppercase", paddingBottom: 9,
        borderBottom: "1px solid rgba(255,255,255,0.07)", flexShrink: 0 }}>
        Multi-Device Immersive Media Registry
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, overflow: "hidden" }}>
        {Object.entries(devices).map(([id, dev]) => {
          const c   = colors(dev.status);
          const pct = dev.latency > 0
            ? Math.min(100, (dev.latency / (dev.target * 2)) * 100)
            : 0;

          return (
            <div key={id} style={{
              background:    c.bg,
              border:        `1px solid ${c.border}`,
              borderRadius:  10,
              padding:       "10px 13px",
              display:       "grid",
              gridTemplateColumns: "14px 1fr auto",
              gridTemplateRows:    "auto auto",
              columnGap:     12,
              rowGap:        5,
              alignItems:    "center",
              transition:    "all 0.6s ease",
              flexShrink:    0,
            }}>

              {/* Status dot */}
              <div style={{
                width: 10, height: 10, borderRadius: "50%",
                background:  c.dot,
                gridRow:     "1/3",
                boxShadow:   dev.status !== "WAITING" ? `0 0 10px ${c.dot}` : "none",
                transition:  "all 0.6s ease",
              }} />

              {/* Name + status label */}
              <div>
                <div style={{ fontSize: 13, fontWeight: 500, color: c.text, transition: "color 0.5s" }}>
                  {dev.name}
                </div>
                <div style={{ fontFamily: "monospace", fontSize: 8, letterSpacing: 1,
                  color: c.label, textTransform: "uppercase", marginTop: 2 }}>
                  {dev.status}
                </div>
              </div>

              {/* Latency number */}
              <div style={{ gridRow: "1/3", textAlign: "right" }}>
                <div style={{ fontFamily: "monospace", fontSize: 19, fontWeight: 700,
                  color: c.lat, lineHeight: 1, transition: "color 0.5s" }}>
                  {dev.latency > 0 ? Math.round(dev.latency) : "—"}
                </div>
                <div style={{ fontFamily: "monospace", fontSize: 9, color: "rgba(255,255,255,0.3)" }}>ms</div>
              </div>

              {/* Latency bar */}
              <div style={{ gridColumn: "2/3", height: 3,
                background: "rgba(255,255,255,0.07)", borderRadius: 2, overflow: "hidden" }}>
                <div style={{
                  height:      3,
                  width:       `${pct}%`,
                  background:  c.bar,
                  borderRadius: 2,
                  transition:  "width 1.2s ease, background 0.5s",
                  boxShadow:   pct > 0 ? `0 0 6px ${c.bar}` : "none",
                }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}