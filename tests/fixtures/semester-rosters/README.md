# Fictional semester roster fixtures

All identities are fictional. Numbers follow the requested nine-digit format but
are not reserved official numbers and might collide with real records. Use only
in an isolated test database. These files have not been imported.

The CSV schema is a proposed contract for the future importer, not an existing
supported import endpoint. Semester and import mode are selected outside the CSV.
Student numbers must be parsed as strings. Program names, years and classifications
match the existing academic catalog. Empty major means no major supplied.

## Test sequence

1. Import first-semester-2026-2027.csv as the complete First Semester roster: 5 students.
2. Import second-semester-2026-2027.csv as the complete Second Semester roster:
   7 enrollments, 4 returning students and 3 new identities; 8 identities overall.
   Drew is absent, not inferred to be graduated or withdrawn. Avery and Casey
   change section without changing their previous semester details.
3. Reimport the second roster: no duplicate students or enrollment rows.
4. Import second-semester-additions.csv in add/update-only mode: Drew returns
   using the existing identity; the other 7 enrollments remain unchanged.

Harper represents a fictional incoming transferee. The supported classification
is New; the current catalog does not have a Transferee option. Do not add a new
classification merely for these fixtures.

Future isolated test setup should give Avery a placeholder photo and test RFID,
Blake a pending case, and Casey a completed case. Verify these survive imports.
Ellis remains without photo/RFID. Photos, RFID assignments and cases are not CSV
fields and are not created by these files. No late-enrollee deadline policy is
implied. These fictional periods do not assign real existing data to a semester.
