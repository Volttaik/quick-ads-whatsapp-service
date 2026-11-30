import { ensureBrandLogo } from '../whatsapp/branding.mjs';

/**
 * Uploads public/logo.png to Cloudflare R2 so every advertisement message can
 * carry it from its public URL. The delivery runtime does this itself on boot;
 * run this script when the logo changes and the runtime is not restarting.
 *
 *   node --env-file=.env scripts/upload-brand-logo.mjs
 */
const url = await ensureBrandLogo();
console.log(`Company logo is available at ${url}`);
