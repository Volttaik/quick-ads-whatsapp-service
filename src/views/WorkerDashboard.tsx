'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem } from '@heroui/react';
import {
  ArrowDownToLine,
  BadgeCheck,
  Banknote,
  CircleDollarSign,
  Clock,
  Copy,
  KeyRound,
  MessageSquare,
  QrCode,
  RefreshCw,
  Share2,
  Smartphone,
  Unplug,
  Users,
  Wallet,
} from 'lucide-react';
import { EmptyState, ListRow, Section, Segmented, StatTile } from '@/components/ui';
import { formatNaira } from '@/lib/packages';

type Account = {
  id: string;
  label: string;
  phoneNumber: string;
  status: 'connecting' | 'qr' | 'connected' | 'disconnected' | 'error';
  method?: 'qr' | 'pairing';
  qrImage: string;
  pairingCode?: string;
  /** The number still being linked, shown until the account connects. */
  linkPhone?: string;
  lastConnectedAt: string | null;
  lastError: string;
  messagesSent: number;
  group?: number;
  /** The last few steps of the link attempt, newest first. */
  events?: { step: string; detail: string; at: string }[];
};

type Commission = {
  id: string;
  orderAmountKobo: number;
  commissionKobo: number;
  customerName: string;
  createdAt: string;
  status: 'held' | 'available' | 'reversed';
};

type Affiliate = {
  code: string;
  link: string;
  message: string;
  rateBps: number;
  invited: number;
  buyers: number;
  earnedKobo: number;
  heldKobo: number;
  commissions: Commission[];
};

type Withdrawal = {
  id: string;
  amountKobo: number;
  status: 'requested' | 'approved' | 'rejected' | 'paid';
  method: string;
  destination: string;
  requestedAt: string;
  paidAt: string | null;
};

type Delivery = {
  status: string;
  title: string;
  sentAt: string | null;
  deliveredAt: string | null;
  phone: string;
};

type Overview = {
  worker: { name: string; email: string; role: string };
  totals: {
    accounts: number;
    connectedAccounts: number;
    messagesSent: number;
    delivered: number;
    earnedKobo: number;
    committedKobo: number;
    availableKobo: number;
    affiliateKobo: number;
  };
  accounts: Account[];
  withdrawals: Withdrawal[];
  deliveries: Delivery[];
  affiliate: Affiliate | null;
  settings: null | {
    dailyMessageMode: 1 | 2;
    rewardPerMessageKobo: number;
    minimumWithdrawalKobo: number;
    messagingPaused: boolean;
    /** Hours an account waits before it may send the same campaign again. */
    windowHours: number;
    activeAdvertisements: number;
  };
};

const statusColor: Record<string, 'success' | 'warning' | 'danger' | 'default'> = {
  connected: 'success',
  qr: 'warning',
  connecting: 'warning',
  error: 'danger',
  disconnected: 'default',
};

const money = (kobo: number) => formatNaira(Math.round(kobo || 0) / 100);

type Tab = 'connect' | 'earnings' | 'affiliates';

