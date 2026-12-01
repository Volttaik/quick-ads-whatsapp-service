-- One row per step of a link attempt, so a number that does not link says
-- exactly where it stopped instead of only "it did not work".
CREATE TABLE IF NOT EXISTS whatsapp_link_events (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  step TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_link_events_account
  ON whatsapp_link_events (account_id, created_at DESC);

-- When the worker asked to start the link again from scratch. A newer value
-- than the one a live session started with means the runtime drops that
-- session, forgets its credentials and registers the device afresh.
ALTER TABLE whatsapp_accounts ADD COLUMN link_reset_at TEXT;
