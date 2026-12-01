import 'server-only';

import { ApiError } from '@/lib/api';
import { all, isoNow, newId, one, run } from '@/lib/db/client';
import { hashPassword, normalizeEmail } from '@/lib/auth/session';
import { getPlatformSettings } from '@/lib/db/platform-settings';
import { ensureReferralCode } from '@/lib/db/affiliates';
import { rememberContact } from '@/lib/db/contacts';

/**
 * WhatsApp service workers and their money.
 *
 * Accounts, earnings and withdrawals all belong to the same database as the
 * advertising platform. Balances are always calculated from the auditable
 * ledger and withdrawal rows on the server, never from client arithmetic.
 */

export type WorkerAccount = {
  id: string;
  label: string;
  phoneNumber: string;
  status: 'connecting' | 'qr' | 'connected' | 'disconnected' | 'error';
  /** How this account is being linked. */
  method: 'qr' | 'pairing';
  qr: string;
  qrExpiresAt: string | null;
  /** Eight-character code to type on the phone, when pairing was chosen. */
  pairingCode: string;
  /** The number being linked, kept visible until it connects. */
  linkPhone: string;
  lastConnectedAt: string | null;
  lastError: string;
  messagesSent: number;
  /** Dispatch cohort assigned by the delivery runtime (1-based, 0 = pending). */
  group: number;
  createdAt: string;
};

type AccountRow = {
  id: string;
  worker_id: string;
  label: string;
  phone_number: string;
  status: WorkerAccount['status'];
  qr: string;
  qr_expires_at: string | null;
  pairing_method: string;
  pairing_phone: string;
  pairing_code: string;
  last_connected_at: string | null;
  last_error: string;
  messages_sent: number;
  dispatch_group: number;
  created_at: string;
};

/**
 * An international WhatsApp number, digits only.
 *
 * A Nigerian number is often typed the way the phone shows it (0803 123
 * 4567) or with a 00 prefix. WhatsApp only accepts the full country code, so
 * both forms are cleaned up before the number is stored or paired.
 */
export function normalizeWhatsappNumber(value: string) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = `234${digits.slice(1)}`;
  if (digits.startsWith('2340')) digits = `234${digits.slice(4)}`;
  return digits;
}

export function serializeAccount(row: AccountRow, includeQr = false): WorkerAccount {
  return {
    id: row.id,
    label: row.label,
    phoneNumber: row.phone_number,
    status: row.status,
    method: row.pairing_method === 'pairing' ? 'pairing' : 'qr',
    // The image is kept while the socket reopens underneath it, so the panel
    // never blanks between references. It is cleared once the link finishes.
    qr: includeQr && row.status !== 'connected' ? row.qr : '',
    qrExpiresAt: includeQr ? row.qr_expires_at : null,
    pairingCode: includeQr && row.status !== 'connected' ? row.pairing_code : '',
    linkPhone: row.pairing_phone || '',
    lastConnectedAt: row.last_connected_at,
    lastError: row.last_error,
    messagesSent: Number(row.messages_sent) || 0,
    group: Number(row.dispatch_group) || 0,
    createdAt: row.created_at,
  };
}

export async function listWorkerAccounts(workerId: string, includeQr = true) {
  const rows = await all<AccountRow>(
    "SELECT * FROM whatsapp_accounts WHERE worker_id = ? AND status <> 'disconnected' ORDER BY created_at ASC",
    [workerId],
  );
  return rows.map((row) => serializeAccount(row, includeQr));
}

/**
 * Starts a WhatsApp link.
 *
 * The worker never "adds" an account: they enter the phone number of the
 * WhatsApp account they want to link and choose how to link it. The row is
 * created in `connecting` state and the Baileys runtime picks it up on its
 * next tick, producing either a QR image or a pairing code.
 */
