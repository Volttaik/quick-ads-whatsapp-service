const styles = `
  :root { color-scheme: light; --orange:#f2661b; --ink:#18181b; --muted:#71717a; --line:#e4e4e7; --bg:#fafafa; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif; }
  header { background:#fff; border-bottom:1px solid var(--line); padding:16px 24px; display:flex; align-items:center; gap:12px; }
  header strong { color:var(--orange); font-size:18px; letter-spacing:-.02em; }
  header span { color:var(--muted); font-size:13px; margin-left:auto; }
  main { max-width:1040px; margin:0 auto; padding:24px; display:grid; gap:18px; }
  .card { background:#fff; border:1px solid var(--line); border-radius:14px; padding:20px; }
  h1 { font-size:22px; margin:0 0 4px; letter-spacing:-.02em; }
  h2 { font-size:15px; margin:0 0 14px; }
  p { margin:6px 0; }
  .muted { color:var(--muted); font-size:13px; }
  .row { display:flex; gap:16px; flex-wrap:wrap; align-items:flex-start; }
  .grow { flex:1; min-width:240px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:12px; }
  .stat { border-left:2px solid #fdba74; padding-left:12px; }
  .stat b { display:block; font-size:24px; letter-spacing:-.03em; }
  .pill { display:inline-block; border-radius:999px; padding:3px 10px; font-size:12px; font-weight:600; background:#f4f4f5; text-transform:capitalize; }
  .pill.connected,.pill.published,.pill.sent { background:#dcfce7; color:#166534; }
  .pill.qr,.pill.connecting,.pill.pending,.pill.processing { background:#fef3c7; color:#92400e; }
  .pill.error,.pill.failed,.pill.disconnected { background:#fee2e2; color:#991b1b; }
  .pill.approved { background:#dcfce7; color:#166534; }
  .pill.rejected { background:#fee2e2; color:#991b1b; }
  input[type=checkbox] { width:auto; }
  button { border:1px solid var(--line); background:#fff; border-radius:8px; padding:9px 14px; font:inherit; cursor:pointer; }
  button.primary { background:var(--orange); border-color:var(--orange); color:#fff; font-weight:600; }
  button.danger { color:#b91c1c; border-color:#fecaca; }
  button:disabled { opacity:.55; cursor:not-allowed; }
  input { border:1px solid var(--line); border-radius:8px; padding:9px 12px; font:inherit; width:100%; }
  label { display:block; font-size:13px; color:var(--muted); margin-bottom:6px; }
  .qrbox { width:224px; height:224px; border:1px solid var(--line); border-radius:12px; display:grid; place-items:center; background:#fff; padding:8px; }
  .qrbox img { width:208px; height:208px; }
  .actions { display:flex; gap:8px; flex-wrap:wrap; margin-top:14px; }
  .error { color:#991b1b; background:#fef2f2; border:1px solid #fecaca; border-radius:8px; padding:10px 12px; font-size:13px; }
  .ok { color:#166534; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:10px 12px; font-size:13px; }
  table { width:100%; border-collapse:collapse; font-size:13px; }
  th { text-align:left; color:var(--muted); font-weight:500; padding:8px 6px; border-bottom:1px solid var(--line); }
  td { padding:9px 6px; border-bottom:1px solid #f4f4f5; vertical-align:top; }
  code { font-size:12px; background:#f4f4f5; padding:2px 5px; border-radius:4px; }
  .login { max-width:380px; margin:90px auto; }
  .login .card { padding:26px; }
  @media (max-width:640px) { main { padding:14px; } .qrbox { width:100%; height:auto; aspect-ratio:1; } .qrbox img { width:100%; height:100%; } }
`;

