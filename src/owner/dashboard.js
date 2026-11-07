let THREE = null;
try {
  THREE = await import('three');
} catch (error) {
  console.warn('Three.js could not be loaded; using the accessible network fallback.', error);
}

const $ = (id) => document.getElementById(id);
const state = {
  command: null,
  settings: null,
  audience: null,
  groups: null,
  participants: null,
  participantQuery: { q: '', view: 'all', group: '', page: 1, pageSize: 10 },
  participantSearchTimer: null,
  loading: false,
  visualsPaused: false,
  globeMode: 'network',
  savingSettings: false,
  pairing: '',
  lastEventId: '',
  toastTimer: null,
};

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== '') node.textContent = text;
  return node;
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

function maskPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length < 6) return 'Recipient';
  return `+${digits.slice(0, 3)} ••• ••${digits.slice(-3)}`;
}

function formatTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleString('en-NG', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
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

function showToast(message, kind = '') {
  const toast = $('toast');
  toast.textContent = message;
  toast.className = `toast show ${kind}`;
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    toast.className = 'toast';
  }, 4200);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) window.location.href = '/';
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

async function refresh() {
  if (state.loading || document.visibilityState === 'hidden') return;
  state.loading = true;
  try {
    const data = await api('/owner/command');
    state.command = data;
    applyCommand(data);
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.loading = false;
  }
}

function applyCommand(data) {
  $('last-updated').textContent = `Synced ${formatTime(data.generatedAt)}`;
  applyConnection(data);
  applySettings(data);
  applyEngine(data.engine || data.processor?.intelligence || {});
  renderMetrics(data);
  renderPackages(data.intelligence);
  renderDailyChart(data.intelligence);
  renderLifecycle(data.engine || {}, data.intelligence);
  renderChannelMix(data.intelligence);
  renderNetworkHealth(data);
  renderQueue(data);
  const network = data.network || {};
  $('globe-total').textContent = compact(network.total);
  $('globe-eligible').textContent = compact(network.eligible);
  $('globe-sampled').textContent = compact(network.sampled);
  globe.update(network.nodes || [], data.engine || {});
}

function applyConnection(data) {
  const connection = data.connection || {};
  const status = connection.status || 'unknown';
  const connected = status === 'connected';
  const hasError = Boolean(connection.lastError || data.queueError);
  const label = connected ? 'Connected' : status === 'qr' ? 'Scan QR' : status === 'connecting' ? 'Connecting' : 'Disconnected';
  for (const id of ['status', 'side-status-label']) {
    const node = $(id);
    if (!node) continue;
    node.textContent = id === 'status' ? status : label;
    if (id === 'status') node.className = `status-chip ${status}`;
  }
  for (const id of ['side-status-light', 'side-status-light-2']) {
    const node = $(id);
    if (node) node.className = `status-light ${connected ? 'connected' : hasError ? 'error' : ''}`;
  }
  $('side-phone').textContent = connection.phone ? maskPhone(connection.phone) : 'WhatsApp status';
  $('phone').textContent = connection.phone ? `Linked to ${maskPhone(connection.phone)}` : 'No linked phone yet.';
  const qr = $('qr');
  const placeholder = $('qr-placeholder');
  if (connection.qrDataUrl) {
    qr.src = connection.qrDataUrl;
    qr.hidden = false;
    placeholder.hidden = true;
  } else {
    qr.hidden = true;
    qr.removeAttribute('src');
    placeholder.hidden = false;
    placeholder.textContent = connected ? 'Session is linked.' : 'No QR right now. Restart to request one.';
  }
  const error = $('last-error');
  const message = connection.lastError || data.queueError || '';
  error.hidden = !message;
  error.textContent = message;
  if (state.pairing) {
    const pairing = $('pairing');
    pairing.hidden = false;
    pairing.textContent = state.pairing;
  }
}

function applySettings(data) {
  const settings = data.settings || data.audience?.settings || {};
  if (!state.settings || !state.savingSettings) {
    state.settings = {
      autoApprove: Boolean(settings.autoApprove),
      dailyAdLimit: number(settings.dailyAdLimit ?? 1),
      weeklyAdLimit: number(settings.weeklyAdLimit ?? 3),
      batchSize: number(settings.batchSize ?? 20),
      minSpacingHours: number(settings.minSpacingHours ?? 48),
      hourlySendLimit: number(settings.hourlySendLimit ?? 40),
      dailySendLimit: number(settings.dailySendLimit ?? 600),
    };
  }
  const auto = Boolean(state.settings.autoApprove);
  $('auto-approve').checked = auto;
  $('auto-state').textContent = auto ? 'ON' : 'OFF';
  $('auto-state').className = `badge ${auto ? 'completed' : 'paused'}`;
  if (document.activeElement !== $('daily-limit')) $('daily-limit').value = state.settings.dailyAdLimit;
  if (document.activeElement !== $('weekly-limit')) $('weekly-limit').value = state.settings.weeklyAdLimit;
  if (document.activeElement !== $('batch-size')) $('batch-size').value = state.settings.batchSize;
  if (document.activeElement !== $('min-spacing')) $('min-spacing').value = state.settings.minSpacingHours;
  if (document.activeElement !== $('hourly-limit')) $('hourly-limit').value = state.settings.hourlySendLimit;
  if (document.activeElement !== $('daily-limit-global')) $('daily-limit-global').value = state.settings.dailySendLimit;
}

function phaseClass(phase) {
  return ['analysing', 'selecting', 'scheduling', 'distributing', 'monitoring', 'paused', 'completed', 'error'].includes(phase)
    ? phase
    : '';
}

