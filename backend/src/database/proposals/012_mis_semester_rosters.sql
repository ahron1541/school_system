-- REVIEW ONLY: outside migrations/. Requires approval before live application.
-- Does not infer or backfill historical enrollment.
CREATE TABLE mis_semesters (
 semester_id uuid PRIMARY KEY REFERENCES semesters(id),
 term text NOT NULL CHECK(term IN ('First Semester','Second Semester','Midyear')),
 academic_year text NOT NULL CHECK(academic_year ~ '^[0-9]{4}-[0-9]{4}$'),
 validation_deadline date,
 state text NOT NULL DEFAULT 'DRAFT' CHECK(state IN ('DRAFT','CURRENT','ARCHIVED')),
 revision integer NOT NULL DEFAULT 0,
 complete_roster boolean NOT NULL DEFAULT false,
 UNIQUE(term,academic_year)
);
CREATE UNIQUE INDEX mis_one_current ON mis_semesters(state) WHERE state='CURRENT';
CREATE TABLE student_semester_records (
 semester_id uuid NOT NULL REFERENCES semesters(id),
 student_id uuid NOT NULL REFERENCES students(id),
 full_name varchar(120) NOT NULL,
 course varchar(120) NOT NULL,
 major varchar(120) NOT NULL DEFAULT '',
 year_level varchar(30) NOT NULL,
 section varchar(40) NOT NULL,
 classification varchar(20) NOT NULL,
 enrolled boolean NOT NULL DEFAULT true,
 source text NOT NULL CHECK(source IN ('MIS','LEGACY_SNAPSHOT')),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(semester_id,student_id)
);
CREATE INDEX semester_records_student ON student_semester_records(student_id,semester_id);
CREATE TABLE mis_import_previews (
 id uuid PRIMARY KEY,
 semester_id uuid NOT NULL REFERENCES mis_semesters(semester_id),
 actor_id uuid NOT NULL REFERENCES users(id),
 mode text NOT NULL CHECK(mode IN ('complete','update')),
 rows jsonb NOT NULL,
 fingerprint text NOT NULL,
 summary jsonb NOT NULL,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes',
 result jsonb,
 confirmed_at timestamptz
);
CREATE INDEX mis_preview_actor ON mis_import_previews(actor_id);
