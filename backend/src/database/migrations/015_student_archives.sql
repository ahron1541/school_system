-- Semester archive history does not change enrollment, RFID, or gate eligibility.
CREATE TABLE student_archives (
 id uuid PRIMARY KEY,
 student_id uuid NOT NULL REFERENCES students(id),
 semester_id uuid NOT NULL REFERENCES semesters(id),
 archived_by uuid NOT NULL REFERENCES users(id),
 archived_at timestamptz NOT NULL DEFAULT now(),
 reason text NOT NULL DEFAULT '' CHECK (length(reason)<=500),
 request_id uuid NOT NULL,
 restored_by uuid REFERENCES users(id),
 restored_at timestamptz,
 restore_request_id uuid,
 CHECK ((restored_at IS NULL AND restored_by IS NULL AND restore_request_id IS NULL) OR
        (restored_at IS NOT NULL AND restored_by IS NOT NULL AND restore_request_id IS NOT NULL)),
 UNIQUE(archived_by,request_id),
 UNIQUE(restored_by,restore_request_id)
);
CREATE UNIQUE INDEX student_archives_active ON student_archives(student_id,semester_id) WHERE restored_at IS NULL;
CREATE INDEX student_archives_history ON student_archives(student_id,archived_at DESC);
