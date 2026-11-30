import { existsSync } from 'node:fs';
import path from 'node:path';
import { brandLogoUrl } from './branding.mjs';

const IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

/**
 * The only footer an advertisement carries. WhatsApp renders underscores as
 * italics, so the notice reads as a small footer rather than part of the offer.
 */
export const AUTOMATED_NOTICE = '_This is an automated message._';

/** Small gap between the separate messages of one advertisement. */
const PART_GAP_MS = 1200;

export function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

export function recipientJid(phone) {
  const number = digits(phone);
  if (number.length < 8 || number.length > 15) throw new Error('Recipient phone number is invalid.');
  return `${number}@s.whatsapp.net`;
}

export function appBaseUrl() {
  return (process.env.APP_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
}

export function publicAdUrl(ad) {
  const username = String(ad.username || '').trim().toLowerCase();
  const slug = String(ad.slug || '').trim();
  if (/^[a-z0-9-]{1,30}$/.test(username) && /^[a-z0-9-]{1,80}$/.test(slug)) {
    return `${appBaseUrl()}/ad/${username}/${slug}`;
  }
  return `${appBaseUrl()}/a/${encodeURIComponent(ad.id)}`;
}

export function mediaUrl(ad) {
  if (!ad.object_key) return '';
  const base = process.env.R2_PUBLIC_URL?.replace(/\/$/, '');
  if (base) return `${base}/${ad.object_key.split('/').map(encodeURIComponent).join('/')}`;
  return `${appBaseUrl()}/api/media/${ad.object_key.split('/').map(encodeURIComponent).join('/')}`;
}

function withNotice(text) {
  return `${String(text).trim()}\n\n${AUTOMATED_NOTICE}`.slice(0, 4096);
}

/**
 * One advertisement is several separate messages, never one clumped block:
 * the advertisement itself first, then the website address, then the WhatsApp
 * contact. Every one of them closes with the automated-message notice.
 */
export function buildAdvertisement(ad) {
  const parts = [];
  const headline = [`*${ad.title || 'Advertisement'}*`];
  if (ad.description) headline.push(String(ad.description).trim());
  headline.push(publicAdUrl(ad));
  parts.push(headline.join('\n\n'));

  if (ad.website_url) {
    const website = String(ad.website_url).trim();
    parts.push(`Website - ${/^https?:\/\//i.test(website) ? website : `https://${website}`}`);
  }

  const number = digits(ad.whatsapp_number || ad.contact_phone);
  if (number) parts.push(`Phone - +${number}`);

  return parts.map(withNotice);
}

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Could not download the media (HTTP ${response.status}).`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0) throw new Error('The downloaded media was empty.');
  if (buffer.length > 16 * 1024 * 1024) throw new Error('The downloaded media is larger than WhatsApp allows.');
  return buffer;
}

let logoBytes = null;
let logoRetryAt = 0;

/**
 * The company logo, fetched once from its hosted (R2) URL. It brands the
 * message a newly linked worker receives; advertisements themselves never
 * carry it. A logo problem must never stop a message: the send continues
 * without it and the download is retried later.
 */
async function brandLogo() {
  if (logoBytes) return logoBytes;
  if (Date.now() < logoRetryAt) return null;
  try {
    logoBytes = await download(brandLogoUrl());
    return logoBytes;
  } catch (error) {
    logoRetryAt = Date.now() + 10 * 60_000;
    console.warn('[quick-ads] company logo unavailable:', error?.message || error);
    return null;
  }
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sends the advertisement from one connected account.
 *
 * The creative (when there is one) carries the first message; the website and
 * the WhatsApp contact follow as their own messages. The first message is
 * returned because its WhatsApp id is the delivery record.
 */
export async function sendAdvertisement(sock, ad) {
  const jid = recipientJid(ad.phone);
  const parts = buildAdvertisement(ad);
  const url = mediaUrl(ad);

  let first = null;
  let remaining = parts.slice(1);

  if (url) {
    try {
      const buffer = await download(url);
      const mime = String(ad.mime_type || '').split(';')[0].toLowerCase();
      const image = IMAGE_MIMES.has(mime) || (!mime && ad.kind === 'image');
      first = image
        ? await sock.sendMessage(jid, {
            image: buffer,
            caption: parts[0],
            mimetype: mime === 'image/jpg' ? 'image/jpeg' : mime || 'image/jpeg',
          })
        : await sock.sendMessage(jid, {
            document: buffer,
            mimetype: mime || 'application/octet-stream',
            fileName: `advertisement-${ad.id.slice(0, 8)}`,
            caption: parts[0],
          });
    } catch (error) {
      // A media problem must not lose the advertisement: the text still goes.
      console.warn('[quick-ads] image delivery failed, sending text only:', error?.message || error);
    }
  }

  if (!first) {
    first = await sock.sendMessage(jid, { text: parts[0] });
    remaining = parts.slice(1);
  }

  // Separate messages, in order, each one its own bubble.
  for (const part of remaining) {
    await pause(PART_GAP_MS);
    try {
      await sock.sendMessage(jid, { text: part });
    } catch (error) {
      // The advertisement is already delivered by the first message.
      console.warn('[quick-ads] advertisement detail failed:', error?.message || error);
    }
  }

  return first;
}

/**
 * The message a newly linked number receives. This is the one message that
 * carries the company logo; it is never an advertisement.
 */
export async function sendBrandedMessage(sock, phone, text) {
  const jid = recipientJid(phone);
  const logo = await brandLogo();
  if (logo) {
    try {
      return await sock.sendMessage(jid, { image: logo, mimetype: 'image/png', caption: text });
    } catch (error) {
      console.warn('[quick-ads] logo delivery failed, sending text only:', error?.message || error);
    }
  }
  return sock.sendMessage(jid, { text });
}

/** Plain system reply (opt-in/opt-out acknowledgements). Never an advertisement. */
export async function sendSystemMessage(sock, phone, text) {
  return sock.sendMessage(recipientJid(phone), { text });
}

export function sessionDirectory(accountId) {
  const base = process.env.WHATSAPP_DATA_DIR?.trim() || path.join(process.cwd(), '.data', 'whatsapp');
  const directory = path.join(base, String(accountId));
  return { base, directory, exists: existsSync(directory) };
}
