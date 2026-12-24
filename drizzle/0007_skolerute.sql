-- Oslos skolerute 2026/27 og 2027/28 som vanlige hendelser (kan endres og slettes i appen).
-- Kilde: https://www.oslo.kommune.no/skole-og-utdanning/ferie-og-fridager-i-skolen/ (lest 24. des. 2026).
-- Legges bare inn når familien finnes og har barn. En ferie dere alt har skrevet inn selv, hoppes over:
-- heldagshendelse som overlapper og har samme ferienavn (første ord) i tittelen.
INSERT INTO "events" ("title", "description", "category", "starts_at", "ends_at", "all_day", "person_ids")
SELECT
  r.title,
  'Fra Oslo kommunes skolerute. AKS er åpen i ferier og på fridager, unntatt hele juli, helligdager, julaften og nyttårsaften. Husk påmelding.',
  'skole',
  r.first::timestamp AT TIME ZONE 'Europe/Oslo',
  CASE WHEN r.last > r.first THEN r.last::timestamp AT TIME ZONE 'Europe/Oslo' END,
  true,
  kids.ids
FROM (VALUES
  ('Juleferie', DATE '2026-12-21', DATE '2027-01-01'),
  ('Vinterferie', DATE '2027-02-22', DATE '2027-02-26'),
  ('Påskeferie', DATE '2027-03-22', DATE '2027-03-30'),
  ('Skolefri: Kristi himmelfartsdag', DATE '2027-05-06', DATE '2027-05-06'),
  ('Skolefri: inneklemt fredag', DATE '2027-05-07', DATE '2027-05-07'),
  ('Skolefri: 17. mai', DATE '2027-05-17', DATE '2027-05-17'),
  ('Siste skoledag før sommerferien', DATE '2027-06-18', DATE '2027-06-18'),
  ('Første skoledag', DATE '2027-08-16', DATE '2027-08-16'),
  ('Skolefri: valgdag', DATE '2027-09-13', DATE '2027-09-13'),
  ('Høstferie', DATE '2027-10-04', DATE '2027-10-08'),
  ('Juleferie', DATE '2027-12-20', DATE '2028-01-03'),
  ('Vinterferie', DATE '2028-02-21', DATE '2028-02-25'),
  ('Påskeferie', DATE '2028-04-10', DATE '2028-04-18'),
  ('Skolefri: 1. mai', DATE '2028-05-01', DATE '2028-05-01'),
  ('Skolefri: 17. mai', DATE '2028-05-17', DATE '2028-05-17'),
  ('Skolefri: Kristi himmelfartsdag', DATE '2028-05-25', DATE '2028-05-25'),
  ('Skolefri: inneklemt fredag', DATE '2028-05-26', DATE '2028-05-26'),
  ('Skolefri: 2. pinsedag', DATE '2028-06-05', DATE '2028-06-05'),
  ('Siste skoledag før sommerferien', DATE '2028-06-22', DATE '2028-06-22')
) AS r(title, first, last)
CROSS JOIN (SELECT array_agg("id" ORDER BY "position") AS ids FROM "people" WHERE "kind" = 'barn') AS kids
WHERE kids.ids IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "events" e
    WHERE e."all_day"
      AND e."title" ILIKE '%' || rtrim(split_part(r.title, ' ', 1), ':') || '%'
      AND (e."starts_at" AT TIME ZONE 'Europe/Oslo')::date <= r.last
      AND (COALESCE(e."ends_at", e."starts_at") AT TIME ZONE 'Europe/Oslo')::date >= r.first
  );
