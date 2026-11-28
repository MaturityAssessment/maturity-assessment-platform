-- Existing version rows get independent identities: historical continuity cannot be
-- inferred safely from mutable codes. Future versions explicitly carry these keys.
ALTER TABLE dimensions ADD COLUMN element_key VARCHAR(36) NOT NULL DEFAULT gen_random_uuid()::text;
ALTER TABLE modules ADD COLUMN element_key VARCHAR(36) NOT NULL DEFAULT gen_random_uuid()::text;
ALTER TABLE practices ADD COLUMN element_key VARCHAR(36) NOT NULL DEFAULT gen_random_uuid()::text;
ALTER TABLE questions ADD COLUMN element_key VARCHAR(36) NOT NULL DEFAULT gen_random_uuid()::text;
CREATE INDEX idx_dimensions_element_key ON dimensions(element_key);
CREATE INDEX idx_modules_element_key ON modules(element_key);
CREATE INDEX idx_practices_element_key ON practices(element_key);
CREATE INDEX idx_questions_element_key ON questions(element_key);
