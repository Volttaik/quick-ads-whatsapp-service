# Quick Ads WhatsApp service

Centrally operated WhatsApp distribution service for Quick Ads. It owns the
platform's WhatsApp connection, claims advertisement submissions from the main
application queue, distributes them, and reports the result. It also serves the
private owner console used to connect the account and authorize groups.

The advertiser website never exposes this service, its QR code, pairing code or
connection controls. The two deployments share only the HMAC-signed internal
API of the website; this service never reads Turso directly.

## What it does

1. Polls `POST /api/internal/submissions/claim` (HMAC-signed) for pending work.
2. Claims one submission atomically with a lease and renews it while processing.
3. Downloads the advertisement media once from the signed URL supplied by the
   website (public R2 URL or short-lived presigned private URL).
4. Sends the actual image as a WhatsApp image message, with title, description,
   contact number and links as its caption. Unsupported formats are sent as a
   document rather than being mislabelled. Groups get the advert directly;
   individuals get a separate friendly introduction on first contact, then the
   advert 3-5 seconds later.
5. Uses the package attached to the paid campaign as a reach target: only that
   many unique recipients are allocated, already-delivered destinations are
   skipped, and a shortfall is reported honestly. Sends to:
   - recipients who opted in (stored by the website: `whatsapp_audience`),
   - `DISTRIBUTION_RECIPIENTS` — an explicit operator allowlist,
   - `DISTRIBUTION_GROUPS` — explicit owner-authorized groups,
   - groups discovered from the account's memberships and authorized in the
     owner console,
   - WhatsApp Status when `PUBLISH_STATUS=true` (audience = recipients).

### Message formats

- **Groups:** image + title + description + contact details + contact card. No
  Quick Ads introduction, no opt-in invitation and no unsubscribe footer.
- **Individuals, first contact:** a standalone introduction message, recorded
  persistently, then the advert after `FIRST_CONTACT_DELAY_MS` (default 4000 ms,
  clamped to 3-5 seconds). The introduction is written before the advert is
  attempted, so a retry or restart never repeats it.
- **Returning individuals:** the advert and contact card directly, with no second
  introduction.
- Both formats use `*bold*`, tasteful emoji and real image attachments. The bot
  never claims to customise WhatsApp's native bubbles, fonts or colours.
6. Records each destination with `POST /api/internal/submissions/:id/sent` as
   soon as WhatsApp returns a message id. A retry or restart skips destinations
   that were already delivered.
7. Reports each destination and the final `published`/`failed` result to
   `POST /api/internal/submissions/:id/result`.

No destination is selected by an advertiser. Distribution configuration is
owned by the platform operator.

### Frequency limits and campaign batching

The website is the source of truth for delivery history and limits. Before any
promotional send the bot asks `POST /api/internal/whatsapp/distribution/eligibility`
for the candidate recipients. The default limits are **one advertisement per
recipient per day** and **three per rolling seven days**, plus a hard block on
repeating the same advertisement. The owner can change the limits and batch
size in the console; they are stored in `whatsapp_settings`.

- Larger campaigns are sent in controlled batches (`BATCH_INTERVAL_MS`, default
  60 seconds). A batch reports `deferred`; the website keeps the campaign
  pending, preserves cumulative progress and schedules the next batch.
- A recipient who has reached the daily/weekly limit is skipped, not messaged
  to hit a target. If everyone is paused, the campaign waits until they become
  eligible again.
- Already-delivered destinations are returned in `alreadySent`, so a restart or
  retry continues with new recipients. A package target is met with unique
  recipients only.

## Consent, opt-in and unsubscribe

- The website's `whatsapp_audience` table is the source of truth for consent.
- A direct message to the Quick Ads number records an opt-in
  (`source: inbound_message`) and sends the welcome message once. Repeats do
  not resend it.
- **Auto Approve** is stored in `whatsapp_settings` and defaults to ON. When ON,
  an eligible opt-in is approved immediately. When OFF, the request is stored
  as pending and receives no promotional advertisements until the owner
  approves it in the console. Either way the welcome message is not an advert.
- `DISTRIBUTION_RECIPIENTS` is only an additional allowlist: an entry that has
  not opted in is ignored. Group membership alone is never consent.
- First-contact introduction state is stored in `whatsapp_contacts` by the
  website and checked before every private advert. The in-process set is only a
  cache; restarts re-read the database.
- Replying `STOP` (or `UNSUBSCRIBE`, `OPT OUT`, `CANCEL`) records an
  unsubscribe and excludes the number from every future distribution and
  Status audience — including numbers listed in `DISTRIBUTION_RECIPIENTS`.
  The opt-out persists until the contact explicitly sends `START`; ordinary
  messages do not silently opt them back in.
- Group members are **never** imported. Group membership is not consent, and
  group advertisements carry no opt-in invitation or unsubscribe footer.
  Interested members can still message the account themselves to opt in.
- The bot's own number is never stored as a recipient.

## Groups

- On connect, on a group add/remove event, and every `GROUP_SYNC_INTERVAL_MS`
  the service lists groups the Quick Ads account already belongs to and syncs
  them with the website.
- With Auto Approve OFF, newly discovered groups stay pending/unauthorized and
  receive nothing. With it ON, a group is approved only when WhatsApp's
  permissions indicate the bot can post (`announce` is off, or the bot is an
  admin) and the group allows promotional posts. The bot never auto-joins a
  group.
- A group the owner rejects stays rejected across later syncs. Groups listed in
  `DISTRIBUTION_GROUPS` are treated as explicit owner authorization.
- Only `joined` + `authorized` + `allows_promotions` groups receive
  advertisements.

## Friendly conversation, interests and discovery