function applyEngine(engine) {
  $('engine-label').textContent = engine.label || 'Monitoring';
  $('engine-message').textContent = engine.message || 'Monitoring paid campaigns for the next eligible window.';
  const phase = $('engine-phase');
  phase.textContent = engine.phase || 'idle';
  phase.className = `badge ${phaseClass(engine.phase)}`;
  const orb = document.querySelector('.orb');
  if (orb) orb.style.animationPlayState = state.visualsPaused || phaseClass(engine.phase) === 'paused' ? 'paused' : 'running';

  const campaign = engine.campaign;
  $('engine-campaign').textContent = campaign
    ? `${campaign.title} · ${campaign.packageName} · ${formatNumber(campaign.uniqueReached)}/${formatNumber(campaign.targetReach)} unique recipients`
    : 'No campaign is being processed right now.';

  const decision = engine.decision;
  if (decision) {
    $('decision-time').textContent = relative(decision.at);
    $('decision-headline').textContent = decision.headline || 'Batch decision recorded.';
    $('decision-evaluated').textContent = compact(decision.evaluated);
    $('decision-eligible').textContent = compact(decision.eligible);
    $('decision-selected').textContent = compact(decision.batchSize);
    $('decision-excluded').textContent = compact(decision.excluded);
    const list = $('decision-reasons');
    list.replaceChildren();
    for (const reason of decision.reasons || []) list.append(el('li', '', reason));
  } else {
    $('decision-time').textContent = '—';
    $('decision-headline').textContent = 'Waiting for a paid campaign to evaluate.';
    for (const id of ['decision-evaluated', 'decision-eligible', 'decision-selected', 'decision-excluded']) $(id).textContent = '0';
    $('decision-reasons').replaceChildren();
  }

  if (decision?.nextBatchAt) $('next-batch').textContent = formatDate(decision.nextBatchAt);
  else if (engine.lastBatch?.nextBatchAt) $('next-batch').textContent = formatDate(engine.lastBatch.nextBatchAt);
  else $('next-batch').textContent = '—';
  $('last-batch').textContent = engine.lastBatch
    ? `${formatTime(engine.lastBatch.at)} · ${formatNumber(engine.lastBatch.sent)} sent`
    : '—';

  const events = engine.events || [];
  $('feed-count').textContent = `${events.length} event${events.length === 1 ? '' : 's'}`;
  const feed = $('engine-feed');
  if (!events.length) {
    feed.replaceChildren(el('p', 'empty', 'Waiting for engine events…'));
  } else {
    feed.replaceChildren();
    for (const event of events.slice(0, 12)) {
      const item = el('div', `feed-item ${event.kind || ''}`);
      item.append(el('time', '', formatTime(event.at)));
      item.append(el('p', '', event.message));
      feed.append(item);
    }
  }

  const newest = events[0];
  if (newest && newest.id !== state.lastEventId) {
    state.lastEventId = newest.id;
    if (['selection', 'batch', 'receipt'].includes(newest.kind)) globe.pulseDispatch();
  }
  globe.setEngine(engine);
}

function metric(value, label, hint = '') {
  const card = el('div', 'metric');
  card.append(el('b', '', compact(value)));
  card.append(el('span', '', label));
  if (hint) card.append(el('small', '', hint));
  return card;
}

function renderMetrics(data) {
  const intel = data.intelligence || {};
  const counts = intel.counts || {};
  const deliveries = intel.deliveries || {};
  const campaigns = intel.campaigns || {};
  const groups = intel.groups || {};
  const queue = data.queue?.counts || {};
  const queuePending = number(queue.pending) + number(queue.processing);
  const grid = $('metric-grid');
  grid.replaceChildren(
    metric(counts.totalRecipients, 'Registered recipients', 'From Turso audience records'),
    metric(counts.subscribed, 'Opted in', 'Explicit START subscribers'),
    metric(counts.eligible, 'Messageable now', 'Passes STOP and frequency gates'),
    metric(counts.approved, 'Approved', `${formatNumber(counts.approvalPending)} pending review`),
    metric(groups.active, 'Active groups', `${formatNumber(groups.authorized)} authorised for ads`),
    metric(deliveries.individualSent, 'Individual sends', `${formatNumber(deliveries.individualToday)} today`),
    metric(deliveries.delivered, 'Confirmed deliveries', `${formatNumber(deliveries.read)} read receipts`),
    metric(deliveries.clicks, 'Tracked clicks', 'Website advertisement clicks'),
    metric(deliveries.failed, 'Failed sends', 'Recorded delivery failures'),
    metric(campaigns.active, 'Active campaigns', `${formatNumber(campaigns.total)} total paid`),
    metric(queuePending, 'Queue pending', `${formatNumber(queue.published)} published`),
    metric(deliveries.views, 'Status views', 'Only observed Status views; not inferred'),
  );
}

function renderDailyChart(intel) {
  const container = $('daily-chart');
  const rows = intel?.daily || [];
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const days = [];
  const now = new Date();
  for (let offset = 13; offset >= 0; offset -= 1) {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
    const key = day.toISOString().slice(0, 10);
    days.push({ key, day, ...(byDay.get(key) || { sent: 0, delivered: 0, clicks: 0 }) });
  }
  const hasData = days.some((day) => number(day.sent) || number(day.delivered) || number(day.clicks));
  if (!hasData) {
    container.replaceChildren(el('p', 'chart-empty', 'No recipient distribution has been recorded yet.'));
    return;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const width = 760;
  const height = 240;
  const left = 38;
  const right = 10;
  const top = 16;
  const bottom = 30;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const max = Math.max(1, ...days.map((day) => number(day.sent)));
  const maxClicks = Math.max(1, ...days.map((day) => number(day.clicks)));
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Recipient messages sent, delivered and clicks over the last 14 days');

  for (let index = 0; index <= 3; index += 1) {
    const y = top + (plotHeight / 3) * index;
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', left);
    line.setAttribute('x2', width - right);
    line.setAttribute('y1', y);
    line.setAttribute('y2', y);
    line.setAttribute('stroke', 'rgba(148,163,184,.10)');
    svg.append(line);
    const label = document.createElementNS(NS, 'text');
    label.setAttribute('x', 0);
    label.setAttribute('y', y + 3);
    label.setAttribute('fill', '#5e6e84');
    label.setAttribute('font-size', '9');
    label.textContent = compact(Math.round(max - (max / 3) * index));
    svg.append(label);
  }

  const slot = plotWidth / days.length;
  const barWidth = Math.max(5, slot * 0.42);
  const points = [];
  days.forEach((day, index) => {
    const sent = number(day.sent);
    const delivered = number(day.delivered);
    const clicks = number(day.clicks);
    const x = left + slot * index + (slot - barWidth) / 2;
    const barHeight = (sent / max) * plotHeight;
    const group = document.createElementNS(NS, 'g');
    const title = document.createElementNS(NS, 'title');
    title.textContent = `${day.key}: ${sent} sent, ${delivered} delivered, ${clicks} clicks`;
    group.append(title);
    const bar = document.createElementNS(NS, 'rect');
    bar.setAttribute('x', x);
    bar.setAttribute('y', top + plotHeight - barHeight);
    bar.setAttribute('width', barWidth);
    bar.setAttribute('height', Math.max(barHeight, sent ? 2 : 0));
    bar.setAttribute('rx', 3);
    bar.setAttribute('fill', 'rgba(100,230,212,.62)');
    group.append(bar);
    if (delivered) {
      const deliveredHeight = (delivered / max) * plotHeight;
      const overlay = document.createElementNS(NS, 'rect');
      overlay.setAttribute('x', x);
      overlay.setAttribute('y', top + plotHeight - deliveredHeight);
      overlay.setAttribute('width', barWidth);
      overlay.setAttribute('height', Math.max(deliveredHeight, 2));
      overlay.setAttribute('rx', 3);
      overlay.setAttribute('fill', 'rgba(110,168,254,.86)');
      group.append(overlay);
    }
    if (clicks) {
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('cx', x + barWidth / 2);
      dot.setAttribute('cy', top + plotHeight - (clicks / maxClicks) * plotHeight);
      dot.setAttribute('r', 2.2);
      dot.setAttribute('fill', '#f3c969');
      group.append(dot);
    }
    svg.append(group);
    points.push([
      left + slot * index + slot / 2,
      top + plotHeight - (delivered / max) * plotHeight,
    ]);
    if (index % 2 === 0 || index === days.length - 1) {
      const label = document.createElementNS(NS, 'text');
      label.setAttribute('x', left + slot * index + slot / 2);
      label.setAttribute('y', height - 8);
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('fill', '#5e6e84');
      label.setAttribute('font-size', '9');
      label.textContent = day.day.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
      svg.append(label);
    }
  });
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'rgba(110,168,254,.85)');
  path.setAttribute('stroke-width', '1.5');
  svg.append(path);
  container.replaceChildren(svg);
}

