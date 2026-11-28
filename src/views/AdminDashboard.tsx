'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem, Tab, Tabs } from '@heroui/react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Megaphone,
  Plus,
  RefreshCw,
  Settings2,
  Smartphone,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { PageHeader, Panel, StatCard } from '@/components/ui';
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
    openWithdrawals: number;
    advertisements: number;
    pendingAdvertisements: number;
  };
  settings: {
    dailyMessageMode: 1 | 2;
    rewardPerMessageKobo: number;
    minimumWithdrawalKobo: number;
    messagingPaused: boolean;
    batchSize: number;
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

export default function AdminDashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [workerForm, setWorkerForm] = useState({ name: '', email: '', password: '' });
  const [passwordTarget, setPasswordTarget] = useState<Worker | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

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

  const createWorker = async (event: React.FormEvent) => {
    event.preventDefault();
    const created = await call('/api/admin/workers', 'POST', workerForm, 'Service worker created.');
    if (created) setWorkerForm({ name: '', email: '', password: '' });
  };

  const openPasswordReset = (worker: Worker) => {
    setPasswordTarget(worker);
    setNewPassword('');
    setPasswordError('');
  };

  const resetPassword = async () => {
    if (!passwordTarget) return;
    if (newPassword.trim().length < 8) {
      setPasswordError('Use at least 8 characters.');
      return;
    }
    const saved = await call(
      `/api/admin/workers/${passwordTarget.id}`,
      'PATCH',
      { password: newPassword.trim() },
      'Service password updated.',
    );
    if (saved) {
      setPasswordTarget(null);
      setNewPassword('');
      setPasswordError('');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Quick Ads control centre"
        subtitle="Service workers, WhatsApp messaging, withdrawals and advertisements — all from one database."
        actions={<Button size="sm" variant="flat" startContent={<RefreshCw className="h-4 w-4" />} onPress={() => void load()}>Refresh</Button>}
      />

      {data?.settings.messagingPaused && (
        <div className="rounded-large border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700 dark:border-warning-900 dark:bg-warning-950/40 dark:text-warning-300">
          Global messaging is paused. No new WhatsApp messages are queued until it is resumed.
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-5">
        <StatCard icon={<Users />} label="Service workers" value={String(data?.counts.workers ?? 0)} />
        <StatCard icon={<Smartphone />} label="Connected accounts" value={String(data?.counts.connectedAccounts ?? 0)} />
        <StatCard icon={<CheckCircle2 />} label="Confirmed deliveries" value={String(data?.counts.delivered ?? 0)} />
        <StatCard icon={<Wallet />} label="Rewards earned" value={money(data?.counts.rewardKobo ?? 0)} />
        <StatCard icon={<AlertTriangle />} label="Open withdrawals" value={String(data?.counts.openWithdrawals ?? 0)} />
      </div>

      <Tabs aria-label="Administration sections" variant="underlined" classNames={{ tabList: 'gap-2' }}>
        <Tab key="workers" title={<span className="flex items-center gap-2"><UserCheck className="h-4 w-4" /> Workers</span>}>
          <div className="flex flex-col gap-4 pt-4">
            <Panel title="Create a service worker">
              <form onSubmit={createWorker} className="grid gap-3 md:grid-cols-3">
                <Input label="Name" labelPlacement="outside" value={workerForm.name} onValueChange={(value) => setWorkerForm((form) => ({ ...form, name: value }))} isRequired />
                <Input label="Service email" labelPlacement="outside" type="email" value={workerForm.email} onValueChange={(value) => setWorkerForm((form) => ({ ...form, email: value }))} isRequired />
                <Input label="Service password" labelPlacement="outside" type="password" value={workerForm.password} onValueChange={(value) => setWorkerForm((form) => ({ ...form, password: value }))} isRequired />
                <div className="md:col-span-3">
                  <Button type="submit" color="primary" isLoading={busy} startContent={<Plus className="h-4 w-4" />}>
                    Create worker
                  </Button>
                  <p className="mt-2 text-xs text-default-400">
                    Workers sign in on the normal Quick Ads login page and are taken to the WhatsApp service dashboard.
                  </p>
                </div>
              </form>
            </Panel>

            <Panel title="Service workers">
              {data?.workers.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase text-default-400">
                      <tr>
                        <th className="py-2 pr-4">Worker</th>
                        <th className="py-2 pr-4">Accounts</th>
                        <th className="py-2 pr-4">Delivered</th>
                        <th className="py-2 pr-4">Earned</th>
                        <th className="py-2 pr-4">Available</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-default-100">
                      {data.workers.map((worker) => (
                        <tr key={worker.id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium">{worker.name}</p>
                            <p className="text-xs text-default-500">{worker.email}</p>
                          </td>
                          <td className="py-3 pr-4">{worker.connectedAccounts}/{worker.accounts}</td>
                          <td className="py-3 pr-4">{worker.delivered}</td>
                          <td className="py-3 pr-4">{money(worker.earnedKobo)}</td>
                          <td className="py-3 pr-4">{money(worker.availableKobo)}</td>
                          <td className="py-3 pr-4">
                            <Chip size="sm" variant="flat" color={worker.suspended ? 'danger' : 'success'}>
                              {worker.suspended ? 'suspended' : 'active'}
                            </Chip>
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="light" onPress={() => openPasswordReset(worker)}>Password</Button>
                              <Button
                                size="sm"
                                variant="light"
                                color={worker.suspended ? 'success' : 'danger'}
                                onPress={() => void call(`/api/admin/workers/${worker.id}`, 'PATCH', { suspended: !worker.suspended }, worker.suspended ? 'Worker reactivated.' : 'Worker suspended.')}
                              >
                                {worker.suspended ? 'Reactivate' : 'Suspend'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-default-500">No service workers yet.</p>
              )}
            </Panel>
          </div>
        </Tab>

        <Tab key="messaging" title={<span className="flex items-center gap-2"><Settings2 className="h-4 w-4" /> Messaging</span>}>
          <div className="flex flex-col gap-4 pt-4">
            <Panel title="Daily allocation and rewards">
              <div className="grid gap-3 md:grid-cols-4">
                <Select
                  label="Messages per account / 24h"
                  labelPlacement="outside"
                  selectedKeys={[String(data?.settings.dailyMessageMode ?? 1)]}
                  onSelectionChange={(keys) =>
                    void call('/api/admin/settings', 'PATCH', { dailyMessageMode: Number(Array.from(keys)[0]) }, 'Daily allocation updated.')
                  }
                >
                  <SelectItem key="1">1 message per account</SelectItem>
                  <SelectItem key="2">2 messages per account</SelectItem>
                </Select>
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
                <div className="flex items-end">
                  <Button
                    color={data?.settings.messagingPaused ? 'success' : 'danger'}
                    variant="flat"
                    isLoading={busy}
                    onPress={() => void call('/api/admin/settings', 'PATCH', { messagingPaused: !data?.settings.messagingPaused }, data?.settings.messagingPaused ? 'Messaging resumed.' : 'Messaging paused.')}
                  >
                    {data?.settings.messagingPaused ? 'Resume messaging' : 'Pause messaging globally'}
                  </Button>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-4 border-t border-default-100 pt-4 text-sm md:grid-cols-4">
                <div><p className="text-xs text-default-500">Queued</p><p className="font-semibold">{data?.queue.queued ?? 0}</p></div>
                <div><p className="text-xs text-default-500">Sending</p><p className="font-semibold">{data?.queue.submitting ?? 0}</p></div>
                <div><p className="text-xs text-default-500">Awaiting confirmation</p><p className="font-semibold">{data?.queue.submitted ?? 0}</p></div>
                <div><p className="text-xs text-default-500">Failed</p><p className="font-semibold">{data?.queue.failed ?? 0}</p></div>
                <div><p className="text-xs text-default-500">Opted-in audience</p><p className="font-semibold">{data?.audience.subscribed ?? 0}</p></div>
                <div><p className="text-xs text-default-500">Awaiting approval</p><p className="font-semibold">{data?.audience.pending ?? 0}</p></div>
                <div><p className="text-xs text-default-500">Opted out</p><p className="font-semibold">{data?.audience.unsubscribed ?? 0}</p></div>
                <div><p className="text-xs text-default-500">Messages acknowledged</p><p className="font-semibold">{data?.counts.sent ?? 0}</p></div>
              </div>
            </Panel>

            <Panel title="Connected WhatsApp accounts">
              {data?.accounts.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase text-default-400">
                      <tr><th className="py-2 pr-4">Worker</th><th className="py-2 pr-4">Account</th><th className="py-2 pr-4">Number</th><th className="py-2 pr-4">Sent</th><th className="py-2">Status</th></tr>
                    </thead>
                    <tbody className="divide-y divide-default-100">
                      {data.accounts.map((account) => (
                        <tr key={account.id}>
                          <td className="py-3 pr-4">{account.workerName}<p className="text-xs text-default-500">{account.workerEmail}</p></td>
                          <td className="py-3 pr-4">{account.label || '—'}</td>
                          <td className="py-3 pr-4">{account.phoneNumber ? `+${account.phoneNumber}` : '—'}</td>
                          <td className="py-3 pr-4">{account.messagesSent}</td>
                          <td className="py-3">
                            <Chip size="sm" variant="flat" color={account.status === 'connected' ? 'success' : account.status === 'error' ? 'danger' : 'warning'}>
                              {account.status}
                            </Chip>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-default-500">No WhatsApp accounts connected yet.</p>
              )}
            </Panel>

            <Panel title="Failed deliveries">
              {data?.failedDeliveries.length ? (
                <div className="flex flex-col divide-y divide-default-100">
                  {data.failedDeliveries.map((delivery) => (
                    <div key={delivery.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="flex-1 truncate text-sm font-medium">{delivery.title}</p>
                        <span className="text-xs text-default-500">{delivery.phone}</span>
                        <span className="text-xs text-default-400">{delivery.workerName || 'Unassigned'}</span>
                      </div>
                      <p className="text-xs text-danger">{delivery.error || 'No provider reason recorded.'}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-default-500">No failed deliveries.</p>
              )}
            </Panel>
          </div>
        </Tab>

        <Tab key="withdrawals" title={<span className="flex items-center gap-2"><Wallet className="h-4 w-4" /> Withdrawals</span>}>
          <div className="pt-4">
            <Panel title="Withdrawal requests">
              {data?.withdrawals.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase text-default-400">
                      <tr><th className="py-2 pr-4">Worker</th><th className="py-2 pr-4">Amount</th><th className="py-2 pr-4">Method</th><th className="py-2 pr-4">Destination</th><th className="py-2 pr-4">Status</th><th className="py-2" /></tr>
                    </thead>
                    <tbody className="divide-y divide-default-100">
                      {data.withdrawals.map((withdrawal) => (
                        <tr key={withdrawal.id}>
                          <td className="py-3 pr-4">{withdrawal.workerName}<p className="text-xs text-default-500">{withdrawal.workerEmail}</p></td>
                          <td className="py-3 pr-4 font-medium">{money(withdrawal.amountKobo)}</td>
                          <td className="py-3 pr-4">{withdrawal.method.replace('_', ' ')}</td>
                          <td className="py-3 pr-4 text-xs">{withdrawal.destination}</td>
                          <td className="py-3 pr-4">
                            <Chip size="sm" variant="flat" color={withdrawal.status === 'paid' ? 'success' : withdrawal.status === 'rejected' ? 'danger' : withdrawal.status === 'approved' ? 'primary' : 'warning'}>
                              {withdrawal.status}
                            </Chip>
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex justify-end gap-1">
                              {withdrawal.status === 'requested' && (
                                <>
                                  <Button size="sm" color="primary" variant="flat" onPress={() => void call(`/api/admin/withdrawals/${withdrawal.id}`, 'PATCH', { action: 'approve' }, 'Withdrawal approved.')}>Approve</Button>
                                  <Button size="sm" color="danger" variant="light" onPress={() => void call(`/api/admin/withdrawals/${withdrawal.id}`, 'PATCH', { action: 'reject' }, 'Withdrawal rejected.')}>Reject</Button>
                                </>
                              )}
                              {withdrawal.status === 'approved' && (
                                <Button size="sm" color="success" variant="flat" onPress={() => void call(`/api/admin/withdrawals/${withdrawal.id}`, 'PATCH', { action: 'paid' }, 'Marked as paid.')}>Mark paid</Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-default-500">No withdrawal requests yet.</p>
              )}
            </Panel>
          </div>
        </Tab>

        <Tab key="ads" title={<span className="flex items-center gap-2"><Megaphone className="h-4 w-4" /> Advertisements</span>}>
          <div className="pt-4">
            <Panel
              title="Customer advertisements"
              action={<span className="text-xs text-default-500"><Activity className="mr-1 inline h-3 w-3" />{data?.counts.pendingAdvertisements ?? 0} awaiting delivery</span>}
            >
              {data?.ads.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase text-default-400">
                      <tr><th className="py-2 pr-4">Advertisement</th><th className="py-2 pr-4">Advertiser</th><th className="py-2 pr-4">Delivery</th><th className="py-2 pr-4">Approval</th><th className="py-2" /></tr>
                    </thead>
                    <tbody className="divide-y divide-default-100">
                      {data.ads.map((ad) => (
                        <tr key={ad.id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium">{ad.title}</p>
                            <p className="text-xs text-default-500">{ad.paused ? 'paused' : ad.status}</p>
                          </td>
                          <td className="py-3 pr-4">{ad.ownerName}<p className="text-xs text-default-500">{ad.ownerEmail}</p></td>
                          <td className="py-3 pr-4">{ad.delivered}/{ad.targetReach || '—'}{ad.failed > 0 && <span className="text-xs text-danger"> · {ad.failed} failed</span>}</td>
                          <td className="py-3 pr-4">
                            <Chip size="sm" variant="flat" color={ad.approvalStatus === 'approved' ? 'success' : ad.approvalStatus === 'rejected' ? 'danger' : 'warning'}>
                              {ad.approvalStatus}
                            </Chip>
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex justify-end gap-1">
                              {ad.approvalStatus !== 'approved' && (
                                <Button size="sm" variant="flat" color="success" onPress={() => void call(`/api/admin/ads/${ad.id}`, 'PATCH', { action: 'approve' }, 'Advertisement approved.')}>Approve</Button>
                              )}
                              {ad.approvalStatus !== 'rejected' && (
                                <Button size="sm" variant="light" color="danger" onPress={() => void call(`/api/admin/ads/${ad.id}`, 'PATCH', { action: 'reject' }, 'Advertisement rejected.')}>Reject</Button>
                              )}
                              <Button size="sm" variant="light" onPress={() => void call(`/api/admin/ads/${ad.id}`, 'PATCH', { action: ad.paused ? 'resume' : 'pause' }, ad.paused ? 'Campaign resumed.' : 'Campaign paused.')}>
                                {ad.paused ? 'Resume' : 'Pause'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-default-500">No advertisements yet.</p>
              )}
            </Panel>
          </div>
        </Tab>
      </Tabs>

      <Modal
        isOpen={Boolean(passwordTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPasswordTarget(null);
            setNewPassword('');
            setPasswordError('');
          }
        }}
        size="sm"
      >
        <ModalContent>
          {(close) => (
            <>
              <ModalHeader>Set a service password</ModalHeader>
              <ModalBody>
                <p className="text-sm text-default-500">
                  {passwordTarget?.name} will sign in with this password on the normal login page.
                </p>
                <Input
                  autoFocus
                  label="New service password"
                  labelPlacement="outside"
                  type="password"
                  value={newPassword}
                  onValueChange={(value) => {
                    setNewPassword(value);
                    setPasswordError('');
                  }}
                  isInvalid={Boolean(passwordError)}
                />
                {passwordError && <p className="text-tiny text-danger" role="alert">{passwordError}</p>}
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={close}>Cancel</Button>
                <Button color="primary" isLoading={busy} onPress={() => void resetPassword()}>Update password</Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      <p className="text-center text-xs text-default-400">
        {loading ? 'Loading…' : 'All figures above come from database records.'}
      </p>
    </div>
  );
}
