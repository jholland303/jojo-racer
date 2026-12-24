# Jojo Racer

Build a brick car, scan it with an iPhone, race it in the browser. Phones are the controllers.

- `PLAN.md`: decisions, status, phases
- `SPEC.md`: how it works
- `site/`: the whole game (static files, no build step)

## Play
1. Open the site on the computer that shows the race (plug into the TV with HDMI if you like). Click **Full screen**.
2. Each kid scans the QR code with their iPhone camera, types a name, and taps **Join race**. Everyone must be on the same Wi-Fi.
3. Pick a map on the computer. Each kid picks a rider and a car (on the phone, or by tapping the player card on the computer). Each phone taps **I'm ready!** (a green check shows on their card; **Change** un-readies). Press **Start race**: if someone isn't ready the screen says who we're waiting on. On the grid, the yellow blinking **READY** button (where GO is) starts the countdown once everyone taps it; it then turns green.

Maps: **Spider City NYC** (night city, Brooklyn Bridge, Statue of Liberty, Empire State Building, rooftop gap jump), **South Padre Island** (underwater glass tunnel, sandcastle, pier jump), **Breckenridge** (Old Town Main Street, gondola, slopeside hotel, ski jump, ice lake, snow tunnel), **Chula Vista Ranch** (dirt roads, barn and pavilion you drive through, cows, deer, hay-bale jump).

Riders: Jojo (main character), Dingo, Barry, No No, G, Quack Quack, Baby. Built-in cars: Red Racer, Tow Truck, Sunny Buggy, Skid Steer, Papo's Messy SUV and Padre Cart (stretch golf cart, flashing lights). More riders and cars can come from a *pack* (below).

**Rewards:** racers start with 5 riders (Jojo, Dingo, Barry, No No, G) and 4 cars (Red Racer, Tow Truck, Sunny Buggy, Skid Steer). Every finished race unlocks the next rider or car, and the first race unlocks two. Two cars bring a rider in the same race: Padre Cart brings Quack Quack, and the family pack's Miles Mobile brings Baby. Locked ones show as dark silhouettes on the phones. Cars the kids make are always open. A pack can mark one rider or car `finale: true` to make it the last reward. ⚙️ Grown-ups can unlock everything or start the rewards over. Progress is saved in the big screen's browser (`site/js/unlocks.js`).

Mystery bricks: Turbo, Brick (drop behind you), Shield, **Rocket** (40% chance, chases the racer one place ahead) and **Star** (last place only: faster, see-through, can't be hit, spins out anyone it touches). Driving through a mystery brick while holding an item leaves it for someone else. The winner gets a trophy on the podium.

No phones? Use **Add keyboard player** (W A S D + Space, or arrows + Enter).

## Add a scanned car (switched off for now)
Scans are off: `SCAN_ON` in `site/js/config.js` brings them back, or add `?scan` to the page address to try them.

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

## Family accounts (optional)
Logins are only needed to keep cars, get the family pack and use the built-in AI designer. Only people the owner adds
(⚙️ Grown-ups on the big screen) count as family; anyone else can log in but nothing is saved. A garage holds up to 20
custom cars (checked in the game and by the database). Logged out, cars made on that page are kept until the tab closes.
On login, cars already on the computer move into the account. With `site/js/config.js` empty there are no logins and
cars stay in that browser.

**Setup:** open `setup.html` on your copy of the site (for example `https://<you>.github.io/jojo-racer/setup.html`) and
follow the 8 steps: a free Supabase project, `site/setup/setup.sql`, the `car-chat` function, an OpenAI API key saved as
a Supabase secret, then the Project URL and publishable key in `site/js/config.js`. The URL and publishable key are
public by design (row-level security does the guarding). The OpenAI key and the Supabase secret key never go in this repo
or the browser. Test without Supabase: add `&mockcloud` to the host URL (any email, password `racer123`), or run
`node tests/login.js`.

**Leaderboard:** 🏆 on the lobby and results screens. Finishing 1st, 2nd or 3rd gives 3, 2 or 1 points to the name typed on the phone (capitals don't matter). Computer racers and keyboard players get no points. Points stay in the big screen's browser (`site/js/scores.js`); a pack can add starting scores with `setScores`, so family names stay out of the public code.

## Packs (your own riders and cars)
A pack is one `.js` file that adds riders and cars, or replaces built-in ones, without changing the game. Load it in
⚙️ Grown-ups › *Load a pack file*; it stays on that computer, and the owner can share it with the family account so
every family login gets it. Packs are code: only load ones you wrote or trust. Example: `tests/fixtures/test-pack.js`;
the API is in `site/js/packs.js` (`addStyle`, `addCars`, `addRiders`, `setScores`, plus the car and rider kits). Keep packs with
characters you don't own out of a public repo.

## AI car designer: three ways
- **Family (built in):** with family accounts set up and a family login on the big screen, kids chat with the designer
  right on the phone (text and photos). *Build it from 3 photos* copies a real brick car from front, side and top photos. It runs on the owner's OpenAI key through the `car-chat` function, with a
  daily cap per account (`AI_DAILY_LIMIT`, default 80). Forks have it off until their owner sets up their own.
- **Your own ChatGPT or Claude:** the phone's *Open ChatGPT* / *Open Claude* buttons start a chat in the grown-up's own
  account with the designer prompt (also copied). Say **done**, copy the car code back and paste it on the phone.
- **Copy and paste:** *Copy the designer* works with any chat AI.

## Make your own car
On the phone tap **Make my own car**. Two ways:

**Design it with AI (beta, being tested; the page *Make my own car* opens).** Tap *Copy the designer*, paste it into a new Claude or ChatGPT chat, then add photos
of a brick car or describe one. The chat shows the car in 3D (an HTML artifact or canvas built from `site/car-preview.html`) after each change. Say **done** and the chat gives a *car code* (JSON). Paste it on the phone (or pick the
`.json` file, or drop it in the Garage on the computer). The game builds the car from bricks. The designer prompt is
`site/car-prompt.txt`. Car code: `{"jojoracer":1,"name","bricks":[{x,y,z,w,d,h,color,shape}],"wheels":[{z,size,color}],"seat":{x,z}}`
in stud units (x left→right, z back→front, y in brick heights; shapes brick/tile/slope/slope-back/round; up to 400 bricks).
See `site/js/recipe.js`.

**3D scan a real car (switched off for now, see `SCAN_ON`).** A 5-step guide (build, set up, scan in Scaniverse, export GLB, upload).
Print the size guide mat at `template.pdf` (100% / actual size). Uploaded scans are cleaned automatically in the
browser (floor and loose bits removed, levelled, heavy scans thinned; no AI service, nothing leaves the computer).
A car that was off the ground in the scan hovers. The phone preview can turn the car, switch to a **brick version**
(rebuilt from studded bricks) and switch the clean-up off. The same controls are in the Garage on the computer.
