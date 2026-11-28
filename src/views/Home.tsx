'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button, Card, CardBody, Chip } from '@heroui/react';
import { ArrowRight, Upload, Send, BarChart3, Check, MessageCircle, Users, Zap, ShieldCheck } from 'lucide-react';
import Logo from '@/components/Logo';
import SiteHeader from '@/components/SiteHeader';
import { PackageArt } from '@/components/PackageArt';
import { PACKAGES, formatMessages, formatNaira } from '@/lib/packages';

const links = [['How it works', '#how'], ['Features', '#features'], ['Pricing', '#pricing']];
const rise = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' }, transition: { duration: 0.5, ease: 'easeOut' as const } };

function Nav() {
  return (
    <SiteHeader
      links={[...links.map(([label, href]) => ({ label, href })), { label: 'Log in', href: '/login' }, { label: 'Create account', href: '/register' }]}
      actions={<><Link href="/login" className="hidden px-2 text-sm sm:inline">Log in</Link><Button as={Link} href="/register" color="primary" size="sm" className="font-medium">Get started</Button></>} />
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-default-200 bg-gradient-to-b from-orange-50/80 to-background dark:bg-none dark:bg-black">
      <div className="mx-auto grid max-w-7xl items-end gap-8 px-6 pt-16 md:grid-cols-2 md:pt-20">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="pb-16 md:pb-28">
          <h1 className="text-4xl font-semibold leading-[1.05] tracking-tight text-foreground md:text-6xl">Welcome to Quick Ads.</h1>
          <p className="mt-5 max-w-lg text-lg text-default-600">Write a short advertisement, choose a package and pay once. Quick Ads delivers it over WhatsApp to real, opted-in people across Nigeria — so buyers call, visit and order directly.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button as={Link} href="/register" color="primary" size="lg" endContent={<ArrowRight className="h-4 w-4" />} className="font-medium">Post your first ad</Button>
            <Button as="a" href="#how" variant="bordered" size="lg" className="font-medium">See how it works</Button>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.15 }} className="relative flex justify-center">
          <div className="absolute bottom-0 h-[70%] w-[80%] rounded-t-full bg-gradient-to-t from-orange-200/70 to-orange-100/0 dark:hidden" />
          <div className="relative flex h-[360px] w-full flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-orange-100 via-amber-50 to-orange-100/40 p-8 md:h-[480px]">
            <div className="relative flex h-48 w-48 items-center justify-center rounded-full bg-white/70 shadow-sm">
              <svg className="h-32 w-32 text-orange-600" viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" strokeWidth="6" />
                <circle cx="60" cy="60" r="30" fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray="180 180" strokeLinecap="round" className="transition-all duration-700" style={{ transform: 'rotate(-90deg)' }} />
                <text x="50" y="57" textAnchor="middle" className="fill-orange-700 text-[26px] font-bold">Q</text>
                <text x="50" y="82" textAnchor="middle" className="fill-orange-500 text-[13px] uppercase tracking-widest">Quick</text>
                <text x="50" y="98" textAnchor="middle" className="fill-orange-400 text-[11px] uppercase tracking-widest">Ads</text>
              </svg>
            </div>
            <p className="mt-6 text-sm text-default-500">Subscribe · Post · Deliver</p>
            <div className="mt-4 flex gap-3 text-sm font-medium text-default-700">
              <span className="rounded-full bg-orange-100 px-3 py-1 text-orange-700">WhatsApp</span>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">Nigeria</span>
              <span className="rounded-full bg-primary px-3 py-1 text-primary-600">Consent-first</span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

const steps = [
  { icon: Upload, t: 'Write your advertisement', d: 'Add an image, a title, a description, your website link and a contact phone number.', img: 'record' },
  { icon: Send, t: 'Quick Ads distributes it', d: 'We check consent, then deliver your advertisement over WhatsApp with a link to your public page.', img: 'talk' },
  { icon: BarChart3, t: 'Track every delivery', d: 'Follow sent, delivered and failed messages, plus views and clicks on your public page.', img: 'celebrate' },
];

