import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { errorMessage, HttpError } from '../utils/errors.js';

function signature(timestamp, method, path, body) {
  return createHmac('sha256', config.secret)
    .update(`${timestamp}.${method.toUpperCase()}.${path}.${body}`)
    .digest('hex');
}

export function verifySignature({ timestamp, received, method, path, body }) {
  const timestampMs = Number(timestamp);
  if (!timestamp || !Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > 5 * 60 * 1000) {
    return false;
  }
  const expected = Buffer.from(signature(timestamp, method, path, body), 'utf8');
  const actual = Buffer.from(received || '', 'utf8');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MainAppClient {
  async request(path, { method = 'GET', body, timeoutMs = 25_000, retries = 0 } = {}) {
    const rawBody = body === undefined ? '' : JSON.stringify(body);
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const timestamp = Date.now().toString();
        const response = await fetch(`${config.mainAppUrl}${path}`, {
          method,
          headers: {
            'content-type': 'application/json',
            'x-quickads-timestamp': timestamp,
            'x-quickads-signature': signature(timestamp, method, path, rawBody),
          },
          body: method === 'GET' || method === 'HEAD' ? undefined : rawBody,
          signal: AbortSignal.timeout(timeoutMs),
        });
        const text = await response.text();
        let data = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          data = { error: text };
        }
        if (!response.ok) {
          const message = data.error || `Main application returned ${response.status}.`;
          const error = new HttpError(response.status, message);
          if ([502, 503, 504, 429].includes(response.status) && attempt < retries) {
            lastError = error;
            await sleep(1000 * 2 ** attempt);
            continue;
          }
          throw error;
        }
        return data;
      } catch (error) {
        lastError = error;
        if (attempt >= retries) break;
        await sleep(1000 * 2 ** attempt);
      }
    }
    logger.error({ path, error: errorMessage(lastError) }, 'main application request failed');
    throw lastError instanceof Error ? lastError : new Error('Main application request failed.');
  }

  claimSubmission(workerId) {
    return this.request('/api/internal/submissions/claim', {
      method: 'POST',
      body: { workerId },
      retries: 1,
    });
  }

  heartbeat(submissionId, workerId) {
    return this.request(`/api/internal/submissions/${encodeURIComponent(submissionId)}/heartbeat`, {
      method: 'POST',
      body: { workerId },
      timeoutMs: 10_000,
    });
  }

  reportResult(submissionId, input) {
    return this.request(`/api/internal/submissions/${encodeURIComponent(submissionId)}/result`, {
      method: 'POST',
      body: input,
      retries: 4,
    });
  }

  queueStats() {
    return this.request('/api/internal/submissions/stats', { retries: 1, timeoutMs: 10_000 });
  }

  requeue(submissionId) {
    return this.request(`/api/internal/submissions/${encodeURIComponent(submissionId)}/requeue`, {
      method: 'POST',
      body: {},
      retries: 1,
    });
  }

  /** Records a destination immediately so retries cannot duplicate the send. */
  recordSent(submissionId, workerId, destination) {
    return this.request(`/api/internal/submissions/${encodeURIComponent(submissionId)}/sent`, {
      method: 'POST',
      body: { workerId, destination },
      timeoutMs: 10_000,
      retries: 1,
    });
  }

  listAudience(status = 'subscribed') {
    return this.request(`/api/internal/whatsapp/audience?status=${encodeURIComponent(status)}&limit=5000`, {
      retries: 1,
      timeoutMs: 15_000,
    });
  }

  audienceSummary() {
    return this.request('/api/internal/whatsapp/audience?count=1', { retries: 1, timeoutMs: 10_000 });
  }

  registerOptIn(input) {
    return this.request('/api/internal/whatsapp/audience/opt-in', {
      method: 'POST',
      body: input,
      timeoutMs: 10_000,
      retries: 1,
    });
  }

  optOut(phone) {
    return this.request('/api/internal/whatsapp/audience/opt-out', {
      method: 'POST',
      body: { phone, source: 'whatsapp_message' },
      timeoutMs: 10_000,
      retries: 1,
    });
  }

  markWelcome(phone) {
    return this.request('/api/internal/whatsapp/audience/welcome', {
      method: 'POST',
      body: { phone },
      timeoutMs: 10_000,
    });
  }

  listGroups(authorizedOnly = false) {
    return this.request(`/api/internal/whatsapp/groups${authorizedOnly ? '?authorized=1' : ''}`, {
      retries: 1,
      timeoutMs: 10_000,
    });
  }

  syncGroups(groups) {
    return this.request('/api/internal/whatsapp/groups/sync', {
      method: 'POST',
      body: { groups },
      timeoutMs: 20_000,
      retries: 1,
    });
  }

  authorizeGroup(whatsappGroupId, input) {
    return this.request('/api/internal/whatsapp/groups/authorize', {
      method: 'POST',
      body: { whatsappGroupId, ...input },
      timeoutMs: 10_000,
    });
  }

  reportReceipts(receipts) {
    return this.request('/api/internal/whatsapp/receipts', {
      method: 'POST',
      body: { receipts },
      timeoutMs: 10_000,
      retries: 2,
    });
  }
}
