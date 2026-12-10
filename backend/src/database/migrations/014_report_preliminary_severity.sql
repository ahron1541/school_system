ALTER TABLE violations ADD COLUMN preliminary_severity text
  CHECK (preliminary_severity IN ('MINOR', 'MAJOR'));
ALTER TABLE violations ADD CONSTRAINT preliminary_severity_other_only
  CHECK (preliminary_severity IS NULL OR (offense_code IS NOT NULL AND offense_code = 'OTHER'));
