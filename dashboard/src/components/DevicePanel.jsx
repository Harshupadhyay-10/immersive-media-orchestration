export default function DevicePanel({ devices }) {

  function c(status) {
    switch (status) {
      case "REGISTERED":
      case "CONTENT_READY":
        return { bg:"rgba(34,197,94,0.07)", border:"rgba(34,197,94,0.4)", dot:"#22c55e", text:"#22c55e", bar:"#22c55e" };
      case "SYNCED":
        return { bg:"rgba(34,197,94,0.10)", border:"rgba(34,197,94,0.55)", dot:"#22c55e", text:"#22c55e", bar:"#22c55e" };
      case "HEALTHY":
        return { bg:"rgba(34,197,94,0.07)", border:"rgba(34,197,94,0.4)", dot:"#22c55e", text:"#22c55e", bar:"#22c55e" };
      case "DEGRADED":
        return { bg:"rgba(229,9,20,0.07)", border:"rgba(229,9,20,0.45)", dot:"#E50914", text:"#E50914", bar:"#E50914" };
      default:
        return { bg:"#141414", border:"#1e1e1e", dot:"#2a2a2a", text:"#444", bar:"#1e1e1e" };
    }
  }

  return (
    <div style={{ background:"#141414", padding:"16px 18px", display:"flex", flexDirection:"column", gap:10, overflow:"hidden" }}>

      <div style={{ flexShrink:0 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
          <div style={{ width:3, height:16, background:"#E50914", borderRadius:2, flexShrink:0 }} />
          <div style={{ fontFamily:"'Bebas Neue',sans-serif", fontSize:16, letterSpacing:3, color:"#fff" }}>
            DEVICE REGISTRY
          </div>
        </div>
        <div style={{ fontSize:9, color:"#555", paddingLeft:11 }}>
          5 immersive media devices · HMAC authenticated
        </div>
      </div>

      <div style={{ display:"flex", flexDirection:"column", gap:8, flex:1, overflow:"hidden" }}>
        {Object.entries(devices).map(([id, dev]) => {
          const clr  = c(dev.status);
          const pct  = dev.latency > 0 ? Math.min(100, (dev.latency / (dev.target * 2)) * 100) : 0;
          const live = dev.status !== "WAITING";

          return (
            <div key={id} style={{
              background:   live ? clr.bg : "#1a1a1a",
              border:       `1px solid ${clr.border}`,
              borderRadius: 6,
              padding:      "10px 14px",
              transition:   "all 0.5s ease",
              flexShrink:   0,
            }}>
              {/* Name row */}
              <div style={{ display:"flex", alignItems:"center", marginBottom:7 }}>
                <div style={{
                  width:8, height:8, borderRadius:"50%",
                  background: clr.dot, flexShrink:0,
                  boxShadow: live ? `0 0 8px ${clr.dot}` : "none",
                  marginRight:10, transition:"all 0.5s",
                }} />
                <div style={{ fontSize:13, fontWeight:600, color: live ? "#fff" : "#555", flex:1 }}>
                  {dev.name}
                </div>
                {/* Latency — white number, white ms */}
                <div style={{ textAlign:"right", flexShrink:0 }}>
                  <span style={{ fontFamily:"monospace", fontSize:18, fontWeight:700, color:"#fff" }}>
                    {dev.latency > 0 ? Math.round(dev.latency) : "—"}
                  </span>
                  <span style={{ fontFamily:"monospace", fontSize:10, color:"#fff", marginLeft:3 }}>ms</span>
                </div>
              </div>

              {/* Status + bar */}
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <div style={{ fontFamily:"monospace", fontSize:8, letterSpacing:2, color:clr.text, flexShrink:0, minWidth:76 }}>
                  {dev.status}
                </div>
                <div style={{ flex:1, height:2, background:"#2a2a2a", borderRadius:1 }}>
                  <div style={{
                    height:2, width:`${pct}%`,
                    background: clr.bar, borderRadius:1,
                    transition:"width 1s ease",
                    boxShadow: pct > 0 ? `0 0 5px ${clr.bar}` : "none",
                  }} />
                </div>
                <div style={{ fontFamily:"monospace", fontSize:8, color:"#555", flexShrink:0 }}>
                  {dev.target}ms
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}