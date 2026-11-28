import { existsSync } from 'node:fs';
import path from 'node:path';

const IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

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

/**
 * The advertisement caption. WhatsApp has no SMS page limit, so the real
 * description travels with the image instead of a truncated summary.
 */
export function buildCaption(ad) {
  const parts = [`*${ad.title || 'Advertisement'}*`];
  if (ad.description) parts.push(ad.description);
  const contact = [];
  if (ad.website_url) {
    const website = String(ad.website_url).trim();
    contact.push(`Website - ${/^https?:\/\//i.test(website) ? website : `https://${website}`}`);
  }
  const number = digits(ad.whatsapp_number || ad.contact_phone);
  if (number) contact.push(`Phone - +${number}`);
  if (contact.length) parts.push(contact.join('\n'));
  parts.push(publicAdUrl(ad));
  parts.push('— Sent via Quick Ads. Reply STOP to stop these messages.');
  return parts.join('\n\n').slice(0, 4096);
}

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Could not download the advertisement image (HTTP ${response.status}).`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0) throw new Error('The advertisement image was empty.');
  if (buffer.length > 16 * 1024 * 1024) throw new Error('The advertisement image is larger than WhatsApp allows.');
  return buffer;
}

/** Sends the advertisement from one connected account. */
export async function sendAdvertisement(sock, ad) {
  const jid = recipientJid(ad.phone);
  const caption = buildCaption(ad);
  const url = mediaUrl(ad);

  if (url) {
    try {
      const buffer = await download(url);
      const mime = String(ad.mime_type || '').split(';')[0].toLowerCase();
      if (IMAGE_MIMES.has(mime) || (!mime && ad.kind === 'image')) {
        return await sock.sendMessage(jid, {
          image: buffer,
          caption,
          mimetype: mime === 'image/jpg' ? 'image/jpeg' : mime || 'image/jpeg',
        });
      }
      return await sock.sendMessage(jid, {
        document: buffer,
        mimetype: mime || 'application/octet-stream',
        fileName: `advertisement-${ad.id.slice(0, 8)}`,
        caption,
      });
    } catch (error) {
      // A media problem must not lose the advertisement: the text still goes.
      console.warn('[quick-ads] image delivery failed, sending text only:', error?.message || error);
    }
  }

  return sock.sendMessage(jid, { text: caption });
}

/** Welcome / consent acknowledgement. Never an advertisement. */
export async function sendSystemMessage(sock, phone, text) {
  return sock.sendMessage(recipientJid(phone), { text });
}

export function sessionDirectory(accountId) {
  const base = process.env.WHATSAPP_DATA_DIR?.trim() || path.join(process.cwd(), '.data', 'whatsapp');
  const directory = path.join(base, String(accountId));
  return { base, directory, exists: existsSync(directory) };
}