- The first direct message receives a one-time friendly welcome and numbered
  menu (text options, which every Baileys build supports). It is never repeated
  after a restart; `welcome_sent_at` records it.
- Returning contacts see the menu or a command response, not the introduction.
- Conversation state and interests are stored by the website in
  `whatsapp_conversations`, so a restart resumes cleanly. Supported commands:
  `/menu`, `/search`, `/trending`, `/interests`, `/advertise`, `/help`, `/stop`.
- Interests are selected by number (`1, 3, 7`) or category name. `/trending`
  asks the website for at most two eligible, category-matched advertisements
  that this contact has not already received. Discovery sends are recorded in
  `whatsapp_discovery_sends`.
- If no fresh advertisement is available, the bot says so; it never invents an
  advertisement or a view. The advertise invitation uses the configured website
  URL and is contextual, not attached to every message.
- Unrecognised messages receive a friendly fallback at most once per 15 minutes.
  `STOP`/`/stop` takes priority, records the opt-out immediately and stops
  promotional messages. `/menu` or a category can still be used to browse.

## Delivery reporting

- Each send is recorded immediately (`sent`) and the id is returned in
  `alreadySent` on a retry, so a restart never sends the same advert twice.
- Baileys delivery/read acknowledgements for tracked message ids are batched to
  `POST /api/internal/whatsapp/receipts` and update the website in place.
- The package target is compared with **unique recipients actually messaged**.
  Any shortfall is reported; it is never filled with repeated sends.
- Status views are never inferred. Publishing to a Status audience is a send,
  not a view; the website only reports views it actually observed. Package
  figures are advertised reach targets, not guaranteed views.

## Owner console

Open the Railway public domain in a browser:

- `GET /` — owner sign-in and console.
- `POST /owner/login` — password form; sets an httpOnly, SameSite=Strict cookie.
- `GET /owner/status` — connection snapshot (QR as a data URL), queue stats,
  audience counts, worker status, recent errors.
- `POST /owner/restart` — restart the socket; `{ "clearSession": true }` also
  deletes the saved linked-device session.
- `POST /owner/pairing` — request a pairing code for an international number.
- `POST /owner/requeue` — retry a failed or cancelled submission.
- `GET /owner/settings` / `POST /owner/settings` — read and save Auto Approve,
  daily limit, rolling weekly limit and batch size.
- `GET /owner/audience` — approved, pending and rejected recipients with counts.
- `POST /owner/audience/approve` — `{ phone, approve }` for a pending request.
- `GET /owner/groups` — discovered groups, approval state and audience counts.
- `POST /owner/groups/authorize` — `{ whatsappGroupId, authorized,
  allowsPromotions }` for a discovered group. Revoking records a rejection so a
  later sync does not auto-approve it again.

The console is disabled unless `OWNER_PASSWORD` (12+ characters) is set. Set
`PUBLIC_URL=https://…` so session cookies are marked `Secure`. Login attempts
are rate-limited and logout revokes the current token.

## Environment

```bash
QUICK_ADS_API_URL=https://your-quick-ads-app.example
WHATSAPP_SERVICE_SECRET=shared-secret-at-least-24-characters
OWNER_PASSWORD=a-long-owner-password
PUBLIC_URL=https://your-service.up.railway.app

WHATSAPP_DATA_DIR=/data
PORT=3001

DISTRIBUTION_RECIPIENTS=2348012345678,2348098765432
DISTRIBUTION_GROUPS=120363000000000000@g.us
PUBLISH_STATUS=true
INCLUDE_CONTACT_CARD=true

AUDIENCE_CACHE_MS=30000
GROUP_SYNC_INTERVAL_MS=600000

POLL_INTERVAL_MS=15000
SUBMISSION_MAX_RETRIES=3
MESSAGE_DELAY_MS=2500
# Introduction -> advert gap for a new individual contact (clamped to 3-5s).
FIRST_CONTACT_DELAY_MS=4000
# Public site used in discovery/advertise messages. Defaults to QUICK_ADS_API_URL.
QUICK_ADS_WEBSITE_URL=https://quick-ads.quizmi.space
# Pause between distribution batches for larger campaigns (minimum 15s).
BATCH_INTERVAL_MS=60000
LOG_LEVEL=info
```

`WHATSAPP_SERVICE_SECRET` must exactly match the Vercel value. `QUICK_ADS_API_URL`
must include the protocol. Railway injects `PORT`; do not hard-code it in the
public URL.

## Railway

- Root directory: repository root (this repository is the WhatsApp service)
- Build: Nixpacks (see `railway.json`)
- Start: `npm start`
- Health check: `/health`
- Volume: mount at `/data`, set `WHATSAPP_DATA_DIR=/data`

The session is stored under `WHATSAPP_DATA_DIR/auth`; keep it on a persistent
volume or a redeploy will require a new QR scan. Baileys credentials are saved
immediately at socket creation so a fresh pairing survives the restart.

## Testing

```bash
npm run check
```

`npm run check` parses every module without needing runtime dependencies. Full
distribution requires a paired WhatsApp account. Queue claiming, audience
opt-in/STOP, group authorization, duplicate skipping, media handling,
frequency gating, batch deferral, welcome/discovery conversation and
result-reporting can be exercised with fakes.

Verified locally with fakes: welcome sent only once, returning-contact menu,
interest persistence, two-advert discovery with the production website URL,
fallback cooldown, STOP, pending-approval notice, first-contact introduction,
package batching, target completion, no duplicate recipient, frequency skip and
deferred resumption. The owner-console settings/approval HTTP routes were also
exercised with a signed owner session. Real WhatsApp delivery and read receipts
still require a paired account.
