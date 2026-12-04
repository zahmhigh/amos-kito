# Amos Kito: E No Let Me Sleep!

A one-tap browser game set in a Nigerian bedroom at night. You are **Amos Kito**, a cheeky mosquito trying to reach the man asleep under his wrapper, while hanging clothes, bedposts and mosquito coils drift across the room. Touch anything and Amos crashes: *You no see road?!*

**Play it:** https://amoskito.app/

![Amos Kito flying over the sleeping man](assets/images/preview.jpg)

## How to play

- **Tap anywhere** on the title screen to start (except the trophy and sound buttons).
- **Tap, click or press Space** to flap. Gravity pulls Amos down between flaps.
- Fly through the gap in each pair of obstacles to earn a **Bite**.
- Hit the clothes, a bedpost, the coil or its smoke, or the floor, and Amos crashes.
- **NEPA brings light.** Every so often the power comes back. The bulb flickers, someone shouts "Up NEPA!", the room lights up, the sleeper half-wakes and the fan blows gusts that push Amos up and down. Survive until the power cuts again ("NEPA Took Light!") for **+3 Bites**. The first time it happens, a hint says "Fan dey blow! Hold am steady." for 2 seconds, once ever.
- After your first 20 Bites, the game speeds up and the gaps narrow as your score climbs.
- After a crash, tap **Fly again** to restart. It's always in the same spot, so you can tap it without looking. **Share score** sends your score to friends, and **Leaderboard** opens the board.
- Beat your best and a **New best!** strip appears above your score, with its own **Share score** button.
- **Leaderboard.** The first time you set a new best, the game asks for a name to put on the board. After that, every new best posts itself. There are two boards: **This week** (starts over every Monday, 12am Lagos time) and **All time**. The trophy on the title screen opens them too.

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
  ui.js           HTML game over card (the calendar page) and the leaderboard (the WANTED poster)
  online.js       talks to the leaderboard API; keeps the player's name and key
worker/
  index.js        Cloudflare Worker: the leaderboard API under /api/, static files otherwise
migrations/       database tables (Cloudflare D1)
wrangler.jsonc    Worker settings: name, domain, static files, database
assets/
  sprites/        Amos's wing-flap strip and dazed still
  images/         room, sleeper, fan, obstacles, logo, link preview, Ankara edging tile
  audio/          recorded voice lines
