'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Megaphone,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Smartphone,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { EmptyState, ListRow, Segmented, StatTile } from '@/components/ui';
import { formatNaira } from '@/lib/packages';

type Worker = {
  id: string;
  name: string;
  email: string;
  suspended: boolean;
  accounts: number;
  connectedAccounts: number;
  delivered: number;
  earnedKobo: number;
  availableKobo: number;
  pendingWithdrawals: number;
};

type Withdrawal = {
  id: string;
  workerName: string;
  workerEmail: string;
  amountKobo: number;
  status: 'requested' | 'approved' | 'rejected' | 'paid';
  method: string;
  destination: string;
  requestedAt: string;
};

type Ad = {
  id: string;
  title: string;
  status: string;
  approvalStatus: string;
  paused: boolean;
  ownerName: string;
  ownerEmail: string;
  targetReach: number;
  delivered: number;
  failed: number;
};

type FailedDelivery = {
  id: string;
  phone: string;
  error: string;
  title: string;
  workerName: string | null;
  at: string;
};

type ConnectedAccount = {
  id: string;
  label: string;
  phoneNumber: string;
  status: string;
  lastError: string;
  messagesSent: number;
  workerName: string;
  workerEmail: string;
};

type Overview = {
  counts: {
    workers: number;
    accounts: number;
    connectedAccounts: number;
    delivered: number;
    sent: number;
    failed: number;
    rewardKobo: number;
    affiliateKobo: number;
    affiliateOrders: number;
    openWithdrawals: number;
    advertisements: number;
    pendingAdvertisements: number;
    contacts: number;
  };
  settings: {
    dailyMessageMode: 1 | 2;
    rewardPerMessageKobo: number;
    minimumWithdrawalKobo: number;
    messagingPaused: boolean;
    batchSize: number;
    affiliateRateBps: number;
    dispatchGroups: number;
  };
  affiliates: {
    commissionKobo: number;
    heldKobo: number;
    orders: number;
    workers: number;
    top: { id: string; name: string; code: string; buyers: number; earnedKobo: number }[];
  };
  workers: Worker[];
  withdrawals: Withdrawal[];
  queue: { total: number; queued: number; submitting: number; submitted: number; delivered: number; failed: number; unknown: number };
  audience: { subscribed: number; pending: number; unsubscribed: number };
  ads: Ad[];
  failedDeliveries: FailedDelivery[];
  accounts: ConnectedAccount[];
};

const money = (kobo: number) => formatNaira(Math.round(kobo || 0) / 100);

type SectionKey = 'overview' | 'workers' | 'adverts' | 'payouts' | 'accounts' | 'settings';
type Confirm = { title: string; body: string; label: string; danger?: boolean; run: () => Promise<void> };

