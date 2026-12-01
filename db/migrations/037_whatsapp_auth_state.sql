-- ============================================================================
-- 037: durable WhatsApp session state
--
-- A linked device only stays linked while its credentials and signal keys
-- survive. Railway containers have no durable filesystem, so a session
-- directory is deleted by every redeploy and the phone silently drops the
-- device. The credentials live beside the account instead: a restart, a
-- redeploy or a crash simply reopens the same linked device.
-- ============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_auth_creds (
  account_id TEXT PRIMARY KEY REFERENCES whatsapp_accounts(id) ON DELETE CASCADE,
  -- Baileys credentials (noise key, identity key, registration) as JSON.
  creds TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS whatsapp_auth_keys (
  account_id TEXT NOT NULL REFERENCES whatsapp_accounts(id) ON DELETE CASCADE,
  -- Baileys key store category: pre-key, session, app-state-sync-key, ...
  category TEXT NOT NULL,
  key_id TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, category, key_id)
);

CREATE INDEX IF NOT EXISTS whatsapp_auth_keys_category_idx
  ON whatsapp_auth_keys(account_id, category);