function renderPackages(intel) {
  const container = $('package-list');
  const packages = intel?.campaigns?.packages || [];
  if (!packages.length) {
    container.replaceChildren(el('p', 'empty-state', 'No paid campaign performance is available yet.'));
    return;
  }
  container.replaceChildren();
  for (const item of packages) {
    const card = el('div', 'package');
    const top = el('div', 'package-top');
    top.append(el('b', '', item.name));
    top.append(el('span', '', `${formatNumber(item.active)} active · ${formatNumber(item.campaigns)} total`));
    card.append(top);
    const progress = el('div', 'package-progress');
    const fill = el('i');
    const ratio = item.target > 0 ? Math.min(1, item.reached / item.target) : 0;
    fill.style.width = `${Math.round(ratio * 100)}%`;
    progress.append(fill);
    card.append(progress);
    const meta = el('div', 'package-meta');
    meta.append(el('span', '', `${formatNumber(item.reached)} / ${formatNumber(item.target)} reached`));
    meta.append(el('span', '', `${formatNumber(item.sent)} sent`));
    meta.append(el('span', '', `${formatNumber(item.delivered)} delivered`));
    meta.append(el('span', '', `${formatNumber(item.read)} read`));
    card.append(meta);
    container.append(card);
  }
}

function renderLifecycle(engine, intel) {
  const container = $('lifecycle');
  const decision = engine.decision;
  const last = engine.lastBatch;
  const selected = decision?.batchSize || 0;
  const evaluating = engine.phase === 'analysing' || engine.phase === 'selecting';
  const distributing = engine.phase === 'distributing';
  const confirmed = number(engine.stats?.delivered) || number(intel?.deliveries?.delivered);
  const stages = [
    { label: 'Campaign identified', detail: engine.campaign ? `${engine.campaign.packageName} · ${engine.campaign.title}` : 'No campaign in cycle', state: engine.campaign ? 'done' : 'pending' },
    { label: 'Recipient pool evaluated', detail: decision ? `${formatNumber(decision.evaluated)} records evaluated` : 'Waiting for the next paid campaign', state: decision ? 'done' : evaluating ? 'active' : 'pending' },
    { label: 'Frequency and opt-out gate', detail: decision ? `${formatNumber(decision.eligible)} passed · ${formatNumber(decision.excluded)} excluded` : 'Server-side safeguards', state: decision ? 'done' : evaluating ? 'active' : 'pending' },
    { label: 'Batch selected', detail: decision ? `${formatNumber(selected)} selected for this cycle` : 'No selection yet', state: decision ? 'done' : 'pending' },
    { label: 'Messages queued', detail: last ? `${formatNumber(last.sent + last.failed + last.skipped)} records in last batch` : distributing ? 'Submitting controlled batch' : 'No batch queued', state: last || distributing ? 'done' : 'pending' },
    { label: 'Submitted to WhatsApp', detail: last ? `${formatNumber(last.sent)} sent · ${formatNumber(last.failed)} failed` : distributing ? 'In progress' : 'Awaiting dispatch', state: last?.sent ? 'done' : distributing ? 'active' : 'pending' },
    { label: 'Delivery confirmations', detail: confirmed ? `${formatNumber(confirmed)} confirmed deliveries` : 'No confirmations yet', state: confirmed ? 'done' : last?.sent ? 'active' : 'pending' },
    { label: 'Analytics updated', detail: last ? `Recorded ${formatTime(last.at)}` : 'Updates after each real batch', state: last ? 'done' : 'pending' },
  ];
  container.replaceChildren();
  for (const stage of stages) {
    const row = el('div', `stage ${stage.state}`);
    row.append(el('span', 'stage-dot'));
    const copy = el('div');
    copy.append(el('p', '', stage.label));
    copy.append(el('span', '', stage.detail));
    row.append(copy);
    container.append(row);
  }
}

function renderChannelMix(intel) {
  const container = $('channel-mix');
  const deliveries = intel?.deliveries || {};
  const groups = intel?.groups || {};
  const rows = [
    ['Individual recipients', deliveries.individualSent || 0],
    ['Authorised groups', groups.posts || 0],
    ['Status broadcasts', deliveries.statusSent || 0],
  ];
  container.replaceChildren();
  for (const [label, value] of rows) {
    const row = el('div', 'channel-row');
    row.append(el('span', '', label));
    row.append(el('b', '', compact(value)));
    container.append(row);
  }
  const note = el('p', 'fine', 'Only successful sends are counted. Group posts and Status are separate from individual reach.');
  container.append(note);
}

