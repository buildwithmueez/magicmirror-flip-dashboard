/* MMM-BWM: server health, CRM-style numbers, internet speed, solar and tasks panels for a MagicMirror dashboard.
 * Two modes: "server" (CPU, memory, disk, containers, services, backup) and "crm" (MRR, follow-ups, leads, pipeline).
 * Data comes from the read-only endpoint on bwm-server (counts only, no names or emails). */
Module.register("MMM-BWM", {
  defaults: {
    mode: "server", // "server", "crm", "tasks" or "solar"
    url: "",
    token: "",
    updateInterval: 5 * 60 * 1000,
    staleAfter: 15 * 60, // seconds before the data is flagged as old
    maxItems: 8, // tasks mode: how many tasks to list
    pvMaxW: 5600, // solar mode: solar power that fills the bar (from the "PV 5600" in the inverter name; change if yours differs)
    header: null,
  },

  getStyles() {
    return ["MMM-BWM.css"];
  },

  start() {
    this.payload = null;
    this.error = null;
    this.setupKeyboard();
    this.sendSocketNotification("BWM_CONFIG", {
      id: this.identifier,
      url: this.config.url,
      token: this.config.token,
      interval: this.config.updateInterval,
    });
  },

  // keyboard shortcuts (set up once for the whole page), each with a short grace period; pressing the same key again cancels:
  //   S = put this laptop to sleep (3 s)     R = restart MagicMirror (2 s)
  // After the laptop wakes up, the data is refreshed straight away instead of waiting for the next 5-minute tick.
  setupKeyboard() {
    if (window.__bwmKeys) return;
    window.__bwmKeys = true;
    const actions = {
      s: { text: "Going to sleep in 3 seconds. Press S again to cancel.", ms: 3000, note: "BWM_SLEEP" },
      r: { text: "Restarting in 2 seconds. Press R again to cancel.", ms: 2000, note: "BWM_RESTART" },
    };
    // D = cycle the screen dimming (handled by MMM-BWM-Ambient): auto -> 40% -> 65% -> 85% -> auto; no countdown
    document.addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || (e.key || "").toLowerCase() !== "d") return;
      this.sendNotification("BWM_DIM_CYCLE");
    });
    let pending = null, bar = null;
    const hide = () => { if (bar) { bar.remove(); bar = null; } };
    document.addEventListener("keydown", (e) => {
      const act = actions[(e.key || "").toLowerCase()];
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || !act) return;
      if (pending) {
        const same = pending.act === act;
        clearTimeout(pending.t); pending = null; hide();
        if (same) return;
      }
      bar = document.createElement("div");
      bar.textContent = act.text;
      bar.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:10000;padding:12px 22px;border-radius:14px;font-size:18px;color:#fff;background:rgba(20,28,44,0.92);border:1px solid rgba(190,215,255,0.35);box-shadow:0 8px 30px rgba(0,0,0,0.6);";
      document.body.appendChild(bar);
      pending = { act, t: setTimeout(() => { pending = null; hide(); this.sendSocketNotification(act.note, {}); }, act.ms) };
    });
    let lastBeat = Date.now();
    setInterval(() => {
      const now = Date.now();
      if (now - lastBeat > 30000) this.sendSocketNotification("BWM_WAKE", {});
      lastBeat = now;
    }, 5000);
  },

  socketNotificationReceived(notification, p) {
    if (!p || p.id !== this.identifier) return;
    if (notification === "BWM_DATA") {
      this.payload = p.data;
      this.error = null;
    } else if (notification === "BWM_ERROR") {
      this.error = p.error;
    }
    this.updateDom(300);
  },

  getHeader() {
    // the title set on the module in config.js (this.data.header) wins; otherwise a default per mode
    return this.data.header || this.config.header || ({ crm: "CRM", tasks: "Tasks", solar: "Solar", net: "Internet" }[this.config.mode] || "Server");
  },

  // ---- small DOM helpers
  el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  },
  level(pct) {
    return pct >= 85 ? "bad" : pct >= 60 ? "warn" : "ok";
  },
  bar(pct, level) {
    const wrap = this.el("div", "bwm-bar");
    const fill = this.el("span", level || this.level(pct));
    fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    wrap.appendChild(fill);
    return wrap;
  },
  row(label, pct, valueText, level) {
    const r = this.el("div", "bwm-row");
    r.appendChild(this.el("span", "bwm-label", label));
    r.appendChild(this.bar(pct, level));
    r.appendChild(this.el("span", "bwm-value", valueText));
    return r;
  },
  // small inline SVG icons (stroke style), so they do not depend on any icon font
  ICONS: {
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
    memory: '<path d="M6 19v-3M10 19v-3M14 19v-3M18 19v-3M8 11V9M16 11V9M12 11V9"/><path d="M2 15h20"/><path d="M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1.1a2 2 0 0 0 0 3.837V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5.1a2 2 0 0 0 0-3.837Z"/>',
    disk: '<path d="M22 12H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><path d="M6 16h.01M10 16h.01"/>',
    thermo: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    download: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
    upload: '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
    circleCheck: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    calendar: '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    listCheck: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8M13 12h8M13 18h8"/>',
    docker: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    health: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
    bolt: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    plug: '<path d="M12 22v-5M9 8V2M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
    batteryFull: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2M6 11v2M10 11v2M14 11v2"/>',
    batteryMid: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2M6 11v2M10 11v2"/>',
    batteryLow: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2M6 11v2"/>',
    batteryEmpty: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2"/>',
  },
  icon(name, cls) {
    const e = this.el("span", `bwm-ico ${cls || ""}`);
    e.innerHTML = `<svg viewBox="0 0 24 24" class="bwm-svg">${this.ICONS[name] || ""}</svg>`;
    return e;
  },
  // status chip: a pulsing icon (green when fine, red when not) + text; falls back to the old dot without an icon
  dot(ok, text, icon) {
    const s = this.el("span", "bwm-chip");
    s.appendChild(icon ? this.icon(icon, ok ? "ok" : "bad") : this.el("i", ok ? "ok" : "bad"));
    s.appendChild(document.createTextNode(` ${text}`));
    return s;
  },
  bytes(n) {
    const u = ["B", "KB", "MB", "GB", "TB"];
    let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${u[i]}`;
  },
  uptime(s) {
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
  },
  money(n) {
    return `$${Math.round(n).toLocaleString("en-US")}`;
  },

  getDom() {
    const w = this.el("div", `bwm bwm-${this.config.mode}`);
    if (!this.payload) {
      w.appendChild(this.el("div", "bwm-note dimmed", this.error ? `Can't reach the server (${this.error})` : "Loading..."));
      return w;
    }
    const age = Math.round(Date.now() / 1000 - this.payload.generated);
    if (this.error || age > this.config.staleAfter) {
      w.appendChild(this.el("div", "bwm-note bad", this.error ? `Offline: ${this.error}` : `Data is ${Math.round(age / 60)} min old`));
    }
    const views = { crm: this.crmView, tasks: this.tasksView, solar: this.solarView, net: this.netView, server: this.serverView };
    w.appendChild((views[this.config.mode] || this.serverView).call(this, this.payload));
    return w;
  },

  serverView(d) {
    const v = this.el("div");
    const h = d.host;
    const sub = this.el("div", "bwm-subrow dimmed");
    sub.appendChild(this.el("span", "", `up ${this.uptime(h.uptime_s)} · load ${h.load[0]}`));
    if (d.net) sub.appendChild(this.el("span", "", `↓ ${this.bytes(d.net.rx_bps)}/s  ↑ ${this.bytes(d.net.tx_bps)}/s`));
    v.appendChild(sub);

    // two bars per line so the panel stays short
    const grid = this.el("div", "bwm-grid2");
    const mini = (label, pct, text, icon) => {
      const m = this.el("div", "bwm-mini");
      const lab = this.el("span", "bwm-label");
      lab.appendChild(this.icon(icon, `bwm-lico ${this.level(pct)}`));
      lab.appendChild(document.createTextNode(label));
      m.appendChild(lab);
      m.appendChild(this.bar(pct));
      m.appendChild(this.el("span", "bwm-value", text));
      grid.appendChild(m);
    };
    mini("CPU", d.cpu_pct, `${Math.round(d.cpu_pct)}%`, "cpu");
    mini("RAM", d.mem.pct, `${Math.round(d.mem.pct)}%`, "memory");
    const disk = (d.disks || [])[0];
    if (disk) mini("Disk", disk.pct, `${Math.round(disk.pct)}%`, "disk");
    if (d.temp_c) mini("Temp", Math.min(100, (d.temp_c / 95) * 100), `${d.temp_c}°C`, "thermo");
    v.appendChild(grid);

    // one dot per thing that matters; ssh, cron, docker and the tunnel are folded into "services" (and named only if one is down)
    const chips = this.el("div", "bwm-chips");
    const dockerOk = d.docker.problems === 0 && d.docker.running > 0;
    chips.appendChild(this.dot(dockerOk, `${d.docker.running} containers up`, "docker"));
    const svc = ["ssh", "cron", "docker", "cloudflared"];
    const down = svc.filter((k) => !d.services[k]).map((k) => (k === "cloudflared" ? "tunnel" : k));
    const local = d.crm_http.local === 200, pub = d.crm_http.public === 200, backupOk = !!d.backup && d.backup.age_h <= 30;
    // health = share of the 8 checks that pass: containers, 4 services, CRM locally, CRM publicly, fresh backup
    const passed = [dockerOk, local, pub, backupOk].filter(Boolean).length + (svc.length - down.length);
    const health = Math.round((passed / 8) * 100);
    chips.appendChild(this.dot(health === 100, `Health ${health}%${down.length ? " · " + down[0] + " down" : ""}`, "health"));
    const code = d.crm_http.public;
    chips.appendChild(this.dot(pub, `CRM ${code ? code : "down"}`, "globe"));
    chips.appendChild(this.dot(backupOk, d.backup ? `Backup ${Math.round(d.backup.age_h)}h ago` : "No backup", "database"));
    v.appendChild(chips);
    return v;
  },

  // circular gauge: battery percentage
  ring(pct, level) {
    const NS = "http://www.w3.org/2000/svg", r = 62, c = 2 * Math.PI * r;
    const mk = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k])); return e; };
    const svg = mk("svg", { viewBox: "0 0 150 150", class: "bwm-ring" });
    const col = level === "bad" ? "#f0605a" : level === "warn" ? "#f2c14e" : "#4cd18a";
    svg.appendChild(mk("circle", { cx: 75, cy: 75, r, fill: "none", stroke: "rgba(255,255,255,0.09)", "stroke-width": 12 }));
    svg.appendChild(mk("circle", { cx: 75, cy: 75, r, fill: "none", stroke: col, "stroke-width": 12, "stroke-linecap": "round",
      "stroke-dasharray": `${(c * Math.max(0, Math.min(100, pct))) / 100} ${c}`, transform: "rotate(-90 75 75)" }));
    return svg;
  },

  netView(d) {
    const v = this.el("div");
    const n = d.internet;
    if (!n || n.down_mbps == null) {
      v.appendChild(this.el("div", "bwm-note dimmed", n && n.loss_pct === 100 ? "Internet unreachable" : "Waiting for first speed test"));
      return v;
    }
    const row = this.el("div", "bwm-net-main");
    [["download", n.down_mbps], ["upload", n.up_mbps]].forEach(([ic, val]) => {
      const e = this.el("div", "bwm-net-v");
      e.appendChild(this.icon(ic, `bwm-net-ico ${ic}`));
      e.appendChild(this.el("span", "bwm-net-n", String(Math.round(val))));
      e.appendChild(this.el("small", "", " Mbps"));
      row.appendChild(e);
    });
    v.appendChild(row);
    const ok = n.loss_pct === 0 && n.ping_ms != null && n.ping_ms < 80;
    const sub = this.el("div", `bwm-net-sub ${ok ? "dimmed" : "bad"}`);
    const tested = n.tested ? Math.max(0, Math.round((Date.now() / 1000 - n.tested) / 60)) : null;
    sub.textContent = `${n.ping_ms == null ? "no ping" : Math.round(n.ping_ms) + " ms"}${n.loss_pct ? " · " + n.loss_pct + "% loss" : ""}${tested == null ? "" : " · tested " + tested + " min ago"}`;
    v.appendChild(sub);
    return v;
  },

  solarView(d) {
    const v = this.el("div");
    const s = d.solar;
    if (!s) {
      v.appendChild(this.el("div", "bwm-note dimmed", "Inverter data unavailable"));
      return v;
    }
    const ageMin = Math.round((Date.now() / 1000 - s.ts) / 60);
    if (ageMin > 20) v.appendChild(this.el("div", "bwm-note bad", `Inverter data is ${ageMin} min old`));

    const pct = s.bat.pct == null ? 0 : s.bat.pct;
    const level = pct < 20 ? "bad" : pct < 40 ? "warn" : "ok";
    const gridOn = (s.grid.v || 0) > 150;
    const modes = { "Line Mode": "on grid power", "Battery Mode": "running on battery", "Standby Mode": "standby", "Fault Mode": "FAULT" };
    const flow = s.bat.charge_a > 0 ? `charging ${s.bat.charge_a} A` : s.bat.discharge_a > 0 ? `discharging ${s.bat.discharge_a} A` : "idle";

    const main = this.el("div", "bwm-solar-main");
    const ringWrap = this.el("div", "bwm-ring-wrap");
    ringWrap.appendChild(this.ring(pct, level));
    const center = this.el("div", "bwm-ring-text");
    center.appendChild(this.el("span", "bwm-ring-num", `${Math.round(pct)}%`));
    center.appendChild(this.el("span", "bwm-ring-sub dimmed", flow));
    ringWrap.appendChild(center);
    main.appendChild(ringWrap);

    const side = this.el("div", "bwm-solar-side");
    const g = this.el("div", "bwm-solar-grid");
    g.appendChild(this.dot(gridOn, gridOn ? `Grid ${Math.round(s.grid.v)} V` : "Grid OFF", "bolt"));
    side.appendChild(g);
    side.appendChild(this.el("div", "bwm-solar-mode dimmed", modes[s.mode] || s.mode || "no mode"));
    const stat = (label, value, unit, icon, tone) => {
      const e = this.el("div", "bwm-sstat");
      const l = this.el("span", "bwm-sstat-l dimmed");
      l.appendChild(this.icon(icon, `bwm-sico ${tone || ""}`));
      l.appendChild(document.createTextNode(label));
      e.appendChild(l);
      const val = this.el("span", "bwm-sstat-v");
      val.appendChild(document.createTextNode(value));
      val.appendChild(this.el("small", "", unit));
      e.appendChild(val);
      return e;
    };
    side.appendChild(stat("Solar", String(Math.round(s.pv.w || 0)), ` W · ${s.pv.v == null ? 0 : s.pv.v} V`, "sun", "sun"));
    side.appendChild(stat("Load", String(Math.round(s.out.w || 0)), ` W · ${Math.round(s.out.pct || 0)}%`, "plug", "load"));
    const amps = s.bat.charge_a > 0 ? `+${s.bat.charge_a}` : s.bat.discharge_a > 0 ? `-${s.bat.discharge_a}` : "0";
    side.appendChild(stat("Battery", String(s.bat.v), ` V · ${amps} A`, pct >= 63 ? "batteryFull" : pct >= 38 ? "batteryMid" : pct >= 13 ? "batteryLow" : "batteryEmpty", level));
    main.appendChild(side);
    v.appendChild(main);

    const t = s.today;
    if (t) {
      const row = this.el("div", "bwm-today2");
      const tile = (n, label) => {
        const e = this.el("div", "bwm-ttile");
        const val = this.el("div", "bwm-ttile-n");
        val.appendChild(document.createTextNode(n.toFixed(2)));
        val.appendChild(this.el("small", "", " kWh"));
        e.appendChild(val);
        e.appendChild(this.el("div", "bwm-ttile-l dimmed", label));
        return e;
      };
      row.appendChild(tile(t.solar_kwh, "solar today"));
      row.appendChild(tile(t.load_kwh, "used today"));
      v.appendChild(row);
    }
    return v;
  },

  // days from today (local) to a YYYY-MM-DD date
  daysUntil(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const today = new Date();
    const a = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.round((Date.UTC(y, m - 1, d) - a) / 86400000);
  },

  tasksView(d) {
    const v = this.el("div");
    const t = d.tasks;
    if (!t) {
      v.appendChild(this.el("div", "bwm-note dimmed", "Task list unavailable"));
      return v;
    }
    if (!t.items.length) {
      const e = this.el("div", "bwm-empty");
      e.appendChild(this.icon("circleCheck", "bwm-empty-ico"));
      e.appendChild(this.el("div", "bwm-empty-title", "All clear"));
      e.appendChild(this.el("div", "bwm-empty-sub dimmed", "No open tasks in the CRM"));
      v.appendChild(e);
      return v;
    }
    t.items.slice(0, this.config.maxItems).forEach((task) => {
      const r = this.el("div", "bwm-task");
      let label = "No date", cls = "dimmed";
      if (task.due) {
        const n = this.daysUntil(task.due);
        if (n < 0) { label = `Overdue ${-n}d`; cls = "bad"; }
        else if (n === 0) { label = "Today"; cls = "warn"; }
        else if (n === 1) { label = "Tomorrow"; cls = "dimmed"; }
        else { label = `In ${n}d`; cls = "dimmed"; }
      }
      r.appendChild(this.el("span", `bwm-due ${cls}`, label));
      r.appendChild(this.el("span", "bwm-ttl", task.name));
      v.appendChild(r);
    });
    const more = t.open - Math.min(t.items.length, this.config.maxItems);
    if (more > 0) v.appendChild(this.el("div", "bwm-note dimmed", `+ ${more} more open`));
    return v;
  },

  crmView(d) {
    const v = this.el("div");
    const c = d.crm;
    if (!c) {
      v.appendChild(this.el("div", "bwm-note dimmed", "CRM numbers unavailable"));
      return v;
    }
    v.appendChild(this.el("div", "bwm-sub dimmed", `Pipeline +${this.money(c.pipeline_mrr)}/mo in ${c.open_opps} open deal${c.open_opps === 1 ? "" : "s"}`));

    const tiles = this.el("div", "bwm-tiles");
    const tile = (n, label, hot, icon) => {
      const t = this.el("div", `bwm-tile${hot && n > 0 ? " hot" : ""}`);
      t.appendChild(this.el("div", "bwm-tile-n", String(n)));
      const l = this.el("div", "bwm-tile-l dimmed");
      l.appendChild(this.icon(icon, "bwm-tico"));
      l.appendChild(document.createTextNode(label));
      t.appendChild(l);
      return t;
    };
    tiles.appendChild(tile(c.followups_due, "follow-ups", true, "bell"));
    tiles.appendChild(tile(c.due_today, "due today", false, "calendar"));
    tiles.appendChild(tile(c.new_web_leads, "web leads", true, "inbox"));
    tiles.appendChild(tile(c.tasks_due, "tasks due", true, "listCheck"));
    v.appendChild(tiles);

    const s = c.by_status || {};
    const funnel = this.el("div", "bwm-funnel");
    const stages = [["New", "New"], ["Researched", "Researched"], ["Ready to Contact", "Ready"], ["Contacted", "Contacted"], ["Follow-up Due", "Follow-up"], ["Replied", "Replied"], ["Interested", "Interested"]];
    const shown = stages.filter(([k]) => s[k] > 0);
    if (!shown.length) funnel.appendChild(this.el("span", "bwm-fn dimmed", "No leads in progress"));
    shown.forEach(([k, label]) => {
      const chip = this.el("span", "bwm-fn");
      chip.appendChild(this.el("b", "", String(s[k])));
      chip.appendChild(document.createTextNode(` ${label}`));
      funnel.appendChild(chip);
    });
    v.appendChild(funnel);

    let renewal = "";
    if (typeof c.next_renewal_days === "number") {
      renewal = c.next_renewal_days < 0 ? `Renewal overdue by ${-c.next_renewal_days} d` : `Next renewal in ${c.next_renewal_days} d`;
    }
    v.appendChild(this.el("div", `bwm-sub ${c.next_renewal_days < 0 ? "bad" : "dimmed"}`, `${c.leads_total} lead${c.leads_total === 1 ? "" : "s"} in CRM (+${c.leads_7d} this week)${renewal ? " · " + renewal : ""}`));
    return v;
  },
});
