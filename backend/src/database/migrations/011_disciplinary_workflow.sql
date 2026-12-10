-- Additive only. Existing reports remain legacy records without invented deadlines.
ALTER TABLE violations ADD COLUMN classification text NOT NULL DEFAULT 'LEGACY'
  CHECK(classification IN ('LEGACY','UNREVIEWED','VIOLATION','NON_VIOLATION'));
ALTER TABLE violations ADD COLUMN severity text CHECK(severity IN ('MINOR','MAJOR'));
ALTER TABLE violations ADD COLUMN judgment text CHECK(judgment IN ('CLEARED','COMMUNITY_SERVICE','SUSPENDED','MISDEMEANOR','REPORTED','OTHER'));
ALTER TABLE violations ADD COLUMN assessed_offense_code varchar(50) REFERENCES offense_types(code);
ALTER TABLE violations ADD COLUMN assessed_custom_offense varchar(160);
ALTER TABLE violations ADD COLUMN custom_judgment varchar(160);
ALTER TABLE violations ADD COLUMN assigned_days integer CHECK(assigned_days>0);
ALTER TABLE violations ADD COLUMN decision_remarks varchar(2000);
ALTER TABLE violations ADD COLUMN decision_by uuid REFERENCES users(id);
ALTER TABLE violations ADD COLUMN decision_at timestamptz;
ALTER TABLE violations ADD COLUMN contact_state text NOT NULL DEFAULT 'LEGACY'
  CHECK(contact_state IN ('LEGACY','REQUIRED','SATISFIED','RETIRED'));
ALTER TABLE violations ADD COLUMN original_deadline timestamptz;
ALTER TABLE violations ADD COLUMN effective_deadline timestamptz;
ALTER TABLE violations ADD COLUMN office_visited_at timestamptz;
ALTER TABLE violations ADD COLUMN office_visited_by uuid REFERENCES users(id);
ALTER TABLE violations ADD COLUMN referral_reviewed_at timestamptz;
ALTER TABLE violations ADD COLUMN referral_reviewed_by uuid REFERENCES users(id);
ALTER TABLE violations ADD COLUMN case_version integer NOT NULL DEFAULT 0 CHECK(case_version>=0);
ALTER TABLE violations ADD CONSTRAINT case_contact_metadata CHECK(
  (office_visited_at IS NULL)=(office_visited_by IS NULL)
  AND (contact_state<>'SATISFIED' OR office_visited_at IS NOT NULL));
ALTER TABLE violations ADD CONSTRAINT case_deadlines CHECK(
  (original_deadline IS NULL)=(effective_deadline IS NULL)
  AND (effective_deadline IS NULL OR effective_deadline>=original_deadline));
CREATE TABLE disciplinary_case_events (
  id uuid PRIMARY KEY,
  case_id uuid NOT NULL REFERENCES violations(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  request_id uuid NOT NULL,
  fingerprint text NOT NULL,
  action text NOT NULL,
  reason varchar(2000) NOT NULL,
  before_state jsonb NOT NULL,
  after_state jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(actor_id,request_id)
);
CREATE INDEX disciplinary_events_case_time ON disciplinary_case_events(case_id,created_at DESC,id);
CREATE TABLE disciplinary_event_reads (
  event_id uuid NOT NULL REFERENCES disciplinary_case_events(id),
  user_id uuid NOT NULL REFERENCES users(id),
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(event_id,user_id)
);
CREATE INDEX disciplinary_contact_due ON violations(effective_deadline,student_id) WHERE contact_state='REQUIRED';
CREATE TABLE disciplinary_restrictions (
  id uuid PRIMARY KEY,
  case_id uuid NOT NULL REFERENCES violations(id),
  student_id uuid NOT NULL REFERENCES students(id),
  type text NOT NULL CHECK(type='FORMAL_SUSPENSION'),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
  imposed_by uuid NOT NULL REFERENCES users(id),
  imposed_at timestamptz NOT NULL DEFAULT now(),
  reason varchar(2000) NOT NULL,
  released_at timestamptz,
  released_by uuid REFERENCES users(id),
  release_reason varchar(2000),
  CHECK((released_at IS NULL AND released_by IS NULL AND release_reason IS NULL) OR
    (released_at IS NOT NULL AND released_by IS NOT NULL AND length(btrim(release_reason))>0))
);
CREATE INDEX disciplinary_restrictions_student ON disciplinary_restrictions(student_id,ends_at) WHERE released_at IS NULL;
CREATE INDEX disciplinary_restrictions_case ON disciplinary_restrictions(case_id);
