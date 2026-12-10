CREATE TABLE guard_directory (
  id uuid PRIMARY KEY,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 120),
  active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX guard_directory_name_unique ON guard_directory (lower(full_name));
ALTER TABLE violations
  ADD COLUMN reporting_guard_id uuid REFERENCES guard_directory(id) ON DELETE RESTRICT,
  ADD COLUMN reporting_guard_name text,
  ADD CONSTRAINT reporting_guard_pair CHECK ((reporting_guard_id IS NULL) = (reporting_guard_name IS NULL));
