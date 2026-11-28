# Quick Ads

A paid advertising platform for Nigerian small businesses, with WhatsApp as its
only delivery channel.

Advertisers create an advertisement with an image and description, choose a
one-off campaign package and pay through Paystack. The paid campaign is queued
in the platform database and delivered by connected WhatsApp business accounts
operated by Quick Ads service workers. Recipients reach the advertiser through
the advertisement's public landing page.

**Audience:** small businesses and sellers in Nigeria.

## One platform, three interfaces

All three interfaces share one Next.js application, one Turso database, one
authentication system and one Railway deployment.

| Interface | Path | Who signs in |
| --- | --- | --- |
| Advertising platform | `/app` | Customers who buy campaigns |
| WhatsApp service dashboard | `/worker` | Service workers with QR-linked WhatsApp accounts |
| Administration | `/admin` | Platform administrators |

Everyone signs in on the same `/login` page. The account's stored `role`
decides the interface; the browser never chooses it. Workers cannot register
themselves — an administrator creates their service email and password.

## Advertising

- Title, full description, optional short caption, image, contact details and
  social links.
- Images live in Cloudflare R2 object storage, never in the database.
- An advertisement has no message character limit: WhatsApp is not SMS.
- Only the owner (and administrators) can see an advertisement, its campaign,
  deliveries or payment records. There is no public catalogue.
- Customers can pause and resume a running campaign, add photos, and see real
  delivery numbers from database records.
- Administrators can approve, reject, pause or resume any campaign.

Each advertisement keeps a public landing page at
`<APP_URL>/ad/<handle>/<slug>` — the only page a recipient can open without an
account.

## WhatsApp delivery

The Baileys runtime in `whatsapp/` runs beside the website in the same Railway
service and uses the same database. It owns the linked-device sessions, drains
the durable delivery queue, verifies deliveries from WhatsApp acknowledgements
and credits worker earnings.

- Workers add accounts from `/worker` and scan a WhatsApp QR code.
- Sending respects the platform allocation: **one or two messages per connected
  account per 24 hours**, set by an administrator (default one).
- Only opted-in, approved recipients in `whatsapp_audience` are messaged.
  `STOP` unsubscribes permanently until the contact sends `START`.
- `UNIQUE(submission_id, phone)` makes duplicate sends impossible, and a
  restart parks an unconfirmed send instead of retrying it blindly.
- A delivery earns **₦100 only after WhatsApp confirms delivery or read**.
  Failed, duplicate, cancelled and unverified messages never earn.
- Earnings are an auditable ledger (`worker_ledger`), one row per verified
  delivery, with a unique index on the delivery so a replayed acknowledgement
  or restart cannot pay twice.

### Payments to workers

Workers request a withdrawal from their balance. The available balance is
always computed on the server as earnings minus requested/approved/paid
withdrawals. Administrators approve, reject or mark withdrawals as paid.
The minimum withdrawal is configurable.

## Data and scheduling

- Turso/libSQL is the single production database. Migrations in
  `db/migrations` are applied in order, exactly once, by both the website and
  the runtime (boot order is irrelevant).
- `instrumentation.ts` starts a one-minute campaign scheduler inside the server
  process, guarded by an advisory lock in `runtime_locks`. It tops up the
  queue and finalises finished campaigns. Delivery itself is performed by the
  Baileys runtime, never by a browser timer.
- `POST /api/cron/campaigns` runs the same idempotent tick for an external
  scheduler or an operator with `CRON_SECRET`.

## Local development

```bash
npm install
cp .env.example .env        # fill in what you need
npm run dev                 # website only
npm run whatsapp            # Baileys runtime, separate terminal
```

Without `TURSO_DATABASE_URL` both processes use `.data/quick-ads.db`. WhatsApp
sessions are stored under `WHATSAPP_DATA_DIR` (default `.data/whatsapp`).

## Railway deployment

`railway.json` builds with Nixpacks (`npm run build`, after Nixpacks runs `npm ci` in its install phase) and starts
`npm start`, which supervises the Next.js server and the Baileys runtime in one
container. The health check is `/api/health`.

1. Set `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `APP_URL`, `ADMIN_EMAILS`,
   `QUICK_ADS_TRACKING_SECRET`, the R2 credentials and Paystack key.
2. Mount a volume and set `WHATSAPP_DATA_DIR` (for example `/data/whatsapp`) so
   linked devices survive a redeploy.
3. Set `CRON_SECRET` if you also call the campaign scheduler externally.
4. Sign in with an `ADMIN_EMAILS` address, open `/admin`, create the service
   workers, then have each worker link a WhatsApp account at `/worker`.

Do not run a second production backend: the website and the delivery runtime
are one service by design.
