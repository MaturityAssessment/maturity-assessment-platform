-- Retain every original snapshot; supersede only after the replacement is inserted.
ALTER TABLE assessment_logs ADD COLUMN consumed_by_id bigint REFERENCES assessment_logs(id);
CREATE INDEX idx_assessment_logs_visible ON assessment_logs(assessment_id, occurred_at DESC, id DESC) WHERE consumed_by_id IS NULL;
