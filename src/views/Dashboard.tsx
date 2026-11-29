'use client';

import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Gauge,
  Megaphone,
  Plus,
  Send,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { Button } from '@heroui/react';
import ViewsChart from '@/components/ViewsChart';
import QuickAdsBanner from '@/components/QuickAdsBanner';
import CompensationCard from '@/components/CompensationCard';
import { AdCard, EmptyState, FadeIn, Section, StatTile, ViewAll } from '@/components/ui';
import { compact, useStore } from '@/lib/store';

/**
 * The customer's home screen, in priority order:
 * greeting and the one action that matters, anything that needs attention,
 * the campaign currently running, headline numbers, then history.
 */
export default function Dashboard() {
  const { profile, ads, reviews, notifications, stats, loading } = useStore();

  const running = ads.filter((ad) => ad.submissionStatus === 'processing' && !ad.paused);
  const published = ads.filter((ad) => ad.submissionStatus === 'published' || ad.submissionStatus === 'processing');
  const needsAttention = ads.filter(
    (ad) => ad.submissionStatus === 'failed' || (ad.submissionStatus === 'awaiting_payment' && ad.paymentStatus !== 'successful'),
  );
  const hero = running[0] || published[0] || null;
  const chart = (stats?.activity || []).map((point) => ({ day: point.day, views: point.submitted, clicks: point.published }));
  const firstName = (profile.name || 'there').split(' ')[0];

  const quickActions = [
    { href: '/app/create', icon: Plus, label: 'New ad' },
    { href: '/app/ads', icon: Megaphone, label: 'My ads' },
    { href: '/app/wallet', icon: Wallet, label: 'Payments' },
    { href: '/app/analytics', icon: BarChart3, label: 'Analytics' },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Greeting — the first thing a customer reads, with the primary action. */}
      <section className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-primary">Overview</p>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight sm:text-3xl">Hi, {firstName}</h1>
          <p className="mt-1 text-sm text-default-500">
            {loading && !stats
              ? 'Loading your workspace…'
              : `${stats?.totalAds ?? 0} campaigns · ${compact(stats?.totalDelivered ?? 0)} messages delivered`}
          </p>
        </div>
        <Button as={Link} href="/app/create" color="primary" size="sm" className="shrink-0 font-medium" startContent={<Plus className="h-4 w-4" />}>
          New ad
        </Button>
      </section>

      {needsAttention.length > 0 && (
        <Link
          href="/app/ads"
          className="flex items-center gap-3 rounded-large border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800 transition-colors hover:bg-warning-100 dark:border-warning-900/60 dark:bg-warning-950/30 dark:text-warning-300"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="flex-1">
            {needsAttention.length} campaign{needsAttention.length > 1 ? 's' : ''} need{needsAttention.length > 1 ? '' : 's'} attention.
          </span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </Link>
      )}

      {/* The campaign that is live right now, with real progress. */}
      {hero ? (
        <FadeIn>
          <Link href={`/app/ads/${hero.id}`} className="block">
            <div className="relative overflow-hidden rounded-2xl bg-zinc-900 p-5 text-white shadow-lg">
              <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-primary/25 blur-2xl" />
              <div className="relative">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.08em] text-zinc-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  {hero.paused ? 'Paused campaign' : hero.submissionStatus === 'processing' ? 'Delivering now' : 'Published'}
                </div>
                <p className="mt-2 line-clamp-2 text-lg font-semibold leading-snug">{hero.title}</p>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-2xl font-semibold tabular-nums">{compact(hero.campaign?.uniqueReached ?? hero.reachedCount)}</p>
                    <p className="text-xs text-zinc-400">
                      of {compact(hero.campaign?.targetReach ?? 0)} recipients reached
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-semibold tabular-nums">{hero.campaign?.progress ?? 0}%</p>
                    <p className="text-xs text-zinc-400">{compact(hero.sentCount)} sent</p>
                  </div>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-700"
                    style={{ width: `${Math.max(2, Math.min(100, hero.campaign?.progress ?? 0))}%` }}
                  />
                </div>
                <p className="mt-3 flex items-center gap-1 text-xs text-zinc-400">
                  Open campaign report <ArrowRight className="h-3.5 w-3.5" />
                </p>
              </div>
            </div>
          </Link>
        </FadeIn>
      ) : (
        !loading && (
          <EmptyState
            icon={<Megaphone />}
            title="No campaign running yet"
            description="Write an advertisement, choose a package and Quick Ads delivers it over WhatsApp."
            action={<Button as={Link} href="/app/create" color="primary" size="sm">Create your first ad</Button>}
          />
        )
      )}

      {/* Quick actions: one tap to each common destination. */}
      <nav aria-label="Quick actions" className="grid grid-cols-4 gap-2">
        {quickActions.map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="flex flex-col items-center gap-1.5 rounded-large border border-default-200 bg-content1 py-3 text-[11px] font-medium text-default-600 transition-colors hover:border-primary/40 hover:text-primary active:scale-[0.98]"
          >
            <action.icon className="h-5 w-5" />
            {action.label}
          </Link>
        ))}
      </nav>

      <Section title="Delivery performance" description="From WhatsApp acknowledgements">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatTile icon={<Send />} label="Sent" value={compact(stats?.totalSent ?? 0)} />
          <StatTile icon={<Sparkles />} label="Delivered" value={compact(stats?.totalDelivered ?? 0)} tone="success" />
          <StatTile icon={<Users />} label="Recipients" value={compact(stats?.totalRecipients ?? 0)} />
          <StatTile
            icon={<Gauge />}
            label="Delivery rate"
            value={`${stats?.deliveryRate ?? 0}%`}
            tone={(stats?.deliveryRate ?? 0) >= 80 ? 'success' : 'warning'}
          />
        </div>
      </Section>

      <CompensationCard />

      <Section title="This week" description="Submitted · Published" action={<ViewAll href="/app/analytics" label="Analytics" />}>
        <div className="rounded-large border border-default-200 bg-content1 p-4">
          {chart.length ? (
            <ViewsChart data={chart} />
          ) : (
            <div className="grid h-[180px] place-items-center text-center text-sm text-default-500">
              No submissions yet this week.
            </div>
          )}
        </div>
      </Section>

      <Section
        title="Your campaigns"
        description={`${ads.length} total`}
        action={<ViewAll href="/app/ads" label="Manage" />}
      >
        {ads.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ads.slice(0, 3).map((ad) => <AdCard key={ad.id} ad={ad} />)}
          </div>
        ) : (
          <EmptyState
            icon={<Megaphone />}
            title="Nothing created yet"
            description="Your advertisements appear here as soon as you create one."
            action={<Button as={Link} href="/app/create" size="sm" variant="flat" color="primary">Start now</Button>}
          />
        )}
      </Section>

      {reviews.length > 0 && (
        <Section title="Latest reviews" action={<ViewAll href="/app/reviews" />}>
          <div className="rounded-large border border-default-200 bg-content1 px-4">
            {reviews.slice(0, 3).map((review) => (
              <div key={review.id} className="flex gap-3 border-b border-default-100 py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">{review.name}</p>
                    <span className="flex items-center gap-0.5 text-xs text-warning">★ {review.rating}</span>
                  </div>
                  <p className="line-clamp-2 text-sm text-default-500">{review.text}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Recent activity" action={<ViewAll href="/app/notifications" />}>
        {notifications.length ? (
          <div className="rounded-large border border-default-200 bg-content1 px-4">
            {notifications.slice(0, 4).map((notification) => (
              <div key={notification.id} className="flex items-start gap-3 border-b border-default-100 py-3 last:border-0">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.read ? 'bg-default-300' : 'bg-primary'}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{notification.title}</p>
                  <p className="line-clamp-2 text-xs text-default-500">{notification.body}</p>
                </div>
                <span className="shrink-0 text-[11px] text-default-400">{notification.time}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-large border border-default-200 bg-content1 py-6 text-center text-sm text-default-500">
            No notifications yet.
          </p>
        )}
      </Section>

      <QuickAdsBanner />
    </div>
  );
}