export async function createWorkerAccount(
  workerId: string,
  input: { phone?: string; method: 'qr' | 'pairing'; label?: string },
) {
  const method = input.method === 'pairing' ? 'pairing' : 'qr';
  // An international number: 7–15 digits, never a local trunk zero.
  const phone = normalizeWhatsappNumber(input.phone || '');
  // A QR code is scanned with the phone itself, so the number is only learned
  // when the device links. A pairing code is typed on the phone, so that
  // number has to be known before the code can be issued.
  const malformed = phone.length < 7 || phone.length > 15;
  if (malformed && (method === 'pairing' || phone.length > 0)) {
    throw new ApiError(422, 'Enter the WhatsApp number with its country code.');
  }
  const count = await one<{ total: number }>(
    "SELECT COUNT(*) AS total FROM whatsapp_accounts WHERE worker_id = ? AND status <> 'disconnected'",
    [workerId],
  );
  if (Number(count?.total) >= 10) {
    throw new ApiError(409, 'You already have the maximum of 10 connected accounts.');
  }
  const now = isoNow();
  // The same number cannot be linked twice. A number that is still linking is
  // restarted instead of refused: its pairing code may simply have expired.
  const duplicate = phone
    ? await one<{ id: string; status: string }>(
        `SELECT id, status FROM whatsapp_accounts
          WHERE worker_id = ? AND status <> 'disconnected'
            AND (pairing_phone = ? OR phone_number = ?)`,
        [workerId, phone, phone],
      )
    : null;
  if (duplicate) {
    if (duplicate.status === 'connected') {
      throw new ApiError(409, 'That WhatsApp number is already connected to your account.');
    }
    await run(
      `UPDATE whatsapp_accounts
          SET status = 'connecting', pairing_method = ?, pairing_code = '', qr = '',
              qr_expires_at = NULL, last_error = '', updated_at = ?
        WHERE id = ?`,
      [method, now, duplicate.id],
    );
    const restarted = await one<AccountRow>('SELECT * FROM whatsapp_accounts WHERE id = ?', [duplicate.id]);
    return serializeAccount(restarted!, true);
  }

  const id = newId();
  await run(
    `INSERT INTO whatsapp_accounts
      (id, worker_id, label, status, pairing_phone, pairing_method, pairing_code, created_at, updated_at)
     VALUES (?, ?, ?, 'connecting', ?, ?, '', ?, ?)`,
    [
      id,
      workerId,
      (input.label || '').slice(0, 80) ||
        (phone ? `WhatsApp …${phone.slice(-4)}` : 'WhatsApp account'),
      phone,
      method,
      now,
      now,
    ],
  );
  // The connected number joins the platform directory, whoever it belongs to.
  if (phone) {
    await rememberContact({ phone, name: input.label || '', source: 'worker_account', userId: workerId });
  }
  const row = await one<AccountRow>('SELECT * FROM whatsapp_accounts WHERE id = ?', [id]);
  return serializeAccount(row!, true);
}

/**
 * Asks WhatsApp for a fresh pairing code for an account that is still linking.
 *
 * A pairing code expires after a few minutes. Clearing it here returns the
 * account to `connecting`, and the delivery runtime notices the empty code and
 * requests a new one, which the dashboard then polls into view.
 */
export async function refreshPairingCode(workerId: string, accountId: string) {
  const row = await one<AccountRow>(
    'SELECT * FROM whatsapp_accounts WHERE id = ? AND worker_id = ?',
    [accountId, workerId],
  );
  if (!row) throw new ApiError(404, 'Account not found.');
  if (row.status === 'connected') throw new ApiError(409, 'That WhatsApp account is already connected.');
  if (row.pairing_method !== 'pairing') {
    throw new ApiError(409, 'That account is linking with a QR code.');
  }
  await run(
    `UPDATE whatsapp_accounts
        SET status = 'connecting', pairing_code = '', qr = '', qr_expires_at = NULL,
            last_error = '', updated_at = ?
      WHERE id = ?`,
    [isoNow(), accountId],
  );
  const fresh = await one<AccountRow>('SELECT * FROM whatsapp_accounts WHERE id = ?', [accountId]);
  return serializeAccount(fresh!, true);
}

