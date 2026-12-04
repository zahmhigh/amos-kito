# Amos Kito: E No Let Me Sleep!

A one-tap browser game set in a Nigerian bedroom at night. You are **Amos Kito**, a cheeky mosquito trying to reach the man asleep under his wrapper, while hanging clothes, bedposts and mosquito coils drift across the room. Touch anything and Amos crashes: *You no see road?!*

**Play it:** https://amoskito.app/

![Amos Kito flying over the sleeping man](assets/images/preview.jpg)

## How to play

- **Tap, click or press Space** to flap. Gravity pulls Amos down between flaps.
- Fly through the gap in each pair of obstacles to earn a **Bite**.
- Hit the clothes, a bedpost, the coil or its smoke, or the floor, and Amos crashes.
- **NEPA brings light.** Every so often the power comes back. The bulb flickers, someone shouts "Up NEPA!", the room lights up, the sleeper half-wakes and the fan blows gusts that push Amos up and down. Survive until the power cuts again ("NEPA Took Light!") for **+3 Bites**.
- After your first 20 Bites, the game speeds up and the gaps narrow as your score climbs.
- After a crash, tap **Fly again** to restart, or **Share score** to send your score to friends. When you beat your best, **Share my score** becomes the big button instead.
- **Leaderboard.** Type a name on the game over screen to post your score. After that, every round posts itself. There are two boards: **This week** (starts over every Monday, 12am Lagos time) and **All time**. The trophy on the title screen opens them too.

### Keys

| Key | Does |
| --- | --- |
| Space | Flap |
| M | Mute or unmute (remembered) |
| D | Debug: show hitboxes |
| N | Debug: start the NEPA power event now |

## Run it locally

It's plain JavaScript, HTML and a canvas, with no framework and no build step. The code uses ES modules, which browsers won't load from a `file://` path, so serve the folder with any static web server and open the address it prints:

```powershell
npx serve .
```

or, with Python installed:

```powershell
python -m http.server 8000
```

Then open http://localhost:8000 (or the port `serve` shows). Use your browser's phone emulation to test the portrait layout.

