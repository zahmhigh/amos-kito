-- Anonymous usage counters (POST /api/events). No IP address, name or other
-- personal detail: just a random device ID the phone made up, per Lagos day.

-- One row per event.
CREATE TABLE events (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  day       INTEGER NOT NULL,   -- days since 1970-01-01, Lagos time: date(day * 86400, 'unixepoch')
  device_id TEXT NOT NULL,      -- random UUID made on the phone
  name      TEXT NOT NULL,      -- visit, round_start, round_end, new_best, share_tap, ...
  n         INTEGER,            -- optional small number, e.g. the round's score
  detail    TEXT                -- optional short label, e.g. where a share came from
);
CREATE INDEX events_day_name ON events (day, name);
CREATE INDEX events_device_day ON events (device_id, day);

-- The first day each device was seen, for return rates.
CREATE TABLE devices (
  id        TEXT PRIMARY KEY,
  first_day INTEGER NOT NULL
);
CREATE INDEX devices_first_day ON devices (first_day);