function How() {
  return (
    <section id="how" className="mx-auto max-w-7xl px-6 py-24">
      <motion.div {...rise} className="max-w-2xl"><p className="text-sm font-medium text-primary">How it works</p><h2 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">From advertisement to delivery report</h2></motion.div>
      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {steps.map((s, i) => (
          <motion.div key={s.t} {...rise} transition={{ ...rise.transition, delay: i * 0.08 }}>
            <Card shadow="sm" className="h-full border border-default-200">
              <div className="flex h-56 items-end justify-center bg-gradient-to-b from-orange-50 to-default-50">
                {s.img === 'record' && <img src="https://images.fillout.com/917623/v8v5aazidi/generated-images/tS624uByHDMwZJ9zeBgQAX/img_zQCjKIHw5sT2Txf2.jpg" alt="Character recording a video" className="character h-[92%] w-auto" />}
                {s.img === 'talk' && <img src="https://images.fillout.com/917623/v8v5aazidi/generated-images/h5wJ3BcwQCoy2tFMuxE89F/img_17mudEVdBHCrbw-k.jpg" alt="Character talking on phone" className="character h-[92%] w-auto" />}
                {s.img === 'celebrate' && <img src="https://images.fillout.com/917623/v8v5aazidi/generated-images/98WB4J65p4TfJg1pZik4xS/img_SUH3KWzo0VKmah6x.jpg" alt="Character celebrating" className="character h-[92%] w-auto" />}
              </div>
              <CardBody className="gap-2 p-6">
                <div className="flex items-center gap-2 text-sm text-default-500"><span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-xs font-semibold text-white">{i + 1}</span>Step {i + 1}</div>
                <p className="text-lg font-semibold">{s.t}</p><p className="text-sm text-default-500">{s.d}</p>
              </CardBody>
            </Card>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

const feats = [
  { icon: Users, t: 'Consent-first audience', d: 'Messages only reach people who opted in over WhatsApp. A STOP reply removes them immediately.' },
  { icon: MessageCircle, t: 'Buyers contact you directly', d: 'Your public advertisement page carries your phone number and website so interested buyers can act immediately.' },
  { icon: Zap, t: 'No ad manager needed', d: 'Submit once and let Quick Ads handle validation, distribution, retries and reporting.' },
  { icon: ShieldCheck, t: 'Reviewed and safe', d: 'Every advertisement is checked before Quick Ads distributes it.' },
];

function Features() {
  return (
    <section id="features" className="border-y border-default-200 bg-default-50/60">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 md:grid-cols-2">
        <motion.div {...rise} className="relative flex justify-center">
          <div className="absolute bottom-0 h-3/4 w-3/4 rounded-t-full bg-gradient-to-t from-orange-100 to-transparent" />
          <img src="https://images.fillout.com/917623/v8v5aazidi/generated-images/gqVuPkiPE5m3vGrrw182wC/img_W_W4VTxhJ3BOeaXS.jpg" alt="Character laughing at a phone" className="character relative h-[460px] w-auto" />
        </motion.div>
        <div>
          <motion.div {...rise}><p className="text-sm font-medium text-primary">Why Quick Ads</p><h2 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">Ads people actually watch</h2></motion.div>
          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            {feats.map((f, i) => (
              <motion.div key={f.t} {...rise} transition={{ ...rise.transition, delay: i * 0.06 }}>
                <span className="grid h-10 w-10 place-items-center rounded-medium border border-default-200 bg-background text-primary"><f.icon className="h-5 w-5" /></span>
                <p className="mt-4 font-semibold">{f.t}</p><p className="mt-1 text-sm text-default-500">{f.d}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" className="mx-auto max-w-7xl px-6 py-24">
      <motion.div {...rise} className="text-center">
        <p className="text-sm font-medium text-primary">Pricing</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">Simple, tiered pricing</h2>
        <p className="mx-auto mt-3 max-w-2xl text-default-500">
          100 messages cost ₦2,000, and every additional 100 messages cost another ₦2,000. Choose a package, pay once with
          Paystack and Quick Ads distributes your advertisement. No subscription and no automatic renewal.
        </p>
      </motion.div>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {PACKAGES.map((p, i) => (
          <motion.div key={p.code} {...rise} transition={{ ...rise.transition, delay: (i % 5) * 0.05 }}>
            <Card shadow="sm" className={`relative flex h-full flex-col overflow-hidden border ${p.code === 'plus' ? 'border-primary ring-1 ring-primary' : 'border-default-200'}`}>
              <div className="relative h-24 shrink-0 overflow-hidden border-b border-default-100">
                <PackageArt code={p.code} />
              </div>
              <CardBody className="relative z-10 flex flex-1 flex-col gap-0 p-5">
                <div className="flex items-center justify-between gap-2"><p className="font-semibold">{p.name}</p>{p.code === 'plus' && <Chip size="sm" color="primary" variant="flat">Popular</Chip>}</div>
                <p className="mt-3 text-3xl font-semibold tracking-tight">{formatNaira(p.price)}</p>
                <p className="text-sm font-medium text-primary">{formatMessages(p.messages)} messages</p>
                <p className="text-xs text-default-500">Starts immediately after payment</p>
                <p className="mt-2 text-xs leading-relaxed text-default-500">{p.summary}</p>
                <ul className="mt-5 flex-1 space-y-2 text-xs">
                  {['One advertisement campaign', 'Delivered over WhatsApp by connected accounts', 'Live delivery reporting in your dashboard'].map((feature) => (
                    <li key={feature} className="flex items-center gap-2"><Check className="h-3.5 w-3.5 shrink-0 text-primary" />{feature}</li>
                  ))}
                </ul>
                <Button as={Link} href="/register" color={p.code === 'plus' ? 'primary' : 'default'} variant={p.code === 'plus' ? 'solid' : 'bordered'} size="sm" className="mt-6 font-medium">Choose {p.name}</Button>
              </CardBody>
            </Card>
          </motion.div>
        ))}
      </div>
      <p className="mt-6 text-center text-xs text-default-500">Message quantities are advertising targets, not guaranteed views or deliveries.</p>
    </section>
  );
}

function CTA() {
  return (
    <section className="mx-auto max-w-7xl px-6 pb-24">
      <motion.div {...rise}>
        <Card shadow="md" className="overflow-hidden bg-zinc-900">
          <CardBody className="flex flex-col items-center gap-6 p-0 md:flex-row md:items-end">
            <div className="flex-1 p-10 md:p-14">
              <h2 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">Ready to get your products seen?</h2>
              <p className="mt-3 max-w-md text-zinc-400">Join thousands of sellers reaching buyers across Nigeria every day.</p>
              <Button as={Link} href="/register" color="primary" size="lg" className="mt-8 font-medium" endContent={<ArrowRight className="h-4 w-4" />}>Create a free account</Button>
            </div>
            <div className="flex h-72 items-end justify-center rounded-tl-[80px] bg-gradient-to-br from-orange-100 to-orange-50 px-10 md:h-80">
              <img src="https://images.fillout.com/917623/v8v5aazidi/generated-images/rEqFXPwxjvbSpPkqSEHhJy/img_tbm2OcN92FFwLJF7.jpg" alt="Character with a megaphone" className="character h-[95%] w-auto" />
            </div>
          </CardBody>
        </Card>
      </motion.div>
    </section>
  );
}

export default function Home() {
  return (
    <div className="bg-background">
      <Nav /><Hero /><How /><Features /><Pricing /><CTA />
      <footer className="border-t border-default-200">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-8 md:flex-row">
          <Logo />
          <p className="text-sm text-default-500">© 2026 Quick Ads. Get your products seen.</p>
          <div className="flex gap-6 text-sm"><Link href="/login" className="text-default-600 hover:text-foreground">Log in</Link><Link href="/register" className="text-default-600 hover:text-foreground">Sign up</Link><a href="#pricing" className="text-default-600 hover:text-foreground">Pricing</a></div>
        </div>
      </footer>
    </div>
  );
}
