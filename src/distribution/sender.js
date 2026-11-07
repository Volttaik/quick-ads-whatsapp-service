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

/** The first-contact introduction. Deliberately separate from any advert. */
export const INTRO_MESSAGE =
  "Hi there! I'm Quick Ads Service!\n\n" +
  'We help you discover interesting products, services, businesses and exciting offers.\n\n' +
  "We've got something interesting to share with you today!";

export function normalizeMime(value) {
  const mime = String(value || '').split(';')[0].trim().toLowerCase();
  if (mime === 'image/jpg' || mime === 'image/pjpeg') return 'image/jpeg';
  return mime;
}

function socialLinks(ad) {
  const links = [];
  // The campaign-specific redirect counts a genuine click and then forwards
  // the visitor to the advertiser's website (or WhatsApp contact).
  if (ad.trackingUrl) links.push(ad.trackingUrl);
  else if (ad.websiteUrl) links.push(ad.websiteUrl);
  for (const value of [ad.instagramUrl, ad.facebookUrl, ad.otherSocialUrl]) {
    if (value) links.push(value);
  }
  return [...new Set(links)].slice(0, 4);
}

function contactBlock(ad, { labelled = true } = {}) {
  const number = digits(ad.whatsappNumber || ad.contactPhone);
  if (!number) return '';
  return labelled
    ? `📞 *Contact:* +${number}\nhttps://wa.me/${number}`
    : `+${number}\nhttps://wa.me/${number}`;
}

/**
 * Group advertisements. A group receives the advert directly: no Quick Ads
 * introduction and no private-message footer. Group members who later receive
 * a private advertisement can reply STOP, which every private message states.
 */
export function buildGroupCaption(ad) {
  const parts = ['*NEW ON QUICK ADS* ✨', `*${ad.title || 'Advertisement'}*`];
  if (ad.description) parts.push(ad.description);

  const contact = contactBlock(ad);
  if (contact) parts.push(contact);

  const links = socialLinks(ad);
  if (links.length) parts.push(links.map((link) => `🔗 ${link}`).join('\n'));

  return parts.join('\n\n').slice(0, 1024);
}

/** Individual advertisements. Warm, concise, and never an unsubscribe footer. */
export function buildIndividualCaption(ad) {
  const parts = [
    ad.discovery ? '✨ *WE FOUND SOMETHING FOR YOU!*' : 'Hi 👋 Here is something new from Quick Ads.',
    `*${ad.title || 'Advertisement'}*`,
  ];
  if (ad.description) parts.push(ad.description);

  const contact = contactBlock(ad);
  if (contact) parts.push(contact);

  const links = socialLinks(ad);
  if (links.length) parts.push(links.map((link) => `🔗 ${link}`).join('\n'));

  // Recipients may not have opted in, so every campaign message carries a
  // simple, working way to stop future private messages.
  if (ad.unsubscribeFooter) parts.push('Reply STOP to stop receiving these messages.');

  return parts.join('\n\n').slice(0, 1024);
}

/** Status posts keep the advert readable without a personal greeting. */
export function buildStatusCaption(ad) {
  const parts = ['*NEW ON QUICK ADS* ✨', `*${ad.title || 'Advertisement'}*`];
  if (ad.description) parts.push(ad.description);
  const contact = contactBlock(ad);
  if (contact) parts.push(contact);
  const links = socialLinks(ad);
  if (links.length) parts.push(links.map((link) => `🔗 ${link}`).join('\n'));
  return parts.join('\n\n').slice(0, 1024);
}

/** Backwards-compatible alias used by older callers/tests. */
export function buildCaption(ad) {
  return buildIndividualCaption(ad);
}

export function buildText(ad) {
  return buildGroupCaption(ad).slice(0, 4000);
}

async function mediaContent(ad, prepared, caption) {
  const media = prepared || (ad.mediaUrl && ad.mediaType ? await downloadMedia(ad.mediaUrl) : null);
  if (!media) return null;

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
  const name = String(ad.advertiserName || ad.title || 'Advertiser').replace(/[\n\r;,:]/g, ' ').trim();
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

  async sendToJid(jid, ad, { caption, media = null, includeContactCard = true, statusJids = [] } = {}) {
    const isStatus = jid === 'status@broadcast';
    const content = (await mediaContent(ad, media, caption)) || { text: caption };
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

  /** First-contact introduction: always a separate WhatsApp text message. */
  async sendIntro(recipient) {
    return this.connection.sendMessage(recipientJid(recipient), { text: INTRO_MESSAGE });
  }

  async sendToRecipient(recipient, ad, options = {}) {
    return this.sendToJid(recipientJid(recipient), ad, {
      ...options,
      caption: buildIndividualCaption(ad),
    });
  }

  async sendToGroup(group, ad, options = {}) {
    return this.sendToJid(groupJid(group), ad, {
      ...options,
      caption: buildGroupCaption(ad),
    });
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
    return this.sendToJid('status@broadcast', ad, {
      ...options,
      caption: buildStatusCaption(ad),
      statusJids,
    });
  }
}
