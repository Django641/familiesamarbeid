-- Live-synk for middagsplanen (se 0001_sync_triggers.sql).
CREATE TRIGGER dinners_sync AFTER INSERT OR UPDATE OR DELETE ON "dinners" FOR EACH STATEMENT EXECUTE FUNCTION bump_sync_version();
