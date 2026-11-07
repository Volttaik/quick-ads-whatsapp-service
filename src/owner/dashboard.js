const $ = (id) => document.getElementById(id);

const ROUTES = {
  overview: { title: 'Overview', render: renderOverview },
  connection: { title: 'WhatsApp Connection', render: renderConnection },
  groups: { title: 'Groups', render: renderGroups },
  recipients: { title: 'Recipients', render: renderRecipients },
  campaigns: { title: 'Campaigns', render: renderCampaigns },
  distribution: { title: 'Advertisement Distribution', render: renderDistribution },
  analytics: { title: 'Analytics', render: renderAnalytics },
  activity: { title: 'Activity Logs', render: renderActivity },
  settings: { title: 'Settings', render: renderSettings },
};

const state = {
  command: null,
  route: 'overview',
  loading: false,
  refreshError: '',
  groups: null,
  groupsLoading: false,
  groupsError: '',
  groupQuery: '',
  audience: null,
  audienceLoading: false,
  audienceError: '',
  participants: null,
  participantsLoading: false,
  participantsError: '',
  participantQuery: { q: '', view: 'all', group: '', page: 1, pageSize: 10 },
  participantSearchTimer: null,
  recipientTab: 'directory',
  detail: null,
  detailLoading: false,
  pairing: null,
  pairingPhone: '',
  pairingLoading: false,
  pairingError: '',
  pairingNotice: '',
  settingsSaving: false,
  activityFilter: 'all',
  activityQuery: '',
  toastTimer: null,
  lastRefresh: null,
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function icon(name, className = 'icon') {
  return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatNumber(value) {
  return new Intl.NumberFormat('en-NG').format(number(value));
}

function compact(value) {
  const parsed = number(value);
  if (Math.abs(parsed) < 10_000) return formatNumber(parsed);
  return new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 }).format(parsed);
}

function percent(part, whole) {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—';
}

function maskPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length < 6) return 'Hidden';
  return `+${digits.slice(0, 3)} ••• ••${digits.slice(-3)}`;
}

function formatDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleString('en-NG', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function formatShortDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
}

function formatTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function relative(value) {
  const at = Date.parse(value || '');
  if (!Number.isFinite(at)) return '—';
  const seconds = Math.max(0, (Date.now() - at) / 1000);
  if (seconds < 45) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86_400)}d ago`;
}

function durationSince(value) {
  const at = Date.parse(value || '');
  if (!Number.isFinite(at)) return '—';
  const minutes = Math.max(0, Math.floor((Date.now() - at) / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'WA';
  return parts.slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function badge(label, tone = 'neutral', extra = '') {
  return `<span class="badge tone-${tone} ${extra}">${esc(label)}</span>`;
}

function statusTone(status) {
  const value = String(status || '').toLowerCase();
  if (['connected', 'published', 'sent', 'delivered', 'read', 'approved', 'subscribed', 'joined', 'active', 'completed', 'synced', 'good'].includes(value)) return 'success';
  if (['pending', 'processing', 'connecting', 'qr', 'scheduled', 'deferred', 'paused', 'warning', 'generating'].includes(value)) return 'warning';
  if (['failed', 'error', 'rejected', 'unsubscribed', 'disconnected', 'cancelled', 'expired', 'left', 'invalid', 'removed'].includes(value)) return 'danger';
  if (['analysing', 'selecting', 'distributing', 'monitoring', 'info'].includes(value)) return 'info';
  return 'neutral';
}

function statusBadge(status, label = '') {
  return badge(label || status || 'unknown', statusTone(status));
}

function showToast(message, kind = '') {
  const toast = $('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = `toast show ${kind}`;
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    toast.className = 'toast';
  }, 4200);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: {
      'content-type': 'application/json',
      'x-owner-console': '1',
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      window.location.href = '/';
      throw new Error('Owner sign-in required.');
    }
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

function commandData() {
  return state.command || {};
}

function connectionData() {
  return commandData().connection || {};
}

function connectionMeta(connection = connectionData()) {
  const status = String(connection.status || 'unknown').toLowerCase();
  if (status === 'connected') return { key: 'connected', label: 'Connected', tone: 'success', dot: 'connected' };
  if (status === 'qr') return { key: 'qr', label: 'Awaiting QR scan', tone: 'warning', dot: 'idle' };
  if (status === 'connecting') {
    return connection.lastConnectedAt
      ? { key: 'reconnecting', label: 'Reconnecting', tone: 'warning', dot: 'idle' }
      : { key: 'initializing', label: 'Initializing', tone: 'warning', dot: 'idle' };
  }
  if (status === 'error') return { key: 'failed', label: 'Connection failed', tone: 'danger', dot: 'error' };
  if (status === 'disconnected') {
    return connection.lastError
      ? { key: 'failed', label: 'Connection failed', tone: 'danger', dot: 'error' }
      : { key: 'disconnected', label: 'Disconnected', tone: 'neutral', dot: 'error' };
  }
  return { key: 'unknown', label: 'Checking connection', tone: 'neutral', dot: 'idle' };
}

function effectiveConnectionMeta() {
  if (state.pairingLoading) return { key: 'generating', label: 'Generating code', tone: 'warning', dot: 'idle' };
  if (state.pairing && !pairingExpired()) return { key: 'awaiting_pairing', label: 'Awaiting pairing', tone: 'warning', dot: 'idle' };
  if (state.pairing && pairingExpired()) return { key: 'expired', label: 'Pairing code expired', tone: 'danger', dot: 'error' };
  return connectionMeta();
}

function pairingExpired() {
  if (!state.pairing?.expiresAt) return false;
  const at = Date.parse(state.pairing.expiresAt);
  return Number.isFinite(at) && at <= Date.now();
}

function pairingCountdown() {
  if (!state.pairing?.expiresAt) return '';
  const ms = Date.parse(state.pairing.expiresAt) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return 'Code expired. Request a new code.';
  const seconds = Math.floor(ms / 1000);
  return `Expires in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function pairingCodeDisplay(code) {
  const clean = String(code || '');
  if (clean.length <= 4) return esc(clean);
  return esc(`${clean.slice(0, 4)} ${clean.slice(4)}`);
}

function applyChrome() {
  const connection = connectionData();
  const meta = effectiveConnectionMeta();
  const linked = Boolean(connection.phoneNumber);
  const label = linked ? maskPhone(connection.phoneNumber) : connection.registered ? 'Session registered' : 'WhatsApp status';

  for (const id of ['side-status-dot', 'header-status-dot']) {
    const node = $(id);
    if (node) node.className = `status-dot ${meta.dot}`;
  }
  if ($('side-status-label')) $('side-status-label').textContent = meta.label;
  if ($('side-phone')) $('side-phone').textContent = label;
  if ($('header-status-text')) $('header-status-text').textContent = meta.label;
  if ($('last-updated')) $('last-updated').textContent = state.lastRefresh ? `Synced ${formatTime(state.lastRefresh)}` : 'Waiting for first sync';

  const pending = number(commandData().intelligence?.counts?.approvalPending);
  const navCount = $('nav-recipients-count');
  if (navCount) {
    navCount.textContent = compact(pending);
    navCount.hidden = pending === 0;
  }

  const alerts = $('alerts-button');
  if (alerts) {
    const hasAlert = Boolean(connection.lastError) || pending > 0 || meta.tone === 'danger';
    alerts.style.color = hasAlert ? 'var(--brand)' : '';
  }
}

async function refresh({ render = true } = {}) {
  if (state.loading || document.visibilityState === 'hidden') return;
  state.loading = true;
  try {
    const data = await request('/owner/command');
    state.command = data;
    state.refreshError = '';
    state.lastRefresh = new Date();
    adoptPairingSnapshot(data.connection || {});
    applyChrome();
    if (render) {
      if (state.route === 'connection') updateConnectionPage();
      else if (!isFormFocused()) renderRoute();
    }
  } catch (error) {
    state.refreshError = error.message;
    if (!state.command) {
      if ($('page')) renderFatal(error.message);
    } else {
      showToast(error.message, 'error');
    }
  } finally {
    state.loading = false;
  }
}

function adoptPairingSnapshot(connection) {
  if (connection.status === 'connected') {
    if (state.pairing) {
      state.pairing = null;
      state.pairingLoading = false;
      state.pairingNotice = 'WhatsApp is connected. The linked device is ready.';
      showToast('WhatsApp connected successfully.', 'success');
      if (state.route === 'connection') renderRoute();
    }
    return;
  }
  if ((connection.status === 'disconnected' || connection.status === 'error') && state.pairing) {
    state.pairing = null;
    state.pairingLoading = false;
    state.pairingNotice = '';
    showToast('The pairing attempt was interrupted. Request a new code.', 'error');
    if (state.route === 'connection') renderRoute();
    return;
  }
  if (
    connection.pairingCode &&
    connection.pairingExpiresAt &&
    Date.parse(connection.pairingExpiresAt) > Date.now() &&
    !state.pairing
  ) {
    state.pairing = {
      code: connection.pairingCode,
      phone: connection.pairingPhone || '',
      expiresAt: connection.pairingExpiresAt,
    };
    state.pairingNotice = 'A pairing code is active. Enter it in WhatsApp before it expires.';
  }
}

function isFormFocused() {
  const active = document.activeElement;
  if (!active) return false;
  return Boolean(active.closest('input, select, textarea, form'));
}

