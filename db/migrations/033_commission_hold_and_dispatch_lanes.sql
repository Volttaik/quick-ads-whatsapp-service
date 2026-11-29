-- ============================================================================
-- 033: hold commissions until delivery starts, and give every cohort a lane
--
-- Affiliates
--   A commission is now recorded as 'held' when the customer's payment is
--   verified. It only becomes 'available' (and therefore withdrawable) once the
--   campaign actually starts delivering — the first message WhatsApp accepts
--   for that advertisement. Existing rows are backfilled from delivery history,
--   so a commission tied to an advertisement that never sent anything is held
--   rather than silently paid out.
--
-- Dispatch lanes
--   A cohort now owns an advertisement until that advertisement has no queued
--   work left. The assignment is stored here instead of being recomputed from
--   queue order on every tick, so a cohort cannot drift onto another campaign
--   mid-cycle because a busier advertisement finished first.
-- ============================================================================

CREATE TABLE affiliate_commissions_next (
  id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL UNIQUE,
  advertisement_id TEXT NOT NULL,
  order_amount_kobo INTEGER NOT NULL,
  rate_bps INTEGER NOT NULL,
  commission_kobo INTEGER NOT NULL CHECK (commission_kobo >= 0),
  status TEXT NOT NULL DEFAULT 'held'
    CHECK (status IN ('held', 'available', 'reversed')),
  created_at TEXT NOT NULL,
  released_at TEXT
);

INSERT INTO affiliate_commissions_next
  (id, worker_id, customer_id, order_id, advertisement_id, order_amount_kobo,
   rate_bps, commission_kobo, status, created_at, released_at)
SELECT c.id,
       c.worker_id,
       c.customer_id,
       c.order_id,
       c.advertisement_id,
       c.order_amount_kobo,
       c.rate_bps,
       c.commission_kobo,
       CASE
         WHEN c.status = 'reversed' THEN 'reversed'
         WHEN EXISTS (
           SELECT 1 FROM delivery_messages d
            WHERE d.advertisement_id = c.advertisement_id
              AND d.status IN ('submitted', 'accepted', 'delivered', 'read', 'unknown')
         ) THEN 'available'
         ELSE 'held'
       END,
       c.created_at,
       CASE
         WHEN c.status = 'reversed' THEN NULL
         WHEN EXISTS (
           SELECT 1 FROM delivery_messages d
            WHERE d.advertisement_id = c.advertisement_id
              AND d.status IN ('submitted', 'accepted', 'delivered', 'read', 'unknown')
         ) THEN c.created_at
         ELSE NULL
       END
  FROM affiliate_commissions c;

DROP TABLE affiliate_commissions;
ALTER TABLE affiliate_commissions_next RENAME TO affiliate_commissions;

CREATE INDEX IF NOT EXISTS affiliate_commissions_worker_idx
  ON affiliate_commissions(worker_id, created_at DESC);
CREATE INDEX IF NOT EXISTS affiliate_commissions_customer_idx
  ON affiliate_commissions(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS affiliate_commissions_advertisement_idx
  ON affiliate_commissions(advertisement_id)
  WHERE status = 'held';

CREATE TABLE IF NOT EXISTS dispatch_assignments (
  cohort INTEGER PRIMARY KEY,
  advertisement_id TEXT NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
  assigned_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS dispatch_assignments_advertisement_idx
  ON dispatch_assignments(advertisement_id);