function renderNetworkHealth(data) {
  const intel = data.intelligence || {};
  const deliveries = intel.deliveries || {};
  const counts = intel.counts || {};
  const connection = data.connection || {};
  const queue = data.queue?.counts || {};
  const sent = number(deliveries.individualSent);
  const delivered = number(deliveries.delivered);
  const read = number(deliveries.read);
  const failed = number(deliveries.failed);
  const deliveryRate = sent ? Math.round((delivered / sent) * 100) : 0;
  const readRate = delivered ? Math.round((read / delivered) * 100) : 0;
  const failureRate = sent + failed ? Math.round((failed / (sent + failed)) * 100) : 0;
  const container = $('network-health');
  container.replaceChildren();
  const row = (label, value, tone = '') => {
    const item = el('div', 'health-row');
    item.append(el('span', '', label));
    item.append(el('b', tone, value));
    container.append(item);
  };
  row('WhatsApp link', connection.status || 'unknown', connection.status === 'connected' ? 'good' : 'warn');
  row('Messageable', `${formatNumber(counts.eligible)} recipients without STOP`, counts.eligible ? 'good' : 'warn');
  row('Approval queue', `${formatNumber(counts.approvalPending)} pending`, number(counts.approvalPending) ? 'warn' : 'good');
  row('Queue pending', `${formatNumber(number(queue.pending) + number(queue.processing))} submissions`, number(queue.pending) ? 'warn' : 'good');
  row('Delivery rate', sent ? `${deliveryRate}%` : 'No sends yet', sent ? 'good' : '');
  row('Read rate', delivered ? `${readRate}%` : 'No confirmations yet', delivered ? 'good' : '');
  row('Failure rate', sent + failed ? `${failureRate}%` : 'No attempts yet', failureRate > 20 ? 'bad' : failureRate ? 'warn' : 'good');
  row('Engine phase', data.engine?.label || 'Monitoring', data.engine?.phase === 'error' ? 'bad' : 'good');
}

function renderQueue(data) {
  const queue = data.queue;
  const error = data.queueError;
  const errorNode = $('queue-error');
  errorNode.hidden = !error;
  errorNode.textContent = error || '';
  $('worker-label').textContent = data.processor?.workerId ? `worker ${String(data.processor.workerId).slice(-8)}` : 'worker';
  const current = data.processor?.current;
  $('current').textContent = current
    ? `Processing ${current.title || 'submission'} · ${formatNumber(current.processed)}/${formatNumber(current.total)} records.`
    : 'Engine is monitoring for the next paid campaign.';
  const container = $('queue-rows');
  const recent = queue?.recent || [];
  if (!queue) {
    container.replaceChildren(el('p', 'empty-state', 'Queue data is unavailable right now.'));
    return;
  }
  if (!recent.length) {
    container.replaceChildren(el('p', 'empty-state', 'No submissions are waiting. Paid campaigns will appear here automatically.'));
    return;
  }
  const table = el('table');
  const head = el('thead');
  const headRow = el('tr');
  for (const label of ['Campaign', 'Status', 'Attempts', 'Submitted', 'Action']) headRow.append(el('th', '', label));
  head.append(headRow);
  table.append(head);
  const body = el('tbody');
  for (const item of recent.slice(0, 12)) {
    const row = el('tr');
    const campaign = el('td');
    campaign.append(el('div', '', item.title || 'Submission'));
    campaign.append(el('div', 'sub', item.id ? `ID ${String(item.id).slice(0, 8)}…` : ''));
    row.append(campaign);
    const status = el('td');
    status.append(el('span', `status-chip ${item.status || ''}`, item.status || 'unknown'));
    row.append(status);
    row.append(el('td', '', formatNumber(item.attempts)));
    row.append(el('td', '', formatDate(item.submittedAt)));
    const action = el('td');
    if (item.status === 'failed' || item.status === 'cancelled') {
      const button = el('button', 'ghost row-actions', 'Requeue');
      button.dataset.requeue = item.id;
      action.append(button);
    } else {
      action.append(el('span', 'fine', '—'));
    }
    row.append(action);
    body.append(row);
  }
  table.append(body);
  container.replaceChildren(table);
}

async function loadAudience() {
  try {
    const data = await api('/owner/audience');
    state.audience = data;
    renderAudience(data);
  } catch (error) {
    $('recipient-rows').replaceChildren(el('p', 'empty-state', error.message));
  }
}

function renderAudience(data) {
  const recipients = data.recipients || [];
  const counts = data.counts || {};
  const pending = recipients.filter((recipient) => recipient.approvalStatus === 'pending');
  $('approval-count').textContent = `${formatNumber(counts.approvalPending ?? pending.length)} pending`;
  const container = $('recipient-rows');
  if (!pending.length) {
    container.replaceChildren(el('p', 'empty-state', 'No recipient approvals are pending.'));
    return;
  }
  const table = el('table');
  const head = el('thead');
  const headRow = el('tr');
  for (const label of ['Recipient', 'Consent', 'Requested', 'Action']) headRow.append(el('th', '', label));
  head.append(headRow);
  table.append(head);
  const body = el('tbody');
  for (const recipient of pending.slice(0, 40)) {
    const row = el('tr');
    const person = el('td');
    person.append(el('div', '', maskPhone(recipient.phone)));
    person.append(el('div', 'sub', recipient.displayName || 'WhatsApp opt-in'));
    row.append(person);
    const consent = el('td');
    consent.append(el('span', `status-chip ${recipient.consentStatus || ''}`, recipient.consentStatus || 'unknown'));
    row.append(consent);
    row.append(el('td', '', relative(recipient.subscribedAt || recipient.firstInteractedAt)));
    const action = el('td');
    const approve = el('button', 'primary small', 'Approve');
    approve.dataset.phone = recipient.phone;
    approve.dataset.approve = 'true';
    const reject = el('button', 'danger small', 'Reject');
    reject.dataset.phone = recipient.phone;
    reject.dataset.approve = 'false';
    const wrap = el('div', 'row-actions');
    wrap.append(approve, reject);
    action.append(wrap);
    row.append(action);
    body.append(row);
  }
  table.append(body);
  container.replaceChildren(table);
}

