const LOGO_URL =
  'https://images.fillout.com/917623/v8v5aazidi/generated-images/g2vPm9vjZDtcj1BYFWGfzV/img_psajaq0PwQyfXOtL.jpg';

const iconSprite = `
<svg class="icon-sprite" aria-hidden="true" focusable="false">
  <symbol id="i-grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></symbol>
  <symbol id="i-whatsapp" viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.7-.9L3 21l1.9-5a8.5 8.5 0 1 1 16.1-4.5Z"/><path d="M8.7 7.9c.2-.4.4-.4.7-.4h.5c.2 0 .4 0 .5.4l.6 1.5c.1.3 0 .5-.1.7l-.5.6c-.1.2-.2.3 0 .6.5.9 1.3 1.7 2.2 2.2.3.2.4.1.6 0l.7-.8c.2-.2.4-.2.6-.1l1.5.7c.2.1.4.2.4.4v.5c0 .7-.6 1.4-1.3 1.6-.5.2-1.1.3-3.2-.7-2.5-1.2-4.1-3.7-4.2-3.9-.2-.3-1-1.3-1-2.5 0-1.2.6-1.8.9-2.1Z"/></symbol>
  <symbol id="i-users" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></symbol>
  <symbol id="i-contact" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></symbol>
  <symbol id="i-megaphone" viewBox="0 0 24 24"><path d="m3 11 18-5v12L3 14v-3Z"/><path d="M11.6 16.4a3 3 0 1 1-5.2-3"/></symbol>
  <symbol id="i-send" viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></symbol>
  <symbol id="i-chart" viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="m7 16 4-5 4 3 5-7"/></symbol>
  <symbol id="i-activity" viewBox="0 0 24 24"><path d="M22 12h-4l-3 8L9 4l-3 8H2"/></symbol>
  <symbol id="i-settings" viewBox="0 0 24 24"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3"/><path d="M1 14h6M9 8h6M17 16h6"/></symbol>
  <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></symbol>
  <symbol id="i-panel" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="m14 9-3 3 3 3"/></symbol>
  <symbol id="i-chevron-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
  <symbol id="i-close" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></symbol>
  <symbol id="i-copy" viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></symbol>
  <symbol id="i-refresh" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></symbol>
  <symbol id="i-logout" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></symbol>
  <symbol id="i-alert" viewBox="0 0 24 24"><path d="m10.3 3.9-8.1 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3l-8-14a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></symbol>
  <symbol id="i-check-circle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></symbol>
  <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
  <symbol id="i-link" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"/></symbol>
  <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
  <symbol id="i-external" viewBox="0 0 24 24"><path d="M15 3h6v6M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></symbol>
  <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></symbol>
  <symbol id="i-qr" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM21 14v3M14 21h7M18 18h3v3"/></symbol>
  <symbol id="i-filter" viewBox="0 0 24 24"><path d="M4 5h16l-6 7v6l-4 2v-8Z"/></symbol>
  <symbol id="i-eye" viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></symbol>
  <symbol id="i-arrow-right" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
  <symbol id="i-arrow-left" viewBox="0 0 24 24"><path d="M19 12H5M11 18l-6-6 6-6"/></symbol>
  <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></symbol>
  <symbol id="i-bell" viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></symbol>
  <symbol id="i-trash" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/></symbol>
  <symbol id="i-pause" viewBox="0 0 24 24"><path d="M9 4v16M15 4v16"/></symbol>
</svg>`;