A plain static server runs the game but not the leaderboard (the game over card says it's offline). To run both, use Cloudflare's own dev server, which serves the game plus the API with a local copy of the database:

```powershell
npx wrangler d1 migrations apply amos-kito --local
```

```powershell
npx wrangler dev
```

Then open http://localhost:8787.

## Project structure

```
index.html        page, title and link-preview tags
style.css         full-screen layout, blocks scrolling and zoom
src/
  main.js         boot, fixed-timestep loop (60 updates/s), scaling, input
  game.js         states (title, ready, playing, paused, dying, game over), drawing, share
  mosquito.js     Amos: flap, gravity, ceiling stop, drawing
  obstacles.js    obstacle pairs, scrolling, scoring, difficulty ramp
  nepa.js         power event, lighting, fan gusts, wind lines, banners
  sprites.js      asset table, loader, hitboxes, outlines, obstacle cropping
  audio.js        Web Audio: synthesised effects, recorded voice lines, mute
  config.js       every tunable number in one place
  ui.js           HTML game over card (score, share, name, rank) and the leaderboard
  online.js       talks to the leaderboard API; keeps the player's name and key
worker/
  index.js        Cloudflare Worker: the leaderboard API under /api/, static files otherwise
migrations/       database tables (Cloudflare D1)
wrangler.jsonc    Worker settings: name, domain, static files, database
assets/
  sprites/        Amos's wing-flap strip and dazed still
  images/         room, sleeper, fan, obstacles, logo, link preview
  audio/          recorded voice lines
```

## Tuning

Every number that changes how the game feels lives in [`src/config.js`](src/config.js): gravity, flap push, scroll speed, gap size, the difficulty ramp, NEPA timings, gust strength, death sequence timings, lighting, volumes and the game-over lines. Change a value, reload, and play.

Each sprite's on-screen size and hitboxes are in the asset table at the top of [`src/sprites.js`](src/sprites.js). Hitboxes are in on-screen pixels and cover only the solid parts, so near-misses count as misses. Press **D** in game to see them.

If an image fails to load, the game draws coloured boxes in its place, so it stays playable.

### Game-over lines

Under "You no see road?!", the game over screen shows a Pidgin line that matches what Amos crashed into. The lines live in `GAME_OVER_LINES` in `config.js`, in groups:

| Group | Used when Amos hits |
| --- | --- |
| `clothes` | the clothes line |
| `bedpost` | a bedpost |
| `coil` | a mosquito coil or its smoke |
| `floor` | the floor |
| `general` | anything (mixed in with the group above) |
| `lit` | anything while NEPA's light is on (used on its own) |

The game picks at random from the crash's group plus `general`. If the light was on when he crashed, it uses the `lit` group instead. It never shows the same line twice in a row while there's another to choose. Edit, add or remove lines freely; an empty group is fine.

## Sound

The buzz, snoring, distant generator, fan, light switch, bulb flicker, power cut and crash thud are all synthesised in code with the Web Audio API, so there are no sound licences to track. Sound starts on the first tap, as browsers require.

The voice lines are recordings in `assets/audio/`, listed in `AUDIO_FILES` in `config.js`. To add or replace a sound, put the file in `assets/audio/` and set its path there. Setting a path for an effect (`switch`, `bulbBuzz`, `powerCut`, `thud`) replaces the synthesised version.

The game shows every voice line as text too, so it stays clear with the sound off.

## Deploying

The game lives at **https://amoskito.app/**, hosted on Cloudflare and connected to this repository. Every push to `main` goes live automatically, usually within two minutes, sometimes up to about five. [`wrangler.jsonc`](wrangler.jsonc) tells Cloudflare what to deploy: the Worker, the `amoskito.app` domain, the static files and the database. [`.assetsignore`](.assetsignore) keeps repo files such as this README and the Worker's source off the public site.

The original Cloudflare address, https://amos-kito.banjezamai.workers.dev/, serves the same build. Keep it switched on so links people shared before the move still open the game. Sharing from either address links to `amoskito.app`.

`amoskito.app` is the main address in these places, so shared links and link previews (WhatsApp, X, Telegram) point to it:

- `SHARE_URL` in [`src/config.js`](src/config.js)
- `canonical`, `og:url`, `og:image`, `og:image:secure_url` and `twitter:image` in [`index.html`](index.html)

If the address ever changes, update all of those, and the `routes` entry in `wrangler.jsonc`. The game itself runs on any static host (Netlify, Vercel, GitHub Pages), but the leaderboard needs the Cloudflare Worker.

## Promo clip

`tools/record-clip.js` films a ~23 s portrait clip (1080x1920) for WhatsApp Status, Reels and TikTok, with the game's sound. It opens the game with `?record=1`, which switches on a recording mode (`src/record.js`) with a fixed random seed and an autopilot. Nothing changes for real players. The clip goes to `tools/out/amos-kito-clip.mp4`. You need ffmpeg on your PATH and Microsoft Edge installed (set `REC_CHANNEL=chrome` to use Chrome instead).

```powershell
cd tools; npm install; node record-clip.js
```

`tools/` is kept off the live site by `.assetsignore`.

## Leaderboard

The leaderboard runs in the same Cloudflare Worker that serves the game ([`worker/index.js`](worker/index.js)), with a Cloudflare D1 database called `amos-kito` ([`wrangler.jsonc`](wrangler.jsonc)).

- **Accounts are a name only.** The first post claims the name (2 to 16 letters, numbers or spaces, unique, a short blocklist of rude words) and gives the phone a secret key, kept in localStorage. Only a hash of the key is stored. No email or password, so clearing the browser's data, or switching phones, means picking a new name.
- **Scores are checked, lightly.** Each round asks the server for a round id when it starts. A score is accepted only with an unused round id, and only if it's possible in the round's real length (`MAX_RATE` Bites per second plus `RATE_SLACK`, at the top of the worker). That stops scores typed into the address bar, but not someone who rewrites the game in their browser. Delete a bad entry by hand:

```powershell
npx wrangler d1 execute amos-kito --remote --command "DELETE FROM bests WHERE player_id = (SELECT id FROM players WHERE name = 'Bad Name')"
```

- **Recording mode** (`?record=1`) leaves out the HTML card, so promo clips keep the canvas-drawn game over screen.

If you change the tables, add a new file to `migrations/` and apply it to the live database **before** pushing:

```powershell
npx wrangler d1 migrations apply amos-kito --remote
```

## Size

A player downloads about 550 KB in total (code, art and voice lines), well under the 2 MB budget for loading quickly over mobile data.

## Credits

- Art made with ChatGPT and Spritesheets.ai, then cropped and tuned by hand.
- Voice lines recorded for the game.
- Sound effects synthesised in code.

No licence has been chosen yet, so the code and art aren't licensed for reuse.
