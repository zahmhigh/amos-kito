-- The daily reminder (DAILY_REMINDERS). Only adds tables.
--
-- push_keys: the key pair the Worker signs its pushes with (VAPID). One row,
-- made by the Worker the first time a player turns the reminder on.
CREATE TABLE push_keys (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  public_key  TEXT NOT NULL,
  private_jwk TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);

-- reminders: one row per phone that turned it on; deleted when it's turned off
-- or the push service says the address is gone.
--   endpoint  the push address the browser handed out
--   key_hash  the hashed gameplay key, as in daily_tries: no reminder on a day
--             today's room is already flown
--   last_day  the Lagos day (days since 1970) it was last sent
--   fails     sends in a row that failed
CREATE TABLE reminders (
  endpoint    TEXT PRIMARY KEY,
  key_hash    TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  last_day    INTEGER NOT NULL DEFAULT 0,
  fails       INTEGER NOT NULL DEFAULT 0
);