async function loadGroups() {
  try {
    const data = await api('/owner/groups');
    state.groups = data;
    renderGroups(data);
  } catch (error) {
    $('group-rows').replaceChildren(el('p', 'empty-state', error.message));
  }
}

function renderGroups(data) {
  const groups = data.groups || [];
  const authorized = groups.filter((group) => group.authorized).length;
  $('group-count').textContent = `${formatNumber(authorized)} / ${formatNumber(groups.length)} authorised`;
  const container = $('group-rows');
  if (!groups.length) {
    container.replaceChildren(el('p', 'empty-state', 'No groups discovered yet. Groups appear after the WhatsApp connection syncs.'));
    return;
  }
  const table = el('table');
  const head = el('thead');
  const headRow = el('tr');
  for (const label of ['Group', 'Members', 'Status', 'Action']) headRow.append(el('th', '', label));
  head.append(headRow);
  table.append(head);
  const body = el('tbody');
  for (const group of groups.slice(0, 40)) {
    const row = el('tr');
    const name = el('td');
    name.append(el('div', '', group.name || 'Unnamed group'));
    name.append(el('div', 'sub', group.authorized ? 'Advertising destination' : 'Not approved for ads'));
    row.append(name);
    row.append(el('td', '', formatNumber(group.memberCount)));
    const status = el('td');
    status.append(el('span', `status-chip ${group.authorized ? 'approved' : 'pending'}`, group.authorized ? 'authorised' : 'pending'));
    row.append(status);
    const action = el('td');
    const button = el('button', `ghost small ${group.authorized ? 'danger' : 'primary'}`, group.authorized ? 'Disable ads' : 'Authorise ads');
    button.dataset.groupId = group.whatsappGroupId || group.id;
    button.dataset.authorized = group.authorized ? 'false' : 'true';
    button.dataset.promotions = group.authorized ? 'false' : 'true';
    action.append(button);
    row.append(action);
    body.append(row);
  }
  table.append(body);
  container.replaceChildren(table);
}

function detailItem(label, value) {
  const item = el('div', 'detail-item');
  item.append(el('span', '', label));
  item.append(el('b', '', value === undefined || value === null || value === '' ? '—' : String(value)));
  return item;
}

async function loadParticipants() {
  const container = $('participant-rows');
  if (!container) return;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(state.participantQuery)) {
    if (value !== '' && value !== null && value !== undefined) params.set(key, String(value));
  }
  try {
    const data = await api(`/owner/participants?${params.toString()}`);
    state.participants = data;
    renderParticipants(data);
  } catch (error) {
    container.replaceChildren(el('p', 'empty-state', error.message));
  }
}

function renderParticipants(data) {
  const people = data.participants || [];
  const counts = data.counts || {};
  const pagination = data.pagination || { page: 1, pages: 1, total: people.length };
  $('participant-count').textContent = `${formatNumber(counts.total ?? pagination.total)} participants`;
  $('participant-summary').textContent =
    `${formatNumber(counts.multiGroup)} in multiple groups · ${formatNumber(counts.newLast7Days)} new this week · ` +
    `${formatNumber(counts.eligible)} messageable for private ads · ${formatNumber(counts.unsubscribed)} unsubscribed`;

  const select = $('participant-group');
  const directory = data.directory || [];
  const signature = directory.map((group) => `${group.whatsappGroupId}:${group.participantCount}`).join('|');
  if (select.dataset.signature !== signature) {
    const current = select.value;
    select.replaceChildren();
    const all = el('option', '', 'All groups');
    all.value = '';
    select.append(all);
    for (const group of directory) {
      const option = el('option', '', `${group.name || 'Group'} (${formatNumber(group.participantCount)})`);
      option.value = group.whatsappGroupId;
      select.append(option);
    }
    select.value = current;
    select.dataset.signature = signature;
  }

  const container = $('participant-rows');
  if (!people.length) {
    container.replaceChildren(
      el('p', 'empty-state', 'No participants match this view. Participants appear after the next group sync.'),
    );
  } else {
    const table = el('table');
    const head = el('thead');
    const headRow = el('tr');
    for (const label of ['Participant', 'Groups', 'Private ads', 'Last seen', 'Intro', 'Ads']) {
      headRow.append(el('th', '', label));
    }
    head.append(headRow);
    table.append(head);
    const body = el('tbody');
    for (const participant of people) {
      const row = el('tr');
      const person = el('td');
      const open = el('button', 'ghost small', participant.displayName || 'WhatsApp participant');
      open.dataset.participantId = participant.id;
      person.append(open);
      person.append(
        el('div', 'sub', participant.phoneAvailable ? participant.phone : 'LID only · no phone exposed'),
      );
      row.append(person);

      const groups = el('td');
      groups.append(el('div', '', formatNumber(participant.groupCount)));
      groups.append(
        el('div', 'sub', (participant.groups || []).slice(0, 2).map((group) => group.name).join(', ') || '—'),
      );
      row.append(groups);

      const consent = el('td');
      const consentLabel =
        participant.consentStatus === 'subscribed'
          ? 'opted in'
          : participant.consentStatus === 'unsubscribed'
            ? 'STOP'
            : 'messageable';
      consent.append(
        el('span', `status-chip ${participant.consentStatus === 'subscribed' ? 'approved' : participant.consentStatus === 'unsubscribed' ? 'rejected' : 'pending'}`, consentLabel),
      );
      row.append(consent);

      row.append(el('td', '', relative(participant.lastSeenAt)));
      const intro = el('td');
      intro.append(el('span', `status-chip ${participant.intro?.status || 'pending'}`, participant.intro?.sent ? participant.intro.status : 'not sent'));
      row.append(intro);
      row.append(el('td', '', formatNumber(participant.advertisementsReceived)));
      body.append(row);
    }
    table.append(body);
    container.replaceChildren(table);
  }

  $('participant-page').textContent = `Page ${formatNumber(pagination.page)} of ${formatNumber(pagination.pages)}`;
  $('participant-prev').disabled = pagination.page <= 1;
  $('participant-next').disabled = pagination.page >= pagination.pages;
}