const styles = `
  @import url('https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap');
  :root {
    color-scheme: light;
    --bg: #fafafa;
    --surface: #ffffff;
    --surface-soft: #fafafa;
    --surface-muted: #f4f4f5;
    --text: #18181b;
    --muted: #71717a;
    --faint: #a1a1aa;
    --line: #e4e4e7;
    --line-strong: #d4d4d8;
    --brand: #f2661b;
    --brand-hover: #d9540e;
    --brand-soft: #fff2ea;
    --brand-text: #b5450b;
    --green: #15803d;
    --green-soft: #f0fdf4;
    --amber: #a16207;
    --amber-soft: #fefce8;
    --red: #b91c1c;
    --red-soft: #fef2f2;
    --blue: #1d4ed8;
    --blue-soft: #eff6ff;
    --radius: 10px;
    --radius-sm: 8px;
    --shadow-sm: 0 1px 2px rgba(24, 24, 27, .05);
    --shadow-md: 0 8px 24px rgba(24, 24, 27, .07);
    --font: "Geist", "SF Pro Text", "Segoe UI", system-ui, -apple-system, sans-serif;
    --mono: "Geist Mono", "SFMono-Regular", Consolas, monospace;
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    min-width: 320px;
    background: var(--bg);
    color: var(--text);
    font: 14px/1.5 var(--font);
    overflow-x: hidden;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  a { color: inherit; text-decoration: none; }
  button, input, select, textarea { font: inherit; }
  button { cursor: pointer; }
  button:disabled { cursor: not-allowed; opacity: .55; }
  img { max-width: 100%; }
  :focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
  [hidden] { display: none !important; }
  .icon-sprite { position: absolute; width: 0; height: 0; overflow: hidden; }
  .icon { width: 18px; height: 18px; flex: 0 0 auto; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .icon-sm { width: 15px; height: 15px; }
  .icon-lg { width: 22px; height: 22px; }
  .mobile-only { display: none; }

  .app { min-height: 100vh; }
  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 50;
    width: 252px;
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border-right: 1px solid var(--line);
    transition: width .18s ease, transform .2s ease;
  }
  .sidebar-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 18px 18px 16px; }
  .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .brand-mark {
    width: 34px; height: 34px; flex: 0 0 auto; overflow: hidden; border-radius: 9px;
    background: #fff; border: 1px solid var(--line); display: grid; place-items: center;
  }
  .brand-mark img { width: 100%; height: 100%; object-fit: cover; transform: scale(1.24); }
  .brand-copy { display: flex; flex-direction: column; line-height: 1.1; min-width: 0; }
  .brand-copy b { font-size: 17px; letter-spacing: -.03em; font-weight: 650; }
  .brand-copy span { margin-top: 3px; color: var(--faint); font-size: 9.5px; font-weight: 600; letter-spacing: .13em; text-transform: uppercase; }
  .drawer-close { display: none; }

  .sidebar-nav { flex: 1; overflow-y: auto; padding: 6px 12px 20px; }
  .nav-section { padding: 14px 0 4px; }
  .nav-section:first-child { padding-top: 4px; }
  .nav-section-title { padding: 0 10px 7px; color: var(--faint); font-size: 9.5px; font-weight: 650; letter-spacing: .12em; text-transform: uppercase; }
  .nav-link {
    display: flex; align-items: center; gap: 10px; min-height: 38px; margin: 1px 0;
    padding: 8px 10px; border-radius: var(--radius-sm); color: #52525b;
    font-size: 13px; font-weight: 500; white-space: nowrap;
    transition: background .15s ease, color .15s ease;
  }
  .nav-link:hover { background: var(--surface-muted); color: var(--text); }
  .nav-link.active { background: var(--brand-soft); color: var(--brand-text); font-weight: 600; }
  .nav-link.active .icon { color: var(--brand); }
  .nav-link .nav-count { margin-left: auto; min-width: 20px; padding: 1px 6px; border-radius: 999px; background: var(--surface-muted); color: var(--muted); font-size: 10px; font-weight: 600; text-align: center; }
  .nav-link.active .nav-count { background: #ffe2d1; color: var(--brand-text); }
  .sidebar-foot { border-top: 1px solid var(--line); padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 10px; }
  .side-connection { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 9px 10px; border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--surface-soft); }
  .side-connection .status-dot { margin: 0; }
  .side-copy { min-width: 0; line-height: 1.25; }
  .side-copy b { display: block; font-size: 11.5px; font-weight: 600; }
  .side-copy span { display: block; color: var(--faint); font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sidebar-user { display: flex; align-items: center; gap: 9px; padding: 4px 2px; border: 0; background: none; color: var(--muted); text-align: left; font-size: 11px; }
  .avatar { display: grid; place-items: center; width: 30px; height: 30px; flex: 0 0 auto; border-radius: 999px; background: var(--brand-soft); color: var(--brand-text); font-size: 11px; font-weight: 700; }

  .app-body { min-height: 100vh; display: flex; flex-direction: column; margin-left: 252px; width: calc(100% - 252px); transition: margin .18s ease, width .18s ease; }
  .app.collapsed .sidebar { width: 76px; }
  .app.collapsed .app-body { margin-left: 76px; width: calc(100% - 76px); }
  .app.collapsed .brand-copy,
  .app.collapsed .nav-section-title,
  .app.collapsed .nav-link span,
  .app.collapsed .nav-link .nav-count,
  .app.collapsed .side-copy { display: none; }
  .app.collapsed .sidebar-head { justify-content: center; padding: 18px 10px 14px; }
  .app.collapsed .sidebar-nav { padding: 6px 10px 20px; }
  .app.collapsed .nav-section { padding-top: 8px; }
  .app.collapsed .nav-link { justify-content: center; padding: 10px; }
  .app.collapsed .sidebar-foot { padding: 14px 10px; align-items: center; }
  .app.collapsed .side-connection { justify-content: center; width: 44px; padding: 10px; }
  .app.collapsed .sidebar-user { justify-content: center; }

  .topbar {
    position: sticky; top: 0; z-index: 30;
    display: flex; align-items: center; justify-content: space-between; gap: 18px;
    min-height: 64px; padding: 10px 30px;
    background: rgba(255, 255, 255, .92); backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--line);
  }
  .topbar-left, .topbar-right { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .topbar-left { flex: 1; }
  .topbar-right { flex: 0 0 auto; }
  .crumb { display: flex; align-items: center; gap: 8px; margin-left: 2px; color: var(--faint); font-size: 12.5px; white-space: nowrap; }
  .crumb strong { color: var(--text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
  .crumb .sep { color: var(--line-strong); }
  .icon-btn {
    display: inline-grid; place-items: center; width: 34px; height: 34px; flex: 0 0 auto;
    border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--muted);
  }
  .icon-btn:hover { background: var(--surface-muted); color: var(--text); }
  .status-pill { display: inline-flex; align-items: center; gap: 7px; min-height: 30px; padding: 5px 10px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--muted); font-size: 11.5px; font-weight: 500; }
  .status-pill:hover { border-color: var(--line-strong); }
  .status-dot { width: 7px; height: 7px; flex: 0 0 auto; border-radius: 999px; background: var(--amber); }
  .status-dot.connected { background: #22c55e; }
  .status-dot.error { background: #ef4444; }
  .status-dot.idle { background: var(--faint); }
  .profile-wrap { position: relative; }
  .profile-button { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 3px 6px 3px 3px; border: 1px solid transparent; border-radius: 999px; background: none; color: var(--text); }
  .profile-button:hover { background: var(--surface-muted); }
  .profile-name { max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 550; }
  .profile-button .icon { color: var(--faint); }
  .menu { position: absolute; right: 0; top: calc(100% + 8px); z-index: 60; min-width: 200px; padding: 6px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); box-shadow: var(--shadow-md); }
  .menu button, .menu a { display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px 9px; border: 0; border-radius: 7px; background: none; color: var(--text); text-align: left; font-size: 12.5px; }
  .menu button:hover, .menu a:hover { background: var(--surface-muted); }
  .menu .danger { color: var(--red); }
  .menu-head { padding: 8px 9px 10px; border-bottom: 1px solid var(--line); margin-bottom: 5px; }
  .menu-head b { display: block; font-size: 12.5px; }
  .menu-head span { display: block; color: var(--faint); font-size: 11px; margin-top: 2px; }

  .page { flex: 1; width: 100%; max-width: 1440px; margin: 0 auto; padding: 28px 30px 36px; outline: none; }
  .page-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 22px; margin-bottom: 22px; }
  .page-head h1 { margin: 0; font-size: clamp(24px, 2.4vw, 31px); line-height: 1.15; letter-spacing: -.035em; font-weight: 650; }
  .page-head .eyebrow { margin: 0 0 6px; color: var(--brand-text); font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .page-head p { max-width: 660px; margin: 7px 0 0; color: var(--muted); font-size: 13px; }
  .page-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; padding-top: 4px; }
  .section-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin: 26px 0 12px; }
  .section-head:first-child { margin-top: 0; }
  .section-head h2 { margin: 0; font-size: 15px; font-weight: 650; letter-spacing: -.015em; }
  .section-head p { margin: 3px 0 0; color: var(--muted); font-size: 12px; }
  .section-head a, .link { color: var(--brand-text); font-size: 12px; font-weight: 550; }
  .section-head a:hover, .link:hover { text-decoration: underline; text-underline-offset: 2px; }

  .card { min-width: 0; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow-sm); }
  .card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 18px 20px 0; }
  .card-head h2, .card-head h3 { margin: 0; font-size: 14px; font-weight: 650; letter-spacing: -.01em; }
  .card-head p { margin: 3px 0 0; color: var(--muted); font-size: 12px; }
  .card-body { padding: 18px 20px 20px; }
  .card-body.flush { padding: 0; }
  .panel-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .panel-grid.wide { grid-template-columns: minmax(0, 1.55fr) minmax(300px, .8fr); }
  .stack { display: flex; flex-direction: column; gap: 16px; }
  .inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    min-height: 36px; padding: 7px 12px; border: 1px solid var(--line-strong);
    border-radius: 8px; background: var(--surface); color: var(--text);
    font-size: 12px; font-weight: 550; line-height: 1.2; white-space: nowrap;
    transition: background .15s ease, border-color .15s ease;
  }
  .btn:hover { background: var(--surface-muted); border-color: #bdbdc4; }
  .btn-primary { background: var(--brand); border-color: var(--brand); color: #fff; }
  .btn-primary:hover { background: var(--brand-hover); border-color: var(--brand-hover); }
  .btn-danger { background: var(--surface); border-color: #fecaca; color: var(--red); }
  .btn-danger:hover { background: var(--red-soft); border-color: #fca5a5; }
  .btn-ghost { border-color: transparent; background: transparent; color: var(--muted); }
  .btn-ghost:hover { background: var(--surface-muted); color: var(--text); }
  .btn-sm { min-height: 30px; padding: 5px 9px; font-size: 11px; }
  .btn-block { width: 100%; }
  .btn .spinner { width: 13px; height: 13px; border-width: 2px; }

  .badge { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; padding: 3px 7px; border-radius: 999px; background: var(--surface-muted); color: var(--muted); font-size: 10px; font-weight: 600; line-height: 1.4; white-space: nowrap; text-transform: capitalize; }
  .badge::before { content: ""; width: 5px; height: 5px; flex: 0 0 auto; border-radius: 999px; background: currentColor; opacity: .7; }
  .badge.no-dot::before { display: none; }
  .tone-success { background: var(--green-soft); color: var(--green); }
  .tone-warning { background: var(--amber-soft); color: var(--amber); }
  .tone-danger { background: var(--red-soft); color: var(--red); }
  .tone-info { background: var(--blue-soft); color: var(--blue); }
  .tone-brand { background: var(--brand-soft); color: var(--brand-text); }
  .tone-neutral { background: var(--surface-muted); color: var(--muted); }

  .alert { display: flex; align-items: flex-start; gap: 9px; padding: 11px 12px; border: 1px solid var(--line); border-radius: 9px; background: var(--surface-soft); color: var(--muted); font-size: 12px; }
  .alert .icon { margin-top: 1px; }
  .alert-danger { border-color: #fecaca; background: var(--red-soft); color: var(--red); }
  .alert-warning { border-color: #fde68a; background: var(--amber-soft); color: var(--amber); }
  .alert-info { border-color: #bfdbfe; background: var(--blue-soft); color: var(--blue); }
  .alert-success { border-color: #bbf7d0; background: var(--green-soft); color: var(--green); }

  .stat-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
  .stat-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .stat { padding: 16px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow-sm); min-width: 0; }
  .stat-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .stat-label { color: var(--muted); font-size: 11.5px; font-weight: 500; }
  .stat-icon { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; background: var(--surface-muted); color: var(--muted); }
  .stat-value { margin-top: 11px; font-size: clamp(23px, 2vw, 29px); line-height: 1.05; letter-spacing: -.045em; font-weight: 650; font-variant-numeric: tabular-nums; }
  .stat-hint { margin-top: 5px; color: var(--faint); font-size: 10.5px; }

  .table-wrap { width: 100%; overflow-x: auto; }
  table { width: 100%; min-width: 650px; border-collapse: collapse; font-size: 12px; }
  th { padding: 10px 14px; border-bottom: 1px solid var(--line); background: var(--surface-soft); color: var(--faint); font-size: 9.5px; font-weight: 650; letter-spacing: .08em; text-align: left; text-transform: uppercase; white-space: nowrap; }
  td { padding: 12px 14px; border-bottom: 1px solid #f0f0f1; vertical-align: middle; color: #3f3f46; }
  tbody tr:last-child td { border-bottom: 0; }
  tbody tr:hover td { background: #fcfcfc; }
  .cell-main { color: var(--text); font-weight: 550; }
  .cell-sub { margin-top: 2px; color: var(--faint); font-size: 10.5px; overflow-wrap: anywhere; }
  .cell-id { font-family: var(--mono); font-size: 10px; letter-spacing: -.02em; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .row-actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }

  .toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 14px 20px; border-bottom: 1px solid var(--line); }
  .search-field { position: relative; flex: 1 1 220px; min-width: 180px; }
  .search-field .icon { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--faint); }
  .search-field input { width: 100%; padding-left: 33px; }
  .input, .select, textarea {
    width: 100%; min-height: 36px; padding: 7px 10px;
    border: 1px solid var(--line-strong); border-radius: 8px;
    background: var(--surface); color: var(--text); font-size: 12px;
  }
  .input::placeholder { color: var(--faint); }
  .input:focus, .select:focus, textarea:focus { border-color: var(--brand); outline: none; box-shadow: 0 0 0 3px rgba(242, 102, 27, .12); }
  .select { width: auto; min-width: 140px; padding-right: 30px; }
  .field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .field > label, .field-label { color: #3f3f46; font-size: 11px; font-weight: 600; }
  .field .help { color: var(--faint); font-size: 10.5px; font-weight: 400; }
  .form-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
  .form-grid.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .form-section + .form-section { margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--line); }
  .form-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 18px; }

  .switch-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; padding: 12px 0; }
  .switch-copy b { display: block; font-size: 12.5px; font-weight: 600; }
  .switch-copy span { display: block; margin-top: 3px; color: var(--muted); font-size: 11px; max-width: 540px; }
  .switch { position: relative; display: inline-flex; flex: 0 0 auto; width: 38px; height: 22px; margin-top: 1px; }
  .switch input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .switch .track { position: absolute; inset: 0; border-radius: 999px; background: #d4d4d8; transition: background .15s ease; }
  .switch .track::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 999px; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.15); transition: transform .15s ease; }
  .switch input:checked + .track { background: var(--brand); }
  .switch input:checked + .track::after { transform: translateX(16px); }
  .switch input:focus-visible + .track { outline: 2px solid var(--brand); outline-offset: 2px; }

  .tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--line); padding: 0 20px; }
  .tab { padding: 12px 10px 10px; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--muted); font-size: 12px; font-weight: 550; }
  .tab:hover { color: var(--text); }
  .tab.active { border-bottom-color: var(--brand); color: var(--text); }
  .tab .badge { margin-left: 5px; }
  .tab-body { padding-top: 0; }

  .empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-height: 170px; padding: 26px; color: var(--muted); text-align: center; }
  .empty-icon { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 999px; background: var(--surface-muted); color: var(--faint); }
  .empty b { color: var(--text); font-size: 13px; font-weight: 600; }
  .empty p { max-width: 430px; margin: 0; color: var(--muted); font-size: 11.5px; }
  .empty .btn { margin-top: 4px; }

  .skeleton { position: relative; overflow: hidden; border-radius: 6px; background: #ececee; }
  .skeleton::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,.7), transparent); animation: shimmer 1.3s infinite; }
  .skeleton-stat { height: 105px; border-radius: var(--radius); }
  .skeleton-line { height: 12px; margin: 8px 0; }
  .skeleton-table { height: 300px; border-radius: var(--radius); }
  @keyframes shimmer { to { transform: translateX(100%); } }

  .connection-card { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 22px; align-items: center; padding: 22px; }
  .connection-identity { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .connection-icon { display: grid; place-items: center; width: 46px; height: 46px; flex: 0 0 auto; border-radius: 12px; background: var(--brand-soft); color: var(--brand); }
  .connection-identity h2 { margin: 0; font-size: 17px; font-weight: 650; letter-spacing: -.02em; }
  .connection-identity p { margin: 3px 0 0; color: var(--muted); font-size: 12px; }
  .connection-meta { display: flex; gap: 18px; flex-wrap: wrap; margin-top: 14px; color: var(--faint); font-size: 10.5px; }
  .connection-meta b { display: block; margin-top: 2px; color: #3f3f46; font-size: 11.5px; font-weight: 550; }
  .connection-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .status-line { display: flex; align-items: center; gap: 7px; margin-top: 7px; color: var(--muted); font-size: 11px; }
  .status-line .status-dot { margin: 0; }

  .pairing-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(280px, .85fr); gap: 16px; margin-top: 16px; }
  .pairing-card { padding: 20px; }
  .pairing-card h3 { margin: 0; font-size: 14px; font-weight: 650; }
  .pairing-card > p { margin: 5px 0 16px; color: var(--muted); font-size: 11.5px; }
  .pair-form { display: flex; gap: 8px; align-items: flex-end; flex-wrap: wrap; }
  .pair-form .field { flex: 1 1 210px; }
  .code-box { margin-top: 16px; padding: 18px; border: 1px solid #fed7aa; border-radius: 10px; background: #fffbf7; text-align: center; }
  .code-label { color: var(--brand-text); font-size: 9.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .pair-code { margin: 8px 0 5px; color: var(--text); font-family: var(--mono); font-size: clamp(30px, 5vw, 44px); font-weight: 600; letter-spacing: .18em; line-height: 1.1; overflow-wrap: anywhere; }
  .code-expiry { color: var(--muted); font-size: 10.5px; }
  .code-expiry.expired { color: var(--red); font-weight: 600; }
  .code-actions { display: flex; justify-content: center; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
  .instructions { margin: 14px 0 0; padding: 0 0 0 18px; color: var(--muted); font-size: 11.5px; }
  .instructions li { margin: 5px 0; padding-left: 2px; }
  .qr-frame { display: grid; place-items: center; width: 220px; max-width: 100%; aspect-ratio: 1; margin: 0 auto; padding: 10px; border: 1px solid var(--line); border-radius: 12px; background: #fff; }
  .qr-frame img { width: 100%; height: 100%; object-fit: contain; border-radius: 4px; }
  .qr-placeholder { display: grid; place-items: center; gap: 7px; width: 100%; height: 100%; color: var(--faint); text-align: center; font-size: 10.5px; }
  .qr-placeholder .icon { width: 34px; height: 34px; }
  .pairing-side { display: flex; flex-direction: column; gap: 10px; align-items: center; text-align: center; }
  .pairing-side .btn { margin-top: 2px; }
  .pairing-side .help { color: var(--faint); font-size: 10.5px; max-width: 250px; }

  .detail-panel { margin-top: 16px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow-sm); overflow: hidden; }
  .detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 18px 20px; border-bottom: 1px solid var(--line); }
  .detail-head h3 { margin: 0; font-size: 15px; font-weight: 650; }
  .detail-head p { margin: 3px 0 0; color: var(--muted); font-size: 11.5px; }
  .detail-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1px; background: var(--line); }
  .detail-item { padding: 13px 16px; background: var(--surface); }
  .detail-item span { display: block; color: var(--faint); font-size: 9px; font-weight: 650; letter-spacing: .08em; text-transform: uppercase; }
  .detail-item b { display: block; margin-top: 4px; color: var(--text); font-size: 11.5px; font-weight: 550; overflow-wrap: anywhere; }
  .detail-list { padding: 16px 20px; border-top: 1px solid var(--line); }
  .detail-list h4 { margin: 0 0 8px; font-size: 11px; font-weight: 650; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; }
  .detail-list + .detail-list { border-top: 1px solid var(--line); }

  .pagination { display: flex; align-items: center; gap: 8px; margin-left: auto; color: var(--muted); font-size: 10.5px; }
  .pagination .btn { min-height: 28px; }

  .progress { height: 7px; border-radius: 999px; background: #eeeef0; overflow: hidden; }
  .progress > span { display: block; height: 100%; border-radius: inherit; background: var(--brand); }
  .progress-row { display: flex; align-items: center; gap: 10px; }
  .progress-row .progress { flex: 1; }
  .progress-label { min-width: 76px; color: var(--muted); font-size: 10.5px; text-align: right; font-variant-numeric: tabular-nums; }

  .package-list { display: flex; flex-direction: column; }
  .package-row { padding: 14px 20px; border-bottom: 1px solid #f0f0f1; }
  .package-row:last-child { border-bottom: 0; }
  .package-top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .package-top b { font-size: 12.5px; font-weight: 600; }
  .package-top span { color: var(--muted); font-size: 10.5px; }
  .package-meta { display: flex; gap: 13px; flex-wrap: wrap; margin-top: 7px; color: var(--faint); font-size: 10px; }
  .package-meta b { color: #3f3f46; font-weight: 550; }

  .health-list { display: flex; flex-direction: column; }
  .health-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 10px 20px; border-bottom: 1px solid #f0f0f1; font-size: 11.5px; }
  .health-row:last-child { border-bottom: 0; }
  .health-row span { color: var(--muted); }
  .health-row b { color: var(--text); font-weight: 600; text-align: right; }
  .health-row b.good { color: var(--green); }
  .health-row b.warn { color: var(--amber); }
  .health-row b.bad { color: var(--red); }

  .chart-wrap { padding: 16px 20px 18px; }
  .chart { display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 7px; align-items: end; height: 210px; padding-top: 8px; border-bottom: 1px solid var(--line); }
  .chart-day { display: flex; flex-direction: column; justify-content: flex-end; height: 100%; min-width: 0; }
  .chart-bars { display: flex; align-items: flex-end; justify-content: center; gap: 2px; height: 100%; }
  .chart-bar { width: 42%; max-width: 16px; min-height: 2px; border-radius: 3px 3px 0 0; background: var(--brand); }
  .chart-bar.delivered { background: #3f3f46; opacity: .82; }
  .chart-labels { display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 7px; margin-top: 7px; color: var(--faint); font-size: 8.5px; text-align: center; }
  .chart-legend { display: flex; gap: 14px; margin-top: 10px; color: var(--muted); font-size: 10px; }
  .chart-legend span { display: inline-flex; align-items: center; gap: 5px; }
  .chart-legend i { width: 8px; height: 8px; border-radius: 2px; background: var(--brand); }
  .chart-legend i.delivered { background: #3f3f46; }
  .chart-legend i.clicks { background: var(--amber); }

  .feed { display: flex; flex-direction: column; }
  .feed-item { display: flex; gap: 11px; padding: 11px 20px; border-bottom: 1px solid #f0f0f1; }
  .feed-item:last-child { border-bottom: 0; }
  .feed-dot { width: 7px; height: 7px; flex: 0 0 auto; margin-top: 6px; border-radius: 999px; background: var(--brand); }
  .feed-dot.success { background: #22c55e; }
  .feed-dot.warning { background: #eab308; }
  .feed-dot.danger { background: #ef4444; }
  .feed-dot.neutral { background: var(--faint); }
  .feed-copy { min-width: 0; }
  .feed-copy p { margin: 0; color: #3f3f46; font-size: 11.5px; line-height: 1.45; overflow-wrap: anywhere; }
  .feed-copy time { display: block; margin-top: 3px; color: var(--faint); font-size: 9.5px; }
  .feed-title { color: var(--text); font-weight: 600; }

  .timeline { padding: 4px 20px 18px; }
  .timeline-row { position: relative; display: grid; grid-template-columns: 118px 1fr; gap: 16px; padding: 12px 0 12px 16px; border-left: 1px solid var(--line); }
  .timeline-row::before { content: ""; position: absolute; left: -4px; top: 18px; width: 7px; height: 7px; border-radius: 999px; background: var(--faint); }
  .timeline-row.success::before { background: #22c55e; }
  .timeline-row.warning::before { background: #eab308; }
  .timeline-row.danger::before { background: #ef4444; }
  .timeline-row.brand::before { background: var(--brand); }
  .timeline-time { color: var(--faint); font-size: 9.5px; line-height: 1.4; }
  .timeline-copy p { margin: 0; color: var(--text); font-size: 11.5px; line-height: 1.45; overflow-wrap: anywhere; }
  .timeline-copy span { display: inline-block; margin-top: 4px; color: var(--faint); font-size: 9.5px; }

  .kv-list { display: flex; flex-direction: column; }
  .kv-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 10px 20px; border-bottom: 1px solid #f0f0f1; font-size: 11.5px; }
  .kv-row:last-child { border-bottom: 0; }
  .kv-row span { color: var(--muted); }
  .kv-row b { color: var(--text); font-weight: 550; text-align: right; overflow-wrap: anywhere; }

  .footer { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 14px 30px 22px; color: var(--faint); font-size: 10px; }
  .footer span:last-child { text-align: right; overflow-wrap: anywhere; }

  .toast {
    position: fixed; right: 20px; bottom: 20px; z-index: 110;
    max-width: min(380px, calc(100vw - 32px));
    padding: 11px 14px; border: 1px solid var(--line); border-left: 3px solid var(--brand);
    border-radius: 9px; background: var(--surface); color: var(--text);
    box-shadow: var(--shadow-md); font-size: 12px;
    opacity: 0; transform: translateY(8px); pointer-events: none;
    transition: opacity .18s ease, transform .18s ease;
  }
  .toast.show { opacity: 1; transform: translateY(0); }
  .toast.error { border-left-color: var(--red); }
  .toast.success { border-left-color: #22c55e; }

  .modal-backdrop { position: fixed; inset: 0; z-index: 120; display: grid; place-items: center; padding: 20px; background: rgba(24,24,27,.36); }
  .modal { width: min(440px, 100%); padding: 22px; border-radius: 12px; background: var(--surface); box-shadow: 0 24px 70px rgba(24,24,27,.25); }
  .modal h2 { margin: 0; font-size: 16px; font-weight: 650; letter-spacing: -.02em; }
  .modal p { margin: 8px 0 0; color: var(--muted); font-size: 12px; }
  .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }

  .spinner { width: 16px; height: 16px; border: 2px solid rgba(24,24,27,.16); border-top-color: var(--brand); border-radius: 999px; animation: spin .7s linear infinite; }
  .btn-primary .spinner { border-color: rgba(255,255,255,.35); border-top-color: #fff; }
  @keyframes spin { to { transform: rotate(360deg); } }

  .login-page { min-height: 100vh; display: grid; place-items: center; padding: 28px; background: var(--bg); }
  .login-wrap { width: min(920px, 100%); display: grid; grid-template-columns: minmax(0, 1fr) minmax(340px, .9fr); border: 1px solid var(--line); border-radius: 16px; overflow: hidden; background: var(--surface); box-shadow: var(--shadow-md); }
  .login-aside { display: flex; flex-direction: column; justify-content: space-between; gap: 32px; padding: 36px; background: #fafafa; border-right: 1px solid var(--line); }
  .login-aside .brand { align-self: flex-start; }
  .login-aside h1 { margin: 0; max-width: 360px; font-size: clamp(28px, 4vw, 38px); line-height: 1.08; letter-spacing: -.045em; font-weight: 650; }
  .login-aside p { max-width: 380px; margin: 12px 0 0; color: var(--muted); font-size: 13px; }
  .login-points { display: flex; flex-direction: column; gap: 10px; margin: 26px 0 0; padding: 0; list-style: none; }
  .login-points li { display: flex; align-items: center; gap: 8px; color: #52525b; font-size: 11.5px; }
  .login-points .icon { color: var(--green); }
  .login-foot { color: var(--faint); font-size: 10px; }
  .login-card { padding: 36px; display: flex; flex-direction: column; justify-content: center; }
  .login-card .eyebrow { margin: 0 0 7px; color: var(--brand-text); font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .login-card h2 { margin: 0; font-size: 24px; letter-spacing: -.035em; font-weight: 650; }
  .login-card > p { margin: 7px 0 0; color: var(--muted); font-size: 12px; }
  .login-form { display: flex; flex-direction: column; gap: 12px; margin-top: 24px; }
  .login-form .btn { margin-top: 2px; }
  .login-note { margin-top: 16px; color: var(--faint); font-size: 10.5px; line-height: 1.55; }
  .login-error { margin-top: 14px; }

  .drawer-scrim { display: none; }

  @media (max-width: 1180px) {
    .stat-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .detail-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  @media (max-width: 1024px) {
    .sidebar { width: 280px; transform: translateX(-100%); box-shadow: 0 0 40px rgba(24,24,27,.14); }
    .app-body, .app.collapsed .app-body { margin-left: 0; width: 100%; }
    .app.collapsed .sidebar { width: 280px; }
    .app.collapsed .brand-copy,
    .app.collapsed .nav-section-title,
    .app.collapsed .nav-link span,
    .app.collapsed .nav-link .nav-count,
    .app.collapsed .side-copy { display: block; }
    .app.collapsed .brand-copy { display: flex; }
    .app.collapsed .sidebar-head { justify-content: space-between; padding: 18px 18px 16px; }
    .app.collapsed .sidebar-nav { padding: 6px 12px 20px; }
    .app.collapsed .nav-link { justify-content: flex-start; padding: 8px 10px; }
    .app.collapsed .sidebar-foot { padding: 14px 16px 16px; align-items: stretch; }
    .app.collapsed .side-connection { justify-content: flex-start; width: auto; padding: 9px 10px; }
    .app.collapsed .sidebar-user { justify-content: flex-start; }
    .drawer-open .sidebar { transform: translateX(0); }
    .drawer-open .drawer-scrim { display: block; position: fixed; inset: 0; z-index: 45; background: rgba(24,24,27,.32); }
    .drawer-close { display: inline-grid; }
    .desktop-only { display: none !important; }
    .mobile-only { display: inline-grid !important; }
    .topbar { padding: 10px 18px; }
    .page { padding: 24px 18px 30px; }
    .footer { padding: 14px 18px 22px; }
    .panel-grid, .panel-grid.wide { grid-template-columns: 1fr; }
    .pairing-grid { grid-template-columns: 1fr; }
  }
  @media (max-width: 760px) {
    .stat-grid, .stat-grid.cols-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .stat { padding: 14px; }
    .page-head { flex-direction: column; gap: 12px; }
    .page-actions { justify-content: flex-start; padding-top: 0; }
    .connection-card { grid-template-columns: 1fr; padding: 18px; }
    .connection-actions { justify-content: flex-start; }
    .form-grid, .form-grid.two { grid-template-columns: 1fr 1fr; }
    .detail-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .topbar .profile-name { display: none; }
    .crumb span:first-child, .crumb .sep { display: none; }
    .chart { height: 180px; gap: 4px; }
    .chart-labels { gap: 4px; }
    .chart-labels span:nth-child(even) { visibility: hidden; }
    .toolbar { padding: 12px 14px; }
    .tabs { padding: 0 14px; }
    .login-wrap { grid-template-columns: 1fr; }
    .login-aside { display: none; }
    .login-card { padding: 28px 22px; }
  }
  @media (max-width: 520px) {
    .form-grid, .form-grid.two { grid-template-columns: 1fr; }
    .topbar-right { gap: 4px; }
    .status-pill { gap: 5px; padding: 5px 8px; }
    #header-status-text { max-width: 76px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .crumb strong { max-width: 116px; }
    .stat-grid, .stat-grid.cols-3 { gap: 9px; }
    .stat-value { font-size: 24px; }
    .topbar { padding: 8px 12px; }
    .page { padding: 18px 12px 26px; }
    .footer { padding: 12px 12px 20px; flex-direction: column; align-items: flex-start; }
    .footer span:last-child { text-align: left; }
    .detail-grid { grid-template-columns: 1fr; }
    .timeline-row { grid-template-columns: 1fr; gap: 4px; }
    .chart-labels span { font-size: 0; }
    .chart-labels span:nth-child(1), .chart-labels span:nth-child(8), .chart-labels span:nth-child(14) { font-size: 8.5px; }
    .pair-code { font-size: 28px; letter-spacing: .12em; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; scroll-behavior: auto !important; transition-duration: .001ms !important; }
  }
`;

