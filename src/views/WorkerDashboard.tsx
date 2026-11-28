'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button, Chip, Input, Select, SelectItem } from '@heroui/react';
import {
  BadgeCheck,
  Banknote,
  CircleDollarSign,
  MessageSquare,
  Plus,
  QrCode,
  RefreshCw,
  Smartphone,
  Unplug,
  Wallet,
} from 'lucide-react';
import { PageHeader, Panel, StatCard } from '@/components/ui';
import { formatNaira } from '@/lib/packages';

type Account = {
  id: string;
  label: string;
  phoneNumber: string;
  status: 'connecting' | 'qr' | 'connected' | 'disconnected' | 'error';
  qrImage: string;
  lastConnectedAt: string | null;
  lastError: string;
  messagesSent: number;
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
  };
  accounts: Account[];
  withdrawals: Withdrawal[];
  deliveries: Delivery[];
  settings: null | {
    dailyMessageMode: 1 | 2;
    rewardPerMessageKobo: number;
    minimumWithdrawalKobo: number;
    messagingPaused: boolean;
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

export default function WorkerDashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('bank_transfer');
  const [destination, setDestination] = useState('');
  const [requesting, setRequesting] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/worker/overview', { cache: 'no-store' });
      const payload = (await response.json()) as Overview & { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not load your dashboard.');
      setData(payload);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll faster only while a pairing QR can be on screen.
  useEffect(() => {
    const pairing = data?.accounts.some((account) => account.status === 'qr' || account.status === 'connecting');
    const timer = setInterval(() => void load(), pairing ? 4000 : 30_000);
    return () => clearInterval(timer);
  }, [data?.accounts, load]);

  const addAccount = async () => {
    setAdding(true);
    try {
      const response = await fetch('/api/worker/accounts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ label }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not start the connection.');
      toast.success('Pairing started. Scan the QR code with WhatsApp on the phone.');
      setLabel('');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not start the connection.');
    } finally {
      setAdding(false);
    }
  };

  const disconnect = async (id: string) => {
    try {
      const response = await fetch(`/api/worker/accounts/${id}`, { method: 'DELETE' });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not disconnect the account.');
      toast.success('Account disconnected.');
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
        body: JSON.stringify({ amount, destination, method }),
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="WhatsApp service"
        title={data ? `Welcome, ${data.worker.name.split(' ')[0]}` : 'WhatsApp service'}
        subtitle="Connect a WhatsApp account, deliver approved advertisements and earn ₦100 for every confirmed delivery."
        actions={
          <Button size="sm" variant="flat" startContent={<RefreshCw className="h-4 w-4" />} onPress={() => void load()}>
            Refresh
          </Button>
        }
      />

      {data?.settings?.messagingPaused && (
        <div className="rounded-large border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700 dark:border-warning-900 dark:bg-warning-950/40 dark:text-warning-300">
          Messaging is paused by the administrator. Delivery resumes automatically when it is turned back on.
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4">
        <StatCard icon={<Smartphone />} label="Connected accounts" value={String(data?.totals.connectedAccounts ?? 0)} />
        <StatCard icon={<MessageSquare />} label="Confirmed deliveries" value={String(data?.totals.delivered ?? 0)} />
        <StatCard icon={<CircleDollarSign />} label="Total earned" value={money(data?.totals.earnedKobo ?? 0)} />
        <StatCard icon={<Wallet />} label="Available balance" value={money(data?.totals.availableKobo ?? 0)} />
      </div>

      <Panel
        title="WhatsApp accounts"
        action={
          <div className="flex items-center gap-2">
            <Input
              size="sm"
              radius="lg"
              placeholder="Account label (optional)"
              value={label}
              onValueChange={setLabel}
              className="w-44"
            />
            <Button size="sm" color="primary" isLoading={adding} startContent={<Plus className="h-4 w-4" />} onPress={() => void addAccount()}>
              Add account
            </Button>
          </div>
        }
      >
        {loading && !data ? (
          <p className="py-8 text-center text-sm text-default-500">Loading accounts…</p>
        ) : data?.accounts.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {data.accounts.map((account) => (
              <div key={account.id} className="rounded-large border border-default-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{account.label || 'WhatsApp account'}</p>
                    <p className="text-sm text-default-500">
                      {account.phoneNumber ? `+${account.phoneNumber}` : 'Not paired yet'}
                    </p>
                  </div>
                  <Chip size="sm" color={statusColor[account.status] || 'default'} variant="flat">
                    {account.status}
                  </Chip>
                </div>

                {account.status === 'qr' && (
                  <div className="mt-4 flex flex-col items-center gap-2 rounded-large bg-default-50 p-4 dark:bg-default-100/10">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <QrCode className="h-4 w-4" /> Scan with WhatsApp
                    </div>
                    {account.qrImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={account.qrImage} alt="WhatsApp pairing QR code" className="h-56 w-56 rounded-medium bg-white p-2" />
                    ) : (
                      <p className="text-xs text-default-500">Generating the pairing code…</p>
                    )}
                    <p className="text-center text-xs text-default-500">
                      WhatsApp → Settings → Linked devices → Link a device.
                    </p>
                  </div>
                )}
                {account.status === 'connecting' && (
                  <p className="mt-3 text-sm text-default-500">Preparing the session…</p>
                )}
                {account.status === 'connected' && (
                  <p className="mt-3 flex items-center gap-1.5 text-sm text-success">
                    <BadgeCheck className="h-4 w-4" /> Delivering advertisements
                  </p>
                )}
                {account.lastError && account.status !== 'connected' && (
                  <p className="mt-2 text-xs text-danger">{account.lastError}</p>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-default-100 pt-3">
                  <span className="text-xs text-default-500">{account.messagesSent} messages sent</span>
                  {account.status !== 'disconnected' && (
                    <Button
                      size="sm"
                      variant="light"
                      color="danger"
                      startContent={<Unplug className="h-4 w-4" />}
                      onPress={() => void disconnect(account.id)}
                    >
                      Disconnect
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-large border border-dashed border-default-300 py-10 text-center">
            <p className="text-sm text-default-500">No WhatsApp account connected yet.</p>
            <Button size="sm" color="primary" className="mt-3" startContent={<Plus className="h-4 w-4" />} onPress={() => void addAccount()}>
              Add your first account
            </Button>
          </div>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Request a withdrawal">
          <form onSubmit={requestWithdrawal} className="flex flex-col gap-3">
            <p className="text-sm text-default-500">
              Available balance <span className="font-semibold text-foreground">{money(data?.totals.availableKobo ?? 0)}</span>
              {data?.settings && ` · minimum ${money(data.settings.minimumWithdrawalKobo)}`}
            </p>
            <Input
              label="Amount (₦)"
              labelPlacement="outside"
              type="number"
              min={1}
              value={amount}
              onValueChange={setAmount}
              startContent={<Banknote className="h-4 w-4 text-default-400" />}
              isRequired
            />
            <Select
              label="Payment method"
              labelPlacement="outside"
              selectedKeys={[method]}
              onSelectionChange={(keys) => setMethod(String(Array.from(keys)[0] || 'bank_transfer'))}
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
            <Button type="submit" color="primary" isLoading={requesting} className="mt-1">
              Request withdrawal
            </Button>
            <p className="text-xs text-default-400">
              Every request is reviewed by an administrator. Earnings are credited only for confirmed deliveries.
            </p>
          </form>
        </Panel>

        <Panel title="Withdrawal history">
          {data?.withdrawals.length ? (
            <div className="flex flex-col divide-y divide-default-100">
              {data.withdrawals.map((withdrawal) => (
                <div key={withdrawal.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div>
                    <p className="text-sm font-medium">{money(withdrawal.amountKobo)}</p>
                    <p className="text-xs text-default-500">
                      {new Date(withdrawal.requestedAt).toLocaleDateString()} · {withdrawal.method.replace('_', ' ')}
                    </p>
                  </div>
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
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-default-500">No withdrawal requests yet.</p>
          )}
        </Panel>
      </div>

      <Panel title="Recent deliveries">
        {data?.deliveries.length ? (
          <div className="flex flex-col divide-y divide-default-100">
            {data.deliveries.map((delivery, index) => (
              <div key={`${delivery.title}-${index}`} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <p className="flex-1 truncate text-sm font-medium">{delivery.title}</p>
                <span className="text-xs text-default-500">{delivery.phone}</span>
                <span className="text-xs text-default-400">
                  {delivery.deliveredAt || delivery.sentAt
                    ? new Date(delivery.deliveredAt || delivery.sentAt || '').toLocaleString()
                    : 'Queued'}
                </span>
                <Chip size="sm" variant="flat" color={delivery.status === 'delivered' ? 'success' : delivery.status === 'failed' ? 'danger' : 'warning'}>
                  {delivery.status}
                </Chip>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-default-500">
            No deliveries yet. Approved advertisements are assigned automatically once an account is connected.
          </p>
        )}
      </Panel>
    </div>
  );
}