/**
 * Starts a link again from scratch.
 *
 * A link attempt can end with credentials WhatsApp no longer accepts (the
 * phone removed the device, an earlier attempt was abandoned, or the number was
 * rate-limited). Nothing on the dashboard could recover from that, so the
 * worker gets one clear action: start over. It stamps `link_reset_at`, and the
 * runtime drops that session, forgets its stored credentials and registers the
 * device afresh, producing a new QR image or a new pairing code.
 */
export async function resetWorkerLink(workerId: string, accountId: string) {
  const row = await one<AccountRow>(
    'SELECT * FROM whatsapp_accounts WHERE id = ? AND worker_id = ?',
    [accountId, workerId],
  );
  if (!row) throw new ApiError(404, 'Account not found.');
  if (row.status === 'connected') {
    throw new ApiError(409, 'That WhatsApp account is already connected.');
  }
  const now = isoNow();
  await run(
    `UPDATE whatsapp_accounts
        SET status = 'connecting', qr = '', qr_expires_at = NULL, pairing_code = '',
            pairing_requested_at = NULL, last_error = '', link_reset_at = ?, updated_at = ?
      WHERE id = ? AND worker_id = ?`,
    [now, now, accountId, workerId],
  );
  const fresh = await one<AccountRow>('SELECT * FROM whatsapp_accounts WHERE id = ?', [accountId]);
  return serializeAccount(fresh!, true);
}

export async function disconnectWorkerAccount(workerId: string, accountId: string) {
  const result = await run(
    `UPDATE whatsapp_accounts
        SET status = 'disconnected', qr = '', qr_expires_at = NULL, updated_at = ?
      WHERE id = ? AND worker_id = ?`,
    [isoNow(), accountId, workerId],
  );
  if (Number(result.rowsAffected) === 0) throw new ApiError(404, 'Account not found.');
  return { ok: true };
}

export type WorkerTotals = {
  accounts: number;
  connectedAccounts: number;
  messagesSent: number;
  delivered: number;
  earnedKobo: number;
  committedKobo: number;
  availableKobo: number;
  /** Commission earned from customers this worker introduced. */
  affiliateKobo: number;
};

export async function workerTotals(workerId: string): Promise<WorkerTotals> {
  const [accounts, delivery, money] = await Promise.all([
    one<{ total: number; connected: number }>(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'connected' THEN 1 ELSE 0 END), 0) AS connected
         FROM whatsapp_accounts WHERE worker_id = ? AND status <> 'disconnected'`,
      [workerId],
    ),
    one<{ sent: number; delivered: number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN status IN ('submitted','accepted','delivered') THEN 1 ELSE 0 END), 0) AS sent,
         COALESCE(SUM(CASE WHEN status = 'delivered' AND verified_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS delivered
       FROM delivery_messages WHERE worker_id = ? AND channel = 'whatsapp'`,
      [workerId],
    ),
    one<{ earned: number; committed: number; affiliate: number }>(
      `SELECT
         COALESCE((SELECT SUM(amount_kobo) FROM worker_ledger WHERE worker_id = ?), 0) AS earned,
         COALESCE((SELECT SUM(amount_kobo) FROM withdrawals
                    WHERE worker_id = ? AND status IN ('requested','approved','paid')), 0) AS committed,
         COALESCE((SELECT SUM(commission_kobo) FROM affiliate_commissions
                    WHERE worker_id = ? AND status = 'available'), 0) AS affiliate`,
      [workerId, workerId, workerId],
    ),
  ]);
  const earned = Number(money?.earned) || 0;
  const affiliate = Number(money?.affiliate) || 0;
  const committed = Number(money?.committed) || 0;
  return {
    accounts: Number(accounts?.total) || 0,
    connectedAccounts: Number(accounts?.connected) || 0,
    messagesSent: Number(delivery?.sent) || 0,
    delivered: Number(delivery?.delivered) || 0,
    earnedKobo: earned + affiliate,
    committedKobo: committed,
    availableKobo: Math.max(0, earned + affiliate - committed),
    affiliateKobo: affiliate,
  };
}

export type WorkerWithdrawal = {
  id: string;
  amountKobo: number;
  status: 'requested' | 'approved' | 'rejected' | 'paid';
  method: string;
  destination: string;
  note: string;
  requestedAt: string;
  decidedAt: string | null;
  paidAt: string | null;
};

