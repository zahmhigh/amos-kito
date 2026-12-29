// Sound: Web Audio, started on the first tap, with a remembered mute toggle.
//
// Effects (buzz, snoring, generator, fan, switch click, bulb buzz, power cut,
// crash thud, swat whoosh and clap) are synthesised in code, so there are no licences to worry about.
// The buzz can also come from a recording: set AUDIO_FILES.buzzLoop.
// Any one-shot can be replaced by a recording: put the file in assets/audio/
// and set its path in CONFIG.AUDIO_FILES. Voice lines ("Up NEPA!",
// "NEPA Took Light!", "You no see road?!") only play once a file is set; the
// game shows them as text either way, so it stays clear with sound off.

import { CONFIG } from './config.js';

function loadMuted() {
  try {
    return localStorage.getItem(CONFIG.MUTE_KEY) === '1';
  } catch (e) {
    return false;
  }
}

function saveMuted(v) {
  try {
    localStorage.setItem(CONFIG.MUTE_KEY, v ? '1' : '0');
  } catch (e) {
    // Storage blocked: the setting lasts for this session only.
  }
}

class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = loadMuted();
    this.hidden = false;   // tab hidden
    this.paused = false;   // game paused
    this.buffers = {};     // recorded one-shots, by key
    this.voices = new Set(); // recorded clips currently playing
    this.rooms = new Set();  // rooms whose own sounds are wanted (CONFIG.ROOM_AUDIO)
    this.wanted = new Set(); // files fetched, or being fetched
    this.noiseBuf = null;
    this.loops = null;
    this.fanOn = false;
  }

  // Must be called from a user gesture (tap, click, key).
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : CONFIG.MASTER_VOLUME;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = this.makeNoise(2);
      this.buildLoops();
      this.loadFiles();
    }
    this.apply();
  }

  // ---- Mute / pause ----

  toggleMute() {
    this.muted = !this.muted;
    saveMuted(this.muted);
    if (this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : CONFIG.MASTER_VOLUME, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  setHidden(h) { this.hidden = h; this.apply(); }
  pauseAll() { this.paused = true; this.apply(); }
  resumeAll() { this.paused = false; this.apply(); }

  apply() {
    if (!this.ctx) return;
    const stop = this.hidden || this.paused;
    if (stop && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    if (!stop && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  // ---- Building blocks ----

  makeNoise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  noiseSource(loop = true) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = loop;
    return s;
  }

  osc(type, freq) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    return o;
  }

  filter(type, freq, q = 1) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  gain(v = 0) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  // Continuous sounds. All start silent; update() sets their levels.
  buildLoops() {
    const c = this.ctx;
    const L = {};

    // Mosquito buzz. A real mosquito's whine is its wingbeat (~400-700 Hz) with
    // a stack of strong harmonics, wobbling in pitch as it flies. Two slightly
    // detuned "wings" with that harmonic shape, a breath of wing noise, a slow
    // pitch drift and a fast small vibrato. The shrill top end that makes real
    // buzzing so irritating is filtered off.
    this.wingWave = this.makeWingWave();
    L.buzzA = this.osc('sine', CONFIG.BUZZ_HZ);
    L.buzzB = this.osc('sine', CONFIG.BUZZ_HZ * 1.006);
    L.buzzA.setPeriodicWave(this.wingWave);
    L.buzzB.setPeriodicWave(this.wingWave);
    L.buzzSynth = this.gain(1);              // muted if a recorded buzz loads
    const wingAir = this.noiseSource();
    const wingAirF = this.filter('bandpass', CONFIG.BUZZ_HZ * 2, 4);
    const wingAirG = this.gain(0.6);
    L.buzzA.connect(L.buzzSynth);
    L.buzzB.connect(L.buzzSynth);
    wingAir.connect(wingAirF).connect(wingAirG).connect(L.buzzSynth);

    // Pitch controls, in cents, shared by every buzz source: flap "zips",
    // fly-by Doppler swoops, drift and vibrato all add together.
    L.buzzPitch = c.createConstantSource();  // flaps
    L.buzzPitch.offset.value = 0;
    L.buzzSwoop = c.createConstantSource();  // fly-bys
    L.buzzSwoop.offset.value = 0;
    const drift = this.osc('sine', 0.23);
    const driftG = this.gain(35);
    const vib = this.osc('sine', 6.3);
    const vibG = this.gain(14);
    drift.connect(driftG);
    vib.connect(vibG);
    L.buzzPitchInputs = [L.buzzPitch, L.buzzSwoop, driftG, vibG];
    for (const o of [L.buzzA, L.buzzB]) {
      for (const p of L.buzzPitchInputs) p.connect(o.detune);
    }

    const tone = this.filter('lowpass', CONFIG.BUZZ_LOWPASS_HZ, 0.5);
    const body = this.filter('peaking', CONFIG.BUZZ_HZ * 2, 1.2);
    body.gain.value = 4;                     // nasal "eee" body, not a shrill top
    L.buzzIn = tone;                         // a recorded loop joins here
    L.buzzSynth.connect(tone);
    L.buzzFlap = this.gain(1);               // brief swell on each flap
    L.buzzFlyby = this.gain(1);              // occasional "neee-yowww"
    L.buzz = this.gain(0);                   // on/off and overall level
    let out = tone.connect(body).connect(L.buzzFlap).connect(L.buzzFlyby).connect(L.buzz);
    if (c.createStereoPanner) {
      // Drifts a little left and right on headphones, like a real one circling.
      L.buzzPan = c.createStereoPanner();
      const panLfo = this.osc('sine', 0.17);
      const panG = this.gain(0.3);
      panLfo.connect(panG).connect(L.buzzPan.pan);
      panLfo.start();
      out = out.connect(L.buzzPan);
    }
    out.connect(this.master);
    this.nextFlyby = 0;

    // The room's own sounds below go through here, to be lowered together.
    L.room = this.gain(1);
    L.room.connect(this.master);

    // Snoring: low-passed noise plus a low growl, swelling with each breath.
    const snoreN = this.noiseSource();
    const snoreF = this.filter('lowpass', 420, 4);
    const growl = this.osc('sawtooth', 62);
    const growlF = this.filter('lowpass', 260, 2);
    const growlG = this.gain(0.5);
    L.snore = this.gain(0);
    snoreN.connect(snoreF).connect(L.snore);
    growl.connect(growlF).connect(growlG).connect(L.snore);
    L.snore.connect(L.room);

    // Neighbour's generator, far away: low hum with a slow wobble.
    const genA = this.osc('sawtooth', 49);
    const genB = this.osc('square', 98);
    const genF = this.filter('lowpass', 170, 1);
    const genLfo = this.osc('sine', 0.35);
    const genLfoG = this.gain(1.5);
    genLfo.connect(genLfoG);
    genLfoG.connect(genA.frequency);
    genLfoG.connect(genB.frequency);
    const genBG = this.gain(0.4);
    L.gen = this.gain(0);
    genA.connect(genF);
    genB.connect(genBG).connect(genF);
    genF.connect(L.gen).connect(L.room);

    // Standing fan: airy noise plus a motor hum whose pitch spins up and down.
    const fanN = this.noiseSource();
    const fanF = this.filter('bandpass', 380, 0.6);
    L.motor = this.osc('triangle', 30);
    const motorG = this.gain(0.35);
    L.fan = this.gain(0);
    fanN.connect(fanF).connect(L.fan);
    L.motor.connect(motorG).connect(L.fan);
    L.fan.connect(L.room);

    const t = c.currentTime;
    for (const s of [L.buzzA, L.buzzB, wingAir, L.buzzPitch, L.buzzSwoop, drift, vib,
      snoreN, growl, genA, genB, genLfo, fanN, L.motor]) s.start(t);
    this.loops = L;
  }

  // Mosquito wing tone: strong low harmonics tapering off, like recordings of
  // a real one (the fundamental is the wingbeat, the 2nd-4th give the whine).
  makeWingWave() {
    const amps = [0, 1, 0.8, 0.55, 0.42, 0.26, 0.17, 0.1, 0.06, 0.035, 0.02];
    const real = new Float32Array(amps.length);
    const imag = Float32Array.from(amps);
    return this.ctx.createPeriodicWave(real, imag);
  }

  // A recorded buzz (CONFIG.AUDIO_FILES.buzzLoop) replaces the synth wing tone
  // but keeps the same flap zips, fly-bys, filtering and volume.
  useBuzzLoop(buf) {
    const L = this.loops;
    if (!L || L.buzzRec) return;
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    if (s.detune) {
      for (const p of L.buzzPitchInputs) p.connect(s.detune);
    }
    s.connect(L.buzzIn);
    s.start();
    L.buzzSynth.gain.value = 0;
    L.buzzRec = s;
  }

  // Every few seconds of flying, Amos swoops past your ear: louder and higher
  // as he comes in, then a Doppler drop as he passes. Comic, and it breaks up
  // the drone so it never becomes a steady whine.
  flyby(t) {
    const L = this.loops;
    const d = CONFIG.BUZZ_FLYBY_S;
    const g = L.buzzFlyby.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(CONFIG.BUZZ_FLYBY_SWELL, t, d * 0.2);
    g.setTargetAtTime(1, t + d * 0.5, d * 0.2);
    const p = L.buzzSwoop.offset;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(45, t, d * 0.2);
    p.setTargetAtTime(-70, t + d * 0.45, d * 0.08);
    p.setTargetAtTime(0, t + d * 0.75, d * 0.2);
  }

  // ---- Per-step control from the game ----
  // state: { buzz, flying, asleep, breathPhase, dark, quiet }
  update(state) {
    if (!this.loops || this.ctx.state !== 'running') return;
    const L = this.loops;
    const t = this.ctx.currentTime;
    // Quieter on the menus, and ducked under voice lines so they stay clear.
    let buzz = 0;
    if (state.buzz) {
      buzz = state.flying ? CONFIG.BUZZ_VOL : CONFIG.BUZZ_IDLE_VOL;
      if (this.voices.size) buzz *= CONFIG.BUZZ_DUCK;
    }
    const quiet = state.quiet ? CONFIG.CHILL.QUIET : 1; // Chill mode's quieter room
    L.buzz.gain.setTargetAtTime(buzz * quiet, t, 0.05);
    const duck = [...this.voices].some((v) => CONFIG.DUCK_ROOM.includes(v.name)) ? CONFIG.ROOM_DUCK : 1;
    L.room.gain.setTargetAtTime(duck * quiet, t, 0.05);
    if (state.flying) {
      if (!this.nextFlyby) this.nextFlyby = t + this.flybyGap();
      if (t >= this.nextFlyby) {
        this.flyby(t);
        this.nextFlyby = t + CONFIG.BUZZ_FLYBY_S + this.flybyGap();
      }
    } else {
      this.nextFlyby = 0;
    }
    // Snore on the in-breath, while the sleeper swells.
    const s = Math.max(0, Math.sin(state.breathPhase));
    L.snore.gain.setTargetAtTime(state.asleep ? CONFIG.SNORE_VOL * s * s : 0, t, 0.08);
    L.gen.gain.setTargetAtTime(state.dark ? CONFIG.GENERATOR_VOL : 0, t, 0.4);
  }

  flybyGap() {
    return CONFIG.BUZZ_FLYBY_MIN_S + Math.random() * (CONFIG.BUZZ_FLYBY_MAX_S - CONFIG.BUZZ_FLYBY_MIN_S);
  }

  // Each flap: a cartoon "zip" up in pitch and a small swell, then it glides
  // back and settles.
  flap() {
    if (!this.loops) return;
    const L = this.loops;
    const t = this.ctx.currentTime;
    const p = L.buzzPitch.offset;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(CONFIG.BUZZ_FLAP_CENTS, t + 0.025);
    p.setTargetAtTime(0, t + 0.04, CONFIG.BUZZ_FLAP_GLIDE_S);
    const g = L.buzzFlap.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(CONFIG.BUZZ_FLAP_SWELL, t + 0.025);
    g.setTargetAtTime(1, t + 0.05, 0.12);
  }

  // ---- One-shots ----

  play(name, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    if (this.buffers[name]) { this.playBuffer(name, t); return; }
    const synth = this.synths[name];
    if (synth) synth.call(this, t);
  }

  playBuffer(name, t) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.buffers[name];
    const g = this.gain(CONFIG.VOICE_VOL);
    s.connect(g).connect(this.master);
    s.start(t);
    const voice = { s, g, name };
    this.voices.add(voice);
    s.onended = () => this.voices.delete(voice);
  }

  // Fade out and stop recorded clips still playing (e.g. on a quick restart).
  stopVoices() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const v of this.voices) {
      v.g.gain.setTargetAtTime(0, t, 0.03);
      try { v.s.stop(t + 0.15); } catch (e) { /* already stopped */ }
    }
    this.voices.clear();
  }

  // A room was picked: its own sounds may load now (or, before the first tap, with the rest).
  loadRoom(id) {
    this.rooms.add(id);
    if (this.ctx) this.loadFiles();
  }

  // Recorded files from CONFIG.AUDIO_FILES (null entries are skipped). Those
  // that belong to a room (CONFIG.ROOM_AUDIO) wait until it's picked.
  loadFiles() {
    const waiting = new Set();
    for (const [id, keys] of Object.entries(CONFIG.ROOM_AUDIO)) {
      if (!this.rooms.has(id)) keys.forEach((k) => waiting.add(k));
    }
    for (const [key, path] of Object.entries(CONFIG.AUDIO_FILES)) {
      if (!path || waiting.has(key) || this.wanted.has(key)) continue;
      this.wanted.add(key);
      fetch(path)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
        .then((ab) => new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej)))
        .then((buf) => {
          if (key === 'buzzLoop') this.useBuzzLoop(buf);
          else this.buffers[key] = buf;
        })
        .catch(() => {}); // missing or broken file: keep the synth / text
    }
  }

  // Envelope helper: quick attack, exponential decay.
  env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
}

