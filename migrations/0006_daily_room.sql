-- Phase 2.2: the Daily Room. Only adds a table.
--
-- One official try per Lagos date per gameplay key. The key is an anonymous
-- random id the browser keeps (amoskito.playKey), separate from the usage
-- counters' device id; only its SHA-256 hash is stored here.
--
-- state: issued (the player pressed Start official flight), started (the
-- launch tap; the try is spent), submitted (a result came back) or abandoned
-- (the page was reloaded or closed mid-flight). A try moves forward only.
CREATE TABLE daily_tries (
  day        TEXT NOT NULL,          -- Lagos date, e.g. 2026-12-21
  key_hash   TEXT NOT NULL,
  room       INTEGER NOT NULL,       -- the room number (#12)
  rules      INTEGER NOT NULL,       -- rules version it was flown under (RULES in worker/index.js)
  assist     INTEGER NOT NULL DEFAULT 0, -- Small small level (0: none); assisted tries stay off the Today board
  token      TEXT NOT NULL UNIQUE,   -- the try's secret id, given to the browser at Start
  nonce      TEXT,                   -- the launching tab's id, so a second tab can't fly the same try
  state      TEXT NOT NULL,
  issued_at  INTEGER NOT NULL,
  started_at INTEGER,
  ended_at   INTEGER,
  score      INTEGER,
  gaps       INTEGER,
  player_id  TEXT,                   -- set once the player has a name (now or later)
  PRIMARY KEY (day, key_hash)
);
CREATE INDEX daily_tries_board ON daily_tries (day, state, score);
CREATE INDEX daily_tries_key ON daily_tries (key_hash);
