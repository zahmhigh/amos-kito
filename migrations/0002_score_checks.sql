-- Rate limits, a log of rejected submissions, and stricter duplicate names.

-- Request counts per key (e.g. "score:ip:<hash>:60") per time window.
CREATE TABLE hits (
  key        TEXT NOT NULL,
  win        INTEGER NOT NULL,        -- window number: unix seconds / window length
  n          INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,        -- ms; old rows are swept now and then
  PRIMARY KEY (key, win)
);
CREATE INDEX hits_expires ON hits (expires_at);

-- Every refused score or name, to spot cheating. ip is a salted hash, not the address.
CREATE TABLE rejections (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  at        INTEGER NOT NULL,
  reason    TEXT NOT NULL,            -- too_high, bad_run, bad_score, rate_player, rate_ip, name_blocked, ...
  player_id TEXT,
  ip        TEXT,
  score     INTEGER,
  seconds   REAL,                     -- how long the round lasted, by the server's clock
  detail    TEXT
);
CREATE INDEX rejections_at ON rejections (at);

-- Names now clash on letters and numbers alone: "Ade.", "ADE" and "a d e" are one name.
UPDATE players SET name_key = lower(
  replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
    name, ' ', ''), '.', ''), ',', ''), '''', ''), '-', ''), '_', ''), '!', ''), '?', ''), '&', ''), '’', '')
);