export function loginPage({ error = '', configured = true } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>Sign in · Quick Ads WhatsApp</title>
<style>${styles}</style></head>
<body>
<main class="login-page">
  <section class="login-wrap">
    <div class="login-aside">
      <a class="brand" href="/">
        <span class="brand-mark"><img src="${LOGO_URL}" alt="Quick Ads logo"></span>
        <span class="brand-copy"><b>quickads</b><span>WhatsApp operations</span></span>
      </a>
      <div>
        <p class="eyebrow" style="margin:0 0 8px;color:var(--brand-text);font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">Private owner console</p>
        <h1>Keep the WhatsApp network running smoothly.</h1>
        <p>Connect the account, review recipients and groups, and monitor every campaign from one calm, focused workspace.</p>
        <ul class="login-points">
          <li><svg class="icon icon-sm"><use href="#i-check-circle"></use></svg> Real connection and delivery status</li>
          <li><svg class="icon icon-sm"><use href="#i-shield"></use></svg> Consent, frequency and opt-out safeguards</li>
          <li><svg class="icon icon-sm"><use href="#i-activity"></use></svg> Server-side distribution that keeps running</li>
        </ul>
      </div>
      <p class="login-foot">Quick Ads · centrally operated WhatsApp advertising</p>
    </div>
    <div class="login-card">
      <p class="eyebrow">Owner access</p>
      <h2>Sign in to the console</h2>
      <p>This area is restricted to the Quick Ads operations team.</p>
      ${!configured ? '<div class="alert alert-danger login-error"><svg class="icon icon-sm"><use href="#i-alert"></use></svg><span>Set <b>OWNER_PASSWORD</b> on the Railway service to enable this console.</span></div>' : ''}
      ${error ? `<div class="alert alert-danger login-error"><svg class="icon icon-sm"><use href="#i-alert"></use></svg><span>${escapeHtml(error)}</span></div>` : ''}
      <form class="login-form" method="post" action="/owner/login">
        <div class="field">
          <label for="password">Owner password</label>
          <input class="input" id="password" name="password" type="password" autocomplete="current-password" required ${configured ? '' : 'disabled'}>
        </div>
        <button class="btn btn-primary btn-block" type="submit" ${configured ? '' : 'disabled'}>Sign in</button>
      </form>
      <p class="login-note">The distribution engine runs on the server. Signing out or closing this page does not pause live campaigns.</p>
    </div>
  </section>
</main>
</body></html>`;
}

const navSections = [
  {
    title: 'Workspace',
    links: [
      ['overview', 'i-grid', 'Overview'],
      ['connection', 'i-whatsapp', 'WhatsApp Connection'],
      ['groups', 'i-users', 'Groups'],
      ['recipients', 'i-contact', 'Recipients'],
      ['campaigns', 'i-megaphone', 'Campaigns'],
    ],
  },
  {
    title: 'Operations',
    links: [
      ['distribution', 'i-send', 'Advertisement Distribution'],
      ['analytics', 'i-chart', 'Analytics'],
      ['activity', 'i-activity', 'Activity Logs'],
    ],
  },
  { title: 'System', links: [['settings', 'i-settings', 'Settings']] },
];

function navMarkup() {
  return navSections
    .map(
      (section) => `<div class="nav-section">
        <div class="nav-section-title">${section.title}</div>
        ${section.links
          .map(
            ([route, ico, label]) => `<a class="nav-link" href="#/${route}" data-route="${route}" title="${label}">
              <svg class="icon"><use href="#${ico}"></use></svg><span>${label}</span>
              ${route === 'recipients' ? '<span class="nav-count" id="nav-recipients-count" hidden></span>' : ''}
            </a>`,
          )
          .join('')}
      </div>`,
    )
    .join('');
}

export function dashboardPage({ publicUrl = '' } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>Quick Ads · WhatsApp operations</title>
<style>${styles}</style>
</head>
<body>
${iconSprite}
<div class="app" id="app">
  <div class="drawer-scrim" id="drawer-scrim"></div>
  <aside class="sidebar" id="sidebar" aria-label="Main navigation">
    <div class="sidebar-head">
      <a class="brand" href="#/overview">
        <span class="brand-mark"><img src="${LOGO_URL}" alt="Quick Ads logo"></span>
        <span class="brand-copy"><b>quickads</b><span>WhatsApp operations</span></span>
      </a>
      <button class="icon-btn drawer-close" id="drawer-close" type="button" aria-label="Close navigation"><svg class="icon"><use href="#i-close"></use></svg></button>
    </div>
    <nav class="sidebar-nav">${navMarkup()}</nav>
    <div class="sidebar-foot">
      <div class="side-connection">
        <span class="status-dot" id="side-status-dot"></span>
        <div class="side-copy"><b id="side-status-label">Checking connection</b><span id="side-phone">WhatsApp status</span></div>
      </div>
      <button class="sidebar-user" id="sidebar-user" type="button" aria-label="Open account menu">
        <span class="avatar">QA</span><span class="side-copy"><b>Owner</b><span>Operations team</span></span>
      </button>
    </div>
  </aside>

  <div class="app-body">
    <header class="topbar">
      <div class="topbar-left">
        <button class="icon-btn mobile-only" id="mobile-menu" type="button" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false"><svg class="icon"><use href="#i-menu"></use></svg></button>
        <button class="icon-btn desktop-only" id="sidebar-toggle" type="button" aria-label="Collapse sidebar"><svg class="icon"><use href="#i-panel"></use></svg></button>
        <div class="crumb"><span>Quick Ads</span><span class="sep">/</span><strong id="page-title">Overview</strong></div>
      </div>
      <div class="topbar-right">
        <button class="status-pill" id="header-status" type="button" aria-label="Open WhatsApp connection">
          <span class="status-dot" id="header-status-dot"></span><span id="header-status-text">Checking</span>
        </button>
        <button class="icon-btn" id="alerts-button" type="button" aria-label="View activity and alerts">
          <svg class="icon"><use href="#i-bell"></use></svg>
        </button>
        <div class="profile-wrap">
          <button class="profile-button" id="profile-button" type="button" aria-haspopup="menu" aria-expanded="false">
            <span class="avatar">QA</span><span class="profile-name">Owner</span><svg class="icon icon-sm"><use href="#i-chevron-down"></use></svg>
          </button>
          <div class="menu" id="profile-menu" role="menu" hidden>
            <div class="menu-head"><b>Quick Ads operations</b><span>Private owner console</span></div>
            <button type="button" role="menuitem" data-route-link="settings"><svg class="icon icon-sm"><use href="#i-settings"></use></svg>Settings</button>
            <button type="button" role="menuitem" data-route-link="connection"><svg class="icon icon-sm"><use href="#i-whatsapp"></use></svg>WhatsApp connection</button>
            <button type="button" role="menuitem" class="danger" data-action="logout"><svg class="icon icon-sm"><use href="#i-logout"></use></svg>Sign out</button>
          </div>
        </div>
      </div>
    </header>

    <main class="page" id="page" tabindex="-1">
      <div class="skeleton skeleton-line" style="width:180px"></div>
      <div class="skeleton skeleton-line" style="width:280px;height:24px"></div>
      <div class="stat-grid" style="margin-top:24px">
        <div class="skeleton skeleton-stat"></div><div class="skeleton skeleton-stat"></div>
        <div class="skeleton skeleton-stat"></div><div class="skeleton skeleton-stat"></div>
      </div>
      <div class="skeleton skeleton-table" style="margin-top:16px"></div>
    </main>
    <footer class="footer"><span>Quick Ads · WhatsApp operations console</span><span id="footer-source">${escapeHtml(publicUrl || 'Railway service')}</span></footer>
  </div>
</div>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<div id="modal-root"></div>
<script type="module" src="/owner/dashboard.js"></script>
</body></html>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}
