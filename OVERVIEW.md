# Quick Ads

A paid advertising platform for Nigerian small businesses. Advertisers create an
advertisement with an image and description, choose a one-off campaign package
and pay through Paystack. Quick Ads then delivers the advertisement over
WhatsApp from connected WhatsApp Business accounts operated by Quick Ads service
workers, linking recipients to the advertisement's public landing page.

**Audience:** small businesses and sellers in Nigeria.

**Current stage:** one Next.js App Router application backed by Turso, Cloudflare
R2 for advertisement images and Resend for email. It exposes three interfaces on
one backend and one deployment: the advertising platform (`/app`), the WhatsApp
service worker dashboard (`/worker`) and the administration dashboard (`/admin`).

**Delivery:** a Baileys WhatsApp runtime runs beside the website in the same
Railway service and reads the same database. Sending is opt-in only, limited to
one or two messages per connected account per 24 hours, and a worker earns ₦100
only for a delivery WhatsApp confirms. Withdrawals are requested by workers and
approved by administrators against an auditable ledger. SMS delivery has been
removed completely.

**Surfaces:** homepage, register, single login with role-based redirects, public
advertisement landing pages, a customer area (Home, Create, My Ads, Profile,
Analytics, Reviews, Wallet, Notifications, Settings, Help), the worker area
(accounts, QR pairing, earnings, withdrawals, history) and the administration
area (workers, messaging, withdrawals, advertisements).