async function showParticipant(id) {
  const panel = $('participant-detail');
  try {
    const data = await api(`/owner/participants?id=${encodeURIComponent(id)}`);
    const person = data.participant || {};
    panel.replaceChildren();
    const head = el('div', 'section-head');
    const copy = el('div');
    copy.append(el('p', 'eyebrow', 'Participant detail'));
    copy.append(el('h3', '', person.displayName || 'WhatsApp participant'));
    head.append(copy);
    const close = el('button', 'ghost small', 'Close');
    close.dataset.closeParticipant = 'true';
    head.append(close);
    panel.append(head);

    const grid = el('div', 'detail-grid');
    grid.append(detailItem('Phone', person.phoneAvailable ? person.phone : 'LID only'));
    grid.append(detailItem('Record status', person.status));
    grid.append(
      detailItem(
        'Private ads',
        person.consentStatus === 'unsubscribed' ? 'stopped' : 'messageable',
      ),
    );
    grid.append(detailItem('Groups', formatNumber(person.groupCount)));
    grid.append(detailItem('First seen', formatDate(person.firstSeenAt)));
    grid.append(detailItem('Last seen', relative(person.lastSeenAt)));
    grid.append(
      detailItem(
        'Introduction',
        `${person.intro?.status || 'pending'}${person.intro?.sentAt ? ` · ${relative(person.intro.sentAt)}` : ''}`,
      ),
    );
    grid.append(detailItem('Advertisements', formatNumber(person.advertisementsReceived)));
    panel.append(grid);

    if ((data.groups || []).length) {
      const groups = el('div', 'detail-grid');
      for (const group of data.groups) {
        groups.append(
          detailItem(
            group.name,
            group.status === 'active'
              ? `Member${group.isAdmin ? ' · admin' : ''}`
              : `Left ${relative(group.leftAt)}`,
          ),
        );
      }
      panel.append(groups);
    }

    if ((data.deliveries || []).length) {
      const deliveries = el('div', 'detail-grid');
      for (const delivery of data.deliveries.slice(0, 6)) {
        deliveries.append(
          detailItem(
            formatDate(delivery.sentAt),
            `${delivery.status}${delivery.readAt ? ' · read' : delivery.deliveredAt ? ' · delivered' : ''}`,
          ),
        );
      }
      panel.append(deliveries);
    }
    panel.hidden = false;
  } catch (error) {
    panel.hidden = true;
    showToast(error.message, 'error');
  }
}

function formSettings() {
  return {
    autoApprove: $('auto-approve').checked,
    dailyAdLimit: Math.max(0, Math.min(10, number($('daily-limit').value))),
    weeklyAdLimit: Math.max(1, Math.min(20, number($('weekly-limit').value))),
    batchSize: Math.max(1, Math.min(100, number($('batch-size').value))),
    minSpacingHours: Math.max(1, Math.min(168, number($('min-spacing').value))),
    hourlySendLimit: Math.max(5, Math.min(300, number($('hourly-limit').value))),
    dailySendLimit: Math.max(50, Math.min(2000, number($('daily-limit-global').value))),
  };
}

async function saveSettings(overrides = {}) {
  if (state.savingSettings) return;
  state.savingSettings = true;
  $('auto-approve').disabled = true;
  $('save-settings').disabled = true;
  try {
    const result = await api('/owner/settings', {
      method: 'POST',
      body: JSON.stringify({ ...formSettings(), ...overrides }),
    });
    state.settings = { ...formSettings(), ...(result.settings || {}) };
    $('settings-note').hidden = false;
    $('settings-note').textContent = state.settings.autoApprove
      ? 'Auto Approve is ON. New eligible opt-ins and groups are approved under the configured rules.'
      : 'Auto Approve is OFF. New opt-ins and groups will wait for review.';
    showToast('Distribution controls saved.');
    await refresh();
    await loadAudience();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.savingSettings = false;
    $('auto-approve').disabled = false;
    $('save-settings').disabled = false;
    if (state.settings) applySettings({ settings: state.settings });
  }
}

