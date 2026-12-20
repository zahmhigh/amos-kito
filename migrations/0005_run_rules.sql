-- Phase 2.1: each run token carries the round's mode and rules version.
-- Only adds columns; runs started before this keep NULL (read as classic, rules 1).
--
--   mode    the mode the round was started in. Only classic rounds may post.
--   rules   the rules version (RULES in worker/index.js): 1 = today's rules,
--           2 = with the dodge reward (+2 Bites a dodged swat, at most 2 a round)
ALTER TABLE runs ADD COLUMN mode TEXT;
ALTER TABLE runs ADD COLUMN rules INTEGER;
