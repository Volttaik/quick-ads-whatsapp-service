-- ============================================================================
-- 034: the platform contact directory
--
-- Every phone number that touches Quick Ads is kept here: customers at sign-up,
-- workers and the WhatsApp numbers they connect, people who reply to a
-- campaign, and recipients before delivery. `whatsapp_audience` still owns
-- consent; this table owns identity, so the platform's user base grows with
-- every number it ever sees.
-- ============================================================================

CREATE TABLE IF NOT EXISTS platform_contacts (
  id TEXT PRIMARY KEY,
  -- International format, digits only, matching every other phone column.
  phone TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  -- customer | worker | worker_account | recipient | inbound
  source TEXT NOT NULL DEFAULT 'unknown',
  -- The account that introduced the number, when there is one.
  user_id TEXT,
  -- How many times the same number has been seen across the platform.
  appearances INTEGER NOT NULL DEFAULT 1,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS platform_contacts_source_idx
  ON platform_contacts(source, last_seen_at DESC);

CREATE INDEX IF NOT EXISTS platform_contacts_user_idx
  ON platform_contacts(user_id);
