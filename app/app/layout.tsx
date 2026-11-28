import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import AppShell from '@/components/AppShell';
import Onboarding from '@/components/Onboarding';
import { getSessionUser } from '@/lib/auth/session';
import { homeForRole } from '@/lib/auth/admin';
import { StoreProvider } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  // Workers and administrators have their own interfaces; no customer data is
  // shown to them here and no worker data is shown to customers.
  if (user.role !== 'customer') redirect(homeForRole(user));

  // Opening the app also nudges the delivery queue. A lost successor, a fresh
  // deployment or a repaired campaign must not sit idle until the daily run;
  // the kick is throttled and the worker only picks up work that is due.

  return (
    <StoreProvider initialUser={user}>
      <AppShell>{children}</AppShell>
      {/* Opens by itself for a new account; also replayable from Settings. */}
      <Onboarding />
    </StoreProvider>
  );
}