type WithdrawalRow = {
  id: string;
  amount_kobo: number;
  status: WorkerWithdrawal['status'];
  method: string;
  destination: string;
  note: string;
  requested_at: string;
  decided_at: string | null;
  paid_at: string | null;
};

function serializeWithdrawal(row: WithdrawalRow): WorkerWithdrawal {
  return {
    id: row.id,
    amountKobo: Number(row.amount_kobo) || 0,
    status: row.status,
    method: row.method,
    destination: row.destination,
    note: row.note,
    requestedAt: row.requested_at,
    decidedAt: row.decided_at,
    paidAt: row.paid_at,
  };
}

export async function listWorkerWithdrawals(workerId: string) {
  const rows = await all<WithdrawalRow>(
    'SELECT * FROM withdrawals WHERE worker_id = ? ORDER BY requested_at DESC LIMIT 50',
    [workerId],
  );
  return rows.map(serializeWithdrawal);
}

export async function requestWithdrawal(
  workerId: string,
  input: { amountKobo: number; destination: string; method?: string },
) {
  const settings = await getPlatformSettings();
  const amount = Math.round(Number(input.amountKobo) || 0);
  if (amount <= 0) throw new ApiError(422, 'Enter the amount you want to withdraw.');
  if (amount < settings.minimumWithdrawalKobo) {
    throw new ApiError(
      422,
      `The minimum withdrawal is ₦${(settings.minimumWithdrawalKobo / 100).toLocaleString('en-NG')}.`,
    );
  }
  const destination = String(input.destination || '').trim().slice(0, 200);
  if (destination.length < 5) {
    throw new ApiError(422, 'Enter the bank account or payment details for the transfer.');
  }
  const totals = await workerTotals(workerId);
  if (amount > totals.availableKobo) {
    throw new ApiError(422, 'That amount is more than your available balance.');
  }
  const now = isoNow();
  const id = newId();
  await run(
    `INSERT INTO withdrawals
      (id, worker_id, amount_kobo, status, method, destination, requested_at, updated_at)
     VALUES (?, ?, ?, 'requested', ?, ?, ?, ?)`,
    [
      id,
      workerId,
      amount,
      String(input.method || 'bank_transfer').slice(0, 40),
      destination,
      now,
      now,
    ],
  );
  return { id, amountKobo: amount, status: 'requested' as const };
}

