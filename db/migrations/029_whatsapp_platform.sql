-- WhatsApp (Baileys linked-device) is the only advertising delivery channel.
-- The legacy queue keeps its rows because delivery history must stay
-- auditable, but it is renamed and extended for worker accounts.
ALTER TABLE sms_messages RENAME TO delivery_messages;
ALTER TABLE sms_delivery_events RENAME TO delivery_events;

ALTER TABLE delivery_messages ADD COLUMN channel TEXT NOT NULL DEFAULT 'sms';
ALTER TABLE delivery_messages ADD COLUMN worker_id TEXT;
ALTER TABLE delivery_messages ADD COLUMN worker_account_id TEXT;
-- Set only when WhatsApp confirms the recipient received the message. A send
-- acknowledgement is not a verified delivery and never earns a reward.
ALTER TABLE delivery_messages ADD COLUMN verified_at TEXT;
ALTER TABLE delivery_messages ADD COLUMN reward_kobo INTEGER NOT NULL DEFAULT 0;
-- UTC day used to enforce the per-account daily allocation.
ALTER TABLE delivery_messages ADD COLUMN day_key TEXT;

CREATE INDEX IF NOT EXISTS delivery_messages_account_day_idx
  ON delivery_messages(worker_account_id, day_key);
CREATE INDEX IF NOT EXISTS delivery_messages_worker_idx
  ON delivery_messages(worker_id, created_at DESC);

-- One login for every interface. The role decides which dashboard a signed-in
-- account is sent to; it is never chosen by the browser.
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer'
  CHECK (role IN ('customer', 'worker', 'admin'));
ALTER TABLE users ADD COLUMN suspended_at TEXT;
CREATE INDEX IF NOT EXISTS users_role_idx ON users(role);

-- Administrators can hold an advertisement for review or reject it. Existing
-- campaigns are approved so no paid advertisement stalls on migration.
ALTER TABLE advertisement_submissions ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'approved';

