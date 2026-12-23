-- Optional schema migration for installations that want top-level media columns
-- in addition to report.media_storage JSONB.
ALTER TABLE public.investigations
ADD COLUMN IF NOT EXISTS media_path TEXT,
ADD COLUMN IF NOT EXISTS media_mime TEXT;