export function loginPage({ error = '', configured = true } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quick Ads WhatsApp service</title><style>${styles}</style></head>
<body>
<header><strong>quickads</strong><span>WhatsApp service · owner access</span></header>
<main class="login"><div class="card">
  <h1>Owner sign in</h1>
  <p class="muted">This console belongs to the centrally operated Quick Ads WhatsApp service. Customers never see it.</p>
  ${!configured ? '<p class="error">Set OWNER_PASSWORD on the Railway service to enable this console.</p>' : ''}
  ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
  <form method="post" action="/owner/login" style="margin-top:18px">
    <label for="password">Owner password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required ${configured ? '' : 'disabled'}>
    <div class="actions"><button class="primary" type="submit" ${configured ? '' : 'disabled'}>Sign in</button></div>
  </form>
</div></main>
</body></html>`;
}

export function dashboardPage({ publicUrl = '' } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quick Ads WhatsApp service</title><style>${styles}</style></head>
<body>
<header><strong>quickads</strong><span>WhatsApp service · owner console</span></header>
<main>
  <div class="card">
    <div class="row">
      <div class="grow">
        <h1>Centrally operated WhatsApp service</h1>
        <p class="muted">Connect the Quick Ads WhatsApp account here. Advertisers submit advertisements on the website; this service claims and distributes them.</p>
        <div style="margin-top:12px"><span id="status" class="pill">loading</span> <span id="phone" class="muted"></span></div>
        <p id="last-error" class="error" style="display:none;margin-top:12px"></p>
        <div class="actions">
          <button id="restart" class="primary">Restart / new QR</button>
          <button id="reset" class="danger">Reset linked session</button>
          <button id="logout">Sign out</button>
        </div>
      </div>
      <div class="qrbox"><img id="qr" alt="WhatsApp QR code" style="display:none"><span id="qr-placeholder" class="muted" style="text-align:center">No QR right now.<br>Restart to request one.</span></div>
    </div>
  </div>

  <div class="card">
    <h2>Pair with a phone number</h2>
    <p class="muted">Enter the Quick Ads WhatsApp number in international format, then open WhatsApp → Linked devices → Link with phone number.</p>
    <div class="row" style="margin-top:12px">
      <div class="grow"><label for="phone-input">Phone number</label><input id="phone-input" placeholder="+2348000000000" inputmode="tel"></div>
      <div style="align-self:flex-end"><button id="pair" class="primary">Request pairing code</button></div>
    </div>
    <div id="pairing" class="ok" style="display:none;margin-top:14px"></div>
  </div>

  <div class="card">
    <h2>Queue health</h2>
    <div id="queue-error" class="error" style="display:none"></div>
    <div class="grid" id="queue-counts"></div>
    <p id="worker" class="muted" style="margin-top:12px"></p>
    <p id="current" class="muted"></p>
    <div style="overflow-x:auto;margin-top:12px"><table>
      <thead><tr><th>Submission</th><th>Status</th><th>Attempts</th><th>Submitted</th><th>Error</th><th></th></tr></thead>
      <tbody id="queue-rows"><tr><td colspan="6" class="muted">Loading…</td></tr></tbody>
    </table></div>
  </div>

  <div class="card">
    <h2>Consented audience</h2>
    <div class="grid" id="audience-counts"></div>
    <p class="muted" style="margin-top:12px">Numbers are only stored after someone messages this account or uses an opt-in link. Group members are never imported, and replying STOP excludes a recipient immediately.</p>
  </div>

  <div class="card">
    <h2>Recipient intelligence</h2>
    <p class="muted">Live recipient, delivery, conversation and group activity. Internal IDs are shown only in this password-protected owner console.</p>
    <div id="intel-error" class="error" style="display:none"></div>
    <div class="grid" id="intel-counts" style="margin-top:12px"></div>
    <div class="row" style="margin-top:18px">
      <div class="grow">
        <h3 style="font-size:14px">Top interests</h3>
        <table><thead><tr><th>Category</th><th>Recipients</th></tr></thead><tbody id="intel-interests"><tr><td colspan="2" class="muted">Loading…</td></tr></tbody></table>
      </div>
      <div class="grow">
        <h3 style="font-size:14px">Recent group posts</h3>
        <table><thead><tr><th>Group</th><th>Advertisement</th><th>When</th></tr></thead><tbody id="intel-group-posts"><tr><td colspan="3" class="muted">Loading…</td></tr></tbody></table>
      </div>
    </div>
    <h3 style="font-size:14px;margin-top:18px">Recent recipients</h3>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>Recipient</th><th>Status</th><th>Interests</th><th>Ads</th><th>Last active</th></tr></thead>
      <tbody id="intel-recipients"><tr><td colspan="5" class="muted">Loading…</td></tr></tbody>
    </table></div>
  </div>

  <div class="card">
    <h2>Auto approval & frequency</h2>
    <div class="row">
      <div class="grow">
        <label style="display:flex;align-items:center;gap:8px;color:var(--ink)">
          <input id="auto-approve" type="checkbox">
          <span>Auto Approve <b id="auto-state"></b></span>
        </label>
        <p class="muted">When on, eligible opt-ins and promotion-friendly groups are approved automatically. When off, requests wait for review below.</p>
      </div>
      <div><label for="daily-limit">Ads / recipient / day</label><input id="daily-limit" type="number" min="0" max="10" step="1"></div>
      <div><label for="weekly-limit">Ads / rolling 7 days</label><input id="weekly-limit" type="number" min="1" max="20" step="1"></div>
      <div><label for="batch-size">Batch size</label><input id="batch-size" type="number" min="1" max="100" step="1"></div>
      <div style="align-self:flex-end"><button id="save-settings" class="primary">Save settings</button></div>
    </div>
    <div id="settings-note" class="ok" style="display:none;margin-top:12px"></div>
    <div class="grid" id="approval-counts" style="margin-top:16px"></div>
  </div>

  <div class="card">
    <h2>Recipient approvals</h2>
    <p class="muted">Only approved recipients receive promotional advertisements. Rejecting a request keeps the contact record and any STOP preference.</p>
    <div style="overflow-x:auto;margin-top:12px"><table>
      <thead><tr><th>Recipient</th><th>Consent</th><th>Approval</th><th></th></tr></thead>
      <tbody id="recipient-rows"><tr><td colspan="4" class="muted">Loading…</td></tr></tbody>
    </table></div>
  </div>

  <div class="card">
    <h2>Distribution groups</h2>
    <p class="muted">Groups the Quick Ads account has already joined. Authorize a group only where promotional posts are permitted; the bot never joins groups by itself.</p>
    <div style="overflow-x:auto;margin-top:12px"><table>
      <thead><tr><th>Group</th><th>Members</th><th>Status</th><th>Promotions</th><th></th></tr></thead>
      <tbody id="group-rows"><tr><td colspan="5" class="muted">Loading…</td></tr></tbody>
    </table></div>
  </div>

  <div class="card">
    <h2>Recent service activity</h2>
    <div id="last-result" class="muted">No submission processed in this process yet.</div>
    <div id="errors" class="muted" style="margin-top:10px"></div>
  </div>
</main>
<script>
const publicUrl = ${JSON.stringify(publicUrl)};
const $ = (id) => document.getElementById(id);
let timer;

function pill(el, value) { el.textContent = value || 'unknown'; el.className = 'pill ' + String(value || '').toLowerCase(); }
function showError(id, message) { const el = $(id); el.textContent = message || ''; el.style.display = message ? 'block' : 'none'; }

async function api(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { 'content-type': 'application/json', 'x-owner-console': '1', ...(options.headers || {}) } });
  if (response.status === 401) { location.href = '/'; throw new Error('Signed out'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

function audienceRows(counts) {
  const grid = $('audience-counts');
  grid.textContent = '';
  for (const [label, value] of [
    ['Subscribed', counts && counts.subscribed],
    ['Unsubscribed', counts && counts.unsubscribed],
    ['Total stored', counts && counts.total],
  ]) {
    const div = document.createElement('div'); div.className = 'stat';
    const b = document.createElement('b'); b.textContent = String(value || 0);
    const span = document.createElement('span'); span.className = 'muted'; span.textContent = label;
    div.append(b, span); grid.append(div);
  }
}

function approvalRows(counts) {
  const grid = $('approval-counts');
  if (!grid) return;
  grid.textContent = '';
  for (const [label, value] of [
    ['Approved recipients', counts && counts.approved],
    ['Pending approvals', counts && counts.approvalPending],
    ['Rejected / restricted', counts && counts.rejected],
  ]) {
    const div = document.createElement('div'); div.className = 'stat';
    const b = document.createElement('b'); b.textContent = String(value || 0);
    const span = document.createElement('span'); span.className = 'muted'; span.textContent = label;
    div.append(b, span); grid.append(div);
  }
}

async function loadAudience() {
  void loadIntelligence();
  try {
    const data = await api('/owner/audience');
    audienceRows(data.counts);
    approvalRows(data.counts);
    const body = $('recipient-rows');
    body.textContent = '';
    const recipients = (data.recipients || []).slice(0, 100);
    if (recipients.length === 0) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 4; td.className = 'muted';
      td.textContent = 'No recipients have contacted the service yet.';
      tr.append(td); body.append(tr); return;
    }
    for (const recipient of recipients) {
      const tr = document.createElement('tr');
      const person = document.createElement('td');
      const name = document.createElement('div'); name.textContent = recipient.displayName || 'WhatsApp contact';
      const phone = document.createElement('code'); phone.textContent = '+' + recipient.phone;
      person.append(name, document.createElement('div'), phone);
      const consent = document.createElement('td');
      const consentBadge = document.createElement('span'); pill(consentBadge, recipient.consentStatus); consent.append(consentBadge);
      const approval = document.createElement('td');
      const approvalBadge = document.createElement('span'); pill(approvalBadge, recipient.approvalStatus); approval.append(approvalBadge);
      if (recipient.approvedAt) {
        const at = document.createElement('div'); at.className = 'muted';
        at.textContent = new Date(recipient.approvedAt).toLocaleDateString();
        approval.append(at);
      }
      const action = document.createElement('td');
      const actions = document.createElement('div'); actions.className = 'actions'; actions.style.marginTop = '0';
      if (recipient.approvalStatus !== 'approved') {
        const approve = document.createElement('button'); approve.className = 'primary'; approve.textContent = 'Approve';
        approve.onclick = () => api('/owner/audience/approve', { method: 'POST', body: JSON.stringify({ phone: recipient.phone, approve: true }) })
          .then(loadAudience).catch((error) => alert(error.message));
        actions.append(approve);
      }
      if (recipient.approvalStatus !== 'rejected') {
        const reject = document.createElement('button'); reject.className = 'danger'; reject.textContent = 'Reject';
        reject.onclick = () => api('/owner/audience/approve', { method: 'POST', body: JSON.stringify({ phone: recipient.phone, approve: false }) })
          .then(loadAudience).catch((error) => alert(error.message));
        actions.append(reject);
      }
      action.append(actions);
      tr.append(person, consent, approval, action);
      body.append(tr);
    }
  } catch (error) {
    $('recipient-rows').innerHTML = '';
    const tr = document.createElement('tr'); const td = document.createElement('td');
    td.colSpan = 4; td.className = 'error'; td.textContent = error.message;
    tr.append(td); $('recipient-rows').append(tr);
  }
}

function intelCell(text, className = '') {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

function emptyRow(body, columns, message) {
  body.textContent = '';
  const tr = document.createElement('tr');
  const td = document.createElement('td');
  td.colSpan = columns; td.className = 'muted'; td.textContent = message;
  tr.append(td); body.append(tr);
}

async function loadIntelligence() {
  try {
    const data = await api('/owner/intelligence');
    showError('intel-error', '');
    const counts = data.counts || {};
    const deliveries = data.deliveries || {};
    const groups = data.groups || {};
    const conversations = data.conversations || {};
    const grid = $('intel-counts');
    grid.textContent = '';
    for (const [label, value] of [
      ['Total recipients', counts.totalRecipients],
      ['Active (7 days)', counts.active7d],
      ['New (7 days)', counts.new7d],
      ['Opted in', counts.subscribed],
      ['Unsubscribed', counts.unsubscribed],
      ['Approved', counts.approved],
      ['Individual ads sent', deliveries.individualSent],
      ['Sent today', deliveries.individualToday],
      ['Failed messages', deliveries.failed],
      ['Active groups', groups.active],
      ['Group posts', groups.posts],
      ['Conversations (7 days)', conversations.active7d],
    ]) {
      const div = document.createElement('div'); div.className = 'stat';
      const b = document.createElement('b'); b.textContent = String(value || 0);
      const span = document.createElement('span'); span.className = 'muted'; span.textContent = label;
      div.append(b, span); grid.append(div);
    }

    const interests = $('intel-interests');
    const rows = data.interests || [];
    if (!rows.length) emptyRow(interests, 2, 'No saved interests yet.');
    else {
      interests.textContent = '';
      for (const item of rows) {
        const tr = document.createElement('tr');
        tr.append(intelCell(item.name), intelCell(String(item.total), 'muted'));
        interests.append(tr);
      }
    }

    const posts = $('intel-group-posts');
    const groupPosts = data.recentGroupPosts || [];
    if (!groupPosts.length) emptyRow(posts, 3, 'No successful group posts yet.');
    else {
      posts.textContent = '';
      for (const post of groupPosts) {
        const tr = document.createElement('tr');
        tr.append(
          intelCell(post.groupName || post.groupJid),
          intelCell(post.title),
          intelCell(new Date(post.at).toLocaleString(), 'muted'),
        );
        posts.append(tr);
      }
    }

    const recipients = $('intel-recipients');
    const people = data.recentRecipients || [];
    if (!people.length) emptyRow(recipients, 5, 'No recipients have interacted yet.');
    else {
      recipients.textContent = '';
      for (const person of people) {
        const tr = document.createElement('tr');
        const who = document.createElement('td');
        const name = document.createElement('div'); name.textContent = person.displayName || 'WhatsApp user';
        const phone = document.createElement('code'); phone.textContent = '+' + person.phone;
        const id = document.createElement('div'); id.className = 'muted'; id.textContent = person.id;
        who.append(name, phone, id);
        const status = document.createElement('td');
        const badge = document.createElement('span'); pill(badge, person.subscriptionStatus || person.consentStatus); status.append(badge);
        const interest = document.createElement('td');
        interest.textContent = (person.interests || []).join(', ') || '—';
        tr.append(
          who,
          status,
          interest,
          intelCell(String(person.totalAds || 0)),
          intelCell(person.lastInteractionAt ? new Date(person.lastInteractionAt).toLocaleString() : '—', 'muted'),
        );
        recipients.append(tr);
      }
    }
  } catch (error) {
    showError('intel-error', error.message);
  }
}

function autoLabel() {
  $('auto-state').textContent = $('auto-approve').checked ? 'ON' : 'OFF';
}

async function loadSettings() {
  try {
    const data = await api('/owner/settings');
    const settings = data.settings || {};
    $('auto-approve').checked = Boolean(settings.autoApprove);
    $('daily-limit').value = String(settings.dailyAdLimit ?? 1);
    $('weekly-limit').value = String(settings.weeklyAdLimit ?? 3);
    $('batch-size').value = String(settings.batchSize ?? 20);
    autoLabel();
  } catch (error) {
    showError('settings-note', error.message);
  }
}

async function loadGroups() {
  try {
    const data = await api('/owner/groups');
    audienceRows(data.counts);
    const body = $('group-rows');
    body.textContent = '';
    const groups = data.groups || [];
    if (groups.length === 0) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 5; td.className = 'muted';
      td.textContent = 'No groups discovered yet. Add the Quick Ads account to a group; it will appear here for approval.';
      tr.append(td); body.append(tr); return;
    }
    for (const group of groups) {
      const tr = document.createElement('tr');
      const name = document.createElement('td');
      const strong = document.createElement('div'); strong.textContent = group.name || group.whatsappGroupId;
      const code = document.createElement('code'); code.textContent = group.whatsappGroupId;
      name.append(strong, document.createElement('div'), code);
      const members = document.createElement('td'); members.textContent = group.memberCount == null ? '—' : String(group.memberCount);
      const status = document.createElement('td');
      const badge = document.createElement('span'); pill(badge, group.status); status.append(badge);
      const promotions = document.createElement('td');
      promotions.textContent = group.approvalStatus === 'rejected'
        ? 'Rejected'
        : group.authorized
          ? (group.allowsPromotions ? 'Authorized' : 'No promotions')
          : 'Pending approval';
      const action = document.createElement('td');
      const button = document.createElement('button');
      if (group.authorized) {
        button.textContent = 'Revoke';
        button.className = 'danger';
        button.onclick = () => api('/owner/groups/authorize', { method: 'POST', body: JSON.stringify({ whatsappGroupId: group.whatsappGroupId, authorized: false, allowsPromotions: false }) })
          .then(loadGroups).catch((e) => alert(e.message));
      } else {
        button.textContent = 'Authorize';
        button.className = 'primary';
        button.disabled = group.status !== 'joined';
        button.onclick = () => api('/owner/groups/authorize', { method: 'POST', body: JSON.stringify({ whatsappGroupId: group.whatsappGroupId, authorized: true, allowsPromotions: true }) })
          .then(loadGroups).catch((e) => alert(e.message));
      }
      action.append(button);
      tr.append(name, members, status, promotions, action);
      body.append(tr);
    }
  } catch (error) {
    $('group-rows').innerHTML = '';
    const tr = document.createElement('tr'); const td = document.createElement('td');
    td.colSpan = 5; td.className = 'error'; td.textContent = error.message;
    tr.append(td); $('group-rows').append(tr);
  }
}

function queueRows(recent) {
  const body = $('queue-rows');
  body.textContent = '';
  if (!recent || recent.length === 0) {
    const tr = document.createElement('tr'); const td = document.createElement('td');
    td.colSpan = 6; td.className = 'muted'; td.textContent = 'No submissions yet.';
    tr.append(td); body.append(tr); return;
  }
  for (const item of recent) {
    const tr = document.createElement('tr');
    const title = document.createElement('td');
    title.textContent = item.title || item.id.slice(0, 8);
    const status = document.createElement('td');
    const badge = document.createElement('span'); pill(badge, item.status); status.append(badge);
    const attempts = document.createElement('td'); attempts.textContent = String(item.attempts || 0);
    const submitted = document.createElement('td'); submitted.textContent = item.submittedAt ? new Date(item.submittedAt).toLocaleString() : '';
    const error = document.createElement('td'); error.className = 'muted'; error.textContent = item.lastError || '';
    const action = document.createElement('td');
    if (['failed', 'cancelled'].includes(item.status)) {
      const button = document.createElement('button'); button.textContent = 'Retry';
      button.onclick = () => api('/owner/requeue', { method: 'POST', body: JSON.stringify({ id: item.id }) })
        .then(refresh).catch((e) => alert(e.message));
      action.append(button);
    }
    tr.append(title, status, attempts, submitted, error, action); body.append(tr);
  }
}

async function refresh() {
  try {
    const data = await api('/owner/status');
    const connection = data.connection || {};
    pill($('status'), connection.status);
    $('phone').textContent = connection.phoneNumber ? '+' + connection.phoneNumber : '';
    showError('last-error', connection.lastError || '');
    if (connection.qrDataUrl) {
      $('qr').src = connection.qrDataUrl; $('qr').style.display = 'block'; $('qr-placeholder').style.display = 'none';
    } else {
      $('qr').style.display = 'none'; $('qr-placeholder').style.display = 'block';
      $('qr-placeholder').textContent = connection.status === 'connected' ? 'Connected. No QR needed.' : 'No QR right now. Restart to request one.';
    }
    if (connection.pairingCode) {
      $('pairing').style.display = 'block';
      $('pairing').textContent = 'Pairing code ' + connection.pairingCode + (connection.pairingExpiresAt ? ' · expires ' + new Date(connection.pairingExpiresAt).toLocaleTimeString() : '');
    } else { $('pairing').style.display = 'none'; }

    const processor = data.processor || {};
    const consent = data.audience || {};
    $('worker').textContent = 'Worker ' + (processor.workerId || '—') + ' · ' + (processor.destinationCount || 0) + ' destinations · '
      + (consent.subscribed || 0) + ' opted-in recipients · ' + (consent.authorizedGroups || 0) + ' groups · '
      + (processor.configured ? 'queue active' : 'waiting for an authorized destination');
    $('current').textContent = processor.current ? 'Processing “' + processor.current.title + '” (' + processor.current.processed + '/' + processor.current.total + ')' : (processor.busy ? 'Processing…' : 'Idle');
    showError('queue-error', data.queueError || processor.lastError || '');

    const counts = (data.queue && data.queue.counts) || {};
    const grid = $('queue-counts'); grid.textContent = '';
    for (const [label, value] of [['Pending', counts.pending], ['Processing', counts.processing], ['Published', counts.published], ['Failed', counts.failed], ['Cancelled', counts.cancelled]]) {
      const div = document.createElement('div'); div.className = 'stat';
      const b = document.createElement('b'); b.textContent = String(value || 0);
      const span = document.createElement('span'); span.className = 'muted'; span.textContent = label;
      div.append(b, span); grid.append(div);
    }
    queueRows(data.queue && data.queue.recent);
    $('last-result').textContent = processor.lastResult
      ? processor.lastResult.title + ' · ' + processor.lastResult.outcome + ' · ' + processor.lastResult.sent + ' sent / ' + processor.lastResult.failed + ' failed at ' + new Date(processor.lastResult.at).toLocaleString()
      : 'No submission processed in this process yet.';
    $('errors').textContent = processor.recentErrors && processor.recentErrors.length
      ? 'Recent errors: ' + processor.recentErrors.slice(0, 3).map((item) => item.message).join(' · ')
      : 'No service errors recorded.';
  } catch (error) {
    showError('queue-error', error.message);
  }
}

$('restart').onclick = () => api('/owner/restart', { method: 'POST', body: JSON.stringify({ clearSession: false }) })
  .then(refresh).catch((e) => alert(e.message));
$('reset').onclick = () => {
  if (!confirm('Reset deletes the saved WhatsApp session. You will need to scan or pair again. Continue?')) return;
  api('/owner/restart', { method: 'POST', body: JSON.stringify({ clearSession: true }) }).then(refresh).catch((e) => alert(e.message));
};
$('pair').onclick = () => api('/owner/pairing', { method: 'POST', body: JSON.stringify({ phoneNumber: $('phone-input').value }) })
  .then(refresh).catch((e) => alert(e.message));
$('logout').onclick = () => fetch('/owner/logout', { method: 'POST', headers: { 'x-owner-console': '1' } }).then(() => { location.href = '/'; });
$('auto-approve').onchange = autoLabel;
$('save-settings').onclick = () => {
  $('settings-note').style.display = 'none';
  api('/owner/settings', {
    method: 'POST',
    body: JSON.stringify({
      autoApprove: $('auto-approve').checked,
      dailyAdLimit: Number($('daily-limit').value),
      weeklyAdLimit: Number($('weekly-limit').value),
      batchSize: Number($('batch-size').value),
    }),
  }).then((data) => {
    const settings = data.settings || {};
    $('auto-approve').checked = Boolean(settings.autoApprove);
    $('daily-limit').value = String(settings.dailyAdLimit);
    $('weekly-limit').value = String(settings.weeklyAdLimit);
    $('batch-size').value = String(settings.batchSize);
    autoLabel();
    const note = $('settings-note');
    note.textContent = 'Settings saved. New approvals and deliveries use these limits immediately.';
    note.style.display = 'block';
    loadAudience();
  }).catch((error) => alert(error.message));
};

refresh();
loadGroups();
loadAudience();
loadSettings();
timer = setInterval(refresh, 8000);
window.addEventListener('beforeunload', () => clearInterval(timer));
</script>
</body></html>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}
