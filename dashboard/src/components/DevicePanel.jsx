export default function DevicePanel({ devices }) {
  return (
    <div style={{ background: "#04101E", padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10, overflow: "hidden" }}>
      <div style={{ fontFamily: "monospace", fontSize: 9, letterSpacing: 2.5, color: "#00C896", textTransform: "uppercase", paddingBottom: 9, borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
        Multi-Device Immersive Media Registry
      </div>

      {Object.entries(devices).map(([id, dev]) => {
        const pct = dev.latency > 0 ? Math.min(100, (dev.latency / (dev.target * 2)) * 100) : 0;
        const isLive = ["AUTHENTICATED", "REGISTERED", "HEALTHY", "SYNCED", "CONTENT_READY"].includes(dev.status);
        const isDegraded = dev.status === "DEGRADED";
        const cardColor = isLive ? "rgba(0,200,150,0.07)" : isDegraded ? "rgba(245,166,35,0.07)" : "rgba(255,255,255,0.03)";
        const borderColor = isLive ? "rgba(0,200,150,0.4)" : isDegraded ? "rgba(245,166,35,0.4)" : "rgba(255,255,255,0.07)";
        const latColor = isLive ? "#00C896" : isDegraded ? "#F5A623" : "rgba(255,255,255,0.3)";
        const barColor = isLive ? "#00C896" : isDegraded ? "#F5A623" : "rgba(255,255,255,0.1)";

        return (
          <div key={id} style={{ background: cardColor, border: `1px solid ${borderColor}`, borderRadius: 9, padding: "10px 13px", display: "grid", gridTemplateColumns: "12px 1fr auto", columnGap: 11, rowGap: 5, alignItems: "center", transition: "all 0.5s" }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: dev.color, gridRow: "1/3", boxShadow: isLive ? `0 0 8px ${dev.color}` : "none", transition: "box-shadow 0.5s" }} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 500 }}>{dev.name}</div>
              <div style={{ fontFamily: "monospace", fontSize: 8.5, letterSpacing: 1, color: isLive ? "#00C896" : isDegraded ? "#F5A623" : "rgba(255,255,255,0.35)", textTransform: "uppercase", marginTop: 2 }}>{dev.status}</div>
            </div>
            <div style={{ gridRow: "1/3", textAlign: "right" }}>
              <div style={{ fontFamily: "monospace", fontSize: 18, fontWeight: 700, color: latColor, lineHeight: 1 }}>
                {dev.latency > 0 ? Math.round(dev.latency) : "—"}
              </div>
              <div style={{ fontFamily: "monospace", fontSize: 9, color: "rgba(255,255,255,0.35)" }}>ms</div>
            </div>
            <div style={{ gridColumn: "2/3", height: 3, background: "rgba(255,255,255,0.07)", borderRadius: 2, overflow: "hidden" }}>
              <div style={{ height: 3, width: `${pct}%`, background: barColor, borderRadius: 2, transition: "width 1s ease, background 0.5s" }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}