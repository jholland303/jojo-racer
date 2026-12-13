# Jojo Racer: technical spec

What's built, and the rules for changing it. Kids 5–12, 1–4 players, one screen, iPhone 15+ controllers.

## 1. Architecture

```
iPhone (play.html) ──┐  WebRTC data channel, same Wi-Fi
iPhone (play.html) ──┼──────────────────────────────►  Computer browser (index.html)
iPhone (play.html) ──┘                                  runs the whole game: physics, rendering,
        │                                               garage (IndexedDB), lobby, results
        └── first handshake only ──► PeerJS free service (0.peerjs.com) ◄── host registers "jojoracer-v1-ABCD"
```

- **The host browser is authoritative.** It runs everything. Phones send inputs and draw their own small UI from state messages. There is no game server.
- **Static site.** Hosting is any static host with https (GitHub Pages now, Cloudflare Pages later).
- **Libraries** load from jsdelivr, pinned: three@0.170.0, peerjs@1.5.4, qrcode-generator@1.4.4. Fonts: Lilita One + Nunito (Google Fonts).
- **Test mode:** add `?local` to both URLs to swap WebRTC for BroadcastChannel. Then the host and "phones" are tabs of one browser. This is used by the automated tests.

## 2. Files

| File | What it does |
|---|---|
| `site/index.html` | Host page: lobby, HUD, results, garage dialog, styles |
| `site/play.html` | Phone page: join, car pick, upload, controller, finished |
| `site/js/net.js` | Transport (PeerJS or BroadcastChannel), same interface |
| `site/js/host.js` | Game: players, race, physics, CPU drivers, items, cameras, HUD |
| `site/js/track.js` | Generic track builder from a map definition: road, ramps, gaps, ice/water zones, curbs, walls or fences, items, pads, podium spot |
| `site/js/maps.js` | The four maps (points, heights, ramps, zones, theme, scenery) |
| `site/js/riders.js` | Brick riders (seated in the car, standing on the podium) and the trophy |
| `site/js/cars.js` | Built-in brick cars, scan loading + normalizing, IndexedDB, thumbnails |
| `site/js/bricks.js` | Brick/stud helpers, palette, canvas textures |
| `site/js/play.js` | Phone controller logic |
| `tests/e2e.js` | Playwright: TV page + 2 phones, upload, race, results (test mode) |
| `tests/net.js` | Playwright: real WebRTC join through PeerJS + keyboard player |

## 3. Protocol (objects over the data channel)

| Dir | `t` | Fields |
|---|---|---|
| phone→host | `join` | `name, clientId` (clientId is kept in localStorage, so a phone that slept gets its slot back) |
| phone→host | `input` | `s` steer −1..1, `g` gas 0..1, `b` brake 0..1, `i` item, `r` reset. Sent on change, at least every 250 ms |
| phone→host | `pick` | `carId` (lobby only) |
| phone→host | `up-start` / `up-chunk` / `up-end` | `name, size` / `i, data` (16 KB ArrayBuffer) / — . Max 60 MB, with backpressure on bufferedAmount |
| host→phone | `welcome` | `slot, color, name` |
| host→phone | `full` | `why`: `race` or `full` |
| host→phone | `cars` | `[{id, name, thumb}]` (thumb is a JPEG data URL) |
| host→phone | `state` | `phase, place, n, lap, laps, item, cd, fin, carId, riderId, map, star, ready, lready`. Sent at 5 Hz |
| host→phone | `riders` | rider list with thumbnails |
| host→phone | `warn` | a rocket is chasing you |
| phone→host | `rider` | `riderId` |
| phone→host | `lready` | `on` — lobby ready toggle (lobby only). Start race refuses while a phone player isn't ready, and lists who |
| phone→host | `car` | `carId, op ('turn'/'mode'/'clean'/'name'), v` — edit your own uploaded car (lobby only); host answers `car-ok` |
| phone→host | `ready` | GO button tapped on the grid (phase `ready`) |
| host→phone | `buzz` | flash the screen (got hit) |
| phone→host | `recipe` | `text` — an AI car code (JSON, may be wrapped in chat text); host answers `up-done` (`recipe:true`) or `recipe-err` |
| host→phone | `recipe-err` | `msg` — kid-friendly reason the car code did not work |
| host→phone | `up-done` / `up-err` | `carId` / `msg`; `up-done` and `car-ok` carry `saved` (false = only kept until the big screen closes) |

Host messages are validated and clamped. Names are escaped before going into the page.

## 4. Game rules (host.js constants)

- 60 Hz fixed step. Arcade model: heading + forward speed, no physics engine. `MAXV 36, ACC 24, BRAKE 42, TURN 1.9`.
- Walls everywhere. The track has a drivable half-width, and cars are pushed back and slowed by the angle of impact. Reset drops you mid-road.
- Progress = signed sample index delta, so you can't cheat by reversing over the line. Finish at `laps × N`.
- Rubber-banding: +8% top speed scaled by place (last gets the full amount). Item odds: Rocket 40% for everyone; last place also gets a 30% Star roll; the rest is Turbo/Brick/Shield weighted toward Turbo for trailing cars.
- Heights: cars have y/vy and gravity (32). Ramps launch, gaps drop you and respawn you just past the gap. Ice lowers grip; water slows to 60%.
- Race ends 3 s after all humans finish, or 30 s after the first human finishes.
- A disconnected phone's car drives itself at cruise speed until it rejoins.
- CPUs: chase a lookahead point with a wandering lane offset, lift on sharp bends, skill 0.90–0.96 so kids can win.

## 5. Car scans

Pipeline (all in the host browser):
GLB → GLTFLoader (Draco + Meshopt supported) → rotate by `frontYaw` → scale longest side to 4.4 units, cap height at 3.4 → center → wheels on y=0 → thumbnail → IndexedDB `{id, name, buffer, frontYaw, createdAt}`.

- The front is guessed from the longest axis. The user turns it in 90° steps until the orange arrow points out the nose.
- Stats are clamped to ±6%: slim → faster, low → better turning.
- Known gap: no mesh simplification yet. Scans over ~300k triangles are flagged in the garage. Phase 2 adds meshoptimizer simplify in a Web Worker.
- Known gap: no automatic floor removal. Crop in Scaniverse before exporting.

## 6. Art rules

Toy-brick world, original. Studded baseplate, stacked walls in red/yellow/blue/white/green, glossy plastic (roughness 0.32). The public game uses only original riders and generic cars. Characters and vehicles the owner does not hold rights to live in a private family pack outside the repo, loaded per computer or shared through the family account.

## 7. Backlog (in order)

1. Garage export/import (download is fine here: this is a real site, not a sandbox)
2. Mesh simplify + texture downscale for heavy scans (Web Worker)
3. Quality setting (shadows/pixel ratio), auto-drop below 40 fps
4. Tracks 2 and 3 (kitchen table, bedroom floor at night). Tracks are data: a list of points + item/pad positions
5. Engine sound per car, music toggle
6. Own signaling + TURN on Cloudflare (Worker + Durable Object, Cloudflare Realtime TURN free tier) to replace the PeerJS public service
7. Bundle libraries locally for offline play
8. Tilt steering (iOS needs a permission tap. Works on https)
