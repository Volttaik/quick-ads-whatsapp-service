-- ============================================================================
-- 032: worker affiliates and grouped dispatch
--
-- Affiliates
--   Every worker has a referral code. A customer who signs up with that code is
--   permanently linked to the worker. When that customer's advertisement is
--   paid for, a commission of `affiliate_rate_bps` (50% by default) is recorded
--   against the order. Nothing is pooled and nothing is split: each worker
--   earns on exactly the customers they brought, so volume is what grows the
--   balance. UNIQUE(order_id) makes a replayed payment callback idempotent.
--
-- Dispatch groups
--   Connected accounts are divided into `dispatch_groups` cohorts. Each cohort
--   works one waiting advertisement at a time, so several paid campaigns move
--   forward in parallel instead of one campaign consuming the whole fleet.
--   `dispatch_group` is the account's current cohort, refreshed by the runtime.
-- ============================================================================

ALTER TABLE platform_settings ADD COLUMN affiliate_rate_bps INTEGER NOT NULL DEFAULT 5000
  CHECK (affiliate_rate_bps BETWEEN 0 AND 10000);
ALTER TABLE platform_settings ADD COLUMN dispatch_groups INTEGER NOT NULL DEFAULT 2
  CHECK (dispatch_groups BETWEEN 1 AND 5);

UPDATE platform_settings
   SET affiliate_rate_bps = 5000,
       dispatch_groups = CASE WHEN dispatch_groups < 1 THEN 1 ELSE dispatch_groups END,
       updated_at = updated_at
 WHERE id = 'default';

-- The affiliate identity. Customers keep a NULL code; workers always have one.
ALTER TABLE users ADD COLUMN referral_code TEXT;
ALTER TABLE users ADD COLUMN referred_by_worker_id TEXT;

UPDATE users
   SET referral_code = lower(hex(randomblob(4)))
 WHERE role = 'worker' AND referral_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_referral_code_idx
  ON users(referral_code) WHERE referral_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_referred_by_idx
  ON users(referred_by_worker_id) WHERE referred_by_worker_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS affiliate_commissions (
  id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL UNIQUE,
  advertisement_id TEXT NOT NULL,
  -- What the customer actually paid, and the rate that was in force at the time.
  order_amount_kobo INTEGER NOT NULL,
  rate_bps INTEGER NOT NULL,
  commission_kobo INTEGER NOT NULL CHECK (commission_kobo >= 0),
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'reversed')),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS affiliate_commissions_worker_idx
  ON affiliate_commissions(worker_id, created_at DESC);
CREATE INDEX IF NOT EXISTS affiliate_commissions_customer_idx
  ON affiliate_commissions(customer_id, created_at DESC);

-- The cohort an account is currently assigned to. 0 means "unassigned" and is
-- refreshed by the delivery runtime on its next dispatch cycle.
ALTER TABLE whatsapp_accounts ADD COLUMN dispatch_group INTEGER NOT NULL DEFAULT 0;
ALTER TABLE whatsapp_accounts ADD COLUMN last_dispatch_at TEXT;
