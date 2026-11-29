'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button, Chip } from '@heroui/react';
import { ArrowRight, BarChart3, Check, MessageCircle, Send, ShieldCheck, Upload } from 'lucide-react';
import Logo from '@/components/Logo';
import SiteHeader from '@/components/SiteHeader';
import { PackageArt } from '@/components/PackageArt';
import { PACKAGES, formatMessages, formatNaira } from '@/lib/packages';

const links = [
  ['How it works', '#how'],
  ['Why Quick Ads', '#why'],
  ['Pricing', '#pricing'],
];

const rise = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-70px' },
  transition: { duration: 0.55, ease: 'easeOut' as const },
};

const marqueeWords = [
  'real people, not bots',
  'two messages a day per account',
  'pay once, no subscription',
  'opt in, opt out, always',
  'built for nigerian sellers',
  'delivery you can audit',
];

function Nav() {
  return (
    <SiteHeader
      links={[...links.map(([label, href]) => ({ label, href })), { label: 'Log in', href: '/login' }]}
      actions={
        <>
          <Link href="/login" className="hidden px-2 text-sm sm:inline">
            Log in
          </Link>
          <Button as={Link} href="/register" color="primary" size="sm" className="font-medium">
            Get started
          </Button>
        </>
      }
    />
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] graph-paper opacity-60" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 pb-16 pt-14 md:grid-cols-[1.1fr_0.9fr] md:pb-24 md:pt-20">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
            whatsapp advertising · nigeria
          </p>
          <h1 className="mt-6 text-[2.7rem] font-semibold leading-[0.98] tracking-[-0.03em] md:text-[4.2rem]">
            put your business
            <br />
            <span className="shimmer-text">in their pocket.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-default-600">
            Write one short advertisement. Pick a reach. We deliver it over WhatsApp to people who asked to hear from
            local businesses — and you keep the phone numbers that call back.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button
              as={Link}
              href="/register"
              color="primary"
              size="lg"
              endContent={<ArrowRight className="h-4 w-4" />}
              className="font-medium"
            >
              Post your first ad
            </Button>
            <a href="#how" className="group inline-flex items-center gap-2 px-2 text-sm font-medium text-default-600">
              how it works
              <span className="transition-transform group-hover:translate-x-0.5">→</span>
            </a>
          </div>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-default-400">
            from ₦2,000 · no subscription · cancel by not buying
          </p>
        </motion.div>

        {/* A message stack, not a dashboard screenshot: the product is a chat. */}
        <motion.div
          initial={{ opacity: 0, y: 34 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15 }}
          className="relative mx-auto w-full max-w-[380px]"
        >
          <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-orange-200/50 via-transparent to-amber-100/40 blur-2xl dark:from-orange-500/10 dark:to-transparent" />
          <motion.div
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
            className="tilt relative"
          >
            <div className="rounded-[2rem] border border-default-200 bg-content1 p-4 shadow-xl shadow-orange-900/5">
              <div className="flex items-center gap-3 border-b border-default-100 pb-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[#25D366]/15 text-[#128C7E]">
                  <MessageCircle className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">Quick Ads delivery</p>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-success">online</p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <div className="ml-auto max-w-[86%] rounded-2xl rounded-br-md bg-primary px-4 py-3 text-sm text-white">
                  <p className="font-semibold">Ada&apos;s Kitchen · jollof, fresh daily</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-white/90">
                    Hot plates from 11am. Order on WhatsApp and we deliver in 40 minutes.
                  </p>
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-widest text-white/70">
                    advert · reply stop to opt out
                  </p>
                </div>
                <div className="max-w-[78%] rounded-2xl rounded-bl-md border border-default-200 bg-default-50 px-4 py-3">
                  <p className="text-sm leading-relaxed text-default-700">
                    Do you deliver to Wuse 2? How much for 4 plates?
                  </p>
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-widest text-default-400">10:42</p>
                </div>
                <div className="ml-auto max-w-[86%] rounded-2xl rounded-br-md bg-primary px-4 py-3 text-sm text-white">
                  Yes — Wuse 2 is ₦1,500 delivery. Tap the ad to see the menu.
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-default-100 pt-3 font-mono text-[10px] uppercase tracking-widest text-default-400">
                <span>1 advertisement</span>
                <span className="text-success">delivered 100%</span>
              </div>
            </div>
          </motion.div>
          <div className="absolute -right-3 -top-4 rotate-3 rounded-full border border-default-200 bg-background px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-default-500 shadow-sm">
            seen in chat
          </div>
        </motion.div>
      </div>

      {/* The facts, in a single moving line instead of six feature cards. */}
      <div className="overflow-hidden border-y border-default-200 bg-content1/60 py-3">
        <div className="marquee">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1}>
              {marqueeWords.map((word) => (
                <span
                  key={`${copy}-${word}`}
                  className="flex items-center gap-6 whitespace-nowrap px-6 font-mono text-[11px] uppercase tracking-[0.16em] text-default-500"
                >
                  {word}
                  <span className="h-1 w-1 rounded-full bg-primary/60" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Statement() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-20 md:py-28">
      <motion.div {...rise} className="grid gap-8 md:grid-cols-[0.25fr_0.75fr]">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-default-400">the whole idea</p>
        <p className="max-w-4xl text-3xl font-medium leading-[1.15] tracking-tight md:text-5xl">
          no ad manager to learn. no audience to build. no daily budget to babysit.
          <span className="text-default-400">
            {' '}
            you write the advertisement, we put it in front of people who already said yes to offers on WhatsApp.
          </span>
        </p>
      </motion.div>
    </section>
  );
}

const steps = [
  {
    icon: Upload,
    tag: 'write',
    title: 'Write it like a message',
    body: 'A title, a few lines, an image, your phone number and a link. If it reads well in a chat, it is ready.',
  },
  {
    icon: Send,
    tag: 'send',
    title: 'We deliver, you watch',
    body: 'Consent is checked first. Connected WhatsApp accounts send your advertisement, and every message records its own delivery status.',
  },
  {
    icon: BarChart3,
    tag: 'read',
    title: 'See what actually happened',
    body: 'Sent, delivered, failed, page views and clicks on your public advertisement page — all real numbers, updated as they happen.',
  },
];

function How() {
  return (
    <section id="how" className="border-t border-default-200 bg-content1/40">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 py-20 md:grid-cols-[0.4fr_0.6fr] md:py-28">
        <motion.div {...rise} className="md:sticky md:top-24 md:self-start">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">how it works</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">
            three steps,
            <br />
            <span className="font-serif italic font-normal">then it is out of your hands.</span>
          </h2>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-default-500">
            Most sellers finish an advertisement in under ten minutes. Payment is the only gate between submitting and
            sending.
          </p>
          <img
            src="https://images.fillout.com/917623/v8v5aazidi/generated-images/tS624uByHDMwZJ9zeBgQAX/img_zQCjKIHw5sT2Txf2.jpg"
            alt="Character recording an advertisement"
            className="character mt-8 hidden h-52 w-auto md:block"
          />
        </motion.div>

        <div>
          {steps.map((step, index) => (
            <motion.div
              key={step.tag}
              {...rise}
              transition={{ ...rise.transition, delay: index * 0.07 }}
              className="group grid grid-cols-[auto_1fr] gap-5 border-t border-default-200 py-8 first:border-t-0 first:pt-0 md:gap-8"
            >
              <div className="flex w-14 flex-col items-center gap-2">
                <span className="font-serif text-4xl leading-none text-default-300 transition-colors group-hover:text-primary md:text-5xl">
                  0{index + 1}
                </span>
                <step.icon className="h-4 w-4 text-default-400" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xl font-semibold tracking-tight">{step.title}</p>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-default-400">
                    / {step.tag}
                  </span>
                </div>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-default-500">{step.body}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Why() {
  return (
    <section id="why" className="mx-auto max-w-7xl px-6 py-20 md:py-28">
      <motion.div {...rise} className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">why quick ads</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">
            advertising that respects the person reading it.
          </h2>
        </div>
        <p className="max-w-xs text-sm leading-relaxed text-default-500">
          consent first, one advertisement at a time, and a stop button that actually works.
        </p>
      </motion.div>

      <div className="mt-12 grid gap-4 md:grid-cols-12">
        {/* One statement panel, carrying the strongest claim. */}
        <motion.div
          {...rise}
          className="sweep relative flex flex-col justify-between overflow-hidden rounded-2xl bg-zinc-900 p-7 text-white md:col-span-5 md:row-span-2"
        >
          <div>
            <ShieldCheck className="h-6 w-6 text-primary" />
            <p className="mt-6 text-2xl font-semibold leading-snug">
              a STOP reply
              <br />
              <span className="text-zinc-400">ends it instantly.</span>
            </p>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400">
              Every recipient opted in over WhatsApp. A stop word removes the number from every future campaign — no
              re-import, no exceptions, no second list.
            </p>
          </div>
          <div className="mt-8 rounded-xl border border-white/10 bg-white/5 px-4 py-3 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400">
            audience · opt-in only
          </div>
        </motion.div>

        {/* Two text blocks, no borders, no boxes. */}
        <motion.div {...rise} transition={{ ...rise.transition, delay: 0.06 }} className="md:col-span-4 md:col-start-7">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-default-400">contact</p>
          <p className="mt-2 text-lg font-semibold">buyers talk to you, not to us</p>
          <p className="mt-2 text-sm leading-relaxed text-default-500">
            Your number, your WhatsApp, your website. The advertisement links to a public page you own, so an
            interested reader has somewhere to go.
          </p>
        </motion.div>

        <motion.div {...rise} transition={{ ...rise.transition, delay: 0.1 }} className="md:col-span-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-default-400">review</p>
          <p className="mt-2 text-lg font-semibold">a human checks it before it sends</p>
          <p className="mt-2 text-sm leading-relaxed text-default-500">
            Advertisements are reviewed for accuracy and prohibited claims. If something is wrong you hear about it
            before a single message leaves.
          </p>
        </motion.div>

        {/* A wide, quiet strip: the numbers that matter. */}
        <motion.div
          {...rise}
          transition={{ ...rise.transition, delay: 0.14 }}
          className="rounded-2xl border border-default-200 bg-content1 p-6 md:col-span-7"
        >
          <div className="grid grid-cols-3 divide-x divide-default-200 text-center">
            {[
              ['1–2', 'messages per account a day'],
              ['₦2,000', 'per 100 messages'],
              ['24h', 'delivery inside a day'],
            ].map(([value, label]) => (
              <div key={label} className="px-2">
                <p className="text-2xl font-semibold tracking-tight md:text-3xl">{value}</p>
                <p className="mt-1 text-[11px] leading-snug text-default-500">{label}</p>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" className="border-t border-default-200 bg-default-50/50">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-20 md:grid-cols-[0.32fr_0.68fr] md:py-28">
        <motion.div {...rise} className="md:sticky md:top-24 md:self-start">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">pricing</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">
            simple numbers.
            <br />
            <span className="font-serif italic font-normal">paid once.</span>
          </h2>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-default-500">
            ₦2,000 covers 100 messages. Every extra 100 is another ₦2,000. No subscription, no renewal, nothing to
            cancel.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-default-600">
            {['One campaign per package', 'Delivered by connected WhatsApp accounts', 'Live delivery reporting'].map(
              (item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  {item}
                </li>
              ),
            )}
          </ul>
          <p className="mt-6 max-w-sm text-[11px] leading-relaxed text-default-400">
            Message quantities are delivery targets, not guaranteed views or sales.
          </p>
        </motion.div>

        <div className="grid gap-4 sm:grid-cols-2">
          {PACKAGES.map((item, index) => {
            const featured = item.code === 'plus';
            return (
              <motion.div
                key={item.code}
                {...rise}
                transition={{ ...rise.transition, delay: (index % 2) * 0.05 }}
                className={featured ? 'sm:col-span-2' : ''}
              >
                <div
                  className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-content1 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg ${
                    featured ? 'border-primary/50 shadow-md shadow-primary/10' : 'border-default-200'
                  }`}
                >
                  <div className={`relative overflow-hidden border-b border-default-100 ${featured ? 'h-28' : 'h-20'}`}>
                    <PackageArt code={item.code} />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-default-500">{item.name}</p>
                      {featured && (
                        <Chip size="sm" color="primary" variant="flat">
                          most chosen
                        </Chip>
                      )}
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <p className="text-3xl font-semibold tracking-tight">{formatNaira(item.price)}</p>
                      <p className="text-xs text-default-500">/ {formatMessages(item.messages)} messages</p>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-default-500">{item.summary}</p>
                    <div className="mt-4 flex flex-1 items-end">
                      <Button
                        as={Link}
                        href="/register"
                        size="sm"
                        color={featured ? 'primary' : 'default'}
                        variant={featured ? 'solid' : 'bordered'}
                        className="w-full font-medium"
                      >
                        Choose {item.name}
                      </Button>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-20 md:py-28">
      <motion.div {...rise} className="relative overflow-hidden rounded-3xl bg-zinc-900 px-7 py-14 md:px-14 md:py-20">
        <div className="sweep pointer-events-none absolute inset-0" />
        <div className="relative flex flex-col gap-10 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">your first campaign</p>
            <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight text-white md:text-5xl">
              write it tonight.
              <br />
              <span className="text-zinc-500">it can go out tomorrow.</span>
            </h2>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-zinc-400">
              Create an account, submit your advertisement and pay for the reach you want. Nothing else is required to
              start.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button
                as={Link}
                href="/register"
                color="primary"
                size="lg"
                endContent={<ArrowRight className="h-4 w-4" />}
                className="font-medium"
              >
                Create a free account
              </Button>
              <Link href="/login" className="text-sm text-zinc-400 underline-offset-4 hover:text-white hover:underline">
                I already have one
              </Link>
            </div>
          </div>

          <div className="relative hidden shrink-0 items-end justify-center md:flex">
            <div className="absolute bottom-0 h-40 w-40 rounded-full bg-primary/20 blur-2xl" />
            <img
              src="https://images.fillout.com/917623/v8v5aazidi/generated-images/rEqFXPwxjvbSpPkqSEHhJy/img_tbm2OcN92FFwLJF7.jpg"
              alt="Character announcing an advertisement"
              className="character relative h-64 w-auto"
            />
          </div>
        </div>
      </motion.div>
    </section>
  );
}

export default function Home() {
  return (
    <div className="bg-background">
      <Nav />
      <Hero />
      <Statement />
      <How />
      <Why />
      <Pricing />
      <Closing />
      <footer className="border-t border-default-200">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-8 md:flex-row">
          <Logo />
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-default-400">
            © 2026 quick ads · lagos, nigeria
          </p>
          <div className="flex gap-6 text-sm">
            <Link href="/login" className="text-default-600 hover:text-foreground">
              Log in
            </Link>
            <Link href="/register" className="text-default-600 hover:text-foreground">
              Sign up
            </Link>
            <a href="#pricing" className="text-default-600 hover:text-foreground">
              Pricing
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
