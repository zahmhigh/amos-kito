-- Phase 2.0: more detail on the usage counters (POST /api/events).
-- Only adds columns; every existing row keeps its values (the new ones are NULL).
--
-- Sent with round_start and round_end:
--   mode           classic, guided, learner, daily, practice or chill
--   first_session  1 if the round was in the device's first session, else 0
-- Sent with round_end only:
--   gaps           obstacle pairs cleared (the score without NEPA or dodge bonuses)
--   cause          what ended the round: floor, clothes, bedpost, coil, smoke, swat
ALTER TABLE events ADD COLUMN gaps INTEGER;
ALTER TABLE events ADD COLUMN mode TEXT;
ALTER TABLE events ADD COLUMN cause TEXT;
ALTER TABLE events ADD COLUMN first_session INTEGER;
