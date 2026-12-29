# Amos Kito: Phase 2 Plan

Dec 20, 2026 · @Zamai Banje

## Summary and goals

Phase 2 turns Amos Kito from a game people try once into one they open every day, to relax, laugh and compete with friends. It does this in three moves, in this order.

1. **Win new players in their first minute.** A guided first flight that teaches players to let Amos fall, tips after early crashes, and Small small mode for those who still struggle.
2. **Give returning players a reason to come back daily.** A Daily Room with one official flight a day, attendance stamps and three weekly missions.
3. **Give good players something to chase.** Outfits earned with total Bites, a reward for dodging the swat, tricky obstacles after 20 Bites, and later, new rooms.

The promise to players: a quick break, a laugh at how Oga caught you, and the exact room you played to send to your friends.

The biggest leak is the first session. Players told you the game is too hard, and every later feature only helps people who stay past their first few rounds. So activation work comes first.

| Goal | What it means | Measured by |
| --- | --- | --- |
| Activation | A new player clears 3 real gaps in their first session | Share of new devices that clear 3 gaps in a normal round in their first session |
| Daily habit | Players come back the next day and the next week | Day-1 and day-7 return rates (query already in the README) |
| Engagement | More rounds, and more days played each week | Rounds per visitor per day; days played per week (new query) |
| Laughter and competition | Players share their scores and challenge friends | Shares per round; Daily Room shares (new) |

Targets are set after one baseline week of the new counters in the next sections, not guessed now.

## Where the game stands

The core game is finished and well instrumented, which makes Phase 2 cheaper than it looks. Most new features reuse parts that already exist.

| Already built | What Phase 2 reuses it for |
| --- | --- |
| Fixed-timestep loop, every tunable number in `config.js` | Learner mode is a second set of numbers, not new physics |
| NEPA event (+3 Bites) and the noise-and-swat mechanic | The pattern for the dodge reward and each new room’s signature event |
| Weekly leaderboard with run tokens and `SCORE_LIMIT` | The Daily Room board, with the same score checks |
| WANTED-poster score card (1080x1920) and share text | The Daily Room share card and its share text |
| Own usage counters (`/api/events`, no outside analytics) | Every new metric in this plan |
| Name-only accounts, localStorage for progress | Total Bites, missions, streaks and unlocked cosmetics |
| Autopilot and recording mode | Testing difficulty curves, and promo clips of each new feature |
| Download about 650 KB against a 2 MB budget | Room for cosmetics and one new room, if each room loads only when played |

Three gaps matter for this plan. Obstacle layouts are random per round, so the Daily Room first needs a seeded random generator. The counters record scores but not what killed Amos, so we can’t yet see which obstacle frustrates new players. And progress lives only in the browser, so clearing data or changing phones loses it, which hurts once players earn cosmetics.

## How we measure success

Ship the new counters first and record at least one full baseline week before any feature changes. Without that week, no later result can be told apart from luck.