-- The opt-in audience. Migration 014 dropped the previous WhatsApp tables when
-- the platform briefly moved to SMS; this recreates the WhatsApp audience and
-- carries the existing consent records across, so no opted-in contact is lost
-- and no unsubscribed number is resurrected.
CREATE TABLE IF NOT EXISTS whatsapp_audience (
  id TEXT PRIMARY KEY,
  -- International number, digits only (no + or spaces).
  phone TEXT NOT NULL UNIQUE,
  whatsapp_id TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  consent_source TEXT NOT NULL DEFAULT 'inbound_message',
  consent_status TEXT NOT NULL DEFAULT 'subscribed'
    CHECK (consent_status IN ('pending', 'subscribed', 'unsubscribed')),
  subscribed_at TEXT,
  unsubscribed_at TEXT,
  last_interaction_at TEXT,
  last_advertisement_id TEXT,
  last_advertisement_at TEXT,
  welcome_sent_at TEXT,
  approval_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_at TEXT,
  first_interacted_at TEXT,
  consent_at TEXT,
  subscription_status TEXT NOT NULL DEFAULT 'active',
  profile_picture_url TEXT NOT NULL DEFAULT '',
  profile_synced_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS whatsapp_audience_status_idx
  ON whatsapp_audience(consent_status, subscribed_at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_audience_interaction_idx
  ON whatsapp_audience(last_interaction_at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_audience_first_interaction_idx
  ON whatsapp_audience(first_interacted_at DESC);

-- Preserve the consent directory that exists today. A number blocked by the
-- SMS Do-Not-Disturb register is imported as unsubscribed, never as eligible.
INSERT OR IGNORE INTO whatsapp_audience
  (id, phone, display_name, consent_source, consent_status, subscribed_at,
   unsubscribed_at, last_interaction_at, last_advertisement_id, last_advertisement_at,
   approval_status, approved_at, first_interacted_at, consent_at, subscription_status,
   created_at, updated_at)
SELECT
  id,
  phone,
  display_name,
  consent_source,
  CASE WHEN dnd_status = 'registered' AND consent_status = 'subscribed'
       THEN 'unsubscribed' ELSE consent_status END,
  subscribed_at,
  CASE WHEN dnd_status = 'registered' AND consent_status = 'subscribed'
       THEN COALESCE(unsubscribed_at, last_interaction_at, created_at) ELSE unsubscribed_at END,
  last_interaction_at,
  last_advertisement_id,
  last_advertisement_at,
  approval_status,
  approved_at,
  COALESCE(last_interaction_at, subscribed_at, created_at),
  COALESCE(consent_at, subscribed_at, created_at),
  CASE
    WHEN dnd_status = 'registered' AND consent_status = 'subscribed' THEN 'stopped'
    WHEN consent_status = 'subscribed' THEN 'active'
    WHEN consent_status = 'unsubscribed' THEN 'stopped'
    ELSE 'pending'
  END,
  created_at,
  updated_at
FROM sms_contacts;

-- A worker's linked WhatsApp account. The QR pairing string is exposed only to
-- the worker who owns the row, and only while pairing is in progress.
CREATE TABLE IF NOT EXISTS whatsapp_accounts (
  id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  phone_number TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'connecting'
    CHECK (status IN ('connecting', 'qr', 'connected', 'disconnected', 'error')),
  qr TEXT NOT NULL DEFAULT '',
  qr_expires_at TEXT,
  last_connected_at TEXT,
  last_error TEXT NOT NULL DEFAULT '',
  messages_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS whatsapp_accounts_worker_idx
  ON whatsapp_accounts(worker_id, status);

-- Auditable worker earnings. One row per verified delivery; the unique
-- delivery index makes a replayed receipt or restart idempotent.
CREATE TABLE IF NOT EXISTS worker_ledger (
  id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('earning', 'adjustment')),
  amount_kobo INTEGER NOT NULL,
  delivery_id TEXT,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS worker_ledger_delivery_idx
  ON worker_ledger(delivery_id) WHERE delivery_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS worker_ledger_worker_idx
  ON worker_ledger(worker_id, created_at DESC);

CREATE TABLE IF NOT EXISTS withdrawals (
  id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'rejected', 'paid')),
  method TEXT NOT NULL DEFAULT 'bank_transfer',
  destination TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  requested_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,
  paid_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS withdrawals_worker_idx
  ON withdrawals(worker_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS withdrawals_status_idx
  ON withdrawals(status, requested_at DESC);

-- Singleton platform configuration. The daily allocation is a hard ceiling of
-- one or two WhatsApp messages per connected account per 24 hours.
CREATE TABLE IF NOT EXISTS platform_settings (
  id TEXT PRIMARY KEY,
  daily_message_mode INTEGER NOT NULL DEFAULT 1
    CHECK (daily_message_mode IN (1, 2)),
  reward_per_message_kobo INTEGER NOT NULL DEFAULT 10000
    CHECK (reward_per_message_kobo >= 0),
  minimum_withdrawal_kobo INTEGER NOT NULL DEFAULT 50000
    CHECK (minimum_withdrawal_kobo >= 0),
  messaging_paused INTEGER NOT NULL DEFAULT 0
    CHECK (messaging_paused IN (0, 1)),
  batch_size INTEGER NOT NULL DEFAULT 25 CHECK (batch_size BETWEEN 1 AND 200),
  max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 10),
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO platform_settings
  (id, daily_message_mode, reward_per_message_kobo, minimum_withdrawal_kobo,
   messaging_paused, batch_size, max_attempts, updated_at)
VALUES ('default', 1, 10000, 50000, 0, 25, 3, '1970-01-01T00:00:00.000Z');

-- A short advisory lock keeps overlapping scheduler ticks from double work.
CREATE TABLE IF NOT EXISTS runtime_locks (
  name TEXT PRIMARY KEY,
  holder TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
