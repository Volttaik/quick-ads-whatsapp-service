import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

/**
 * The Quick Ads logo carried by every advertisement message.
 *
 * WhatsApp downloads media from a URL, so the logo is stored in Cloudflare R2
 * beside the advertisement creatives and sent from its public URL. The copy in
 * public/ is only the source that gets uploaded; an advertisement message never
 * points at the website's own asset path when R2 is available.
 */

export const BRAND_LOGO_KEY = 'branding/logo.png';
export const BRAND_LOGO_FILE = path.join(process.cwd(), 'public', 'logo.png');

function storageConfig() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

let s3 = null;
function client(config) {
  if (!s3) {
    s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true,
    });
  }
  return s3;
}

export function brandLogoUrl() {
  const explicit = process.env.BRAND_LOGO_URL?.trim();
  if (explicit) return explicit;
  const base = (process.env.R2_PUBLIC_URL || '').replace(/\/+$/, '');
  if (base) return `${base}/${BRAND_LOGO_KEY}`;
  // Storage unconfigured (local development only): still reference a public
  // URL so the logo can travel with the message.
  return `${(process.env.APP_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '')}/logo.png`;
}

/**
 * Makes sure the logo object exists in R2, uploading the repository copy the
 * first time. Runs on every runtime boot and is safe to repeat: an object that
 * is already there is neither downloaded nor overwritten.
 */
export async function ensureBrandLogo() {
  if (process.env.BRAND_LOGO_URL?.trim()) return brandLogoUrl();
  const config = storageConfig();
  if (!config) {
    console.warn('[quick-ads] R2 is not configured; serving the logo from the website URL');
    return brandLogoUrl();
  }
  const storage = client(config);
  try {
    await storage.send(new HeadObjectCommand({ Bucket: config.bucket, Key: BRAND_LOGO_KEY }));
    return brandLogoUrl();
  } catch (error) {
    const missing = error?.name === 'NotFound' || error?.$metadata?.httpStatusCode === 404;
    if (!missing) throw error;
  }
  const body = await readFile(BRAND_LOGO_FILE);
  await storage.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: BRAND_LOGO_KEY,
      Body: body,
      ContentType: 'image/png',
      CacheControl: 'public, max-age=86400',
    }),
  );
  console.log(`[quick-ads] uploaded the company logo to ${BRAND_LOGO_KEY}`);
  return brandLogoUrl();
}
