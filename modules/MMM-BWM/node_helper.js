const NodeHelper = require("node_helper");

// Fetches the metrics from bwm-server on a timer and hands them to the front end. Each module instance has its own timer.
module.exports = NodeHelper.create({
  timers: {},
  retries: {},

  runs: {},

  socketNotificationReceived(notification, c) {
    if (notification === "BWM_SLEEP") {
      // switch the panel off first (some laptops keep the backlight lit while suspended), then suspend as the logged-in
      // desktop user; fall back to passwordless sudo if the system asks for it
      require("child_process").exec("xset +dpms; xset dpms force off; sleep 1; systemctl suspend || sudo -n systemctl suspend", (err) => {
        if (err) console.log(`[MMM-BWM] could not suspend: ${err.message}`);
      });
      return;
    }
    if (notification === "BWM_RESTART") {
      // detached, so the restart request survives this process being stopped
      const child = require("child_process").spawn("/usr/bin/pm2", ["restart", "magicmirror"], { detached: true, stdio: "ignore" });
      child.unref();
      return;
    }
    if (notification === "BWM_WAKE") {
      // panel back on, and keep the screen from blanking by itself while awake (the mirror stays lit on purpose)
      require("child_process").exec("xset dpms force on; xset s off -dpms", () => {});
      Object.values(this.runs).forEach((r) => r());
      return;
    }
    if (notification !== "BWM_CONFIG") return;
    clearInterval(this.timers[c.id]);

    const run = async () => {
      try {
        const res = await fetch(c.url, {
          headers: { "X-BWM-Token": c.token },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        this.sendSocketNotification("BWM_DATA", { id: c.id, data: await res.json() });
        clearTimeout(this.retries[c.id]);
      } catch (err) {
        this.sendSocketNotification("BWM_ERROR", { id: c.id, error: err.message });
        // right after a boot the network may not be up yet: retry soon instead of waiting for the next full interval
        clearTimeout(this.retries[c.id]);
        this.retries[c.id] = setTimeout(run, 15000);
      }
    };

    this.runs[c.id] = run;
    run();
    this.timers[c.id] = setInterval(run, c.interval);
  },
});
