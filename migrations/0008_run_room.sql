-- Phase 2.5: each run token also carries the room it was started in.
-- Only adds a column; runs started before this (and every bedroom round)
-- keep NULL, read as the bedroom.
--
--   room    'corridor' for the Face-me-I-face-you corridor (ROOM_CORRIDOR).
--           Unranked at launch: such a run can never post a score.
ALTER TABLE runs ADD COLUMN room TEXT;