export async function createWorker(input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}) {
  const name = String(input.name || '').trim().slice(0, 80);
  const email = normalizeEmail(input.email || '');
  const password = String(input.password || '');
  if (name.length < 2) throw new ApiError(422, 'Enter the worker’s name.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ApiError(422, 'Enter a valid service email.');
  if (password.length < 8) throw new ApiError(422, 'The service password must be at least 8 characters.');
  const existing = await one<{ id: string }>('SELECT id FROM users WHERE email = ?', [email]);
  if (existing) throw new ApiError(409, 'An account with that email already exists.');
  const now = isoNow();
  const id = newId();
  await run(
    `INSERT INTO users
      (id, email, password_hash, name, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'worker', ?, ?)`,
    [id, email, await hashPassword(password), name, now, now],
  );
  // Every worker can invite customers and earn a share of their ad spend.
  await ensureReferralCode(id);
  await rememberContact({ phone: input.phone || '', name, source: 'worker', userId: id });
  return { id, name, email };
}

export type WorkerRecord = {
  id: string;
  name: string;
  email: string;
  suspended: boolean;
  createdAt: string;
  accounts: number;
  connectedAccounts: number;
  delivered: number;
  earnedKobo: number;
  availableKobo: number;
  pendingWithdrawals: number;
};

type WorkerRow = {
  id: string;
  name: string;
  email: string;
  suspended_at: string | null;
  created_at: string;
  accounts: number;
  connected: number;
  delivered: number;
  earned: number;
  committed: number;
  pending: number;
};

export async function listWorkers(): Promise<WorkerRecord[]> {
  const rows = await all<WorkerRow>(
    `SELECT u.id, u.name, u.email, u.suspended_at, u.created_at,
       (SELECT COUNT(*) FROM whatsapp_accounts a
         WHERE a.worker_id = u.id AND a.status <> 'disconnected') AS accounts,
       (SELECT COUNT(*) FROM whatsapp_accounts a
         WHERE a.worker_id = u.id AND a.status = 'connected') AS connected,
       (SELECT COUNT(*) FROM delivery_messages d
         WHERE d.worker_id = u.id AND d.status = 'delivered' AND d.verified_at IS NOT NULL) AS delivered,
       COALESCE((SELECT SUM(l.amount_kobo) FROM worker_ledger l WHERE l.worker_id = u.id), 0)
         + COALESCE((SELECT SUM(c.commission_kobo) FROM affiliate_commissions c
                      WHERE c.worker_id = u.id AND c.status = 'available'), 0) AS earned,
       COALESCE((SELECT SUM(w.amount_kobo) FROM withdrawals w
                  WHERE w.worker_id = u.id AND w.status IN ('requested','approved','paid')), 0) AS committed,
       COALESCE((SELECT SUM(CASE WHEN w.status = 'requested' THEN 1 ELSE 0 END)
                   FROM withdrawals w WHERE w.worker_id = u.id), 0) AS pending
     FROM users u
     WHERE u.role = 'worker'
     ORDER BY u.created_at DESC`,
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    suspended: Boolean(row.suspended_at),
    createdAt: row.created_at,
    accounts: Number(row.accounts) || 0,
    connectedAccounts: Number(row.connected) || 0,
    delivered: Number(row.delivered) || 0,
    earnedKobo: Number(row.earned) || 0,
    availableKobo: Math.max(0, (Number(row.earned) || 0) - (Number(row.committed) || 0)),
    pendingWithdrawals: Number(row.pending) || 0,
  }));
}

export async function updateWorker(
  workerId: string,
  input: { name?: string; email?: string; password?: string; suspended?: boolean },
) {
  const worker = await one<{ id: string; role: string }>('SELECT id, role FROM users WHERE id = ?', [workerId]);
  if (!worker || worker.role !== 'worker') throw new ApiError(404, 'Service worker not found.');
  const now = isoNow();
  if (typeof input.name === 'string') {
    const name = input.name.trim().slice(0, 80);
    if (name.length < 2) throw new ApiError(422, 'Enter the worker’s name.');
    await run('UPDATE users SET name = ?, updated_at = ? WHERE id = ?', [name, now, workerId]);
  }
  if (typeof input.email === 'string') {
    const email = normalizeEmail(input.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ApiError(422, 'Enter a valid service email.');
    const other = await one<{ id: string }>('SELECT id FROM users WHERE email = ? AND id <> ?', [email, workerId]);
    if (other) throw new ApiError(409, 'An account with that email already exists.');
    await run('UPDATE users SET email = ?, updated_at = ? WHERE id = ?', [email, now, workerId]);
  }
  if (typeof input.password === 'string' && input.password.length > 0) {
    if (input.password.length < 8) throw new ApiError(422, 'The service password must be at least 8 characters.');
    await run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [
      await hashPassword(input.password),
      now,
      workerId,
    ]);
  }
  if (typeof input.suspended === 'boolean') {
    await run('UPDATE users SET suspended_at = ?, updated_at = ? WHERE id = ?', [
      input.suspended ? now : null,
      now,
      workerId,
    ]);
    if (input.suspended) {
      await run(
        `UPDATE whatsapp_accounts SET status = 'disconnected', qr = '', updated_at = ?
          WHERE worker_id = ? AND status <> 'disconnected'`,
        [now, workerId],
      );
    }
  }
  return { ok: true };
}

export async function listAllWithdrawals() {
  const rows = await all<
    WithdrawalRow & { worker_name: string; worker_email: string }
  >(
    `SELECT w.*, u.name AS worker_name, u.email AS worker_email
       FROM withdrawals w JOIN users u ON u.id = w.worker_id
      ORDER BY CASE w.status WHEN 'requested' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
               w.requested_at DESC
      LIMIT 100`,
  );
  return rows.map((row) => ({
    ...serializeWithdrawal(row),
    workerName: row.worker_name,
    workerEmail: row.worker_email,
  }));
}