```

## Title screen

- **New players** see a "NOTICE TO ALL MOSQUITOES: Dodge these." sheet taped to the wall, right of the window: the clothes line, bedpost and coil with their labels, "Tap to flap through the gaps." and "Pray NEPA no bring light...". It's on the same cream paper as the game over card, and small enough that the bed and the sleeper stay in view.
- **Returning players** (anyone who has scored 5 Bites in one round) see only the room, the logo, their best score and "Tap to fly". The sheet stops showing from the next visit after that round.
- **Tap to fly** is the main action: in the logo's gold, large and gently pulsing, just above the bed.
- Under the best score: **"#1 this week: {name}, {score} bites"** from the weekly leaderboard. Tapping it opens the leaderboard. It's hidden while this week's board is empty or the leaderboard can't be reached.

What the game remembers in the browser (localStorage), for each player:

| Key | Means |
| --- | --- |
| `amoskito.best` | best score on this phone |
| `amoskito.scored5` | has scored 5 Bites in a round: no more notice sheet |
| `amoskito.fanHint` | has seen the fan hint |
| `amoskito.askedName` | has been shown the name box once |
| `amoskito.player` | leaderboard name and secret key |
| `amoskito.weekBest` | best posted this week |
| `amoskito.muted` | sound off |

The sheet's position and size, the 5-Bite threshold, the "Tap to fly" position and the fan hint's text and timing are in the "Title screen" block of [`src/config.js`](src/config.js).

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

The leaderboard runs in the same Cloudflare Worker that serves the game ([`worker/index.js`](worker/index.js)), with a Cloudflare D1 database called `amos-kito` ([`wrangler.jsonc`](wrangler.jsonc)). The screens are HTML laid over the canvas ([`src/ui.js`](src/ui.js)).

### Game over screen

The card is a page from the wall calendar in the bedroom, with dazed Amos crashed on top. Its buttons are pinned to the bottom of the card, so **Fly again** is in exactly the same place, size and style every time. Only the middle of the card changes:

| Round | Middle of the card |
| --- | --- |
| Ordinary crash | "You no see road?!", the crash line, the score, your best |
| New best, no name yet, first time | The **New best!** strip with **Share score**, the score, and the name box |
| New best, name saved | The strip, the score, and "Posted. You're #3 this week." |
| New best, no name, asked before | The strip and the score; no name box |

The name box only ever appears once (`amoskito.askedName` in localStorage). Players who skipped it can put a name down from the leaderboard instead. **Fly again** ignores taps for a moment after the card appears, so a tap meant for the game doesn't restart by accident.

With a name saved, a new best posts itself. A round that beats this week's posted best (but not your all-time best) is posted quietly, so the weekly board stays right.

### Leaderboard screen

An old WANTED poster: "Most wanted mosquitoes this week" or "of all time". The top three stand on a gold, silver and bronze podium. Your own row is red; when it's scrolled out of sight, it sticks to the bottom of the list, and when you're outside the top 50 it's pinned under the list with your rank. Under it: how far you are behind the next person up ("47 bites behind Tunde"). **Challenge a friend** opens the share sheet with your score and https://amoskito.app/. While the board has fewer than 5 names, it says "The board still dey empty. Bring your people come." above that button.

At the bottom, **Privacy: what we keep** opens a short note: what is stored (a display name, a hashed key, scores, a hashed IP address for abuse checks), what isn't (no email, phone number or password), and how to ask for a name to be removed.

> **To do:** put your contact email in the privacy note. In [`index.html`](index.html), search for `REPLACE-WITH-YOUR-EMAIL@example.com` (it appears twice: the link and its text) and replace both.

To remove a player who asks, delete their scores, then their name:

```powershell
npx wrangler d1 execute amos-kito --remote --command "DELETE FROM bests WHERE player_id = (SELECT id FROM players WHERE name = 'Their Name'); DELETE FROM rejections WHERE player_id = (SELECT id FROM players WHERE name = 'Their Name'); DELETE FROM players WHERE name = 'Their Name'"
```

The Ankara edging on both cards is a small tile cut from the sleeper's wrapper and mirrored so it repeats seamlessly (`assets/images/ankara_tile.webp`, 3 KB).

### Accounts

A name only. The name claims a spot and gives the phone a secret key, kept in localStorage. Only a hash of the key is stored. No email or password, so clearing the browser's data, or switching phones, means picking a new name.

Names must be 2 to 20 characters: letters, numbers, spaces and `. , ' - _ ! ? &`. They can't contain "(you)" (the board uses that to mark your row), can't match an existing name ignoring case, spaces and punctuation ("Ade." and "ADE" clash), and are checked against lists of swear words and slurs, including Pidgin and Yoruba ones, with look-alike spellings undone ("f.u.c.k", "fuuuck", "n1gg3r"). The lists are at the top of the worker; words that hide inside real names (Dickson, Hancock, Fagbemi, Niger Delta) are only blocked as whole words, or not at all.

### Score checks

1. When a round starts, the game asks the server for a **run token**. The server stores it with its own clock time.
2. A score must come with that token. Each token works once and expires after 6 hours.
3. The server works out how long the round lasted and refuses any score above what's possible in that time. The limit is one setting, `SCORE_LIMIT` at the top of [`worker/index.js`](worker/index.js): one obstacle pair per 1.4 s, plus 3 Bites per NEPA event (the first possible at 13 s, then at most one per 25 s), times a 1.5 margin for the speed-up, plus 5. For example, a 60 s round can claim at most 81 Bites; a perfect one gets about 59.
4. Submissions are rate-limited per account (12 a minute, 300 an hour) and per IP address (60 a minute), and new names per IP address (30 an hour). The per-IP limits are generous because Nigerian mobile networks put many phones behind one address. They're in `RATE_LIMITS`.

This stops scores sent by hand or replayed, but not someone who rewrites the game in their own browser and plays at a believable pace.

Every refusal is written to the `rejections` table, with the reason, the player, a hash of the IP address (not the address), the score and how long the round lasted. To see whether anyone is trying to cheat:

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT reason, COUNT(*) AS n FROM rejections GROUP BY reason"
```

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT datetime(at/1000,'unixepoch') AS time, reason, score, round(seconds) AS secs, detail, (SELECT name FROM players WHERE id = player_id) AS name FROM rejections ORDER BY at DESC LIMIT 30"
```

Reasons: `too_high` (score impossible for the round's length), `bad_run` (unknown or reused token), `no_run`, `old_run`, `bad_score` (not a whole number), `rate_player`, `rate_ip`, `rate_name`, `name_blocked`. A few `bad_run` or `too_high` now and then can be flaky connections; many from one player or IP hash is someone trying.

Delete a bad entry by hand:

```powershell
npx wrangler d1 execute amos-kito --remote --command "DELETE FROM bests WHERE player_id = (SELECT id FROM players WHERE name = 'Bad Name')"
```

**Recording mode** (`?record=1`) leaves out the HTML screens, so promo clips keep the canvas-drawn game over screen.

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
