CREATE TABLE reporting_periods (
 semester_id uuid PRIMARY KEY REFERENCES semesters(id),
 starts_on date NOT NULL,
 ends_on date NOT NULL CHECK(ends_on>=starts_on),
 revision integer NOT NULL DEFAULT 1,
 updated_by uuid NOT NULL REFERENCES users(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);
