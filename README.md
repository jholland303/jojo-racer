# Brick Racers

Build a brick car, scan it with an iPhone, race it in the browser. Phones are the controllers.

- `PLAN.md`: decisions, status, phases
- `SPEC.md`: how it works
- `site/`: the whole game (static files, no build step)

## Play
1. Open the site on the computer that shows the race (plug into the TV with HDMI if you like). Click **Full screen**.
2. Each kid scans the QR code with their iPhone camera, types a name, and taps **Join race**. Everyone must be on the same Wi-Fi.
3. Pick cars, then press **Start race** on the computer.

No phones? Use **Add keyboard player** (W A S D + Space, or arrows + Enter).

## Add a scanned car
1. On the iPhone, scan with **Scaniverse** (free). Put the car on a patterned placemat in soft daylight and walk slowly around it. Crop out the table.
2. Share › Export › **GLB**.
3. On the phone's join screen, tap **Add my scanned car**. Or AirDrop the file to the computer and drag it onto the game.
4. In **Garage**, use Turn left / Turn right until the orange arrow points out the car's nose.

Cars are saved in that computer's browser.

## Run locally
    python3 -m http.server 8765 --directory site
Open http://localhost:8765/?local for the TV page and http://localhost:8765/play.html?r=CODE&local in other tabs as "phones" (test mode, one browser). Real iPhones need the https site.

## Tests (Playwright)
    GLB=/path/to/any-car.glb node tests/e2e.js   # test mode: TV + 2 phones, upload, race, results
    node tests/net.js                            # real WebRTC join through PeerJS + keyboard player

## Deploy
- **GitHub Pages:** Settings › Pages › Source: **GitHub Actions**. The included workflow (`.github/workflows/pages.yml`) publishes `site/` on every push to `main`.
- **Cloudflare Pages:** Workers & Pages › Create › Pages › Connect to Git › pick this repo › Build command: none › Output directory: `site`.
