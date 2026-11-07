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
   document rather than being mislabelled.
5. Sends to:
   - recipients who opted in (stored by the website: `whatsapp_audience`),
   - `DISTRIBUTION_RECIPIENTS` — an explicit operator allowlist,
   - `DISTRIBUTION_GROUPS` — explicit owner-authorized groups,
   - groups discovered from the account's memberships and authorized in the
     owner console,
   - WhatsApp Status when `PUBLISH_STATUS=true` (audience = recipients).
6. Records each destination with `POST /api/internal/submissions/:id/sent` as
   soon as WhatsApp returns a message id. A retry or restart skips destinations
   that were already delivered.
7. Reports each destination and the final `published`/`failed` result to
   `POST /api/internal/submissions/:id/result`.

No destination is selected by an advertiser. Distribution configuration is
owned by the platform operator.

## Consent, opt-in and unsubscribe

- The website's `whatsapp_audience` table is the source of truth for consent.
- A direct message to the Quick Ads number records an opt-in
  (`source: inbound_message`) and sends the welcome message once. Repeats do
  not resend it.
- Replying `STOP` (or `UNSUBSCRIBE`, `OPT OUT`, `CANCEL`) records an
  unsubscribe and excludes the number from every future distribution and
  Status audience — including numbers listed in `DISTRIBUTION_RECIPIENTS`.
- Group members are **never** imported. Group membership is not consent.
  Group advertisements can include an opt-in invitation
  (`https://wa.me/<bot number>?text=JOIN`) so interested members can choose to
  subscribe.
- The bot's own number is never stored as a recipient.

## Groups

- On connect (and every `GROUP_SYNC_INTERVAL_MS`) the service lists groups the
  Quick Ads account already belongs to and syncs them to the website.
- Newly discovered groups are stored **unauthorized** and receive nothing.
- The owner authorizes a group in the console, where promotional posts are
  permitted; only `joined` + `authorized` + `allows_promotions` groups receive
  advertisements.
- Groups listed in `DISTRIBUTION_GROUPS` are treated as explicit owner
  authorization.
- The bot never joins groups from discovered links; joining remains an explicit
  owner action.

## Delivery reporting

- Each send is recorded immediately (`sent`).
- Baileys delivery/read acknowledgements for tracked message ids are batched to
  `POST /api/internal/whatsapp/receipts` and update the website in place.
- Status views are never inferred. Publishing to a Status audience is a send,
  not a view; the website only reports views it actually observed.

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
- `GET /owner/groups` — discovered groups and audience counts.
- `POST /owner/groups/authorize` — `{ whatsappGroupId, authorized,
  allowsPromotions }` for a discovered group.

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
# OPT_IN_URL=https://wa.me/2348000000000?text=JOIN

POLL_INTERVAL_MS=15000
SUBMISSION_MAX_RETRIES=3
MESSAGE_DELAY_MS=2500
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
opt-in/STOP, group authorization, duplicate skipping, media handling and
result-reporting can be exercised with fakes.
