-- Phase 2.3: a server copy of a named player's progress, and recovery codes.
-- Only adds tables.
--
-- progress: one row per named player. The game sends its copy now and then;
-- the server keeps the higher total and days, and every outfit either side
-- has unlocked, so a copy can never lower progress. code_hash is the SHA-256
-- of the player's recovery code (never the code itself).
CREATE TABLE progress (
  player_id  TEXT PRIMARY KEY,
  total      INTEGER NOT NULL DEFAULT 0,  -- lifetime Bites, mission bonuses included
  days       INTEGER NOT NULL DEFAULT 0,  -- days played
  unlocked   TEXT NOT NULL DEFAULT '[]',  -- JSON list of outfit ids
  worn       TEXT NOT NULL DEFAULT '{}',  -- JSON { slot: outfit id }
  code_hash  TEXT UNIQUE,
  updated_at INTEGER NOT NULL
);

-- More keys for one name: a recovery code gives the new phone its own key,
-- and the old phone's key keeps working.
CREATE TABLE player_keys (
  key_hash   TEXT PRIMARY KEY,
  player_id  TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX player_keys_player ON player_keys (player_id);
