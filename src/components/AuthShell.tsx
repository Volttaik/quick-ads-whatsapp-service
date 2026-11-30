'use client';

import { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@heroui/react';
import SiteHeader from './SiteHeader';

export default function AuthShell({ image, title, quote, children }: { image: ReactNode; title: string; quote: string; children: ReactNode }) {
  const isLogin = usePathname().startsWith('/login');
  const alternate = isLogin ? '/register' : '/login';
  return (
    <div className="relative min-h-screen bg-background">
      <SiteHeader
        links={[{ label: 'Back to home', href: '/' }, { label: isLogin ? 'Create an account' : 'Sign in instead', href: alternate }]}
        actions={<Button as={Link} href={alternate} size="sm" variant="bordered" className="bg-background font-medium">{isLogin ? 'Register' : 'Sign in'}</Button>} />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-6 pb-12 pt-10 lg:min-h-[calc(100vh-4rem)] lg:grid-cols-2 lg:pt-0">
        {/* CSS entrance only: the card is in place and readable before any JavaScript runs. */}
        <div className="reveal mx-auto w-full max-w-sm rounded-[1.6rem] border border-default-200 bg-content1 p-6 shadow-soft-lg sm:p-8">
          {children}
        </div>
        <div className="hidden flex-col lg:flex">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-primary">{title}</p>
          <p className="mt-3 max-w-md text-3xl font-semibold leading-tight tracking-tight">{quote}</p>
          <div className="reveal mt-4 flex h-[420px] items-center justify-center [animation-delay:0.12s] [&>img]:h-full [&>img]:w-auto">
            {image}
          </div>
        </div>
      </div>
    </div>
  );
}
