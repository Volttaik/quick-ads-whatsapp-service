import { downloadMedia } from '../media/download.js';

function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

export function recipientJid(recipient) {
  if (!recipient) throw new Error('Recipient is missing.');
  if (recipient.whatsappId?.includes('@')) return recipient.whatsappId;
  const number = digits(recipient.whatsappId || recipient.phone);
  if (number.length < 8 || number.length > 15) throw new Error('Recipient phone number is invalid.');
  return `${number}@s.whatsapp.net`;
}

export function groupJid(group) {
  if (!group?.whatsappGroupId) throw new Error('Group is not configured.');
  return group.whatsappGroupId.includes('@') ? group.whatsappGroupId : `${group.whatsappGroupId}@g.us`;
}

const IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export function normalizeMime(value) {
  const mime = String(value || '').split(';')[0].trim().toLowerCase();
  if (mime === 'image/jpg' || mime === 'image/pjpeg') return 'image/jpeg';
  return mime;
}

function socialLinks(ad) {
  const links = [];
  if (ad.websiteUrl) links.push(ad.websiteUrl);
  for (const value of [ad.instagramUrl, ad.facebookUrl, ad.otherSocialUrl]) {
    if (value) links.push(value);
  }
  return [...new Set(links)].slice(0, 4);
}

export function buildCaption(ad, { optInUrl = '' } = {}) {
  const parts = [`*${ad.title || 'Advertisement'}*`];
  if (ad.description) parts.push(ad.description);

  const number = digits(ad.whatsappNumber || ad.contactPhone);
  if (number) parts.push(`Contact: +${number}\nhttps://wa.me/${number}`);

  const links = socialLinks(ad);
  if (links.length) parts.push(links.join('\n'));

  // Only group posts carry the invitation: people who choose to message the
  // account then opt in deliberately instead of being added automatically.
  if (optInUrl) {
    parts.push(`Want more offers like this? Message Quick Ads to subscribe: ${optInUrl}\nReply STOP to unsubscribe.`);
  }

  return parts.join('\n\n').slice(0, 1024);
}

export function buildText(ad) {
  return buildCaption(ad).slice(0, 4000);
}

async function mediaContent(ad, prepared, options) {
  const media = prepared || (ad.mediaUrl && ad.mediaType ? await downloadMedia(ad.mediaUrl) : null);
  if (!media) return null;

  const caption = buildCaption(ad, options);
  const mime = normalizeMime(ad.mimeType || media.contentType);

  if (ad.mediaType === 'video') {
    if (mime === 'video/mp4') return { video: media.buffer, caption, mimetype: mime };
    // WhatsApp accepts a limited set of video codecs. Anything else is sent
    // as a document rather than being mislabelled as playable video.
    return {
      document: media.buffer,
      mimetype: mime || 'application/octet-stream',
      fileName: 'advertisement.mp4',
      caption,
    };
  }

  if (IMAGE_MIMES.has(mime)) {
    return { image: media.buffer, caption, mimetype: mime === 'image/jpg' ? 'image/jpeg' : mime };
  }

  // Unsupported or unknown image formats (e.g. HEIC/GIF) are delivered as a
  // document with the caption instead of failing the whole destination.
  return {
    document: media.buffer,
    mimetype: mime || 'application/octet-stream',
    fileName: 'advertisement',
    caption,
  };
}

function vcard(ad) {
  const number = digits(ad.whatsappNumber || ad.contactPhone);
  const name = String(ad.advertiserName || ad.title || 'Advertiser').replace(/[\n\r;]/g, ' ');
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${name}`,
    `ORG:${name}`,
    `TEL;type=CELL;type=VOICE;waid=${number}:+${number}`,
    'END:VCARD',
  ].join('\n');
}

export class MessageSender {
  constructor(connection) {
    this.connection = connection;
  }

  async sendToJid(jid, ad, { statusJids = [], media = null, includeContactCard = true, optInUrl = '' } = {}) {
    const isStatus = jid === 'status@broadcast';
    const content = (await mediaContent(ad, media, { optInUrl })) || { text: buildText(ad) };
    const options = isStatus
      ? { statusJidList: [...new Set(statusJids)].filter(Boolean) }
      : {};
    if (isStatus && options.statusJidList.length === 0) {
      throw new Error('No distribution recipients are configured as a WhatsApp Status audience.');
    }
    if (isStatus && !content.image && !content.video && !content.document) {
      options.backgroundColor = '#F2661B';
      options.font = 1;
    }
    const sent = await this.connection.sendMessage(jid, content, options);

    if (!isStatus && includeContactCard && digits(ad.whatsappNumber || ad.contactPhone)) {
      try {
        await this.connection.sendMessage(jid, {
          contacts: {
            displayName: ad.advertiserName || ad.title || 'Advertiser',
            contacts: [{ vcard: vcard(ad) }],
          },
        });
      } catch {
        // The advertisement message is the tracked delivery; a contact-card
        // failure should not cause the whole destination to be retried.
      }
    }
    return sent;
  }

  async sendToRecipient(recipient, ad, options = {}) {
    return this.sendToJid(recipientJid(recipient), ad, options);
  }

  async sendToGroup(group, ad, options = {}) {
    return this.sendToJid(groupJid(group), ad, options);
  }

  async sendToStatus(recipients, ad, options = {}) {
    const statusJids = recipients
      .map((recipient) => {
        try {
          return recipientJid(recipient);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    return this.sendToJid('status@broadcast', ad, { ...options, statusJids });
  }
}
