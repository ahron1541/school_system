ALTER TABLE students ADD COLUMN major varchar(120) NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN classification varchar(20) NOT NULL DEFAULT ''
  CHECK (classification IN ('','Regular','Irregular','New'));
CREATE INDEX students_academic_filter_idx ON students(course,year_level,section,classification);
