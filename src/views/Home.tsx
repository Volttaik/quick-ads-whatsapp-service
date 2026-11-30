'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Eye,
  MousePointerClick,
  Pause,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { LogoMark } from '@/components/Logo';
import SiteHeader from '@/components/SiteHeader';
import { PACKAGES, formatMessages, formatNaira } from '@/lib/packages';
import { cn } from '@/lib/utils';

const NAV = [
  { label: 'How it works', href: '#how' },
  { label: 'For workers', href: '#earnings' },
  { label: 'Pricing', href: '#pricing' },
];

function Nav() {
  return (
    <SiteHeader
      links={NAV}
      solid
      actions={
        <>
          <Link href="/login" className="hidden px-2 text-sm sm:inline">
            Log in
          </Link>
          <Link
            href="/register"
            className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-white shadow-soft-xs transition-all hover:-translate-y-0.5 hover:shadow-soft"
          >
            Get started
          </Link>
        </>
      }
    />
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
      <span className="h-1.5 w-1.5 rounded-full bg-primary" />
      {children}
    </p>
  );
}

/**
 * The illustration set is photographed in a studio on a pale backdrop, so each
 * one is framed as a portrait print instead of being blended into the page.
 */
function Portrait({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <figure className={cn('overflow-hidden rounded-[1.5rem] bg-content1 shadow-soft-lg', className)}>
      <div className="relative">
        <img src={src} alt={alt} loading="lazy" className="aspect-[4/5] w-full object-cover" />
        {/* A whisper of burnt orange, so the studio white reads as warm paper. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#C2410C]/[0.06] mix-blend-multiply" />
      </div>
    </figure>
  );
}

function PrimaryCta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2 rounded-full bg-[#F2661B] px-6 py-3.5 text-sm font-semibold text-white shadow-orange transition-all hover:-translate-y-0.5 hover:bg-[#E15A12] hover:shadow-[0_22px_44px_-18px_rgba(242,102,27,0.7)]"
    >
      {children}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function SecondaryCta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2 rounded-full border border-default-200 bg-content1 px-6 py-3.5 text-sm font-medium text-foreground shadow-soft-xs transition-all hover:-translate-y-0.5 hover:shadow-soft"
    >
      {children}
      <ArrowUpRight className="h-4 w-4 text-primary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Decorative entrance. The content is complete without it, so nothing waits on JavaScript. */
function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <div className={cn('reveal', className)} style={delay ? { animationDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}

function Hero() {
  const lead = PACKAGES[0];
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] graph-paper opacity-60" />
      <div className="pointer-events-none absolute -right-28 -top-40 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(242,102,27,0.16),transparent_66%)] blur-2xl" />
      <div className="relative mx-auto grid max-w-7xl gap-14 px-6 pb-16 pt-12 md:grid-cols-12 md:items-center md:gap-10 md:pb-24 md:pt-16">
        <div className="md:col-span-7">
          <div className="reveal">
            <Eyebrow>WhatsApp advertising in Nigeria</Eyebrow>
            <h1 className="mt-5 text-[2.6rem] font-semibold leading-[0.97] tracking-[-0.035em] sm:text-[3.4rem] md:text-[4.05rem]">
              Your next customer
              <br />
              already has
              <br />
              <span className="shimmer-text">WhatsApp open.</span>
            </h1>
            <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-default-600">
              Quick Ads puts a short advertisement in their chat — carried to real people who already said yes to offers on
              WhatsApp. You write it once, choose a reach, and keep every reply.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <PrimaryCta href="/register">Post your first ad</PrimaryCta>
              <SecondaryCta href="#pricing">See the rate card</SecondaryCta>
            </div>
            <div className="mt-9 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] font-medium text-default-400">
              <span>
                {formatNaira(lead.price)} for {formatMessages(lead.messages)} messages
              </span>
              <span className="hidden h-3 w-px bg-default-300 sm:block" />
              <span>No subscription</span>
              <span className="hidden h-3 w-px bg-default-300 sm:block" />
              <span>Cancel by not buying</span>
            </div>
          </div>
        </div>

        <div className="reveal md:col-span-5" style={{ animationDelay: '0.12s' }}>
          <div className="relative mx-auto w-full max-w-[410px]">
            <div className="absolute inset-x-8 bottom-2 h-32 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(242,102,27,0.28),transparent_70%)] blur-2xl" />
            <div className="relative overflow-hidden rounded-[1.9rem] border border-default-200/70 bg-content1 p-5 shadow-soft-lg">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-default-400">One advertisement</p>
                <span className="rounded-full bg-accent px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-accent-foreground">
                  Starter
                </span>
              </div>
              <Portrait
                src="/illustrations/welcome.jpg"
                alt="A customer waving, already reachable on WhatsApp"
                className="relative mt-4"
              />
              <div className="mt-5 flex items-end justify-between gap-4 border-t border-default-100 pt-4">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-default-400">{lead.name}</p>
                  <p className="mt-1 text-[2.15rem] font-semibold leading-none tracking-tight">
                    {formatNaira(lead.price)}
                  </p>
                </div>
                <p className="text-right text-[12px] leading-relaxed text-default-500">
                  per {lead.messages} messages
                  <br />
                  {lead.durationDays}-day window
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const FACTS = [
  'real people who opted in',
  'every message accounted for',
  'one word to stop',
  '₦2,000 for 100 messages',
  'built for nigerian businesses',
  'no subscription, ever',
];

function Facts() {
  return (
    <div className="relative overflow-hidden border-y border-default-200 bg-content1 py-4">
      <div className="marquee">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1}>
            {FACTS.map((fact) => (
              <span
                key={`${copy}-${fact}`}
                className="flex items-center gap-6 whitespace-nowrap px-6 text-[12px] font-medium text-default-500"
              >
                {fact}
                <span className="h-1.5 w-1.5 rounded-full bg-primary/50" />
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-content1 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-content1 to-transparent" />
    </div>
  );
}

function Statement() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-20 md:py-28">
      <Reveal className="grid gap-8 md:grid-cols-12">
        <div className="md:col-span-3">
          <Eyebrow>The whole idea</Eyebrow>
        </div>
        <div className="md:col-span-9">
          <p className="text-[1.8rem] font-medium leading-[1.14] tracking-[-0.025em] sm:text-4xl md:text-[2.85rem]">
            No ad manager to learn. No cold audience to buy. No daily budget to babysit.
            <span className="text-default-400">
              {' '}
              You write one message, we put it in front of people who already said yes to offers on WhatsApp, and every
              reply comes to your phone.
            </span>
          </p>
        </div>
      </Reveal>
    </section>
  );
}

function How() {
  return (
    <section id="how" className="bg-content1">
      <div className="mx-auto max-w-7xl px-6 py-20 md:py-28">
        <Reveal className="grid gap-6 md:grid-cols-12 md:items-end">
          <div className="md:col-span-8">
            <Eyebrow>How it works</Eyebrow>
            <h2 className="mt-4 text-3xl font-semibold leading-[1.08] tracking-tight md:text-[2.9rem]">
              Three things happen to an advertisement.
              <span className="block text-default-400">Only the first one is yours.</span>
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-default-500 md:col-span-4 md:pb-2">
            Submit it and we take over. Your advertisement reaches the people who agreed to hear about offers, every
            message is accounted for, and the results appear in your account as they happen.
          </p>
        </Reveal>

        <div className="mt-14 grid items-center gap-10 md:mt-20 md:grid-cols-12 md:gap-14">
          <Reveal className="md:col-span-5">
            <h3 className="text-2xl font-semibold leading-[1.15] tracking-tight md:text-[2rem]">
              Say it the way you would say it in a chat.
            </h3>
            <p className="mt-4 text-[15px] leading-relaxed text-default-600">
              A title, a few lines, an image or a video, your business name, a phone number and a link. WhatsApp puts no
              character limit on the message, so the only real rule is that it has to be true.
            </p>
            <ul className="mt-7 flex flex-wrap gap-2">
              {['title', 'description', 'image or video', 'business name', 'phone number', 'website link'].map((field) => (
                <li
                  key={field}
                  className="rounded-full border border-default-200 bg-default-50 px-3 py-1.5 text-[11px] font-medium capitalize text-default-600 shadow-soft-xs"
                >
                  {field}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={0.08} className="md:col-span-7">
            <Portrait
              src="/illustrations/write-advert.jpg"
              alt="A seller drafting an advertisement"
              className="mx-auto w-full max-w-[400px]"
            />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

const DELIVERY_NOTES: [string, string][] = [
  ['Real people, not a bought list', 'Every recipient agreed to hear about offers on WhatsApp before your message reaches them.'],
  ['A steady pace, not a burst', 'Advertisements go out a message at a time through the day, so nobody is flooded and nothing arrives as one blast.'],
  ['One advertisement at a time', 'Each campaign is worked through in turn, so yours gets the same attention from start to finish.'],
];

function Deliver() {
  return (
    <section className="bg-content1">
      <div className="mx-auto max-w-7xl px-6 pb-20 md:pb-28">
        <div className="grid items-center gap-12 rounded-[2rem] bg-[#FFF5EF] px-6 py-12 shadow-soft md:grid-cols-2 md:gap-16 md:px-12 md:py-16 dark:bg-default-100">
          <div className="order-2 md:order-1">
            <Eyebrow>Deliver</Eyebrow>
            <h2 className="mt-4 text-3xl font-semibold leading-[1.1] tracking-tight md:text-[2.6rem]">
              It goes out to real inboxes,
              <span className="block text-default-400">a message at a time.</span>
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-default-600">
              No purchased list, no throwaway numbers. Your advertisement travels through genuine WhatsApp users who put
              their hand up for offers, and it arrives like any other message from someone they know.
            </p>
            <dl className="mt-8 space-y-3">
              {DELIVERY_NOTES.map(([term, note]) => (
                <div
                  key={term}
                  className="rounded-[1.1rem] border border-black/[0.04] bg-content1 px-4 py-3.5 shadow-soft-xs dark:border-white/10"
                >
                  <dt className="text-sm font-semibold tracking-tight">{term}</dt>
                  <dd className="mt-1 text-[13px] leading-relaxed text-default-500">{note}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="order-1 md:order-2">
            <div className="relative mx-auto max-w-md">
              <div className="absolute inset-x-6 bottom-2 h-40 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(242,102,27,0.3),transparent_70%)] blur-xl" />
              <Portrait
                src="/illustrations/send-advert.jpg"
                alt="A person announcing an offer through a megaphone"
                className="relative mx-auto w-full max-w-[360px]"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Read() {
  return (
    <section className="bg-background">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 py-20 md:grid-cols-12 md:gap-14 md:py-28">
        <Reveal className="md:col-span-7 md:order-1">
          <Portrait
            src="/illustrations/report-advert.jpg"
            alt="A person reading campaign results on a laptop"
            className="mx-auto w-full max-w-[400px]"
          />
        </Reveal>

        <Reveal delay={0.08} className="md:col-span-5 md:order-2">
          <Eyebrow>Read</Eyebrow>
          <h3 className="mt-4 text-2xl font-semibold leading-[1.15] tracking-tight md:text-[2rem]">
            Then the numbers are yours to check.
          </h3>
          <p className="mt-4 text-[15px] leading-relaxed text-default-600">
            You see who your advertisement reached, how many people opened your own page for it, and how many tapped to
            call you or visit your website. Nothing is estimated, and nothing is rounded up.
          </p>
          <div className="mt-7 divide-y divide-default-100 overflow-hidden rounded-[1.2rem] border border-default-200 bg-content1 px-4 shadow-soft">
            {[
              ['Reach', 'Who received your advertisement'],
              ['Your page', 'Views on the public page we give you'],
              ['Contact taps', 'Calls and website visits, counted'],
            ].map(([label, note]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 py-3.5">
                <span className="text-sm font-medium">{label}</span>
                <span className="text-right text-[12px] text-default-500">{note}</span>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Consent() {
  return (
    <section className="mx-auto max-w-7xl px-6 pb-20 md:pb-28">
      <Reveal>
        <div className="relative grid items-center gap-12 overflow-hidden rounded-[2rem] border border-default-200 bg-content1 px-6 py-12 shadow-soft-lg md:grid-cols-[1.1fr_0.9fr] md:gap-16 md:px-12 md:py-14">
          <div>
            <Eyebrow>Audience</Eyebrow>
            <h2 className="mt-4 max-w-xl text-3xl font-semibold leading-[1.08] tracking-tight md:text-[2.9rem]">
              Opted in to offers.
              <span className="block text-default-400">One word to stop.</span>
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-default-600">
              Every recipient chose to hear about offers on WhatsApp. A stop reply removes that number from every future
              campaign on Quick Ads — not just the one in front of them. The audience is never sold, shared or re-imported.
            </p>
            <div className="mt-8 flex flex-wrap gap-2">
              {['Opt-in only', 'One word removes a number', 'Honoured on every campaign'].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-default-200 bg-default-50 px-3.5 py-1.5 text-[11px] font-medium text-default-600 shadow-soft-xs"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <Portrait
            src="/illustrations/opted-in.jpg"
            alt="A recipient answering a call about an offer"
            className="mx-auto w-full max-w-[330px]"
          />
        </div>
      </Reveal>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" className="bg-content1">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 py-20 md:grid-cols-12 md:gap-14 md:py-28">
        <Reveal className="md:col-span-4 md:sticky md:top-24 md:self-start">
          <Eyebrow>Pricing</Eyebrow>
          <h2 className="mt-4 text-3xl font-semibold leading-[1.08] tracking-tight md:text-[2.6rem]">
            One rate,
            <span className="block text-default-400">worked out for every size.</span>
          </h2>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-default-600">
            Two thousand naira buys one hundred messages. Every additional hundred is another two thousand. The board
            beside this is that single rule, already applied.
          </p>
          <div className="mt-7">
            <PrimaryCta href="/register">Start with {formatNaira(PACKAGES[0].price)}</PrimaryCta>
          </div>
          <p className="mt-6 max-w-xs text-[12px] leading-relaxed text-default-400">
            Paid once per campaign. Nothing renews, and no card is kept on file. Message quantities are delivery targets,
            not guaranteed views or sales.
          </p>
        </Reveal>

        <Reveal delay={0.06} className="md:col-span-8">
          <div className="overflow-hidden rounded-[1.5rem] border border-default-200 bg-content1 shadow-soft-lg">
            <div className="grid grid-cols-[1.3fr_1fr_auto] items-center gap-4 border-b border-default-100 bg-default-50/70 px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-default-400 sm:grid-cols-[1.5fr_1fr_0.7fr_0.9fr] sm:px-5">
              <span>Package</span>
              <span className="text-right">Messages</span>
              <span className="hidden text-right sm:block">Window</span>
              <span className="text-right">Price</span>
            </div>
            {PACKAGES.map((item, index) => (
              <div
                key={item.code}
                className={cn(
                  'grid grid-cols-[1.3fr_1fr_auto] items-center gap-4 px-4 py-3.5 transition-colors hover:bg-accent/50 sm:grid-cols-[1.5fr_1fr_0.7fr_0.9fr] sm:px-5',
                  index > 0 && 'border-t border-default-100',
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  {item.name}
                  {index === 0 && (
                    <span className="whitespace-nowrap rounded-full bg-accent px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-accent-foreground">
                      Start
                    </span>
                  )}
                </span>
                <span className="text-right text-xs tabular-nums text-default-600 sm:text-sm">
                  {formatMessages(item.messages)}
                </span>
                <span className="hidden text-right text-[11px] text-default-400 sm:block">{item.durationDays} days</span>
                <span className="text-right text-sm font-semibold tabular-nums">{formatNaira(item.price)}</span>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

const WORKER_FACTS: [string, string][] = [
  ['Paid per message', 'You are paid for each message your WhatsApp delivers. Your live rate and balance sit in your worker account.'],
  ['50% referral share', 'Every business you refer to Quick Ads shares half of its advertising spend with you, for as long as it advertises.'],
  ['Held until it delivers', "A referral commission stays held until that business's campaign starts reaching people, so it always reflects real reach."],
  ['Withdraw any time', 'Move your balance out once you reach the minimum withdrawal shown in your wallet.'],
];

function Earnings() {
  return (
    <section id="earnings" className="bg-background">
      <div className="mx-auto max-w-7xl px-6 pb-20 md:pb-28">
        <div className="grid items-center gap-12 rounded-[2rem] bg-[#FFF5EF] px-6 py-12 shadow-soft md:grid-cols-2 md:gap-16 md:px-12 md:py-16 dark:bg-default-100">
          <div>
            <Eyebrow>For workers</Eyebrow>
            <h2 className="mt-4 text-3xl font-semibold leading-[1.1] tracking-tight md:text-[2.6rem]">
              Deliver messages.
              <span className="block text-default-400">Earn from every one that lands.</span>
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-default-600">
              Workers connect their own WhatsApp and earn for the messages those numbers deliver. Refer a business to
              Quick Ads and you also earn a share of what it spends — released when its campaign begins reaching people,
              never on the payment alone.
            </p>
            <dl className="mt-9 space-y-3">
              {WORKER_FACTS.map(([term, note]) => (
                <div
                  key={term}
                  className="rounded-[1.1rem] border border-black/[0.04] bg-content1 px-4 py-3.5 shadow-soft-xs dark:border-white/10"
                >
                  <dt className="text-sm font-semibold tracking-tight text-primary">{term}</dt>
                  <dd className="mt-1 text-[13px] leading-relaxed text-default-500">{note}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative mx-auto w-full max-w-[330px]">
            <div className="absolute inset-x-8 bottom-2 h-36 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(242,102,27,0.28),transparent_70%)] blur-xl" />
            <Portrait
              src="/illustrations/earnings.jpg"
              alt="A worker holding the earnings from delivered messages"
              className="relative"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

const PLATFORM: { icon: typeof BadgeCheck; title: string; body: string }[] = [
  {
    icon: BadgeCheck,
    title: 'Know what each message did',
    body: 'See, one by one, whether the message reached the person it was meant for.',
  },
  {
    icon: Eye,
    title: 'A page for every advertisement',
    body: 'Your media, your business, your contact buttons and a visible stop notice, on a page you can share.',
  },
  {
    icon: MousePointerClick,
    title: 'Calls and clicks, counted',
    body: 'See how many people tapped to call you or opened your website after reading.',
  },
  {
    icon: Pause,
    title: 'Pause and resume',
    body: 'Out of stock? Stop a live campaign, then pick the same one back up when it lands.',
  },
  {
    icon: ShieldCheck,
    title: 'Checked before it sends',
    body: 'A person reads each advertisement for accuracy and prohibited claims before the first message leaves.',
  },
  {
    icon: Wallet,
    title: 'Free Ad Standing',
    body: 'If a paid campaign never sends a single message, you get a complimentary placement at the same package.',
  },
];

function Platform() {
  return (
    <section className="border-t border-default-200">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-20 md:grid-cols-12 md:gap-14 md:py-28">
        <Reveal className="md:col-span-4 md:sticky md:top-24 md:self-start">
          <Eyebrow>The platform</Eyebrow>
          <h2 className="mt-4 text-3xl font-semibold leading-[1.08] tracking-tight md:text-[2.6rem]">
            Everything you can check.
            <span className="block text-default-400">Nothing you have to guess.</span>
          </h2>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-default-600">
            Quick Ads is an advertising tool, so it does the boring part properly: clear numbers, an honest record, and a
            place to come back to after the campaign ends.
          </p>
        </Reveal>

        <div className="grid gap-4 md:col-span-8 sm:grid-cols-2">
          {PLATFORM.map((item, index) => (
            <Reveal key={item.title} delay={(index % 2) * 0.05}>
              <div className="h-full rounded-[1.3rem] border border-default-200 bg-content1 p-5 shadow-soft transition-all hover:-translate-y-1 hover:shadow-soft-lg">
                <span className="grid h-10 w-10 place-items-center rounded-[0.85rem] bg-accent text-primary shadow-soft-xs">
                  <item.icon className="h-[18px] w-[18px]" />
                </span>
                <p className="mt-4 text-[15px] font-semibold tracking-tight">{item.title}</p>
                <p className="mt-2 text-[13px] leading-relaxed text-default-500">{item.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="mx-auto max-w-7xl px-6 pb-20 md:pb-28">
      <Reveal>
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#F2661B] via-[#E85A12] to-[#B7430C] px-6 py-14 shadow-[0_40px_70px_-30px_rgba(242,102,27,0.65)] md:px-14 md:py-20">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/20 blur-3xl" />
          <div className="relative grid items-center gap-10 md:grid-cols-[1.2fr_0.8fr]">
            <div>
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/80">
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                Your first campaign
              </p>
              <h2 className="mt-4 text-3xl font-semibold leading-[1.05] tracking-tight text-white md:text-[3.1rem]">
                Write it tonight.
                <span className="block text-white/85">It can go out tomorrow.</span>
              </h2>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/85">
                Create an account, submit the advertisement and pay for the reach you want. Nothing else is required to
                start, and nothing renews on its own.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/register"
                  className="group inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-[#C2410C] shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-soft-lg"
                >
                  Create a free account
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-full border border-white/40 px-6 py-3.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
                >
                  I already have one
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="relative hidden justify-center md:flex">
              <div className="overflow-hidden rounded-[1.5rem] bg-white p-2 shadow-soft-lg">
                <img
                  src="/illustrations/reviewed.jpg"
                  alt="A business owner approving a finished advertisement"
                  loading="lazy"
                  className="w-[210px] rounded-[1.1rem] object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-default-200 bg-content1 shadow-[0_-18px_40px_-32px_rgba(24,24,27,0.25)]">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-[17px] font-semibold tracking-tight">quickads</span>
          </div>
          <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-default-500">
            WhatsApp advertising for Nigerian businesses. One message, a chosen reach, and every reply kept.
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-default-400">Product</p>
          <div className="mt-4 flex flex-col gap-2.5 text-sm text-default-600">
            <a href="#how" className="transition-colors hover:text-primary">
              How it works
            </a>
            <a href="#pricing" className="transition-colors hover:text-primary">
              Pricing
            </a>
            <a href="#earnings" className="transition-colors hover:text-primary">
              For workers
            </a>
          </div>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-default-400">Account</p>
          <div className="mt-4 flex flex-col gap-2.5 text-sm text-default-600">
            <Link href="/register" className="transition-colors hover:text-primary">
              Create an account
            </Link>
            <Link href="/login" className="transition-colors hover:text-primary">
              Log in
            </Link>
          </div>
        </div>
      </div>
      <div className="border-t border-default-100">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-5 text-[11px] text-default-400 sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 Quick Ads · Lagos, Nigeria</span>
          <span>Advertising carried by opted-in WhatsApp users</span>
        </div>
      </div>
    </footer>
  );
}

export default function Home() {
  return (
    <div className="bg-background">
      <Nav />
      <Hero />
      <Facts />
      <Statement />
      <How />
      <Deliver />
      <Read />
      <Consent />
      <Pricing />
      <Earnings />
      <Platform />
      <Closing />
      <Footer />
    </div>
  );
}