async function queueAction(id) {
  try {
    await api('/owner/requeue', { method: 'POST', body: JSON.stringify({ id }) });
    showToast('Submission returned to the queue.');
    await refresh();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function approveRecipient(phone, approve) {
  try {
    await api('/owner/audience/approve', {
      method: 'POST',
      body: JSON.stringify({ phone, approve }),
    });
    showToast(approve ? 'Recipient approved for distribution.' : 'Recipient approval withdrawn.');
    await Promise.all([refresh(), loadAudience()]);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function toggleGroup(groupId, authorized, allowsPromotions) {
  try {
    await api('/owner/groups/authorize', {
      method: 'POST',
      body: JSON.stringify({ whatsappGroupId: groupId, authorized, allowsPromotions }),
    });
    showToast(authorized ? 'Group authorised for advertising.' : 'Group advertising disabled.');
    await Promise.all([refresh(), loadGroups()]);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function initGlobe() {
  const canvas = $('globe-canvas');
  const container = $('globe-wrap');
  const fallback = $('globe-fallback');
  const fallbackApi = {
    fallback: true,
    update(nodes = []) {
      $('globe-total').textContent = compact(state.command?.network?.total || nodes.length);
      $('globe-eligible').textContent = compact(state.command?.network?.eligible || 0);
      $('globe-sampled').textContent = compact(nodes.length);
    },
    setPaused() {},
    setMode() {},
    setEngine() {},
    pulseDispatch() {},
    dispose() {},
  };
  if (!THREE) {
    fallback.hidden = false;
    return fallbackApi;
  }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (error) {
    console.warn('WebGL is unavailable; using the network fallback.', error);
    fallback.hidden = false;
    return fallbackApi;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0, 3.4);
  const world = new THREE.Group();
  scene.add(world);

  scene.add(new THREE.AmbientLight(0xa8d8ff, 0.7));
  const key = new THREE.DirectionalLight(0x8ee8ff, 1.15);
  key.position.set(3, 2.5, 4);
  scene.add(key);
  const rim = new THREE.PointLight(0x2dd4bf, 1.2, 8);
  rim.position.set(-3, -1.5, 2);
  scene.add(rim);

  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(1, 72, 72),
    new THREE.MeshPhongMaterial({
      color: 0x07131f,
      emissive: 0x03121d,
      specular: 0x1b5f70,
      shininess: 54,
      transparent: true,
      opacity: 0.98,
    }),
  );
  world.add(globe);

  const wire = new THREE.Mesh(
    new THREE.SphereGeometry(1.005, 36, 24),
    new THREE.MeshBasicMaterial({ color: 0x2f7c8b, wireframe: true, transparent: true, opacity: 0.11 }),
  );
  world.add(wire);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.09, 64, 64),
    new THREE.MeshBasicMaterial({ color: 0x36d9d0, transparent: true, opacity: 0.025, side: THREE.BackSide }),
  );
  world.add(atmosphere);

  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x48c7c8, transparent: true, opacity: 0.09 });
  for (const latitude of [-60, -30, 0, 30, 60]) {
    const y = Math.sin((latitude * Math.PI) / 180);
    const radius = Math.cos((latitude * Math.PI) / 180);
    const points = [];
    for (let index = 0; index < 96; index += 1) {
      const angle = (index / 96) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }
    world.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), lineMaterial));
  }
  for (let longitude = 0; longitude < 180; longitude += 30) {
    const points = [];
    const angle = (longitude * Math.PI) / 180;
    for (let index = 0; index < 96; index += 1) {
      const theta = (index / 96) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(theta) * Math.cos(angle), Math.sin(theta), Math.cos(theta) * Math.sin(angle)));
    }
    world.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), lineMaterial));
  }

  const starGeometry = new THREE.BufferGeometry();
  const starPositions = [];
  for (let index = 0; index < 340; index += 1) {
    const radius = 5.5 + Math.random() * 4;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPositions.push(
      Math.sin(phi) * Math.cos(theta) * radius,
      Math.cos(phi) * radius,
      Math.sin(phi) * Math.sin(theta) * radius,
    );
  }
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({ color: 0x6b8cae, size: 0.016, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  scene.add(stars);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256;
  glowCanvas.height = 256;
  const glowContext = glowCanvas.getContext('2d');
  const gradient = glowContext.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(100,230,212,.45)');
  gradient.addColorStop(0.32, 'rgba(52,211,243,.13)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  glowContext.fillStyle = gradient;
  glowContext.fillRect(0, 0, 256, 256);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(glowCanvas),
      color: 0x64e6d4,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.set(3.8, 3.8, 1);
  scene.add(glow);

  const maxNodes = 1400;
  const nodeGeometry = new THREE.SphereGeometry(0.012, 7, 7);
  const nodeMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const nodeMesh = new THREE.InstancedMesh(nodeGeometry, nodeMaterial, maxNodes);
  nodeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  nodeMesh.count = 0;
  world.add(nodeMesh);

  const arcGroup = new THREE.Group();
  world.add(arcGroup);
  const pulseGroup = new THREE.Group();
  world.add(pulseGroup);
  const pulseGeometry = new THREE.SphereGeometry(0.017, 6, 6);
  const pulses = [];
  for (let index = 0; index < 12; index += 1) {
    const pulse = new THREE.Mesh(
      pulseGeometry,
      new THREE.MeshBasicMaterial({
        color: 0xa7fff1,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    pulse.visible = false;
    pulseGroup.add(pulse);
    pulses.push(pulse);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const positions = new Map();
  let nodeData = [];
  let arcs = [];
  let selectedSignature = '';
  let mode = 'network';
  let paused = reducedMotion;
  let pulseUntil = 0;
  let engine = {};
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let frame = 0;
  let disposed = false;

  function positionForKey(key) {
    let hash = 2166136261;
    const text = String(key || '');
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    const a = (hash & 0xffff) / 0xffff;
    const b = ((hash >>> 8) & 0xffff) / 0xffff;
    const phi = Math.acos(1 - 2 * a);
    const theta = b * Math.PI * 2;
    const radius = 1.018;
    return new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta) * radius,
      Math.cos(phi) * radius,
      Math.sin(phi) * Math.sin(theta) * radius,
    );
  }

  function applyNodes(nodes) {
    nodeData = nodes;
    const limit = Math.min(nodes.length, maxNodes);
    nodeMesh.count = limit;
    positions.clear();
    for (let index = 0; index < limit; index += 1) {
      const node = nodes[index];
      const position = positionForKey(node.key);
      positions.set(node.key, position);
      dummy.position.copy(position);
      let scale = 1;
      if (mode === 'eligibility') {
        color.setHex(node.eligible ? 0x64e6d4 : 0x223247);
        scale = node.eligible ? 1.15 : 0.65;
      } else if (mode === 'activity') {
        if (node.recent) {
          color.setHex(0x6ea8fe);
          scale = 1.2;
        } else if (node.eligible) {
          color.setHex(0x64e6d4);
          scale = 0.95;
        } else {
          color.setHex(0x294154);
          scale = 0.7;
        }
      } else if (node.selected) {
        color.setHex(0xf3c969);
        scale = 2.25;
      } else if (node.eligible) {
        color.setHex(0x64e6d4);
        scale = 1.12;
      } else if (node.recent) {
        color.setHex(0x6ea8fe);
        scale = 0.95;
      } else {
        color.setHex(0x34506a);
        scale = 0.72;
      }
      if (node.selected) {
        color.setHex(0xf3c969);
        scale = 2.25;
      }
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      nodeMesh.setMatrixAt(index, dummy.matrix);
      nodeMesh.setColorAt(index, color);
    }
    nodeMesh.instanceMatrix.needsUpdate = true;
    if (nodeMesh.instanceColor) nodeMesh.instanceColor.needsUpdate = true;
    rebuildArcs();
  }

  function disposeArcs() {
    for (const line of arcs) {
      arcGroup.remove(line);
      line.geometry.dispose();
      line.material.dispose();
    }
    arcs = [];
  }

  function rebuildArcs() {
    const selected = nodeData.filter((node) => node.selected).slice(0, 36);
    const signature = selected.map((node) => node.key).join('|');
    if (signature === selectedSignature) return;
    selectedSignature = signature;
    disposeArcs();
    const hub = new THREE.Vector3(0, 1.34, 0);
    for (const node of selected) {
      const start = positions.get(node.key);
      if (!start) continue;
      const control = start.clone().lerp(hub, 0.5).normalize().multiplyScalar(1.46);
      const curve = new THREE.QuadraticBezierCurve3(start, control, hub);
      const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(34));
      const material = new THREE.LineBasicMaterial({
        color: 0x64e6d4,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geometry, material);
      arcGroup.add(line);
      arcs.push(line);
    }
  }

  function frameLoop() {
    if (disposed) return;
    frame = requestAnimationFrame(frameLoop);
    const now = performance.now();
    if (!paused) {
      world.rotation.y += 0.00042;
      const active = engine.phase === 'distributing' || now < pulseUntil;
      for (let index = 0; index < pulses.length; index += 1) {
        const pulse = pulses[index];
        if (!active || !arcs.length) {
          pulse.visible = false;
          continue;
        }
        pulse.visible = true;
        const curve = arcs[index % arcs.length];
        const source = curve.geometry.attributes.position;
        const pointIndex = Math.floor((((now * 0.00022 + index / pulses.length) % 1) * (source.count - 1)));
        const point = new THREE.Vector3().fromBufferAttribute(source, pointIndex);
        pulse.position.copy(point);
      }
    } else {
      for (const pulse of pulses) pulse.visible = false;
    }
    renderer.render(scene, camera);
  }

  function resize() {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  canvas.addEventListener('pointerdown', (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    world.rotation.y += (event.clientX - lastX) * 0.006;
    world.rotation.x = Math.max(-0.55, Math.min(0.55, world.rotation.x + (event.clientY - lastY) * 0.004));
    lastX = event.clientX;
    lastY = event.clientY;
  });
  const endDrag = () => {
    dragging = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      camera.position.z = Math.max(2.25, Math.min(5.3, camera.position.z + event.deltaY * 0.0012));
    },
    { passive: false },
  );

  frameLoop();
  return {
    fallback: false,
    update(nodes, nextEngine) {
      engine = nextEngine || {};
      applyNodes(nodes || []);
    },
    setEngine(nextEngine) {
      engine = nextEngine || {};
    },
    setPaused(value) {
      paused = Boolean(value);
    },
    setMode(nextMode) {
      mode = nextMode;
      applyNodes(nodeData);
    },
    pulseDispatch() {
      pulseUntil = performance.now() + 2400;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.dispose();
      scene.traverse((object) => {
        object.geometry?.dispose?.();
        if (Array.isArray(object.material)) object.material.forEach((item) => item.dispose?.());
        else object.material?.dispose?.();
      });
    },
  };
}

const globe = initGlobe();
if (reducedMotion) {
  $('visual-toggle').textContent = 'Resume motion';
  state.visualsPaused = true;
}

$('logout').addEventListener('click', async () => {
  await fetch('/owner/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  window.location.href = '/';
});

$('restart').addEventListener('click', async () => {
  try {
    await api('/owner/restart', { method: 'POST', body: JSON.stringify({}) });
    showToast('WhatsApp restart requested. A new QR will appear if needed.');
    await refresh();
  } catch (error) {
    showToast(error.message, 'error');
  }
});

$('reset').addEventListener('click', async () => {
  if (!window.confirm('Reset the WhatsApp session? The linked device will be signed out and a new QR will be required.')) return;
  try {
    await api('/owner/restart', { method: 'POST', body: JSON.stringify({ clearSession: true }) });
    showToast('Session reset requested.');
    await refresh();
  } catch (error) {
    showToast(error.message, 'error');
  }
});

$('pair').addEventListener('click', async () => {
  const phoneNumber = $('phone-input').value.trim();
  if (!phoneNumber) {
    showToast('Enter a phone number in international format.', 'error');
    return;
  }
  try {
    state.pairing = 'Pairing request sent. Follow the code prompt in WhatsApp.';
    await api('/owner/pairing', { method: 'POST', body: JSON.stringify({ phoneNumber }) });
    $('pairing').hidden = false;
    $('pairing').textContent = state.pairing;
    showToast('Pairing code requested.');
    await refresh();
  } catch (error) {
    state.pairing = '';
    $('pairing').hidden = true;
    showToast(error.message, 'error');
  }
});

$('visual-toggle').addEventListener('click', () => {
  state.visualsPaused = !state.visualsPaused;
  globe.setPaused(state.visualsPaused);
  $('visual-toggle').textContent = state.visualsPaused ? 'Resume motion' : 'Pause motion';
});

for (const button of document.querySelectorAll('[data-globe-mode]')) {
  button.addEventListener('click', () => {
    state.globeMode = button.dataset.globeMode;
    for (const item of document.querySelectorAll('[data-globe-mode]')) item.classList.toggle('active', item === button);
    globe.setMode(state.globeMode);
  });
}

$('auto-approve').addEventListener('change', () => {
  saveSettings({ autoApprove: $('auto-approve').checked });
});
$('save-settings').addEventListener('click', () => saveSettings());

$('queue-rows').addEventListener('click', (event) => {
  const button = event.target.closest('[data-requeue]');
  if (button) queueAction(button.dataset.requeue);
});

$('recipient-rows').addEventListener('click', (event) => {
  const button = event.target.closest('[data-phone]');
  if (button) approveRecipient(button.dataset.phone, button.dataset.approve === 'true');
});

$('group-rows').addEventListener('click', (event) => {
  const button = event.target.closest('[data-group-id]');
  if (!button) return;
  toggleGroup(button.dataset.groupId, button.dataset.authorized === 'true', button.dataset.promotions === 'true');
});

$('participant-search').addEventListener('input', () => {
  window.clearTimeout(state.participantSearchTimer);
  state.participantSearchTimer = window.setTimeout(() => {
    state.participantQuery.q = $('participant-search').value.trim();
    state.participantQuery.page = 1;
    void loadParticipants();
  }, 300);
});

$('participant-view').addEventListener('change', () => {
  state.participantQuery.view = $('participant-view').value;
  state.participantQuery.page = 1;
  void loadParticipants();
});

$('participant-group').addEventListener('change', () => {
  state.participantQuery.group = $('participant-group').value;
  state.participantQuery.page = 1;
  void loadParticipants();
});

$('participant-prev').addEventListener('click', () => {
  state.participantQuery.page = Math.max(1, state.participantQuery.page - 1);
  void loadParticipants();
});

$('participant-next').addEventListener('click', () => {
  state.participantQuery.page += 1;
  void loadParticipants();
});

$('participant-rows').addEventListener('click', (event) => {
  const button = event.target.closest('[data-participant-id]');
  if (button) void showParticipant(button.dataset.participantId);
});

$('participant-detail').addEventListener('click', (event) => {
  if (event.target.closest('[data-close-participant]')) $('participant-detail').hidden = true;
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh();
});

window.addEventListener('beforeunload', () => globe.dispose());

await Promise.all([refresh(), loadAudience(), loadGroups(), loadParticipants()]);
window.setInterval(refresh, 5000);
