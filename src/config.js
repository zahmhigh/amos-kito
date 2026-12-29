// All tunable numbers in one place.
// The "Starting values to tune" table from BUILD_DOC.md is the first block.

export const CONFIG = {
  // --- Starting values to tune (BUILD_DOC.md) ---
  GRAVITY: 1400,            // px/s², pulls the mosquito down between taps
  FLAP_PUSH: -420,          // px/s, sets upward speed on each tap
  MAX_FALL_SPEED: 600,      // px/s, caps downward speed
  SCROLL_SPEED: 160,        // px/s, fixed until the Phase 4 ramp
  GAP_SIZE: 190,            // px, fixed until the Phase 4 ramp
  PAIR_SPACING: 220,        // px, horizontal open space between one pair and the next
  OBSTACLE_WIDTH: 70,       // px
  CLOTHES_HEIGHT: 385,      // px, the clothes stack is 385 px tall at 70 px wide
  LONGEST_TOP: 380,         // px, longest top obstacle (keeps a 70 px minimum bottom)
  WING_FRAME_MS: 70,        // ms per wing-flap frame (try 60–80)

  // Death sequence: flash, then spin + drop, then dazed still, then game over.
  DEATH_FLASH_MS: 80,       // Amos flashes white, frozen mid-flap
  DEATH_SPIN_S: 0.4,        // spin + drop duration
  DEATH_SPIN_TURNS: 1.5,    // turns during the spin
  DEATH_DAZED_S: 0.5,       // dazed image in the room before game over

  // Difficulty ramp (Phase 4). Starts from SCROLL_SPEED and GAP_SIZE.
  RAMP_START_BITES: 20,     // bites before the ramp begins, so the first 20 feel unchanged
  RAMP_SPEED_STEP: 5,       // +px/s...
  RAMP_SPEED_EVERY: 10,     // ...every 10 bites
  RAMP_SPEED_MAX: 260,      // px/s cap
  RAMP_GAP_STEP: 4,         // −px...
  RAMP_GAP_EVERY: 5,        // ...every 5 bites
  RAMP_GAP_MIN: 150,        // px floor

  // Screen shake on the crash
  SHAKE_PX: 5,
  SHAKE_S: 0.28,

  // Game over: a line under "You no see road?!", chosen by what Amos crashed
  // into. It's picked at random from that group plus "general" (the coil
  // group covers its smoke too). If NEPA's light was on at the crash, only the
  // "lit" group is used. Never the same line twice in a row when another is
  // available. Add, edit or remove lines freely; an empty group is fine.
  GAME_OVER_LINES: {
    clothes: ['Wrapper don catch you.', 'Singlet don hold you.'],
    bedpost: ['Bedpost no dey shift.', 'Na bedpost you wan bite?'],
    coil: ['Coil don do im work.', 'Na coil smoke you dey sniff?'],
    floor: ['Floor don collect you.', 'Jeje, Amos!'],
    general: ['Small blood, big wahala.', 'Oga still dey sleep sha.', 'Even NEPA dey try pass you.'],
    lit: ['Who on light?', 'Light don expose you.'],
    swat: ['Oga hand no dey miss.', 'Na quiet mosquito dey chop.'], // swat deaths use only this group
    // Phase 2.4's tricky obstacles. A crash into the swaying line uses the clothes group.
    net: ['Hole no big reach you.'],
    bat: ['NEPA no bring light, but this one bring current.'],
    gecko: ['Agama no dey play with food.'],
    // Phase 2.5: the corridor's obstacles and its landlord's doors.
    wrappers: ['Na person wrapper you jam so.'],
    buckets: ['You wan fetch water?'],
    stove: ['Kerosene cost, and you dey play.'],
    door: ['Landlord no send you.'],
  },

  // --- Noise: every flap wakes the sleeper a little; a full meter means a swat ---
  NOISE_ENABLED: true,      // false switches off the meter, swats, rings and bubble
  NOISE_PER_FLAP: 8,        // meter is 0..100
  NOISE_DRAIN_DELAY_S: 0.15, // no drain until this long after the last flap...
  NOISE_DRAIN_PER_S: 20,    // ...then it drains this much per second. Holding altitude takes
                            //   a flap every ~0.6 s, so each gap drains ~9 against 8 added
  NOISE_DRAIN_LIT_MULT: 0.5, // NEPA's light on: he's half awake, drains at half speed
  NOISE_HMM_AT: 40,         // bubble stages: "Zzz" below this, "Hmm..." from here...
  NOISE_AWAKE_AT: 75,       // ..."Who dey there?!" from here (sleeper opens his eyes)
  NOISE_AFTER_SWAT: 40,     // meter drops to this after every swat, dodged or not
  SWAT_BAND_H: 64,          // px, the band the hands close on
  SWAT_GRACE_START_S: 5,    // no swat this early in a round
  SWAT_COOLDOWN_S: 3,       // nor this soon after the last one ended
  SWAT_WARNING_S: 0.8,      // shadow slides in, then the hands close
  SWAT_CLOSE_S: 0.1,        // last part of the warning: full-colour hands closing
  SWAT_SLIDE_S: 0.3,        // shadow slides in from the right over this long
  SWAT_CLAP_S: 0.15,        // the clap: Amos dies if his body is in the band now
  SWAT_SHAKE_PX: 3,         // a small shake on the clap (the crash shake is SHAKE_PX)
  SWAT_SHAKE_S: 0.2,
  SWAT_SHADOW_ALPHA: 0.65,  // warning shadow: black at this opacity
  SWAT_BAND_TINT_MIN: 0.15, // warning: the danger band pulses red between these opacities...
  SWAT_BAND_TINT_MAX: 0.35,
  SWAT_BAND_PULSE_HZ: 6,    // ...this many times a second
  SWAT_BAND_COLOR: '255,40,40', // r,g,b of the band's tint and edge lines
  HANDS_X: 14,              // hands drawn 346x109 from here, flush with the right edge
  HANDS_W: 346,
  HANDS_H: 109,
  HANDS_PALM_Y: 56,         // row (game px) where the palms meet, in both images
  RING_LIFE_S: 0.4,         // sound rings from each flap expand and fade over this long
  NOISE_HINT_TEXT: 'Easy! Your buzz dey wake am.',
  NOISE_HINT_S: 2,
  NOISE_HINT_Y: 92,
  BUBBLE: { x: 304, y: 470 }, // sleep bubble centre, above the sleeper's head

  // --- Screen ---
  WIDTH: 360,
  HEIGHT: 640,
  FLOOR_Y: 640,             // touching this kills the mosquito

  // --- Loop ---
  STEP: 1 / 60,             // fixed physics step (s)
  MAX_FRAME_DT: 0.25,       // ignore longer frames (tab switch, slow frame)
  MAX_STEPS_PER_FRAME: 5,

  // --- Sprite display sizes (on-screen px) ---
  MOSQUITO_DRAW_W: 68,      // Amos is shown 64–72 px wide
  DAZED_ROOM_W: 72,         // dazed still in the room
  DAZED_GAMEOVER_W: 240,    // dazed still on the game over screen
  LOGO_W: 300,              // title logo
  COIL_BASE_SRC_H: 90,      // bottom 90 px of the coil image is the coil itself
  COIL_SMOKE_FADE: 20,      // px, top of the smoke fades out over this height

  // --- Room objects (on-screen px, from the Room objects table) ---
  SLEEPER_X: 118,           // left end
  SLEEPER_LEGS_Y: 612,      // bed legs
  SLEEPER_W: 240,
  SLEEPER_H: 114,
  BREATH_SWELL: 0.015,      // asleep image swells 1.5% taller from the bed legs
  BREATH_PERIOD_S: 3,
  FAN_RIGHT_X: 356,
  FAN_BASE_Y: 480,
  FAN_W: 62,
  FAN_H: 168,

  // --- Lighting ---
  BG_DARKEN: 0.75,          // background layer darkened ~75% in the dark
  OBSTACLE_DARKEN: 0.15,    // obstacles only lightly darkened, edges stay clear
  OUTLINE_COLOR: '#fff1d0', // thin crisp cream outline around Amos
  OUTLINE_PX: 1.5,          // outline width (1–2 px)
  OUTLINE_DARK_COLOR: '#1a120c', // dark edge outside the cream outline, so Amos
  OUTLINE_DARK_PX: 1,       //   also stands out against the bright lit room
  OUTLINE_DARK_ALPHA: 0.85,
  OBSTACLE_OUTLINE_COLOR: '#1a120c', // dark outline round every obstacle (and the smoke)
  OBSTACLE_OUTLINE_PX: 1.5,
  OBSTACLE_OUTLINE_ALPHA: 0.9,
  LIT_BG_DIM: 0.35,         // background stays this dark when NEPA brings light,
                            //   so obstacles and Amos stay easy to see
  BULB_X: 181,              // painted ceiling bulb centre
  BULB_Y: 55,
  LAMP_X: 78,               // rechargeable lamp centre
  LAMP_Y: 380,
  LAMP_GLOW_R: 95,          // px, radius of the lamp's pool of light
  LAMP_GLOW_ALPHA: 0.28,    // warm glow strength
  MOON_X: 128,              // window centre (moonlight through the curtains)
  MOON_Y: 210,
  MOON_R: 110,
  MOON_STRENGTH: 0.25,      // how much the window cuts through the darkness

  // --- NEPA power event (Phase 3) ---
  NEPA_FIRST_MIN_S: 8,      // first power return 8–12 s into a round...
  NEPA_FIRST_MAX_S: 12,
  NEPA_FIRST_MIN_BITES: 3,  // ...and only after at least 3 pairs passed
  NEPA_EVERY_MIN_S: 20,     // then every 20–30 s (counted from the last cut)
  NEPA_EVERY_MAX_S: 30,
  NEPA_FLICKER_S: 0.3,      // warning: bulb flickers before the light comes
  NEPA_FADE_S: 0.4,         // overlay fades dark -> fully lit
  NEPA_LIT_MIN_S: 5,        // power lasts 5–7 s (from the fade starting)
  NEPA_LIT_MAX_S: 7,
  NEPA_CUT_WARN_S: 0.35,    // warning: bulb stutters and gusts die down before the cut
  NEPA_BONUS: 3,            // bites for surviving the light
  NEPA_BANNER_S: 1,         // "NEPA Took Light!" banner
  UP_NEPA_TEXT_S: 1.7,      // "Up NEPA!" shout shown on screen (matches the recording)
  BULB_GLOW_R: 140,         // px, glow round the lit bulb
  BULB_GLOW_ALPHA: 0.35,

  // Fan and gusts (gusts move Amos's position, never his flap speed)
  FAN_SPINUP_S: 0.6,        // fan spins (and wind lines show) before gusts start
  GUST_RAMP_S: 0.6,         // gusts grow to full strength over this time
  GUST_AMPLITUDE: 60,       // px/s peak drift (spec range 60–90; lowered after player feedback)
  GUST_PERIOD_S: 1.5,       // one up-and-down cycle
  FAN_SHAKE_PX: 1,
  CLOTHES_SWAY_PX: 5,       // visual only; hitboxes don't move
  WIND_LINES: 12,
  WIND_LINE_SPEED: 420,     // px/s, right to left
  WIND_ALPHA_MIN: 0.2,      // wind lines while the fan spins up (warning)
  WIND_ALPHA_MAX: 0.4,      // wind lines at full gust (drawn behind obstacles)

  // --- Sound (Phase 4) ---
  MASTER_VOLUME: 0.8,
  // Mosquito buzz: a real mosquito's wing whine, softened and played for laughs.
  BUZZ_HZ: 520,             // wingbeat pitch (real mosquitoes ~400–700 Hz)
  BUZZ_VOL: 0.05,           // while flying
  BUZZ_IDLE_VOL: 0.02,      // title and ready screens, so menus aren't a whine
  BUZZ_DUCK: 0.35,          // buzz drops to this share under voice lines
  BUZZ_LOWPASS_HZ: 3000,    // cuts the shrill top end that makes buzzing annoying
  BUZZ_FLAP_CENTS: 290,     // pitch "zips" up ~18% on each flap...
  BUZZ_FLAP_GLIDE_S: 0.12,  // ...then glides back
  BUZZ_FLAP_SWELL: 1.5,     // and gets briefly louder
  BUZZ_FLYBY_MIN_S: 4,      // every 4–8 s of flying, a "neee-yowww" swoop past
  BUZZ_FLYBY_MAX_S: 8,      //   your ear (breaks up the drone)
  BUZZ_FLYBY_S: 1.1,
  BUZZ_FLYBY_SWELL: 1.7,
  BUZZ_FALL_S: 0.6,         // cartoon dive "neeee-ooowww" when Amos crashes
  SNORE_VOL: 0.22,
  GENERATOR_VOL: 0.05,      // distant, only while dark
  FAN_VOL: 0.12,
  FAN_WINDDOWN_S: 0.9,
  BULB_BUZZ_VOL: 0.08,
  THUD_VOL: 0.8,             // crash thud when Amos hits something
  CLAP_VOL: 1.0,            // the swat's clap: loud on purpose
  WHOOSH_VOL: 0.5,          // the swat's warning: a short whoosh as the hands come in
  VOICE_VOL: 1,
  VOICE_AFTER_CRASH_S: 0.3, // "You no see road?!" starts this long after the crash
  // Recorded files (put them in assets/audio/ and set the path; null = none).
  // Voice lines only play from files. Setting a path for an effect
  // (switch, bulbBuzz, powerCut, thud) replaces its synthesised sound.
  AUDIO_FILES: {
    upNepa: 'assets/audio/up_nepa.mp3',
    nepaTookLight: 'assets/audio/nepa_took_light.mp3',
    youNoSeeRoad: 'assets/audio/you_no_see_road.mp3',
    demDonSlapYou: 'assets/audio/dem_don_slap_you.mp3',
    clap: null,
    whoosh: null,
    switch: null,
    bulbBuzz: null,
    powerCut: null,
    thud: null,
    buzzLoop: null,         // a seamless looping mosquito recording replaces the synth buzz
    // Phase 2.1 voice lines. The text shows too, so they read with the sound off.
    shakeBody: 'assets/audio/shake_body.mp3',         // "Shake body!" (Small small's free knock)
    graduated: 'assets/audio/you_don_graduate.mp3',   // "You don graduate!" (leaving Small small)
    eNoCatchAm: 'assets/audio/e_no_catch_am.mp3',     // "E no catch am!" (a paid dodge)
    ogaDonTire: 'assets/audio/oga_don_tire.mp3',      // "Oga don tire" (Phase 3: the Wake Oga drill, after his slap)
    naMyselfISlap: null,    // FINAL VOICE GOES HERE: "Na myself I slap?!" (the Wake Oga drill). Silent until a file is set; the words show
    // Phase 2.1 effects, synthesised until a file is set.
    tick: null,             // soft tick on clearing a guided gap
    chime: null,            // milestone every 10 Bites (GAME_FEEL)
    chimeBig: null,         // the bigger chime at 50 and 100 Bites (GAME_FEEL)
    rooster: null,          // the rooster at 100 Bites (GAME_FEEL)
    // Phase 2.4 voice lines (tricky obstacles). The headline shows too.
    eShockYouAbi: 'assets/audio/e_shock_you_abi.mp3',             // "E shock you abi?" (a bat death)
    agamaEyesOnYou: 'assets/audio/agama_eyes_on_you.mp3',         // "Agama eyes on you" (a gecko death)...
    agamaEyesOnYouShort: 'assets/audio/agama_eyes_on_you_short.mp3', // ...or this shorter take (TRICKY.GECKO.VOICE)
    whoSprayThisOne: 'assets/audio/who_spray_this_one.mp3',       // "Who spray this one?" (into the cloud)
    // Phase 2.4 effects, synthesised until a file is set.
    crackle: null,          // the bat's warning
    zap: null,              // a bat death (in place of the crash thud)
    hiss: null,             // the spray: the hand rising, then the puff
    nod: null,              // the gecko's two nods
    tongue: null,           // the gecko's tongue
    // Phase 2.5: the corridor's landlord.
    landlordDonCome: 'assets/audio/landlord_don_come.mp3', // "Landlord don come!" (1.4 s, after the three knocks)
    knock: null,            // three loud knocks on the gate (synthesised)
    creak: null,            // a late door rattling and creaking open (synthesised)
    slam: null,             // a door banging shut (synthesised)
  },

  // Files that load only with their room (audio.loadRoom, called by src/corridor.js),
  // never with the rest on the first tap.
  ROOM_AUDIO: { corridor: ['landlordDonCome', 'knock', 'creak', 'slam'] },
  // Voice lines that also lower the other room sounds (snoring, generator, fan)
  // to ROOM_DUCK while they play. Every voice line lowers the buzz (BUZZ_DUCK).
  DUCK_ROOM: ['landlordDonCome'],
  ROOM_DUCK: 0.35,

  // Mute button (top right)
  MUTE_BTN: { x: 314, y: 14, w: 36, h: 36 },

  // --- Layout / feel ---
  MOSQUITO_X: 96,           // fixed horizontal centre of the mosquito
  MOSQUITO_START_Y: 300,
  MIN_TOP: 60,              // shortest top obstacle, so the ceiling is always blocked
  FIRST_PAIR_X: 420,        // where the first pair spawns (just off screen)
  HOVER_AMPLITUDE: 6,       // px, idle bob on title / ready screens
  HOVER_PERIOD_S: 1.2,
  RESTART_LOCK_MS: 300,     // ignore taps right after game over appears

  // --- Sharing (Phase 5) ---
  // Shared links always point here, wherever the game was played.
  SHARE_URL: 'https://amoskito.app/',
  SHARE_TEXT: 'Amos Kito earned {n}. This mosquito no gree sleep. Beat my score!',
  TOAST_MS: 1600,

  // --- Title screen ---
  // Features show up as the player gets going (Game.showsDaily, showsRow). A
  // first visit has only the logo, "Tap to fly", the trophy, sound and Skip intro.
  SHOW_DAILY_BITES: 5,      // the Daily Room card: after this many Bites in one round (VETERAN_KEY)
  SHOW_ROW_ROUNDS: 3,       // Rooms, Missions, Wardrobe: after this many finished rounds
  SHOW_ALL_BEST: 5,         // a saved best this high shows everything
  // "Tap to fly" sits between the wall calendar (its bottom edge is y 307) and
  // the lantern (top y 349), and touches neither at the top of its pulse.
  TITLE_TAP_Y: 330,
  TITLE_TAP_SIZE: 37,
  TITLE_TAP_PULSE: 0.04,
  TITLE_HOVER_Y: 250,       // Amos is drawn hovering here on the title screen; he still starts at MOSQUITO_START_Y
  TITLE_TAP_GUARD: 12,      // px round every button on the title screen where a tap doesn't start a round
  TITLE_BED_LIFT: 17,       // px the bed sits higher on the title screen, clear of the bottom buttons...
  TITLE_BED_LIFT_CORRIDOR: 38, // ...and the corridor's mat, which lies lower
  TITLE_BED_DROP_S: 0.35,   // it settles back over this long when a round starts
  STATUS: {                 // the one line under the logo
    LEADING: 'You dey #1 this week · {score} Bites',
    BEST: 'Best {best}',
    TOP: '#1 {name}, {score}',            // after "Best 42 · "
    TOP_ONLY: '#1 this week: {name}, {score}', // no best yet
  },

  // One-time hint the first time NEPA's fan blows.
  FAN_HINT_TEXT: 'Fan dey blow! Hold am steady.',
  FAN_HINT_S: 2,
  FAN_HINT_Y: 92,

  // --- Score card image (Share score; src/sharecard.js) ---
  // A WANTED poster sized for WhatsApp Status, shared with SHARE_TEXT and SHARE_URL.
  CARD_W: 1080,
  CARD_H: 1920,
  CARD_MAX_BYTES: 300 * 1024,  // JPEG quality steps down until the file fits
  CARD_NO_NAME: 'This mosquito',

  // --- Sessions (src/track.js) ---
  // A new session starts on load, or on coming back, after this long away.
  SESSION_GAP_MIN: 30,

  // --- "Add to home screen" note on the title screen (src/home.js) ---
  HOME_PROMPT: {
    TEXT: 'Carry Amos go your home screen?',
    SUBTEXT: 'One tap to play next time.',
    ADD: 'Add',
    LATER: 'Not now',
    // iPhone has no install button, so "Add" shows how instead. {share} is the Share icon.
    IOS_TEXT: 'Tap the Share button {share}, then “Add to Home Screen”.',
    IOS_OK: 'OK',
    FROM_SESSION: 3,         // first shown at the start of the 3rd session or later
    WAIT_DAYS: 14,           // after "Not now", wait this long before showing it again
    MAX_SHOWS: 2,            // never shown more than this many times
    DELAY_S: 1.2,            // after the title screen appears
  },

  // ===================================================================
  // --- Phase 2.1 (docs/PHASE2_PLAN.md, README "Phase 2.1") ---
  // Each feature has its own switch, all on since 2026-12-20. With every switch off (and
  // FALL_GRAVITY_MULT at 1) the game plays exactly as before.
  GUIDED_FLIGHT: true,      // guided first flight for new players, "How to fly" replays it
  CRASH_TIPS: true,         // tips instead of the game over line while best < 3; guided opening replayed
  SMALL_SMALL: true,        // the easier mode, offered to players who still struggle
  GAME_FEEL: true,          // the "lessons from Chrome Dino" actions (see FEEL)
  DODGE_REWARD: true,       // +2 Bites for a dodged swat (see DODGE_*)
  FALL_GRAVITY_MULT: 1.0,   // gravity x this while Amos falls (not under GAME_FEEL). 1 = as today.
                            //   Test before adopting: above 1, retune NOISE_DRAIN_PER_S and LEARNER.

  // Rules version, bound into each run token so the server knows which score
  // limit applies. 1: today's scoring. 2: with the dodge reward. Keep in step
  // with RULES in worker/index.js.
  rulesVersion() {
    return this.DODGE_REWARD ? 2 : 1;
  },

  // Guided first flight (GUIDED_FLIGHT). Gravity, flap push and Amos's hitbox
  // stay exactly as in the normal game.
  GUIDED: {
    SPEED_MULT: 0.75,        // gaps 1-3 at 75% of SCROLL_SPEED (120 px/s)...
    GAP_MULT: 1.4,           // ...and 140% of GAP_SIZE (266 px)
    MAX_SHIFT: 64,           // px, most a gap's centre moves from the last one (10% of the screen)
    GUIDED_GAPS: 3,          // clearing this many finishes the lesson
    EASE_UNTIL: 6,           // speed and gap ease back to normal over gaps 4-6;
                             //   noise, NEPA, coil smoke and gusts switch on after gap 6
    CLEAR_AIR_S: 2,          // empty room before the first pair comes on screen
    FIRST_DROP: 64,          // gap 1's centre sits this far below where Amos starts
    LEVEL_JITTER: 10,        // gap 2 is "almost level": within this many px of gap 1
    CLIMB_MIN: 36,           // gap 3 sits 36-64 px higher, to practise climbing
    ARC_S: 0.6,              // the first tap's short upward arc shows this long
    TEXT_Y: 150,             // where the instructions sit
    TEXT: {
      takeoff: 'Tap make Amos fly.',
      fall: 'Stop tapping make e come down.',
      gap1: '1 Bite! You don start.',
      gap2: 'Small taps. Give am space.',
      gap3: 'You sabi fly!',
      floor: 'Tap now!',      // the floor bounces him once before gap 1
    },
    TEXT_S: 2.2,             // each gap's line shows this long
    SKIP: 'Skip intro',
    REPLAY: 'How to fly',
    LABEL: 'Practice',       // shown during guided and practice flights; never ranked
  },
  LESSON_KEY: 'amoskito.lesson', // 'done', 'skipped' or 'learner' (took Small small instead) once the guided flight is over

  // Crash tips (CRASH_TIPS): until the player's best reaches 3, the game over
  // line is a tip matched to what killed Amos.
  TIPS_UNTIL_BEST: 3,
  TIPS: {
    floor: 'Tap a little earlier.',
    clothes: 'Wait small. Make Amos drop.',   // the upper clothes
    bedpost: 'Tap just before the gap.',      // lower obstacles
    coil: 'Tap just before the gap.',
    swat: 'Comot from the red strip before the clap.',
  },
  // After this many crashes in a row at the same gap of the opening (gaps
  // 1-3), the next round replays the guided opening with the guide line back.
  REPLAY_AFTER_CRASHES: 2,

  // Small small mode (SMALL_SMALL). Level 3 is the easiest; each level moves
  // every number a third of the way back to normal. Gravity, flap push and
  // max fall never change. The on/off rules (coil smoke, free knock) apply
  // from FROM_LEVEL up.
  LEARNER: {
    LEVELS: 3,
    EASY: {                  // level 3 (normal values in brackets)
      SCROLL_SPEED: 120,     // (160)
      GAP_SIZE: 266,         // (190)
      PAIR_SPACING: 260,     // (220)
      NEPA_MIN_BITES: 10,    // (NEPA_FIRST_MIN_BITES, 3): NEPA only after this many Bites in a round
      GUST_MULT: 0.5,        // (1) gusts at half strength
    },
    SMOKE_HARMLESS_FROM: 2,  // coil smoke harmless at levels 2 and 3
    FREE_KNOCK_FROM: 2,      // the first bump each round bounces Amos off at levels 2 and 3
                             // At every level: no noise or swat, and no speed-up after 20 Bites.
    OFFER_AFTER_ROUNDS: 3,   // offer it after the 3rd round...
    OFFER_UNDER_BEST: 3,     // ...if the best is still under 3
    ASK_AGAIN_SESSIONS: [2, 3], // after "I go manage", ask again in these sessions while best < 3
    DOWN_AT: 8,              // a round of 8+ Bites moves one level towards normal
    UP_UNDER: 2,             // three rounds in a row under 2 Bites...
    UP_AFTER: 3,             // ...move one level back up
    KNOCK_BLINK_S: 1.2,      // after the free knock Amos blinks and can't be hurt for this long
    KNOCK_TEXT: 'Shake body!',
    OFFER: 'This one dey hard? Make we do am small small.',
    YES: 'Yes, make am easy',
    NO: 'I go manage',
    GRADUATED: 'You don graduate! Oga don dey wait.',
    LABEL: 'Small small',
    LEVEL_TEXT: 'Level {n} of 3',      // under the label; 3 = easiest
    DOWN_TEXT: 'Well done! Next round go harder small.',
    UP_TEXT: 'No wahala. Next round go easier.',
  },
  LEARNER_KEY: 'amoskito.learner', // { level, rounds, under, offered, declinedAt, asked, graduated }

  // Game feel (GAME_FEEL): the lessons from Chrome Dino.
  FEEL: {
    RESTART_LOCK_MS: 750,    // Fly again ignores taps this long (the Dino's 750 ms; today 300/350)
    CORNER_INSET: 4,         // px cut off each obstacle box's corners, so a graze slips past
    SHIFT_SAFETY: 0.7,       // a gap's centre moves at most 70% of what Amos can climb or
                             //   fall in the open space before it (from spacing, speed, gravity)
    MAX_SAME_IN_ROW: 2,      // never more than 2 bedposts (or coils) in a row
    FIRST_PAIR_X: 520,       // a short empty stretch before the first pair (today 420)
    MILESTONE_EVERY: 10,     // a chime and a pulse on the score every 10 Bites...
    BIG_MILESTONES: [50, 100], // ...and a bigger one at these
    PULSE_S: 0.45,
    TILT_UP: -0.32,          // rad, nose up just after a flap...
    TILT_DOWN: 0.45,         // ...and nose down at full fall speed (visual only)
    TILT_RATE: 10,           // how quickly the tilt follows
    DAWN_AT: 100,            // the window sky lightens from midnight to dawn by this score
    WINDOW: { x: 70, y: 150, w: 115, h: 135 }, // box round the window glass in the room art (only its night-blue pixels turn to dawn)
    ROOSTER_TEXT: 'Morning don reach!',
  },

  // Dodge reward (DODGE_REWARD). Paid at the end of the full clap, if Amos is
  // alive; never for a debug swat (W key).
  DODGE_REWARD_BITES: 2,
  DODGE_REWARD_MAX: 2,       // paid dodges per round
  DODGE_MIN_GAPS: 3,         // gaps cleared between paid dodges
  DODGE_TEXT: 'Oga miss!',   // "+2 · Oga miss!"; later dodges show it without Bites
  DODGE_VOICE_TEXT: 'E no catch am!',
  POPUP_S: 1.4,              // short lines beside the score ("+2 · Oga miss!", "Shake body!")

  // ===================================================================
  // --- Phase 2.2: the Daily Room and Beat my round (README "Daily Room") ---
  // On since 21 December 2026. Set to false to turn it off; with it off the game plays exactly as before.
  DAILY_ROOM: true,
  // Seeded rooms change how the course is made (src/course.js). Links and the
  // Daily Room carry this, so a room is only ever flown by the rules it was
  // made with. Raise it whenever a change to the course would lay out a
  // seed differently.
  COURSE_VERSION: 1,         // CONFIG.courseVersion() makes it 2 with Phase 2.4's tricky obstacles on
  DAILY: {
    OPENING_GAPS: 3,         // the first three gaps are spacious for everyone...
    OPENING_GAP_MULT: 1.25,  // ...25% taller than GAP_SIZE (238 px)...
    OPENING_SHIFT: 48,       // ...each centre within 48 px of the last (the first, of Amos)
    // The result's emoji line: one 🦟 per 5 Bites up to 40, one per 10 above,
    // and never more than 12 emoji in all.
    STORY_EACH: 5,
    STORY_FEW: 40,
    STORY_EACH_MANY: 10,
    STORY_MAX: 12,
    RETRY_S: 15,             // a result that failed to upload is retried this often
    HEARTBEAT_S: 1,          // a tab flying the official round says so this often...
    ALIVE_S: 90,             // ...so another tab opened meanwhile doesn't call it abandoned
                             //   (hidden tabs may only beat once a minute)
    // The slim card on the title screen, and the same row in the Rooms sheet:
    // a name, and a short status on the right.
    CARD: 'Today’s room #{n}',
    CARD_NO_ROOM: 'Today’s room',
    CARD_TRY: '1 try',
    CARD_BUSY: 'Flying…',
    CARD_LEFT: 'No score',   // left mid-flight
    CARD_OFF: 'Offline',
    CARD_UPDATE: 'New rules today',
    CARD_RELOAD: 'Reload',
    TILE_FLYING: 'Room #{n} · flying in another tab',
    TILE_OFF: 'Today’s room is offline. Try again soon.',
    NEXT: 'Next room in {t}',
    COMMIT_TITLE: 'Daily Room #{n}',
    COMMIT_TEXT: 'Same room for everybody today.',
    COMMIT_WARN: 'One try only. If you leave or reload, e don go.',
    START: 'Start official flight',
    NOT_NOW: 'Not now',
    LABEL: 'Official · Room #{n}',
    PRACTICE_LABEL: 'Practice · Room #{n}',
    PRACTISE: 'Practise',
    PRACTISE_NOTE: 'You fit practise now. E no dey count.', // under the result card's small buttons
    TOTAL_FROM: 10,          // the result says "#2 of 14 today" from this many players; "#2 today" before
    NORMAL: 'Back to the normal game',
    SHARE: 'Share today’s result',
    BOARD: 'Today’s board',
    OTHER_TAB: 'Your try don start for another tab. This one na practice.',
    POSTING: 'Posting your result…',
    RETRYING: 'No connection. Your result is saved; we go post am when you’re back online.',
    NOT_POSTED: 'Your result could not be posted.',
    LEARNER_NOTE: 'Small small: not on the Today board.',
    DEBUG_NOTE: 'Debug keys used: this result doesn’t count.',
  },
  DAILY_KEY: 'amoskito.daily',        // today's try: { day, room, state, token, nonce, score, ... }
  DAILY_DAYS_KEY: 'amoskito.dailyDays', // Lagos dates the player flew the Daily Room (attendance stamps)
  PLAY_KEY: 'amoskito.playKey',       // anonymous gameplay key: one Daily try per day per key
  // Beat my round: after a normal round, a link that replays the same room.
  BEAT: {
    BUTTON: 'Challenge a friend with this room',
    SHARE: 'I got {score} in this room for Amos Kito. Fly the exact same room and beat me if you fit!',
    BANNER: '{name} dey challenge you: beat {score} in the same room',
    LABEL: 'Challenge',
    WON: 'You beat {name} by {d}!',
    LOST: '{name} still dey lead by {d}!',
    TIE: 'Level with {name}!',
    FRIEND: 'Your friend',
    OLD: 'That challenge was made with an older version of the game. Here’s a fresh room.',
  },

  // ===================================================================
  // --- Phase 2.3: progress (README "Cosmetics" and "Weekly missions") ---
  // Each off by default. With both off the game plays exactly as before.
  COSMETICS: true,          // on since 21 December 2026. Total Bites, outfits, the wardrobe, the server copy and recovery code
  MISSIONS: true,           // on since 21 December 2026. Three weekly missions (their bonus Bites go to the same total)
  PROGRESS_KEY: 'amoskito.progress', // the versioned save (src/progress.js)
  // Outfits. Each is drawn exactly like the graduation cap: a small image
  // whose top-left sits at (x, y) in one mosquito_fly.png frame (128 x 109,
  // the same on all four frames; Amos's eye centre is at 86.5, 47), and a
  // second image for the dazed still (mosquito_dazed.webp, 480 x 238), both
  // at the base image's pixel scale. The golden wings are the exception:
  // they swap Amos's own sprites for gold copies with the same layout
  // (sprite: the asset key in src/sprites.js). Outfits never change any hitbox.
  // unlock: { bites } total Bites, { days } days played, { grad } graduating from Small small.
  OUTFIT_SLOTS: ['wings', 'body', 'neck', 'face', 'head'], // drawing order: a hat always sits on top
  OUTFITS: {
    gradcap: { name: 'Graduation cap', slot: 'head', unlock: { grad: true }, line: 'You don graduate!',
      fly: { file: 'assets/images/cap_graduation.webp', x: 60, y: 20, w: 54, h: 26 },
      dazed: { file: 'assets/images/cap_graduation_dazed.webp', x: 204, y: -6, w: 127, h: 218 } },
    facecap: { name: 'Face cap', slot: 'head', unlock: { bites: 25 }, line: 'Mosquito don become chairman!',
      fly: { file: 'assets/images/face_cap.webp', x: 66, y: 23, w: 35, h: 21 },
      dazed: { file: 'assets/images/face_cap_dazed.webp', x: 228, y: 46, w: 103, h: 130 } },
    kit: { name: 'Green-and-white kit', slot: 'body', unlock: { bites: 100 }, line: 'Super Mosquito!',
      fly: { file: 'assets/images/kit_green.webp', x: 54, y: 42, w: 27, h: 22 },
      dazed: { file: 'assets/images/kit_green_dazed.webp', x: 193, y: 104, w: 85, h: 53 } },
    fila: { name: 'Aso-oke fila', slot: 'head', unlock: { bites: 250 }, line: 'Owambe ready!',
      fly: { file: 'assets/images/fila.webp', x: 72, y: 21, w: 29, h: 25 },
      dazed: { file: 'assets/images/fila_dazed.webp', x: 251, y: 19, w: 119, h: 107 } },
    shades: { name: 'Dark shades', slot: 'face', unlock: { bites: 500 }, line: 'Cool mosquito.',
      fly: { file: 'assets/images/shades.webp', x: 64, y: 36, w: 35, h: 19 },
      dazed: { file: 'assets/images/shades_dazed.webp', x: 287, y: 95, w: 135, h: 84 } },
    chain: { name: 'Gold chain', slot: 'neck', unlock: { bites: 1000 }, line: 'Big man things.',
      fly: { file: 'assets/images/gold_chain.webp', x: 61, y: 44, w: 21, h: 32 },
      dazed: { file: 'assets/images/gold_chain_dazed.webp', x: 238, y: 97, w: 68, h: 97 } },
    crown: { name: 'Crown', slot: 'head', unlock: { bites: 5000 }, line: 'Oba of mosquitoes!',
      fly: { file: 'assets/images/crown.webp', x: 72, y: 22, w: 29, h: 23 },
      dazed: { file: 'assets/images/crown_dazed.webp', x: 218, y: 14, w: 117, h: 126 } },
    bandana: { name: 'Ankara bandana', slot: 'head', unlock: { days: 7 }, line: 'Seven days of bites!',
      fly: { file: 'assets/images/bandana_ankara.webp', x: 62, y: 28, w: 40, h: 22 },
      dazed: { file: 'assets/images/bandana_ankara_dazed.webp', x: 220, y: 38, w: 160, h: 124 } },
    headphones: { name: 'Headphones', slot: 'head', unlock: { days: 30 }, line: 'Thirty days. Amos dey vibe.',
      fly: { file: 'assets/images/headphones.webp', x: 67, y: 28, w: 23, h: 26 },
      dazed: { file: 'assets/images/headphones_dazed.webp', x: 236, y: 38, w: 80, h: 96 } },
    wings: { name: 'Golden wings', slot: 'wings', unlock: { days: 100 }, line: 'A hundred days! Golden wings.',
      fly: { sprite: 'mosquito_gold' },        // mosquito_fly_gold.png, the same layout as mosquito_fly.png
      dazed: { sprite: 'mosquito_dazed_gold' } }, // mosquito_dazed_gold.webp, the same size as mosquito_dazed.webp
  },
  WARDROBE: {
    TITLE: 'Amos wardrobe',
    BUTTON: 'Wardrobe',
    NONE: 'None',
    SLOTS: { head: 'Head', face: 'Face', neck: 'Neck', body: 'Body', wings: 'Wings' },
    TO_NEXT: '{n} Bites to the {item}',
    DAYS_TO_NEXT: '{n} more {days} to the {item}',
    UNLOCKED: 'New outfit: {item}!',
    WEAR: 'Wear now',
    WEARING: 'Wearing it',
    LOST: 'Your outfits live in this browser. Clearing its data loses them.',
    SAVE_NAME: 'Put a name on the leaderboard and we keep a copy, with a recovery code for a new phone.',
    CODE: 'Recovery code',
    CODE_HELP: 'Write it down. Type it on a new phone to get your name and outfits back.',
    RESTORE: 'Got a code from another phone?',
  },
  // Weekly missions (MISSIONS). New ones every Monday at midnight, Lagos time:
  // one easy, one medium, one hard, picked from these pools by the week
  // number. None ever asks the player to wake Oga.
  MISSION_REWARD: { easy: 25, medium: 50, hard: 100 },
  MISSION_POOL: {
    easy: [
      { id: 'daily_3', text: 'Play the Daily Room on 3 days', goal: 3, daily: true },
      { id: 'score_10', text: 'Score 10 Bites in one round', goal: 10 },
      { id: 'nepa_1', text: 'Survive one NEPA event', goal: 1 },
      { id: 'clothes_30', text: 'Pass 30 clothes lines this week', goal: 30 },
    ],
    medium: [
      { id: 'score_20', text: 'Score 20 Bites in one round', goal: 20 },
      { id: 'beat_week_2', text: 'Beat your weekly best twice', goal: 2 },
      { id: 'nepa_2', text: 'Survive NEPA twice in one round', goal: 2 },
      { id: 'days_5', text: 'Play on 5 days this week', goal: 5 },
    ],
    hard: [
      { id: 'quiet_15', text: 'Quiet mosquito: score 15 without waking Oga', goal: 15 },
      { id: 'score_35', text: 'Score 35 Bites in one round', goal: 35 },
      { id: 'daily_15', text: 'Score 15 in the Daily Room', goal: 15, daily: true },
      { id: 'top_10', text: 'Finish in the top 10 of the Today board once', goal: 1, daily: true },
    ],
  },
  // Small small players see one mission of their own instead.
  MISSION_LEARNER: { id: 'learner_level', text: 'Reach the next Small small level', goal: 1, tier: 'medium' },
  MISSIONS_SEEN_KEY: 'amoskito.missionsSeen', // what the Missions button's red dot last cleared
  MISSIONS_TEXT: {
    TITLE: 'This week’s missions',
    BUTTON: 'Missions',
    DONE: 'Mission done: {text} · +{n} Bites',
    STAMP: 'Finish any two for this week’s stamp. All three put a gold frame on your share poster.',
    RESETS: 'New missions Monday, 12am Lagos time',
    TIERS: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  },

  // ===================================================================
  // --- Phase 2.4: tricky obstacles after 20 Bites (README "Tricky obstacles") ---
  // Each obstacle has its own switch. With all five off the game plays
  // exactly as before. Never in Small small or a guided flight.
  TRICKY_LINE: true,        // the swaying clothes line, from 20 Bites
  TRICKY_NET: true,         // the mosquito net with a hole, from 25
  TRICKY_BAT: true,         // the electric mosquito bat, from 30
  TRICKY_GECKO: true,       // the wall gecko (agama), from 40
  TRICKY_SPRAY: true,       // Oga's insecticide spray, from 50 (not deadly: Amos gets dizzy)
  trickyOn() {
    return !!(this.TRICKY_LINE || this.TRICKY_NET || this.TRICKY_BAT || this.TRICKY_GECKO || this.TRICKY_SPRAY);
  },
  // Seeded rooms (Daily Room, Beat my round) carry the course version: tricky
  // obstacles lay a seed out differently, so they make it 2. Keep in step
  // with DAILY.COURSE in worker/index.js.
  courseVersion() {
    return this.trickyOn() ? 2 : this.COURSE_VERSION;
  },
  TRICKY: {
    FROM: { line: 20, net: 25, bat: 30, gecko: 40, spray: 50 }, // Bites (gaps cleared, in a seeded room)
    ORDER: ['line', 'net', 'bat', 'gecko', 'spray'], // a round meets them in this order, then mixed
    COOLDOWN: 3,             // ordinary pairs after each tricky one: never two in a row, at most one in four
    CHANCE: 0.4,             // after that, each pair's chance of being tricky (from the room's own stream)
    MIN_GAP: 170,            // px: no tricky pair has a smaller gap
    HOLD_BITES: 20,          // while a round's first pair of each kind is on its way, speed and gaps stay at this level
    SPEED_EASE: 30,          // px/s per second: the scroll speed eases to each new value
    WARN_S: 1.2,             // every timed hazard warns at least this long, on screen, before it can hurt
    LINE: {
      DRIFT: 30,             // px the gap drifts up or down...
      SETTLE_S: 0.6,         // ...and back, settling this long before Amos reaches it
    },
    NET: {
      W: 68,                 // px wide, on the 70 px column
      EDGE: 22.5,            // px each torn edge reaches into the gap (visual only)
      INSET_X: 4,            // px off each side of the hitbox
    },
    BAT: {
      PIVOT_DX: 4,           // pivot just outside the gap: 4 px right of the column...
      PIVOT_DY: -20,         // ...and 20 px above the gap's top
      REST_DEG: -95,         // resting: pointing up, clear of the flight path
      DOWN_DEG: 45,          // the sweep's lowest point: the bottom 80+ px of the gap stay clear (Amos plus a flap)
      WARN_S: 1.3,           // crackle and flicker
      SWEEP_S: 0.35,         // each way
      REST_S: 1.6,           // the clear window between sweeps (plus the warning)
      FLICKER_HZ: 12,
      JITTER_S: 0.15,        // the lowest point lands within this of Amos passing the pivot
      NEXT_RISE: 10,         // px: the next gap's centre is at most this much higher (he may have to stay low past the racket)
      HEAD: { cx: 114.5, cy: -1, rx: 31, ry: 25 }, // racket head hitbox (an ellipse, inset), from the pivot
    },
    GECKO: {
      EDGE_DX: 5,            // the bottom obstacle's left face (the bedpost's ball), from the column
      FEET_X: 37,            // where its feet are in the (half-size) image
      DY: 3,                 // head this far below the gap's bottom
      MOUTH: { x: 13.5, y: 3 }, // in the half-size image
      NOD_S: 0.3,            // rest, raised, rest, raised: 1.2 s of warning
      EXTEND_S: 0.12,
      HOLD_S: 0.25,
      RETRACT_S: 0.35,       // the tongue pulls back from the top down
      REST_S: 1.6,           // the clear window before it can strike again
      CLEAR: [0.35, 0.6],    // as Amos reaches the tongue, this share of the gap's top is already clear
      TONGUE_W: 4,
      TONGUE: '#F06E8C',
      OUTLINE: '#1E0A0A',
      TIP_R: 4,
      VOICE: 'agamaEyesOnYou', // or 'agamaEyesOnYouShort'
    },
    SPRAY: {
      RISE_S: 1.3,           // the hand rises into view with a hiss...
      GROW_S: 0.4,           // ...then the cloud puffs out and grows...
      DRIFT_S: 3,            // ...drifts with the room and up...
      UP_PX_S: 8,
      FADE_S: 0.5,           // ...and fades
      NOZZLE: { x: 20, y: 39 }, // the nozzle's top, in the half-size image
      BELOW: 20,             // nozzle this far below the lower of the two gaps' bottoms
      MAX_SHIFT: 40,         // the spray's pair keeps its gap centre within this of the last one
      CLOUD: { rx: 0.4, ry: 0.34 }, // cloud hitbox: an ellipse, a share of the drawn cloud
      DIZZY_S: 2,
      DIZZY_FLAP: 0.5,       // flaps at half strength
    },
    CARDS: {                 // first meeting, once ever
      net: ['New wahala: torn net.', 'Pass for the hole.'],
      bat: ['New wahala: mosquito bat.', 'Wait make e pass.'],
      gecko: ['New wahala: agama.', 'When e nod, comot.'],
      spray: ['New wahala: insecticide.', 'No fly inside the cloud.'],
    },
    CARD_S: 3,
    HEADLINES: { bat: 'E shock you abi?', gecko: 'Agama eyes on you' },
    VOICES: { bat: 'eShockYouAbi', spray: 'whoSprayThisOne' }, // the gecko's is GECKO.VOICE
  },
  WAHALA_KEY: 'amoskito.wahala',     // tricky obstacles already met (their first-meeting cards)

  // ===================================================================
  // --- Phase 2.5: the first new room, the Face-me-I-face-you corridor (README "Phase 2.5") ---
  // A "Soon" row in the Rooms sheet, to count how many players want it.
  CORRIDOR_TEASER: true,
  CORRIDOR_TILE: {
    TITLE: 'Face-me-I-face-you',
    SOON: 'Soon',
    TAP: 'Landlord never open gate. Soon!',
    IMAGE: 'assets/rooms/corridor/tile_corridor.webp',
    SHOWN_KEY: 'amoskito.teaserShown', // the session number room_teaser_shown was last sent in
  },
  // The room itself (src/corridor.js). Off until it launches: its row says "Soon".
  // With it on, the same row opens the room once a player has 250 total Bites.
  // (Phase 3, Release 1 switched it on and lowered the total from 1,000.)
  ROOM_CORRIDOR: true,
  CORRIDOR: {
    UNLOCK_BITES: 250,       // total Bites (COSMETICS' total) that open the gate
    RANKED: false,           // unranked at launch: no board, no best; its Bites still count for outfits
    ROOM_KEY: 'amoskito.room', // the room the player picked: 'corridor', or none for the bedroom
    LABEL: 'Corridor · unranked',
    // Its row in the Rooms sheet, once the room is on.
    TILE_LOCKED: '{have} of {need} Bites to open',
    TILE_LOCKED_TAP: 'Fly {left} more {bites} and the gate go open.',
    TILE_OPEN: 'Tap to enter · unranked',
    TILE_IN: 'You dey the corridor',
    TILE_IN_SUB: 'Tap to go back to your room',
    TILE_LOADING: 'Opening the gate…',
    // The neighbour on his mat (240x102, aligned asleep and awake), like the sleeper.
    NEIGHBOUR: { x: 118, bottom: 620, w: 240, h: 102 },
    // Obstacles (all art 2x, drawn at half size). Hitboxes in sprites.js.
    TOP: 'obstacle_wrappers',
    BOTTOMS: ['obstacle_buckets', 'obstacle_stove'],
    // The signature event, "Landlord don come!", on its own timer.
    LANDLORD: {
      FIRST_S: [14, 20],     // seconds of play before the first one is due (24-34 until Phase 3)...
      EVERY_S: [40, 55],     // ...and after each one ends, before the next
      MAX_SPEED: 180,        // px/s: the scroll eases down to this, and holds there, through the event
      EASE: 60,              // px/s², how fast the speed eases down to it
      VOICE_AT_S: 0.72,      // three knocks (the third dies away by 0.7 s), then the voice line and banner...
      KNOCK_S: 2.3,          // ...and once the 1.4 s line is over, the doors start coming
      BANNER_S: 1.8,         // each banner; gone before the first door reaches Amos
      BANNER_Y: 150,         // above the doors' tops (y 224), clear of Amos's way over them
      BANNER: 'Landlord don come!',
      DONE: 'Landlord don go!',
      BONUS: 3,              // Bites for clearing the last door
      DOORS: 5,
      DOOR_GAP: 200,         // px between one door's left edge and the next
      DOOR: { y: 224, w: 170, h: 416 }, // drawn size and top (the bottom touches the floor)
      // The open door panel, in image px (340x832): its four corners. Only this ever kills.
      PANEL: [[17, 40], [155, 61], [155, 485], [17, 828]],
      PANEL_INSET: 3,        // px in from each side of the panel
      MID_S: 0.08,           // the half-shut frame, between open and shut
      SHUT_BY_S: 0.8,        // every early door is fully shut this long before Amos reaches it...
      SLAM_LEAD_S: [0.1, 0.35], // ...plus a little more, at random
      LATE: [1, 2],          // one or two doors stay open (never the first, never two in a row)
      LATE_SLAM_PX: 6,       // a late door slams once Amos is this far past its panel
      RATTLE_PX: 1.5,        // a late door shakes from the moment it shows
      CREAK_EVERY_S: 0.55,
      SLAM_SHAKE_PX: 2,      // a tiny shake on each slam
      SLAM_SHAKE_S: 0.12,
      HINT: 'Door open? Fly pass on top!',
      HINT_S: 2.6,
      HINT_Y: 112,
      HINT_KEY: 'amoskito.doorHint', // set once the hint has shown
    },
  },

  // ===================================================================
  // --- Phase 2.6: the mood question, Chill mode and the daily reminder (README "Phase 2.6") ---

  // "How was that round?" on the game over card (src/mood.js).
  MOOD_QUESTION: true,
  MOOD: {
    SHARE: 0.3,              // of the players it could ask, about this share are asked...
    EVERY_DAYS: 7,           // ...and nobody is drawn again within a week
    MIN_ROUNDS: 3,           // rounds played on this phone before it may ask
    WAIT_S: 3,               // the card must sit untouched this long: never in the middle of retries
    TEXT: 'How was that round?',
    ANSWERS: [['relaxing', 'Relaxing'], ['funny', 'Funny'], ['exciting', 'Exciting'], ['frustrating', 'Frustrating']],
    SKIP: 'Skip',
    THANKS: 'Thank you! Amos don hear.',
    KEY: 'amoskito.mood',    // when it may next ask (ms)
  },

  // Chill mode: Small small's easiest settings for anyone, for as long as they
  // like. No boards, no levels; Bites still count for outfits.
  CHILL_MODE: true,
  CHILL: {
    QUIET: 0.5,              // the buzz and the room's sounds at this share of their volume
    LABEL: 'Chill',
    SUB: 'No score, no wahala',
    TOAST_ON: 'Chill mode: slow, quiet, no leaderboard.',
    TOAST_OFF: 'Back to the normal game.',
    KEY: 'amoskito.chill',   // '1' while it's on
  },

  // The daily reminder (src/reminders.js, sw.js, worker/reminders.js): opt-in,
  // from the home screen app only. Turning this off hides the button; to stop
  // the sending too, take its cron out of wrangler.jsonc.
  DAILY_REMINDERS: true,
  REMINDERS: {
    OFFER: 'Remind me every evening, 8 PM',
    TURN_OFF: 'Daily reminder is on. Turn off',
    TOAST_ON: 'Done! We go call you by 8 PM if you never fly.',
    TOAST_OFF: 'No more reminders.',
    DENIED: 'Your phone dey block notifications for Amos Kito. Allow am for settings.',
    ERROR: 'E no work this time. Try again.',
    KEY: 'amoskito.reminder', // this phone's push address, while it's on
  },

  // The Rooms sheet (title screen).
  ROOMS: {
    TITLE: 'Rooms',
    BEDROOM: 'Bedroom',
    BEDROOM_SUB: 'The normal game',
    HERE: 'You dey here',
  },

  // --- Phase 3, Release 1 (README "Phase 3") ---
  // Each switch works alone, and none of them changes how a round plays.

  // The swat explains itself: "Stop tapping!" on the player's first real swat
  // (once ever), and on every swat stripes in the red band and a faint outline
  // of Amos at the height where it locked. Drawing only.
  SWAT_TEACH: true,
  TEACH: {
    TEXT: 'Stop tapping!',
    SIZE: 24,
    COLOR: '#ffe08a',
    X: 238,                  // centre of the words: right of Amos, who stays at x 96
    TOP: 150,                // never above this (the score, popups and hints are up there)...
    BOTTOM: 612,             // ...nor below this
    PAD: 5,                  // px kept clear round the words
    STRIPE_PX: 7,            // width of a stripe...
    STRIPE_EVERY: 20,        // ...and from one stripe to the next
    STRIPE_ALPHA: 0.2,
    GHOST_ALPHA: 0.55,       // the outline of Amos at the locked height
    KEY: 'amoskito.swatTaught', // '1' once "Stop tapping!" has shown
  },

  // A swat death shows what happened: a small picture and one line, in the
  // game over card's crash-line space.
  SWAT_RECAP: true,
  RECAP: {
    RETURNED: 'You comot, come go back!',  // left the band, then came back into it
    TAPPED: 'You still dey tap.',          // tapped during the warning
    STILL: 'Move before e clap.',
    W: 168,                  // the picture, px
    H: 62,
    VIEW: 130,               // px of the room's height it shows, round the band
  },

  // One to three Bites short of the best (or the friend's score): say so.
  SO_CLOSE: true,
  CLOSE: {
    WITHIN: 3,
    BEHIND: '{n} {bites} to tie. {m} to beat {target}.',
    TIED: 'One more Bite to beat {target}.',
  },

  // Quicker retries from a session's second crash on: a shorter daze, and Fly
  // again listens sooner. Everything else on the card keeps the full guard.
  QUICK_RETRY: true,
  RETRY: {
    MODES: ['classic', 'corridor', 'practice'], // the guided opening's replay is 'practice'; Daily practice isn't here
    FROM_CRASH: 2,           // the session's first crash keeps today's timing
    DAZED_S: 0.2,            // (DEATH_DAZED_S, 0.5)
    LOCK_MS: 350,            // Fly again (FEEL.RESTART_LOCK_MS, 750)
  },

  // --- Phase 3, Release 2: "Wake Oga", the buzz drill (src/drill.js). Off until it's tested ---
  BUZZ_DRILL: false,
  DRILL: {
    ROW: 'Wake Oga',
    ROW_SUB: 'Practice, no score',
    LABEL: 'Wake Oga · practice',
    SPEED: 160,
    GAPS: 6,
    GAP: 190,                // every gap but the ear's
    EAR_PAIR: 4,             // the gap with the ear in it...
    EAR_GAP: 220,            // ...and its height
    CENTRES: [300, 270, 320, 330, 330, 300], // the middle of gaps 1-6; 5 is level with 4
    BOTTOMS: ['bedpost', 'coil', 'bedpost', 'bedpost', 'bedpost', 'coil'],
    SEED: 0x0ca11ed,         // the ordinary gaps after gap 6: the same every time too
    EAR_UP: 58,              // px from gap 4's middle up to the ear's centre
    EAR_R: 18,               // px: touched when Amos's body centre passes this close
    AFTER_EAR: 320,          // px from the ear to the middle of the next gap
    HINT: 'Fly through the white ear',
    HINT_Y: 112,
    SLAP_S: 1.3,             // Oga's slap, before "Oga don tire"
    SLAP_TEXT: 'Na myself I slap?!',
    TIRED_TEXT: 'Oga don tire!',
    TIRED_S: 8,              // flaps make no noise for this long...
    TIRED_WARN_S: 3,         // ...and the stars blink for the last of it
    BLINK_HZ: 2.5,
    // FINAL ART GOES HERE: 480x228 pictures lined up with sleeper_awake.webp.
    // With null, the awake sleeper with a star on his cheek stands in.
    ART: { SLAP: null, TIRED: null },
    CHEEK: { x: 304, y: 540 }, // the stand-in star
    // FINAL VOICE GOES HERE: names in AUDIO_FILES.
    VOICES: { SLAP: 'naMyselfISlap', TIRED: 'ogaDonTire' },
    DONE_KEY: 'amoskito.drillDone', // '1' once the player has made Oga slap himself
    CARD: {
      dodged: ['Na myself I slap?!', 'You sabi! Oga don tire.'],
      skipped: ['Oga still dey sleep', 'Fly through the white ear to wake am.'],
    },
    BACK: 'Back to the normal game',
  },

  // --- Storage ---
  BEST_KEY: 'amoskito.best',
  VETERAN_KEY: 'amoskito.scored5',  // set once a round reaches SHOW_DAILY_BITES
  FAN_HINT_KEY: 'amoskito.fanHint', // set once the fan hint has shown
  NOISE_HINT_KEY: 'amoskito.noiseHint', // set once the "Easy!" hint has shown
  MUTE_KEY: 'amoskito.muted',
  ROUNDS_KEY: 'amoskito.rounds',   // rounds played on this phone (any mode)
  CAP_KEY: 'amoskito.cap',         // '1' once the graduation cap is unlocked
};

// Testing only: with localStorage "amoskito.testHook" set to "1", the JSON in
// "amoskito.testFlags" overrides these settings (e.g. {"DODGE_REWARD": true}),
// and main.js puts the game on window. Real players never set these.
try {
  if (localStorage.getItem('amoskito.testHook') === '1') {
    Object.assign(CONFIG, JSON.parse(localStorage.getItem('amoskito.testFlags') || '{}'));
  }
} catch (e) {
  // no storage: no overrides
}
