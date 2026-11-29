import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { getSessionUser } from '@/lib/auth/session';
import { homeForRole, isAdminProfile } from '@/lib/auth/admin';
import Logo from '@/components/Logo';
import LogoutButton from '@/components/LogoutButton';

export const dynamic = 'force-dynamic';

/** The administration interface. Role-based authorization is enforced here and in every API. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!isAdminProfile(user)) redirect(homeForRole(user));

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-default-200 bg-background/85 backdrop-blur-lg">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 md:h-16 md:gap-4 md:px-6">
          <Logo to="/admin" />
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary md:px-2.5 md:py-1 md:text-xs">
            Administration
          </span>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-default-500 lg:inline">{user.email}</span>
            <Link href="/worker" className="hidden text-default-500 hover:text-foreground sm:inline">Worker area</Link>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-6 md:py-8">{children}</main>
    </div>
  );
}
