/* MMM-BWM-Slides: a slide rotator plus a Fliqlo-style flip clock.
 *
 * Every module that carries the CSS class "bwm-s" AND "bwm-s-<slide>" belongs to a slide. Only the modules of the current
 * slide get the class "bwm-on" (shown); the rest are faded out by custom.css. Modules stay alive in the background, so their
 * data keeps refreshing while hidden. This module itself is the "clock" slide (give it classes "bwm-s bwm-s-clock").
 *
 * Keys: Right / Left arrow = next / previous slide (rotation pauses for `pauseMs` afterwards), P = pause / resume. */
Module.register("MMM-BWM-Slides", {
  defaults: {
    slides: ["clock", "weather", "business", "homelab", "solar", "agenda"], // order of the slides (names match bwm-s-<name> classes)
    intervalMs: 5000, // how long each slide stays
    pauseMs: 30000,   // after a key press, wait this long before rotating again
    timeFormat: 12,   // 12 or 24
    showDots: true,
    theme: "cards",   // "cards" (filled charcoal cards) or "amoled" (pure black, outlines only); key A switches and remembers the choice
    matte: false,     // fine static grain over the whole picture (cosmetic matte look); key M switches and remembers the choice
    showSeconds: true, // third flip card with a ticking seconds counter
  },

  getStyles() {
    return ["MMM-BWM-Slides.css"];
  },

  start() {
    this.idx = 0;
    this.paused = false;
    this.cards = {};
    this.shown = { h: null, m: null, s: null };
    this.timer = null;
  },

  // ---------- flip clock ----------
  makeCard(unit) {
    const c = document.createElement("div");
    c.className = `fq-card fq-${unit}`;
    c.innerHTML =
      '<div class="fq-half fq-top"><span></span></div>' +
      '<div class="fq-half fq-bot"><span></span></div>' +
      '<div class="fq-flap fq-flap-top"><span></span></div>' +
      '<div class="fq-flap fq-flap-bot"><span></span></div>';
    const q = (s) => c.querySelector(s + " span");
    this.cards[unit] = { el: c, top: q(".fq-top"), bot: q(".fq-bot"), ft: q(".fq-flap-top"), fb: q(".fq-flap-bot") };
    return c;
  },

  setCard(unit, val) {
    const k = this.cards[unit];
    if (!k || this.shown[unit] === val) return;
    const old = this.shown[unit];
    this.shown[unit] = val;
    if (old === null) { // first paint: no animation
      k.top.textContent = k.bot.textContent = k.ft.textContent = k.fb.textContent = val;
      return;
    }
    clearTimeout(k.t);
    k.top.textContent = val; // upper half already shows the new number, the falling flap covers it
    k.bot.textContent = old; // lower half keeps the old number until the flap lands
    k.ft.textContent = old;
    k.fb.textContent = val;
    k.el.classList.remove("fq-flip");
    void k.el.offsetWidth; // restart the CSS animation
    k.el.classList.add("fq-flip");
    k.t = setTimeout(() => {
      k.bot.textContent = val;
      k.ft.textContent = val;
      k.el.classList.remove("fq-flip");
    }, unit === "s" ? 440 : 760); // the seconds card flips twice as fast so it can keep up
  },

  getDom() {
    const wrap = document.createElement("div");
    wrap.className = "fq-wrap";
    const row = document.createElement("div");
    row.className = "fq-row";
    const hc = this.makeCard("h");
    const ap = document.createElement("div");
    ap.className = "fq-ampm";
    hc.appendChild(ap);
    this.ampmEl = ap;
    row.appendChild(hc);
    row.appendChild(this.makeCard("m"));
    wrap.appendChild(row);
    // hairline under the cards that fills across each minute (constant, calm movement)
    const track = document.createElement("div");
    track.className = "fq-track";
    this.fillEl = document.createElement("i");
    track.appendChild(this.fillEl);
    wrap.appendChild(track);
    // footer: date on the left, small seconds card on the right
    const foot = document.createElement("div");
    foot.className = "fq-foot";
    this.dateEl = document.createElement("div");
    this.dateEl.className = "fq-date";
    foot.appendChild(this.dateEl);
    if (this.config.showSeconds) {
      const sec = document.createElement("div");
      sec.className = "fq-sec";
      sec.appendChild(this.makeCard("s"));
      foot.appendChild(sec);
    }
    wrap.appendChild(foot);
    this.tickClock(true);
    return wrap;
  },

  tickClock() {
    if (!this.ampmEl) return;
    const d = new Date(), h24 = d.getHours();
    const twelve = this.config.timeFormat !== 24;
    const h = twelve ? String(h24 % 12 || 12) : String(h24).padStart(2, "0");
    this.setCard("h", h);
    this.setCard("m", String(d.getMinutes()).padStart(2, "0"));
    const sec = d.getSeconds();
    if (this.config.showSeconds) this.setCard("s", String(sec).padStart(2, "0"));
    if (this.fillEl) {
      if (sec === 0) { this.fillEl.style.transition = "none"; this.fillEl.style.transform = "scaleX(0)"; void this.fillEl.offsetWidth; }
      this.fillEl.style.transition = "transform 1s linear";
      this.fillEl.style.transform = `scaleX(${(sec + 1) / 60})`;
    }
    this.ampmEl.textContent = twelve ? (h24 < 12 ? "AM" : "PM") : "";
    this.dateEl.textContent = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  },

  // ---------- slide rotation ----------
  notificationReceived(n) {
    if (n === "DOM_OBJECTS_CREATED") this.setup();
  },

  setup() {
    if (this.ready) return;
    this.ready = true;
    const slides = this.config.slides;
    if (this.config.showDots) {
      this.dots = document.createElement("div");
      this.dots.className = "fq-dots";
      slides.forEach(() => this.dots.appendChild(document.createElement("i")));
      document.body.appendChild(this.dots);
    }
    this.applyTheme(this.savedTheme() || this.config.theme);
    const sm = this.savedFlag("bwm-matte");
    document.body.classList.toggle("bwm-matte", sm == null ? !!this.config.matte : sm === "on");
    this.show(0);
    this.startTimer();
    // preview helper: http://<mirror>:8080/#slide=3 freezes on that slide (0-based) and switches the night dimming off
    const hm = /slide=(\d+)/.exec(location.hash || "");
    if (hm) {
      this.paused = true;
      clearTimeout(this.timer);
      this.show(parseInt(hm[1], 10));
      setTimeout(() => document.querySelectorAll("body > div").forEach((e) => { if (e.style.zIndex === "9999") { e.style.transition = "none"; e.style.opacity = 0; } }), 1500);
    }
    // tick right after every full second so the seconds card flips on time (a plain 1 s interval drifts)
    const tick = () => { this.tickClock(); setTimeout(tick, 1000 - (Date.now() % 1000) + 15); };
    tick();
    document.addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "ArrowRight") { this.show(this.idx + 1); this.startTimer(this.config.pauseMs); }
      else if (e.key === "ArrowLeft") { this.show(this.idx - 1); this.startTimer(this.config.pauseMs); }
      else if ((e.key || "").toLowerCase() === "p") { this.paused = !this.paused; }
      else if ((e.key || "").toLowerCase() === "m") {
        const on = !document.body.classList.contains("bwm-matte");
        document.body.classList.toggle("bwm-matte", on);
        try { localStorage.setItem("bwm-matte", on ? "on" : "off"); } catch (err) { /* not remembered */ }
        this.toast(on ? "Matte grain: on" : "Matte grain: off");
      }
      else if ((e.key || "").toLowerCase() === "a") {
        const next = document.body.classList.contains("bwm-amoled") ? "cards" : "amoled";
        this.applyTheme(next);
        try { localStorage.setItem("bwm-theme", next); } catch (err) { /* storage can be unavailable; the choice just won't be remembered */ }
        const t = document.createElement("div");
        t.textContent = next === "amoled" ? "Look: AMOLED (black + outlines)" : "Look: filled cards";
        t.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:10001;padding:12px 22px;border-radius:14px;font-size:18px;color:#fff;background:rgba(40,40,40,0.95);border:1px solid #666;";
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 1800);
      }
    });
  },

  savedFlag(key) {
    try { return localStorage.getItem(key); } catch (err) { return null; }
  },

  toast(text) {
    const t = document.createElement("div");
    t.textContent = text;
    t.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:10001;padding:12px 22px;border-radius:14px;font-size:18px;color:#fff;background:rgba(40,40,40,0.95);border:1px solid #666;";
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  },

  savedTheme() {
    try { const v = localStorage.getItem("bwm-theme"); return v === "amoled" || v === "cards" ? v : null; } catch (err) { return null; }
  },

  applyTheme(t) {
    document.body.classList.toggle("bwm-amoled", t === "amoled");
  },

  startTimer(firstDelay) {
    clearTimeout(this.timer);
    const loop = () => {
      if (!this.paused) this.show(this.idx + 1);
      this.timer = setTimeout(loop, this.config.intervalMs);
    };
    this.timer = setTimeout(loop, firstDelay || this.config.intervalMs);
  },

  show(i) {
    const slides = this.config.slides, n = slides.length;
    this.idx = ((i % n) + n) % n;
    slides.forEach((name, k) => {
      const on = k === this.idx;
      document.querySelectorAll(`.bwm-s-${name}`).forEach((el) => el.classList.toggle("bwm-on", on));
    });
    if (this.dots) Array.from(this.dots.children).forEach((d, k) => d.classList.toggle("on", k === this.idx));
  },
});
