ALTER TABLE offense_types ADD COLUMN catalog_severity varchar(5) CHECK(catalog_severity IN ('MINOR','MAJOR'));
ALTER TABLE offense_types ADD COLUMN catalog_revision integer NOT NULL DEFAULT 1;
CREATE TABLE offense_catalog_events (
 id uuid PRIMARY KEY, code varchar(50) NOT NULL REFERENCES offense_types(code),
 actor_id uuid NOT NULL REFERENCES users(id), before_state jsonb, after_state jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE violations ADD COLUMN offense_name_snapshot varchar(120);
UPDATE violations v SET offense_name_snapshot=t.name FROM offense_types t WHERE t.code=v.offense_code;
CREATE FUNCTION snapshot_report_offense_name() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' OR NEW.offense_code IS DISTINCT FROM OLD.offense_code THEN
  SELECT name INTO NEW.offense_name_snapshot FROM offense_types WHERE code=NEW.offense_code;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER report_offense_snapshot BEFORE INSERT OR UPDATE OF offense_code ON violations
 FOR EACH ROW EXECUTE FUNCTION snapshot_report_offense_name();
