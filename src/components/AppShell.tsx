'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  Home,
  Plus,
  Megaphone,
  User,
  Bell,
  BarChart3,
  Star,
  Wallet,
  Settings,
  HelpCircle,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { Avatar, Badge, Button, Dropdown, DropdownItem, DropdownMenu, DropdownSection, DropdownTrigger } from '@heroui/react';
import { cn } from '@/lib/utils';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import { useStore } from '@/lib/store';

/**
 * Five destinations, the same five everywhere.
 *
 * Home, My ads, Create, Wallet and Profile are the whole user journey:
 * see where things stand, manage advertisements, start one, check money and
 * edit the account. Secondary pages (analytics, reviews, notifications,
 * settings, help) live in the account menu so the bar never becomes a
 * dumping ground.
 */
const tabs = [
  { href: '/app', icon: Home, label: 'Home', exact: true },
  { href: '/app/ads', icon: Megaphone, label: 'Ads' },
  { href: '/app/create', icon: Plus, label: 'Create', primary: true },
  { href: '/app/wallet', icon: Wallet, label: 'Wallet' },
  { href: '/app/profile', icon: User, label: 'Profile' },
];

const secondary = [
  { href: '/app/analytics', icon: BarChart3, label: 'Analytics' },
  { href: '/app/reviews', icon: Star, label: 'Reviews' },
  { href: '/app/notifications', icon: Bell, label: 'Notifications' },
  { href: '/app/settings', icon: Settings, label: 'Settings' },
  { href: '/app/help', icon: HelpCircle, label: 'Help center' },
];

function isActive(pathname: string, href: string, exact = false) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { profile, notifications, logout } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const unread = notifications.filter((notification) => !notification.read).length;
  const signOut = async () => {
    await logout();
  };
  const go = (key: string) => (key === 'logout' ? void signOut() : router.push(String(key)));

  return (
    <div className="relative min-h-screen bg-background pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-10">
      <div className="bg-dots pointer-events-none fixed inset-x-0 top-0 h-[360px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <header className="sticky top-0 z-40 border-b border-default-200 bg-background/85 shadow-soft-xs backdrop-blur-lg dark:shadow-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 md:h-16 md:px-6">
          <Logo to="/app" />
          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Main">
            {tabs.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'rounded-medium px-3 py-1.5 text-sm transition-colors',
                  isActive(pathname, item.href, item.exact) ? 'bg-default-100 font-medium text-foreground' : 'text-default-500 hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <Button isIconOnly variant="light" size="sm" onPress={() => router.push('/app/notifications')} aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}>
              <Badge content={unread || undefined} color="primary" size="sm" isInvisible={!unread}><Bell className="h-5 w-5" /></Badge>
            </Button>
            <Dropdown placement="bottom-end">
              <DropdownTrigger>
                <Avatar as="button" size="sm" src={profile.avatar || undefined} name={profile.name} className="bg-orange-50" aria-label="Account menu" />
              </DropdownTrigger>
              <DropdownMenu aria-label="Account" onAction={(key) => go(String(key))}>
                <DropdownSection title={profile.email} showDivider>
                  <DropdownItem key="/app/profile" startContent={<User className="h-4 w-4" />}>My profile</DropdownItem>
                </DropdownSection>
                <DropdownSection title="Workspace" showDivider>
                  {secondary.map((item) => (
                    <DropdownItem key={item.href} startContent={<item.icon className="h-4 w-4" />}>{item.label}</DropdownItem>
                  ))}
                </DropdownSection>
                <DropdownItem key="logout" color="danger" className="text-danger" startContent={<LogOut className="h-4 w-4" />}>Log out</DropdownItem>
              </DropdownMenu>
            </Dropdown>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-4 py-5 md:px-6 md:py-8">
        {/*
          The App Router owns route rendering. The key restarts a CSS-only fade
          whose base state is fully visible, so a page never depends on a client
          animation to appear.
        */}
        <div key={pathname} className="route-fade">
          {children}
        </div>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-default-200 bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_28px_-20px_rgba(24,24,27,0.35)] backdrop-blur-lg dark:shadow-[0_-10px_28px_-18px_rgba(0,0,0,0.9)] md:hidden"
        aria-label="Main"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-5">
          {tabs.map((item) => {
            const active = isActive(pathname, item.href, item.exact);
            if (item.primary) {
              return (
                <Link key={item.href} href={item.href} aria-label={item.label} className="flex flex-col items-center justify-center">
                  <span
                    className={cn(
                      'grid h-10 w-10 place-items-center rounded-full text-white shadow-md transition-transform active:scale-95',
                      active ? 'bg-primary ring-4 ring-primary/20' : 'bg-primary/90',
                    )}
                  >
                    <Plus className="h-5 w-5" />
                  </span>
                  <span className="sr-only">{item.label}</span>
                </Link>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 text-[11px] transition-colors',
                  active ? 'font-medium text-primary' : 'text-default-500',
                )}
              >
                <item.icon className={cn('h-5 w-5', active && 'stroke-[2.4]')} />
                {item.label}
                {active && <span className="absolute -top-px h-0.5 w-6 rounded-full bg-primary" />}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
