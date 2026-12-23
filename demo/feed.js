#!/usr/bin/env node
// Serves made-up numbers in the format MMM-BWM expects, so the dashboard can run
// without a home server. Usage: node demo/feed.js [port]
const http = require("http");

function sample(now = new Date()) {
  const ts = Math.floor(now / 1000);
  const day = (n) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((v) => String(v).padStart(2, "0")).join("-");
  };
  const items = [
    { name: "Send proposal to Northwind Agency", due: day(0) },
    { name: "Book intro call with Harbor & Pine", due: day(1) },
    { name: "Review onboarding checklist", due: day(2) },
    { name: "Quote for Redwood Digital", due: day(4) },
  ];
  return {
    generated: ts,
    host: { uptime_s: 939600, load: [0.42, 0.38, 0.35] },
    net: { rx_bps: 2150, tx_bps: 793 },
    cpu_pct: 7,
    mem: { pct: 34 },
    disks: [{ pct: 41 }],
    temp_c: 44,
    docker: { running: 3, problems: 0 },
    services: { ssh: true, cron: true, docker: true, cloudflared: true },
    crm_http: { local: 200, public: 200 },
    backup: { age_h: 5 },
    internet: { down_mbps: 86, up_mbps: 41, ping_ms: 19, loss_pct: 0, tested: ts - 1680 },
    solar: {
      ts,
      mode: "Battery Mode",
      grid: { v: 0 },
      pv: { w: 1840, v: 212 },
      out: { w: 620, pct: 11 },
      bat: { pct: 78, v: 26.6, charge_a: 38, discharge_a: 0 },
      today: { solar_kwh: 9.42, load_kwh: 6.18 },
    },
    crm: {
      pipeline_mrr: 2400, open_opps: 4, followups_due: 3, due_today: 2, new_web_leads: 5, tasks_due: 4,
      by_status: { New: 6, Researched: 4, "Ready to Contact": 3, Contacted: 8, "Follow-up Due": 3, Replied: 2, Interested: 1 },
      leads_total: 41, leads_7d: 9, next_renewal_days: 21,
    },
    tasks: { open: 5, items },
  };
}

if (require.main === module) {
  const port = Number(process.argv[2]) || 8099;
  http
    .createServer((req, res) => {
      if (req.url !== "/metrics.json") return res.writeHead(404).end();
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(sample()));
    })
    .listen(port, "127.0.0.1", () => console.log(`Demo feed: http://127.0.0.1:${port}/metrics.json`));
}

module.exports = { sample };
