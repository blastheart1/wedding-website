-- Wedding party (entourage): groups of names shown under the reception card.
-- Creates two empty tables and one index. No existing table, column or row is
-- read or changed. Idempotent.
-- Review against the intended database and take a backup before applying.
-- This file is NOT automatically run by next build or application startup.
BEGIN;
CREATE TABLE IF NOT EXISTS entourage_groups (
  id serial PRIMARY KEY,
  title varchar(80) NOT NULL,
  side varchar(10) NOT NULL DEFAULT 'both',
  attire varchar(120),
  sort_order integer NOT NULL DEFAULT 0,
  visible boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS entourage_members (
  id serial PRIMARY KEY,
  group_id integer NOT NULL REFERENCES entourage_groups (id) ON DELETE CASCADE,
  name varchar(120) NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS entourage_members_group_idx ON entourage_members (group_id);
COMMIT;
