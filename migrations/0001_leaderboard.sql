-- Players, rounds in progress, and each player's best score per board.

-- A player is a name plus a secret key kept on their phone. Only the key's
-- SHA-256 hash is stored here.
CREATE TABLE players (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  name_key   TEXT NOT NULL UNIQUE,   -- lower-case name, so "Ade" and "ADE" clash
  key_hash   TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

-- A round that has started but not been scored yet. The server's start time
-- caps how many Bites the round can claim. Used once, then deleted.
CREATE TABLE runs (
  id         TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL
);
CREATE INDEX runs_started ON runs (started_at);

-- Best score per player per board: period 'all', or 'w<day>' for the week
-- starting that Monday (Lagos time), day counted from 1970-01-01.
CREATE TABLE bests (
  player_id TEXT NOT NULL REFERENCES players (id),
  period    TEXT NOT NULL,
  score     INTEGER NOT NULL,
  at        INTEGER NOT NULL,          -- when this best was set; earlier wins ties
  PRIMARY KEY (player_id, period)
);
CREATE INDEX bests_board ON bests (period, score DESC, at ASC);