**Benchmarks.** In 2025 the median mobile game kept about 22% of new players on day 1 and just under 4% on day 7. The top quarter of games kept just above 30% on day 1 and 6–7% on day 7 ([GameAnalytics 2026 benchmarks, via VoxBooster](https://voxbooster.com/blog/mobile-game-retention-rate-statistics-2026)). The Phase 2 target for return rates is that top quarter.

| Metric | Definition | Target |
| --- | --- | --- |
| First-session activation | New devices that clear 3 real gaps in one normal round in their first session, out of new devices that start any flight | +10 points on the baseline |
| Beginner recovery | Devices whose first score is under 3 that clear 3 normal gaps by their 3rd session, within 7 days (players who never return count as not recovered) | +10 points |
| Second round | First-session players who start a second round | +5 points |
| Day-1 and day-7 return | Players who start a round exactly 1 and 7 days after their first | 30% and 7% |
| Weekly habit | Last week’s players who play on 3 or more days this week | +5 points |
| Daily repeat | First-time Daily Room players who play it again within 6 days | At least 25% |
| Past 20 | Players reaching 20 Bites who clear 5 more gaps | Investigate a drop of more than 5 points after the tricky obstacles launch |
| Mood | Answers to “How was that round?” | More Relaxing, Funny and Exciting; fewer Frustrating |

The point targets are starting guesses, to be revised after the baseline week. With few players, rates jump around, so read them next to the raw counts, compare new players with new players, and treat small groups as a direction, not proof. A return counts only when a round starts, not just a page visit.

**The mood question** measures the brief’s own goal: relax, laugh and compete. After a round, a small share of players see “How was that round?” with **Relaxing**, **Funny**, **Exciting**, **Frustrating** or **Skip**. Each player sees it at most once a week, and never in the middle of retries.

**New counters**, added to the existing `/api/events` list:

| Event | Number | Label | Answers |
| --- | --- | --- | --- |
| `round_end` (changed) | score, plus gaps cleared | mode (`classic`, `guided`, `learner`, `daily`, `practice`, `chill`), what killed Amos, first session or not | Which obstacle beats new players, and how each mode performs |
| `tutorial_step` | step 1–3 | `done` or `skipped` | Where the guided flight loses people |
| `learner_on` / `learner_graduated` | rounds played so far | `auto` or `chosen` | How many need help, and how fast they improve |
| `dodge_reward` | Bites given |  | How often the dodge reward pays out |
| `daily_start` / `daily_end` | score | `submitted` or `abandoned` | Daily Room play, scores and reloads |
| `daily_share` | score |  | Daily Room sharing |
| `mission_done` | Bites awarded | mission id | Which missions are too hard or too easy |
| `cosmetic_unlocked` / `cosmetic_worn` | total Bites | cosmetic id | Whether outfits motivate play |
| `mood` |  | the answer | Whether the game feels relaxing and funny |

Guided, practice, recording and debug rounds never count towards bests, boards or Daily results. **New queries** for the README: one for each metric in the first table.

## Easier start: the guided first flight

The first lesson is **let Amos fall**. A new player reads “Tap to flap” and keeps tapping, so Amos rises into the clothes. The first flight teaches the pause between taps inside a real round, then hands over to the normal game without a restart. Players who still struggle get Small small mode, which eases the room, not the physics, so what they learn carries over.

**One change to the brief.** The brief says to help players who score below 3 in their first 3 sessions. A new session only starts after 30 minutes away, and most new players never return for a second one, so waiting 3 sessions misses most of them. Help starts in the first visit, and the 3-session rule stays as a second net.

### The guided first flight, for every new player

The title screen keeps **Tap to fly**, the trophy and mute, plus a small **Skip intro**. Missions, the install note, the name box and standings stay hidden until the flight ends. The first tap launches Amos and counts as a flap.

| Moment | Player sees | Game does |
| --- | --- | --- |
| Takeoff | “Tap make Amos fly.” | Two seconds of clear air; the first tap draws a short upward arc |
| First fall | “Stop tapping make e come down.” | A wide opening just below, with a fading guide line through its centre |
| Gap 1 | “1 Bite! You don start.” | A soft tick; the next gap is almost level |
| Gap 2 | “Small taps. Give am space.” | The next gap sits a little higher, to practise climbing; the guide fades |
| Gap 3 | “You sabi fly!” | Instructions stop; speed and gap ease to normal over gaps 4–6, in the same flight |
| After gap 6 | Existing hints, only when each first happens | Noise, NEPA, coil smoke and gusts switch on |

**Starting numbers.** Gaps 1–3 at 75% of scroll speed (120 px/s) and 140% of gap height (266 px), with each gap’s centre at most 64 px (10% of the screen) from the last. Gravity, flap push and Amos’s hitbox stay exactly as in the normal game, so the rhythm learnt here is the real one. If Amos falls before gap 1, the floor bounces him once with “Tap now!”.

**Ending it.** Three guided gaps in one flight completes the lesson, and the next round is the normal game. A finished lesson never repeats by force; “How to fly” on the title screen replays it. A guided flight is labelled Practice: it earns Bites towards outfits but never sets a best, asks for a name or posts to a board.

### Teach from the crash

Until a player’s best reaches 3, the game over line becomes a tip matched to what killed Amos. Floor: “Tap a little earlier.” Upper clothes: “Wait small. Make Amos drop.” Lower bedpost or coil: “Tap just before the gap.” Swat: “Comot from the red strip before the clap.” After two crashes at the same first gap, the next round replays that opening with the guide line back. This needs the crash cause in `round_end` (see How we measure success).

### Small small mode, for players still struggling

**When it switches on.** After a player’s 3rd round, if their best is still under 3 Bites, a paper note asks: “This one dey hard? Make we do am small small.” with **Yes, make am easy** and **I go manage**. Anyone who says no, and still has a best under 3 at the start of their 2nd or 3rd session, is asked again.

**What changes.** Three assist levels between the easiest settings and the normal game. Each level moves every number a third of the way back to normal. Gravity, flap push and max fall never change, so graduating needs no new rhythm.

| Setting | Normal | Small small, level 3 (easiest) |
| --- | --- | --- |
| Scroll speed | 160 px/s | 120 px/s |
| Gap | 190 px | 266 px |
| Space between pairs | 220 px | 260 px |
| Coil smoke | deadly | harmless |
| NEPA | from the start | only after 10 Bites in a round, gusts at half strength |
| Noise and swat | on | off |
| Free knock | none | the first bump each round bounces Amos off, blinking, with “Shake body!” |
| Speed-up after 20 Bites | on | off |

**Moving back to normal.** A round of 8 or more Bites moves the player down one level. Three rounds in a row under 2 Bites move them back up one. Reaching the normal game shows “You don graduate! Oga don dey wait.”, unlocks a graduation cap for Amos and introduces the swat with its one-time hint. Afterwards the level 3 settings stay available to anyone as Chill mode (see More ideas).

**Scores in Small small mode** count towards total Bites and can be shared with a “Small small” ribbon. They don’t post to the boards or count for missions. All the numbers live in a `LEARNER` block in `config.js`.

### How we’ll know it works before launch

Watch five people who don’t play one-tap games try it, without coaching. The aim: four of the five can say how to make Amos come down, and clear the three guided gaps within three tries. Then watch them play the normal game. If the first normal gap keeps ending their rounds, smooth the handover before building any rewards.

## Game feel: lessons from Chrome Dino

The Chrome Dino game feels fair because of rules players never see: hitboxes that follow the character’s shape, a speed ceiling, spawn guardrails and small rewards along the way. Amos Kito already has several of these. The rest are cheap and ship with 2.1, because forgiving collisions help beginners most.

In the Dino game, the T-Rex is checked against six small boxes that follow its silhouette, after a cheap outer-box test. Speed rises from 6 to a ceiling of 13 px per frame, pterodactyls appear only once speed reaches 8.5, night mode starts at 700 points for 12 seconds, and a restart is blocked for 750 ms after a crash ([freeCodeCamp](https://www.freecodecamp.org/news/how-the-chrome-dino-game-works/)).

| Lesson | Amos Kito today | Action |
| --- | --- | --- |
| Physics the same on any screen | Done: a fixed loop of 60 updates a second | None |
| Restart protection | Done: Fly again ignores taps for a moment after a crash | Check the pause is about 0.75 s, like the Dino’s |
| Speed with a ceiling | Done: scroll speed tops out at 260 px/s and gaps at 150 px | None |
| Harder obstacles only once basics are automatic | Planned: tricky obstacles from 20 Bites | None |
| A flap sets the speed, it doesn’t add to it | Likely, not confirmed | Confirm in `mosquito.js` that every tap gives the same lift, even in a steep dive |
| Hitbox on the body only | Hitboxes cover only solid parts | Audit Amos’s box: about 65–75% of the sprite, on the body, not the wings, legs or proboscis. A wing graze should be a near miss |
| Forgiving corners | Rectangular obstacle boxes | Inset each obstacle box’s corners by a few pixels, so grazing a corner slips past |
| Every gap reachable | Not covered in the README | Cap the height change between one gap and the next, based on spacing and gravity |
| No endless repeats | Obstacle type picked at random | Never more than 2 of the same type in a row |
| A clear start | Ready screen, plus the guided flight for new players | A short empty stretch before the first pair in every round |
| Milestones | None | Every 10 Bites, a short chime and a pulse on the score; a bigger one at 50 and 100 |
| A readable arc | Amos stays level | Tilt him up on a flap and nose-down as he falls. Visual only |
| A visual reset on long runs | NEPA already does this | The window sky lightens slowly from midnight towards dawn as the score climbs. At 100 Bites a rooster crows: “Morning don reach!” |

**Test before adopting: stronger gravity when falling.** Falling a little faster than rising removes the floaty top of each arc. But it changes the feel for every current player, and the noise numbers were tuned around today’s 0.6 s flap rhythm. Try it behind a setting, with the autopilot and your own play. If it stays, retune `NOISE_DRAIN_PER_S` and the Small small numbers.

**Not adopted.** Hold-to-fly-higher needs a held press, which breaks “one tap, one flap” and the rule that every flap is noise. Fast-fall needs a second input that a one-tap phone game doesn’t have. A separate night mode would compete with NEPA, which already gives the room its big lighting change.

## Reward for dodging the swat

A dodged swat pays **+2 Bites**, for at most **2 paid dodges per round** (+4 in all), with at least 3 gaps cleared between paid dodges. The clap closes on an empty band, “+2 · Oga miss!” shows beside the score, and a new voice line plays: “E no catch am!”

| Action | Bites | Rule |
| --- | --- | --- |
| Clear an obstacle pair | +1 | Counted once per pair, moving pairs included |
| Survive NEPA | +3 | Unchanged |
| Dodge the swat | +2 | At most 2 per round, at least 3 gaps apart |

**Why a cap and a gap rule.** In the autopilot test, frantic tapping brought the first swat in about 10.5 s, and after a swat the meter only falls to 40. Without limits, waking Oga on purpose would become the best way to score, which contradicts “Flap gently”. The cap and the 3-gap spacing keep the dodge a reward for a brave escape, not a strategy. Later dodges still get the banner, just without Bites.

**When it pays.** Only at the end of the full clap, if Amos is alive and stayed out of the band throughout. Collisions are checked first. A cancelled warning, a debug swat (W key) or a death during the clap pays nothing, and each swat can pay only once.

**Showing the score.** The game over card breaks the total down, for example “18 gaps + 3 NEPA + 2 dodge = 23 Bites”, so players see where their Bites came from.

**Score checks.** The server can’t see swats, so `SCORE_LIMIT` in `worker/index.js` gets a flat +4, which keeps the cheat check tight. The numbers go in `config.js` as `DODGE_REWARD` (2), `DODGE_REWARD_MAX` (2) and `DODGE_MIN_GAPS` (3). If players start provoking swats for Bites, test +1 next.

## Daily Room

Every day, everyone flies the same room: the same obstacles in the same order, the same NEPA timing and the same fan gusts. Each player gets **one official flight** a day, one result and a spoiler-free way to share it. This is the feature most likely to build a daily habit: a reason to come back that resets every day, and a fair score to compare with friends.

**Why it works.** Wordle went from 90 players on 1 November 2021 to 300,000 on 2 January, and past 2 million a week later. Statista credits one puzzle a day, the same for everyone, and results that are easy to recognise when shared ([Statista](https://statista.com/chart/26667/usage-of-wordle-and-other-online-games-in-the-us)). Its creator said a random puzzle for each player “wouldn’t have caught on the way it has” ([TechCrunch](https://techcrunch.com/2022/05/04/wordle-new-york-times-user-growth)).

### How it plays

1. **Find it.** A calendar tile on the title screen: “Today’s room #12 · 1 official try”. A shared Daily link opens the same tile.
2. **Warm up first.** A visitor can play the normal game or the guided flight before spending the try. That warm-up never uses today’s layout.
3. **Commit.** “Your first flight counts. You fit practise after.” Only **Start official flight**, then the launch tap, spends the try. The first three gaps are spacious for everyone, so one early slip rarely wastes the day.
4. **See the result.** Today’s score, rank among today’s players, a one-line recap and **Share today’s result**. **Practise this room** sits where Fly again usually is, clearly marked unranked.
5. **Come back.** The tile now shows the locked result and the time to tomorrow’s room, which arrives at midnight, Lagos time, the same moment as the weekly board.

### The shared result

```
Amos Kito, Daily Room #12
23 Bites · 1 dodge · 1 NEPA survived
🦟🦟🦟💡🦟👋💥
Oga clap for me! How far you go reach?
amoskito.app/daily/12
```

Each mosquito stands for 5 Bites, the bulb for a NEPA event survived, the hand for a dodged swat, and the last sign for how it ended. The line tells the round’s story without giving away the layout. The dated link opens that day’s tile; an old link opens today’s room. The share card is the WANTED poster with “ROOM #12” and the player’s outfit.

All share text, in every mode, changes from “survived {n} obstacles” to “earned {n} Bites”, because Bites now include NEPA and dodge bonuses.

### Attendance stamps, not a streak that breaks

The calendar shows seven stamps for the week, one for each day the player flew the Daily Room. A missed day stays blank, and nothing earned is ever taken away. Outfits unlock by **total days played** (7, 30 and 100), not days in a row. A streak that can break turns a relaxing break into a chore, which works against the reason people play.

### Board and fair-play rules

The leaderboard gets a third tab, **Today**, next to This week and All time. Equal scores share a rank.

- The Worker publishes each day’s date, room number, seed and rules version. Official play is refused if the game’s rules version doesn’t match.
- The course uses its own random stream, separate from visual and outfit randomness, so nothing a player does or wears changes the obstacles. The swat still depends on the player’s own tapping, and its band follows their height.
- One official try per Lagos date per player key. Guests get an anonymous gameplay key, separate from the analytics device ID, and keep their result if they later pick a name.
- The try is claimed at launch and stored as issued, started, submitted or abandoned. A repeated request returns the same state, so two tabs can’t give two tries.
- The game pauses when the tab is hidden. Reloading after launch spends the try and is recorded as abandoned, separately from a real zero; the rule is shown before launch.
- A result that fails to upload is kept and retried. A late upload counts for the day it started, within the run token’s 6 hours.
- Players in Small small mode fly the Daily Room at their assist level and can share it, but don’t post to the Today board.
- Known limit: clearing the browser or using a second name gives another try. Accept it for now.

Test before launch: two tabs at once, the midnight rollover, zero scores, a lost connection, retries, ties, and the same course on a phone and a computer.

## Weekly missions

Every Monday at midnight, Lagos time, with the weekly board, everyone gets the same three missions: one easy, one medium, one hard. They’re picked from a pool by the week number, so friends can talk about the same ones. They track themselves, with no claim button and no need to share anything. Each mission adds bonus Bites to the player’s lifetime total for outfits: **+25** easy, **+50** medium, **+100** hard. Bonus Bites never count in a round’s score or on any board.

Finishing any two missions earns that week’s stamp on the calendar. All three add a gold frame to the player’s share poster for the rest of the week. Players in Small small mode see one mission of their own: reach the next assist level.

**One rule for the pool: no mission ever asks players to wake Oga.** A mission like “Dodge 3 swats” would reward the frantic tapping the swat exists to discourage.

| Mission | Tier | Reward |
| --- | --- | --- |
| Play the Daily Room on 3 days | Easy | +25 |
| Score 10 Bites in one round | Easy | +25 |
| Survive one NEPA event | Easy | +25 |
| Pass 30 clothes lines this week | Easy | +25 |
| Score 20 Bites in one round | Medium | +50 |
| Beat your weekly best twice | Medium | +50 |
| Survive NEPA twice in one round | Medium | +50 |
| Play on 5 days this week | Medium | +50 |
| Quiet mosquito: score 15 without waking Oga to “Who dey there?!” | Hard | +100 |
| Score 35 Bites in one round | Hard | +100 |
| Score 15 in the Daily Room | Hard | +100 |
| Finish in the top 10 of the Today board once | Hard | +100 |

**What the player sees.** After a round, the calendar card shows one progress line only, in this order of priority: a new unlock, then a finished mission, then the distance to the next outfit (“7 Bites to the face cap”). Each finished mission sends the new `mission_done` counter, so after a few weeks we can drop any mission almost nobody finishes, or almost everybody does.

## Cosmetics

Every Bite a player earns, in any mode, plus mission bonuses, adds to a lifetime total that is never spent. Totals unlock outfits for Amos that show in play, on the game over card and on the shared score card. They change nothing about how he flies or his hitbox, so the boards stay fair.

| Unlocked by | Item | Slot |
| --- | --- | --- |
| Graduating from Small small mode | Graduation cap | Head |
| 25 total Bites | Face cap, worn sideways: “Mosquito don become chairman” | Head |
| 100 total Bites | Green-and-white football kit | Body |
| 250 total Bites | Aso-oke fila | Head |
| 500 total Bites | Dark shades | Face |
| 1,000 total Bites | Gold chain | Neck |
| 5,000 total Bites | Crown: “Oba of mosquitoes” | Head |
| 7 days played | Ankara bandana | Head |
| 30 days played | Headphones | Head |
| 100 days played | Golden wings | Wings |

**The first unlock comes fast on purpose.** At 25 Bites, most players earn the face cap in their first session, which shows them the wardrobe exists. Later thresholds are first guesses: set them from the real Bites per round after the baseline week. The kit is a plain green-and-white jersey with no crest or badge, so it can’t be mistaken for an official team kit.

**Existing players** get a one-time welcome credit equal to their saved best, since their past totals can’t be rebuilt.

**Wardrobe.** An unlock shows **Wear now** on the spot. A small “Amos wardrobe” button on the title screen opens one choice per slot, with locked items as dark outlines and the exact distance to the next one (“7 Bites to the face cap”).

**How the art works.** The four wing-flap frames were aligned on Amos’s eyes, so a hat, shades or chain drawn once at a fixed offset from the eyes stays in place on every frame. Each item needs two small images: one for flying and one for the dazed still. That’s about 5–10 KB per item, about 100 KB for all ten. The golden wings are the exception: the wings move on every frame, so they need a recoloured copy of the whole wing-flap strip.

**Keeping progress.** Progress is saved in the browser with a version number, so later changes can upgrade old saves. Clearing data loses it, and the game says so in the wardrobe. For named players, the server keeps a copy of their total and unlocks, and the game shows a short recovery code they can type on a new phone. Without this, the first player who loses a crown will stop playing.

## Tricky obstacles after 20 Bites

Past 20 Bites in a round, five new obstacles join the clothes, bedposts and coils, one at a time as the score climbs. Each is something you’d find in a Nigerian bedroom at night, and each tests a different skill, not just a smaller gap.

| From | Obstacle | What it does | Skill it tests |
| --- | --- | --- | --- |
| 20 Bites | Swaying clothes line | The fan’s wind swings the line, so the gap drifts up or down about 30 px, then settles before Amos reaches it | Timing a moving gap |
| 25 Bites | Mosquito net with a hole | A net fills the whole height, with one torn hole about 150 px tall to fly through | Precision |
| 30 Bites | Electric mosquito bat | The racket swings across the gap every few seconds, crackling and sparking just before | Waiting for the right moment |
| 40 Bites | Wall gecko | A lizard on the wall nods twice, then its tongue shoots across the gap | Reading a warning |
| 50 Bites | Insecticide cloud | Oga’s hand sprays from below; the cloud drifts for a few seconds. Flying through it makes Amos dizzy (flaps half as strong for 2 s), not dead | Choosing a path |

**Rules that keep them fair.** Timed hazards (the bat, the gecko, the spray) give at least 1.2 seconds of visible warning, and a moving gap settles at least half a second before Amos reaches it. After 20 Bites, at most one pair in four is a tricky one, never two in a row, and two ordinary pairs follow each one. None appears during NEPA, and no swat starts while Amos is passing one. A tricky pair never uses a gap narrower than 170 px, and no hitbox is bigger than what is drawn. While a new obstacle is being introduced, the speed and gap ramp holds at its 20-Bite level. The first time a player meets each one, a one-time card names it with a tip in Pidgin, for example “New wahala: mosquito bat. Wait make e pass.”

**Each new death gets its own lines.** The bat gets its own headline, “Current don shock you!”, and a crispy, smoking dazed Amos. The gecko and the net get their own `GAME_OVER_LINES` groups, so the game over card stays funny at higher scores.

The bat and the gecko are animated hazards with a warning, built the same way as the swat, so they reuse its timing code. Tune all five with the autopilot before launch: a skilled run should still reach 50 Bites about as often as it does today.

**Ship one first.** Release the swaying clothes line alone, then check deaths by obstacle in `round_end` before adding the next. If one obstacle causes a much larger share of deaths than the others at the same scores, or players call it unfair, retune it before moving on.

## New rooms

Each new room keeps the core game (one tap, Bites, the noise meter and swat) but changes the setting, the obstacles, the person Amos annoys and the signature event. Phase 2 builds one room. The other four follow one at a time in Phase 3, each as a content update to announce.

| Room | Obstacles | Who swats | Signature event (+3 Bites for surviving) |
| --- | --- | --- | --- |
| Face-me-I-face-you corridor | Stacked buckets, a wrapper line across the passage, a kerosene stove on a stool | A neighbour sleeping on a mat in the corridor because of the heat | **“Landlord don come!”** A knock, then every tenant’s door swings shut in turn down the corridor. Fly between the slams |
| Danfo in night traffic | Passengers’ heads and headties, a hanging bag, the conductor leaning out of the door | A passenger dozing in the back row | **“Pothole!”** The bus jolts: the whole room shakes and every obstacle bounces up and down for 3 seconds. The conductor shouts the stops |
| Night vigil | Raised hands, tambourines, standing fans, candles | A prayer warrior fanning herself | **“Praise break!”** The drums speed up, the room moves faster and the obstacles bob to the beat |
| Owambe party | Women’s gele, stacked coolers of jollof, a big speaker | An aunty in her gele, waving a hand fan | **“Dem dey spray money!”** Naira notes float down. Every note Amos touches pays +1, up to +5. The one event that rewards flying into things |
| Boarding school hostel | Bunk beds, hanging uniforms, buckets, lockers | A student on the top bunk | **“Prefect dey come!”** A torch beam sweeps the dorm. If it lands on Amos, the meter jumps by 40. Hide behind the bunks |

**Build the corridor first.** It’s closest to the bedroom, so the NEPA event, the fan and the lighting carry over almost unchanged. Its own event is a timing challenge, like the swat. The owambe is the strongest second room, because its event rewards boldness and the theme is made for sharing.

**The vigil needs care.** The joke must be on Amos and the heat, never on the worshippers or their faith. Show the art and the lines to a few people who attend vigils before release.

**How rooms unlock.** The corridor unlocks at 1,000 total Bites (250 from Phase 3), and each later room at a higher total or a hard mission. Once a second room has finished its unranked launch, Sunday’s Daily Room is always in a non-bedroom room, so everyone gets to try it. Each room loads only when it’s played, about 150–200 KB each, which keeps the first load near today’s 650 KB.

**Alternative events to test.** Each room has a second strong event idea. Prototype both and keep whichever gets the bigger laugh.

- Corridor: **“Water don come!”** The tap runs, buckets rattle, and neighbours lift basins from below.
- Danfo: **“Owa o!”** The conductor opens the door and a sideways gust speeds the room up for two gaps.
- Vigil: **“Clap offering.”** A visible beat cues claps in marked bands, echoing the swat.
- Owambe: **“Small chops don land!”** A waiter’s tray rises into view and crosses the path.

A **football viewing centre**, where fans jump up in a wave on “Goal!”, is the strongest replacement if the vigil is dropped.

**Rules for every new room.** One recognisable sound, one visual warning and one signature event. A new room launches unranked, and scores are only compared within the same room. Before building the corridor, put a “Coming soon” tile on the calendar and count the taps on it, to check that players want it.

## More ideas for relaxing, laughing and competing

These go beyond the brief. The first two are cheap once the Daily Room’s seeded generator exists, and they do the most for competition between friends.

| Idea | What it is | Why | Priority |
| --- | --- | --- | --- |
| Beat my round | After any round, “Challenge a friend” sends a link that replays the exact same layout. The friend sees the score to beat, and after their round: “You beat Zamai by 4!” | Competing with someone you know pulls harder than a global board with few names | High |
| Group league | A player creates a league, shares its code in a WhatsApp group, and members get their own weekly board | Turns each WhatsApp group into a small competition that resets every Monday | High |
| Crash replay | After a crash, “Watch am again” replays the last 2 seconds in slow motion with the crash sound | The crash is the funniest moment, and replaying it makes people laugh, not quit | Medium |
| Chill mode | Any player can fly with the Small small settings, labelled “Chill”, with no boards, no timers or penalties, and a slower, quieter room. It still earns Bites for outfits | Gives players who want to relax a way to play without pressure | Medium |
| More voice lines | Two or three recordings for each line, picked at random | The same line on every crash gets stale within a day of play | Medium |
| Last week card | On the first visit after Monday: last week’s rank, Bites, missions done and best Daily Room | A weekly reason to come back and a natural moment to share | Low |
| Reminders | An opt-in daily reminder for players who installed the game to their home screen: “Oga don sleep. Today’s room dey wait.” | A gentle nudge for the daily habit. Opt-in only, and it needs a privacy note update | Later |

The group league needs one new database table and a join code. Everything else in this table runs on code the game already has or that this plan builds.

## Build order

Measure first, fix the first session, then build the daily habit.

| Phase | What it includes | Gate before the next phase |
| --- | --- | --- |
| 2.0 Measure | New counters and queries; one baseline week of data | 7 days of data before any change ships |
| 2.1 Activation | Guided first flight, crash tips, Small small mode, game-feel fixes, dodge reward (+2, up to 2 per round) | Activation and day-1 return up |
| 2.2 Daily habit | Seeded rooms, Daily Room, Today board, attendance stamps, Beat my round links | Day-7 return rising week on week |
| 2.3 Progress | Total Bites, cosmetics and wardrobe, weekly missions, recovery code | Missions finished at a healthy rate |
| 2.4 Depth | Five tricky obstacles after 20 Bites, their art and game over lines | Autopilot reaches 50 as often as today |
| 2.5 First new room | Face-me-I-face-you corridor, signature event "Landlord don come!" | Next: Phase 3 (four rooms, group league) |

The order follows where players are lost: measure first, then the first session, then the daily habit, then depth for strong players. Each phase ships behind a switch in `config.js`, like `NOISE_ENABLED`, and switches on at a Monday reset so the weekly board stays fair. If a gate isn’t met, tune that phase before starting the next.

**Technical safeguards for every phase.**

- Test on a staging branch first, because every push to `main` goes live.
- Apply new database migrations before deploying the code that needs them, and only ever add tables or columns.
- Bind each run token to its mode and rules version, and extend the Worker’s event allowlist with each new counter.
- Raise `SCORE_LIMIT` by the dodge reward’s +4 before the reward switches on.
- Update the privacy note for each new record kept (Daily attempts, progress copies, mood answers).
- Keep existing names, bests, weekly scores and the mute setting through every change.

## Art and voice lines to make

Most of Phase 2 is code. The art below goes through the same pipeline as before: ChatGPT for stills, checked in the room at game size, then cropped and converted to WebP. Tutorial arrows, ribbons, banners and the Daily Room card are drawn in code.

| Phase | Art | Voice lines to record |
| --- | --- | --- |
| 2.1 Activation | Graduation cap overlay | “Shake body!” (free knock), “You don graduate!”, “E no catch am!” (dodge), “Oga don tire” |
| 2.3 Progress | Nine more cosmetic overlays, each in a flying and a dazed version | None |
| 2.4 Tricky obstacles | Mosquito net with a torn hole; electric mosquito bat with sparks; wall gecko (nodding, tongue out); Oga’s hand with a plain spray can and a cloud; crispy, smoking dazed Amos | “Current don shock you!” |
| 2.5 Corridor | Corridor background; buckets, wrapper line, kerosene stove on a stool; the neighbour asleep and awake; a door open and shut | “Landlord don come!” and a few corridor game over lines |
| Any time | None | Second and third takes of the existing lines, for variety |

The spray can, the bat and the kit carry no brand names or logos.

## Open decisions

These need your call before the phase they belong to starts. The recommendation comes first in each.

| Decision | Recommended | Alternative | Needed by |
| --- | --- | --- | --- |
| Tries per Daily Room | 1 official flight, spacious first 3 gaps, then unranked practice | 3 tries, best one counts (more forgiving, but later tries learn the layout) | 2.2 |
| Daily habit reward | Attendance stamps; outfits by total days played | A streak of days in a row, with one free miss a week | 2.2 |
| Small small scores on the boards | Kept off all boards, still counted for total Bites | Shown with a learner badge | 2.1 |
| Name of the easier mode | “Small small” | “JJC mode”, which is funnier but can read as mocking | 2.1 |
| Dodge reward | +2 Bites, up to 2 per round, at least 3 gaps apart | +1, or bonus Bites for outfits only | 2.1 |
| Server copy of progress and a recovery code | Build with outfits in 2.3 | Wait until players ask | 2.3 |
| Fifth room | Night vigil, reviewed by people who attend vigils | Football viewing centre | Phase 3 |
| Outfit thresholds after the first | Set from the real Bites per round after the baseline week | Keep the guesses in the Cosmetics table | 2.3 |
