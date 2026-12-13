# Brick Racers: plan

A browser racing game. Kids build a brick car, scan it with an iPhone, and race it. A computer (on HDMI to a TV if you want) shows the race; each kid's iPhone is the controller. Nothing to install. It's a gift you send as a link.

## Decision

| Piece | Choice | Cost |
|---|---|---|
| Game | Static website: Three.js 3D in the browser | $0 |
| Hosting | **GitHub Pages** for the prototype (I can set it up from here). Move to **Cloudflare Pages** when you buy the domain | $0 |
| Phone ↔ computer | WebRTC peer-to-peer. The free PeerJS service makes the introduction, then game traffic goes straight across the home Wi-Fi | $0 |
| Scanning | **Scaniverse** (free, works on every iPhone 15/16/17), export GLB | $0 |
| Saved cars | In the race computer's browser | $0 |
| Domain | Only after the prototype proves itself. Cloudflare Registrar sells at cost, ~$10/yr for a .com | later |

Why both: GitHub Pages is one step from where the code lives, so it's the fastest way to get the https link that iPhones need. Cloudflare Pages deploys from the same GitHub repo, adds the at-cost domain, and gives a free way to run our own connection service later (Phase 3). The move takes about 10 minutes in the Cloudflare dashboard.

## Status: prototype built and tested

Working now (tested end to end in an automated browser, including the real WebRTC connection):
- Lobby on the computer with a QR code and 4-letter room code; up to 4 players
- iPhone controller: slide-to-steer, GO, brake, item, reset, and an **auto-gas** switch for little kids
- Keyboard players (2 per keyboard), so it's playable with zero phones
- Computer racers fill empty spots
- One track (Backyard Baseplate): brick walls, curbs, trees, grandstand, start arch, boost pads, item bricks
- Items: Turbo, Brick (drop behind you), Shield. Last place gets slightly better items and +8% top speed so nobody gets lapped
- 1–4 player split screen, minimap, lap counter, places, wrong-way warning, podium with times
- **Your car:** upload a GLB from the phone (or drag onto the computer). It is auto-centered, sized, and set on the ground. Turn it until the arrow points out the front. Its shape sets small speed/turning stats (±6% max)
- Phones that sleep rejoin their own slot. A disconnected car drives itself slowly until the phone is back

Not yet verified (needs your hardware):
- Frame rate on the actual race computer (the test machine has no GPU)
- Real iPhone touch feel, and Scaniverse scans of real brick cars

## Strongest objections

1. **Scan quality is still the biggest risk.** Phone scans of small glossy bricks come out lumpy, and Scaniverse includes the table unless you crop it. The game hides flaws (distance camera, motion). It can't hide a car scanned sitting on a cluttered table. Test with one real car before you gift it.
2. **It depends on a free service you don't control.** PeerJS's public introduction service has no uptime promise. If it's down, phones can't join (keyboard play still works). Phase 3 replaces it with our own on Cloudflare's free tier.
3. **The first load needs internet**, because the 3D engine loads from a public CDN. "Same Wi-Fi with internet" is the real requirement. Fully offline play would mean bundling the libraries. That's easy, but not worth it until someone asks.
4. **Cars live in one browser.** Clearing browser data or switching computers loses the garage. Phase 2 adds export/import.

## Phases

| Phase | Result | Done when |
|---|---|---|
| **1. Prototype** ✅ built | Everything above | You and your son race on your TV with real iPhones and a real scanned car |
| **2. Gift-ready** | Live on Cloudflare Pages, printed scanning card, garage export/import, 2 more tracks, sound polish, quality setting for weaker computers | A nephew's family plays from just the link, no help |
| **3. Reliability** | Our own connection service + relay on Cloudflare (free tier), so no PeerJS dependency and it works on guest Wi-Fi too | Join works on a hotel/guest network |
| **4. Optional** | Custom domain, tilt steering, best-lap ghosts, a shared online garage so cousins can race each other's cars | As wanted |

## Your next steps (about 30 minutes)

1. Let me put it on GitHub Pages (needs your OK), then open the link on your computer and join with two iPhones.
2. Scan one real car with Scaniverse and upload it.
3. Tell me what felt wrong.
