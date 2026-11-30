'use client';

import { ReactNode } from 'react';
import Link from 'next/link';
import { Card, CardBody, CardHeader, Chip } from '@heroui/react';
import { Star, Play, Send, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { Ad, AdStatus } from '@/lib/types';
import { compact } from '@/lib/store';

export function PageHeader({ eyebrow, title, subtitle, image, actions }: { eyebrow?: string; title: string; subtitle?: string; image?: ReactNode; actions?: ReactNode }) {
  return (
    <section className="relative flex items-end justify-between gap-6 border-b border-default-200">
      <div className="max-w-xl pb-6 pt-1">
        {eyebrow && <p className="text-xs font-medium uppercase tracking-[0.08em] text-primary">{eyebrow}</p>}
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-default-500 md:text-[15px]">{subtitle}</p>}
        {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
      </div>
      {image && <div className="hidden h-44 shrink-0 sm:block md:h-56 [&>img]:character [&>img]:h-full [&>img]:w-auto">{image}</div>}
    </section>
  );
}

/** A titled block with an optional inline action, used for every dashboard list. */
export function Section({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('flex flex-col gap-3', className)}>
      {(title || action) && (
        <div className="flex items-end justify-between gap-3">
          <div>
            {title && <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-default-500">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({ icon, label, value, delta }: { icon: ReactNode; label: string; value: string; delta?: string }) {
  return (
    <div className="flex flex-col gap-2 border-l-2 border-primary/30 pl-4">
      <div className="flex items-center gap-2 text-default-500"><span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span><span className="text-sm">{label}</span></div>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold tracking-tight">{value}</span>
        {delta && <span className="text-xs font-medium text-success-600">{delta}</span>}
      </div>
    </div>
  );
}

/**
 * Compact statistic tile for a phone screen: a number, a short label and an
 * icon. Four fit across a 360px viewport without shrinking the value text.
 */
export function StatTile({
  icon,
  label,
  value,
  note,
  tone = 'default',
}: {
  icon?: ReactNode;
  label: string;
  value: string | number;
  note?: string;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
}) {
  const tones: Record<string, string> = {
    default: 'text-foreground',
    primary: 'text-primary',
    success: 'text-success',
    warning: 'text-warning-600',
    danger: 'text-danger',
  };
  return (
    <div className="rounded-large border border-default-200 bg-content1 p-3">
      <div className="flex items-center gap-1.5 text-default-500">
        {icon && <span className="[&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>}
        <span className="truncate text-[11px] font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className={cn('mt-1.5 text-xl font-semibold tabular-nums tracking-tight', tones[tone])}>{value}</p>
      {note && <p className="mt-0.5 truncate text-[11px] text-default-400">{note}</p>}
    </div>
  );
}

/** Horizontally scrollable segmented control that stays usable on a phone. */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: {
  items: { key: T; label: string; count?: number }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0"
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(item.key)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-colors',
              'min-h-10 active:scale-[0.98]',
              active
                ? 'border-primary bg-primary text-white shadow-sm'
                : 'border-default-200 bg-content1 text-default-600 hover:border-default-300',
            )}
          >
            {item.label}
            {typeof item.count === 'number' && item.count > 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                  active ? 'bg-white/25 text-white' : 'bg-default-100 text-default-600',
                )}
              >
                {compact(item.count)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** One compact, tappable row. The whole row is the tap target. */
export function ListRow({
  title,
  subtitle,
  meta,
  trailing,
  href,
  onClick,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  href?: string;
  onClick?: () => void;
  className?: string;
}) {
  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">{title}</div>
        {subtitle && <div className="mt-0.5 text-xs text-default-500">{subtitle}</div>}
        {meta && <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-default-400">{meta}</div>}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </>
  );
  const classes = cn(
    'flex w-full items-center gap-3 border-b border-default-100 px-1 py-3 text-left last:border-0',
    (href || onClick) && 'transition-colors hover:bg-default-50/60 dark:hover:bg-default-100/5',
    className,
  );
  if (href) return <Link href={href} className={classes}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={classes}>{body}</button>;
  return <div className={classes}>{body}</div>;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-large border border-dashed border-default-300 bg-content1 px-6 py-10 text-center transition-shadow">
      {icon && <span className="grid h-11 w-11 place-items-center rounded-full bg-default-100 text-default-500 [&>svg]:h-5 [&>svg]:w-5">{icon}</span>}
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="max-w-xs text-xs text-default-500">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

const statusColor: Record<AdStatus, 'success' | 'warning' | 'primary' | 'default' | 'danger'> = {
  draft: 'default', awaiting_payment: 'warning', pending: 'primary', processing: 'warning',
  published: 'success', failed: 'danger', cancelled: 'default',
};
/** Plain-language labels: a paid campaign is never "pending" to the customer. */
const statusLabel: Record<AdStatus, string> = {
  draft: 'Draft',
  awaiting_payment: 'Awaiting payment',
  pending: 'Queued',
  processing: 'Delivering',
  published: 'Published',
  failed: 'Needs attention',
  cancelled: 'Cancelled',
};
export function StatusChip({ status, paused = false }: { status: AdStatus; paused?: boolean }) {
  if (paused) {
    return <Chip size="sm" variant="flat" color="warning">Paused</Chip>;
  }
  return <Chip size="sm" variant="flat" color={statusColor[status]}>{statusLabel[status] || status.replace(/_/g, ' ')}</Chip>;
}

export function Thumb({ ad, className, fit = 'cover' }: { ad: Ad; className?: string; fit?: 'cover' | 'contain' }) {
  return (
    <div className={cn('relative flex items-end justify-center overflow-hidden bg-gradient-to-b from-orange-50 to-default-100', className)}>
      {ad.mediaUrl && ad.mediaType === 'video' ? (
        <video src={ad.mediaUrl} muted playsInline preload="metadata" className={cn('h-full w-full', fit === 'contain' ? 'object-contain' : 'object-cover')} />
      ) : (
        <img
          src={ad.thumbnail}
          alt={ad.title}
          className={cn(ad.mediaUrl ? cn('h-full w-full', fit === 'contain' ? 'object-contain' : 'object-cover') : 'character h-[92%] w-auto')}
        />
      )}
      {ad.mediaType === 'video' && <span className="absolute left-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full bg-foreground/80 text-background"><Play className="h-3 w-3 fill-current" /></span>}
    </div>
  );
}

export function AdCard({ ad }: { ad: Ad }) {
  return (
    <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.2 }}>
      <Card as={Link} href={`/app/ads/${ad.id}`} shadow="none" className="block border border-default-200 transition-shadow dark:ring-1 dark:ring-white/[0.04]">
        <Thumb ad={ad} className="aspect-[4/3]" />
        <CardBody className="gap-1 p-4">
          <div className="flex items-center justify-between"><span className="text-xs text-default-500">{ad.submittedAt ? new Date(ad.submittedAt).toLocaleDateString() : 'Not submitted'}</span><StatusChip status={ad.submissionStatus} paused={ad.paused} /></div>
          <p className="truncate font-medium">{ad.title}</p>
          <p className="line-clamp-2 text-sm text-default-500">{ad.message}</p>
          {ad.campaign && ad.campaign.targetReach > 0 && (
            <div className="mt-1">
              <div className="flex items-center justify-between text-[11px] text-default-500">
                <span>{compact(ad.campaign.uniqueReached)} / {compact(ad.campaign.targetReach)} recipients</span>
                <span>{ad.campaign.progress}%</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-default-100">
                <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(2, Math.min(100, ad.campaign.progress))}%` }} />
              </div>
            </div>
          )}
          <div className="mt-2 flex gap-4 text-xs text-default-500">
            <span className="flex items-center gap-1"><Send className="h-3.5 w-3.5" />{compact(ad.sentCount)} sent</span>
            {ad.reachedCount > 0 && <span className="ml-auto">{compact(ad.reachedCount)} reached</span>}
          </div>
        </CardBody>
      </Card>
    </motion.div>
  );
}

export function Stars({ value, size = 'h-4 w-4' }: { value: number; size?: string }) {
  return <div className="flex gap-0.5">{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cn(size, i <= Math.round(value) ? 'fill-warning text-warning' : 'text-default-300')} />)}</div>;
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card shadow="none" className={cn('border border-default-200 dark:ring-1 dark:ring-white/[0.04]', className)}>
      {title && <CardHeader className="flex items-center justify-between px-5 pt-5 pb-0"><h2 className="text-[15px] font-semibold">{title}</h2>{action}</CardHeader>}
      <CardBody className="p-5">{children}</CardBody>
    </Card>
  );
}

/**
 * Flat text panel for the account area: a hairline border, an optional title
 * row and ruled content. Account screens stay flat, so long lists of reviews,
 * activity or submissions read as one surface instead of stacked cards.
 */
export function TextCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('overflow-hidden rounded-large border border-default-200 bg-content1', className)}>
      {(title || action) && (
        <div className="flex items-end justify-between gap-3 border-b border-default-100 px-4 py-3">
          <div>
            {title && <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-default-500">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="px-4">{children}</div>
    </section>
  );
}

export function FadeIn({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <div className="reveal" style={delay ? { animationDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}

/** "View all" link used at the end of a dashboard section. */
export function ViewAll({ href, label = 'View all' }: { href: string; label?: string }) {
  return (
    <Link href={href} className="flex items-center gap-0.5 text-xs font-medium text-primary">
      {label}
      <ChevronRight className="h-3.5 w-3.5" />
    </Link>
  );
}