// Synthesised one-shots. `this` is the GameAudio instance.
GameAudio.prototype.synths = {
  // Light switch click.
  switch(t) {
    const n = this.noiseSource(false);
    const f = this.filter('highpass', 2500, 1);
    const g = this.gain(0);
    n.connect(f).connect(g).connect(this.master);
    this.env(g, t, 0.5, 0.002, 0.03);
    n.start(t);
    n.stop(t + 0.05);
    const o = this.osc('square', 1800);
    const og = this.gain(0);
    o.connect(og).connect(this.master);
    this.env(og, t, 0.12, 0.001, 0.015);
    o.start(t);
    o.stop(t + 0.03);
  },

  // Flickering bulb buzz, chopped in time with the flicker.
  bulbBuzz(t) {
    const o = this.osc('square', 100);
    const f = this.filter('bandpass', 300, 3);
    const g = this.gain(0);
    o.connect(f).connect(g).connect(this.master);
    let at = t;
    const chops = [0.06, 0.05, 0.04, 0.07, 0.03, 0.05];
    chops.forEach((d, i) => {
      g.gain.setValueAtTime(i % 2 === 0 ? CONFIG.BULB_BUZZ_VOL : 0.0001, at);
      at += d;
    });
    g.gain.setValueAtTime(0.0001, at);
    o.start(t);
    o.stop(at + 0.02);
  },

  // Fan spins up: hum fades in and the motor pitch rises, before any gust.
  fanOn(t) {
    const L = this.loops;
    if (!L) return;
    L.fan.gain.cancelScheduledValues(t);
    L.fan.gain.setTargetAtTime(CONFIG.FAN_VOL, t, CONFIG.FAN_SPINUP_S / 3);
    L.motor.frequency.cancelScheduledValues(t);
    L.motor.frequency.setTargetAtTime(110, t, CONFIG.FAN_SPINUP_S / 3);
  },

  // Fan winds down when the power cuts.
  fanOff(t) {
    const L = this.loops;
    if (!L) return;
    L.fan.gain.cancelScheduledValues(t);
    L.fan.gain.setTargetAtTime(0, t, CONFIG.FAN_WINDDOWN_S / 3);
    L.motor.frequency.cancelScheduledValues(t);
    L.motor.frequency.setTargetAtTime(25, t, CONFIG.FAN_WINDDOWN_S / 3);
  },

  // Power cut thunk (plays under the "NEPA Took Light!" voice line).
  powerCut(t) {
    const o = this.osc('sine', 140);
    const g = this.gain(0);
    o.connect(g).connect(this.master);
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(35, t + 0.35);
    this.env(g, t, 0.5, 0.005, 0.35);
    o.start(t);
    o.stop(t + 0.45);
  },

  // Crash: a dull, low bump (about 120 -> 70 Hz, gone within ~0.15 s) with a
  // soft click on impact, like a small body hitting cloth or wood. A triangle
  // wave keeps a little upper harmonic so phone speakers can still play it.
  thud(t) {
    const v = CONFIG.THUD_VOL;
    const o = this.osc('triangle', 120);
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    const lp = this.filter('lowpass', 600, 0.7);
    const g = this.gain(0);
    o.connect(lp).connect(g).connect(this.master);
    this.env(g, t, v, 0.003, 0.13);
    o.start(t);
    o.stop(t + 0.2);

    const n = this.noiseSource(false);
    const bp = this.filter('bandpass', 1800, 0.9);
    const ng = this.gain(0);
    n.connect(bp).connect(ng).connect(this.master);
    this.env(ng, t, v * 0.35, 0.001, 0.012);
    n.start(t);
    n.stop(t + 0.03);
  },

  // The sleeper's swat: a loud, sharp hand clap. A real clap is a few very
  // quick bursts of bright noise (the palms meeting unevenly) and a short
  // ringing tail, plus a little low "whump" of air for weight.
  clap(t) {
    const v = CONFIG.CLAP_VOL;
    const n = this.noiseSource(false);
    const bp = this.filter('bandpass', 1300, 0.8);
    const hp = this.filter('highpass', 500, 0.7);
    const g = this.gain(0);
    n.connect(bp).connect(hp).connect(g).connect(this.master);
    g.gain.setValueAtTime(0.0001, t);
    for (const [at, peak] of [[0, 1], [0.011, 0.75], [0.022, 0.9]]) {
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(v * peak, t + at + 0.001);
      g.gain.exponentialRampToValueAtTime(v * 0.12, t + at + 0.009);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    n.start(t);
    n.stop(t + 0.22);

    const o = this.osc('sine', 150);
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.08);
    const og = this.gain(0);
    o.connect(og).connect(this.master);
    this.env(og, t, v * 0.5, 0.002, 0.08);
    o.start(t);
    o.stop(t + 0.12);
  },

  // The swat's warning: a short whoosh of air, rising then falling, as the
  // hands sweep in.
  whoosh(t) {
    const S = 0.35;
    const n = this.noiseSource(false);
    const bp = this.filter('bandpass', 400, 1.4);
    bp.frequency.setValueAtTime(400, t);
    bp.frequency.exponentialRampToValueAtTime(1800, t + S * 0.6);
    bp.frequency.exponentialRampToValueAtTime(900, t + S);
    const g = this.gain(0);
    n.connect(bp).connect(g).connect(this.master);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(CONFIG.WHOOSH_VOL, t + S * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + S);
    n.start(t);
    n.stop(t + S + 0.02);
  },

  // Crash: the buzz dives like a cartoon plane, "neeee-ooowww", wobbling as
  // Amos spins down, and fades out.
  buzzFall(t) {
    if (!this.wingWave) return;
    const S = CONFIG.BUZZ_FALL_S;
    const o = this.osc('sine', CONFIG.BUZZ_HZ);
    o.setPeriodicWave(this.wingWave);
    o.frequency.setValueAtTime(CONFIG.BUZZ_HZ * 1.15, t);
    o.frequency.exponentialRampToValueAtTime(CONFIG.BUZZ_HZ * 0.42, t + S);
    const wob = this.osc('sine', 11);
    const wobG = this.gain(45);
    wob.connect(wobG).connect(o.detune);
    const lp = this.filter('lowpass', CONFIG.BUZZ_LOWPASS_HZ, 0.5);
    const g = this.gain(0);
    o.connect(lp).connect(g).connect(this.master);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(CONFIG.BUZZ_VOL * 1.2, t + 0.02);
    g.gain.setValueAtTime(CONFIG.BUZZ_VOL * 1.2, t + S * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + S);
    o.start(t);
    wob.start(t);
    o.stop(t + S + 0.05);
    wob.stop(t + S + 0.05);
  },

  // Guided first flight: a soft tick for each of the first three gaps.
  tick(t) {
    const o = this.osc('triangle', 1320);
    const g = this.gain(0);
    o.connect(g).connect(this.master);
    this.env(g, t, 0.12, 0.003, 0.07);
    o.start(t);
    o.stop(t + 0.1);
  },

  // GAME_FEEL milestone every 10 Bites: two quick bell notes.
  chime(t) {
    [[1047, 0], [1568, 0.07]].forEach(([f, d]) => {
      const o = this.osc('sine', f);
      const g = this.gain(0);
      o.connect(g).connect(this.master);
      this.env(g, t + d, 0.14, 0.004, 0.35);
      o.start(t + d);
      o.stop(t + d + 0.42);
    });
  },

  // 50 and 100 Bites: a rising three-note chime.
  chimeBig(t) {
    [[1047, 0], [1319, 0.08], [1568, 0.16], [2093, 0.24]].forEach(([f, d]) => {
      const o = this.osc('sine', f);
      const g = this.gain(0);
      o.connect(g).connect(this.master);
      this.env(g, t + d, 0.15, 0.004, 0.5);
      o.start(t + d);
      o.stop(t + d + 0.56);
    });
  },

  // 100 Bites, dawn: a cartoon rooster, "kokoroko!", from a sawtooth through
  // a vowel filter. A placeholder until there's a recording.
  rooster(t) {
    const notes = [[620, 0.12], [700, 0.12], [660, 0.1], [880, 0.5]];
    let at = t;
    for (const [f, d] of notes) {
      const o = this.osc('sawtooth', f);
      o.frequency.setValueAtTime(f, at);
      o.frequency.linearRampToValueAtTime(f * (d > 0.3 ? 0.8 : 1.05), at + d);
      const bp = this.filter('bandpass', 1300, 2.5);
      const g = this.gain(0);
      o.connect(bp).connect(g).connect(this.master);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
      g.gain.setValueAtTime(0.16, at + d * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, at + d);
      o.start(at);
      o.stop(at + d + 0.02);
      at += d + 0.03;
    }
  },

  // ---- Phase 2.4: tricky obstacles ----

  // The mosquito bat's warning: dry electric crackle, a burst of short
  // random snaps over ~1.2 s, with a faint mains hum under it.
  crackle(t) {
    const v = CONFIG.THUD_VOL * 0.45;
    const hum = this.osc('sawtooth', 100);
    const hlp = this.filter('lowpass', 900, 0.7);
    const hg = this.gain(0);
    hum.connect(hlp).connect(hg).connect(this.master);
    hg.gain.setValueAtTime(0.0001, t);
    hg.gain.exponentialRampToValueAtTime(v * 0.25, t + 0.1);
    hg.gain.setValueAtTime(v * 0.25, t + 1.1);
    hg.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
    hum.start(t);
    hum.stop(t + 1.3);
    let at = t;
    for (let i = 0; i < 16; i++) {
      at += 0.03 + Math.random() * 0.07;
      if (at > t + 1.2) break;
      const n = this.noiseSource(false);
      const hp = this.filter('highpass', 2500 + Math.random() * 2500, 0.8);
      const g = this.gain(0);
      n.connect(hp).connect(g).connect(this.master);
      this.env(g, at, v * (0.5 + Math.random() * 0.5), 0.001, 0.018);
      n.start(at, Math.random());
      n.stop(at + 0.04);
    }
  },

  // A bat death: a loud buzzing zap, a bright snap then a falling, rasping
  // buzz (in place of the crash thud).
  zap(t) {
    const v = CONFIG.THUD_VOL;
    const o = this.osc('square', 220);
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.35);
    const lfo = this.osc('square', 60);
    const lg = this.gain(40);
    lfo.connect(lg).connect(o.frequency);
    const lp = this.filter('lowpass', 2400, 0.8);
    const g = this.gain(0);
    o.connect(lp).connect(g).connect(this.master);
    this.env(g, t, v * 0.5, 0.004, 0.38);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.45);
    lfo.stop(t + 0.45);
    const n = this.noiseSource(false);
    const hp = this.filter('highpass', 1500, 0.7);
    const ng = this.gain(0);
    n.connect(hp).connect(ng).connect(this.master);
    this.env(ng, t, v * 0.7, 0.001, 0.09);
    n.start(t);
    n.stop(t + 0.12);
  },

  // The spray: an aerosol hiss, soft as the hand rises, louder at the puff.
  hiss(t) {
    const v = CONFIG.THUD_VOL * 0.35;
    const n = this.noiseSource(false);
    const hp = this.filter('highpass', 4000, 0.7);
    const bp = this.filter('peaking', 7000, 1);
    bp.gain.value = 6;
    const g = this.gain(0);
    n.connect(hp).connect(bp).connect(g).connect(this.master);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.06);
    g.gain.setValueAtTime(v, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    n.start(t, Math.random());
    n.stop(t + 0.8);
  },

  // The gecko's nod: a small dry tick.
  nod(t) {
    const o = this.osc('triangle', 900);
    o.frequency.setValueAtTime(900, t);
    o.frequency.exponentialRampToValueAtTime(500, t + 0.04);
    const g = this.gain(0);
    o.connect(g).connect(this.master);
    this.env(g, t, CONFIG.THUD_VOL * 0.3, 0.002, 0.05);
    o.start(t);
    o.stop(t + 0.08);
  },

  // The gecko's tongue: a quick wet "thwip".
  tongue(t) {
    const o = this.osc('sine', 300);
    o.frequency.setValueAtTime(300, t);
    o.frequency.exponentialRampToValueAtTime(1400, t + 0.08);
    const g = this.gain(0);
    o.connect(g).connect(this.master);
    this.env(g, t, CONFIG.THUD_VOL * 0.4, 0.004, 0.1);
    o.start(t);
    o.stop(t + 0.14);
  },

  // Voice lines have no synth: they play only from recorded files.
  upNepa() {},
  nepaTookLight() {},
  youNoSeeRoad() {},
  demDonSlapYou() {},
  shakeBody() {},
  graduated() {},
  eNoCatchAm() {},
  ogaDonTire() {},
  naMyselfISlap() {},
  eShockYouAbi() {},
  agamaEyesOnYou() {},
  agamaEyesOnYouShort() {},
  whoSprayThisOne() {},
  landlordDonCome() {},
};

export const audio = new GameAudio();
