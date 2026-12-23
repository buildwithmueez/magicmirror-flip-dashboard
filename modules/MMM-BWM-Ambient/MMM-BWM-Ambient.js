/* MMM-BWM-Ambient: a quiet, living background. Drifting network nodes, glowing data pulses travelling along the links,
 * twinkling stars and a slowly rotating ring around a breathing hub. Runs behind every other module (position: fullscreen_below),
 * is capped at `fps` frames a second, and stops drawing when the page is hidden. */
Module.register("MMM-BWM-Ambient", {
  defaults: {
    draw: true,       // false = no animated background at all (the burn-in pixel shift still runs)
    fps: 15,          // frames a second; the mirror's CPU is old, so keep this low
    nodes: 38,        // drifting nodes
    linkDist: 0.14,   // link distance as a fraction of the screen width
    stars: 50,
    hub: [0.62, 0.454], // where the big ring sits (matches the wallpaper), as fractions of width/height
    // screen care for an always-on display
    shiftEveryMin: 4,   // every few minutes every card nudges a few pixels (burn-in protection); 0 turns it off
    shiftPx: 3,
  },

  getDom() {
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;inset:0;pointer-events:none;";
    this.canvas = document.createElement("canvas");
    this.canvas.style.cssText = "width:100%;height:100%;display:block;";
    wrap.appendChild(this.canvas);
    // dimming overlay (manual, key D) sits above every module; it does not block anything
    this.veil = document.createElement("div");
    this.veil.style.cssText = "position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:9999;transition:opacity 30s ease;";
    // NOT inside this module's wrapper: that sits in the lowest layer (fullscreen_below), so a veil there would only dim the
    // background. It is attached to <body> in setup() so it covers every card.
    return wrap;
  },

  // slow pixel shift (burn-in care), checked once a minute
  careForScreen() {
    const cfg = this.config, root = document.documentElement;
    const offsets = [[0, 0], [1, 1], [0, 2], [-1, 1], [-2, 0], [-1, -1], [0, -2], [1, -1], [2, 0]];
    let step = 0;
    const tick = () => {
      this.applyDim();
      if (cfg.shiftEveryMin > 0 && step % cfg.shiftEveryMin === 0) {
        const o = offsets[(step / cfg.shiftEveryMin) % offsets.length];
        root.style.setProperty("--bwm-shift-x", `${o[0] * cfg.shiftPx}px`);
        root.style.setProperty("--bwm-shift-y", `${o[1] * cfg.shiftPx}px`);
      }
      step += 1;
    };
    tick();
    setInterval(tick, 60 * 1000);
  },

  notificationReceived(n) {
    if (n === "DOM_OBJECTS_CREATED") this.setup();
    if (n === "BWM_DIM_CYCLE") this.cycleDim();
  },

  // manual dimming (key D): off -> 40% -> 65% -> 85% -> off. Nothing dims the screen by itself (no night schedule).
  cycleDim() {
    const levels = [null, 0.4, 0.65, 0.85];
    this.dimIdx = ((this.dimIdx || 0) + 1) % levels.length;
    this.manualDim = levels[this.dimIdx];
    this.applyDim(true);
    const t = document.createElement("div");
    t.textContent = this.manualDim == null ? "Dimming: off" : `Dimming: ${Math.round(this.manualDim * 100)}%`;
    t.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:10001;padding:12px 22px;border-radius:14px;font-size:18px;color:#fff;background:rgba(20,28,44,0.92);border:1px solid rgba(190,215,255,0.35);";
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  },

  applyDim() {
    if (!this.veil) return;
    this.veil.style.transition = "opacity 0.6s ease";
    this.veil.style.opacity = String(this.manualDim != null ? this.manualDim : 0);
  },

  setup() {
    if (this.running) return;
    this.running = true;
    document.body.appendChild(this.veil);
    this.careForScreen();
    const cfg = this.config, cv = this.canvas, ctx = cv.getContext("2d");
    if (cfg.draw === false) { cv.style.display = "none"; return; } // flip-clock theme: black screen, only the burn-in pixel shift remains
    const PAL = [[76, 209, 138], [76, 209, 138], [34, 211, 238], [34, 211, 238], [139, 92, 246], [139, 92, 246], [244, 114, 182]];
    let W = 0, H = 0, nodes = [], stars = [], pulses = [], links = [], lastLink = 0, last = 0, spawn = 0;

    const rnd = (a, b) => a + Math.random() * (b - a);
    const resize = () => {
      W = cv.width = window.innerWidth; H = cv.height = window.innerHeight;
      nodes = Array.from({ length: cfg.nodes }, () => ({
        x: rnd(0, W), y: rnd(0, H), vx: rnd(-1, 1) * 0.012 * W / 60, vy: rnd(-1, 1) * 0.012 * H / 60,
        r: rnd(1.6, 3.4), c: PAL[(Math.random() * PAL.length) | 0], ph: rnd(0, 6.28),
      }));
      stars = Array.from({ length: cfg.stars }, () => ({ x: rnd(0, W), y: rnd(0, H), r: rnd(0.5, 1.5), ph: rnd(0, 6.28), sp: rnd(0.6, 2.2) }));
      pulses = [];
    };
    window.addEventListener("resize", resize);
    resize();

    // pre-rendered soft glow, drawn at different sizes
    const glow = document.createElement("canvas"); glow.width = glow.height = 128;
    const gg = glow.getContext("2d"), gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
    const tint = (rgb) => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); x.drawImage(glow, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = `rgb(${rgb})`; x.fillRect(0, 0, 128, 128); return c; };
    const glows = { em: tint("76,209,138"), cy: tint("34,211,238"), vi: tint("139,92,246"), pk: tint("244,114,182") };
    // slow colour aurora: big soft blobs on gentle orbits (drawn here at a low frame rate, which is far cheaper than animating a huge CSS layer)
    const blobs = [
      { g: "vi", cx: 0.25, cy: 0.30, rx: 0.07, ry: 0.06, sp: 0.045, ph: 0.0, size: 0.62, a: 0.30 },
      { g: "cy", cx: 0.72, cy: 0.62, rx: 0.06, ry: 0.07, sp: 0.038, ph: 2.1, size: 0.55, a: 0.24 },
      { g: "em", cx: 0.52, cy: 0.88, rx: 0.08, ry: 0.04, sp: 0.052, ph: 4.0, size: 0.60, a: 0.22 },
      { g: "pk", cx: 0.86, cy: 0.22, rx: 0.05, ry: 0.05, sp: 0.060, ph: 1.2, size: 0.40, a: 0.13 },
    ];

    const frame = (t) => {
      requestAnimationFrame(frame);
      if (document.hidden || t - last < 1000 / cfg.fps) return;
      const dt = Math.min(0.1, (t - last) / 1000 || 0.04); last = t;
      const time = t / 1000;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      // colour aurora
      for (const b of blobs) {
        const bx = W * (b.cx + b.rx * Math.sin(time * b.sp * 6.283 + b.ph)), by = H * (b.cy + b.ry * Math.cos(time * b.sp * 5.1 + b.ph)), bs = W * b.size;
        ctx.globalAlpha = b.a * (0.75 + 0.25 * Math.sin(time * b.sp * 9 + b.ph));
        ctx.drawImage(glows[b.g], bx - bs / 2, by - bs / 2, bs, bs);
      }
      ctx.globalAlpha = 1;

      // twinkling stars
      for (const s of stars) {
        const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * s.sp + s.ph));
        ctx.fillStyle = `rgba(215,228,255,${a * 0.7})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }

      // hub: breathing glow plus two slowly rotating dashed rings
      const hx = W * cfg.hub[0], hy = H * cfg.hub[1], base = W * 0.11, breathe = 0.5 + 0.5 * Math.sin(time * 0.7);
      ctx.globalAlpha = 0.28 + 0.18 * breathe; const gs = base * 3.4; ctx.drawImage(glows.em, hx - gs / 2, hy - gs / 2, gs, gs);
      ctx.globalAlpha = 0.14 + 0.10 * (1 - breathe); const gs2 = base * 5; ctx.drawImage(glows.vi, hx - gs2 / 2 - base * 0.4, hy - gs2 / 2, gs2, gs2);
      ctx.globalAlpha = 1; ctx.lineWidth = 1.4;
      [[base, 0.10, 0.28, "76,209,138", [6, 14]], [base * 1.6, -0.06, 0.18, "34,211,238", [2, 12]]].forEach(([r, sp, a, col, dash]) => {
        ctx.setLineDash(dash); ctx.lineDashOffset = -time * sp * 400; ctx.strokeStyle = `rgba(${col},${a})`;
        ctx.beginPath(); ctx.arc(hx, hy, r, 0, 6.283); ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(76,209,138,0.95)"; ctx.beginPath(); ctx.arc(hx, hy, 3.2 + breathe, 0, 6.283); ctx.fill();

      // drift
      for (const n of nodes) {
        n.x += n.vx * dt * 60 * 0.6; n.y += n.vy * dt * 60 * 0.6;
        if (n.x < -20) n.x = W + 20; else if (n.x > W + 20) n.x = -20;
        if (n.y < -20) n.y = H + 20; else if (n.y > H + 20) n.y = -20;
      }

      // links between near nodes (also kept as a list so pulses can ride them)
      const maxD = W * cfg.linkDist, maxD2 = maxD * maxD; links.length = 0;
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 > maxD2) continue;
          const k = 1 - Math.sqrt(d2) / maxD;
          ctx.strokeStyle = `rgba(${a.c[0]},${a.c[1]},${a.c[2]},${(k * 0.30).toFixed(3)})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          links.push([a, b]);
        }
      }

      // nodes
      for (const n of nodes) {
        const a = 0.55 + 0.35 * Math.sin(time * 1.3 + n.ph);
        ctx.fillStyle = `rgba(${n.c[0]},${n.c[1]},${n.c[2]},${a.toFixed(2)})`; ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.283); ctx.fill();
      }

      // data pulses travelling along links
      spawn += dt;
      if (spawn > 0.55 && links.length && pulses.length < 14) { spawn = 0; pulses.push({ l: links[(Math.random() * links.length) | 0], p: 0, s: rnd(0.35, 0.8), rev: Math.random() < 0.5 }); }
      pulses = pulses.filter((q) => q.p < 1);
      for (const q of pulses) {
        q.p += q.s * dt;
        const [a, b] = q.rev ? [q.l[1], q.l[0]] : q.l, x = a.x + (b.x - a.x) * q.p, y = a.y + (b.y - a.y) * q.p, g = glows[a.c[0] === 139 ? "vi" : a.c[0] === 34 ? "cy" : "em"];
        ctx.globalAlpha = 0.85 * Math.sin(Math.PI * q.p); ctx.drawImage(g, x - 14, y - 14, 28, 28);
        ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 6.283); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    };
    requestAnimationFrame(frame);
  },
});