export default function WorkerDashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('connect');
  const [phone, setPhone] = useState('');
  const [method, setMethod] = useState<'qr' | 'pairing'>('qr');
  const [connecting, setConnecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<Account | null>(null);
  const [amount, setAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState('bank_transfer');
  const [destination, setDestination] = useState('');
  const [requesting, setRequesting] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/worker/overview', { cache: 'no-store' });
      const payload = (await response.json()) as Overview & { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not load your dashboard.');
      setData(payload);
    } catch {
      // Transient failures are retried by the poll below; never surface a
      // "fail to fetch" toast here.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll quickly only while a link is in progress.
  const linking = data?.accounts.some((account) => account.status === 'qr' || account.status === 'connecting');
  useEffect(() => {
    const timer = setInterval(() => void load(), linking ? 4000 : 30_000);
    return () => clearInterval(timer);
  }, [linking, load]);

  const startLink = async (nextMethod: 'qr' | 'pairing') => {
    const digits = phone.replace(/\D/g, '');
    // A QR code is scanned by the phone being linked, so the number is not
    // typed at all. A pairing code is typed on the phone, so its number must
    // be known before WhatsApp can issue the code.
    if (nextMethod === 'pairing' && digits.length < 7) {
      toast.error('Enter the number that will type the pairing code.');
      return;
    }
    if (digits.length > 0 && digits.length < 7) {
      toast.error('Enter the WhatsApp number with its country code.');
      return;
    }
    setConnecting(true);
    setMethod(nextMethod);
    try {
      const response = await fetch('/api/worker/accounts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: digits, method: nextMethod }),
      });
      const payload = (await response.json()) as { account?: Account; error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not start the connection.');
      setPendingId(payload.account?.id || null);
      toast.success(
        nextMethod === 'pairing'
          ? 'Pairing code requested. It appears below in a moment.'
          : 'QR code ready. Scan it with the phone you are linking.',
      );
      // The number stays in the field: it is the number being linked, and it
      // must still be readable while the code is entered on the phone.
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not start the connection.');
    } finally {
      setConnecting(false);
    }
  };

  const disconnect = async () => {
    if (!disconnectTarget) return;
    try {
      const response = await fetch(`/api/worker/accounts/${disconnectTarget.id}`, { method: 'DELETE' });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not disconnect the account.');
      toast.success('Account disconnected.');
      setDisconnectTarget(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not disconnect the account.');
    }
  };

  const requestWithdrawal = async (event: React.FormEvent) => {
    event.preventDefault();
    setRequesting(true);
    try {
      const response = await fetch('/api/worker/withdrawals', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ amount, destination, method: withdrawMethod }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not request the withdrawal.');
      toast.success('Withdrawal requested. An administrator will review it.');
      setAmount('');
      setDestination('');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not request the withdrawal.');
    } finally {
      setRequesting(false);
    }
  };

  const requestNewCode = async () => {
    if (!pending) return;
    setRefreshing(true);
    try {
      const response = await fetch(`/api/worker/accounts/${pending.id}`, { method: 'PATCH' });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not request a new code.');
      toast.success('A new pairing code was requested. It appears below in a moment.');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not request a new code.');
    } finally {
      setRefreshing(false);
    }
  };

  const startOver = async () => {
    if (!pending) return;
    setRefreshing(true);
    try {
      const response = await fetch(`/api/worker/accounts/${pending.id}`, { method: 'POST' });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not start the link again.');
      toast.success('Starting a fresh link. A new code appears in a moment.');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not start the link again.');
    } finally {
      setRefreshing(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Pairing code copied.');
    } catch {
      toast.error('Copy the code manually.');
    }
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied.`);
    } catch {
      toast.error('Copy it manually.');
    }
  };

  const accounts = data?.accounts ?? [];
  const linkedCount = accounts.filter((account) => account.status === 'connected').length;

  // The last code seen for each account. WhatsApp reopens the socket while a
  // number is linking, and the stored code is briefly empty between attempts;
  // remembering it keeps the code on screen instead of flashing.
  const rememberedCodes = useRef<Record<string, string>>({});
  useEffect(() => {
    for (const account of accounts) {
      if (account.pairingCode) rememberedCodes.current[account.id] = account.pairingCode;
      if (account.status === 'connected') delete rememberedCodes.current[account.id];
    }
  }, [accounts]);

  const pending = useMemo(() => {
    const chosen = accounts.find((account) => account.id === pendingId);
    if (chosen && chosen.status !== 'connected') return chosen;
    return (
      accounts.find((account) => account.status === 'qr' || account.status === 'connecting') ||
      accounts.find((account) => account.status === 'error' && account.method === 'pairing') ||
      null
    );
  }, [accounts, pendingId]);
  const shownCode = pending ? pending.pairingCode || rememberedCodes.current[pending.id] || '' : '';
  // What WhatsApp answered last, in its own words, so a stuck link explains
  // itself instead of only saying "it did not work".
  const lastEvent = pending?.events?.[0] || null;
  const typedNumber = phone.replace(/\D/g, '');
  const linkNumber = pending?.linkPhone || typedNumber || pending?.phoneNumber || '';

  return (
    <div className="flex flex-col gap-5">
      <section className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-primary">WhatsApp service</p>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight">
            {data ? `Hi, ${data.worker.name.split(' ')[0]}` : 'Loading…'}
          </h1>
          <p className="mt-1 text-sm text-default-500">
            {linkedCount} of {accounts.length || 0} account{accounts.length === 1 ? '' : 's'} connected · {data?.totals.delivered ?? 0} confirmed deliveries
          </p>
        </div>
        <Button isIconOnly size="sm" variant="flat" aria-label="Refresh" onPress={() => void load()}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </Button>
      </section>

      {data?.settings?.messagingPaused && (
        <div className="rounded-large border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700 dark:border-warning-900 dark:bg-warning-950/40 dark:text-warning-300">
          Messaging is paused by the administrator. Delivery resumes automatically when it is turned back on.
        </div>
      )}

      <Segmented
        ariaLabel="Worker sections"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'connect', label: 'WhatsApp' },
          { key: 'earnings', label: 'Earnings' },
          { key: 'affiliates', label: 'Affiliates' },
        ]}
      />

      {tab === 'connect' ? (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-2">
            <StatTile icon={<Smartphone />} label="Connected" value={linkedCount} />
            <StatTile icon={<MessageSquare />} label="Deliveries" value={data?.totals.delivered ?? 0} />
          </div>

          <p className="text-xs text-default-500">
            Each account sends one message per advertisement every {data?.settings?.windowHours ?? 6} hours
            {data?.settings?.activeAdvertisements
              ? ` · ${data.settings.activeAdvertisements} campaign${data.settings.activeAdvertisements === 1 ? '' : 's'} waiting`
              : ''}
            .
          </p>

          {/* Linking: the number first, then both ways of connecting it, so a
              QR code and a phone number connection live in the same panel. */}
          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="text-[15px] font-semibold">Link a WhatsApp account</h2>
            <p className="mt-0.5 text-xs text-default-500">
              Open WhatsApp on the phone you want to deliver from and scan the QR code, or connect that number with a
              pairing code.
            </p>
            <Input
              className="mt-3"
              label="WhatsApp number"
              labelPlacement="outside"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onValueChange={setPhone}
              startContent={<Smartphone className="h-4 w-4 text-default-400" />}
              description="With the country code: 0803… or 234803… . The number stays on screen while it links."
            />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button
                color="primary"
                isLoading={connecting && method === 'qr'}
                isDisabled={connecting}
                startContent={!(connecting && method === 'qr') ? <QrCode className="h-4 w-4" /> : undefined}
                onPress={() => void startLink('qr')}
              >
                QR code
              </Button>
              <Button
                variant="flat"
                isLoading={connecting && method === 'pairing'}
                isDisabled={connecting}
                startContent={!(connecting && method === 'pairing') ? <KeyRound className="h-4 w-4" /> : undefined}
                onPress={() => void startLink('pairing')}
              >
                Pairing code
              </Button>
            </div>
          </section>

          {/* The live linking panel. It stays on screen while WhatsApp reopens
              the socket, so the number and the code never disappear. */}
          {pending && pending.status !== 'connected' && (
            <section className="rounded-large border border-primary/30 bg-primary/[0.04] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="min-w-0 truncate text-sm font-semibold">
                  {linkNumber ? `+${linkNumber}` : 'Your WhatsApp number'}
                </h3>
                <Chip size="sm" variant="flat" color={pending.status === 'error' ? 'danger' : 'warning'}>
                  {pending.status === 'error' ? 'Trying again' : 'Waiting'}
                </Chip>
              </div>

              {pending.method === 'pairing' ? (
                <>
                  <p className="mt-1 text-xs text-default-500">
                    Type this code in WhatsApp on that number: Linked devices → Link with phone number.
                  </p>
                  {shownCode ? (
                    <div className="mt-3 flex flex-col items-center gap-2">
                      <p className="text-3xl font-semibold tracking-[0.35em] tabular-nums text-foreground">{shownCode}</p>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="flat" startContent={<Copy className="h-3.5 w-3.5" />} onPress={() => void copyCode(shownCode)}>
                          Copy code
                        </Button>
                        <Button size="sm" variant="light" isLoading={refreshing} onPress={() => void requestNewCode()}>
                          New code
                        </Button>
                      </div>
                      <p className="text-center text-[11px] text-default-400">
                        The code stays the same until the number links. Keep this page open.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-col items-center gap-2">
                      <p className="text-center text-xs text-default-500">Asking WhatsApp for your code…</p>
                      <p className="text-center text-[11px] text-default-400">This can take up to a minute.</p>
                    </div>
                  )}
                  {pending.lastError ? (
                    <p className="mt-3 rounded-medium border border-danger-200 bg-danger-50 px-3 py-2 text-[11px] text-danger-700 dark:border-danger-900/60 dark:bg-danger-950/30 dark:text-danger-300">
                      {pending.lastError}
                    </p>
                  ) : null}
                </>
              ) : pending.qrImage ? (
                <div className="mt-3 flex flex-col items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pending.qrImage} alt="WhatsApp pairing QR code" className="h-52 w-52 rounded-medium bg-white p-2" />
                  <p className="text-center text-xs text-default-500">
                    WhatsApp → Settings → Linked devices → Link a device.
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-center text-xs text-default-500">Generating the QR code…</p>
              )}

              <div className="mt-3 flex items-center gap-2 border-t border-default-200 pt-3">
                <p className="min-w-0 flex-1 text-[11px] leading-snug text-default-400">
                  {lastEvent ? lastEvent.detail : 'Waiting for WhatsApp…'}
                </p>
                <Button size="sm" variant="light" isLoading={refreshing} onPress={() => void startOver()}>
                  Start over
                </Button>
              </div>
            </section>
          )}

          <Section title="Linked accounts" description={accounts.length ? undefined : 'No accounts yet'}>
            {accounts.length ? (
              <div className="rounded-large border border-default-200 bg-content1 px-4">
                {accounts.map((account) => (
                  <ListRow
                    key={account.id}
                    title={
                      <>
                        <span className="truncate text-sm font-medium">{account.label || 'WhatsApp account'}</span>
                        <Chip size="sm" color={statusColor[account.status] || 'default'} variant="flat">
                          {account.status === 'qr' ? 'linking' : account.status}
                        </Chip>
                      </>
                    }
                    subtitle={
                      account.phoneNumber
                        ? `+${account.phoneNumber}`
                        : account.linkPhone
                          ? `Linking +${account.linkPhone}`
                          : pending?.id === account.id
                            ? 'Waiting for the code'
                            : 'Not paired yet'
                    }
                    meta={
                      <>
                        <span>{account.messagesSent} messages sent</span>
                        {account.group ? <span>Group {account.group}</span> : null}
                        {account.lastConnectedAt && <span>Linked {new Date(account.lastConnectedAt).toLocaleDateString()}</span>}
                      </>
                    }
                    trailing={
                      account.status === 'connected' ? (
                        <BadgeCheck className="h-5 w-5 text-success" aria-label="Connected" />
                      ) : (
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          color="danger"
                          aria-label="Disconnect account"
                          onPress={() => setDisconnectTarget(account)}
                        >
                          <Unplug className="h-4 w-4" />
                        </Button>
                      )
                    }
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Smartphone />}
                title="No WhatsApp account linked"
                description="Show the QR code above and scan it with WhatsApp on the phone you want to deliver from."
              />
            )}
          </Section>

          {accounts.some((account) => account.lastError && account.status === 'error') && (
            <div className="rounded-large border border-danger-200 bg-danger-50 px-4 py-3 text-xs text-danger-700 dark:border-danger-900/60 dark:bg-danger-950/30 dark:text-danger-300">
              {accounts.find((account) => account.lastError && account.status === 'error')?.lastError}
            </div>
          )}
        </div>
      ) : tab === 'earnings' ? (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-2">
            <StatTile icon={<CircleDollarSign />} label="Total earned" value={money(data?.totals.earnedKobo ?? 0)} tone="success" />
            <StatTile icon={<Wallet />} label="Available" value={money(data?.totals.availableKobo ?? 0)} tone="primary" />
            <StatTile icon={<Banknote />} label="Withdrawn" value={money(data?.totals.committedKobo ?? 0)} />
            <StatTile icon={<MessageSquare />} label="Confirmed" value={data?.totals.delivered ?? 0} note={`${money(data?.settings?.rewardPerMessageKobo ?? 10000)} per delivery`} />
          </div>

          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <ArrowDownToLine className="h-4 w-4 text-primary" /> Request a withdrawal
            </h2>
            <form onSubmit={requestWithdrawal} className="mt-3 flex flex-col gap-3">
              <p className="text-xs text-default-500">
                Available <span className="font-semibold text-foreground">{money(data?.totals.availableKobo ?? 0)}</span>
                {data?.settings && ` · minimum ${money(data.settings.minimumWithdrawalKobo)}`}
              </p>
              <Input
                label="Amount (₦)"
                labelPlacement="outside"
                type="number"
                min={1}
                inputMode="numeric"
                value={amount}
                onValueChange={setAmount}
                startContent={<Banknote className="h-4 w-4 text-default-400" />}
                isRequired
              />
              <Select
                label="Payment method"
                labelPlacement="outside"
                selectedKeys={[withdrawMethod]}
                onSelectionChange={(keys) => setWithdrawMethod(String(Array.from(keys)[0] || 'bank_transfer'))}
              >
                <SelectItem key="bank_transfer">Bank transfer</SelectItem>
                <SelectItem key="opay">OPay</SelectItem>
                <SelectItem key="palmpay">PalmPay</SelectItem>
                <SelectItem key="other">Other</SelectItem>
              </Select>
              <Input
                label="Account details"
                labelPlacement="outside"
                placeholder="Bank name and account number, or wallet number"
                value={destination}
                onValueChange={setDestination}
                isRequired
              />
              <Button type="submit" color="primary" isLoading={requesting}>
                Request withdrawal
              </Button>
              <p className="text-[11px] text-default-400">
                An administrator reviews every request. Earnings are credited only for confirmed deliveries.
              </p>
            </form>
          </section>

          <Section title="Withdrawal history">
            {data?.withdrawals.length ? (
              <div className="rounded-large border border-default-200 bg-content1 px-4">
                {data.withdrawals.map((withdrawal) => (
                  <ListRow
                    key={withdrawal.id}
                    title={<span className="text-sm font-medium">{money(withdrawal.amountKobo)}</span>}
                    subtitle={`${new Date(withdrawal.requestedAt).toLocaleDateString()} · ${withdrawal.method.replace('_', ' ')}`}
                    trailing={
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
                    }
                  />
                ))}
              </div>
            ) : (
              <EmptyState title="No withdrawal requests yet" description="Requested payouts and their status appear here." />
            )}
          </Section>

          <Section title="Recent deliveries">
            {data?.deliveries.length ? (
              <div className="rounded-large border border-default-200 bg-content1 px-4">
                {data.deliveries.map((delivery, index) => (
                  <ListRow
                    key={`${delivery.title}-${index}`}
                    title={<span className="truncate text-sm font-medium">{delivery.title}</span>}
                    subtitle={delivery.phone}
                    meta={
                      <span>
                        {delivery.deliveredAt || delivery.sentAt
                          ? new Date(delivery.deliveredAt || delivery.sentAt || '').toLocaleString()
                          : 'Queued'}
                      </span>
                    }
                    trailing={
                      <Chip size="sm" variant="flat" color={delivery.status === 'delivered' ? 'success' : delivery.status === 'failed' ? 'danger' : 'warning'}>
                        {delivery.status}
                      </Chip>
                    }
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                title="No deliveries yet"
                description="Approved advertisements are assigned automatically once an account is connected."
              />
            )}
          </Section>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-2">
            <StatTile icon={<Users />} label="Invited" value={data?.affiliate?.invited ?? 0} />
            <StatTile icon={<BadgeCheck />} label="Buyers" value={data?.affiliate?.buyers ?? 0} tone="primary" />
            <StatTile icon={<CircleDollarSign />} label="Commission" value={money(data?.affiliate?.earnedKobo ?? 0)} tone="success" />
            <StatTile icon={<Clock />} label="On hold" value={money(data?.affiliate?.heldKobo ?? 0)} tone="warning" />
          </div>

          <section className="rounded-large border border-default-200 bg-content1 p-4">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              <Share2 className="h-4 w-4 text-primary" /> Affiliate revenue
            </h2>
            <p className="mt-1 text-xs text-default-500">
              You earn {Math.round((data?.affiliate?.rateBps ?? 5000) / 100)}% of every advertisement purchased by a
              customer who registered through your affiliate link — a share of each ad they buy, not a fixed amount per
              message. Their payment is recorded as your commission, and it becomes withdrawable as soon as their
              campaign starts delivering.
            </p>
            <div className="mt-3 flex items-center gap-2 rounded-medium border border-default-200 bg-default-50 px-3 py-2 dark:bg-default-100/40">
              <span className="min-w-0 flex-1 truncate text-xs text-default-600">{data?.affiliate?.link ?? '—'}</span>
              <Button
                size="sm"
                variant="flat"
                startContent={<Copy className="h-3.5 w-3.5" />}
                onPress={() => void copyText(data?.affiliate?.link ?? '', 'Link')}
              >
                Copy
              </Button>
            </div>
            <p className="mt-3 whitespace-pre-line rounded-medium border border-default-200 bg-default-50 px-3 py-2 text-sm leading-relaxed dark:bg-default-100/40">
              {data?.affiliate?.message ?? ''}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button
                variant="flat"
                startContent={<Copy className="h-4 w-4" />}
                onPress={() => void copyText(data?.affiliate?.message ?? '', 'Message')}
              >
                Copy message
              </Button>
              <Button
                as="a"
                color="primary"
                href={`https://wa.me/?text=${encodeURIComponent(data?.affiliate?.message ?? '')}`}
                target="_blank"
                rel="noopener noreferrer"
                startContent={<MessageSquare className="h-4 w-4" />}
              >
                Share
              </Button>
            </div>
            <p className="mt-3 text-[11px] text-default-400">
              Your code is <span className="font-semibold text-default-500">{data?.affiliate?.code ?? '—'}</span>. Every
              advertisement the same customer buys later earns you the same share again. A commission is recorded when
              the customer&apos;s payment is verified and stays on hold until their campaign actually starts delivering,
              then it becomes withdrawable.
            </p>
          </section>

          <Section title="Commissions" description={data?.affiliate?.commissions.length ? undefined : 'No commissions yet'}>
            {data?.affiliate?.commissions.length ? (
              <div className="rounded-large border border-default-200 bg-content1 px-4">
                {data.affiliate.commissions.map((commission) => (
                  <ListRow
                    key={commission.id}
                    title={<span className="truncate text-sm font-medium">{commission.customerName}</span>}
                    subtitle={new Date(commission.createdAt).toLocaleDateString()}
                    meta={<span>Ad spend {money(commission.orderAmountKobo)}</span>}
                    trailing={
                      commission.status === 'held' ? (
                        <Chip size="sm" variant="flat" color="warning">
                          on hold
                        </Chip>
                      ) : (
                        <span
                          className={`text-sm font-semibold ${
                            commission.status === 'reversed' ? 'text-default-400 line-through' : 'text-success'
                          }`}
                        >
                          +{money(commission.commissionKobo)}
                        </span>
                      )
                    }
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Users />}
                title="No commissions yet"
                description="Share your affiliate message. Your first commission appears here after someone you invited pays for an advertisement."
              />
            )}
          </Section>
        </div>
      )}

      <Modal isOpen={Boolean(disconnectTarget)} onOpenChange={(open) => !open && setDisconnectTarget(null)} size="sm" placement="center">
        <ModalContent>
          {(close) => (
            <>
              <ModalHeader className="text-base">Disconnect this account?</ModalHeader>
              <ModalBody>
                <p className="text-sm text-default-500">
                  {disconnectTarget?.label || 'This WhatsApp account'} stops receiving delivery assignments immediately. You can link it again later.
                </p>
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={close}>Cancel</Button>
                <Button color="danger" onPress={() => void disconnect()}>Disconnect</Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
