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
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:px-6">
          <Logo to="/admin" />
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
            Administration
          </span>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <span className="hidden text-default-500 sm:inline">{user.email}</span>
            <Link href="/worker" className="text-default-500 hover:text-foreground">Worker area</Link>
            <Link href="/" className="text-default-500 hover:text-foreground">Quick Ads</Link>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 md:px-6">{children}</main>
    </div>
  );
}
