/* Example MagicMirror config for the flip-clock dashboard. Copy the parts you need into your own config/config.js.
   The three MMM-BWM data panels read a small JSON feed from your own server; that feed script is not part of this repo.
   Replace the placeholders (YOUR-SERVER, YOUR_TOKEN, coordinates) with your own values and never commit the real ones. */
let config = {
  locale: "en-US",
  modules: [
    // current weather: its class puts it on the "weather" slide
    { module: "weather", position: "top_left", classes: "bwm-s bwm-s-weather bwm-w-now",
      config: { weatherProvider: "openmeteo", lat: 0.0, lon: 0.0, timeFormat: 12, windUnits: "kmh" } },
    // 5-day forecast, same slide
    { module: "weather", position: "top_left", header: "Weather Forecast", classes: "bwm-s bwm-s-weather bwm-w-fc",
      config: { weatherProvider: "openmeteo", type: "forecast", lat: 0.0, lon: 0.0, maxNumberOfDays: 5, appendLocationNameToHeader: false } },

    { module: "MMM-BWM-Ambient", position: "fullscreen_below", config: { draw: false } }, // burn-in pixel shift + manual dimming (key D)

    // data panels: "bwm-s bwm-s-<slide>" picks the slide each one appears on
    { module: "MMM-BWM", position: "top_left", header: "Business", classes: "bwm-s bwm-s-business",
      config: { mode: "crm", url: "http://YOUR-SERVER:8099/metrics.json", token: "YOUR_TOKEN" } },
    { module: "MMM-BWM", position: "top_left", header: "Homelab", classes: "bwm-s bwm-s-homelab bwm-h-server",
      config: { mode: "server", url: "http://YOUR-SERVER:8099/metrics.json", token: "YOUR_TOKEN" } },
    { module: "MMM-BWM", position: "top_left", header: "Internet", classes: "bwm-s bwm-s-homelab bwm-h-net",
      config: { mode: "net", url: "http://YOUR-SERVER:8099/metrics.json", token: "YOUR_TOKEN" } },
    { module: "MMM-BWM", position: "top_left", header: "Solar", classes: "bwm-s bwm-s-solar",
      config: { mode: "solar", url: "http://YOUR-SERVER:8099/metrics.json", token: "YOUR_TOKEN" } },
    { module: "MMM-BWM", position: "top_left", header: "Today's agenda", classes: "bwm-s bwm-s-agenda",
      config: { mode: "tasks", maxItems: 7, url: "http://YOUR-SERVER:8099/metrics.json", token: "YOUR_TOKEN" } },

    // the flip clock is also the first slide and the rotator
    { module: "MMM-BWM-Slides", position: "top_left", classes: "bwm-s bwm-s-clock",
      config: { slides: ["clock", "weather", "business", "homelab", "solar", "agenda"], intervalMs: 20000, timeFormat: 12, showSeconds: true, theme: "cards", matte: false } },
  ],
};
if (typeof module !== "undefined") { module.exports = config; }