function routeFromHash() {
  const raw = String(window.location.hash || '').replace(/^#\/?/, '').split('?')[0];
  return ROUTES[raw] ? raw : 'overview';
}

function setRouteChrome() {
  const route = ROUTES[state.route] || ROUTES.overview;
  if ($('page-title')) $('page-title').textContent = route.title;
  document.title = `${route.title} · Quick Ads WhatsApp`;
  for (const link of document.querySelectorAll('[data-route]')) {
    const active = link.dataset.route === state.route;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function renderRoute({ scroll = false } = {}) {
  setRouteChrome();
  const route = ROUTES[state.route] || ROUTES.overview;
  const page = $('page');
  if (!page) return;
  if (!state.command && state.refreshError) {
    renderFatal(state.refreshError);
    return;
  }
  page.innerHTML = route.render();
  page.dataset.route = state.route;
  if (scroll) page.scrollIntoView({ block: 'start' });
  updatePairingCountdown();
}

async function handleRoute() {
  const next = routeFromHash();
  const changed = next !== state.route;
  state.route = next;
  resetMenus();
  closeDrawer();
  state.detail = null;
  state.pairingError = '';
  setRouteChrome();

  if (!state.command) {
    if (!state.loading) await refresh({ render: false });
  }

  if (state.route === 'groups' && !state.groups) {
    if ($('page')) pageSkeleton();
    await loadGroups(true);
  }

  if (state.route === 'recipients') {
    if (!state.participants) {
      if ($('page')) pageSkeleton();
      await loadParticipants({ silent: true });
    }
    if (!state.audience) await loadAudience({ silent: true });
  }

  renderRoute({ scroll: changed });
}

function pageSkeleton() {
  const page = $('page');
  if (!page) return;
  page.innerHTML = `
    <div class="skeleton skeleton-line" style="width:160px"></div>
    <div class="skeleton skeleton-line" style="width:300px;height:24px"></div>
    <div class="skeleton skeleton-line" style="width:430px"></div>
    <div class="stat-grid" style="margin-top:22px">
      <div class="skeleton skeleton-stat"></div><div class="skeleton skeleton-stat"></div>
      <div class="skeleton skeleton-stat"></div><div class="skeleton skeleton-stat"></div>
    </div>
    <div class="skeleton skeleton-table" style="margin-top:16px"></div>`;
}

function renderFatal(message) {
  const page = $('page');
  if (!page) return;
  page.innerHTML = `
    ${pageHead('Error', 'Could not load the console', 'The owner console could not read the service state.', `<button class="btn" type="button" data-action="refresh">${icon('refresh', 'icon icon-sm')}Try again</button>`)}
    <div class="card"><div class="empty">
      <span class="empty-icon">${icon('alert', 'icon icon-lg')}</span>
      <b>The service did not respond</b>
      <p>${esc(message || 'Check the Railway deployment and try again.')}</p>
      <button class="btn btn-primary" type="button" data-action="refresh">Reload console</button>
    </div></div>`;
}

function pageHead(eyebrow, title, subtitle, actions = '') {
  return `<div class="page-head">
    <div>
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h1>${esc(title)}</h1>
      <p>${esc(subtitle)}</p>
    </div>
    ${actions ? `<div class="page-actions">${actions}</div>` : ''}
  </div>`;
}

function statCard(label, value, hint, iconName) {
  return `<div class="stat">
    <div class="stat-top"><span class="stat-label">${esc(label)}</span><span class="stat-icon">${icon(iconName, 'icon icon-sm')}</span></div>
    <div class="stat-value">${esc(value)}</div>
    <div class="stat-hint">${esc(hint)}</div>
  </div>`;
}

function emptyState(iconName, title, text, action = '') {
  return `<div class="empty">
    <span class="empty-icon">${icon(iconName, 'icon icon-lg')}</span>
    <b>${esc(title)}</b>
    <p>${esc(text)}</p>
    ${action}
  </div>`;
}

function connectionBanner() {
  const connection = connectionData();
  const meta = effectiveConnectionMeta();
  const phone = connection.phoneNumber ? maskPhone(connection.phoneNumber) : 'No WhatsApp account linked';
  const last = connection.lastConnectedAt ? relative(connection.lastConnectedAt) : 'Never connected';
  const session = connection.registered ? 'Registered' : 'Not registered';
  return `<div class="card">
    <div class="connection-card">
      <div class="connection-identity">
        <span class="connection-icon">${icon('whatsapp', 'icon icon-lg')}</span>
        <div>
          <div class="inline"><h2>WhatsApp</h2>${badge(meta.label, meta.tone)}</div>
          <p>${esc(phone)}</p>
          <div class="connection-meta">
            <div>Last connected<b>${esc(last)}</b></div>
            <div>Session<b>${esc(session)}</b></div>
            <div>Last sync<b>${state.lastRefresh ? formatTime(state.lastRefresh) : '—'}</b></div>
          </div>
        </div>
      </div>
      <div class="connection-actions">
        <a class="btn" href="#/connection">${icon('settings', 'icon icon-sm')}Manage connection</a>
        ${meta.key === 'connected' ? '' : `<a class="btn btn-primary" href="#/connection">${icon('link', 'icon icon-sm')}Connect WhatsApp</a>`}
      </div>
    </div>
    ${connection.lastError ? `<div style="padding:0 22px 18px"><div class="alert alert-danger">${icon('alert', 'icon icon-sm')}<span>${esc(connection.lastError)}</span></div></div>` : ''}
  </div>`;
}

function renderOverview() {
  const intel = commandData().intelligence || {};
  const counts = intel.counts || {};
  const deliveries = intel.deliveries || {};
  const campaigns = intel.campaigns || {};
  const groups = intel.groups || {};
  const queue = commandData().queue?.counts || {};
  const queuePending = number(queue.pending) + number(queue.processing);
  const engine = commandData().engine || {};
  const activity = activityItems().slice(0, 7);

  return `
    ${pageHead('Workspace', 'Overview', 'The operational picture of your WhatsApp advertising network.', `
      <button class="btn" type="button" data-action="refresh">${icon('refresh', 'icon icon-sm')}Refresh</button>
      <a class="btn btn-primary" href="#/distribution">${icon('send', 'icon icon-sm')}View distribution</a>`)}
    ${connectionBanner()}

    <section class="stat-grid" style="margin-top:16px">
      ${statCard('Active campaigns', compact(campaigns.active), `${formatNumber(campaigns.total)} paid campaigns total`, 'megaphone')}
      ${statCard('Registered recipients', compact(counts.totalRecipients), `${formatNumber(counts.subscribed)} opted in`, 'contact')}
      ${statCard('Messageable now', compact(counts.eligible), 'Passes consent and frequency gates', 'check-circle')}
      ${statCard('Active groups', compact(groups.active), `${formatNumber(groups.authorized)} authorised for ads`, 'users')}
      ${statCard('Messages sent', compact(deliveries.individualSent), `${formatNumber(deliveries.individualToday)} today`, 'send')}
      ${statCard('Delivered', compact(deliveries.delivered), `${formatNumber(deliveries.read)} read receipts`, 'check')}
      ${statCard('Failed messages', compact(deliveries.failed), queuePending ? `${formatNumber(queuePending)} queue items pending` : 'No queue backlog', 'alert')}
      ${statCard('Approval queue', compact(counts.approvalPending), 'Recipients waiting for review', 'clock')}
    </section>

    <div class="panel-grid wide" style="margin-top:16px">
      <section class="card">
        <div class="card-head">
          <div><h2>Delivery activity</h2><p>Recipient sends and confirmed deliveries over the last 14 days.</p></div>
          ${badge('Last 14 days', 'neutral', 'no-dot')}
        </div>
        ${renderDailyChart(intel)}
      </section>
      <section class="card">
        <div class="card-head">
          <div><h2>Recent activity</h2><p>Latest verified service events.</p></div>
          <a class="link" href="#/activity">View all</a>
        </div>
        <div class="feed" style="margin-top:8px">
          ${activity.length ? activity.map(feedItem).join('') : emptyState('activity', 'No activity yet', 'Service events will appear here as campaigns run.')}
        </div>
      </section>
    </div>

    <div class="panel-grid" style="margin-top:16px">
      <section class="card">
        <div class="card-head"><div><h2>Current campaign</h2><p>Work currently owned by the distribution engine.</p></div></div>
        <div class="card-body">${currentCampaignBody(engine)}</div>
      </section>
      <section class="card">
        <div class="card-head"><div><h2>Operational health</h2><p>Live safeguards and queue state.</p></div></div>
        <div class="health-list" style="margin-top:8px">
          ${healthRow('WhatsApp link', connectionMeta().label, connectionMeta().tone === 'success' ? 'good' : connectionMeta().tone === 'danger' ? 'bad' : 'warn')}
          ${healthRow('Messageable recipients', `${formatNumber(counts.eligible)} available`, counts.eligible ? 'good' : 'warn')}
          ${healthRow('Approval queue', `${formatNumber(counts.approvalPending)} pending`, number(counts.approvalPending) ? 'warn' : 'good')}
          ${healthRow('Submission queue', `${formatNumber(queuePending)} pending`, queuePending ? 'warn' : 'good')}
          ${healthRow('Delivery rate', percent(deliveries.delivered, deliveries.individualSent), deliveries.individualSent ? 'good' : '')}
          ${healthRow('Failure rate', percent(deliveries.failed, number(deliveries.individualSent) + number(deliveries.failed)), number(deliveries.failed) ? 'warn' : 'good')}
          ${healthRow('Engine phase', engine.label || 'Monitoring', engine.phase === 'error' ? 'bad' : 'good')}
        </div>
      </section>
    </div>

    <section class="card" style="margin-top:16px">
      <div class="card-head">
        <div><h2>Package performance</h2><p>Actual reach and delivery by purchased package.</p></div>
        <a class="link" href="#/campaigns">View campaigns</a>
      </div>
      ${renderPackages(intel)}
    </section>`;
}

function currentCampaignBody(engine) {
  const campaign = engine.campaign;
  if (!campaign) {
    return emptyState('megaphone', 'No campaign in progress', 'The engine is monitoring paid campaigns for the next eligible window.');
  }
  const reached = number(campaign.uniqueReached);
  const target = number(campaign.targetReach);
  const ratio = target > 0 ? Math.min(100, Math.round((reached / target) * 100)) : 0;
  return `
    <div class="inline" style="justify-content:space-between;align-items:flex-start">
      <div><div class="cell-main" style="font-size:14px">${esc(campaign.title || 'Untitled campaign')}</div><div class="cell-sub">${esc(campaign.packageName || 'Campaign')}${campaign.category ? ` · ${esc(campaign.category)}` : ''}</div></div>
      ${statusBadge(engine.phase, engine.label)}
    </div>
    <div class="progress-row" style="margin-top:16px">
      <div class="progress"><span style="width:${ratio}%"></span></div>
      <span class="progress-label">${formatNumber(reached)} / ${formatNumber(target)}</span>
    </div>
    <div class="package-meta" style="margin-top:10px">
      <span>Starts <b>${esc(campaign.startsAt ? formatDate(campaign.startsAt) : '—')}</b></span>
      <span>Ends <b>${esc(campaign.endsAt ? formatDate(campaign.endsAt) : '—')}</b></span>
      <span>Duration <b>${campaign.durationDays ? `${formatNumber(campaign.durationDays)} days` : '—'}</b></span>
    </div>
    <div class="alert alert-info" style="margin-top:14px">${icon('info', 'icon icon-sm')}<span>${esc(engine.message || 'The engine is working through the next controlled batch.')}</span></div>`;
}

function healthRow(label, value, tone = '') {
  return `<div class="health-row"><span>${esc(label)}</span><b class="${esc(tone)}">${esc(value)}</b></div>`;
}

function dailySeries(intel) {
  const rows = Array.isArray(intel?.daily) ? intel.daily : [];
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const days = [];
  const now = new Date();
  for (let offset = 13; offset >= 0; offset -= 1) {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
    const key = day.toISOString().slice(0, 10);
    const row = byDay.get(key) || {};
    days.push({
      key,
      day,
      sent: number(row.sent),
      delivered: number(row.delivered),
      clicks: number(row.clicks),
    });
  }
  return days;
}

function renderDailyChart(intel) {
  const days = dailySeries(intel);
  if (!days.some((day) => day.sent || day.delivered || day.clicks)) {
    return `<div class="empty">${icon('chart', 'icon icon-lg')}<b>No distribution recorded yet</b><p>Recipient sends, deliveries and clicks will appear after the first campaign batch.</p></div>`;
  }
  const max = Math.max(1, ...days.map((day) => day.sent));
  const bars = days
    .map(
      (day) => `<div class="chart-day" title="${esc(day.key)}: ${day.sent} sent, ${day.delivered} delivered, ${day.clicks} clicks">
        <div class="chart-bars">
          <span class="chart-bar" style="height:${day.sent ? Math.max(2, Math.round((day.sent / max) * 100)) : 1}%"></span>
          <span class="chart-bar delivered" style="height:${day.delivered ? Math.max(2, Math.round((day.delivered / max) * 100)) : 1}%"></span>
        </div>
      </div>`,
    )
    .join('');
  const labels = days
    .map((day) => `<span>${esc(day.day.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' }))}</span>`)
    .join('');
  return `<div class="chart-wrap">
    <div class="chart" role="img" aria-label="Recipient messages sent and delivered over the last 14 days">${bars}</div>
    <div class="chart-labels">${labels}</div>
    <div class="chart-legend"><span><i></i>Sent</span><span><i class="delivered"></i>Delivered</span><span><i class="clicks"></i>${formatNumber(days.reduce((total, day) => total + day.clicks, 0))} tracked clicks</span></div>
  </div>`;
}

function renderPackages(intel) {
  const packages = intel?.campaigns?.packages || [];
  if (!packages.length) {
    return emptyState('megaphone', 'No paid campaigns yet', 'Package performance appears after the first verified campaign payment.');
  }
  return `<div class="package-list">${packages
    .map((item) => {
      const ratio = number(item.target) > 0 ? Math.min(100, Math.round((number(item.reached) / number(item.target)) * 100)) : 0;
      return `<div class="package-row">
        <div class="package-top"><b>${esc(item.name)}</b><span>${formatNumber(item.active)} active · ${formatNumber(item.campaigns)} total</span></div>
        <div class="progress-row" style="margin-top:9px"><div class="progress"><span style="width:${ratio}%"></span></div><span class="progress-label">${formatNumber(item.reached)} / ${formatNumber(item.target)}</span></div>
        <div class="package-meta"><span>Sent <b>${formatNumber(item.sent)}</b></span><span>Delivered <b>${formatNumber(item.delivered)}</b></span><span>Read <b>${formatNumber(item.read)}</b></span><span>Completed <b>${formatNumber(item.completed)}</b></span></div>
      </div>`;
    })
    .join('')}</div>`;
}

function renderConnection() {
  const connection = connectionData();
  const meta = effectiveConnectionMeta();
  return `
    ${pageHead('Workspace', 'WhatsApp Connection', 'Connect the centrally operated account and monitor the live session.', `
      <button class="btn" type="button" data-action="refresh">${icon('refresh', 'icon icon-sm')}Refresh status</button>`)}
    <div id="connection-summary">${connectionSummaryMarkup(connection, meta)}</div>
    <div class="pairing-grid">
      <section class="card pairing-card" id="pairing-panel">
        ${pairingPanelMarkup(connection, meta)}
      </section>
      <section class="card pairing-card" id="qr-panel">
        ${qrPanelMarkup(connection, meta)}
      </section>
    </div>
    <section class="card" style="margin-top:16px">
      <div class="card-head"><div><h2>Session details</h2><p>What the service currently knows about this linked device.</p></div>${statusBadge(meta.key === 'awaiting_pairing' ? 'connecting' : meta.key === 'expired' ? 'expired' : connection.status, meta.label)}</div>
      <div class="kv-list" style="margin-top:10px">
        ${kvRow('Linked account', connection.phoneNumber ? maskPhone(connection.phoneNumber) : 'Not linked')}
        ${kvRow('Connection state', meta.label)}
        ${kvRow('Session registration', connection.registered ? 'Registered device' : 'No registered device')}
        ${kvRow('Last connected', connection.lastConnectedAt ? `${formatDate(connection.lastConnectedAt)} (${relative(connection.lastConnectedAt)})` : 'Never')}
        ${kvRow('Session health', connection.lastError ? 'Needs attention' : connection.status === 'connected' ? 'Healthy' : 'Waiting for link')}
      </div>
      ${connection.lastError ? `<div style="padding:14px 20px 18px"><div class="alert alert-danger">${icon('alert', 'icon icon-sm')}<span>${esc(connection.lastError)}</span></div></div>` : ''}
    </section>`;
}

function connectionSummaryMarkup(connection, meta) {
  const phone = connection.phoneNumber ? maskPhone(connection.phoneNumber) : 'No WhatsApp account linked';
  const connectedFor = connection.lastConnectedAt && connection.status === 'connected' ? durationSince(connection.lastConnectedAt) : '';
  return `<div class="card">
    <div class="connection-card">
      <div class="connection-identity">
        <span class="connection-icon">${icon('whatsapp', 'icon icon-lg')}</span>
        <div>
          <div class="inline"><h2>${esc(meta.label)}</h2>${badge(meta.tone === 'success' ? 'Live' : meta.tone === 'danger' ? 'Attention' : 'In progress', meta.tone)}</div>
          <p>${esc(phone)}</p>
          <div class="status-line"><span class="status-dot ${meta.dot}"></span><span>${esc(connection.status === 'connected' ? 'The distribution engine can send messages.' : 'The owner console is waiting for a verified connection.')}</span></div>
          <div class="connection-meta">
            <div>Connected for<b>${esc(connectedFor || '—')}</b></div>
            <div>Last connected<b>${esc(connection.lastConnectedAt ? relative(connection.lastConnectedAt) : 'Never')}</b></div>
            <div>Session<b>${connection.registered ? 'Registered' : 'Unregistered'}</b></div>
          </div>
        </div>
      </div>
      <div class="connection-actions">
        <button class="btn" type="button" data-action="restart">${icon('refresh', 'icon icon-sm')}Reconnect</button>
        <button class="btn btn-danger" type="button" data-action="reset-session">${icon('trash', 'icon icon-sm')}Reset session</button>
      </div>
    </div>
    ${state.pairingNotice ? `<div style="padding:0 22px 18px"><div class="alert ${state.pairing && pairingExpired() ? 'alert-danger' : 'alert-info'}">${icon(state.pairing && pairingExpired() ? 'alert' : 'info', 'icon icon-sm')}<span>${esc(state.pairing && pairingExpired() ? 'The pairing code expired before the phone completed linking. Request a new code to continue.' : state.pairingNotice)}</span></div></div>` : ''}
  </div>`;
}

function pairingPanelMarkup(connection, meta) {
  if (connection.status === 'connected') {
    return `<h3>Pairing is closed</h3>
      <p>This account is already linked. To connect a different phone, reset the session first, then request a new pairing code.</p>
      <div class="alert alert-success">${icon('check-circle', 'icon icon-sm')}<span>The service confirms this WhatsApp account is connected.</span></div>
      <div class="code-actions" style="justify-content:flex-start"><button class="btn btn-danger" type="button" data-action="reset-session">${icon('trash', 'icon icon-sm')}Reset session</button></div>`;
  }

  const activePairing = state.pairing && !pairingExpired();
  const codeBlock = state.pairing
    ? `<div class="code-box">
        <div class="code-label">Your pairing code</div>
        <div class="pair-code" id="pairing-code">${pairingCodeDisplay(state.pairing.code)}</div>
        <div class="code-expiry ${pairingExpired() ? 'expired' : ''}" id="pairing-countdown">${esc(pairingCountdown())}</div>
        <div class="code-actions">
          ${!pairingExpired() ? `<button class="btn" type="button" data-action="copy-pairing">${icon('copy', 'icon icon-sm')}Copy code</button>` : ''}
          <button class="btn btn-primary" type="button" data-action="new-pairing">${icon('refresh', 'icon icon-sm')}Request another code</button>
        </div>
      </div>`
    : '';

  return `
    <h3>Pair with a phone number</h3>
    <p>Request a one-time code and enter it in WhatsApp on the phone that will run the Quick Ads account.</p>
    ${state.pairingError ? `<div class="alert alert-danger" style="margin-bottom:12px">${icon('alert', 'icon icon-sm')}<span>${esc(state.pairingError)}</span></div>` : ''}
    ${codeBlock}
    ${state.pairing ? `<div class="instructions"><strong>How to pair</strong>
      <ol>
        <li>Open WhatsApp on ${esc(state.pairing.phone ? maskPhone(state.pairing.phone) : 'the selected phone')}.</li>
        <li>Go to <b>Settings → Linked devices → Link a device</b>.</li>
        <li>Choose <b>Link with phone number instead</b>.</li>
        <li>Enter the code above. Keep this page open until the connection is confirmed.</li>
      </ol>
    </div>` : `<form id="pair-form" class="pair-form">
      <div class="field"><label for="pair-phone">WhatsApp number</label><input class="input" id="pair-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+234 800 000 0000" value="${esc(state.pairingPhone)}" required><span class="help">International format, including the country code.</span></div>
      <button class="btn btn-primary" id="pair-submit" type="submit" ${state.pairingLoading ? 'disabled' : ''}>${state.pairingLoading ? '<span class="spinner"></span>Generating…' : `${icon('link', 'icon icon-sm')}Request code`}</button>
    </form>`}
    ${state.pairingLoading ? `<div class="alert alert-info" style="margin-top:12px"><span class="spinner"></span><span>Requesting a pairing code from WhatsApp. This can take a few seconds.</span></div>` : ''}`;
}

function qrPanelMarkup(connection, meta) {
  if (connection.status === 'connected') {
    return `<h3>QR pairing</h3><p>A linked session is already active. QR pairing becomes available after the session is reset.</p>
      <div class="qr-frame"><div class="qr-placeholder">${icon('check-circle', 'icon icon-lg')}<span>Session linked</span></div></div>`;
  }
  if (connection.qrDataUrl) {
    return `<h3>Scan a QR code</h3><p>Use WhatsApp's linked-device camera instead of a pairing code.</p>
      <div class="qr-frame"><img src="${esc(connection.qrDataUrl)}" alt="WhatsApp linking QR code"></div>
      <div class="instructions"><ol><li>Open WhatsApp → <b>Linked devices</b>.</li><li>Tap <b>Link a device</b>.</li><li>Scan this QR code before it refreshes.</li></ol></div>`;
  }
  return `<h3>Scan a QR code</h3><p>Alternative to the pairing code. A QR is generated when the service starts a fresh link.</p>
    <div class="qr-frame"><div class="qr-placeholder">${icon('qr', 'icon icon-lg')}<span>${meta.key === 'awaiting_pairing' ? 'Finish the pairing code first.' : 'No QR code right now.'}</span></div></div>
    <div class="code-actions"><button class="btn" type="button" data-action="generate-qr">${icon('refresh', 'icon icon-sm')}Generate QR</button></div>`;
}

function kvRow(label, value) {
  return `<div class="kv-row"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
}

function updateConnectionPage() {
  if (state.route !== 'connection') return;
  const connection = connectionData();
  const meta = effectiveConnectionMeta();
  const summary = $('connection-summary');
  if (summary) summary.innerHTML = connectionSummaryMarkup(connection, meta);
  const panel = $('pairing-panel');
  if (panel && !panel.contains(document.activeElement)) panel.innerHTML = pairingPanelMarkup(connection, meta);
  const qrPanel = $('qr-panel');
  if (qrPanel) qrPanel.innerHTML = qrPanelMarkup(connection, meta);
  updatePairingCountdown();
  applyChrome();
}

function updatePairingCountdown() {
  const node = $('pairing-countdown');
  if (!node || !state.pairing) return;
  const expired = pairingExpired();
  node.textContent = pairingCountdown();
  node.classList.toggle('expired', expired);
  const copy = document.querySelector('[data-action="copy-pairing"]');
  if (copy && expired) copy.remove();
}

async function requestPairingCode(phoneNumber) {
  if (state.pairingLoading) return;
  const phone = String(phoneNumber || '').trim();
  if (!phone) {
    state.pairingError = 'Enter the WhatsApp number in international format.';
    if (state.route === 'connection') renderRoute();
    return;
  }
  state.pairingLoading = true;
  state.pairingError = '';
  state.pairingNotice = '';
  if (state.route === 'connection') {
    const panel = $('pairing-panel');
    if (panel) panel.innerHTML = pairingPanelMarkup(connectionData(), effectiveConnectionMeta());
  }
  try {
    const data = await request('/owner/pairing', { method: 'POST', body: JSON.stringify({ phoneNumber: phone }) });
    const connection = data.connection || {};
    if (!connection.pairingCode) {
      throw new Error('The service did not return a pairing code. Try again, or use QR pairing.');
    }
    state.pairing = {
      code: connection.pairingCode,
      phone: connection.pairingPhone || phone.replace(/\D/g, ''),
      expiresAt: connection.pairingExpiresAt || new Date(Date.now() + 60_000).toISOString(),
    };
    state.pairingPhone = state.pairing.phone;
    state.pairingNotice = 'Enter this code in WhatsApp. The console will confirm the connection automatically.';
    applyChrome();
    showToast('Pairing code generated. Enter it in WhatsApp.', 'success');
    await refresh({ render: false });
  } catch (error) {
    state.pairingError = error.message;
    showToast(error.message, 'error');
  } finally {
    state.pairingLoading = false;
    if (state.route === 'connection') renderRoute();
  }
}

async function copyPairingCode() {
  if (!state.pairing?.code) return;
  const value = state.pairing.code;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const area = document.createElement('textarea');
    area.value = value;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  showToast('Pairing code copied.', 'success');
}

async function loadGroups(silent = false) {
  if (state.groupsLoading) return;
  state.groupsLoading = true;
  state.groupsError = '';
  if (!silent && state.route === 'groups') renderRoute();
  try {
    state.groups = await request('/owner/groups');
  } catch (error) {
    state.groupsError = error.message;
    if (!silent) showToast(error.message, 'error');
  } finally {
    state.groupsLoading = false;
    if (state.route === 'groups') renderRoute();
  }
}

function filteredGroups() {
  const groups = state.groups?.groups || [];
  const query = state.groupQuery.trim().toLowerCase();
  if (!query) return groups;
  return groups.filter((group) => `${group.name || ''} ${group.whatsappGroupId || ''}`.toLowerCase().includes(query));
}

function renderGroups() {
  const groups = state.groups?.groups || [];
  const visible = filteredGroups();
  const authorized = groups.filter((group) => group.authorized).length;
  const joined = groups.filter((group) => group.status === 'joined').length;
  const promotions = groups.filter((group) => group.allowsPromotions).length;
  const members = groups.reduce((total, group) => total + number(group.memberCount), 0);

  return `
    ${pageHead('Workspace', 'Groups', 'Review discovered WhatsApp groups and control where advertisements may be published.', `
      <button class="btn" type="button" data-action="refresh-groups">${icon('refresh', 'icon icon-sm')}Refresh directory</button>`)}
    <section class="stat-grid">
      ${statCard('Discovered groups', compact(groups.length), `${formatNumber(joined)} currently joined`, 'users')}
      ${statCard('Authorised for ads', compact(authorized), 'Owner-approved groups', 'check-circle')}
      ${statCard('Promotions allowed', compact(promotions), 'Publishing permissions confirmed', 'megaphone')}
      ${statCard('Group members', compact(members), 'Reported member count', 'contact')}
    </section>
    <section class="card" style="margin-top:16px">
      <div class="card-head"><div><h2>Group directory</h2><p>Groups become available after the WhatsApp connection syncs.</p></div>${badge(`${formatNumber(visible.length)} shown`, 'neutral', 'no-dot')}</div>
      <div class="toolbar">
        <div class="search-field">${icon('search', 'icon icon-sm')}<input class="input" id="group-search" type="search" placeholder="Search groups" value="${esc(state.groupQuery)}" aria-label="Search groups"></div>
        <button class="btn btn-sm" type="button" data-action="refresh-groups">${icon('refresh', 'icon icon-sm')}Refresh</button>
      </div>
      <div id="group-results">${groupResultsMarkup(visible)}</div>
    </section>`;
}

function groupResultsMarkup(groups) {
  if (state.groupsError) {
    return emptyState('alert', 'Could not load groups', state.groupsError, `<button class="btn" type="button" data-action="refresh-groups">Try again</button>`);
  }
  if (state.groupsLoading && !state.groups) {
    return `<div style="padding:20px"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div></div>`;
  }
  if (!groups.length) {
    return emptyState('users', state.groupQuery ? 'No matching groups' : 'No groups discovered yet', state.groupQuery ? 'Try a different search term.' : 'Groups the Quick Ads account belongs to will appear after the next sync.');
  }
  return `<div class="table-wrap"><table>
    <thead><tr><th>Group</th><th>Status</th><th class="num">Members</th><th>Last synchronised</th><th>Publishing</th><th>Action</th></tr></thead>
    <tbody>${groups
      .map((group) => {
        const gid = group.whatsappGroupId || group.id || '';
        const permissions = group.allowsPromotions ? 'Promotions allowed' : 'Promotions off';
        return `<tr>
          <td><div class="cell-main">${esc(group.name || 'Unnamed group')}</div><div class="cell-sub cell-id">${esc(String(gid).slice(0, 28))}${String(gid).length > 28 ? '…' : ''}</div></td>
          <td>${statusBadge(group.status, group.status === 'joined' ? 'Joined' : group.status)}${group.syncStatus === 'error' ? `<div class="cell-sub" style="color:var(--red)">Sync error</div>` : ''}</td>
          <td class="num">${formatNumber(group.memberCount)}</td>
          <td>${esc(group.lastSyncedAt ? relative(group.lastSyncedAt) : 'Not synced')}</td>
          <td>${badge(permissions, group.allowsPromotions ? 'success' : 'neutral')}${group.authorized ? '<div class="cell-sub">Authorised</div>' : ''}</td>
          <td><button class="btn btn-sm ${group.authorized ? 'btn-danger' : 'btn-primary'}" type="button" data-action="toggle-group" data-group-id="${esc(gid)}" data-authorized="${group.authorized ? 'false' : 'true'}">${group.authorized ? 'Disable ads' : 'Authorise ads'}</button></td>
        </tr>`;
      })
      .join('')}</tbody>
  </table></div>`;
}

async function loadAudience({ silent = false } = {}) {
  if (state.audienceLoading) return;
  state.audienceLoading = true;
  state.audienceError = '';
  try {
    state.audience = await request('/owner/audience');
  } catch (error) {
    state.audienceError = error.message;
    if (!silent) showToast(error.message, 'error');
  } finally {
    state.audienceLoading = false;
    if (state.route === 'recipients' && !silent) renderRoute();
  }
}

async function loadParticipants({ silent = false } = {}) {
  if (state.participantsLoading) return;
  state.participantsLoading = true;
  state.participantsError = '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(state.participantQuery)) {
    if (value !== '' && value !== null && value !== undefined) params.set(key, String(value));
  }
  try {
    state.participants = await request(`/owner/participants?${params.toString()}`);
  } catch (error) {
    state.participantsError = error.message;
    if (!silent) showToast(error.message, 'error');
  } finally {
    state.participantsLoading = false;
    if (state.route === 'recipients') {
      if (silent) renderRoute();
      else {
        renderParticipantResults();
        updateRecipientStats();
      }
    }
  }
}

function renderRecipients() {
  const counts = state.participants?.counts || {};
  const audienceCounts = state.audience?.counts || {};
  const pending = number(audienceCounts.approvalPending);
  const tab = state.recipientTab;
  return `
    ${pageHead('Workspace', 'Recipients', 'Search the consent-aware recipient directory and review pending opt-ins.', `
      <button class="btn" type="button" data-action="refresh-recipients">${icon('refresh', 'icon icon-sm')}Refresh</button>`)}
    <section class="stat-grid" id="recipient-stats">
      ${statCard('Directory total', compact(counts.total), `${formatNumber(counts.active)} active identities`, 'contact')}
      ${statCard('Messageable now', compact(counts.eligible), 'Private ads allowed', 'check-circle')}
      ${statCard('In multiple groups', compact(counts.multiGroup), `${formatNumber(counts.activeMemberships)} active memberships`, 'users')}
      ${statCard('Unsubscribed', compact(counts.unsubscribed), 'Replied STOP', 'alert')}
    </section>
    <section class="card" style="margin-top:16px">
      <div class="tabs">
        <button class="tab ${tab === 'directory' ? 'active' : ''}" type="button" data-action="recipient-tab" data-tab="directory">${icon('contact', 'icon icon-sm')} Directory</button>
        <button class="tab ${tab === 'approvals' ? 'active' : ''}" type="button" data-action="recipient-tab" data-tab="approvals">${icon('clock', 'icon icon-sm')} Approval queue ${pending ? `<span class="badge tone-warning">${formatNumber(pending)}</span>` : ''}</button>
      </div>
      <div id="recipient-tab-content">${tab === 'approvals' ? approvalQueueMarkup() : directoryMarkup()}</div>
    </section>
    <div id="participant-detail"></div>`;
}

function directoryMarkup() {
  const data = state.participants || {};
  const directory = data.directory || [];
  const pagination = data.pagination || { page: 1, pages: 1, total: 0 };
  return `
    <div class="toolbar">
      <div class="search-field">${icon('search', 'icon icon-sm')}<input class="input" id="participant-search" type="search" placeholder="Search name or phone" value="${esc(state.participantQuery.q)}" aria-label="Search recipients"></div>
      <select class="select" id="participant-view" aria-label="Filter recipients">
        ${[
          ['all', 'All recipients'],
          ['eligible', 'Messageable'],
          ['new', 'New this week'],
          ['multi', 'In multiple groups'],
          ['removed', 'Removed'],
          ['unsubscribed', 'Unsubscribed'],
        ].map(([value, label]) => `<option value="${value}" ${state.participantQuery.view === value ? 'selected' : ''}>${label}</option>`).join('')}
      </select>
      <select class="select" id="participant-group" aria-label="Filter by group">
        <option value="">All groups</option>
        ${directory.map((group) => `<option value="${esc(group.whatsappGroupId)}" ${state.participantQuery.group === group.whatsappGroupId ? 'selected' : ''}>${esc(group.name || 'Group')} (${formatNumber(group.participantCount)})</option>`).join('')}
      </select>
    </div>
    <div id="participant-results">${participantResultsMarkup(pagination)}</div>`;
}

function participantResultsMarkup(pagination = state.participants?.pagination || { page: 1, pages: 1, total: 0 }) {
  if (state.participantsError) {
    return emptyState('alert', 'Could not load recipients', state.participantsError, `<button class="btn" type="button" data-action="refresh-recipients">Try again</button>`);
  }
  if (state.participantsLoading && !state.participants) {
    return `<div style="padding:20px"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div></div>`;
  }
  const people = state.participants?.participants || [];
  if (!people.length) {
    return emptyState('contact', 'No recipients found', 'Recipients appear after group discovery or a direct opt-in. Try a different filter.');
  }
  return `<div class="table-wrap"><table>
    <thead><tr><th>Recipient</th><th>Consent</th><th>Groups</th><th>Introduction</th><th class="num">Ads</th><th>Last seen</th><th></th></tr></thead>
    <tbody>${people
      .map((participant) => {
        const consentLabel = participant.consentStatus === 'subscribed' ? 'Opted in' : participant.consentStatus === 'unsubscribed' ? 'Unsubscribed' : 'Group participant';
        const introStatus = participant.intro?.sent ? participant.intro.status || 'sent' : 'not sent';
        return `<tr>
          <td><div class="cell-main">${esc(participant.displayName || 'WhatsApp recipient')}</div><div class="cell-sub">${esc(participant.phoneAvailable ? participant.phone : 'LID only · phone hidden')}</div><div class="cell-sub cell-id" title="${esc(participant.id)}">ID ${esc(String(participant.id).slice(0, 10))}…</div></td>
          <td>${badge(consentLabel, statusTone(participant.consentStatus === 'subscribed' ? 'approved' : participant.consentStatus))}</td>
          <td><div class="cell-main">${formatNumber(participant.groupCount)}</div><div class="cell-sub">${esc((participant.groups || []).slice(0, 2).map((group) => group.name).join(', ') || '—')}</div></td>
          <td>${badge(introStatus, statusTone(introStatus))}</td>
          <td class="num">${formatNumber(participant.advertisementsReceived)}</td>
          <td>${esc(relative(participant.lastSeenAt))}</td>
          <td><button class="btn btn-sm" type="button" data-action="view-participant" data-participant-id="${esc(participant.id)}">${icon('eye', 'icon icon-sm')}View</button></td>
        </tr>`;
      })
      .join('')}</tbody>
  </table></div>
  <div class="inline" style="padding:12px 20px;border-top:1px solid var(--line);justify-content:space-between">
    <span class="cell-sub">${formatNumber(pagination.total)} recipients · page ${formatNumber(pagination.page)} of ${formatNumber(pagination.pages)}</span>
    <div class="pagination" style="margin:0">
      <button class="btn btn-sm" type="button" data-action="participant-prev" ${pagination.page <= 1 ? 'disabled' : ''}>${icon('arrow-left', 'icon icon-sm')}Previous</button>
      <button class="btn btn-sm" type="button" data-action="participant-next" ${pagination.page >= pagination.pages ? 'disabled' : ''}>Next${icon('arrow-right', 'icon icon-sm')}</button>
    </div>
  </div>`;
}

function renderParticipantResults() {
  const node = $('participant-results');
  if (node) node.innerHTML = participantResultsMarkup();
}

function updateRecipientStats() {
  const node = $('recipient-stats');
  if (!node) return;
  const counts = state.participants?.counts || {};
  node.innerHTML = `
    ${statCard('Directory total', compact(counts.total), `${formatNumber(counts.active)} active identities`, 'contact')}
    ${statCard('Messageable now', compact(counts.eligible), 'Private ads allowed', 'check-circle')}
    ${statCard('In multiple groups', compact(counts.multiGroup), `${formatNumber(counts.activeMemberships)} active memberships`, 'users')}
    ${statCard('Unsubscribed', compact(counts.unsubscribed), 'Replied STOP', 'alert')}`;
}

function approvalQueueMarkup() {
  if (state.audienceError) {
    return emptyState('alert', 'Could not load approvals', state.audienceError, `<button class="btn" type="button" data-action="refresh-recipients">Try again</button>`);
  }
  if (state.audienceLoading && !state.audience) {
    return `<div style="padding:20px"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div></div>`;
  }
  const pending = (state.audience?.recipients || []).filter((recipient) => recipient.approvalStatus === 'pending');
  if (!pending.length) {
    return emptyState('check-circle', 'No approvals waiting', 'New opt-ins will appear here when Auto Approve is off.');
  }
  return `<div class="table-wrap"><table>
    <thead><tr><th>Recipient</th><th>Consent</th><th>Requested</th><th>Source</th><th>Action</th></tr></thead>
    <tbody>${pending
      .map((recipient, index) => `<tr>
        <td><div class="cell-main">${esc(recipient.displayName || 'WhatsApp opt-in')}</div><div class="cell-sub">${esc(maskPhone(recipient.phone))}</div></td>
        <td>${statusBadge(recipient.consentStatus, recipient.consentStatus === 'subscribed' ? 'Opted in' : recipient.consentStatus)}</td>
        <td>${esc(relative(recipient.subscribedAt || recipient.firstInteractedAt || recipient.consentAt))}</td>
        <td>${esc(recipient.consentSource || 'WhatsApp message')}</td>
        <td><div class="row-actions">
          <button class="btn btn-sm btn-primary" type="button" data-action="approve-recipient" data-phone="${esc(recipient.phone)}" data-approve="true" data-index="${index}">Approve</button>
          <button class="btn btn-sm" type="button" data-action="approve-recipient" data-phone="${esc(recipient.phone)}" data-approve="false" data-index="${index}">Reject</button>
        </div></td>
      </tr>`)
      .join('')}</tbody>
  </table></div>
  <div class="inline" style="padding:12px 20px;border-top:1px solid var(--line)"><span class="cell-sub">${formatNumber(pending.length)} pending approvals. Sensitive phone numbers are masked.</span></div>`;
}

async function showParticipant(id) {
  state.detailLoading = true;
  try {
    state.detail = await request(`/owner/participants?id=${encodeURIComponent(id)}`);
    renderParticipantDetail();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.detailLoading = false;
  }
}

function renderParticipantDetail() {
  const container = $('participant-detail');
  if (!container) return;
  if (!state.detail) {
    container.innerHTML = '';
    return;
  }
  const person = state.detail.participant || {};
  const deliveries = state.detail.deliveries || [];
  const groups = state.detail.groups || [];
  container.innerHTML = `<section class="detail-panel">
    <div class="detail-head">
      <div><h3>${esc(person.displayName || 'WhatsApp participant')}</h3><p>${esc(person.phoneAvailable ? person.phone : 'LID-only identity · phone not exposed')} · ID ${esc(person.id)}</p></div>
      <button class="btn btn-sm" type="button" data-action="close-detail">${icon('close', 'icon icon-sm')}Close</button>
    </div>
    <div class="detail-grid">
      ${detailItem('Consent', person.consentStatus === 'subscribed' ? 'Opted in' : person.consentStatus === 'unsubscribed' ? 'Unsubscribed' : 'Group participant')}
      ${detailItem('Identity status', person.status)}
      ${detailItem('Groups', formatNumber(person.groupCount))}
      ${detailItem('Ads received', formatNumber(person.advertisementsReceived))}
      ${detailItem('First seen', person.firstSeenAt ? formatDate(person.firstSeenAt) : '—')}
      ${detailItem('Last seen', person.lastSeenAt ? relative(person.lastSeenAt) : '—')}
      ${detailItem('Introduction', person.intro?.sent ? `${person.intro.status}${person.intro.sentAt ? ` · ${relative(person.intro.sentAt)}` : ''}` : 'Not sent')}
      ${detailItem('Unsubscribed', person.unsubscribedAt ? formatDate(person.unsubscribedAt) : 'No')}
    </div>
    <div class="detail-list"><h4>Group membership</h4>${groups.length ? `<div class="package-meta">${groups.map((group) => `<span>${esc(group.name)} · <b>${group.status === 'active' ? (group.isAdmin ? 'member · admin' : 'member') : `left ${relative(group.leftAt)}`}</b></span>`).join('')}</div>` : '<p class="cell-sub">No active or recorded group memberships.</p>'}</div>
    <div class="detail-list"><h4>Delivery history</h4>${deliveries.length ? `<div class="table-wrap"><table style="min-width:460px"><thead><tr><th>Sent</th><th>Status</th><th>Delivered</th><th>Read</th></tr></thead><tbody>${deliveries.map((delivery) => `<tr><td>${esc(formatDate(delivery.sentAt))}</td><td>${statusBadge(delivery.status)}</td><td>${esc(delivery.deliveredAt ? relative(delivery.deliveredAt) : '—')}</td><td>${esc(delivery.readAt ? relative(delivery.readAt) : '—')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="cell-sub">No delivery history is recorded for this recipient.</p>'}</div>
  </section>`;
}

function detailItem(label, value) {
  return `<div class="detail-item"><span>${esc(label)}</span><b>${esc(value ?? '—')}</b></div>`;
}

function renderCampaigns() {
  const engine = commandData().engine || {};
  const intel = commandData().intelligence || {};
  const campaigns = intel.campaigns || {};
  const queue = commandData().queue || {};
  const recent = queue.recent || [];
  return `
    ${pageHead('Workspace', 'Campaigns', 'Review active distribution and the paid campaign queue.', `
      <button class="btn" type="button" data-action="refresh">${icon('refresh', 'icon icon-sm')}Refresh</button>`)}
    <section class="stat-grid">
      ${statCard('Active campaigns', compact(campaigns.active), `${formatNumber(campaigns.total)} total paid`, 'megaphone')}
      ${statCard('Completed', compact(campaigns.completed), 'Reached their window', 'check-circle')}
      ${statCard('Expired', compact(campaigns.expired), 'Window ended without completion', 'clock')}
      ${statCard('Submission queue', compact(number(queue.counts?.pending) + number(queue.counts?.processing)), 'Waiting or processing', 'activity')}
    </section>
    <div class="panel-grid" style="margin-top:16px">
      <section class="card">
        <div class="card-head"><div><h2>Active campaign</h2><p>Progress is measured by unique recipients actually messaged.</p></div></div>
        <div class="card-body">${currentCampaignBody(engine)}</div>
      </section>
      <section class="card">
        <div class="card-head"><div><h2>Campaign summary</h2><p>Live package and queue state.</p></div></div>
        <div class="kv-list" style="margin-top:10px">
          ${kvRow('Engine phase', engine.label || 'Monitoring')}
          ${kvRow('Queue pending', formatNumber(queue.counts?.pending))}
          ${kvRow('Queue processing', formatNumber(queue.counts?.processing))}
          ${kvRow('Published submissions', formatNumber(queue.counts?.published))}
          ${kvRow('Failed submissions', formatNumber(queue.counts?.failed))}
          ${kvRow('Last batch', engine.lastBatch ? `${formatTime(engine.lastBatch.at)} · ${formatNumber(engine.lastBatch.sent)} sent` : 'No batch yet')}
        </div>
      </section>
    </div>
    <section class="card" style="margin-top:16px">
      <div class="card-head"><div><h2>Recent campaign queue</h2><p>Latest submissions known to the service.</p></div><a class="link" href="#/distribution">Distribution controls</a></div>
      ${queueTableMarkup(recent, true)}
    </section>
    <section class="card" style="margin-top:16px">
      <div class="card-head"><div><h2>Package performance</h2><p>Reach and delivery across purchased packages.</p></div></div>
      ${renderPackages(intel)}
    </section>`;
}

function queueTableMarkup(recent, compactView = false) {
  if (!recent.length) {
    return emptyState('megaphone', 'No campaigns in the queue', 'Paid submissions will appear here automatically.');
  }
  return `<div class="table-wrap"><table>
    <thead><tr><th>Campaign</th><th>Status</th><th class="num">Attempts</th><th>Submitted</th>${compactView ? '' : '<th>Completed</th>'}<th></th></tr></thead>
    <tbody>${recent
      .map((item) => `<tr>
        <td><div class="cell-main">${esc(item.title || 'Submission')}</div><div class="cell-sub cell-id">ID ${esc(String(item.id || '').slice(0, 10))}…</div>${item.lastError ? `<div class="cell-sub" style="color:var(--red)">${esc(item.lastError)}</div>` : ''}</td>
        <td>${statusBadge(item.status)}</td>
        <td class="num">${formatNumber(item.attempts)}</td>
        <td>${esc(formatDate(item.submittedAt))}</td>
        ${compactView ? '' : `<td>${esc(item.completedAt ? formatDate(item.completedAt) : '—')}</td>`}
        <td>${['failed', 'cancelled'].includes(item.status) ? `<button class="btn btn-sm" type="button" data-action="requeue" data-id="${esc(item.id)}">${icon('refresh', 'icon icon-sm')}Requeue</button>` : '<span class="cell-sub">—</span>'}</td>
      </tr>`)
      .join('')}</tbody>
  </table></div>`;
}

function renderDistribution() {
  const engine = commandData().engine || {};
  const decision = engine.decision || {};
  const campaign = engine.campaign || {};
  const last = engine.lastBatch || {};
  const queue = commandData().queue || {};
  const recent = queue.recent || [];
  const reached = number(campaign.uniqueReached);
  const target = number(campaign.targetReach);
  const ratio = target > 0 ? Math.min(100, Math.round((reached / target) * 100)) : 0;
  const events = (engine.events || []).filter((event) => ['selection', 'batch', 'receipt', 'error', 'analysis'].includes(event.kind));
  return `
    ${pageHead('Operations', 'Advertisement Distribution', 'Follow the live batch from eligibility through delivery confirmation.', `
      <button class="btn" type="button" data-action="refresh">${icon('refresh', 'icon icon-sm')}Refresh</button>
      <a class="btn" href="#/connection">${icon('whatsapp', 'icon icon-sm')}Connection</a>`)}
    <section class="card">
      <div class="card-body">
        <div class="inline" style="justify-content:space-between;align-items:flex-start">
          <div><div class="cell-sub">Current phase</div><div class="cell-main" style="font-size:20px;letter-spacing:-.03em">${esc(engine.label || 'Monitoring')}</div><p class="cell-sub" style="max-width:650px">${esc(engine.message || 'Monitoring paid campaigns for the next eligible window.')}</p></div>
          ${badge(engine.phase || 'monitoring', statusTone(engine.phase || 'monitoring'))}
        </div>
        ${campaign.title ? `<div class="progress-row" style="margin-top:18px"><div class="progress"><span style="width:${ratio}%"></span></div><span class="progress-label">${formatNumber(reached)} / ${formatNumber(target)}</span></div>
          <div class="package-meta"><span>${esc(campaign.title)} · <b>${esc(campaign.packageName || 'Campaign')}</b></span><span>Next batch <b>${esc(decision.nextBatchAt || last.nextBatchAt ? formatDate(decision.nextBatchAt || last.nextBatchAt) : '—')}</b></span></div>` : `<div class="alert alert-info" style="margin-top:16px">${icon('info', 'icon icon-sm')}<span>No active campaign. The engine is monitoring the paid queue.</span></div>`}
      </div>
    </section>

    <section class="stat-grid" style="margin-top:16px">
      ${statCard('Evaluated', compact(decision.evaluated ?? engine.stats?.evaluated), 'Recipient records checked', 'search')}
      ${statCard('Eligible', compact(decision.eligible ?? engine.stats?.eligible), 'Passed every safeguard', 'check-circle')}
      ${statCard('Selected for batch', compact(decision.batchSize ?? engine.selectedCount), 'This controlled cycle', 'send')}
      ${statCard('Excluded', compact(decision.excluded ?? engine.stats?.excluded), 'Consent, limits or repeats', 'shield')}
    </section>

    <div class="panel-grid wide" style="margin-top:16px">
      <section class="card">
        <div class="card-head"><div><h2>Latest batch decision</h2><p>Why this batch was chosen.</p></div>${decision.at ? badge(relative(decision.at), 'neutral', 'no-dot') : ''}</div>
        <div class="card-body">
          <div class="cell-main" style="font-size:13px">${esc(decision.headline || 'No batch decision has been recorded yet.')}</div>
          <div class="detail-grid" style="margin-top:14px;border:1px solid var(--line);border-radius:9px;overflow:hidden">
            ${detailItem('Batch size', formatNumber(decision.batchSize))}
            ${detailItem('Daily quota', decision.dailyQuota === undefined ? '—' : formatNumber(decision.dailyQuota))}
            ${detailItem('Configured batch', decision.configuredBatch === undefined ? '—' : formatNumber(decision.configuredBatch))}
            ${detailItem('Next batch', decision.nextBatchAt ? formatDate(decision.nextBatchAt) : '—')}
          </div>
          ${(decision.reasons || []).length ? `<ul class="instructions">${decision.reasons.map((reason) => `<li>${esc(reason)}</li>`).join('')}</ul>` : ''}
        </div>
      </section>
      <section class="card">
        <div class="card-head"><div><h2>Last completed batch</h2><p>Confirmed outcomes only.</p></div></div>
        <div class="health-list" style="margin-top:8px">
          ${healthRow('Sent', formatNumber(last.sent), last.sent ? 'good' : '')}
          ${healthRow('Failed', formatNumber(last.failed), last.failed ? 'bad' : 'good')}
          ${healthRow('Skipped', formatNumber(last.skipped), last.skipped ? 'warn' : '')}
          ${healthRow('Unique reached', formatNumber(last.uniqueReached), '')}
          ${healthRow('Completed at', last.at ? formatTime(last.at) : '—', '')}
          ${healthRow('Outcome', last.outcome || '—', statusTone(last.outcome) === 'success' ? 'good' : statusTone(last.outcome) === 'danger' ? 'bad' : 'warn')}
        </div>
      </section>
    </div>

    <section class="card" style="margin-top:16px">
      <div class="card-head"><div><h2>Recent distribution events</h2><p>Recorded by the server-side engine.</p></div><a class="link" href="#/activity">All activity</a></div>
      <div class="feed" style="margin-top:8px">${events.length ? events.slice(0, 10).map((event) => feedItem({ title: event.message, at: event.at, tone: statusTone(event.kind) === 'danger' ? 'danger' : 'brand' })).join('') : emptyState('activity', 'No distribution events yet', 'Events appear after the first campaign batch is evaluated.')}</div>
    </section>

    <section class="card" style="margin-top:16px">
      <div class="card-head"><div><h2>Submission queue</h2><p>Retry failed items or inspect current work.</p></div>${badge(queue.counts ? `${formatNumber(queue.counts.pending)} pending` : 'Unavailable', 'neutral', 'no-dot')}</div>
      ${queueTableMarkup(recent, false)}
    </section>`;
}

function renderAnalytics() {
  const intel = commandData().intelligence || {};
  const deliveries = intel.deliveries || {};
  const counts = intel.counts || {};
  const groups = intel.groups || {};
  const campaigns = intel.campaigns || {};
  const interests = intel.interests || [];
  const maxInterest = Math.max(1, ...interests.map((item) => number(item.total)));
  return `
    ${pageHead('Operations', 'Analytics', 'Actual recorded distribution, delivery and audience data.', `
      <button class="btn" type="button" data-action="refresh">${icon('refresh', 'icon icon-sm')}Refresh</button>`)}
    <section class="stat-grid">
      ${statCard('Messages sent', compact(deliveries.individualSent), `${formatNumber(deliveries.individualWeek)} in the last 7 days`, 'send')}
      ${statCard('Confirmed delivered', compact(deliveries.delivered), `${percent(deliveries.delivered, deliveries.individualSent)} of sends`, 'check-circle')}
      ${statCard('Read receipts', compact(deliveries.read), `${percent(deliveries.read, deliveries.delivered)} of delivered`, 'eye')}
      ${statCard('Failed sends', compact(deliveries.failed), 'Recorded failures only', 'alert')}
    </section>
    <div class="panel-grid wide" style="margin-top:16px">
      <section class="card">
        <div class="card-head"><div><h2>Messages over time</h2><p>Sent and delivered recipient messages, last 14 days.</p></div>${badge('14 days', 'neutral', 'no-dot')}</div>
        ${renderDailyChart(intel)}
      </section>
      <section class="card">
        <div class="card-head"><div><h2>Channel mix</h2><p>Successful sends by destination.</p></div></div>
        <div class="health-list" style="margin-top:8px">
          ${healthRow('Individual recipients', formatNumber(deliveries.individualSent), '')}
          ${healthRow('Authorised group posts', formatNumber(groups.posts), '')}
          ${healthRow('Status broadcasts', formatNumber(deliveries.statusSent), '')}
          ${healthRow('Tracked clicks', formatNumber(deliveries.clicks), '')}
          ${healthRow('Status views observed', formatNumber(deliveries.views), '')}
          ${healthRow('Group reach groups', formatNumber(groups.authorized), '')}
        </div>
      </section>
    </div>
    <div class="panel-grid" style="margin-top:16px">
      <section class="card">
        <div class="card-head"><div><h2>Audience quality</h2><p>Consent and approval composition.</p></div></div>
        <div class="health-list" style="margin-top:8px">
          ${healthRow('Registered recipients', formatNumber(counts.totalRecipients), '')}
          ${healthRow('Opted in', formatNumber(counts.subscribed), 'good')}
          ${healthRow('Approved', formatNumber(counts.approved), 'good')}
          ${healthRow('Pending approval', formatNumber(counts.approvalPending), number(counts.approvalPending) ? 'warn' : 'good')}
          ${healthRow('Unsubscribed', formatNumber(counts.unsubscribed), number(counts.unsubscribed) ? 'warn' : '')}
          ${healthRow('Messageable now', formatNumber(counts.eligible), 'good')}
          ${healthRow('Active last 7 days', formatNumber(counts.active7d), '')}
        </div>
      </section>
      <section class="card">
        <div class="card-head"><div><h2>Top interests</h2><p>Categories chosen in WhatsApp conversations.</p></div></div>
        <div class="card-body">
          ${interests.length ? interests.slice(0, 7).map((item) => `<div style="margin-bottom:12px"><div class="inline" style="justify-content:space-between"><span class="cell-sub">${esc(item.name)}</span><b style="font-size:11px">${formatNumber(item.total)}</b></div><div class="progress" style="margin-top:5px"><span style="width:${Math.round((number(item.total) / maxInterest) * 100)}%"></span></div></div>`).join('') : emptyState('contact', 'No interests recorded', 'Interest selections from WhatsApp conversations will appear here.')}
        </div>
      </section>
    </div>
    <section class="card" style="margin-top:16px">
      <div class="card-head"><div><h2>Package performance</h2><p>Reach and delivery by package purchased.</p></div><span class="cell-sub">${formatNumber(campaigns.total)} paid campaigns</span></div>
      ${renderPackages(intel)}
    </section>`;
}

function activityItems() {
  const engine = commandData().engine || {};
  const intel = commandData().intelligence || {};
  const queue = commandData().queue || {};
  const items = [];
  for (const event of engine.events || []) {
    const message = String(event.message || '');
    const kind = String(event.kind || 'activity');
    let filter = 'distribution';
    if (kind === 'error') filter = 'errors';
    else if (/connect|disconnect|qr|pair|session|reconnect/i.test(message)) filter = 'connection';
    else if (kind === 'analysis' || kind === 'campaign') filter = 'campaigns';
    items.push({ id: event.id || `${event.at}-${message}`, at: event.at, title: message, detail: kind.replace(/_/g, ' '), tone: kind === 'error' ? 'danger' : kind === 'receipt' ? 'success' : 'brand', filter });
  }
  for (const post of intel.recentGroupPosts || []) {
    items.push({ id: `post-${post.at}-${post.title}`, at: post.at, title: `Posted “${post.title || 'advertisement'}” to ${post.groupName || 'an authorised group'}`, detail: 'Group distribution', tone: 'success', filter: 'distribution' });
  }
  for (const recipient of intel.recentRecipients || []) {
    items.push({ id: `recipient-${recipient.id}-${recipient.lastInteractionAt}`, at: recipient.lastInteractionAt, title: `${recipient.displayName || 'A recipient'} last interacted on WhatsApp`, detail: `${formatNumber(recipient.totalAds)} ads received · ${recipient.consentStatus || 'unknown'}`, tone: 'neutral', filter: 'recipients' });
  }
  for (const item of queue.recent || []) {
    items.push({ id: `queue-${item.id}-${item.completedAt || item.submittedAt}`, at: item.completedAt || item.submittedAt, title: `${item.title || 'Campaign'} is ${item.status || 'queued'}`, detail: item.lastError || `Submission ${String(item.id || '').slice(0, 8)}…`, tone: item.status === 'failed' ? 'danger' : item.status === 'published' ? 'success' : 'brand', filter: item.status === 'failed' ? 'errors' : 'campaigns' });
  }
  return items
    .filter((item) => Number.isFinite(Date.parse(item.at || '')))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

function feedItem(item) {
  return `<div class="feed-item"><span class="feed-dot ${esc(item.tone || 'neutral')}"></span><div class="feed-copy"><p><span class="feed-title">${esc(item.title)}</span></p>${item.detail ? `<p class="cell-sub">${esc(item.detail)}</p>` : ''}<time>${esc(item.at ? `${formatDate(item.at)} · ${relative(item.at)}` : '—')}</time></div></div>`;
}

function renderActivity() {
  const items = activityItems();
  const filters = [
    ['all', 'All events'],
    ['distribution', 'Distribution'],
    ['campaigns', 'Campaigns'],
    ['connection', 'Connection'],
    ['recipients', 'Recipients'],
    ['errors', 'Errors'],
  ];
  return `
    ${pageHead('Operations', 'Activity Logs', 'Real service events, connection state changes, campaign activity and delivery outcomes.', `
      <button class="btn" type="button" data-action="refresh">${icon('refresh', 'icon icon-sm')}Refresh</button>`)}
    <section class="card">
      <div class="toolbar">
        <div class="search-field">${icon('search', 'icon icon-sm')}<input class="input" id="activity-search" type="search" placeholder="Search activity" value="${esc(state.activityQuery)}" aria-label="Search activity"></div>
        <select class="select" id="activity-filter" aria-label="Filter activity">
          ${filters.map(([value, label]) => `<option value="${value}" ${state.activityFilter === value ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
        <span class="cell-sub" id="activity-count">${formatNumber(items.length)} events</span>
      </div>
      <div id="activity-feed">${activityFeedMarkup(items)}</div>
    </section>`;
}

function activityFeedMarkup(items) {
  const query = state.activityQuery.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (state.activityFilter !== 'all' && item.filter !== state.activityFilter) return false;
    if (!query) return true;
    return `${item.title} ${item.detail}`.toLowerCase().includes(query);
  });
  if (!filtered.length) {
    return emptyState('activity', 'No matching activity', 'Try another filter or wait for the next service event.');
  }
  return `<div class="timeline">${filtered.slice(0, 120).map((item) => `<div class="timeline-row ${esc(item.tone || '')}">
    <div class="timeline-time">${esc(formatDate(item.at))}<br>${esc(relative(item.at))}</div>
    <div class="timeline-copy"><p>${esc(item.title)}</p>${item.detail ? `<span>${esc(item.detail)}</span>` : ''}</div>
  </div>`).join('')}</div>`;
}

function renderSettings() {
  const settings = commandData().settings || {};
  const auto = Boolean(settings.autoApprove);
  const worker = commandData().processor?.workerId;
  const queue = commandData().queue?.counts || {};
  return `
    ${pageHead('System', 'Settings', 'Distribution safeguards, session access and service details.', `
      <button class="btn" type="button" data-action="refresh">${icon('refresh', 'icon icon-sm')}Refresh</button>`)}
    <form id="settings-form">
      <section class="card">
        <div class="card-head"><div><h2>Distribution safeguards</h2><p>These controls apply to every campaign and cannot be bypassed by the engine.</p></div>${badge(auto ? 'Auto approve on' : 'Auto approve off', auto ? 'success' : 'warning')}</div>
        <div class="card-body">
          <div class="switch-row">
            <div class="switch-copy"><b>Auto Approve new recipients and groups</b><span>When off, new opt-ins and newly discovered groups wait in the approval queue. Consent, STOP and frequency limits always apply.</span></div>
            <label class="switch"><input id="auto-approve" type="checkbox" ${auto ? 'checked' : ''} aria-label="Auto approve new recipients and groups"><span class="track"></span></label>
          </div>
          <div class="form-section">
            <div class="form-grid">
              <div class="field"><label for="daily-limit">Ads per recipient per day</label><input class="input" id="daily-limit" type="number" min="0" max="10" step="1" value="${esc(settings.dailyAdLimit ?? 1)}"><span class="help">0 pauses promotional sends.</span></div>
              <div class="field"><label for="weekly-limit">Ads per rolling 7 days</label><input class="input" id="weekly-limit" type="number" min="1" max="20" step="1" value="${esc(settings.weeklyAdLimit ?? 3)}"></div>
              <div class="field"><label for="batch-size">Engine batch size</label><input class="input" id="batch-size" type="number" min="1" max="100" step="1" value="${esc(settings.batchSize ?? 20)}"><span class="help">Maximum recipients considered per cycle.</span></div>
              <div class="field"><label for="min-spacing">Minimum gap between ads (hours)</label><input class="input" id="min-spacing" type="number" min="1" max="168" step="1" value="${esc(settings.minSpacingHours ?? 48)}"></div>
              <div class="field"><label for="hourly-limit">Global sends per hour</label><input class="input" id="hourly-limit" type="number" min="5" max="300" step="1" value="${esc(settings.hourlySendLimit ?? 40)}"></div>
              <div class="field"><label for="daily-limit-global">Global sends per day</label><input class="input" id="daily-limit-global" type="number" min="50" max="2000" step="1" value="${esc(settings.dailySendLimit ?? 600)}"></div>
            </div>
          </div>
          <div class="form-actions">
            <span class="cell-sub" id="settings-note">Changes take effect on the next batch decision.</span>
            <button class="btn btn-primary" id="save-settings" type="submit" ${state.settingsSaving ? 'disabled' : ''}>${state.settingsSaving ? '<span class="spinner"></span>Saving…' : `${icon('check', 'icon icon-sm')}Save controls`}</button>
          </div>
        </div>
      </section>
    </form>

    <div class="panel-grid" style="margin-top:16px">
      <section class="card">
        <div class="card-head"><div><h2>Session and access</h2><p>Owner console and WhatsApp connection controls.</p></div></div>
        <div class="card-body stack">
          <div class="alert alert-info">${icon('shield', 'icon icon-sm')}<span>The owner console is password-protected. API responses never expose private phone numbers or raw provider errors.</span></div>
          <div class="inline"><a class="btn" href="#/connection">${icon('whatsapp', 'icon icon-sm')}Manage WhatsApp</a><button class="btn btn-danger" type="button" data-action="reset-session">${icon('trash', 'icon icon-sm')}Reset session</button></div>
          <div class="inline"><button class="btn" type="button" data-action="logout">${icon('logout', 'icon icon-sm')}Sign out</button></div>
        </div>
      </section>
      <section class="card">
        <div class="card-head"><div><h2>Service details</h2><p>Runtime information from the Railway service.</p></div></div>
        <div class="kv-list" style="margin-top:10px">
          ${kvRow('Queue worker', worker ? String(worker).slice(-10) : 'Not reported')}
          ${kvRow('Queue pending', formatNumber(queue.pending))}
          ${kvRow('Queue processing', formatNumber(queue.processing))}
          ${kvRow('Last console sync', state.lastRefresh ? formatDate(state.lastRefresh) : '—')}
          ${kvRow('Public URL', $('footer-source')?.textContent || 'Railway service')}
        </div>
      </section>
    </div>`;
}

function readSettingsForm() {
  return {
    autoApprove: Boolean($('auto-approve')?.checked),
    dailyAdLimit: Math.max(0, Math.min(10, number($('daily-limit')?.value))),
    weeklyAdLimit: Math.max(1, Math.min(20, number($('weekly-limit')?.value))),
    batchSize: Math.max(1, Math.min(100, number($('batch-size')?.value))),
    minSpacingHours: Math.max(1, Math.min(168, number($('min-spacing')?.value))),
    hourlySendLimit: Math.max(5, Math.min(300, number($('hourly-limit')?.value))),
    dailySendLimit: Math.max(50, Math.min(2000, number($('daily-limit-global')?.value))),
  };
}

async function saveSettings(overrides = {}) {
  if (state.settingsSaving) return;
  state.settingsSaving = true;
  const form = readSettingsForm();
  const button = $('save-settings');
  const auto = $('auto-approve');
  if (button) {
    button.disabled = true;
    button.innerHTML = '<span class="spinner"></span>Saving…';
  }
  if (auto) auto.disabled = true;
  try {
    const result = await request('/owner/settings', { method: 'POST', body: JSON.stringify({ ...form, ...overrides }) });
    const next = { ...form, ...(result.settings || {}) };
    state.command = { ...commandData(), settings: next };
    if ($('settings-note')) {
      $('settings-note').textContent = next.autoApprove
        ? 'Auto Approve is ON. New eligible opt-ins and groups are approved under the configured rules.'
        : 'Auto Approve is OFF. New opt-ins and groups will wait for review.';
    }
    showToast('Distribution controls saved.', 'success');
    await refresh({ render: false });
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.settingsSaving = false;
    if (button) {
      button.disabled = false;
      button.innerHTML = `${icon('check', 'icon icon-sm')}Save controls`;
    }
    if (auto) auto.disabled = false;
  }
}

async function toggleGroup(groupId, authorized) {
  try {
    await request('/owner/groups/authorize', {
      method: 'POST',
      body: JSON.stringify({ whatsappGroupId: groupId, authorized, allowsPromotions: authorized }),
    });
    showToast(authorized ? 'Group authorised for advertising.' : 'Group advertising disabled.', 'success');
    await loadGroups(true);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function approveRecipient(phone, approve) {
  try {
    await request('/owner/audience/approve', { method: 'POST', body: JSON.stringify({ phone, approve }) });
    showToast(approve ? 'Recipient approved for distribution.' : 'Recipient approval withdrawn.', 'success');
    await Promise.all([loadAudience({ silent: true }), refresh({ render: false })]);
    if (state.route === 'recipients') renderRoute();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function requeueSubmission(id) {
  try {
    await request('/owner/requeue', { method: 'POST', body: JSON.stringify({ id }) });
    showToast('Submission returned to the queue.', 'success');
    await refresh();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function restartConnection({ clearSession = false } = {}) {
  try {
    await request('/owner/restart', { method: 'POST', body: JSON.stringify(clearSession ? { clearSession: true } : {}) });
    if (clearSession) {
      state.pairing = null;
      state.pairingPhone = '';
      state.pairingNotice = '';
      state.detail = null;
    }
    showToast(clearSession ? 'Session reset. Scan the new QR or request a pairing code.' : 'WhatsApp restart requested.', 'success');
    await refresh({ render: false });
    if (state.route === 'connection') renderRoute();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function askConfirm({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const root = $('modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <h2 id="modal-title">${esc(title)}</h2><p>${esc(message)}</p>
      <div class="modal-actions"><button class="btn" type="button" data-modal-cancel>Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-modal-confirm>${esc(confirmLabel)}</button></div>
    </div></div>`;
    const finish = (value) => {
      root.innerHTML = '';
      document.removeEventListener('keydown', onKey);
      resolve(value);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') finish(false);
    };
    root.querySelector('[data-modal-cancel]').addEventListener('click', () => finish(false));
    root.querySelector('[data-modal-confirm]').addEventListener('click', () => finish(true));
    document.addEventListener('keydown', onKey);
    root.querySelector('[data-modal-confirm]').focus();
  });
}

function openDrawer() {
  $('app')?.classList.add('drawer-open');
  $('mobile-menu')?.setAttribute('aria-expanded', 'true');
}

function closeDrawer() {
  $('app')?.classList.remove('drawer-open');
  $('mobile-menu')?.setAttribute('aria-expanded', 'false');
}

function resetMenus() {
  const menu = $('profile-menu');
  if (menu) menu.hidden = true;
  $('profile-button')?.setAttribute('aria-expanded', 'false');
}

function toggleProfileMenu() {
  const menu = $('profile-menu');
  if (!menu) return;
  const next = menu.hidden;
  menu.hidden = !next;
  $('profile-button')?.setAttribute('aria-expanded', String(next));
}

function toggleSidebar() {
  const app = $('app');
  if (!app) return;
  const collapsed = app.classList.toggle('collapsed');
  try {
    localStorage.setItem('qa-sidebar-collapsed', collapsed ? '1' : '0');
  } catch {
    // Storage can be unavailable in private browsing.
  }
}

function initSidebar() {
  try {
    if (localStorage.getItem('qa-sidebar-collapsed') === '1') $('app')?.classList.add('collapsed');
  } catch {
    // Ignore unavailable storage.
  }
}

function handleClick(event) {
  if (event.target.closest('.nav-link')) closeDrawer();
  const routeLink = event.target.closest('[data-route-link]');
  if (routeLink) {
    window.location.hash = `#/${routeLink.dataset.routeLink}`;
    resetMenus();
    return;
  }

  const actionNode = event.target.closest('[data-action]');
  if (actionNode) {
    const action = actionNode.dataset.action;
    if (action === 'refresh') void refresh();
    else if (action === 'refresh-groups') void loadGroups();
    else if (action === 'refresh-recipients') {
      void Promise.all([loadAudience(), loadParticipants()]);
    } else if (action === 'copy-pairing') void copyPairingCode();
    else if (action === 'new-pairing') {
      state.pairing = null;
      state.pairingError = '';
      state.pairingNotice = '';
      applyChrome();
      renderRoute();
    } else if (action === 'restart') void restartConnection();
    else if (action === 'reset-session') {
      void askConfirm({
        title: 'Reset the WhatsApp session?',
        message: 'The linked device will be signed out and the saved session removed. You will need to pair again with a QR code or pairing code.',
        confirmLabel: 'Reset session',
        danger: true,
      }).then((confirmed) => {
        if (confirmed) void restartConnection({ clearSession: true });
      });
    } else if (action === 'generate-qr') void restartConnection();
    else if (action === 'recipient-tab') {
      state.recipientTab = actionNode.dataset.tab === 'approvals' ? 'approvals' : 'directory';
      state.detail = null;
      renderRoute();
    } else if (action === 'participant-prev') {
      state.participantQuery.page = Math.max(1, state.participantQuery.page - 1);
      void loadParticipants();
    } else if (action === 'participant-next') {
      state.participantQuery.page += 1;
      void loadParticipants();
    } else if (action === 'view-participant') {
      void showParticipant(actionNode.dataset.participantId);
    } else if (action === 'close-detail') {
      state.detail = null;
      renderParticipantDetail();
    } else if (action === 'toggle-group') {
      void toggleGroup(actionNode.dataset.groupId, actionNode.dataset.authorized === 'true');
    } else if (action === 'approve-recipient') {
      void approveRecipient(actionNode.dataset.phone, actionNode.dataset.approve === 'true');
    } else if (action === 'requeue') {
      void requeueSubmission(actionNode.dataset.id);
    } else if (action === 'logout') {
      void fetch('/owner/logout', { method: 'POST', credentials: 'same-origin' }).finally(() => {
        window.location.href = '/';
      });
    }
    return;
  }

  if (event.target.closest('#profile-button') || event.target.closest('#sidebar-user')) {
    toggleProfileMenu();
    return;
  }
  if (event.target.closest('#mobile-menu')) {
    openDrawer();
    return;
  }
  if (event.target.closest('#drawer-close') || event.target.closest('#drawer-scrim')) {
    closeDrawer();
    return;
  }
  if (event.target.closest('#sidebar-toggle')) {
    toggleSidebar();
    return;
  }
  if (event.target.closest('#header-status')) {
    window.location.hash = '#/connection';
    return;
  }
  if (event.target.closest('#alerts-button')) {
    window.location.hash = '#/activity';
    return;
  }
  if (!event.target.closest('#profile-menu') && !event.target.closest('#profile-button')) resetMenus();
}

function handleSubmit(event) {
  if (event.target.id === 'pair-form') {
    event.preventDefault();
    const value = new FormData(event.target).get('phone');
    state.pairingPhone = String(value || '');
    void requestPairingCode(state.pairingPhone);
    return;
  }
  if (event.target.id === 'settings-form') {
    event.preventDefault();
    void saveSettings();
  }
}

function handleChange(event) {
  if (event.target.id === 'participant-view') {
    state.participantQuery.view = event.target.value;
    state.participantQuery.page = 1;
    void loadParticipants();
    return;
  }
  if (event.target.id === 'participant-group') {
    state.participantQuery.group = event.target.value;
    state.participantQuery.page = 1;
    void loadParticipants();
    return;
  }
  if (event.target.id === 'auto-approve') {
    void saveSettings({ autoApprove: event.target.checked });
    return;
  }
  if (event.target.id === 'activity-filter') {
    state.activityFilter = event.target.value;
    const feed = $('activity-feed');
    if (feed) feed.innerHTML = activityFeedMarkup(activityItems());
  }
}

function handleInput(event) {
  if (event.target.id === 'group-search') {
    state.groupQuery = event.target.value;
    const results = $('group-results');
    if (results) results.innerHTML = groupResultsMarkup(filteredGroups());
    return;
  }
  if (event.target.id === 'participant-search') {
    window.clearTimeout(state.participantSearchTimer);
    state.participantSearchTimer = window.setTimeout(() => {
      state.participantQuery.q = event.target.value.trim();
      state.participantQuery.page = 1;
      void loadParticipants();
    }, 300);
    return;
  }
  if (event.target.id === 'activity-search') {
    state.activityQuery = event.target.value;
    const feed = $('activity-feed');
    if (feed) feed.innerHTML = activityFeedMarkup(activityItems());
  }
}

function initEvents() {
  document.addEventListener('click', handleClick);
  document.addEventListener('submit', handleSubmit);
  document.addEventListener('change', handleChange);
  document.addEventListener('input', handleInput);
  window.addEventListener('hashchange', () => void handleRoute());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refresh();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeDrawer();
      resetMenus();
    }
  });
  window.setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (state.route === 'connection') void refresh();
    else void refresh({ render: state.route === 'overview' || state.route === 'distribution' || state.route === 'campaigns' || state.route === 'analytics' });
  }, 12_000);
  window.setInterval(updatePairingCountdown, 1000);
}

async function boot() {
  initSidebar();
  initEvents();
  await handleRoute();
  if (!state.command) await refresh({ render: true });
}

void boot();
