CREATE TABLE validation_batches (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES users(id),
  semester_id uuid NOT NULL REFERENCES semesters(id),
  fingerprint text NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