/** Mobile-first administration: six sections, each with one job. */
export default function AdminDashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<SectionKey>('overview');
  const [search, setSearch] = useState('');
  const [adFilter, setAdFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [payoutFilter, setPayoutFilter] = useState<'all' | 'requested' | 'approved' | 'paid' | 'rejected'>('all');
  const [workerFormOpen, setWorkerFormOpen] = useState(false);
  const [workerForm, setWorkerForm] = useState({ name: '', email: '', password: '' });
  const [passwordTarget, setPasswordTarget] = useState<Worker | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [adTarget, setAdTarget] = useState<Ad | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/overview', { cache: 'no-store' });
      const payload = (await response.json()) as Overview & { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not load the administration dashboard.');
      setData(payload);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load the administration dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const call = async (url: string, method: string, body?: unknown, success = 'Saved.') => {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'The change could not be saved.');
      toast.success(success);
      await load();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The change could not be saved.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const ask = (next: Confirm) => setConfirm(next);
  const runConfirm = async () => {
    if (!confirm) return;
    await confirm.run();
    setConfirm(null);
  };

  const createWorker = async (event: React.FormEvent) => {
    event.preventDefault();
    const created = await call('/api/admin/workers', 'POST', workerForm, 'Service worker created.');
    if (created) {
      setWorkerForm({ name: '', email: '', password: '' });
      setWorkerFormOpen(false);
    }
  };

  const savePassword = async () => {
    if (!passwordTarget) return;
    if (newPassword.trim().length < 8) {
      toast.error('Use at least 8 characters.');
      return;
    }
    const saved = await call(`/api/admin/workers/${passwordTarget.id}`, 'PATCH', { password: newPassword.trim() }, 'Service password updated.');
    if (saved) {
      setPasswordTarget(null);
      setNewPassword('');
    }
  };

  const query = search.trim().toLowerCase();
  const match = (...values: (string | undefined)[]) => !query || values.some((value) => (value || '').toLowerCase().includes(query));

  const workers = useMemo(
    () => (data?.workers || []).filter((worker) => match(worker.name, worker.email)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data?.workers, query],
  );
  const ads = useMemo(
    () =>
      (data?.ads || []).filter(
        (ad) =>
          match(ad.title, ad.ownerName, ad.ownerEmail) &&
          (adFilter === 'all' || ad.approvalStatus === adFilter),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data?.ads, query, adFilter],
  );
  const withdrawals = useMemo(
    () =>
      (data?.withdrawals || []).filter(
        (withdrawal) =>
          match(withdrawal.workerName, withdrawal.workerEmail, withdrawal.destination) &&
          (payoutFilter === 'all' || withdrawal.status === payoutFilter),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data?.withdrawals, query, payoutFilter],
  );
  const accounts = useMemo(
    () => (data?.accounts || []).filter((account) => match(account.workerName, account.workerEmail, account.phoneNumber, account.label)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data?.accounts, query],
  );

  const searchField = (
    <Input
      size="sm"
      radius="lg"
      placeholder="Search"
      value={search}
      onValueChange={setSearch}
      startContent={<Search className="h-4 w-4 text-default-400" />}
      isClearable
      onClear={() => setSearch('')}
      aria-label="Search this section"
    />
  );

  return (
    <div className="flex flex-col gap-5">
      <section className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-primary">Administration</p>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight">Control centre</h1>
          <p className="mt-1 text-sm text-default-500">
            {data?.counts.workers ?? 0} workers · {data?.counts.connectedAccounts ?? 0} connected · {data?.counts.openWithdrawals ?? 0} payouts open
          </p>
        </div>
        <Button isIconOnly size="sm" variant="flat" aria-label="Refresh" onPress={() => void load()}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </Button>
      </section>

      {data?.settings.messagingPaused && (
        <button
          type="button"
          onClick={() => setSection('settings')}
          className="flex items-center gap-3 rounded-large border border-warning-200 bg-warning-50 px-4 py-3 text-left text-sm text-warning-800 dark:border-warning-900/60 dark:bg-warning-950/30 dark:text-warning-300"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="flex-1">Messaging is paused. No new WhatsApp messages are queued.</span>
          <span className="text-xs font-medium underline">Resume</span>
        </button>
      )}

      <Segmented
        ariaLabel="Administration sections"
        value={section}
        onChange={(next) => {
          setSection(next);
          setSearch('');
        }}
        items={[
          { key: 'overview', label: 'Overview' },
          { key: 'workers', label: 'Workers', count: data?.counts.workers },
          { key: 'adverts', label: 'Adverts', count: data?.counts.pendingAdvertisements },
          { key: 'payouts', label: 'Payouts', count: data?.counts.openWithdrawals },
          { key: 'accounts', label: 'Accounts', count: data?.counts.connectedAccounts },
          { key: 'settings', label: 'Settings' },
        ]}
      />

      {section === 'overview' && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatTile icon={<Users />} label="Workers" value={data?.counts.workers ?? 0} />
            <StatTile icon={<Smartphone />} label="Connected" value={data?.counts.connectedAccounts ?? 0} tone="success" />
            <StatTile icon={<CheckCircle2 />} label="Delivered" value={data?.counts.delivered ?? 0} />
            <StatTile icon={<Wallet />} label="Rewards" value={money(data?.counts.rewardKobo ?? 0)} tone="primary" />
          </div>

          {(data?.counts.pendingAdvertisements ?? 0) + (data?.counts.openWithdrawals ?? 0) + (data?.counts.failed ?? 0) > 0 && (
            <div className="grid gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => { setAdFilter('pending'); setSection('adverts'); }}
                className="flex items-center gap-3 rounded-large border border-default-200 bg-content1 p-3 text-left active:scale-[0.99]"
              >
                <Megaphone className="h-5 w-5 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{data?.counts.pendingAdvertisements ?? 0}</p>
                  <p className="text-[11px] text-default-500">adverts awaiting delivery</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => { setPayoutFilter('requested'); setSection('payouts'); }}
                className="flex items-center gap-3 rounded-large border border-default-200 bg-content1 p-3 text-left active:scale-[0.99]"
              >
                <Wallet className="h-5 w-5 text-warning" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{data?.counts.openWithdrawals ?? 0}</p>
                  <p className="text-[11px] text-default-500">withdrawals to review</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setSection('accounts')}
                className="flex items-center gap-3 rounded-large border border-default-200 bg-content1 p-3 text-left active:scale-[0.99]"
              >
                <XCircle className="h-5 w-5 text-danger" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{data?.counts.failed ?? 0}</p>
                  <p className="text-[11px] text-default-500">failed deliveries</p>
                </div>
              </button>
            </div>
          )}

          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="text-[15px] font-semibold">Message queue</h2>
            <div className="mt-3 grid grid-cols-3 gap-y-3 text-sm sm:grid-cols-6">
              {[
                ['Queued', data?.queue.queued ?? 0],
                ['Sending', data?.queue.submitting ?? 0],
                ['Awaiting ack', data?.queue.submitted ?? 0],
                ['Delivered', data?.queue.delivered ?? 0],
                ['Failed', data?.queue.failed ?? 0],
                ['Unknown', data?.queue.unknown ?? 0],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-[11px] uppercase tracking-wide text-default-500">{label}</p>
                  <p className="text-lg font-semibold tabular-nums">{value}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="text-[15px] font-semibold">Audience consent</h2>
            <p className="mt-0.5 text-xs text-default-500">Only opted-in numbers ever receive an advertisement.</p>
            <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
              {[
                ['Opted in', data?.audience.subscribed ?? 0],
                ['Awaiting approval', data?.audience.pending ?? 0],
                ['Opted out', data?.audience.unsubscribed ?? 0],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-[11px] uppercase tracking-wide text-default-500">{label}</p>
                  <p className="text-lg font-semibold tabular-nums">{value}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="text-[15px] font-semibold">Contacts collected</h2>
            <p className="mt-0.5 text-xs text-default-500">
              Every phone number stored when a customer registers, a worker joins or a WhatsApp account connects.
            </p>
            <p className="mt-3 text-2xl font-semibold tabular-nums">
              {(data?.counts.contacts ?? 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-default-500">phone numbers in the contact directory</p>
          </section>

          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <Activity className="h-4 w-4 text-primary" /> Failed deliveries
            </h2>
            {data?.failedDeliveries.length ? (
              <div className="-mx-4 mt-1 px-4">
                {data.failedDeliveries.slice(0, 8).map((delivery) => (
                  <ListRow
                    key={delivery.id}
                    title={<span className="truncate text-sm font-medium">{delivery.title}</span>}
                    subtitle={delivery.error || 'No provider reason recorded.'}
                    meta={<><span>{delivery.phone}</span><span>{delivery.workerName || 'Unassigned'}</span></>}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-default-500">No failed deliveries.</p>
            )}
          </section>
        </div>
      )}

      {section === 'workers' && (
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <div className="flex-1">{searchField}</div>
            <Button size="sm" color="primary" className="shrink-0" startContent={<Plus className="h-4 w-4" />} onPress={() => setWorkerFormOpen(true)}>
              New
            </Button>
          </div>

          <div className="rounded-large border border-default-200 bg-content1 px-4">
            {workers.length ? (
              workers.map((worker) => (
                <ListRow
                  key={worker.id}
                  title={
                    <>
                      <span className="truncate text-sm font-medium">{worker.name}</span>
                      <Chip size="sm" variant="flat" color={worker.suspended ? 'danger' : 'success'}>
                        {worker.suspended ? 'suspended' : 'active'}
                      </Chip>
                    </>
                  }
                  subtitle={worker.email}
                  meta={
                    <>
                      <span>{worker.connectedAccounts}/{worker.accounts} accounts</span>
                      <span>{worker.delivered} delivered</span>
                      <span>{money(worker.availableKobo)} available</span>
                    </>
                  }
                  trailing={
                    <div className="flex items-center gap-0.5">
                      <Button isIconOnly size="sm" variant="light" aria-label="Set password" onPress={() => { setPasswordTarget(worker); setNewPassword(''); }}>
                        <KeyRound className="h-4 w-4" />
                      </Button>
                      <Button
                        isIconOnly
                        size="sm"
                        variant="light"
                        color={worker.suspended ? 'success' : 'danger'}
                        aria-label={worker.suspended ? 'Reactivate worker' : 'Suspend worker'}
                        onPress={() =>
                          ask({
                            title: worker.suspended ? 'Reactivate this worker?' : 'Suspend this worker?',
                            body: worker.suspended
                              ? `${worker.name} will be able to sign in and deliver again.`
                              : `${worker.name} is signed out and their WhatsApp accounts are disconnected.`,
                            label: worker.suspended ? 'Reactivate' : 'Suspend',
                            danger: !worker.suspended,
                            run: async () => {
                              await call(
                                `/api/admin/workers/${worker.id}`,
                                'PATCH',
                                { suspended: !worker.suspended },
                                worker.suspended ? 'Worker reactivated.' : 'Worker suspended.',
                              );
                            },
                          })
                        }
                      >
                        {worker.suspended ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                      </Button>
                    </div>
                  }
                />
              ))
            ) : (
              <div className="py-6">
                <EmptyState icon={<Users />} title={query ? 'No worker matches that search' : 'No service workers yet'} description={query ? undefined : 'Create a worker to start delivering advertisements.'} />
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'adverts' && (
        <div className="flex flex-col gap-3">
          {searchField}
          <Segmented
            ariaLabel="Advertisement filter"
            value={adFilter}
            onChange={setAdFilter}
            items={[
              { key: 'all', label: 'All', count: data?.ads.length },
              { key: 'pending', label: 'Pending' },
              { key: 'approved', label: 'Approved' },
              { key: 'rejected', label: 'Rejected' },
            ]}
          />
          <div className="rounded-large border border-default-200 bg-content1 px-4">
            {ads.length ? (
              ads.map((ad) => (
                <ListRow
                  key={ad.id}
                  onClick={() => setAdTarget(ad)}
                  title={
                    <>
                      <span className="truncate text-sm font-medium">{ad.title}</span>
                      <Chip
                        size="sm"
                        variant="flat"
                        color={ad.approvalStatus === 'approved' ? 'success' : ad.approvalStatus === 'rejected' ? 'danger' : 'warning'}
                      >
                        {ad.approvalStatus}
                      </Chip>
                    </>
                  }
                  subtitle={`${ad.ownerName} · ${ad.ownerEmail}`}
                  meta={
                    <>
                      <span>{ad.delivered}/{ad.targetReach || '—'} delivered</span>
                      {ad.failed > 0 && <span className="text-danger">{ad.failed} failed</span>}
                      {ad.paused && <span className="text-warning">paused</span>}
                      <span>{ad.status}</span>
                    </>
                  }
                />
              ))
            ) : (
              <div className="py-6">
                <EmptyState icon={<Megaphone />} title="Nothing here" description="No advertisement matches this filter." />
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'payouts' && (
        <div className="flex flex-col gap-3">
          {searchField}
          <Segmented
            ariaLabel="Payout filter"
            value={payoutFilter}
            onChange={setPayoutFilter}
            items={[
              { key: 'all', label: 'All', count: data?.withdrawals.length },
              { key: 'requested', label: 'Requested' },
              { key: 'approved', label: 'Approved' },
              { key: 'paid', label: 'Paid' },
              { key: 'rejected', label: 'Rejected' },
            ]}
          />

          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="text-[15px] font-semibold">Affiliate commissions</h2>
            <p className="mt-0.5 text-xs text-default-500">
              {data?.affiliates.orders ?? 0} paid referral{(data?.affiliates.orders ?? 0) === 1 ? '' : 's'} across{' '}
              {data?.affiliates.workers ?? 0} worker{(data?.affiliates.workers ?? 0) === 1 ? '' : 's'} ·{' '}
              {money(data?.affiliates.commissionKobo ?? 0)} released ·{' '}
              {money(data?.affiliates.heldKobo ?? 0)} on hold until delivery
            </p>
            {data?.affiliates.top.length ? (
              <div className="mt-2 border-t border-default-100 pt-1 dark:border-default-50">
                {data.affiliates.top.map((affiliate) => (
                  <ListRow
                    key={affiliate.id}
                    title={<span className="truncate text-sm font-medium">{affiliate.name}</span>}
                    subtitle={`${affiliate.buyers} buyer${affiliate.buyers === 1 ? '' : 's'}${affiliate.code ? ` · ${affiliate.code}` : ''}`}
                    trailing={<span className="text-sm font-semibold text-success">{money(affiliate.earnedKobo)}</span>}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-default-400">
                No referral commissions yet. Workers share their link from the Affiliates tab.
              </p>
            )}
          </section>

          <div className="rounded-large border border-default-200 bg-content1 px-4">
            {withdrawals.length ? (
              withdrawals.map((withdrawal) => (
                <ListRow
                  key={withdrawal.id}
                  title={
                    <>
                      <span className="text-sm font-semibold">{money(withdrawal.amountKobo)}</span>
                      <Chip
                        size="sm"
                        variant="flat"
                        color={
                          withdrawal.status === 'paid'
                            ? 'success'
                            : withdrawal.status === 'rejected'
                              ? 'danger'
                              : withdrawal.status === 'approved'
                                ? 'primary'
                                : 'warning'
                        }
                      >
                        {withdrawal.status}
                      </Chip>
                    </>
                  }
                  subtitle={`${withdrawal.workerName} · ${withdrawal.method.replace('_', ' ')}`}
                  meta={<><span className="truncate">{withdrawal.destination}</span><span>{new Date(withdrawal.requestedAt).toLocaleDateString()}</span></>}
                  trailing={
                    <div className="flex items-center gap-0.5">
                      {withdrawal.status === 'requested' && (
                        <>
                          <Button
                            isIconOnly
                            size="sm"
                            variant="flat"
                            color="success"
                            aria-label="Approve withdrawal"
                            onPress={() =>
                              ask({
                                title: `Approve ${money(withdrawal.amountKobo)}?`,
                                body: `Approve this payout for ${withdrawal.workerName}. The funds stay reserved until marked paid.`,
                                label: 'Approve',
                                run: async () => {
                                  await call(`/api/admin/withdrawals/${withdrawal.id}`, 'PATCH', { action: 'approve' }, 'Withdrawal approved.');
                                },
                              })
                            }
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </Button>
                          <Button
                            isIconOnly
                            size="sm"
                            variant="light"
                            color="danger"
                            aria-label="Reject withdrawal"
                            onPress={() =>
                              ask({
                                title: `Reject ${money(withdrawal.amountKobo)}?`,
                                body: `${withdrawal.workerName} keeps the balance; the request is closed.`,
                                label: 'Reject',
                                danger: true,
                                run: async () => {
                                  await call(`/api/admin/withdrawals/${withdrawal.id}`, 'PATCH', { action: 'reject' }, 'Withdrawal rejected.');
                                },
                              })
                            }
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                      {withdrawal.status === 'approved' && (
                        <Button
                          size="sm"
                          variant="flat"
                          color="success"
                          onPress={() =>
                            ask({
                              title: 'Mark as paid?',
                              body: `Confirm the transfer of ${money(withdrawal.amountKobo)} to ${withdrawal.workerName} was completed.`,
                              label: 'Mark paid',
                              run: async () => {
                                await call(`/api/admin/withdrawals/${withdrawal.id}`, 'PATCH', { action: 'paid' }, 'Marked as paid.');
                              },
                            })
                          }
                        >
                          Mark paid
                        </Button>
                      )}
                    </div>
                  }
                />
              ))
            ) : (
              <div className="py-6">
                <EmptyState icon={<Wallet />} title="No payouts here" description="Withdrawal requests appear here for review." />
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'accounts' && (
        <div className="flex flex-col gap-3">
          {searchField}
          <div className="rounded-large border border-default-200 bg-content1 px-4">
            {accounts.length ? (
              accounts.map((account) => (
                <ListRow
                  key={account.id}
                  title={
                    <>
                      <span className="truncate text-sm font-medium">{account.label || 'WhatsApp account'}</span>
                      <Chip
                        size="sm"
                        variant="flat"
                        color={account.status === 'connected' ? 'success' : account.status === 'error' ? 'danger' : 'warning'}
                      >
                        {account.status}
                      </Chip>
                    </>
                  }
                  subtitle={`${account.workerName} · ${account.phoneNumber ? `+${account.phoneNumber}` : 'not paired'}`}
                  meta={
                    <>
                      <span>{account.messagesSent} sent</span>
                      {account.lastError && <span className="text-danger">{account.lastError}</span>}
                    </>
                  }
                />
              ))
            ) : (
              <div className="py-6">
                <EmptyState icon={<Smartphone />} title="No accounts" description="Workers link their own WhatsApp accounts." />
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'settings' && (
        <div className="flex flex-col gap-4">
          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="text-[15px] font-semibold">Delivery pacing</h2>
            <p className="mt-0.5 text-xs text-default-500">
              Each connected account sends one message per advertisement every 6 to 12 hours. With one campaign waiting
              the whole fleet works it in 6-hour steps; when several campaigns share the workers the window widens to
              12 hours so every campaign keeps moving. This is automatic.
            </p>
            <Input
              className="mt-3"
              label="Batch size"
              labelPlacement="outside"
              type="number"
              defaultValue={String(data?.settings.batchSize ?? 100)}
              onBlur={(event) => void call('/api/admin/settings', 'PATCH', { batchSize: Number(event.target.value) }, 'Batch size updated.')}
              description="Recipients claimed per delivery batch."
            />
          </section>

          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="text-[15px] font-semibold">Worker rewards</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Input
                label="Reward per delivery (₦)"
                labelPlacement="outside"
                type="number"
                defaultValue={String((data?.settings.rewardPerMessageKobo ?? 10000) / 100)}
                onBlur={(event) => void call('/api/admin/settings', 'PATCH', { rewardPerMessage: Number(event.target.value) }, 'Reward updated.')}
              />
              <Input
                label="Minimum withdrawal (₦)"
                labelPlacement="outside"
                type="number"
                defaultValue={String((data?.settings.minimumWithdrawalKobo ?? 50000) / 100)}
                onBlur={(event) => void call('/api/admin/settings', 'PATCH', { minimumWithdrawal: Number(event.target.value) }, 'Withdrawal minimum updated.')}
              />
              <Input
                label="Affiliate commission (%)"
                labelPlacement="outside"
                type="number"
                min={0}
                max={100}
                defaultValue={String((data?.settings.affiliateRateBps ?? 5000) / 100)}
                onBlur={(event) => void call('/api/admin/settings', 'PATCH', { affiliateRate: Number(event.target.value) }, 'Affiliate rate updated.')}
                description="Share of a referred customer's ad spend."
              />
              <Input
                label="Maximum ad groups"
                labelPlacement="outside"
                type="number"
                min={1}
                max={5}
                defaultValue={String(data?.settings.dispatchGroups ?? 5)}
                onBlur={(event) => void call('/api/admin/settings', 'PATCH', { dispatchGroups: Number(event.target.value) }, 'Ad groups updated.')}
                description="One group of workers per waiting campaign, up to this number."
              />
            </div>
          </section>

          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <Settings2 className="h-4 w-4 text-primary" /> Messaging
            </h2>
            <p className="mt-1 text-xs text-default-500">
              Pausing stops every new WhatsApp message across all workers immediately. In-flight acknowledgements are still recorded.
            </p>
            <Button
              className="mt-3"
              fullWidth
              color={data?.settings.messagingPaused ? 'success' : 'danger'}
              variant="flat"
              isLoading={busy}
              onPress={() =>
                ask({
                  title: data?.settings.messagingPaused ? 'Resume all messaging?' : 'Pause all messaging?',
                  body: data?.settings.messagingPaused
                    ? 'Workers start receiving delivery assignments again.'
                    : 'No new WhatsApp messages are queued until you resume.',
                  label: data?.settings.messagingPaused ? 'Resume' : 'Pause',
                  danger: !data?.settings.messagingPaused,
                  run: async () => {
                    await call(
                      '/api/admin/settings',
                      'PATCH',
                      { messagingPaused: !data?.settings.messagingPaused },
                      data?.settings.messagingPaused ? 'Messaging resumed.' : 'Messaging paused.',
                    );
                  },
                })
              }
            >
              {data?.settings.messagingPaused ? 'Resume messaging' : 'Pause messaging globally'}
            </Button>
          </section>
        </div>
      )}

      {/* Create a service worker */}
      <Modal isOpen={workerFormOpen} onOpenChange={setWorkerFormOpen} size="sm" placement="center">
        <ModalContent>
          {(close) => (
            <form onSubmit={createWorker}>
              <ModalHeader className="text-base">New service worker</ModalHeader>
              <ModalBody className="gap-3">
                <Input label="Name" labelPlacement="outside" value={workerForm.name} onValueChange={(value) => setWorkerForm((form) => ({ ...form, name: value }))} isRequired />
                <Input label="Service email" labelPlacement="outside" type="email" value={workerForm.email} onValueChange={(value) => setWorkerForm((form) => ({ ...form, email: value }))} isRequired />
                <Input label="Service password" labelPlacement="outside" type="password" value={workerForm.password} onValueChange={(value) => setWorkerForm((form) => ({ ...form, password: value }))} isRequired description="At least 8 characters." />
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={close}>Cancel</Button>
                <Button type="submit" color="primary" isLoading={busy}>Create worker</Button>
              </ModalFooter>
            </form>
          )}
        </ModalContent>
      </Modal>

      {/* Set a worker password */}
      <Modal isOpen={Boolean(passwordTarget)} onOpenChange={(open) => !open && setPasswordTarget(null)} size="sm" placement="center">
        <ModalContent>
          {(close) => (
            <>
              <ModalHeader className="text-base">Set a service password</ModalHeader>
              <ModalBody>
                <p className="text-sm text-default-500">
                  {passwordTarget?.name} signs in with this password on the normal login page.
                </p>
                <Input
                  autoFocus
                  label="New password"
                  labelPlacement="outside"
                  type="password"
                  value={newPassword}
                  onValueChange={setNewPassword}
                  description="At least 8 characters."
                />
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={close}>Cancel</Button>
                <Button color="primary" isLoading={busy} onPress={() => void savePassword()}>Save</Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Advertisement detail and actions */}
      <Modal isOpen={Boolean(adTarget)} onOpenChange={(open) => !open && setAdTarget(null)} size="sm" placement="center">
        <ModalContent>
          {(close) => (
            <>
              <ModalHeader className="text-base">{adTarget?.title}</ModalHeader>
              <ModalBody className="gap-3">
                <div className="flex flex-wrap gap-2">
                  <Chip size="sm" variant="flat" color={adTarget?.approvalStatus === 'approved' ? 'success' : adTarget?.approvalStatus === 'rejected' ? 'danger' : 'warning'}>
                    {adTarget?.approvalStatus}
                  </Chip>
                  <Chip size="sm" variant="flat">{adTarget?.status}</Chip>
                  {adTarget?.paused && <Chip size="sm" variant="flat" color="warning">paused</Chip>}
                </div>
                <div className="text-sm">
                  <p className="text-default-500">Advertiser</p>
                  <p className="font-medium">{adTarget?.ownerName}</p>
                  <p className="text-xs text-default-500">{adTarget?.ownerEmail}</p>
                </div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div><p className="text-[11px] uppercase text-default-500">Delivered</p><p className="font-semibold tabular-nums">{adTarget?.delivered ?? 0}</p></div>
                  <div><p className="text-[11px] uppercase text-default-500">Target</p><p className="font-semibold tabular-nums">{adTarget?.targetReach || '—'}</p></div>
                  <div><p className="text-[11px] uppercase text-default-500">Failed</p><p className="font-semibold tabular-nums">{adTarget?.failed ?? 0}</p></div>
                </div>
              </ModalBody>
              <ModalFooter className="flex-col gap-2 sm:flex-row">
                {adTarget && adTarget.approvalStatus !== 'approved' && (
                  <Button
                    fullWidth
                    color="success"
                    variant="flat"
                    startContent={<CheckCircle2 className="h-4 w-4" />}
                    onPress={() => {
                      const id = adTarget.id;
                      close();
                      ask({
                        title: 'Approve this advertisement?',
                        body: 'It becomes eligible for WhatsApp delivery to opted-in recipients.',
                        label: 'Approve',
                        run: async () => {
                          await call(`/api/admin/ads/${id}`, 'PATCH', { action: 'approve' }, 'Advertisement approved.');
                        },
                      });
                    }}
                  >
                    Approve
                  </Button>
                )}
                {adTarget && adTarget.approvalStatus !== 'rejected' && (
                  <Button
                    fullWidth
                    color="danger"
                    variant="flat"
                    startContent={<XCircle className="h-4 w-4" />}
                    onPress={() => {
                      const id = adTarget.id;
                      close();
                      ask({
                        title: 'Reject this advertisement?',
                        body: 'It will not be delivered. The advertiser is notified.',
                        label: 'Reject',
                        danger: true,
                        run: async () => {
                          await call(`/api/admin/ads/${id}`, 'PATCH', { action: 'reject' }, 'Advertisement rejected.');
                        },
                      });
                    }}
                  >
                    Reject
                  </Button>
                )}
                {adTarget && (
                  <Button
                    fullWidth
                    variant="light"
                    startContent={adTarget.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                    onPress={() => {
                      const id = adTarget.id;
                      const paused = adTarget.paused;
                      close();
                      void call(`/api/admin/ads/${id}`, 'PATCH', { action: paused ? 'resume' : 'pause' }, paused ? 'Campaign resumed.' : 'Campaign paused.');
                    }}
                  >
                    {adTarget.paused ? 'Resume campaign' : 'Pause campaign'}
                  </Button>
                )}
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Confirmation for every irreversible admin action */}
      <Modal isOpen={Boolean(confirm)} onOpenChange={(open) => !open && setConfirm(null)} size="sm" placement="center">
        <ModalContent>
          {(close) => (
            <>
              <ModalHeader className="text-base">{confirm?.title}</ModalHeader>
              <ModalBody>
                <p className="text-sm text-default-500">{confirm?.body}</p>
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={close}>Cancel</Button>
                <Button color={confirm?.danger ? 'danger' : 'primary'} isLoading={busy} onPress={() => void runConfirm()}>
                  {confirm?.label || 'Confirm'}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
