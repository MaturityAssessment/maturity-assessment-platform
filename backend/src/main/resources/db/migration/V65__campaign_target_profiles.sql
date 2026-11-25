-- Campaign profiles are independent snapshots; no model or completed result is rewritten.
ALTER TABLE campaigns ADD COLUMN target_profile jsonb;
ALTER TABLE campaigns ADD COLUMN profile_revision bigint NOT NULL DEFAULT 0;
ALTER TABLE assessments ADD COLUMN target_profile jsonb;
-- Historical campaign profiling is retained. New campaign profile updates replace draft profiling only.
