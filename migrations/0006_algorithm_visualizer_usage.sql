-- Apply once to Preview and Production D1 before enabling Algorithm Visualizer tracking.
-- Verify the column is absent first: PRAGMA table_info(pico_usage);
-- Preserve existing visitors and counters. Only consented active time is stored.
ALTER TABLE pico_usage
ADD COLUMN algorithm_visualizer_seconds INTEGER NOT NULL DEFAULT 0 CHECK (algorithm_visualizer_seconds >= 0);
