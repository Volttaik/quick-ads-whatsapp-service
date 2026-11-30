-- ============================================================================
-- 035: per-advertisement pacing windows, connected-number welcome, clean slate
--
-- Pacing
--   A connected account now sends at most one message per advertisement inside
--   a six-to-twelve hour window. The window is six hours while the fleet is
--   free and widens to twelve as more advertisements compete for the same
--   accounts. The order keeps `projected_finish_at`, the honest estimate that
--   moves earlier as more workers connect and later when capacity is busy.
--
-- Welcome
--   `welcome_sent_at` lets the runtime welcome a newly linked number exactly
--   once, with that worker's affiliate link.
--
-- Cleanup
--   Every statement below is idempotent and repairs a known inconsistency. No
--   payment, delivery or consent record is deleted.
-- ============================================================================

ALTER TABLE whatsapp_accounts ADD COLUMN welcome_sent_at TEXT;
ALTER TABLE advertisement_orders ADD COLUMN projected_finish_at TEXT;

-- The cooldown lookup runs for every candidate message.
CREATE INDEX IF NOT EXISTS delivery_messages_account_ad_idx
  ON delivery_messages(worker_account_id, advertisement_id, submitted_at);

-- One group of workers per waiting advertisement, up to five.
UPDATE platform_settings SET dispatch_groups = 5 WHERE dispatch_groups < 5;

-- Every worker has an affiliate code, including workers created before 032.
UPDATE users
   SET referral_code = lower(hex(randomblob(4)))
 WHERE role = 'worker' AND (referral_code IS NULL OR referral_code = '');

-- A worker can hold only one live link to the same number. A duplicate (from a
-- racing request) is retired instead of being left to send twice.
UPDATE whatsapp_accounts
   SET status = 'disconnected', qr = '', qr_expires_at = NULL, pairing_code = '',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE status <> 'disconnected' AND phone_number <> ''
   AND rowid NOT IN (
     SELECT MIN(rowid) FROM whatsapp_accounts
      WHERE status <> 'disconnected' AND phone_number <> ''
      GROUP BY worker_id, phone_number
   );

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_accounts_worker_phone_idx
  ON whatsapp_accounts(worker_id, phone_number)
  WHERE status <> 'disconnected' AND phone_number <> '';

-- A send interrupted by a restart is parked, never retried: the message may
-- already have reached WhatsApp and a duplicate is worse than an honest gap.
UPDATE delivery_messages
   SET status = 'unknown', provider_status = 'unknown',
       error = 'The previous send was not confirmed; it was not retried to avoid a duplicate.',
       next_attempt_at = NULL,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE channel = 'whatsapp' AND status = 'submitting'
   AND COALESCE(last_attempt_at, created_at)
       < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 minutes');

-- An expired QR stops being shown; the runtime requests a fresh one.
UPDATE whatsapp_accounts
   SET status = 'connecting', qr = '', qr_expires_at = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE status = 'qr' AND qr_expires_at IS NOT NULL
   AND qr_expires_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now');

-- A lane only ever points at a real advertisement and a real group number.
DELETE FROM dispatch_assignments
 WHERE advertisement_id NOT IN (SELECT id FROM advertisements)
    OR cohort < 1 OR cohort > 5;

-- Advisory locks are short-lived; a stale one is also taken over by the next
-- scheduler tick. Removed here so the table never accumulates dead rows.
DELETE FROM runtime_locks
 WHERE expires_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day');

-- Every number the platform already knows joins its directory.
INSERT INTO platform_contacts
  (id, phone, display_name, source, user_id, appearances, first_seen_at, last_seen_at, created_at, updated_at)
SELECT lower(hex(randomblob(16))), a.phone, a.display_name, 'audience', NULL, 1,
       COALESCE(a.first_interacted_at, a.created_at),
       COALESCE(a.last_interaction_at, a.created_at),
       a.created_at, a.updated_at
  FROM whatsapp_audience a
 WHERE a.phone <> '' AND length(a.phone) >= 7
ON CONFLICT(phone) DO NOTHING;

-- Rows without a usable number are not a directory entry.
DELETE FROM platform_contacts WHERE phone = '' OR length(phone) < 7;