/** Administrator decision. Every transition is forward-only. */
export async function decideWithdrawal(
  adminId: string,
  withdrawalId: string,
  action: 'approve' | 'reject' | 'paid',
  note = '',
) {
  const now = isoNow();
  const next = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'paid';
  const allowedFrom = action === 'paid' ? ['approved'] : ['requested'];
  const result = await run(
    `UPDATE withdrawals
        SET status = ?, note = CASE WHEN ? <> '' THEN ? ELSE note END,
            decided_at = COALESCE(decided_at, ?), decided_by = COALESCE(decided_by, ?),
            paid_at = CASE WHEN ? = 'paid' THEN ? ELSE paid_at END, updated_at = ?
      WHERE id = ? AND status IN (${allowedFrom.map(() => '?').join(',')})`,
    [
      next,
      note,
      note.slice(0, 500),
      now,
      adminId,
      next,
      now,
      now,
      withdrawalId,
      ...allowedFrom,
    ],
  );
  if (Number(result.rowsAffected) === 0) {
    throw new ApiError(409, 'That withdrawal cannot move to this status.');
  }
  return { ok: true, status: next };
}

/** Counts used by the administration dashboard. Every number is from the DB. */
export async function platformCounts() {
  const row = await one<{
    workers: number;
    accounts: number;
    connected: number;
    delivered: number;
    sent: number;
    failed: number;
    rewards: number;
    affiliates: number;
    affiliate_orders: number;
    withdrawals_open: number;
    ads_total: number;
    ads_pending: number;
    contacts: number;
  }>(
    `SELECT
      (SELECT COUNT(*) FROM users WHERE role = 'worker') AS workers,
      (SELECT COUNT(*) FROM whatsapp_accounts WHERE status <> 'disconnected') AS accounts,
      (SELECT COUNT(*) FROM whatsapp_accounts WHERE status = 'connected') AS connected,
      (SELECT COUNT(*) FROM delivery_messages WHERE channel = 'whatsapp' AND status = 'delivered' AND verified_at IS NOT NULL) AS delivered,
      (SELECT COUNT(*) FROM delivery_messages WHERE channel = 'whatsapp' AND status IN ('submitted','accepted','delivered')) AS sent,
      (SELECT COUNT(*) FROM delivery_messages WHERE channel = 'whatsapp' AND status IN ('failed','rejected')) AS failed,
      COALESCE((SELECT SUM(amount_kobo) FROM worker_ledger), 0) AS rewards,
      COALESCE((SELECT SUM(commission_kobo) FROM affiliate_commissions WHERE status = 'available'), 0) AS affiliates,
      (SELECT COUNT(*) FROM affiliate_commissions) AS affiliate_orders,
      (SELECT COUNT(*) FROM withdrawals WHERE status IN ('requested','approved')) AS withdrawals_open,
      (SELECT COUNT(*) FROM advertisements WHERE archived_at IS NULL) AS ads_total,
      (SELECT COUNT(*) FROM advertisement_submissions WHERE status = 'pending') AS ads_pending,
      (SELECT COUNT(*) FROM platform_contacts) AS contacts`,
  );
  return {
    workers: Number(row?.workers) || 0,
    accounts: Number(row?.accounts) || 0,
    connectedAccounts: Number(row?.connected) || 0,
    delivered: Number(row?.delivered) || 0,
    sent: Number(row?.sent) || 0,
    failed: Number(row?.failed) || 0,
    rewardKobo: Number(row?.rewards) || 0,
    affiliateKobo: Number(row?.affiliates) || 0,
    affiliateOrders: Number(row?.affiliate_orders) || 0,
    openWithdrawals: Number(row?.withdrawals_open) || 0,
    advertisements: Number(row?.ads_total) || 0,
    pendingAdvertisements: Number(row?.ads_pending) || 0,
    /** Every distinct phone number the platform has stored. */
    contacts: Number(row?.contacts) || 0,
  };
}
