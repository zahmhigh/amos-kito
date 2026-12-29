# Amos Kito: E No Let Me Sleep!

A one-tap browser game set in a Nigerian bedroom at night. You are **Amos Kito**, a cheeky mosquito trying to reach the man asleep under his wrapper, while hanging clothes, bedposts and mosquito coils drift across the room. Touch anything and Amos crashes: *You no see road?!*

**Play it:** https://amoskito.app/

![Amos Kito flying over the sleeping man](assets/images/preview.jpg)

## How to play

- **Tap anywhere** on the title screen to start. The buttons take their own taps, and a tap within 12 px of one does nothing.
- **Tap, click or press Space** to flap. Gravity pulls Amos down between flaps.
- Fly through the gap in each pair of obstacles to earn a **Bite**.
- Hit the clothes, a bedpost, the coil or its smoke, or the floor, and Amos crashes.
- **NEPA brings light.** Every so often the power comes back. The bulb flickers, someone shouts "Up NEPA!", the room lights up, the sleeper half-wakes and the fan blows gusts that push Amos up and down. Survive until the power cuts again ("NEPA Took Light!") for **+3 Bites**. The first time it happens, a hint says "Fan dey blow! Hold am steady." for 2 seconds, once ever.
- **Flap gently.** Every flap is noise, and noise wakes the sleeping man. His mood shows in a small bubble above his head: "Zzz", then "Hmm...", then "Who dey there?!" (he opens his eyes). Push him too far and he swats: a band across the room at Amos's height pulses red, the shadow of his two hands slides in to frame it, then the hands clap shut on it. Be out of that band when they meet, or *Dem don slap you!* See [Noise and the swat](#noise-and-the-swat).
- After your first 20 Bites, the game speeds up and the gaps narrow as your score climbs.
- **Tricky obstacles** come after 20 Bites: a clothes line that sways, a torn mosquito net, an electric mosquito bat, a wall gecko (agama) and Oga's insecticide spray. Each one warns you first. See [Phase 2.4](#phase-24-tricky-obstacles-after-20-bites-tricky_).
- **A second room**, the Face-me-I-face-you corridor, opens at 250 total Bites (unranked; see [Phase 2.5](#phase-25-the-face-me-i-face-you-corridor)).
- After a crash, tap **Fly again** to restart. It's always in the same spot, so you can tap it without looking. **Share score** sends your score to friends, and **Leaderboard** opens the board.
- Beat your best and a **New best!** strip appears above your score, with its own **Share score** button (which then replaces the small one next to **Leaderboard**, so there's only ever one).
- **Leaderboard.** Each time you set a new best without a name, the game asks for one to put on the board. Once you have a name, every new best posts itself. There are two boards: **This week** (starts over every Monday, 12am Lagos time) and **All time**. The trophy on the title screen opens them too.

### Keys

| Key | Does |
| --- | --- |
| Space | Flap |
| M | Mute or unmute (remembered) |
| D | Debug: show hitboxes |
| N | Debug: start the NEPA power event now |
| W | Debug: the sleeper swats now, at Amos's height (D shows the band) |
| 1–5 | Debug: the next pair made is a tricky obstacle: 1 swaying line, 2 net, 3 bat, 4 gecko, 5 spray |
| L | Debug, in the corridor: the landlord comes now (once NEPA or a swat is over) |

Using D, N, W, L or 1–5 during a round makes it a debug round: it sets no best and posts no score.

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
style.css         full-screen layout, blocks scrolling and zoom; the game over card, leaderboard and privacy note
src/
  main.js         boot, fixed-timestep loop (60 updates/s), scaling, input
  game.js         states (title, ready, playing, paused, dying, game over), drawing, share text
  mosquito.js     Amos: flap, gravity, ceiling stop, drawing
  obstacles.js    obstacle pairs, scrolling, scoring
  tricky.js       Phase 2.4: the tricky obstacles (which pairs, their timing, hitboxes and drawing)
  course.js       each mode's numbers: speed, gap size, spacing, gap heights, the difficulty ramp
  rng.js          seeded random streams for rooms everyone flies alike (Daily Room, Beat my round)
  daily.js        the Daily Room: today's try, its gameplay key, retries, share text, stamps
  progress.js     Phase 2.3: the versioned save, total Bites, outfit unlocks, weekly missions
  outfits.js      outfit art, drawing it over Amos, and the golden-wings sprite swap
  wardrobe.js     the wardrobe, missions panel and the game over card's progress line
  guide.js        the guided first flight's words, guide line and flap arc
  learner.js      Small small mode: who is offered it, moving between its levels
  nepa.js         power event, lighting, fan gusts, wind lines, banners
  noise.js        noise meter, the sleeper's swat, sound rings, sleep bubble
  recap.js        Phase 3: the swat recap picture and the "so close" line
  drill.js        Phase 3: Wake Oga, the buzz drill (off)
  sprites.js      asset table, loader, hitboxes, outlines, obstacle cropping
  audio.js        Web Audio: synthesised effects, recorded voice lines, mute
  config.js       every tunable number in one place
  ui.js           HTML game over card (the calendar page) and the leaderboard (the WANTED poster)
  online.js       talks to the leaderboard API; keeps the player's name and key
  sharecard.js    the score card image (a WANTED poster, 1080x1920 JPEG) for Share score
  track.js        anonymous usage counters and the session count
  home.js         the "add to home screen" note on the title screen
worker/
  index.js        Cloudflare Worker: the leaderboard and usage-counter API under /api/, static files otherwise
migrations/       database tables (Cloudflare D1)
wrangler.jsonc    Worker settings: name, domain, static files, database
assets/
  sprites/        Amos's wing-flap strip and dazed still
  images/         room, sleeper, fan, obstacles, logo, link preview, Ankara edging tile
  audio/          recorded voice lines
```

## Title screen

Kept simple since 22 December 2026. From top to bottom, in the 360x640 game space:

- **The trophy and sound buttons**, and the logo.
- **One status line** (y 160-210). Tapping it opens the leaderboard on This week. It says "You dey #1 this week · 109 Bites" when the player leads, otherwise "Best 42 · #1 Amos, 109", or "#1 this week: Amos, 109" with no best yet. With the leaderboard empty or out of reach it's "Best 42", or nothing without a best. A long name is cut short, never the numbers.
- **Amos** hovering at about y 250 (`TITLE_HOVER_Y`), and **Tap to fly** at y 330: the only gold words under the logo. The words sit between the wall calendar (bottom edge y 307) and the lantern (top y 349), and touch neither, nor Amos, at any point of the pulse or the bobbing. Only the drawing is higher: a round still starts with Amos at y 300, and he glides down to it in the first third of a second.
- **The Daily Room card** (y 432-476): the date, "Today's room #2" and a short status. Until today's try is used it's cream paper with a chevron; after that it's dark and quiet. The status is "1 try", the score once flown ("95 Bites"), "No score" (left mid-flight), "Flying…" (in another tab), "Offline", or "New rules today · Reload". A friend's challenge takes this place while one is open.
- **The sleeping man**, with nothing over him. The bed is drawn 17 px higher on this screen only (`TITLE_BED_LIFT`) and settles back as the round starts. It's a drawing: no hitbox moves.
- **Three quiet buttons** (y 582-634): **Rooms**, **Missions** and **Wardrobe**. A red dot shows only for something not seen yet: on Missions a new week's missions or a finished one, on Wardrobe a new outfit. It clears when that page is opened and stays cleared after a reload.

**Features show gradually** (`SHOW_*` in the config; checked on the title screen, so a new one appears on the next visit):

| When | Shows |
| --- | --- |
| First visit | the logo, Tap to fly, the trophy, sound and Skip intro |
| After the first round | the status line |
| After 5 Bites in one round | the Daily Room card |
| After 3 finished rounds | Rooms, Missions, Wardrobe |
| Saved best of 5 or more | everything |

**The Rooms sheet** lists **Bedroom** (the normal game), **Today's room**, **Chill** ("No score, no wahala") and **Face-me-I-face-you** ("Soon"). The one the next round is flown in says "You dey here". **How to fly** is at its foot.

Behind any sheet the room goes dark, and the logo, status line, cards and buttons are hidden. The ×, a tap outside or Escape closes it.

**Phones with a home indicator:** `viewport-fit=cover` lets the game reach the edges. Where the bar under the game is smaller than the phone's bottom safe area (`--safe-b` in `style.css`), `src/main.js` fits the game above it, so the bottom buttons stay clear. The text here is at least 16 px in game space and the bottom buttons 52 px high: 14 and 46 CSS px on a 320x568 phone.

- From the player's **3rd session**, a small paper note may ask: "Carry Amos go your home screen? One tap to play next time." with **Add** and **Not now**. See [Add to home screen](#add-to-home-screen).

What the game remembers in the browser (localStorage), for each player:

| Key | Means |
| --- | --- |
| `amoskito.best` | best score on this phone |
| `amoskito.scored5` | has scored 5 Bites in a round: the Daily Room card shows |
| `amoskito.missionsSeen` | the week and finished missions last seen in the Missions panel, for its red dot |
| `amoskito.fanHint` | has seen the fan hint |
| `amoskito.noiseHint` | has seen the "Easy! Your buzz dey wake am." hint |
| `amoskito.player` | leaderboard name and secret key |
| `amoskito.weekBest` | best posted this week |
| `amoskito.muted` | sound off |
| `amoskito.device` | the anonymous device ID (a random UUID) for the usage counters |
| `amoskito.session` | how many sessions so far, and when the player was last here |
| `amoskito.homePrompt` | how often the home screen note has shown, when it may show again, and whether it's done |
| `amoskito.trackLocal` | testing only: set to `1` to send usage counters from localhost |

When each feature shows, the status line's words, the "Tap to fly" position, the 12 px tap guard and the fan hint's text and timing are in the "Title screen" block of [`src/config.js`](src/config.js).

## Tuning

Every number that changes how the game feels lives in [`src/config.js`](src/config.js): gravity, flap push, scroll speed, gap size, the difficulty ramp, NEPA timings, gust strength, death sequence timings, lighting, volumes and the game-over lines. Change a value, reload, and play.

Each sprite's on-screen size and hitboxes are in the asset table at the top of [`src/sprites.js`](src/sprites.js). Hitboxes are in on-screen pixels and cover only the solid parts, so near-misses count as misses. Press **D** in game to see them.

If an image fails to load, the game draws coloured boxes in its place, so it stays playable.

## Phase 2.1 switches

Five features, each with its own switch near the end of [`src/config.js`](src/config.js). All five are on (since 20 December 2026). Set one to `false` to turn that feature off. With every switch off, the game plays exactly as before: 40 autopilot rounds gave the same scores, crashes and frame counts as the version before Phase 2.1.

| Switch | What it turns on |
| --- | --- |
| `GUIDED_FLIGHT` | The guided first flight for new players |
| `CRASH_TIPS` | Tips on the game over card, and a practice replay of the opening |
| `SMALL_SMALL` | Small small mode, an easier game for players who are stuck |
| `GAME_FEEL` | Small touches borrowed from Chrome's dinosaur game |
| `DODGE_REWARD` | +2 Bites for dodging the sleeper's swat |

`FALL_GRAVITY_MULT` (default 1.0) makes Amos fall faster than he rises, if set above 1. It isn't tied to a switch. A flap already sets Amos's upward speed rather than adding to it, so a flap in a dive lifts as much as one from a hover.

**Modes.** Every round has a mode, sent with `round_start` and `round_end`:

| Mode | When | On the leaderboard |
| --- | --- | --- |
| `classic` | the normal game | yes |
| `guided` | the guided first flight, and How to fly | no |
| `practice` | the opening replayed after crashes (`CRASH_TIPS`) | no |
| `learner` | Small small | no |
| `daily` | the Daily Room's official flight (`DAILY_ROOM`) | on the Today board only |
| `practice` | also a practice flight of the Daily Room | no |
| `challenge` | a friend's room from a Beat my round link (`DAILY_ROOM`) | no |

Rounds that aren't `classic` show a tag (Practice, Small small) in the corner and on the game over card. They never set a best, never ask for a run token and never post. Neither do recording-mode or debug rounds.

### Guided first flight (`GUIDED_FLIGHT`)

A new player (no best, never finished or skipped the lesson) starts in a guided round. The numbers are in `GUIDED` in `config.js`:

| Moment | Player sees | Game does |
| --- | --- | --- |
| Takeoff | "Tap make Amos fly." | 2 s of clear air; the first tap draws a short arc showing where one flap carries Amos |
| First fall | "Stop tapping make e come down." | a wide opening just below, with a dotted guide line through its centre |
| Gap 1 | "1 Bite! You don start." | soft tick; the next gap is almost level |
| Gap 2 | "Small taps. Give am space." | the next gap a little higher; the guide line fades |
| Gap 3 | "You sabi fly!" | the words stop; the lesson is done |

Gaps 1–3 move at 75% speed and are 140% as tall. Each gap's centre is at most 64 px from the last. Gaps 4–6 ease back to normal, and the noise meter, NEPA, coil smoke and gusts start after gap 6. Gravity, flap push and max fall speed don't change. The first floor touch before gap 1 bounces Amos up once, with "Tap now!".

The title screen keeps to Tap to fly, the trophy, mute and **Skip intro** while the lesson waits: no status line, cards or bottom buttons, no home-screen note, and no hint lines during the flight. Clearing gap 3, tapping Skip intro or taking Small small ends the lesson for good (`amoskito.lesson`). After that, **How to fly** at the foot of the Rooms sheet plays the guided flight again. The counter `tutorial_step` records each gap (`done`) or a skip (`skipped`).

### Crash tips (`CRASH_TIPS`)

While the best is under 3 (`TIPS_UNTIL_BEST`) and the round also scored under 3, the game over card shows a tip for what Amos hit in place of the joke line (`TIPS`). If two normal rounds in a row end at the same gap of the opening (before gap 3), the next round is a practice round: the guided opening with its guide line, without the words.

### Small small (`SMALL_SMALL`)

Offered on the game over card after the 3rd round (guided rounds count) if the best is still under 3 and so was that round's score: "This one dey hard? Make we do am small small." **Yes, make am easy** starts it at level 3, and ends an unfinished guided lesson for good. **I go manage** declines. The offer comes back once in each of the 2nd and 3rd sessions while the best stays under 3. The numbers are in `LEARNER` in `config.js`:

| | Level 3 (easiest) | Level 2 | Level 1 |
| --- | --- | --- | --- |
| Speed (normal 160 px/s) | 120 | 133 | 147 |
| Gap size (normal 190 px) | 266 | 241 | 215 |
| Pair spacing (normal 220 px) | 260 | 247 | 233 |
| Coil smoke | harmless | harmless | deadly |
| Free knock (bounce off the first bump, "Shake body!") | yes | yes | no |
| NEPA's first light (normal: from 3 Bites) | from 10 Bites | from 8 | from 5 |
| Gust strength | half | two thirds | five sixths |

Each level sits evenly between the normal game and `LEARNER.EASY`.

At every level there's no noise meter or swat, and no speed-up after 20 Bites. Gravity, flap push and max fall speed are the same as the normal game. A round of 8+ Bites moves one level towards normal; three rounds in a row under 2 move one level back. Leaving level 1 is **graduating**: the card says "You don graduate! Oga don dey wait.", Amos wears a graduation cap from then on (`amoskito.cap`), and the normal game's noise hint shows again. Scores in Small small never reach the leaderboard. The share card gets a "Small small" sash.

The cap is two images in `assets/images/`, each at the same pixel scale as the Amos image it sits on, and placed by `CAP_ON` in `src/sprites.js`: `cap_graduation.webp` (54 x 26) with its top-left at (60, 20) in every `mosquito_fly.png` frame, and `cap_graduation_dazed.webp` (127 x 218) at (204, -6) on `mosquito_dazed.webp`. It follows Amos's tilt and death spin, and shows on the dazed still in the room, the game over card (`#over .amos-cap` in `style.css`) and the share card. It's decoration only and never changes a hitbox.

### Game feel (`GAME_FEEL`)

The numbers are in `FEEL` in `config.js`.

- Fly again ignores taps for 750 ms instead of 300–350 ms.
- Obstacle hitboxes have their corners cut by 4 px, so a graze on a corner slips past. D draws the cut shape.
- No gap's centre is further from the last than Amos can reach in the time between them (with a safety margin).
- No more than two of the same bottom obstacle in a row.
- The first pair starts a little further away.
- Amos tilts nose up after a flap and nose down as he falls.
- Every 10 Bites the score pulses with a chime, bigger at 50 and 100. At 100 the window turns to dawn and a rooster crows: "Morning don reach!"

Amos's own hitbox is the same as before.

### Dodge reward (`DODGE_REWARD`)

When the swat's clap closes without Amos in it, he earns 2 Bites ("+2 · Oga miss!", and "E no catch am!" the first time). That's at most 2 paid dodges a round, at least 3 gaps apart. Later dodges just say "Oga miss!". It's paid only when the clap finishes, and never for a swat started with W. When a round had bonuses, the game over card adds a breakdown such as "18 gaps + 3 NEPA + 2 dodge = 23 Bites". The counter `dodge_reward` records each paid dodge.

The server's score limit allows 4 more Bites, but only for runs started with this switch on (see [Score checks](#score-checks)).

### Trying them

To turn switches on in your own browser without editing `config.js`, run this in the console and reload:

```js
localStorage.setItem('amoskito.testHook', '1');
localStorage.setItem('amoskito.testFlags', JSON.stringify({ GUIDED_FLIGHT: true, SMALL_SMALL: true }));
```

`amoskito.testFlags` overrides any `config.js` value. The hook also puts `game` and `audio` on `window`. Remove both keys to go back. Players never have them set.

### Noise and the swat

Every flap makes noise, and noise wakes the sleeping man. The whole mechanic is in [`src/noise.js`](src/noise.js) and switches off with one setting: `NOISE_ENABLED: false` in `config.js` removes the meter, swats, sound rings, bubble, hint, and the game plays exactly as before.

**The annoyance meter** runs from 0 to 100. It starts at 0 each round and is frozen during the death sequence.

- Each flap adds `NOISE_PER_FLAP` (8).
- After `NOISE_DRAIN_DELAY_S` (0.15 s) without a flap, it drains at `NOISE_DRAIN_PER_S` (20 a second). Holding altitude takes a flap about every 0.6 s, so each of those gaps drains about 9 against the 8 a flap adds: calm flying keeps the meter low, and only flapping more than needed fills it.
- While NEPA's light is on he's half awake already, so it drains at `NOISE_DRAIN_LIT_MULT` (0.5) of that speed.

**The swat** starts when the meter reaches 100, but never in the first `SWAT_GRACE_START_S` (5 s) of a round, nor within `SWAT_COOLDOWN_S` (3 s) of the last swat ending.

1. It targets a band `SWAT_BAND_H` (64 px) tall, centred on Amos's height at that moment. The band doesn't follow him. It's kept far enough from the top and bottom of the screen that the hands are always fully on screen.
2. **Warning** (`SWAT_WARNING_S`, 0.8 s), starting with a short whoosh (`WHOOSH_VOL`):
   - The band itself is tinted red, pulsing between `SWAT_BAND_TINT_MIN` (15%) and `SWAT_BAND_TINT_MAX` (35%) opacity `SWAT_BAND_PULSE_HZ` (6) times a second, with a thin red line along its top and bottom edges (`SWAT_BAND_COLOR`). It's drawn over the obstacles but behind Amos, so he keeps his normal colours.
   - On top of the band, the two open hands slide in from the right (over `SWAT_SLIDE_S`) as a see-through black shadow (`SWAT_SHADOW_ALPHA`, 65%). The top hand sits on the band's top edge and the bottom hand on its bottom edge, so the shadow frames the danger zone.
   - In the last `SWAT_CLOSE_S` (0.1 s) the hands show in full colour and slide together to meet in the middle.
3. **Clap** (`SWAT_CLAP_S`, 0.15 s): the clapped hands, a loud clap and a small shake (`SWAT_SHAKE_PX`, `SWAT_SHAKE_S`). Amos dies only if his body's hitbox overlaps the band during the clap. If he's caught, he's hidden inside the hands until they open (the rest of `SWAT_CLAP_S`); then the usual death sequence (flash, spin and drop, dazed) starts with him at the band's centre.
4. Afterwards, caught or not, the meter drops to `NOISE_AFTER_SWAT` (40).

The hands are `assets/images/hands_open.webp` and `hands_clap.webp` (692x218, drawn at 346x109 with x = 14, flush with the right edge). Row 56 is where the palms meet. The open hands are drawn as two halves split at that row, because whole they're too close together for Amos to fit between. The hands are drawn over Amos and the obstacles. Press **D** to see the band, and **W** to make him swat right away.

**What the player sees:**

- **Sound rings:** each flap sends out a thin arc in front of and behind Amos that grows and fades over `RING_LIFE_S` (0.4 s); two once the meter is past "Zzz". White while the meter is low, orange from 40 (`NOISE_HMM_AT`), red from 75 (`NOISE_AWAKE_AT`). They all vanish the moment Amos dies.
- **Sleep bubble** above the man's head, bottom right (`BUBBLE`), with a slim meter under it. Obstacles pass in front of it, so it never hides the way.

  | Meter | Bubble |
  | --- | --- |
  | 0–39 | "Zzz", calm blue |
  | 40–74 | "Hmm...", amber |
  | 75–100 | "Who dey there?!", red, shaking a little; the sleeper's eyes open and the snoring stops |

- The first time a player reaches "Hmm...", "Easy! Your buzz dey wake am." shows near the top for 2 seconds (`NOISE_HINT_*`), once ever.
- A swat death gets its own game over: **"Dem don slap you!"**, a line from the `swat` group and its own voice line. The clap replaces the crash thud.

**How it plays at these numbers.** In a test of 20 rounds each (60 s at most, the autopilot dodging every swat it saw):

| Autopilot | Taps a second | Rounds with a swat | First swat, on average | Deaths caused by swats |
| --- | --- | --- | --- | --- |
| Flapping only as often as needed to hold altitude | 1.8 | none | – | none (all 20 lasted 60 s; the meter peaked at 69 on average, under NEPA's light) |
| Frantic: bursts of 2–3 quick taps | 2.7 | all 20 | 10.5 s | 14 of 17 |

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
| `swat` | the sleeper's swat (used on its own, light or not; the headline is "Dem don slap you!") |
| `net` | the torn mosquito net |
| `bat` | the electric mosquito bat (the headline is "E shock you abi?") |
| `gecko` | the agama's tongue (the headline is "Agama eyes on you") |

The swaying clothes line uses `clothes` or `bedpost`, by which half he hit.

The game picks at random from the crash's group plus `general`. If the light was on when he crashed, it uses the `lit` group instead. It never shows the same line twice in a row while there's another to choose. Edit, add or remove lines freely; an empty group is fine.

## Phase 2.2: the Daily Room (`DAILY_ROOM`)

One room a day, the same for everyone, with one official flight at it; and **Beat my round**, a link that lets a friend fly the exact room you just flew. Both sit behind one switch, `DAILY_ROOM` in [`src/config.js`](src/config.js), **on since 21 December 2026**. Set it to `false` to turn both off. With it off the game plays exactly as before: the 40 autopilot rounds again gave the same scores, crashes and frame counts as the version before Phase 2.1, the tile and the Today tab stay hidden, links are ignored and nothing talks to `/api/daily`. The words are in `CONFIG.DAILY` and `CONFIG.BEAT`; the code is in [`src/daily.js`](src/daily.js) (today's try), [`src/rng.js`](src/rng.js) (seeded rooms) and the Worker.

### How it plays

- **The card** on the title screen: the date, "Today's room #12" and "1 try". A shared link, `amoskito.app/daily/12`, opens the game on it (and the start sheet, if today's try is still open). An old room's link opens today's room. The Worker turns `/daily/12` into `/?daily=12` (`run_worker_first` in [`wrangler.jsonc`](wrangler.jsonc)).
- **Warm-up first.** Tap to fly as usual plays a normal round (or the guided flight). Warm-ups never use today's room, and the room can't be practised until its official try is spent.
- **Start sheet.** Tapping the card opens "Daily Room #12", "Same room for everybody today.", the week's attendance stamps with today's ringed, "One try only. If you leave or reload, e don go.", **Start official flight** and **Not now**. Only **Start official flight** and then the launch tap spend it: Start fetches the try from the server and the game waits on "tap to fly" with an **Official · Room #12** tag; a reload at that point keeps the try.
- **The first three gaps are spacious for everyone** (`DAILY.OPENING_*`: 25% taller, each within 48 px of the last).
- **Result card.** "Daily Room #12", a one-line recap of what got Amos, the score, the rank ("#4 of 41 today") and the round's emoji story. The gold button is **Share today's result**; under it **Practise** and **Today's board**, then "You fit practise now. E no dey count.", and last **Back to the normal game**. All of them ignore taps for the first 0.75 s, so a panic tap can't open the share sheet. With fewer than 10 players today the rank says just "#4 today" (`DAILY.TOTAL_FROM`). A guest can put a name on today's board from the card. When it's too much for the card, `fitDaily` in `src/ui.js` tightens it, then leaves out the Bites sum, the outfit or mission line, the crash line and last the emoji line, so no line is cut off.
- **Afterwards** the card shows the score ("23 Bites"). It turns over to tomorrow's room by itself at midnight, Lagos time.
- **Attendance stamps.** Seven, Monday to Sunday, one for each day the player launched the Daily Room. No streaks. The days are kept in `amoskito.dailyDays` (for Phase 2.3's outfits at 7, 30 and 100 days; `daily.totalDays()`).
- **Today board.** A third tab next to This week and All time: today's official flights, equal scores sharing a place. Guests appear as "Guest mosquito". Small small flights aren't on it.
- **Share today's result** shares the text below and the WANTED poster stamped **ROOM #12**, with "Fly today's room at amoskito.app". Phones get the share sheet; elsewhere (or if the sheet fails) the image is saved and the text copied. **Fixed on 22 December 2026:** until then the button did nothing, because it called a function (`shareFile`) that was never written, so `share_done` has no `daily` rows from before.

```
Amos Kito, Daily Room #12
23 Bites · 1 dodge · 1 NEPA survived
🦟🦟🦟🦟💡👋💥
Oga clap for me! How far you go reach?
amoskito.app/daily/12
```

One line, never more than 12 emoji (`storyLine` in `src/daily.js`). Up to 40 Bites each 🦟 is 5 Bites; above that, each is 10. Then one 💡 for NEPA events survived and one 👋 for swats dodged, with a count when there's more than one (💡x4). If the mosquitoes would still pass 12 (from about 100 Bites), they get a count too: 🦟x13. The card shows the same line, and the last sign is how the round ended (👏 Oga's clap, 💥 anything else, with "I no see road!" instead of "Oga clap for me!"). Nothing in it gives the room away.

### Fair play

- **The Worker publishes each day's room**: `GET /api/daily` gives the Lagos date, the room number (room #1 is `DAILY.EPOCH`, 21 December 2026), the seed (a hash of the date) and the rules and course versions. The game refuses to start an official flight, and the Worker refuses the try, when its rules version (`CONFIG.rulesVersion()`) or course version (`CONFIG.COURSE_VERSION`) doesn't match `DAILY` in the Worker; the tile then says "New rules today. Reload the game to fly."
- **The course has its own random streams.** A room's seed feeds one stream for the obstacles (where each gap sits, bedpost or coil) and one for NEPA (when it cuts, how long the light stays, which way the gusts start). Visual randomness (wind lines, game over lines, sound) stays on `Math.random`, and nothing a player does draws from the streams, so the layout is the same on every phone and computer. A seeded room ramps up by gaps cleared instead of Bites, so a NEPA or dodge bonus can't change what comes next. The swat still depends on how noisily the player taps.
- **One official try per Lagos date per gameplay key.** Each browser makes an anonymous gameplay key (`amoskito.playKey`), separate from the usage counters' device ID; the server keeps only its hash. Guests keep their result if they later pick a name: the name box sends the key, and the Worker puts the name on every Daily try from that browser.
- **The try is claimed, not just played.** It is stored as `issued` (Start official flight), `started` (the launch tap), `submitted` or `abandoned`, and only moves forward. Asking again returns the same state, so two tabs share one try: the same token, and only the first launch flies it (the other tab's flight becomes practice: "Your try don start for another tab. This one na practice.").
- **Hidden tab, reload, closed tab.** The game pauses when the tab is hidden, as it always has. Leaving the page mid-flight tells the server at once (`sendBeacon`), and a reload is caught on the next load even if that message was lost (the flying tab marks itself in `sessionStorage`); either way the try is recorded as `abandoned`, apart from a real zero. A second tab opened meanwhile sees "flying in another tab" from the first tab's heartbeat instead. A try left `started` for 6 hours counts as abandoned.
- **Lost connection.** The result is kept in `amoskito.daily` and retried every 15 seconds, when the browser comes back online, and on the next load. A late upload counts for the day the try started, within the run token's 6 hours. Launching while offline is allowed; the server then times the round from Start official flight.
- **Score checks** are the normal ones: the score must be possible in the time the server saw (`maxBites`, with the try's rules version), and refusals go to `rejections` as `daily_too_high`, `daily_bad_score`, `daily_old_run`, `daily_other_tab` or `daily_abandoned`.
- **Small small players** fly the room at their assist level (the result card says so), can share, and don't post to the Today board.
- **Debug keys** used mid-flight spend the try without counting the result.
- **Known limit:** clearing the browser, or using a second name on another browser, gives another try.

### Beat my round

After a normal round, **Challenge a friend with this room** under the score shares a link, `amoskito.app/?r=<seed>.<score>.<course version>&n=<name>`. The friend's next round (after the guided flight, for a new player) replays that exact room, with a purple banner: "Zamai dey challenge you: beat 23 in the same room". After their round the card says "You beat Zamai by 4!" (or "Zamai still dey lead by 2!", or "Level with Zamai!"), and Fly again tries the same room again until **Back to the normal game**. Challenge rounds are unranked, because the room is known in advance; they're tagged "Challenge" and sent as mode `challenge`. A link made with another course version (`CONFIG.courseVersion()`: 1, or 2 with Phase 2.4's tricky obstacles) isn't replayed (a fresh room instead, with a note). With `DAILY_ROOM` on, every normal round gets its own seed so that it can be challenged; nobody knows a seed before the round, so the weekly board is as fair as before.

**One change to the normal game with the switch on:** seeded rounds speed up by gaps cleared rather than by Bites, so they speed up a little later after NEPA and dodge bonuses. A milestone chime can come at 11 or 12 when a NEPA or dodge bonus jumps over 10; it plays on the step the score first reaches 10 or more, as it always has.

### The Worker and the database

| Route | What it does |
| --- | --- |
| `GET /api/daily` | today's room, and with the `X-Play-Key` header, this browser's try |
| `POST /api/daily/claim` | Start official flight: issues the try, or returns its state |
| `POST /api/daily/start` | the launch tap: one tab (its `nonce`) gets the flight; `expired` if issued before midnight |
| `POST /api/daily/submit` | the result; sending it again returns the stored result |
| `POST /api/daily/abandon` | left mid-flight |
| `GET /api/leaderboard?period=today` | the Today board |
| `GET /daily/12` | redirects to `/?daily=12` |

[`migrations/0006_daily_room.sql`](migrations/0006_daily_room.sql) only adds a table, `daily_tries` (date, key hash, room, rules, assist level, state, times, score, gaps, player). **Apply it to the live database before deploying a Worker with `DAILY_ROOM` on**:

```powershell
npx wrangler d1 migrations apply amos-kito --remote
```

The privacy note now lists Daily Room tries. To see today's tries:

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT day, room, state, COUNT(*) AS tries, SUM(assist > 0) AS small_small, ROUND(AVG(score), 1) AS avg_score FROM daily_tries GROUP BY day, state ORDER BY day DESC LIMIT 30"
```

### Tests run

All against the local stack (the Worker on a SQLite stand-in for D1, with a movable server clock), Edge at 360x640:

- **The API** (40 checks): today's room and its links; wrong rules or course version refused; four claims at once give one try; two launches at once give one flight; the other tab can't post; **zero** scores post as a real 0; **retries** return the stored result and can't change it; reload after launch is `abandoned` and can't post later, while abandoning before launch spends nothing; impossible scores refused and logged; **ties** share a rank (30, 30, 12, 0 rank 1, 1, 3, 4); Small small posted without a rank; a guest's result keeps its new name; a launch while **offline** still posts; the **midnight rollover** (a new day, room and seed; a try issued before midnight and launched after is closed and today's is open; a try started before midnight and posted after counts for its own day and not the new board; after 6 hours, refused and abandoned); the counters.
- **In the browser** (55 checks): everything on the screens above; a warm-up round isn't today's room; a reload before launch keeps the try; practice flies the same pairs and NEPA timing as the official flight with a different pilot, and posts nothing; **two tabs** (one try, the second launch becomes practice, a third tab sees "flying in another tab", the zero posts and ranks); reload after launch (and with the abandon message blocked); **lost connection** (kept, "we go post am", posted when back online; a blocked upload kept across a reload and posted on the next load); Small small; Beat my round (same pairs and NEPA for the friend, the "You beat" line, old links); the switch off; and the tile turning over at **midnight** with Monday's stamp kept.
- **The same course on a phone and a computer**: 300 seconds of pairs and the NEPA timings generated on Edge as a desktop and as an Android phone (touch, 3x pixels, mobile user agent) match exactly, and a practice flight on the phone lays out like the computer's official flight.
- The Phase 2.1 checks: 47/47, with the switch on and off.

## Phase 2.3: outfits and weekly missions (`COSMETICS`, `MISSIONS`)

Every Bite a player earns adds to a lifetime total that is never spent, and the total unlocks outfits for Amos. Three weekly missions add bonus Bites to the same total. Each sits behind its own switch in [`src/config.js`](src/config.js): `COSMETICS` (the total, outfits, the wardrobe, the server copy and recovery code), **on since 21 December 2026**, and `MISSIONS` (the weekly missions), **on since 21 December 2026**. With both off the game plays exactly as before: nothing is saved, and the buttons, card line and outfits stay hidden. The words and numbers are in `CONFIG.OUTFITS`, `CONFIG.WARDROBE`, `CONFIG.MISSION_POOL`, `CONFIG.MISSION_REWARD` and `CONFIG.MISSIONS_TEXT`. The code is in [`src/progress.js`](src/progress.js) (the save, awards, missions), [`src/outfits.js`](src/outfits.js) (outfit art and drawing), [`src/wardrobe.js`](src/wardrobe.js) (the screens) and the Worker.

### Outfits

| Unlocked by | Item | Slot | Art |
| --- | --- | --- | --- |
| Graduating from Small small | Graduation cap | Head | `cap_graduation.webp`, `cap_graduation_dazed.webp` |
| 25 total Bites | Face cap | Head | `face_cap.webp`, `face_cap_dazed.webp` |
| 100 total Bites | Green-and-white kit | Body | `kit_green.webp`, `kit_green_dazed.webp` |
| 250 total Bites | Aso-oke fila | Head | `fila.webp`, `fila_dazed.webp` |
| 500 total Bites | Dark shades | Face | `shades.webp`, `shades_dazed.webp` |
| 1,000 total Bites | Gold chain | Neck | `gold_chain.webp`, `gold_chain_dazed.webp` |
| 5,000 total Bites | Crown | Head | `crown.webp`, `crown_dazed.webp` |
| 7 days played | Ankara bandana | Head | `bandana_ankara.webp`, `bandana_ankara_dazed.webp` |
| 30 days played | Headphones | Head | `headphones.webp`, `headphones_dazed.webp` |
| 100 days played | Golden wings | Wings | `sprites/mosquito_fly_gold.png`, `sprites/mosquito_dazed_gold.webp` (a sprite swap) |

- **Drawn exactly like the graduation cap.** Each outfit is a small image whose top-left sits at a fixed spot in the base image's own pixels: one `mosquito_fly.png` frame (128 x 109, the same spot on all four frames) when flying, `mosquito_dazed.webp` (480 x 238) on the dazed still. It is scaled and turned with Amos wherever he appears: in flight, on the game over card, in the wardrobe and on the share poster. The spots are `fly` and `dazed` in `CONFIG.OUTFITS`, e.g. the face cap at (66, 23) flying and (228, 46) dazed.
- **Golden wings swap the sprites.** Instead of an overlay, Amos is drawn from `mosquito_fly_gold.png` (the same layout as `mosquito_fly.png`) and, dazed, from `mosquito_dazed_gold.webp` (the same size as `mosquito_dazed.webp`), with the same scale and the same frames. They load only once someone wears them or opens the wardrobe; until then Amos is drawn plain.
- **Adding an outfit.** Put its two WebP files in `assets/images/` and give it a `fly` and `dazed` entry (`file, x, y, w, h`) in `CONFIG.OUTFITS`. An entry with `file: null` is simply not drawn.
- **Slots.** One item per slot. Head items (graduation cap, face cap, fila, crown, bandana, headphones) replace each other. Slots are drawn wings (the sprite), body, neck, face, head, so a hat always sits on top.
- **Never a hitbox.** Outfits are only drawn; the hitbox code never sees them.
- **The graduation cap** becomes a wardrobe item with `COSMETICS` on. It still goes straight on at graduation (if the head is free) and can be swapped like any other. With `COSMETICS` off it works exactly as in Phase 2.1.
- **Days played** are days (Lagos time) with a finished round, in any mode.

### The wardrobe and the card

- **Title screen.** **Missions** and **Wardrobe** in the bottom row, each with a red dot when there's something new.
- **Amos wardrobe** shows Amos flapping in what he wears, the total ("312 total Bites · 9 days played"), one row per slot with **None** and each item, locked items as dark outlines with what they need ("5,000 Bites", "7 days"), and the exact distance to the next one ("7 Bites to the face cap"). Tap an item to wear it, tap it again (or None) to take it off. Under that: "Your outfits live in this browser. Clearing its data loses them.", and the recovery code (below).
- **The game over card** shows one progress line, in this order: a new unlock ("New outfit: Face cap! Mosquito don become chairman!") with **Wear now**; else a mission finished in that round ("Mission done: Score 10 Bites in one round · +25 Bites"); else the distance to the next outfit. Dazed Amos on the card wears his outfits.
- **The share poster** shows his outfits, and a gold frame when all three of the week's missions are done.

### Weekly missions

Every Monday at midnight, Lagos time (the weekly board's reset), everyone gets the same three missions: one easy (+25 Bites), one medium (+50), one hard (+100), picked from `CONFIG.MISSION_POOL` by the week number. They track themselves; there's nothing to claim. Bonus Bites go to the outfit total only, never to a round's score or a board. The pool is the plan's twelve, and none asks the player to wake Oga or dodge a swat.

- **What counts.** "In one round" missions and Quiet mosquito count normal, practice, challenge and Daily Room rounds, not Small small or the guided flight. Quiet mosquito counts the Bites reached before Oga first shouts "Who dey there?!". "Beat your weekly best twice" counts normal rounds that beat this week's best after the first. The Daily Room missions count official flights only, and are left out of the pool while `DAILY_ROOM` is off. "Top 10 of the Today board" counts the rank the board gave when the flight was posted.
- **Small small players** see one mission of their own, "Reach the next Small small level" (+50).
- **Missions panel** (from the title screen): each mission with its tier, reward, a progress bar and "4 / 10"; then "Finish any two for this week's stamp. All three put a gold frame on your share poster." Two done shows "This week's stamp: earned!".
- Each finished mission sends the `mission_done` counter (n: Bites awarded, label: the mission id), so missions almost nobody finishes (or almost everybody does) can be swapped out. Unlocks send `cosmetic_unlocked`, and wearing an item sends `cosmetic_worn`. All three were already on the Worker's list.

### The save: no award twice

- **One versioned save**, `amoskito.progress`, with `v: 1`. An older save is brought up to date by the steps in `UPGRADES` in `src/progress.js` (none yet); a save from a newer version of the game is never overwritten.
- **Every award has a key**: `welcome`, `r:<round id>` for a round's Bites, `m:<week>:<mission id>` for a mission. The total is the sum of the awards, so giving one again changes nothing. A round's award holds the most Bites that round reached and is written as the round goes, so **a refresh mid-round keeps the Bites already earned**, and the round's end only tops it up. A round left open (refresh, closed tab) is closed on a later load, after 30 seconds, and its day counted then. Awards older than two weeks are folded into one number to keep the save small.
- **Two tabs** can't overwrite each other: every change reads the save, changes it and writes it back at once.
- **Welcome credit.** Existing players get a one-time credit equal to their saved best when the save is first made, since their past totals can't be rebuilt.
- **Debug rounds** (D, N or W keys) add nothing past the moment a key was pressed.

### Server copy and recovery code

For players with a name, the game copies their total, days played, unlocks and worn outfits to the server after rounds and wardrobe changes (`POST /api/progress`, with their key). The server keeps the higher total and days and every unlock either side has, so a copy can never lower progress (and two phones played at once keep the higher total, not the sum).

**Show my recovery code** in the wardrobe gets a 10-character code (`XXXX-XXXX-XX`, no I, O, 0 or 1) from `POST /api/progress/code`; the server keeps only its hash, and a new code replaces the old one. On a new phone, **Got a code from another phone?** takes the code (any case, dashes or spaces) to `POST /api/progress/recover`, which gives that phone its own key for the same name and sends back the progress copy. The old phone's key keeps working. Wrong codes are refused and logged (`bad_code`); after 10 tries an hour a network must wait. Players without a name are told: "Put a name on the leaderboard and we keep a copy, with a recovery code for a new phone."

[`migrations/0007_progress.sql`](migrations/0007_progress.sql) only adds two tables: `progress` (player, total, days, unlocks, worn, code hash, time) and `player_keys` (extra keys a recovery code gave out). **Apply it to the live database before deploying a Worker with `COSMETICS` on.** The privacy note now lists the copy of a player's outfits.

### Tests run

Against the local stack, Edge at 360x640 (`p23.mjs` and `autopilot23.mjs` in the test tools):

- **Hitboxes and play unchanged with every outfit on.** 20 calm and 20 frantic autopilot rounds on the live game (main) and on this branch with the switches off, and on, wearing each of the six head items in turn with every other slot filled. Every run gave the same scores, crashes, frame counts and the same hitbox at every frame. Each outfit drawn flying, dazed and flashing leaves the hitbox as it was.
- **Placement.** The face cap, fila and kit land exactly at the given spots, scaled with Amos, flying and dazed, and at the same spot on all four wing-flap frames; the graduation cap where it was.
- **No award twice.** The welcome credit once over reloads; a round ended, noted or reloaded again adds nothing; each mission pays once a week; two tabs add up; a newer save is left alone and a save missing fields keeps its Bites.
- **Refresh mid-round.** Bites flown so far are kept after a reload, once; a mission reached before the refresh pays once; the round is closed (and the day counted) on a later load; a refresh while dying keeps the round.
- **The Monday rollover.** Sunday 23:58 Lagos a mission pays; at Monday 00:01 the missions start from zero, a round flown over midnight counts in the new week with its Bites topped up (not added twice), last week's awards stay and this week's mission pays under its own key. Missions change from week to week and the reset is Monday 12am Lagos.
- **Missions.** Each of the 13 counts the right thing (Small small and guided rounds don't count for score missions); none asks to wake Oga; the stamp at two and the gold frame at three.
- **Server copy and recovery code.** A named player gets a code; a new phone gets the name, total, unlocks and outfits back with it; the old phone still works; a lower copy never lowers the server's; junk values are cleaned; wrong codes are refused and then limited; no name, no copy.
- **Flags off:** a whole round writes no save and shows nothing new.

## Phase 2.4: tricky obstacles after 20 Bites (`TRICKY_*`)

After 20 Bites some pairs are tricky obstacles. Each has its own switch in `config.js`, and all five are on. With all five off the game plays exactly as before. Their numbers are in `CONFIG.TRICKY`, and the code is [`src/tricky.js`](src/tricky.js).

| Switch | Obstacle | From | What it does | How to get past |
| --- | --- | --- | --- | --- |
| `TRICKY_LINE` | Swaying clothes line | 20 Bites | A clothes-and-bedpost pair whose gap drifts up or down about 30 px as it crosses the room, then settles back where it was planned, 0.6 s before Amos reaches it | Fly the gap once it settles |
| `TRICKY_NET` | Mosquito net with a hole | 25 | Fills the whole column, 68 px wide, with one torn hole as the gap | Through the hole |
| `TRICKY_BAT` | Electric mosquito bat | 30 | Pivots just outside the gap's top-right corner, resting upright. It crackles and flickers for 1.3 s, sweeps down across the gap's exit and back (0.35 s each way), then rests about 1.6 s | Fly low: the racket never reaches the bottom 80 px of the gap |
| `TRICKY_GECKO` | Wall gecko (agama) | 40 | Clings to the bottom obstacle's left side, head just under the gap. Two nods (1.2 s), then its tongue shoots up to the gap's top in 0.12 s, holds 0.25 s and pulls back | Don't be at its tongue when it strikes (see below) |
| `TRICKY_SPRAY` | Insecticide spray | 50 | Oga's hand rises from below the floor between two pairs with a hiss (1.3 s), then a cloud puffs above the nozzle, grows for 0.4 s, drifts with the room and up for 3 s, and fades | Fly above the cloud. Inside it Amos is dizzy for 2 s: flaps at half strength, a wobble and circling stars, and "Who spray this one?". The cloud never kills; the hand and can are solid |

All the art is 2x and drawn at half size. The net stacks `net_tile_top` from its top torn edge (`net_top_edge`, its bottom 22.5 px into the gap) up to the ceiling, and `net_tile_bottom` from its bottom torn edge down to the floor; `net_band` (the net's two side threads, no hitbox) is stretched between the edges. The bat turns on the end of its handle (0, 104), with its racket head at (229, 102). The gecko's feet (x = 74) sit on the bedpost's side, and its tongue (pink `#F06E8C`, 4 px, dark outline, round sticky tip) comes from its mouth (27, 6). Oga's forearm is stretched to the floor below the hand image. The swaying line and the gecko always stand on a bedpost.

**Fairness.** These rules from the plan are enforced in code and checked at every frame by the tests:

- Never in Small small or a guided flight, never during NEPA, and never two in a row: three ordinary pairs follow each tricky one, so at most one pair in four is tricky. A tricky pair is only made while NEPA is idle, and NEPA waits until Amos has passed every tricky pair. No swat starts while Amos is passing one, or close enough that its clap could come as he does.
- Every tricky pair's gap is at least 170 px (this overrides the plan's 150 for the net).
- While a round's first pair of each kind is on its way, the speed holds at the 20-Bite level and gaps at the 20-Bite size (190 px). The speed now eases to each new value instead of jumping.
- Every timed hazard warns at least 1.2 s **on screen** before it can hurt: the warning only starts once the part that warns is in view.
- A moving gap settles at least 0.5 s before Amos reaches it.
- No hitbox is bigger than what's drawn. The net: the solid net above and below the hole, 4 px in from each side. The bat: an ellipse inside the racket head, only while it sweeps. The gecko: the tongue only, while it's out. The spray: the hand, can and forearm. Press **D** to see them all; the bat's head and the cloud are dashed while they can't act.
- Amos can't slow down, so a hazard can't fill the gap at a random moment. The bat times its sweep to when Amos reaches it, and always leaves the bottom of the gap clear. Because he may have to stay low until he's past the racket, the gap after a bat is never more than 10 px higher.

**The gecko.** Amos sits about 250 px from the right edge, so from the moment the gecko's head comes on screen he reaches its tongue in about 1.5 s at 160 px/s. Two nods (1.2 s) plus the tongue going out and holding (0.37 s) don't fit in that, so the tongue can't strike in front of him without breaking the 1.2 s rule. When there isn't time, it strikes just after he's past, a near miss. That's at every speed after 20 Bites, so as specified the gecko never kills. If it should, the tongue's timing or the warning rule has to give.

**First meeting.** The first time a player meets the net, bat, gecko or spray, a small card under the score says what to do ("New wahala: torn net. Pass for the hole.", and so on) for 3 s. Each shows once ever on that phone (`amoskito.wahala` in localStorage).

**Deaths.** `round_end` reports `line`, `net`, `bat`, `gecko` or `spray` (the Worker accepts them). A bat death says "E shock you abi?" with a zap instead of the thud, and burns Amos: `mosquito_dazed_crispy.webp` (`mosquito_dazed_gold_crispy.webp` with golden wings) replaces the dazed still in the spin, in the room, on the game over card and on the share card. It has the same size and layout, so outfits still fit. A gecko death says "Agama eyes on you". A net death keeps "You no see road?!".

**Seeded rooms.** Which pairs are tricky, and how each moves, come from the room's own `tricky` stream (`src/rng.js`) and the fixed game step, so the Daily Room and Beat my round lay out the same for everyone. With any tricky switch on, `CONFIG.courseVersion()` is 2 (the Worker's `DAILY.COURSE` is 2 as well). Beat my round links made before this version (`.1`) aren't replayed, and a Daily Room try from a page that hasn't reloaded is refused with "needs the latest version". Because today's room lays out differently from the moment this goes live, deploy it just after midnight Lagos time.

### Tests run

Against the local stack, Edge at 360x640, in the test tools (`ap24.mjs`, `fair24.mjs`, `misc24.mjs`, `shots24.mjs`):

- **Autopilot, reaching 50 Bites.** 60 rounds each (4 seeds × 15). The *skilled* pilot reads the warnings (low under a crackling bat, high past a nodding gecko, over a cloud); *calm* aims at the gap centre and ignores them.

  | Pilot | Tricky obstacles | Reached 50 | Mean | Median |
  | --- | --- | --- | --- | --- |
  | skilled | off | 75% | 65.8 | 71 |
  | skilled | on | 70% | 68.4 | 74 |
  | calm | off | 62% | 72.1 | 71 |
  | calm | on | 52% | 59.4 | 50 |

  The skilled pilot met 321 tricky pairs and died at none of them.
- **Deaths by obstacle and score band** (calm pilot, obstacles on, 60 rounds):

  | Score | bat | clothes | swat |
  | --- | --- | --- | --- |
  | 0–19 | 0 | 0 | 0 |
  | 20–29 | 0 | 1 | 5 |
  | 30–39 | 1 | 5 | 5 |
  | 40–49 | 12 | 0 | 0 |
  | 50–74 | 2 | 6 | 3 |
  | 75+ | 8 | 8 | 4 |

  No deaths at the line, net, gecko or spray. The skilled pilot's 60 rounds ended only at the clothes (54) and swats (6).
- **Fairness, every frame** (16 rounds, skilled and calm): every warning was at least 1.2 s on screen (bat 28, gecko 18, spray 20); every line settled at least 0.5 s early (45); three ordinary pairs after every tricky one (150); every tricky gap at least 170 (155); nothing tricky ahead during NEPA (36,899 frames); no swat started near one (47); speed and gaps held for each introduction; after a bat the next gap never rose more than 10 px.
- **Elsewhere:** no tricky obstacles in six Small small rounds (levels 1–3, up to 71 gaps) or the guided first flight (74 gaps); each card once ever, even after a reload; one voice line per cloud; dizzy flaps half as strong; a pilot that flies into the cloud and then flies normally never crashed in the next pairs (21 clouds); one switch on gives only that obstacle; the same seed gives the same pairs whatever `Math.random` does.
- **Switches off:** 20 calm and 20 frantic rounds give the same scores, crashes, frame counts and hitbox at every frame as main.
- **Earlier suites:** the Phase 2.3 checks 48/48, the Daily Room screens 55/55 and its API 40/40 (with course version 2), the Phase 2.1 checks 47/47.
- **Screenshots** of each obstacle's warning and active moment, the net with a 170 px gap, a dizzy Amos, and crispy Amos on the game over card and share card.

## Phase 2.5: the Face-me-I-face-you corridor

### The "Soon" row (`CORRIDOR_TEASER`)

Before the corridor is built, the plan asks to count how many players want it. With `CORRIDOR_TEASER` on, the Rooms sheet ends with the corridor's picture (`assets/rooms/corridor/tile_corridor.webp`, 480x387, shown small), "Face-me-I-face-you" and "Soon".

A tap shakes the row, shows "Landlord never open gate. Soon!" and sends `room_teaser_tap` (label `corridor`). The first time the Rooms sheet opens in a session it sends `room_teaser_shown` (label `corridor`); the session number it was sent in is kept in `amoskito.teaserShown`, so opening it again or a reload doesn't send it again. Both are on the Worker's list. See [Do players want the corridor?](#phase-2-metrics) for the query.

**Changed on 22 December 2026:** until then this was a card on the title screen, and `room_teaser_shown` was sent when that card showed. Now it's sent when the Rooms sheet opens, so there are far fewer of them and a larger share of them tap. Don't compare the numbers across that date.

Once `ROOM_CORRIDOR` is on, the row becomes the way into the room and these two counters stop.

### The room (`ROOM_CORRIDOR`)

A second room: the corridor of a face-me-I-face-you house, with a neighbour asleep on his mat. The code is [`src/corridor.js`](src/corridor.js) and its numbers are in `CONFIG.CORRIDOR`. All the art (`assets/rooms/corridor/`) is 2x and drawn at half size.

**Getting in.** The corridor opens at **250 total Bites** (the outfits' total; it was 1,000 until Phase 3). With `ROOM_CORRIDOR` on, its row in the Rooms sheet shows "100 of 250 Bites to open"; a tap says how many more Bites are needed. From 1,000 Bites it says "Tap to enter · unranked": a tap loads the room and switches to it ("You dey the corridor"), and another tap goes back to the bedroom. The choice is kept in `amoskito.room`. Nothing of the room loads until it's chosen: its code (`corridor.js`, with its art table and sounds) and its nine pictures (`bg_corridor`, the neighbour asleep and awake, the three obstacles and the three door frames) are fetched on that tap, about 230 KB.

**Unranked at launch.** A corridor round shows "Corridor · unranked" on its badge. It never sets a best, starts no run token and posts nothing to any board, so the weekly and all-time boards stay bedroom-only. Its Bites still count towards outfits and missions. If it is ranked later (`CORRIDOR.RANKED`), its run token already carries the room: `POST /api/runs` takes `room` (`bedroom` or `corridor`, anything else is refused), the Worker keeps it in the run's new `room` column, and a run started in the corridor can't post a score until the Worker's `RANKED_ROOMS` includes it, whatever mode it claims.

**What's the same.** Physics, gaps, speed, the noise meter and swat, NEPA (the bulb and lantern sit at the same places in the corridor's picture), the fan and the outfits all work as in the bedroom. The neighbour breathes and wakes like the sleeper (240x102, left edge x = 118, feet on y = 620). The room has **no window**, so there's no moonlight in the dark and no dawn sky at the end. None of Phase 2.4's tricky obstacles appear here yet.

**Obstacles.** The top one is always `obstacle_wrappers` (wrappers pegged on a line, 75x395, its bottom at the gap and the top cut off by the ceiling). The bottom one is, at random, `obstacle_buckets` (a stack of buckets and basins, 75x420) or `obstacle_stove` (a kerosene stove on a stool on a column of blocks, 71x420, treated as one column), the top at the gap and the base running off the floor. Hitboxes cover only the solid parts, with the usual cut corners: the wrappers are 62 px wide; the buckets have a 54 px core, their top rim and each basin's wider rim; the stove is burner, neck, tank, the stool's seat, then legs and blocks. Press **D** to see them.

**"Landlord don come!"** The room's own event, on its own timer: first due 14–20 s into a round (24–34 s until Phase 3), then 40–55 s after each one ends.

1. It waits until NEPA is idle and no swat is on, and then holds both off until it's over.
2. No more pairs are made. The scroll eases down to 180 px/s (or stays slower) and holds there. Once the last pair is passed, three loud knocks. Right after the third (0.72 s, `VOICE_AT_S`), the voice line and the banner "Landlord don come!" start together.
3. Once the 1.4 s line is over (2.3 s after the first knock, `KNOCK_S`), five doors scroll in, 200 px apart. Each is drawn 170x416 with its top at y = 224, so it stands on the floor. At 180 px/s every door is on screen at least 1.38 s before Amos reaches it.
4. Every door enters **open**. Most **slam**: half shut for 0.08 s, then shut, with a bang and a tiny shake, at least 0.8 s (plus 0.1–0.35 s at random) before Amos reaches them. A shut door is safe at any height.
5. One or two doors (never the first, never two in a row) **stay open**. From the moment they show they rattle and creak, so the player can tell. Amos has to climb over them: only the open door's panel kills (its corners in image px (17,40), (155,61), (155,485), (17,828), 3 px in), never the frame, the dark doorway, the half-shut door or a shut one. A late door slams just after Amos is past it.
6. Clearing the last door pays **+3 Bites** ("Landlord don go! +3"), and pairs start again after it. The first time a late door shows, "Door open? Fly pass on top!" appears for 2.6 s, once ever (`amoskito.doorHint`).

The knock, creak and slam are synthesised (`knock`, `creak`, `slam`); a recording set in `AUDIO_FILES` replaces each. `AUDIO_FILES.landlordDonCome` is the landlord's voice line (`assets/audio/landlord_don_come.mp3`). It loads with the room, not with the other sounds, and a crash or a new round cuts it off (`stopVoices()`).

**Deaths.** `round_end` reports mode `corridor` and cause `wrappers`, `buckets`, `stove` or `door` (the Worker accepts them). The game over lines: "Na person wrapper you jam so.", "You wan fetch water?", "Kerosene cost, and you dey play." and "Landlord no send you.".

**Score checks.** The Worker's limit for a corridor run allows +3 for each landlord that could have come (the first at 30 s, then one per 45 s: `LANDLORD_BONUS`, `FIRST_LANDLORD_S` and `LANDLORD_EVERY_S` in `SCORE_LIMIT`). Bedroom limits are unchanged.

**Migration.** It must be on the live database before `ROOM_CORRIDOR` goes live. It already is: applied on 21 December 2026. [`migrations/0008_run_room.sql`](migrations/0008_run_room.sql) only adds a column, `runs.room`. A bedroom run never writes it, so bedroom rounds start and post as before even if the Worker is deployed first; a corridor run can't start until it's applied. Apply it before turning `ROOM_CORRIDOR` on, or before ranking the corridor. Nothing new is kept about players (a run is deleted when it's claimed), so the privacy note doesn't change.

### Tests run (Phase 2.5)

Against the local stack, Edge at 360x640, in the test tools (`teaser25.mjs`, `ap25.mjs`, `lan25.mjs`, `game25.mjs`, `runs25.mjs`, `same25.mjs`, `load25.mjs`, `shots25.mjs`):

- **Autopilot, 20 rounds in the corridor** (a pilot that aims for the gaps, dodges swats and climbs over any open door it sees): average **60.6 Bites** (median 65, best 101). Deaths: wrappers 14, swat 6; none at the buckets, stove or doors. It met 30 landlords and **survived all 30** (100%), +90 Bites. The same pilot in the bedroom averages 59.5 (clothes 12, swat 7, bat 1), so the room is no harder. A pilot that ignores the doors dies at the first late door in all 20 rounds.
- **Every late door can be cleared from any height.** Seven patterns of late doors (each of doors 2–5 alone, and 2+4, 3+5, 2+5), Amos placed still at nine heights from y = 70 down to y = 634 (the lowest he can be without touching the floor) the moment the late door shows, tapping about 6.7 times a second: 63 of 63 cleared at 160 px/s, and 63 of 63 with the course at full speed (held at 180). From y = 634 at 180 px/s he still clears the panel's top by 21 px or more.
- **Timing at 180 px/s:** each door on screen 1.38–1.42 s before Amos reaches it; each early door fully shut 0.93–1.08 s before. Hovering at y = 250, 420, 600 and 630 through five shut doors never killed. Flying into an open door kills with cause `door`.
- **Unranked:** a 48-Bite corridor round left a best of 20 alone, fetched no run token and posted nothing; its Bites went to the outfits' total. The server refuses scores from corridor runs (and from classic-mode runs started in the corridor), stores the room in the run, refuses unknown rooms, and still posts bedroom rounds, with and without migration 0008 applied.
- **The bedroom plays exactly as before:** 20 calm and 20 frantic rounds give the same scores, crashes, frame counts and hitbox at every frame as the live game, with `ROOM_CORRIDOR` off, on with the bedroom chosen, and on with the corridor chosen while still locked.
- **First load** (the title screen, against the live game): one new file, the tile picture (13.9 KB). The code that switches rooms adds about 17 KB (5 KB gzipped). Nothing of the room is fetched until the tile is tapped with 1,000 Bites; then its 10 files load.
- **Earlier suites** still pass: the Phase 2.3 checks 48/48, the Daily Room screens 55/55 and its API 40/40, the Phase 2.1 checks 47/47, and the "Coming soon" tile checks.
- **Screenshots** in `screens/corridor/`: the tile (coming soon, locked, open, in the room); the room dark and lit; both bottom obstacles, with and without hitboxes; the knock banner; a door open, half shut and shut; Amos above a late door; the late door slamming behind him; "Landlord don go! +3"; the swat in the corridor; and the door game over.

## Phase 2.6: the mood question, Chill mode and the daily reminder

Three switches in `config.js`, all on: `MOOD_QUESTION`, `CHILL_MODE` and `DAILY_REMINDERS`.

### "How was that round?" (`MOOD_QUESTION`)

Relaxing, Funny, Exciting, Frustrating or Skip, on the game over card ([`src/mood.js`](src/mood.js), settings in `MOOD`).

- It appears only once the card has sat untouched for 3 seconds, so quick retries never see it.
- From the 3rd round on, each phone is drawn at most once a week, and 30% of those drawn are asked (`SHARE`). A phone that isn't picked waits a week too.
- Never with the Small small offer, a graduation, the name box or debug keys, and only if the card has room.
- Answers are the `mood` counter. A player who taps nothing isn't counted. The query is under Phase 2 metrics.

### Chill mode (`CHILL_MODE`)

**Chill** in the Rooms sheet. Anyone can fly with Small small's easiest settings (level 3: slow, wide gaps, no speed-up, no noise meter or swat, harmless coil smoke, NEPA from 10 Bites at half strength, one free knock a round), with the buzz and room sounds at half volume (`CHILL.QUIET`).

- No leaderboard, no best, no run token, no level changes, no tips. Bites count towards outfits, and for missions a Chill round counts like a Small small one.
- It stays on, reloads included (`amoskito.chill`), until **Bedroom** in the Rooms sheet or the card's "Back to the normal game" turns it off. It plays in the bedroom: picking the corridor ends it. The Daily Room and challenge links are flown as usual.
- Rounds report mode `chill`.

### The daily reminder (`DAILY_REMINDERS`)

"Oga don sleep. Today's room dey wait.", between 8 and 9 PM Lagos time, on days the player hasn't flown the Daily Room. Opt-in, with a button at the foot of the Today board. It's only offered when the game runs from the home screen (on iPhone, iOS 16.4 or later).

- **In the browser:** [`src/reminders.js`](src/reminders.js) asks permission and hands the Worker the phone's push address. [`sw.js`](sw.js) only shows the message and opens today's room; it caches nothing, and is installed only when the reminder is turned on. If the game is already open, a tap just brings it forward.
- **In the Worker:** [`worker/reminders.js`](worker/reminders.js) runs from its own cron trigger every 5 minutes from 20:00 to 20:55, 40 phones a run (480 an evening, inside the free plan's limit; raise `PER_RUN` on a paid plan). The push has no payload. An address the push service says is gone is deleted, as is one that fails 10 evenings in a row. It only ever calls the browser makers' push services.
- **Migration.** [`migrations/0009_reminders.sql`](migrations/0009_reminders.sql) adds two tables: `reminders` (push address, hashed gameplay key, last day sent) and `push_keys` (the signing key pair, which the Worker makes itself on first use, so there's no secret to set up). Apply it before deploying; without it, turning the reminder on fails with a message and nothing else is affected. Don't delete the `push_keys` row: every phone would have to open the game again before its next reminder.
- **To stop sending**, remove `*/5 19 * * *` from `wrangler.jsonc`. The switch only hides the button.

How many phones have it on:

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT COUNT(*) AS phones, SUM(fails > 0) AS failing FROM reminders"
```

### Tests run (Phase 2.6)

- **Screens** (Edge at 360x640): when the question asks and when it doesn't, Chill's settings, score handling and ways out, the reminder's on, off, blocked and changed-address paths with a stand-in push service.
- **Worker:** address checks, who gets a reminder, never twice an evening, clean-up, the signature, and the Friday report still sent by its own trigger.
- **A real push**, from the Worker's code through Microsoft's service to Edge on Windows: delivered and shown. Not tried on a real Android phone or iPhone.
- **The landlord's line:** once per event, after the third knock, over before the first door, cut by a crash, not loaded in the bedroom.
- Earlier suites still pass, and the bedroom plays exactly as before.

## Phase 3: the swat explains itself

Every item has its own switch, with its numbers beside it in `src/config.js`. None of them changes gravity, the flap, Amos's hitbox, swat timing, layouts, scoring, `COURSE_VERSION` or the rules version, and all of it is clear with the sound off.

### Release 1 (on)

| Switch | Numbers | What it does |
|---|---|---|
| `SWAT_TEACH` | `TEACH` | "Stop tapping!" on the player's first real swat, once ever (`amoskito.swatTaught`). On every swat, still diagonal stripes in the red band and a faint outline of Amos where it locked. Drawing only |
| `SWAT_RECAP` | `RECAP` | After a swat death, a small picture and one line: "You comot, come go back!" if he left the band and came back, else "You still dey tap." if he tapped during the warning, else "Move before e clap." The picture is left out when the card has no room |
| `SO_CLOSE` | `CLOSE` | In normal and challenge rounds, 1 to 3 short of the best (or the friend's score): "2 Bites to tie. 3 to beat 18." On a tie: "One more Bite to beat 18." |
| `QUICK_RETRY` | `RETRY` | From a session's second crash, in normal, corridor and practice rounds: dazed for 0.2 s (not 0.5), and Fly again listens after 350 ms (not 750). Only a press that begins after the guard counts |
| `ROOM_CORRIDOR` | `CORRIDOR.UNLOCK_BITES`, `LANDLORD.FIRST_S` | The corridor is open, unranked, from 250 total Bites; the landlord first comes after 14–20 s |

**The card's line.** A swat's recap comes first, then so close, then the normal line or tip. Best 1 to 3 is always "close", so new players see that line in place of many crash tips.

**What keeps 750 ms.** Daily results, Daily practice, challenges, and any card with the Small small offer or the name box. On a quick card, Share, the leaderboard and the links also ignore taps until 750 ms. The crash count is per session and kept in memory, so a reload starts again at the first crash.

**"Stop tapping!" sits** right of Amos, as near the band as it can be without touching the band, Oga's bubble or a gap that scrolls past while it shows (`teachSpot` in `src/noise.js`).

### Release 2: Wake Oga, the buzz drill (`BUZZ_DRILL`, off)

Practice for the swat, from a row in the Rooms sheet. Code: `src/drill.js`, and `DrillCourse` in `src/course.js`. Numbers: `DRILL`.

- Six gaps at 160 px/s, the same every time. Gap 4 is 220 px tall with a white ear 58 px above its middle; touching it (18 px, against the path of Amos's body centre) starts the game's own swat. An obstacle hit on the same tick wins. Missing the ear does nothing.
- Gap 5 is 320 px after the ear, level with gap 4. No NEPA, fan, tricky obstacles or noise swats.
- If the clap misses, Oga slaps his own cheek ("Na myself I slap?!"), then "Oga don tire": flaps make no noise for 8 s, with stars in his bubble that blink for the last 3 s (with reduced motion they go out one by one). Ordinary gaps carry on until it ends.
- No Bites, missions, days played, best or leaderboard.

**Final art and voice.** `DRILL.ART.SLAP` and `DRILL.ART.TIRED` take 480x228 pictures lined up with `sleeper_awake.webp`; until then the awake sleeper with a star on his cheek stands in. `AUDIO_FILES.naMyselfISlap` takes the voice line; until then only the words show.

**Trying it.** In the browser console on the game's page, then reload:

```js
localStorage.setItem('amoskito.testHook', '1');
localStorage.setItem('amoskito.testFlags', '{"BUZZ_DRILL":true}');
```

Remove both keys to go back. To launch it, set `BUZZ_DRILL: true`.

### Phase 3, Release 3: waiting for the playtest

Not built. Decide after real players have tried Wake Oga:

- the ear in normal rounds
- the change to the gecko
- the change to the opening

### Tests run (Phase 3)

- **Play is unchanged:** 20 calm and 20 frantic autopilot rounds each of normal, Daily and challenge play, against the live game (`a0019dc`), with the new switches off, as shipped, and all on: the same scores, crashes, frame counts and hitboxes in all 360 rounds. With `QUICK_RETRY`, only the crash sequence is 18 frames (0.3 s) shorter, from the second crash.
- **The drill is fair:** every ear touch by a player tapping every 0.6 s, at every point of the flap cycle, with the real course and hitboxes. Reacting at 0.3 s, all 1,541 could escape both by dropping and by climbing. Another 82 touches were right under gap 4's clothes; 53 of them crash into the clothes, and the same 53 crash with the swat taken away.

| Reaction | Can drop | Can climb | No way out |
|---|---|---|---|
| 0 to 0.3 s | 103 of 103 | 103 of 103 | 0 |
| 0.35 s | 97 | 103 | 0 |
| 0.4 s | 88 | 103 | 0 |
| 0.45 s | 77 | 103 | 0 |
| 0.5 s | 66 | 103 | 0 |

  (A sample of 103 touches at each reaction time, plus all 1,541 at 0.3 s.) "Stop tapping" does not mean hands off for good: a player who never taps again before the clap ends survives in about 80% of cases at 0.3 s, and about 37% at 0 s, because Amos falls and needs a catching tap below the band.
- **Crowded cards:** a first new best with the name box and a mission or outfit line used to be taller than the card, which clipped the headline and the name box. Now a card that's too full is tightened, then leaves out, in order and only as far as needed: the big score (the new best strip already has it), the breakdown, "Challenge a friend", and the crash line (`fitFull` in `src/ui.js`). Checked at 360x640, 390x844 and 320x568.

## Loading screen

The logo, "Loading... Amos dey come." and a bar that fills as the images arrive, until the title screen is drawn. Before this, a slow phone saw a blank dark screen until every start-up image was in.

- Its HTML and styles are at the top of [`index.html`](index.html), and `style.css` loads after it, so it shows before any other file arrives. The name shows as plain text until the logo is in.
- [`src/main.js`](src/main.js) moves the bar and takes the screen away on the first frame. Until then taps and keys do nothing; before, a tap on the blank screen started a round nobody could see.
- Two counters measure it: `title_shown` and `first_tap` (see [Usage counters](#usage-counters)).

## Simpler title screen (22 December 2026)

Layout and copy only: the title screen, the Rooms sheet, the Daily Room's start sheet and its result card. What each does is in [Title screen](#title-screen) and [Phase 2.2](#phase-22-the-daily-room-daily_room). The "NOTICE TO ALL MOSQUITOES" sheet, the Chill button and the corridor's card are gone from the title screen.

Checked against the local stack in Edge at 360x640, 390x844 and 320x568:

- **Layout:** no text overlaps, is cut off or is under 14 CSS px on the title screen (first visit, returning, leading the week, Daily Room flown), the Rooms sheet, the Daily Room sheet and its result card. (The Missions and Wardrobe panels weren't part of this and still have smaller labels.)
- **Taps:** 25 or more taps just outside the buttons at each size start no round; "Tap to fly" does; the sound button still works.
- **Showing gradually,** the status line's four cases, the red dots clearing and coming back with new missions, and `room_teaser_shown` sent once, when the sheet opens.
- **Sharing today's result:** with a share sheet, without one, without file sharing, closed, and failing.
- **Play is unchanged:** 20 calm and 20 frantic autopilot rounds give the same scores, crashes and hitboxes at every frame as the version before. The Daily Room API 40/40 and screens 55/55, outfits and missions 48/48, and the Phase 2.1 checks also pass, with their selectors and words updated.

**Polish, the same day:** "Tap to fly" and Amos moved up clear of the lantern, the cream Daily Room card, the new order of buttons on the Daily Room result, and the 12-emoji line. Checked at 360x640 and 320x568: the drawn pixels of "Tap to fly" and Amos over a full pulse and bob; the red dots before, during and after opening each page, and after a reload; results at 12, 40 and 95 Bites; the share text; every score from 0 to 1,500 staying within 12 emoji; and the same 40 autopilot rounds, unchanged.

## Sound

The buzz, snoring, distant generator, fan, light switch, bulb flicker, power cut, crash thud and the swat's whoosh and clap are all synthesised in code with the Web Audio API, so there are no sound licences to track. Sound starts on the first tap, as browsers require.

Amos's buzz copies a real mosquito: a whine at its wingbeat pitch (about 520 Hz) with the same stack of harmonics, wobbling as it flies. It's played for laughs and kept from getting irritating:

- Each flap gives a cartoon "zip" up in pitch and a small swell.
- Every 4–8 seconds he swoops past your ear, "neee-yowww", which breaks up the drone.
- When he crashes, the buzz dives and wobbles down, "neeee-ooowww".
- The shrill top end of real buzzing is filtered off.
- It's quieter on the title and ready screens, and drops under the voice lines.

The `BUZZ_*` values in `config.js` tune all of this. To use a real recording instead, set `AUDIO_FILES.buzzLoop` to a short mosquito clip that loops seamlessly. It keeps the zips, swoops, filtering and volume.

The voice lines are recordings in `assets/audio/`, listed in `AUDIO_FILES` in `config.js`. To add or replace a sound, put the file in `assets/audio/` and set its path there. Setting a path for an effect (`switch`, `bulbBuzz`, `powerCut`, `thud`, `whoosh`, `clap`, and for Phase 2.1 `tick`, `chime`, `chimeBig`, `rooster`) replaces the synthesised version. Phase 2.1 adds four voice lines: `shakeBody` ("Shake body!"), `graduated` ("You don graduate!"), `eNoCatchAm` ("E no catch am!") and `ogaDonTire` plays in the Wake Oga drill only ([Phase 3](#release-2-wake-oga-the-buzz-drill-buzz_drill-off)). A swat death plays `demDonSlapYou` ("Dem don slap you!") instead of `youNoSeeRoad`. The clap's loudness is `CLAP_VOL`.

Phase 2.4 adds three voice lines: `eShockYouAbi` ("E shock you abi?", a bat death), `agamaEyesOnYou` ("Agama eyes on you", a gecko death; `TRICKY.GECKO.VOICE` switches to the shorter take, `agamaEyesOnYouShort`) and `whoSprayThisOne` ("Who spray this one?", once per spray cloud Amos flies into). Its effects are synthesised: the bat's `crackle` warning and `zap` (a bat death plays it in place of the crash thud), the spray's `hiss`, and the gecko's `nod` and `tongue`.

Phase 2.5's corridor synthesises the landlord's `knock`, a late door's `creak` and a door's `slam` (in `src/corridor.js`, loaded with the room). It adds one voice line, `landlordDonCome` ("Landlord don come!", 1.4 s, once per landlord, right after his third knock). While it plays, the snoring, generator and fan drop to `ROOM_DUCK` as well as the buzz (`DUCK_ROOM` lists the lines that do this). The files named in `ROOM_AUDIO` load only when their room does.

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

It records in a visible browser window, because a visible window records more smoothly than a hidden one. Add `--headless` to hide the window.

The autopilot minds the noise meter. Calm flying no longer wakes the sleeper, so it starts out nervy, with bursts of 2–3 quick taps, until the meter reaches 55. Then it flies normally, glides (flapping only as it falls onto the bottom of the gap) if the meter passes 60, and steers out of any swat band. The bubble reaches "Hmm..." about 4 s in and "Who dey there?!" under NEPA's light, and the meter peaks at about 91, so there's no swat before the usual clothes crash.

For a clip that ends on a swat instead of the crash, add `--swat`. The sleeper swats where Amos is and Amos stays in the band. That clip goes to `tools/out/amos-kito-clip-swat.mp4`.

```powershell
cd tools; node record-clip.js --swat
```

`tools/` is kept off the live site by `.assetsignore`.

## Leaderboard

The leaderboard runs in the same Cloudflare Worker that serves the game ([`worker/index.js`](worker/index.js)), with a Cloudflare D1 database called `amos-kito` ([`wrangler.jsonc`](wrangler.jsonc)). The screens are HTML laid over the canvas ([`src/ui.js`](src/ui.js)).

### Game over screen

The card is a page from the wall calendar in the bedroom, with dazed Amos crashed on top. Its buttons are pinned to the bottom of the card, so **Fly again** is in exactly the same place, size and style every time. Only the middle of the card changes, and on an ordinary crash, which has the least on it, the card's top edge (with the calendar hook and dazed Amos) comes down so the card fits its content instead of showing empty paper. A new best always uses the full-height card.

| Round | Middle of the card |
| --- | --- |
| Ordinary crash | "You no see road?!" (or "Dem don slap you!"), the crash line, the score, your best |
| New best, no name yet | The **New best!** strip with **Share score**, the score, and the name box |
| New best, name saved | The strip, the score, and "Posted. You're #3 this week." |

**Share score** shows once: on a new best, as the gold button in the **New best!** strip (and **Leaderboard** then fills the bottom row alone); otherwise, as the small button next to **Leaderboard**.

The name box comes back on every new best until the player has a name, so skipping it once doesn't keep them off the board. They can also put a name down from the leaderboard. **Fly again** ignores taps for a moment after the card appears, so a tap meant for the game doesn't restart by accident.

With a name saved, a new best posts itself. A round that beats this week's posted best (but not your all-time best) is posted quietly, so the weekly board stays right.

### Leaderboard screen

An old WANTED poster: "Most wanted mosquitoes this week" or "of all time". The top three stand on a gold, silver and bronze podium. Your own row is red; when it's scrolled out of sight, it sticks to the bottom of the list, and when you're outside the top 50 it's pinned under the list with your rank. Under it: how far you are behind the next person up ("47 bites behind Tunde"). **Challenge a friend** opens the share sheet with your score and https://amoskito.app/. While the board has fewer than 5 names, it says "The board still dey empty. Bring your people come." above that button. If you have no name yet, a **Join** box sits above the button too: it claims a name without a score, and your next new best posts itself. On the This week tab, the line under the button says when the board resets (Monday, 12am Lagos time).

The poster's footer, from top to bottom: the gap line, the empty-board message, the Join box, **Challenge a friend**, the reset line, and the privacy link. Its spacing rules in `style.css` start with `#board .board-foot`. That is on purpose: `#ui p { margin: 0 }` would otherwise win and squash the text lines together.

At the bottom, **Privacy: what we keep** opens a short note: what is stored (a display name, a hashed key, scores, a hashed IP address for abuse checks, and the anonymous device ID with what it counts), what isn't (no email, phone number or password, no outside analytics), and how to ask for a name to be removed.

Removal requests go to banjezamai@gmail.com, the contact email in the privacy note. To change it, edit both the link and its text in [`index.html`](index.html), inside `<section id="privacy">`.

To remove a player who asks, delete their scores, then their name:

```powershell
npx wrangler d1 execute amos-kito --remote --command "DELETE FROM bests WHERE player_id = (SELECT id FROM players WHERE name = 'Their Name'); DELETE FROM rejections WHERE player_id = (SELECT id FROM players WHERE name = 'Their Name'); DELETE FROM daily_tries WHERE player_id = (SELECT id FROM players WHERE name = 'Their Name'); DELETE FROM progress WHERE player_id = (SELECT id FROM players WHERE name = 'Their Name'); DELETE FROM player_keys WHERE player_id = (SELECT id FROM players WHERE name = 'Their Name'); DELETE FROM players WHERE name = 'Their Name'"
```

The device ID isn't linked to a name, so there's nothing in `events` to delete for a removal request.

The Ankara edging on both cards is a small tile cut from the sleeper's wrapper and mirrored so it repeats seamlessly (`assets/images/ankara_tile.webp`, 3 KB).

### Accounts

A name only. The name claims a spot and gives the phone a secret key, kept in localStorage. Only a hash of the key is stored. No email or password, so clearing the browser's data, or switching phones, means picking a new name.

Names must be 2 to 20 characters: letters, numbers, spaces and `. , ' - _ ! ? &`. They can't contain "(you)" (the board uses that to mark your row), can't match an existing name ignoring case, spaces and punctuation ("Ade." and "ADE" clash), and are checked against lists of swear words and slurs, including Pidgin and Yoruba ones, with look-alike spellings undone ("f.u.c.k", "fuuuck", "n1gg3r"). The lists are at the top of the worker; words that hide inside real names (Dickson, Hancock, Fagbemi, Niger Delta) are only blocked as whole words, or not at all.

### Score checks

1. When a normal round starts, the game asks the server for a **run token**, saying the round's mode and rules version. The server stores both with its own clock time. Only `classic` runs can post. Guided, practice, Small small, challenge, recording and debug rounds never ask. The Daily Room has its own check (see [Fair play](#fair-play)).
2. A score must come with that token. Each token works once and expires after 6 hours.
3. The server works out how long the round lasted and refuses any score above what's possible in that time. The limit is one setting, `SCORE_LIMIT` at the top of [`worker/index.js`](worker/index.js): one obstacle pair per 1.4 s, plus 3 Bites per NEPA event (the first possible at 13 s, then at most one per 25 s), times a 1.5 margin for the speed-up, plus 5. For example, a 60 s round can claim at most 81 Bites; a perfect one gets about 59. Runs started under rules version 2 (`DODGE_REWARD` on; `RULES` in the Worker) may claim `DODGE_BONUS` (4) more. An unknown rules version is refused when the run starts. Runs stored before [`migrations/0005_run_rules.sql`](migrations/0005_run_rules.sql) count as classic, rules 1. A run started in the corridor may also claim `LANDLORD_BONUS` (3) for each landlord that could have come; it can't post at all while the corridor is unranked.
4. Submissions are rate-limited per account (12 a minute, 300 an hour) and per IP address (60 a minute), and new names per IP address (30 an hour). The per-IP limits are generous because Nigerian mobile networks put many phones behind one address. They're in `RATE_LIMITS`.

The sleeper's swat needs no change here: it can only end rounds early, never add Bites or speed Amos up, so honest scores stay under the same limit. (In the 40 test rounds for [Noise and the swat](#noise-and-the-swat), every score was under it.)

This stops scores sent by hand or replayed, but not someone who rewrites the game in their own browser and plays at a believable pace.

Every refusal is written to the `rejections` table, with the reason, the player, a hash of the IP address (not the address), the score and how long the round lasted. To see whether anyone is trying to cheat:

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT reason, COUNT(*) AS n FROM rejections GROUP BY reason"
```

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT datetime(at/1000,'unixepoch') AS time, reason, score, round(seconds) AS secs, detail, (SELECT name FROM players WHERE id = player_id) AS name FROM rejections ORDER BY at DESC LIMIT 30"
```

Reasons: `too_high` (score impossible for the round's length; `detail` gives the limit and rules version), `unranked` (a run started in a mode that can't post), `bad_run` (unknown or reused token), `no_run`, `old_run`, `bad_score` (not a whole number), `rate_player`, `rate_ip`, `rate_name`, `name_blocked`. A few `bad_run` or `too_high` now and then can be flaky connections; many from one player or IP hash is someone trying.

Delete a bad entry by hand:

```powershell
npx wrangler d1 execute amos-kito --remote --command "DELETE FROM bests WHERE player_id = (SELECT id FROM players WHERE name = 'Bad Name')"
```

**Recording mode** (`?record=1`) leaves out the HTML screens, so promo clips keep the canvas-drawn game over screen. It also sends no usage counters, counts no sessions and never shows the home screen note.

If you change the tables, add a new file to `migrations/` and apply it to the live database **before** pushing. Phase 2 adds five, and they only add columns or tables: `0004_event_details.sql` (the counters' mode, gaps, cause, first session), `0005_run_rules.sql` (each run's mode and rules version), `0006_daily_room.sql` (the Daily Room's tries), `0007_progress.sql` (the outfits' server copy and recovery keys) and `0008_run_room.sql` (each run's room). Apply each before deploying the Worker that uses it, or saving counters, starting rounds or the Daily Room will fail:

```powershell
npx wrangler d1 migrations apply amos-kito --remote
```

## Sharing a score

**Share score** (on the game over card, and in the New best! strip) shares an image, not just a link: a **score card** drawn on an offscreen canvas by [`src/sharecard.js`](src/sharecard.js).

- 1080x1920 portrait, the size of a WhatsApp Status.
- An old WANTED poster: aged paper with Ankara edging, "WANTED" at the top, dazed Amos large in the middle, the player's name (or "This mosquito" without one), "New best!" above the score when it is one, the score as "{n} BITES" in big red letters, and at the bottom, in a gold box, "Beat my score at amoskito.app".
- It waits for the fonts before drawing, and is saved as a JPEG under 300 KB (the quality steps down until it fits; a card is usually about 260 KB).
- It's made in the background half a second after the game over card appears, so it's ready when Share is tapped (browsers only open the share sheet straight after a tap). Saving a name on the card makes it again with the name.

Where the phone can share files (`navigator.canShare({ files })`, most phones), the share sheet gets the image and this text: "Amos Kito earned {n} Bites. This mosquito no gree sleep. Beat my score! https://amoskito.app/". Elsewhere (most computers), the image downloads, the text is copied, and a toast says "Image saved. Share text copied."

**Challenge a friend** on the leaderboard still shares text only.

The card's size, the 300 KB limit and the "This mosquito" fallback are in the "Score card image" block of [`src/config.js`](src/config.js); its layout and colours are at the top of `src/sharecard.js`.

## Add to home screen

A small paper note on the title screen, above "Tap to fly": "Carry Amos go your home screen? One tap to play next time." with **Add** and **Not now**.

- It shows only on the **title screen**, never during play or on the game over screen. Tapping the room behind it still starts a round, and the note goes away.
- Only from the player's **3rd session** (a new session starts after 30 minutes away; see [Usage counters](#usage-counters)).
- Never when the game is already running from the home screen (`display-mode: standalone`, or `navigator.standalone` on iPhone).
- **Android and other browsers with `beforeinstallprompt`**: the game keeps the browser's install event, shows the note when it arrives, and **Add** opens the browser's own install dialog. Browsers without that event (and not iPhone) never see the note, since Add couldn't do anything there.
- **iPhone and iPad**: **Add** turns the note into short steps: tap the Share button, then "Add to Home Screen", with an **OK** button.
- After **Not now** (or saying no in the browser's dialog, or the iPhone steps), it waits **14 days** before showing again. It shows **at most twice** in all, and never again once the game is installed.

The text, the session threshold, the waiting period and the 2-show limit are in `HOME_PROMPT` in [`src/config.js`](src/config.js).

## Usage counters

Simple counts of how the game is used, kept in our own Worker and database. No outside analytics service.

- On the first visit the phone makes a random **device ID** (a UUID) and keeps it in localStorage. The counters carry only that ID: no IP address, name or anything else about the player. (The Worker's rate-limit table briefly holds a count per device ID per minute and per day, then sweeps it.)
- A **session** starts on load, or on coming back to the tab, after 30 minutes away (`SESSION_GAP_MIN`). The session count also decides when the home screen note may show.
- Events go to `POST /api/events` in small batches (every 10 events or 10 seconds), and with `navigator.sendBeacon` when the page is hidden or closed. Each device may send 20 batches a minute and 500 a day (`RATE_LIMITS` in the worker). Unknown events and labels are dropped.
- **Nothing is sent from localhost or from recording mode** (`?record=1`). To test sending on your computer, run `localStorage.setItem('amoskito.trackLocal', '1')` in the browser console.

| Event | Number | Label |
| --- | --- | --- |
| `visit` | | once per session |
| `title_shown` | milliseconds from opening the page | once per page load, when the title screen is first drawn. Never in a tab that stayed hidden; one opened in the background counts its waiting time too |
| `first_tap` | milliseconds from opening the page | once per page load, the first tap, click or Space/Enter on anything: `loading` (the loading screen was still up, so it did nothing) or `title` |
| `round_start` | | also carries the mode and the first-session flag (below) |
| `round_end` | the score | also carries the mode, gaps cleared, what killed Amos and the first-session flag (below) |
| `meter_peak` | the round's highest noise meter level (0–100) | sent with every `round_end` while `NOISE_ENABLED` is on |
| `swat_warning` | | the sleeper starts a swat |
| `swat_dodged` | | the clap closed without Amos in the band |
| `swat_death` | the score | the swat caught him (also sent with that round's `round_end`) |
| `new_best` | the score | |
| `share_tap` | the score | `game_over`, `new_best` (the strip), `challenge` (leaderboard), `daily` (Share today's result) or `beat` (Challenge a friend with this room) |
| `share_done` | the score | `sheet` (share sheet finished), `download` (image saved, text copied), `challenge`, `daily` or `beat` |
| `name_saved` | | `game_over` or `board` |
| `home_prompt_shown` | | `native` or `ios` |
| `home_prompt_accepted` | | `native` or `ios` (tapped Add) |
| `home_prompt_dismissed` | | `native` or `ios` (Not now), `native_dialog` (said no in the browser's dialog) |
| `app_installed` | | |

`round_start` and `round_end` carry extra fields, each in its own column:

| Field | Column | Values | On |
| --- | --- | --- | --- |
| mode | `mode` | `classic` (the normal game), `guided` (guided first flight), `learner` (Small small), `practice` (the guided opening replayed after crashes, or a Daily Room practice), `daily` (the Daily Room's official flight), `challenge` (Beat my round), `corridor` (a round in the corridor, Phase 2.5), `chill` (Chill mode, Phase 2.6) | both |
| first session | `first_session` | `1` in the device's first session, else `0` | both |
| gaps cleared | `gaps` | obstacle pairs passed: the score without NEPA or dodge bonuses | `round_end` |
| what killed Amos | `cause` | `floor`, `clothes`, `bedpost`, `coil`, `smoke` (the coil's smoke), `swat`, from Phase 2.4 `line` (the swaying clothes line), `net`, `bat`, `gecko` and `spray` (Oga's hand and can; the cloud itself never kills), and from Phase 2.5 the corridor's `wrappers`, `buckets`, `stove` and `door` | `round_end` |

**Phase 2 counters.** These are allowed by the Worker and listed in [`src/track.js`](src/track.js) now; each is only sent once its feature exists and is switched on.

| Event | Number | Label |
| --- | --- | --- |
| `tutorial_step` | step 1–3 of the guided first flight | `done` or `skipped` |
| `learner_on` | rounds played so far | `auto` (said yes to the offer) or `chosen` |
| `learner_graduated` | rounds played so far | `auto` or `chosen` |
| `dodge_reward` | Bites given for a dodged swat | |
| `daily_start` / `daily_end` | the score | `daily_start`: the launch tap of an official flight. `daily_end`: `submitted` (posted) or `abandoned` (left mid-flight) |
| `daily_share` | the score | |
| `mission_done` | Bites awarded | the mission id |
| `cosmetic_unlocked` / `cosmetic_worn` | total Bites | the cosmetic id |
| `mood` | | `relaxing`, `funny`, `exciting`, `frustrating` or `skip` |
| `room_teaser_shown` | | the room (`corridor`): the Rooms sheet opened with its "Soon" row, once a session. **Until 22 December 2026:** its card showed on the title screen |
| `room_teaser_tap` | | the room (`corridor`): each tap on that row |
| `reminder_on` / `reminder_off` | | the daily reminder was turned on or off |
| `reminder_opened` | | the game was opened from the reminder |
| `swat_seen` | the gap ahead of Amos (1 for the first) | a round's first real swat started; once a round. Label: none. Carries the mode |
| `quick_retry` | ms from the crash to the next flap (at most 100,000) | every retry in the same visit. Label: `quick` if that crash had `QUICK_RETRY`'s timing, else `normal`. Carries the new round's mode |
| `drill_result` | 1 if the player had already dodged the drill's swat in an earlier drill, else 0 | the end of a Wake Oga drill. Label: `skipped` (missed the ear), `dodged`, `caught` or `crashed` (hit something first). A crash after the dodge is still `dodged` |

Ids (missions, cosmetics) may be any short label of lower-case letters, digits and `_`. The game drops any event not in its list (`EVENTS` in `src/track.js`) with a console warning; keep that list and `EVENTS` in the worker in step.

The tables are `events` (Lagos day, device ID, event, number, label, and the four fields above) and `devices` (each device's first Lagos day), from [`migrations/0003_events.sql`](migrations/0003_events.sql) and [`migrations/0004_event_details.sql`](migrations/0004_event_details.sql). Days are stored as day numbers; `date(day * 86400, 'unixepoch')` turns one into a date. Rows from before 0004 have no mode, gaps, cause or first-session value, so the Phase 2 queries below only count from the day it went live. **Apply 0004 to the live database before deploying the Worker that writes these columns**; until then every batch of counters would fail to save.

There's no stats page. Paste these instead (`--remote` reads the live database; `--local` reads the copy `wrangler dev` uses). Each lists the last 30 days, newest first.

**Visitors per day** (devices seen that day, how many were new, and sessions):

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT date(e.day * 86400, 'unixepoch') AS date, COUNT(DISTINCT e.device_id) AS visitors, COUNT(DISTINCT CASE WHEN d.first_day = e.day THEN e.device_id END) AS new_visitors, SUM(e.name = 'visit') AS sessions FROM events e JOIN devices d ON d.id = e.device_id GROUP BY e.day ORDER BY e.day DESC LIMIT 30"
```

**Where new visitors stop** (on each device's first day: saw the title screen, tapped, played). `never_saw_title` left while it was loading, or never had the page in view; `saw_but_never_played` saw the game and left. Counts from the day these counters went live, and that first day also includes visitors from before the update:

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH s AS (SELECT MIN(day) AS d0 FROM events WHERE name = 'title_shown'), c AS (SELECT d.first_day, EXISTS (SELECT 1 FROM events e WHERE e.device_id = d.id AND e.day = d.first_day AND e.name = 'title_shown') AS title, EXISTS (SELECT 1 FROM events e WHERE e.device_id = d.id AND e.day = d.first_day AND e.name = 'first_tap') AS tapped, EXISTS (SELECT 1 FROM events e WHERE e.device_id = d.id AND e.day = d.first_day AND e.name = 'round_start') AS played, (SELECT MIN(n) FROM events e WHERE e.device_id = d.id AND e.day = d.first_day AND e.name = 'title_shown') AS ms FROM devices d WHERE d.first_day >= (SELECT d0 FROM s)) SELECT date(first_day * 86400, 'unixepoch') AS first_seen, COUNT(*) AS new_devices, SUM(title) AS saw_title, SUM(tapped) AS tapped, SUM(played) AS played, SUM(NOT title) AS never_saw_title, SUM(title AND NOT played) AS saw_but_never_played, ROUND(AVG(ms) / 1000.0, 1) AS avg_load_secs FROM c GROUP BY first_day ORDER BY first_day DESC LIMIT 30"
```

**Rounds per visitor per day**:

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT date(day * 86400, 'unixepoch') AS date, SUM(name = 'round_start') AS rounds, COUNT(DISTINCT device_id) AS visitors, ROUND(1.0 * SUM(name = 'round_start') / COUNT(DISTINCT device_id), 1) AS rounds_per_visitor FROM events GROUP BY day ORDER BY day DESC LIMIT 30"
```

**Share rate** (finished shares per round, and where the Share taps came from):

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT date(day * 86400, 'unixepoch') AS date, SUM(name = 'round_end') AS rounds, SUM(name = 'share_tap') AS taps, SUM(name = 'share_done') AS shares, ROUND(1.0 * SUM(name = 'share_done') / NULLIF(SUM(name = 'round_end'), 0), 3) AS shares_per_round, SUM(name = 'share_tap' AND detail = 'game_over') AS from_game_over, SUM(name = 'share_tap' AND detail = 'new_best') AS from_new_best, SUM(name = 'share_tap' AND detail = 'challenge') AS from_challenge FROM events GROUP BY day ORDER BY day DESC LIMIT 30"
```

**Names saved** (on the game over card or from the leaderboard):

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT date(day * 86400, 'unixepoch') AS date, COUNT(*) AS names_saved, SUM(detail = 'game_over') AS on_game_over, SUM(detail = 'board') AS on_leaderboard FROM events WHERE name = 'name_saved' GROUP BY day ORDER BY day DESC LIMIT 30"
```

**Day-1 and day-7 return rates**, by the day devices were first seen: how many came back exactly 1 day and 7 days later. A percentage stays empty until that day has come:

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH t AS (SELECT CAST((strftime('%s', 'now') + 3600) / 86400 AS INTEGER) AS today), c AS (SELECT d.first_day, EXISTS (SELECT 1 FROM events e WHERE e.device_id = d.id AND e.day = d.first_day + 1) AS d1, EXISTS (SELECT 1 FROM events e WHERE e.device_id = d.id AND e.day = d.first_day + 7) AS d7 FROM devices d) SELECT date(first_day * 86400, 'unixepoch') AS first_seen, COUNT(*) AS new_devices, SUM(d1) AS back_day_1, CASE WHEN first_day + 1 <= (SELECT today FROM t) THEN ROUND(100.0 * SUM(d1) / COUNT(*), 1) END AS day_1_pct, SUM(d7) AS back_day_7, CASE WHEN first_day + 7 <= (SELECT today FROM t) THEN ROUND(100.0 * SUM(d7) / COUNT(*), 1) END AS day_7_pct FROM c GROUP BY first_day ORDER BY first_day DESC LIMIT 30"
```

**Swats per round** (and how many were dodged, and the average loudest moment of a round):

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT date(day * 86400, 'unixepoch') AS date, SUM(name = 'round_end') AS rounds, SUM(name = 'swat_warning') AS swats, ROUND(1.0 * SUM(name = 'swat_warning') / NULLIF(SUM(name = 'round_end'), 0), 2) AS swats_per_round, SUM(name = 'swat_dodged') AS dodged, ROUND(AVG(CASE WHEN name = 'meter_peak' THEN n END), 1) AS avg_meter_peak FROM events GROUP BY day ORDER BY day DESC LIMIT 30"
```

**Share of deaths caused by swats** (every round ends in a death, so this is swat deaths over rounds):

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT date(day * 86400, 'unixepoch') AS date, SUM(name = 'round_end') AS deaths, SUM(name = 'swat_death') AS swat_deaths, ROUND(100.0 * SUM(name = 'swat_death') / NULLIF(SUM(name = 'round_end'), 0), 1) AS swat_pct FROM events GROUP BY day ORDER BY day DESC LIMIT 30"
```

**Home screen note results** (all time):

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT name, detail, COUNT(*) AS times, COUNT(DISTINCT device_id) AS devices FROM events WHERE name IN ('home_prompt_shown', 'home_prompt_accepted', 'home_prompt_dismissed', 'app_installed') GROUP BY name, detail ORDER BY name, detail"
```

### Phase 2 metrics

One query for each metric in "How we measure success" in the Phase 2 plan, plus deaths by crash cause. They need [`migrations/0004_event_details.sql`](migrations/0004_event_details.sql), and count from the day it went live. With few players these rates jump around: read them next to the raw counts, and compare new players with new players. A "normal round" is `mode = 'classic'`; guided, Small small and practice rounds never count as clearing real gaps. A cohort's percentage stays empty until enough days have passed to judge it.

**First-session activation**: of new devices that started any flight in their first session, how many cleared 3 gaps in one normal round in that session. By the day each device was first seen:

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH s AS (SELECT d.first_day, EXISTS (SELECT 1 FROM events e WHERE e.device_id = d.id AND e.name = 'round_end' AND e.first_session = 1 AND e.mode = 'classic' AND e.gaps >= 3) AS act FROM devices d WHERE EXISTS (SELECT 1 FROM events e WHERE e.device_id = d.id AND e.name = 'round_start' AND e.first_session = 1)) SELECT date(first_day * 86400, 'unixepoch') AS first_seen, COUNT(*) AS started_a_flight, SUM(act) AS cleared_3, ROUND(100.0 * SUM(act) / COUNT(*), 1) AS activation_pct FROM s GROUP BY first_day ORDER BY first_day DESC LIMIT 30"
```

**Beginner recovery**: new devices whose first round scored under 3, and how many cleared 3 gaps in a normal round by their 3rd session and within 7 days (devices that never came back count as not recovered). By the day of that first round:

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH t AS (SELECT CAST((strftime('%s', 'now') + 3600) / 86400 AS INTEGER) AS today), f AS (SELECT device_id, MIN(id) AS fid FROM events WHERE name = 'round_end' GROUP BY device_id), b AS (SELECT e.device_id, e.day AS fday FROM f JOIN events e ON e.id = f.fid JOIN devices d ON d.id = e.device_id AND d.first_day = e.day WHERE e.n < 3 AND e.mode IS NOT NULL), r AS (SELECT b.fday, EXISTS (SELECT 1 FROM events x WHERE x.device_id = b.device_id AND x.name = 'round_end' AND x.mode = 'classic' AND x.gaps >= 3 AND x.day <= b.fday + 7 AND (SELECT COUNT(*) FROM events v WHERE v.device_id = b.device_id AND v.name = 'visit' AND v.id <= x.id) <= 3) AS ok FROM b) SELECT date(fday * 86400, 'unixepoch') AS first_round, COUNT(*) AS beginners, SUM(ok) AS recovered, CASE WHEN fday + 7 <= (SELECT today FROM t) THEN ROUND(100.0 * SUM(ok) / COUNT(*), 1) END AS recovered_pct FROM r GROUP BY fday ORDER BY fday DESC LIMIT 30"
```

**Second round**: of devices that started a round in their first session, how many started a second one in that session:

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH s AS (SELECT d.first_day, (SELECT COUNT(*) FROM events e WHERE e.device_id = d.id AND e.name = 'round_start' AND e.first_session = 1) AS rounds FROM devices d) SELECT date(first_day * 86400, 'unixepoch') AS first_seen, SUM(rounds >= 1) AS played, SUM(rounds >= 2) AS second_round, ROUND(100.0 * SUM(rounds >= 2) / NULLIF(SUM(rounds >= 1), 0), 1) AS second_round_pct FROM s GROUP BY first_day ORDER BY first_day DESC LIMIT 30"
```

**Day-1 and day-7 return, by rounds**: like the return query above, but a return counts only when a round starts, not just a visit. By the day each device first started a round:

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH t AS (SELECT CAST((strftime('%s', 'now') + 3600) / 86400 AS INTEGER) AS today), p AS (SELECT device_id, MIN(day) AS fday FROM events WHERE name = 'round_start' GROUP BY device_id), c AS (SELECT fday, EXISTS (SELECT 1 FROM events e WHERE e.device_id = p.device_id AND e.name = 'round_start' AND e.day = p.fday + 1) AS d1, EXISTS (SELECT 1 FROM events e WHERE e.device_id = p.device_id AND e.name = 'round_start' AND e.day = p.fday + 7) AS d7 FROM p) SELECT date(fday * 86400, 'unixepoch') AS first_round, COUNT(*) AS players, SUM(d1) AS back_day_1, CASE WHEN fday + 1 <= (SELECT today FROM t) THEN ROUND(100.0 * SUM(d1) / COUNT(*), 1) END AS day_1_pct, SUM(d7) AS back_day_7, CASE WHEN fday + 7 <= (SELECT today FROM t) THEN ROUND(100.0 * SUM(d7) / COUNT(*), 1) END AS day_7_pct FROM c GROUP BY fday ORDER BY fday DESC LIMIT 30"
```

**Weekly habit**: of last week's players (a round started), how many played on 3 or more days this week. Weeks start on Monday, Lagos time, like the weekly board; the newest week is still going:

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH t AS (SELECT CAST((strftime('%s', 'now') + 3600) / 86400 AS INTEGER) AS today), p AS (SELECT DISTINCT device_id, day, day - ((day + 3) % 7) AS wk FROM events WHERE name = 'round_start'), w AS (SELECT device_id, wk, COUNT(*) AS days FROM p GROUP BY device_id, wk) SELECT date((a.wk + 7) * 86400, 'unixepoch') AS week_of, COUNT(*) AS last_week_players, SUM(COALESCE(b.days, 0) >= 3) AS played_3_days, ROUND(100.0 * SUM(COALESCE(b.days, 0) >= 3) / COUNT(*), 1) AS habit_pct FROM w a LEFT JOIN w b ON b.device_id = a.device_id AND b.wk = a.wk + 7 WHERE a.wk + 7 <= (SELECT today - ((today + 3) % 7) FROM t) GROUP BY a.wk ORDER BY a.wk DESC LIMIT 12"
```

**Daily repeat** (empty until the Daily Room exists): of first-time Daily Room players, how many played it again within 6 days:

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH t AS (SELECT CAST((strftime('%s', 'now') + 3600) / 86400 AS INTEGER) AS today), f AS (SELECT device_id, MIN(day) AS fday FROM events WHERE name = 'daily_start' GROUP BY device_id), c AS (SELECT fday, EXISTS (SELECT 1 FROM events e WHERE e.device_id = f.device_id AND e.name = 'daily_start' AND e.day > f.fday AND e.day <= f.fday + 6) AS again FROM f) SELECT date(fday * 86400, 'unixepoch') AS first_daily, COUNT(*) AS players, SUM(again) AS again_in_6_days, CASE WHEN fday + 6 <= (SELECT today FROM t) THEN ROUND(100.0 * SUM(again) / COUNT(*), 1) END AS repeat_pct FROM c GROUP BY fday ORDER BY fday DESC LIMIT 30"
```

**Past 20**: of normal rounds that reached 20 Bites, how many went on to 25. The counters keep the final score, not when 20 was reached, so this counts 5 more Bites, a close stand-in for 5 more gaps (a NEPA bonus in those last Bites makes it slightly generous). The daily percentage is what to watch when the tricky obstacles launch:

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT date(day * 86400, 'unixepoch') AS date, SUM(n >= 20) AS reached_20, SUM(n >= 25) AS reached_25, ROUND(100.0 * SUM(n >= 25) / NULLIF(SUM(n >= 20), 0), 1) AS past_20_pct, COUNT(DISTINCT CASE WHEN n >= 20 THEN device_id END) AS players_at_20 FROM events WHERE name = 'round_end' AND mode = 'classic' GROUP BY day ORDER BY day DESC LIMIT 30"
```

**Mood**: answers to "How was that round?", by week:

```powershell
npx wrangler d1 execute amos-kito --remote --command "SELECT date((day - ((day + 3) % 7)) * 86400, 'unixepoch') AS week_of, COUNT(*) AS asked, SUM(detail = 'relaxing') AS relaxing, SUM(detail = 'funny') AS funny, SUM(detail = 'exciting') AS exciting, SUM(detail = 'frustrating') AS frustrating, SUM(detail = 'skip') AS skipped FROM events WHERE name = 'mood' GROUP BY 1 ORDER BY 1 DESC LIMIT 12"
```

**Deaths by crash cause**: what ends rounds, by mode, for first-session players and everyone else, with the average gaps cleared before it (the last 7 days):

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH t AS (SELECT CAST((strftime('%s', 'now') + 3600) / 86400 AS INTEGER) AS today) SELECT mode, CASE first_session WHEN 1 THEN 'first session' ELSE 'later' END AS players, cause, COUNT(*) AS deaths, ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY mode, first_session), 1) AS pct, ROUND(AVG(gaps), 1) AS avg_gaps FROM events WHERE name = 'round_end' AND cause IS NOT NULL AND day > (SELECT today FROM t) - 7 GROUP BY mode, first_session, cause ORDER BY mode, first_session DESC, deaths DESC"
```

To see only the deaths that kept new players from clearing 3 gaps, add `AND gaps < 3` after `cause IS NOT NULL`.

**Do players want the corridor?** The share of devices shown its "Soon" row that tapped it at least once, and the taps in all. "Shown" has meant opening the Rooms sheet since 22 December 2026, and seeing the title screen before that, so look at one side of that date at a time (`AND day >= CAST(strftime('%s', '2026-12-22') / 86400 AS INTEGER)`):

```powershell
npx wrangler d1 execute amos-kito --remote --command "WITH s AS (SELECT DISTINCT device_id FROM events WHERE name = 'room_teaser_shown' AND detail = 'corridor'), t AS (SELECT DISTINCT device_id FROM events WHERE name = 'room_teaser_tap' AND detail = 'corridor') SELECT (SELECT COUNT(*) FROM s) AS shown, (SELECT COUNT(*) FROM s WHERE device_id IN t) AS tapped, ROUND(100.0 * (SELECT COUNT(*) FROM s WHERE device_id IN t) / MAX(1, (SELECT COUNT(*) FROM s)), 1) AS pct_tapped, (SELECT COUNT(*) FROM events WHERE name = 'room_teaser_tap' AND detail = 'corridor') AS taps"
```

For the last 7 days only, add `AND day > CAST((strftime('%s', 'now') + 3600) / 86400 AS INTEGER) - 7` to each of the three `WHERE` clauses.

## Size

A player downloads about 650 KB in total (code, art and voice lines), well under the 2 MB budget for loading quickly over mobile data.

## Credits

- Art made with ChatGPT and Spritesheets.ai, then cropped and tuned by hand.
- Voice lines recorded for the game.
- Sound effects synthesised in code.

No licence has been chosen yet, so the code and art aren't licensed for reuse.
