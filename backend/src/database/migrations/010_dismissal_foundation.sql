ALTER TABLE violations DROP CONSTRAINT violations_status_check;
ALTER TABLE violations ADD CONSTRAINT violations_status_check CHECK(status IN ('ACTIVE','CLEARED','DISMISSED'));
ALTER TABLE violations ADD COLUMN dismissed_by uuid REFERENCES users(id);
ALTER TABLE violations ADD COLUMN dismissed_at timestamptz;
ALTER TABLE violations ADD COLUMN dismissal_reason text;
ALTER TABLE violations ADD CONSTRAINT violations_dismissal_metadata_check CHECK (
  (dismissed_by IS NULL AND dismissed_at IS NULL AND dismissal_reason IS NULL AND status<>'DISMISSED') OR
  (dismissed_by IS NOT NULL AND dismissed_at IS NOT NULL AND dismissal_reason IS NOT NULL AND length(btrim(dismissal_reason)) BETWEEN 3 AND 2000)
);
CREATE INDEX violations_cleared_report_idx ON violations(cleared_at) WHERE cleared_at IS NOT NULL;
CREATE INDEX violations_dismissed_report_idx ON violations(dismissed_at) WHERE dismissed_at IS NOT NULL;
