# Flip-clock dashboard on an old laptop

![The flip clock, showing 2:39](media/1-flip-clock.png)

An old laptop with a 1366x768 screen runs [MagicMirror²](https://magicmirror.builders/) as a calm, black flip clock. Every 20 seconds it fades to the next slide:

1. **Flip clock**: big hours and minutes cards, a small seconds card, and a hairline that fills across each minute.
2. **Weather**: current conditions and a 5-day forecast.
3. **Leads**: CRM-style numbers (follow-ups, due today, web leads, tasks). **The numbers and names in the screenshots and video for this slide and the agenda are demo data.**
4. **Homelab + Internet**: CPU, RAM, disk, temperature, container and service status, and speed test results.
5. **Solar**: battery level, solar and load power, grid state, energy today.
6. **Agenda**: open tasks (demo data in the screenshots).

[Watch the 35-second video](media/mirror-dashboard.mp4)

| Weather | Solar | Homelab |
|---|---|---|
| ![weather](media/2-weather.png) | ![solar](media/5-solar.png) | ![homelab](media/4-homelab.png) |

An outline-only "AMOLED" look and a matte grain overlay are built in:

| Outline look | |
|---|---|
| ![amoled clock](media/7-amoled-clock.png) | ![amoled solar](media/8-amoled-solar.png) |

## What's in here

| Path | What it does |
|---|---|
| `modules/MMM-BWM-Slides` | The slide rotator (fade out, then fade in), the flip clock with its flip animation, position dots, the outline look (key A) and the matte grain (key M). |
| `modules/MMM-BWM` | The data panels (CRM, server, internet, solar, tasks) and their styles. |
| `modules/MMM-BWM-Ambient` | Burn-in protection (a few pixels of drift every few minutes) and manual dimming (key D). |
| `config/custom.css` | The whole theme: black screen, charcoal cards with a hinge line, big pale-grey condensed numerals, slide layout and fades. |
| `config/config.example.js` | Example config with placeholders. |
| `demo/feed.js` | Made-up data for the panels, so you can run it without a server. |

## Keys

| Key | Action |
|---|---|
| Left / Right | Previous / next slide (rotation pauses for 30 s) |
| P | Pause or resume rotation |
| D | Cycle manual dimming: off, 40%, 65%, 85% |
| A | Switch between filled cards and the outline (AMOLED-style) look |
| M | Matte grain on or off |
| S | Put the laptop to sleep after 3 seconds. Press again to cancel |
| R | Restart MagicMirror after 2 seconds. Press again to cancel |

S and R come with `MMM-BWM` and expect Linux with systemd, X11 and pm2.

## Design notes

- **Fliqlo look**: pure black, charcoal rounded cards split by a hinge line, large pale-grey numerals in Roboto Condensed.
- **Old hardware**: the laptop's CPU runs at about 0.8 GHz, so everything is cheap. Slides fade with opacity only, the flip uses a short CSS animation (the seconds card flips twice as fast), and the whole thing sits around 3% CPU.
- **One slide at a time**: modules carry `bwm-s bwm-s-<slide>` classes. The rotator toggles an "on" class, and the CSS fades the old slide out before the new one fades in, so two slides are never on screen together. Hidden modules keep running, so their data stays fresh.
- **Dark colours for a weak LCD and for photos**: the screen is a low-gamut LCD, so the greys are lifted enough to survive camera photos, and the outline look gives the deepest blacks an LCD can show.
- **Matte grain**: a 128x128 noise tile blended with multiply, so black stays pure black. It's cosmetic and doesn't reduce real glare.

## Try it

1. Install MagicMirror² and copy the folders from `modules/` into its `modules/` directory.
2. Copy `config/custom.css` to MagicMirror's custom stylesheet.
3. Copy `config/config.example.js` to MagicMirror's `config/config.js`. Set your coordinates, and use `http://127.0.0.1:8099/metrics.json` as the panel URL.
4. Start the demo feed with `node demo/feed.js`, then start MagicMirror.

The demo feed serves made-up numbers, so every slide works without a home server.

## Use your own data

The panels poll one JSON endpoint every five minutes and send the configured token in an `X-BWM-Token` header. `demo/feed.js` shows every field. In my setup, a script on a home server collects the numbers. It isn't included, because it is specific to my machines.

You can also skip the data panels and use only the rotator, clock and theme: give any MagicMirror module the classes `bwm-s bwm-s-<slide>` and add the slide's name to `slides`.

## License

[MIT](LICENSE)
