-- ============================================================================
-- 036: the WhatsApp directory
--
-- A connected number sees two things the platform should keep: the groups it
-- belongs to and every phone number it can reach. Groups get their own rows,
-- their members are linked to the shared `platform_contacts` directory, and
-- each phone number keeps the id it was first stored with so every table can
-- reference it.
-- ============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_groups (
  id TEXT PRIMARY KEY,
  -- The linked account that can see this group.
  account_id TEXT NOT NULL REFERENCES whatsapp_accounts(id) ON DELETE CASCADE,
  group_jid TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  participants_count INTEGER NOT NULL DEFAULT 0,
  owner_phone TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_synced_at TEXT NOT NULL,
  UNIQUE (account_id, group_jid)
);

CREATE INDEX IF NOT EXISTS whatsapp_groups_account_idx
  ON whatsapp_groups(account_id, subject);

CREATE TABLE IF NOT EXISTS whatsapp_group_members (
  group_id TEXT NOT NULL REFERENCES whatsapp_groups(id) ON DELETE CASCADE,
  -- The row in platform_contacts that owns this phone number.
  contact_id TEXT NOT NULL REFERENCES platform_contacts(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  -- Every phone number is identified by its contact id, not just its number.
  joined_at TEXT NOT NULL,
  PRIMARY KEY (group_id, contact_id)
);

CREATE INDEX IF NOT EXISTS whatsapp_group_members_phone_idx
  ON whatsapp_group_members(phone);

CREATE INDEX IF NOT EXISTS whatsapp_group_members_contact_idx
  ON whatsapp_group_members(contact_id);
