import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import QRCode from 'qrcode';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { errorMessage } from '../utils/errors.js';
import { dashboardPage, loginPage } from './ui.js';

const COOKIE = 'qa_owner';
const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_BODY = 16 * 1024;
const loginAttempts = new Map();
const revokedTokens = new Set();
let qrCache = { value: '', dataUrl: null };
const assetCache = new Map();
const DASHBOARD_ASSET = new URL('./dashboard.js', import.meta.url);
const THREE_ASSET = new URL('../../node_modules/three/build/three.module.js', import.meta.url);
const THREE_CORE_ASSET = new URL('../../node_modules/three/build/three.core.js', import.meta.url);

async function sendAsset(response, url, contentType, cacheControl = 'public, max-age=300') {
  const key = url.href;
  let body = assetCache.get(key);
  if (!body) {
    body = await readFile(url);
    assetCache.set(key, body);
  }
  response.writeHead(200, {
    'content-type': contentType,
    'content-length': body.length,
    'cache-control': cacheControl,
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

function hashNode(value) {
  return createHash('sha256').update(String(value || '')).digest('hex').slice(0, 16);
}

function buildNetwork(records, engine, counts) {
  const selectedIds = new Set(engine?.selectedRecipientIds?.() || []);
  const selectedPhones = new Set(engine?.selectedPhonesSnapshot?.() || []);
  const list = Array.isArray(records) ? records : [];
  const limit = 1200;
  const stride = Math.max(1, Math.ceil(list.length / limit));
  const sampled = list.filter((_, index) => index % stride === 0).slice(0, limit);
  const nodes = sampled.map((recipient) => {
    const phone = String(recipient.phone || '').replace(/\D/g, '');
    const eligible = recipient.consentStatus === 'subscribed' && recipient.approvalStatus === 'approved';
    const lastAt = Date.parse(recipient.lastAdvertisementAt || '');
    return {
      key: hashNode(recipient.id || phone),
      eligible,
      recent: Number.isFinite(lastAt) && Date.now() - lastAt < 7 * 86_400_000,
      selected: selectedIds.has(recipient.id) || selectedPhones.has(phone),
    };
  });
  return {
    total: Number(counts?.totalRecipients) || list.length,
    eligible: Number(counts?.eligible) || 0,
    subscribed: Number(counts?.subscribed) || 0,
    approved: Number(counts?.approved) || 0,
    unsubscribed: Number(counts?.unsubscribed) || 0,
    nodes,
    sampled: nodes.length,
    truncated: list.length > nodes.length,
  };
}

function sanitizeProcessorStatus(processor) {
  // The command-centre browser never needs raw destination addresses or raw
  // provider errors. Keep those in the server process, not in the page.
  const { recentDestinations, recentErrors, lastError, ...safe } = processor || {};
  return { ...safe, recentDestinations: [] };
}

function sanitizeIntelligence(intelligence) {
  if (!intelligence) return null;
  return {
    ...intelligence,
    recentRecipients: (intelligence.recentRecipients || []).map(({ phone, id, ...recipient }) => recipient),
    recentGroupPosts: (intelligence.recentGroupPosts || []).map(({ groupJid, ...post }) => ({
      ...post,
      groupName: post.groupName || 'Authorized group',
    })),
  };
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

function sendHtml(response, status, html, headers = {}) {
  response.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'content-length': Buffer.byteLength(html),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    ...headers,
  });
  response.end(html);
}

function redirect(response, location, headers = {}) {
  response.writeHead(303, { location, 'cache-control': 'no-store', ...headers });
  response.end();
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Request body is too large.'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

async function parseBody(request) {
  const raw = await readBody(request);
  const type = String(request.headers['content-type'] || '');
  if (type.includes('application/json')) {
    try {
      return raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error('Invalid JSON payload.');
    }
  }
  const params = new URLSearchParams(raw);
  return Object.fromEntries(params.entries());
}

function parseCookies(request) {
  const header = String(request.headers.cookie || '');
  return Object.fromEntries(
    header
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf('=');
        return index < 0 ? [part, ''] : [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
      }),
  );
}

function sign(value) {
  return createHmac('sha256', config.ownerSessionSecret).update(value).digest('hex');
}

function issueToken() {
  const expires = Date.now() + SESSION_MS;
  return `${expires}.${sign(`owner.${expires}`)}`;
}

function validToken(token) {
  if (!token || typeof token !== 'string') return false;
  const [expiresRaw, received] = token.split('.');
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const expected = Buffer.from(sign(`owner.${expiresRaw}`), 'utf8');
  const actual = Buffer.from(received || '', 'utf8');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function isSecure(request) {
  return config.publicUrl.startsWith('https://') || String(request.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';
}

function cookieHeader(request, value, maxAgeSeconds) {
  const parts = [
    `${COOKIE}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecure(request)) parts.push('Secure');
  return parts.join('; ');
}

function isAuthed(request) {
  const token = parseCookies(request)[COOKIE];
  return Boolean(token) && !revokedTokens.has(token) && validToken(token);
}

function hostVariants(value) {
  const host = String(value || '').split(',')[0].trim().toLowerCase();
  if (!host) return [];
  return [host, host.replace(/:(80|443)$/, '')];
}

function trustedHosts(request) {
  const hosts = new Set([
    ...hostVariants(request.headers['x-forwarded-host']),
    ...hostVariants(request.headers.host),
  ]);
  if (config.publicUrl) {
    try {
      hosts.add(new URL(config.publicUrl).host.toLowerCase());
    } catch {
      // A malformed PUBLIC_URL is ignored; the request headers still apply.
    }
  }
  return hosts;
}

function sameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    // Railway (and other TLS-terminating proxies) may forward a Host that
    // differs from the browser's origin; the public host is in X-Forwarded-Host
    // and/or PUBLIC_URL, so any of them may match.
    return trustedHosts(request).has(new URL(origin).host.toLowerCase().replace(/:(80|443)$/, ''));
  } catch {
    return false;
  }
}

function passwordMatches(input) {
  if (!config.ownerPassword) return false;
  const a = createHash('sha256').update(String(input || '')).digest();
  const b = createHash('sha256').update(config.ownerPassword).digest();
  return timingSafeEqual(a, b);
}

function rateLimited(request) {
  const key = request.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const recent = (loginAttempts.get(key) || []).filter((at) => now - at < 15 * 60 * 1000);
  recent.push(now);
  loginAttempts.set(key, recent);
  return recent.length > 5;
}

async function qrDataUrl(qr) {
  if (!qr) return null;
  if (qrCache.value === qr) return qrCache.dataUrl;
  const dataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 320, errorCorrectionLevel: 'M' });
  qrCache = { value: qr, dataUrl };
  return dataUrl;
}

export function createOwnerServer({ connection, processor, client, audience }) {
  return createServer(async (request, response) => {
    const method = (request.method || 'GET').toUpperCase();
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const path = url.pathname;

    try {
      if (method === 'GET' && path === '/health') {
        sendJson(response, 200, {
          ok: true,
          whatsapp: connection.status,
          uptimeSeconds: Math.round(process.uptime()),
          queueWorker: Boolean(processor),
        });
        return;
      }

      const authed = isAuthed(request);

      // Static dashboard assets do not contain secrets. They are separate so
      // the browser can load the Three.js module without a build step.
      if (
        method === 'GET' &&
        (path === '/owner/dashboard.js' ||
          path === '/owner/vendor/three.module.js' ||
          path === '/owner/vendor/three.core.js')
      ) {
        try {
          if (path === '/owner/dashboard.js') {
            await sendAsset(response, DASHBOARD_ASSET, 'text/javascript; charset=utf-8', 'no-cache');
          } else if (path === '/owner/vendor/three.core.js') {
            await sendAsset(
              response,
              THREE_CORE_ASSET,
              'text/javascript; charset=utf-8',
              'public, max-age=86400, immutable',
            );
          } else {
            await sendAsset(
              response,
              THREE_ASSET,
              'text/javascript; charset=utf-8',
              'public, max-age=86400, immutable',
            );
          }
        } catch (error) {
          logger.error({ asset: path, error: errorMessage(error) }, 'owner dashboard asset unavailable');
          sendJson(response, 503, { error: 'Dashboard asset unavailable. Ensure npm dependencies are installed.' });
        }
        return;
      }

      if (method === 'GET' && (path === '/' || path === '/owner')) {
        if (!authed) {
          sendHtml(response, config.ownerPassword ? 200 : 503, loginPage({ configured: Boolean(config.ownerPassword) }));
          return;
        }
        sendHtml(response, 200, dashboardPage({ publicUrl: config.publicUrl }));
        return;
      }

      if (method === 'POST' && path === '/owner/login') {
        if (!config.ownerPassword) {
          sendHtml(response, 503, loginPage({ configured: false, error: 'OWNER_PASSWORD is not configured on this service.' }));
          return;
        }
        // Origin/Host comparisons depend on proxy headers and can reject a
        // legitimate browser sign-in. The password is the gate here, and a
        // login-CSRF request would need that same password, so it is not a
        // meaningful attack. Rate limiting still applies.
        if (rateLimited(request)) {
          sendHtml(response, 429, loginPage({ configured: true, error: 'Too many attempts. Try again in 15 minutes.' }));
          return;
        }
        const body = await parseBody(request);
        if (!passwordMatches(body.password)) {
          logger.warn({ ip: request.socket.remoteAddress }, 'owner login rejected');
          sendHtml(response, 401, loginPage({ configured: true, error: 'That password is incorrect.' }));
          return;
        }
        loginAttempts.delete(request.socket.remoteAddress || 'unknown');
        redirect(response, '/', { 'set-cookie': cookieHeader(request, issueToken(), SESSION_MS / 1000) });
        return;
      }

      if (path.startsWith('/owner/') && path !== '/owner/login') {
        if (!authed) {
          sendJson(response, 401, { error: 'Owner sign-in required.' });
          return;
        }
        // A cross-site form cannot set this header, and a cross-site fetch
        // that sets it triggers a CORS preflight this server never approves.
        // Unlike Origin/Host, the header does not depend on proxy behavior.
        if (method === 'POST' && !sameOrigin(request) && request.headers['x-owner-console'] !== '1') {
          logger.warn(
            {
              path,
              origin: request.headers.origin,
              host: request.headers.host,
              forwardedHost: request.headers['x-forwarded-host'],
              publicUrl: config.publicUrl,
            },
            'owner console request rejected',
          );
          sendJson(response, 403, { error: 'Cross-origin request rejected.' });
          return;
        }
      }

      if (method === 'POST' && path === '/owner/logout') {
        const token = parseCookies(request)[COOKIE];
        if (token) {
          revokedTokens.add(token);
          if (revokedTokens.size > 500) {
            for (const item of revokedTokens) {
              if (!validToken(item)) revokedTokens.delete(item);
            }
          }
        }
        redirect(response, '/', { 'set-cookie': cookieHeader(request, '', 0) });
        return;
      }

      if (method === 'GET' && path === '/owner/command') {
        const [queueResult, intelligenceResult, audienceResult] = await Promise.allSettled([
          client.queueStats(),
          client.recipientIntelligence(),
          client.listAllAudience(),
        ]);
        const snapshot = connection.snapshot();
        const { qr, ...safeSnapshot } = snapshot;
        const dataUrl = await qrDataUrl(qr).catch(() => null);
        const intelligence =
          intelligenceResult.status === 'fulfilled' ? sanitizeIntelligence(intelligenceResult.value) : null;
        const records = audienceResult.status === 'fulfilled' ? audienceResult.value.recipients || [] : [];
        const engine = processor.intelligence.snapshot();
        sendJson(response, 200, {
          generatedAt: new Date().toISOString(),
          connection: { ...safeSnapshot, qrDataUrl: dataUrl },
          processor: sanitizeProcessorStatus(processor.status()),
          engine,
          audience: audience?.status?.() || null,
          settings: audience?.settings?.() || null,
          queue: queueResult.status === 'fulfilled' ? queueResult.value : null,
          queueError:
            queueResult.status === 'rejected'
              ? `Could not read the submission queue: ${errorMessage(queueResult.reason)}`
              : '',
          intelligence,
          network: buildNetwork(records, processor.intelligence, intelligence?.counts),
        });
        return;
      }

      if (method === 'GET' && path === '/owner/engine') {
        sendJson(response, 200, {
          engine: processor.intelligence.snapshot(),
          generatedAt: new Date().toISOString(),
        });
        return;
      }

      if (method === 'GET' && path === '/owner/status') {
        const snapshot = connection.snapshot();
        let queue = null;
        let queueError = '';
        try {
          queue = await client.queueStats();
        } catch (error) {
          queueError = `Could not read the submission queue: ${errorMessage(error)}`;
        }
        const dataUrl = await qrDataUrl(snapshot.qr).catch(() => null);
        const { qr, ...safeSnapshot } = snapshot;
        sendJson(response, 200, {
          connection: { ...safeSnapshot, qrDataUrl: dataUrl },
          processor: sanitizeProcessorStatus(processor.status()),
          audience: audience?.status?.() || null,
          settings: audience?.settings?.() || null,
          queue,
          queueError,
          uptimeSeconds: Math.round(process.uptime()),
        });
        return;
      }

      if (method === 'POST' && path === '/owner/restart') {
        const body = await parseBody(request);
        const snapshot = await connection.restart({ clearSession: body.clearSession === true });
        sendJson(response, 200, { ok: true, connection: { status: snapshot.status } });
        return;
      }

      if (method === 'POST' && path === '/owner/pairing') {
        const body = await parseBody(request);
        try {
          const snapshot = await connection.requestPairingCode(body.phoneNumber);
          sendJson(response, 200, {
            ok: true,
            connection: {
              status: snapshot.status,
              pairingCode: snapshot.pairingCode || null,
              pairingPhone: snapshot.pairingPhone || null,
              pairingExpiresAt: snapshot.pairingExpiresAt || null,
            },
          });
        } catch (error) {
          sendJson(response, 409, { error: errorMessage(error) });
        }
        return;
      }

      if (method === 'GET' && path === '/owner/settings') {
        const data = await client.getSettings();
        sendJson(response, 200, { settings: data.settings || null });
        return;
      }

      if (method === 'POST' && path === '/owner/settings') {
        const body = await parseBody(request);
        const asBool = (value) => value === true || value === 'true' || value === '1' || value === 'on';
        const settings = await audience.updateSettings({
          autoApprove: asBool(body.autoApprove),
          dailyAdLimit: Number(body.dailyAdLimit),
          weeklyAdLimit: Number(body.weeklyAdLimit),
          batchSize: Number(body.batchSize),
          minSpacingHours: Number(body.minSpacingHours),
          hourlySendLimit: Number(body.hourlySendLimit),
          dailySendLimit: Number(body.dailySendLimit),
        });
        sendJson(response, 200, { ok: true, settings: settings.settings || null });
        return;
      }

      if (method === 'GET' && path === '/owner/audience') {
        const approval = url.searchParams.get('approval') || '';
        const [records, counts] = await Promise.all([
          approval ? client.listAudienceByApproval(approval) : client.listAllAudience(),
          client.audienceSummary().catch(() => null),
        ]);
        sendJson(response, 200, {
          recipients: records.recipients || [],
          counts: counts?.counts || null,
        });
        return;
      }

      if (method === 'POST' && path === '/owner/audience/approve') {
        const body = await parseBody(request);
        if (!body.phone || typeof body.phone !== 'string') {
          sendJson(response, 422, { error: 'A recipient phone number is required.' });
          return;
        }
        const approve = body.approve === true || body.approve === 'true' || body.approve === '1';
        const result = await audience.approveRecipient(body.phone, approve);
        sendJson(response, 200, result);
        return;
      }

      if (method === 'GET' && path === '/owner/intelligence') {
        const intelligence = await client.recipientIntelligence();
        sendJson(response, 200, intelligence);
        return;
      }

      if (method === 'GET' && path === '/owner/participants') {
        const params = new URLSearchParams();
        for (const key of ['q', 'view', 'group', 'page', 'pageSize', 'id']) {
          const value = url.searchParams.get(key);
          if (value) params.set(key, value);
        }
        const query = params.toString();
        sendJson(response, 200, await client.participants(query));
        return;
      }

      if (method === 'GET' && path === '/owner/groups') {
        const [groups, counts] = await Promise.all([
          client.listGroups(false),
          client.audienceSummary().catch(() => null),
        ]);
        sendJson(response, 200, { groups: groups.groups || [], counts: counts?.counts || null });
        return;
      }

      if (method === 'POST' && path === '/owner/groups/authorize') {
        const body = await parseBody(request);
        if (!body.whatsappGroupId || typeof body.whatsappGroupId !== 'string') {
          sendJson(response, 422, { error: 'A group id is required.' });
          return;
        }
        const asBool = (value) => value === true || value === 'true' || value === '1';
        const result = await client.authorizeGroup(body.whatsappGroupId, {
          authorized: asBool(body.authorized),
          allowsPromotions: asBool(body.allowsPromotions),
        });
        sendJson(response, 200, result);
        return;
      }

      if (method === 'POST' && path === '/owner/requeue') {
        const body = await parseBody(request);
        if (!body.id || typeof body.id !== 'string') {
          sendJson(response, 422, { error: 'Submission id is required.' });
          return;
        }
        await client.requeue(body.id);
        sendJson(response, 200, { ok: true });
        return;
      }

      sendJson(response, 404, { error: 'Route not found.' });
    } catch (error) {
      logger.error({ method, path, error: errorMessage(error) }, 'owner console request failed');
      if (!response.headersSent) sendJson(response, 500, { error: 'The service could not complete that request.' });
    }
  });
}
