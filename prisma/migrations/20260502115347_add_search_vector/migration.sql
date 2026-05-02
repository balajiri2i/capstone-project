-- Add full-text search column managed by trigger (not Prisma)
ALTER TABLE "Article" ADD COLUMN "searchVector" tsvector;

-- Backfill any existing rows
UPDATE "Article"
SET "searchVector" = to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content, ''));

-- GIN index for efficient @@ queries
CREATE INDEX "Article_searchVector_idx" ON "Article" USING GIN ("searchVector");

-- Trigger function: keep searchVector in sync with title + content
CREATE OR REPLACE FUNCTION article_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW."searchVector" := to_tsvector('english',
    coalesce(NEW.title, '') || ' ' || coalesce(NEW.content, ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER article_search_vector_trigger
  BEFORE INSERT OR UPDATE ON "Article"
  FOR EACH ROW EXECUTE FUNCTION article_search_vector_update();
