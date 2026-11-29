-- Repair a dangling foreign key.
--
-- Migration 014 dropped `whatsapp_groups` (the SMS-era group destination was
-- retired), but `campaign_destinations.group_id` kept `REFERENCES
-- whatsapp_groups(id)`. SQLite validates that reference whenever a row is
-- deleted, so any cascade that touched a destination row failed with
-- "no such table: main.whatsapp_groups" — including deleting a user.
--
-- The column stays (legacy group destinations are still readable), but it no
-- longer points at a table that does not exist.

CREATE TABLE campaign_destinations_rebuilt (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  destination_type TEXT NOT NULL CHECK (destination_type IN ('recipient', 'group', 'status')),
  recipient_id TEXT REFERENCES recipients(id) ON DELETE SET NULL,
  group_id TEXT,
  destination_label TEXT NOT NULL,
  destination_address TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'sent', 'delivered', 'failed', 'skipped')),
  attempts INTEGER NOT NULL DEFAULT 0,
  wa_message_id TEXT,
  last_error TEXT NOT NULL DEFAULT '',
  permanent_failure INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TEXT,
  sent_at TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO campaign_destinations_rebuilt (
  id, campaign_id, destination_type, recipient_id, group_id, destination_label,
  destination_address, status, attempts, wa_message_id, last_error,
  permanent_failure, last_attempt_at, sent_at, delivered_at, created_at, updated_at
)
SELECT
  id, campaign_id, destination_type, recipient_id, group_id, destination_label,
  destination_address, status, attempts, wa_message_id, last_error,
  permanent_failure, last_attempt_at, sent_at, delivered_at, created_at, updated_at
FROM campaign_destinations;

DROP TABLE campaign_destinations;

ALTER TABLE campaign_destinations_rebuilt RENAME TO campaign_destinations;

CREATE INDEX IF NOT EXISTS campaign_destinations_campaign_idx
  ON campaign_destinations(campaign_id, status);
CREATE INDEX IF NOT EXISTS campaign_destinations_recipient_idx
  ON campaign_destinations(campaign_id, recipient_id);
CREATE UNIQUE INDEX IF NOT EXISTS campaign_destinations_unique_recipient
  ON campaign_destinations(campaign_id, recipient_id) WHERE recipient_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS campaign_destinations_unique_group
  ON campaign_destinations(campaign_id, group_id) WHERE group_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS campaign_destinations_unique_status
  ON campaign_destinations(campaign_id, destination_type) WHERE destination_type = 'status';
