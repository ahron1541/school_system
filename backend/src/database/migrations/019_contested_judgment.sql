ALTER TABLE violations DROP CONSTRAINT violations_judgment_check;
ALTER TABLE violations ADD CONSTRAINT violations_judgment_check
  CHECK (judgment IN ('CLEARED','COMMUNITY_SERVICE','SUSPENDED','MISDEMEANOR','REPORTED','CONTESTED','OTHER'));
