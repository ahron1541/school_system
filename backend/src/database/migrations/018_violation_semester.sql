-- Historical reports intentionally remain unassigned.
ALTER TABLE violations ADD COLUMN semester_id uuid REFERENCES semesters(id);
CREATE INDEX violations_semester_recorded_idx ON violations(semester_id,created_at);
