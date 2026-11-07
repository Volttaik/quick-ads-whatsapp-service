const styles = `
  :root {
    color-scheme: dark;
    --bg: #05070d;
    --bg-soft: #080d17;
    --panel: rgba(10, 16, 28, .82);
    --panel-strong: rgba(13, 21, 36, .96);
    --line: rgba(148, 163, 184, .15);
    --line-strong: rgba(148, 163, 184, .26);
    --text: #e8eef7;
    --muted: #8998ad;
    --faint: #5e6e84;
    --cyan: #64e6d4;
    --cyan-soft: rgba(100, 230, 212, .13);
    --blue: #6ea8fe;
    --blue-soft: rgba(110, 168, 254, .13);
    --amber: #f3c969;
    --amber-soft: rgba(243, 201, 105, .13);
    --rose: #fb7185;
    --rose-soft: rgba(251, 113, 133, .13);
    --green: #4ade80;
    --radius: 18px;
    --shadow: 0 24px 80px rgba(0, 0, 0, .38);
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    min-width: 320px;
    background:
      radial-gradient(900px 600px at 78% -10%, rgba(34, 211, 238, .09), transparent 60%),
      radial-gradient(700px 480px at 4% 18%, rgba(59, 130, 246, .08), transparent 62%),
      radial-gradient(700px 700px at 60% 110%, rgba(16, 185, 129, .06), transparent 60%),
      var(--bg);
    color: var(--text);
    font: 15px/1.5 "Inter", "SF Pro Text", "Segoe UI", system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  body::before {
    content: "";
    position: fixed;
    inset: 0;
    pointer-events: none;
    opacity: .3;
    background-image:
      linear-gradient(rgba(148, 163, 184, .035) 1px, transparent 1px),
      linear-gradient(90deg, rgba(148, 163, 184, .035) 1px, transparent 1px);
    background-size: 56px 56px;
    mask-image: linear-gradient(to bottom, black, transparent 82%);
  }
  a { color: inherit; text-decoration: none; }
  button, input, select { font: inherit; }
  button { cursor: pointer; }
  button:disabled { opacity: .5; cursor: not-allowed; }
  button:focus-visible, input:focus-visible, a:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
  .app { display: grid; grid-template-columns: 238px minmax(0, 1fr); min-height: 100vh; }
  .sidebar {
    position: sticky;
    top: 0;
    height: 100vh;
    display: flex;
    flex-direction: column;
    gap: 24px;
    padding: 24px 18px;
    border-right: 1px solid var(--line);
    background: linear-gradient(180deg, rgba(8, 13, 23, .94), rgba(5, 8, 14, .92));
    backdrop-filter: blur(18px);
    z-index: 20;
  }
  .brand { display: flex; align-items: center; gap: 11px; padding: 0 8px; }
  .brand-mark {
    position: relative;
    width: 32px;
    height: 32px;
    border-radius: 11px;
    background: conic-gradient(from 210deg, var(--cyan), var(--blue), #a78bfa, var(--cyan));
    box-shadow: 0 0 28px rgba(100, 230, 212, .22);
  }
  .brand-mark::after {
    content: "";
    position: absolute;
    inset: 8px;
    border-radius: 7px;
    background: #07101b;
    border: 1px solid rgba(255,255,255,.12);
  }
  .brand-text { display: flex; flex-direction: column; line-height: 1.12; }
  .brand-text b { font-size: 16px; letter-spacing: -.02em; }
  .brand-text span { color: var(--muted); font-size: 10px; letter-spacing: .14em; text-transform: uppercase; }
  .nav { display: flex; flex-direction: column; gap: 4px; }
  .nav-label { color: var(--faint); font-size: 10px; letter-spacing: .16em; text-transform: uppercase; padding: 0 12px 8px; }
  .nav a {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 10px;
    color: var(--muted);
    font-size: 13px;
    border: 1px solid transparent;
    transition: background .18s ease, color .18s ease, border-color .18s ease;
  }
  .nav a:hover, .nav a.active { color: var(--text); background: rgba(148, 163, 184, .07); border-color: var(--line); }
  .nav-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--faint); box-shadow: 0 0 0 4px rgba(148,163,184,.04); }
  .nav a.active .nav-dot { background: var(--cyan); box-shadow: 0 0 14px rgba(100,230,212,.55); }
  .sidebar-foot { margin-top: auto; display: flex; flex-direction: column; gap: 12px; padding: 14px 8px 0; border-top: 1px solid var(--line); }
  .connection-mini { display: flex; align-items: center; gap: 10px; }
  .connection-mini b { display: block; font-size: 12px; font-weight: 600; }
  .connection-mini span { display: block; color: var(--muted); font-size: 11px; }
  .status-light { width: 9px; height: 9px; border-radius: 50%; background: var(--amber); box-shadow: 0 0 14px rgba(243,201,105,.45); flex: 0 0 auto; }
  .status-light.connected { background: var(--green); box-shadow: 0 0 14px rgba(74,222,128,.45); }
  .status-light.error { background: var(--rose); box-shadow: 0 0 14px rgba(251,113,133,.45); }
  .fine { color: var(--faint); font-size: 11px; line-height: 1.55; }
  .main { min-width: 0; padding: 30px clamp(18px, 3vw, 46px) 46px; }
  .topbar { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; margin-bottom: 24px; }
  .eyebrow { margin: 0 0 6px; color: var(--cyan); font-size: 10px; font-weight: 650; letter-spacing: .18em; text-transform: uppercase; }
  h1, h2, h3, p { margin-top: 0; }
  h1 { margin-bottom: 5px; font-size: clamp(26px, 3vw, 42px); line-height: 1.04; letter-spacing: -.045em; font-weight: 620; }
  h2 { margin-bottom: 4px; font-size: 17px; letter-spacing: -.025em; font-weight: 600; }
  h3 { margin-bottom: 4px; font-size: 14px; letter-spacing: -.01em; font-weight: 600; }
  .sub { margin: 0; color: var(--muted); font-size: 13px; max-width: 620px; }
  .top-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
  .live-pill { display: inline-flex; align-items: center; gap: 7px; padding: 7px 11px; border: 1px solid var(--line); border-radius: 999px; color: var(--muted); font-size: 11px; background: rgba(8, 13, 23, .7); }
  .live-pill i { width: 6px; height: 6px; border-radius: 50%; background: var(--green); box-shadow: 0 0 12px rgba(74,222,128,.7); animation: breathe 2.8s ease-in-out infinite; }
  .ghost, .primary, .danger, .chip {
    border-radius: 10px;
    border: 1px solid var(--line-strong);
    background: rgba(148, 163, 184, .06);
    color: var(--text);
    padding: 9px 13px;
    font-size: 12px;
    transition: background .18s ease, border-color .18s ease, transform .18s ease;
  }
  .ghost:hover, .chip:hover { background: rgba(148, 163, 184, .12); border-color: rgba(148, 163, 184, .36); }
  .primary { background: linear-gradient(135deg, rgba(100,230,212,.9), rgba(110,168,254,.85)); border-color: transparent; color: #041017; font-weight: 700; }
  .primary:hover { filter: brightness(1.06); }
  .danger { color: #ffb4bf; border-color: rgba(251,113,133,.3); background: rgba(251,113,133,.08); }
  .danger:hover { background: rgba(251,113,133,.14); }
  .small { padding: 7px 10px; font-size: 11px; }
  .switch-label { display: inline-flex; align-items: center; gap: 9px; padding: 6px 10px 6px 12px; border: 1px solid var(--line); border-radius: 999px; background: rgba(8,13,23,.72); color: var(--muted); font-size: 11px; }
  .switch-label input { position: absolute; opacity: 0; pointer-events: none; }
  .switch { position: relative; width: 32px; height: 18px; border-radius: 999px; background: rgba(148,163,184,.18); border: 1px solid var(--line-strong); transition: background .2s ease; }
  .switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #cbd5e1; transition: transform .2s ease, background .2s ease; }
  .switch-label input:checked + .switch { background: rgba(100,230,212,.35); border-color: rgba(100,230,212,.45); }
  .switch-label input:checked + .switch::after { transform: translateX(14px); background: var(--cyan); }
  .panel {
    background: linear-gradient(180deg, rgba(13, 21, 36, .86), rgba(8, 14, 25, .82));
    border: 1px solid var(--line);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    backdrop-filter: blur(16px);
    position: relative;
    overflow: hidden;
  }
  .panel::before { content: ""; position: absolute; inset: 0 0 auto; height: 1px; background: linear-gradient(90deg, transparent, rgba(100,230,212,.28), transparent); opacity: .7; }
  .panel-pad { padding: 18px; }
  .panel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 18px 18px 0; }
  .panel-head .sub { font-size: 12px; }
  .panel-head .eyebrow { margin-bottom: 4px; }
  .hero { display: grid; grid-template-columns: minmax(0, 1.48fr) minmax(340px, .72fr); gap: 16px; margin-bottom: 16px; }
  .globe-card { min-height: 584px; display: flex; flex-direction: column; }
  .globe-wrap { position: relative; flex: 1; min-height: 510px; margin: 0 8px 8px; border-radius: 14px; overflow: hidden; background: radial-gradient(circle at 50% 44%, rgba(18, 48, 67, .45), rgba(4, 8, 15, .2) 52%, transparent 72%); }
  .globe-wrap::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 52%, transparent 42%, rgba(3,7,13,.58) 78%); }
  #globe-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
  #globe-canvas:active { cursor: grabbing; }
  .globe-fallback { position: absolute; inset: 0; display: grid; place-items: center; }
  .globe-fallback[hidden] { display: none; }
  .fallback-orb { position: relative; width: 250px; height: 250px; border: 1px solid rgba(100,230,212,.22); border-radius: 50%; box-shadow: inset 0 0 80px rgba(100,230,212,.08), 0 0 60px rgba(100,230,212,.08); }
  .fallback-orb::before, .fallback-orb::after { content: ""; position: absolute; inset: 38px; border: 1px solid rgba(110,168,254,.2); border-radius: 50%; animation: orbit 18s linear infinite; }
  .fallback-orb::after { inset: 82px; border-color: rgba(243,201,105,.25); animation-direction: reverse; animation-duration: 12s; }
  .globe-overlay { position: absolute; z-index: 2; pointer-events: none; }
  .globe-overlay.top-left { top: 16px; left: 16px; display: flex; gap: 16px; flex-wrap: wrap; }
  .globe-stat { display: flex; flex-direction: column; min-width: 62px; }
  .globe-stat b { font-size: 17px; letter-spacing: -.03em; }
  .globe-stat span { color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: .1em; }
  .globe-overlay.bottom-left { left: 16px; bottom: 16px; max-width: 330px; }
  .legend { display: flex; gap: 13px; flex-wrap: wrap; margin-bottom: 7px; color: var(--muted); font-size: 10px; }
  .legend span { display: inline-flex; align-items: center; gap: 5px; }
  .legend i { width: 6px; height: 6px; border-radius: 50%; background: var(--faint); }
  .legend i.eligible { background: var(--cyan); }
  .legend i.recent { background: var(--blue); }
  .legend i.selected { background: var(--amber); }
  .globe-toolbar { position: absolute; right: 14px; bottom: 14px; z-index: 3; display: flex; gap: 5px; padding: 4px; border: 1px solid var(--line); border-radius: 11px; background: rgba(5,9,16,.7); backdrop-filter: blur(10px); }
  .globe-toolbar .chip { border: 0; background: transparent; padding: 6px 9px; color: var(--muted); font-size: 10px; }
  .globe-toolbar .chip.active { color: var(--text); background: rgba(100,230,212,.12); }
  .privacy-pill, .badge {
    display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--line); border-radius: 999px;
    padding: 4px 9px; color: var(--muted); font-size: 10px; white-space: nowrap; background: rgba(148,163,184,.05);
  }
  .badge.distributing, .badge.scheduling, .badge.selecting, .badge.analysing { color: var(--cyan); border-color: rgba(100,230,212,.25); background: var(--cyan-soft); }
  .badge.completed { color: var(--green); border-color: rgba(74,222,128,.25); background: rgba(74,222,128,.1); }
  .badge.error { color: var(--rose); border-color: rgba(251,113,133,.25); background: var(--rose-soft); }
  .badge.paused, .badge.monitoring { color: var(--amber); border-color: rgba(243,201,105,.22); background: var(--amber-soft); }
  .engine-card { display: flex; flex-direction: column; gap: 13px; padding: 18px; }
  .engine-head { display: flex; align-items: center; gap: 11px; }
  .engine-head h2 { margin: 0; font-size: 20px; }
  .engine-head .badge { margin-left: auto; }
  .orb { position: relative; width: 34px; height: 34px; border-radius: 50%; flex: 0 0 auto; background: radial-gradient(circle at 38% 32%, #d9fffa, #64e6d4 28%, #2563eb 62%, #07111e 74%); box-shadow: 0 0 24px rgba(100,230,212,.32); }
  .orb::after { content: ""; position: absolute; inset: -5px; border: 1px solid rgba(100,230,212,.18); border-radius: 50%; animation: breathe 3s ease-in-out infinite; }
  .engine-card .muted { color: var(--muted); font-size: 12px; }
  .campaign-line { padding: 9px 10px; border: 1px solid var(--line); border-radius: 10px; color: var(--muted); font-size: 11px; background: rgba(148,163,184,.035); }
  .decision-card { border: 1px solid rgba(100,230,212,.16); border-radius: 13px; padding: 12px; background: linear-gradient(145deg, rgba(100,230,212,.055), rgba(110,168,254,.035)); }
  .decision-top { display: flex; justify-content: space-between; gap: 8px; color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: .09em; }
  .decision-card > p { margin: 8px 0 10px; font-size: 14px; line-height: 1.4; letter-spacing: -.01em; }
  .decision-metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
  .decision-metrics div { padding: 7px 6px; border-radius: 8px; background: rgba(5,9,16,.38); }
  .decision-metrics b { display: block; font-size: 16px; line-height: 1.1; }
  .decision-metrics span { display: block; color: var(--faint); font-size: 9px; text-transform: uppercase; letter-spacing: .06em; }
  .reasons { margin: 10px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 5px; }
  .reasons li { position: relative; padding-left: 11px; color: var(--muted); font-size: 10.5px; line-height: 1.45; }
  .reasons li::before { content: ""; position: absolute; left: 0; top: .55em; width: 4px; height: 4px; border-radius: 50%; background: var(--cyan); opacity: .7; }
  .engine-meta { display: flex; justify-content: space-between; gap: 10px; color: var(--faint); font-size: 10px; }
  .engine-meta b { color: var(--muted); font-weight: 500; }
  .feed-head { display: flex; justify-content: space-between; color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: .1em; padding-top: 2px; }
  .feed { display: flex; flex-direction: column; gap: 1px; max-height: 178px; overflow: auto; padding-right: 2px; }
  .feed-item { display: grid; grid-template-columns: 39px 1fr; gap: 7px; padding: 6px 0; border-bottom: 1px solid rgba(148,163,184,.07); }
  .feed-item time { color: var(--faint); font-size: 9px; padding-top: 2px; }
  .feed-item p { margin: 0; color: var(--muted); font-size: 10.5px; line-height: 1.4; }
  .feed-item.error p { color: #ffb4bf; }
  .feed-item.selection p, .feed-item.batch p { color: var(--text); }
  .feed .empty { color: var(--faint); font-size: 11px; }
  .metric-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px; }
  .metric { padding: 14px 14px 12px; border: 1px solid var(--line); border-radius: 13px; background: linear-gradient(160deg, rgba(13,21,36,.86), rgba(8,14,25,.8)); position: relative; overflow: hidden; }
  .metric::after { content: ""; position: absolute; left: 0; top: 0; height: 2px; width: 42%; background: linear-gradient(90deg, var(--cyan), transparent); opacity: .55; }
  .metric b { display: block; font-size: clamp(20px, 2vw, 30px); line-height: 1.05; letter-spacing: -.045em; }
  .metric span { display: block; margin-top: 4px; color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: .1em; }
  .metric small { display: block; margin-top: 3px; color: var(--faint); font-size: 9.5px; }
  .analytics-grid { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(300px, .7fr); gap: 16px; margin-bottom: 16px; }
  .chart-card { min-height: 330px; }
  .chart { padding: 12px 18px 18px; min-height: 244px; }
  .chart svg { display: block; width: 100%; height: auto; overflow: visible; }
  .chart-empty { display: grid; place-items: center; min-height: 190px; color: var(--faint); font-size: 12px; }
  .chart-legend { display: flex; gap: 14px; padding: 0 18px 16px; color: var(--muted); font-size: 10px; }
  .chart-legend span { display: inline-flex; align-items: center; gap: 5px; }
  .chart-legend i { width: 7px; height: 7px; border-radius: 2px; }
  .package-list { display: flex; flex-direction: column; gap: 12px; padding: 14px 18px 18px; }
  .package { padding: 10px 0; border-bottom: 1px solid rgba(148,163,184,.08); }
  .package:last-child { border-bottom: 0; }
  .package-top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
  .package-top b { font-size: 12px; }
  .package-top span { color: var(--muted); font-size: 10px; }
  .package-progress { height: 5px; border-radius: 99px; background: rgba(148,163,184,.1); overflow: hidden; margin: 8px 0 6px; }
  .package-progress i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--cyan), var(--blue)); }
  .package-meta { display: flex; gap: 10px; flex-wrap: wrap; color: var(--faint); font-size: 9.5px; }
  .package-meta b { color: var(--muted); font-weight: 500; }
  .lower-grid { display: grid; grid-template-columns: 1.1fr .9fr .9fr; gap: 16px; margin-bottom: 24px; }
  .lifecycle, .health-list, .channel-mix { padding: 14px 18px 18px; }
  .stage { display: flex; gap: 10px; align-items: flex-start; position: relative; padding-bottom: 12px; }
  .stage:last-child { padding-bottom: 0; }
  .stage::before { content: ""; position: absolute; left: 5px; top: 13px; bottom: 0; width: 1px; background: rgba(148,163,184,.12); }
  .stage:last-child::before { display: none; }
  .stage-dot { width: 11px; height: 11px; border-radius: 50%; border: 1px solid rgba(148,163,184,.3); background: var(--bg-soft); flex: 0 0 auto; margin-top: 2px; z-index: 1; }
  .stage.done .stage-dot { background: var(--cyan); border-color: var(--cyan); box-shadow: 0 0 10px rgba(100,230,212,.4); }
  .stage.active .stage-dot { border-color: var(--amber); background: var(--amber); box-shadow: 0 0 12px rgba(243,201,105,.35); animation: breathe 2s ease-in-out infinite; }
  .stage p { margin: 0; font-size: 11px; }
  .stage span { display: block; color: var(--faint); font-size: 9.5px; margin-top: 2px; }
  .health-row { display: flex; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid rgba(148,163,184,.08); font-size: 11px; }
  .health-row:last-child { border-bottom: 0; }
  .health-row span { color: var(--muted); }
  .health-row b { font-weight: 550; }
  .health-row b.good { color: var(--green); }
  .health-row b.warn { color: var(--amber); }
  .health-row b.bad { color: var(--rose); }
  .channel-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid rgba(148,163,184,.08); font-size: 11px; }
  .channel-row:last-child { border-bottom: 0; }
  .channel-row span { color: var(--muted); }
  .channel-row b { font-size: 15px; letter-spacing: -.02em; }
  .operations { margin-top: 8px; }
  .section-head { display: flex; justify-content: space-between; gap: 18px; align-items: flex-end; margin: 0 2px 12px; }
  .section-head h2 { font-size: 22px; margin-bottom: 2px; }
  .ops-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
  .ops-panel { padding: 18px; }
  .control-row { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
  .field { display: flex; flex-direction: column; gap: 5px; color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: .08em; }
  .field input { width: 100%; border: 1px solid var(--line-strong); border-radius: 9px; padding: 9px 10px; background: rgba(5,9,16,.65); color: var(--text); font-size: 12px; }
  .field-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
  .qrbox { width: 176px; height: 176px; border: 1px solid var(--line); border-radius: 12px; display: grid; place-items: center; background: #fff; padding: 7px; }
  .qrbox img { width: 160px; height: 160px; object-fit: contain; }
  .qrbox span { color: #6b7280; font-size: 10px; text-align: center; }
  .connection-grid { display: flex; gap: 18px; align-items: flex-start; }
  .connection-copy { flex: 1; min-width: 0; }
  .status-line { display: flex; align-items: center; gap: 8px; margin: 10px 0; }
  .status-line .badge { text-transform: capitalize; }
  .note { margin-top: 10px; padding: 9px 11px; border-radius: 9px; border: 1px solid rgba(100,230,212,.18); background: rgba(100,230,212,.06); color: var(--cyan); font-size: 11px; }
  .note[hidden] { display: none; }
  .error { margin-top: 10px; padding: 9px 11px; border-radius: 9px; border: 1px solid rgba(251,113,133,.22); background: rgba(251,113,133,.07); color: #ffb4bf; font-size: 11px; }
  .error[hidden] { display: none; }
  .table-wrap { overflow-x: auto; padding: 0 18px 18px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; color: var(--faint); font-weight: 500; padding: 9px 8px; border-bottom: 1px solid var(--line); text-transform: uppercase; letter-spacing: .08em; font-size: 9px; white-space: nowrap; }
  td { padding: 10px 8px; border-bottom: 1px solid rgba(148,163,184,.07); vertical-align: top; }
  tr:last-child td { border-bottom: 0; }
  td .sub { font-size: 10px; margin-top: 2px; }
  .status-chip { display: inline-flex; padding: 3px 7px; border-radius: 999px; font-size: 9px; text-transform: capitalize; background: rgba(148,163,184,.1); color: var(--muted); border: 1px solid var(--line); }
  .status-chip.connected, .status-chip.published, .status-chip.sent, .status-chip.approved, .status-chip.joined { color: var(--green); background: rgba(74,222,128,.08); border-color: rgba(74,222,128,.2); }
  .status-chip.pending, .status-chip.processing, .status-chip.connecting, .status-chip.qr { color: var(--amber); background: var(--amber-soft); border-color: rgba(243,201,105,.2); }
  .status-chip.failed, .status-chip.error, .status-chip.rejected, .status-chip.unsubscribed, .status-chip.disconnected { color: var(--rose); background: var(--rose-soft); border-color: rgba(251,113,133,.2); }
  .row-actions { display: flex; gap: 5px; flex-wrap: wrap; }
  .row-actions button { border-radius: 7px; padding: 5px 8px; font-size: 9px; }
  .empty-state { padding: 24px 12px; color: var(--faint); font-size: 11px; text-align: center; }
  .footer { display: flex; justify-content: space-between; gap: 12px; color: var(--faint); font-size: 10px; padding: 22px 2px 0; border-top: 1px solid var(--line); margin-top: 18px; }
  .toast { position: fixed; right: 20px; bottom: 20px; z-index: 100; max-width: 360px; padding: 11px 14px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--panel-strong); color: var(--text); font-size: 12px; box-shadow: var(--shadow); opacity: 0; transform: translateY(8px); pointer-events: none; transition: opacity .2s ease, transform .2s ease; }
  .toast.show { opacity: 1; transform: translateY(0); }
  .toast.error { border-color: rgba(251,113,133,.3); color: #ffb4bf; }
  .login { width: min(420px, calc(100% - 32px)); margin: 12vh auto; }
  .login .panel { padding: 28px; }
  .login h1 { font-size: 28px; }
  .login form { margin-top: 20px; display: flex; flex-direction: column; gap: 10px; }
  .login input { width: 100%; border: 1px solid var(--line-strong); border-radius: 9px; padding: 11px 12px; background: rgba(5,9,16,.65); color: var(--text); }
  .login .actions { display: flex; gap: 8px; margin-top: 4px; }
  .toolbar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; padding: 12px 18px 0; }
  .toolbar input, .toolbar select { border: 1px solid var(--line-strong); border-radius: 9px; padding: 8px 10px; background: rgba(5,9,16,.65); color: var(--text); font-size: 12px; }
  .toolbar input { min-width: 220px; flex: 1; }
  .pagination { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); font-size: 11px; margin-left: auto; }
  .detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; padding: 4px 18px 16px; }
  .detail-item { padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: rgba(148,163,184,.04); }
  .detail-item span { display: block; color: var(--faint); font-size: 9px; text-transform: uppercase; letter-spacing: .08em; }
  .detail-item b { display: block; margin-top: 3px; font-size: 12px; font-weight: 550; overflow-wrap: anywhere; }
  .participant-panel { border-top: 1px solid var(--line); }
  .participant-panel[hidden] { display: none; }
  .participant-panel .section-head { padding: 14px 18px 0; margin: 0; }
  @keyframes breathe { 0%, 100% { opacity: .55; transform: scale(.96); } 50% { opacity: 1; transform: scale(1.04); } }
  @keyframes orbit { to { transform: rotate(360deg); } }
  @media (max-width: 1240px) {
    .metric-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .lower-grid { grid-template-columns: 1fr 1fr; }
    .lower-grid > :first-child { grid-column: 1 / -1; }
  }
  @media (max-width: 1040px) {
    .app { grid-template-columns: 1fr; }
    .sidebar { position: relative; height: auto; padding: 14px 16px; flex-direction: row; align-items: center; gap: 16px; border-right: 0; border-bottom: 1px solid var(--line); }
    .nav { flex-direction: row; overflow-x: auto; margin-left: auto; }
    .nav-label, .sidebar-foot { display: none; }
    .nav a { white-space: nowrap; padding: 7px 9px; }
    .hero, .analytics-grid, .ops-grid { grid-template-columns: 1fr; }
    .globe-card { min-height: 470px; }
    .globe-wrap { min-height: 400px; }
    .engine-card { min-height: 0; }
    .topbar { flex-direction: column; }
    .top-actions { justify-content: flex-start; }
  }
  @media (max-width: 720px) {
    .main { padding: 20px 12px 34px; }
    .sidebar { overflow-x: auto; }
    .brand-text span { display: none; }
    .nav a span:last-child { display: none; }
    .metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .lower-grid { grid-template-columns: 1fr; }
    .lower-grid > :first-child { grid-column: auto; }
    .decision-metrics { grid-template-columns: repeat(2, 1fr); }
    .globe-card { min-height: 430px; }
    .globe-wrap { min-height: 360px; margin: 0 4px 4px; }
    .globe-overlay.top-left { gap: 9px; }
    .globe-overlay.bottom-left { max-width: 220px; }
    .globe-overlay.bottom-left .fine { display: none; }
    .connection-grid { flex-direction: column-reverse; }
    .qrbox { width: 100%; height: auto; aspect-ratio: 1; }
    .qrbox img { width: 100%; height: 100%; }
    .field-row { grid-template-columns: 1fr; }
    .footer { flex-direction: column; }
    .top-actions .live-pill { display: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; scroll-behavior: auto !important; }
  }
`;

export function loginPage({ error = '', configured = true } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><title>Quick Ads · Intelligence command centre</title><style>${styles}</style></head>
<body>
<main class="login"><section class="panel" style="padding:28px">
  <div class="brand" style="padding:0 0 18px"><span class="brand-mark"></span><span class="brand-text"><b>quick ads</b><span>Intelligence command centre</span></span></div>
  <p class="eyebrow">Owner access</p>
  <h1>Enter the<br>command centre.</h1>
  <p class="sub">This private console controls the centrally operated Quick Ads WhatsApp distribution service. Customers never see it.</p>
  ${!configured ? '<p class="error">Set OWNER_PASSWORD on the Railway service to enable this console.</p>' : ''}
  ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
  <form method="post" action="/owner/login">
    <label class="field" for="password">Owner password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required ${configured ? '' : 'disabled'}>
    <div class="actions"><button class="primary" type="submit" ${configured ? '' : 'disabled'}>Sign in</button></div>
  </form>
  <p class="fine" style="margin-top:18px">Distribution decisions always run on the server. Closing this dashboard does not stop the engine.</p>
</section></main>
</body></html>`;
}

export function dashboardPage({ publicUrl = '' } = {}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><title>Quick Ads · Intelligence command centre</title>
<style>${styles}</style>
<script type="importmap">{"imports":{"three":"/owner/vendor/three.module.js"}}</script>
</head>
<body>
<div class="app">
  <aside class="sidebar">
    <a class="brand" href="#overview"><span class="brand-mark"></span><span class="brand-text"><b>quick ads</b><span>Intelligence</span></span></a>
    <nav class="nav" aria-label="Dashboard sections">
      <span class="nav-label">Command centre</span>
      <a href="#overview" class="active"><span class="nav-dot"></span><span>Overview</span></a>
      <a href="#analytics"><span class="nav-dot"></span><span>Analytics</span></a>
      <a href="#operations"><span class="nav-dot"></span><span>Operations</span></a>
      <a href="#approvals"><span class="nav-dot"></span><span>Approvals</span></a>
      <a href="#groups"><span class="nav-dot"></span><span>Groups</span></a>
      <a href="#participants"><span class="nav-dot"></span><span>Participants</span></a>
    </nav>
    <div class="sidebar-foot">
      <div class="connection-mini"><span id="side-status-light" class="status-light"></span><div><b id="side-status-label">Connecting</b><span id="side-phone">WhatsApp status</span></div></div>
      <p class="fine">Owner-only console. The autonomous engine runs server-side.</p>
      <button id="logout" class="ghost small" type="button">Sign out</button>
    </div>
  </aside>

  <main class="main">
    <header class="topbar">
      <div>
        <p class="eyebrow">Quick Ads network</p>
        <h1>Advertising intelligence</h1>
        <p class="sub">Autonomous distribution, recipient relevance and live delivery intelligence across the WhatsApp network.</p>
      </div>
      <div class="top-actions">
        <span class="live-pill"><i></i> Live data</span>
        <span class="fine" id="last-updated">Waiting for first sync</span>
        <button id="visual-toggle" class="ghost" type="button">Pause motion</button>
        <label class="switch-label" title="When off, new opt-ins and groups wait for review."><span>Auto approve</span><input id="auto-approve" type="checkbox"><span class="switch"></span></label>
      </div>
    </header>

    <section class="hero" id="overview">
      <section class="panel globe-card">
        <div class="panel-head">
          <div><p class="eyebrow">Recipient network</p><h2>Global distribution map</h2><p class="sub">Anonymised recipient nodes. Selection and dispatch illuminate only from backend events.</p></div>
          <span class="privacy-pill">No private identifiers</span>
        </div>
        <div class="globe-wrap" id="globe-wrap">
          <canvas id="globe-canvas" aria-label="Interactive anonymised WhatsApp recipient network globe"></canvas>
          <div class="globe-fallback" id="globe-fallback" hidden>
            <div class="fallback-orb" aria-hidden="true"></div>
          </div>
          <div class="globe-overlay top-left">
            <span class="globe-stat"><b id="globe-total">0</b><span>registered</span></span>
            <span class="globe-stat"><b id="globe-eligible">0</b><span>eligible</span></span>
            <span class="globe-stat"><b id="globe-sampled">0</b><span>nodes shown</span></span>
          </div>
          <div class="globe-overlay bottom-left">
            <div class="legend"><span><i class="eligible"></i>Eligible</span><span><i class="recent"></i>Recent</span><span><i class="selected"></i>Selected</span></div>
            <p class="fine">Rotate and zoom to inspect aggregated distribution. Nodes are hashed; JIDs and phone numbers never reach this view.</p>
          </div>
          <div class="globe-toolbar" role="group" aria-label="Globe visualization mode">
            <button type="button" class="chip active" data-globe-mode="network">Network</button>
            <button type="button" class="chip" data-globe-mode="eligibility">Eligibility</button>
            <button type="button" class="chip" data-globe-mode="activity">Activity</button>
          </div>
        </div>
      </section>

      <aside class="panel engine-card">
        <div class="engine-head"><span class="orb" aria-hidden="true"></span><div><p class="eyebrow">Autonomous engine</p><h2 id="engine-label">Initialising</h2></div><span id="engine-phase" class="badge">booting</span></div>
        <p id="engine-message">Waiting for the first engine snapshot.</p>
        <div id="engine-campaign" class="campaign-line">No campaign is being processed right now.</div>
        <div class="decision-card">
          <div class="decision-top"><span>Latest decision</span><span id="decision-time">—</span></div>
          <p id="decision-headline">Waiting for a paid campaign.</p>
          <div class="decision-metrics">
            <div><b id="decision-evaluated">0</b><span>evaluated</span></div>
            <div><b id="decision-eligible">0</b><span>eligible</span></div>
            <div><b id="decision-selected">0</b><span>selected</span></div>
            <div><b id="decision-excluded">0</b><span>excluded</span></div>
          </div>
          <ul id="decision-reasons" class="reasons"></ul>
        </div>
        <div class="engine-meta"><span>Next batch <b id="next-batch">—</b></span><span>Last batch <b id="last-batch">—</b></span></div>
        <div class="feed-head"><span>Engine activity</span><span id="feed-count">0 events</span></div>
        <div id="engine-feed" class="feed"><p class="empty">Waiting for engine events…</p></div>
      </aside>
    </section>

    <section class="metric-grid" id="metric-grid" aria-label="Live network and distribution metrics"></section>

    <section class="analytics-grid" id="analytics">
      <section class="panel chart-card">
        <div class="panel-head"><div><p class="eyebrow">Distribution activity</p><h2>Messages over time</h2><p class="sub">Actual recipient sends, confirmations and tracked clicks.</p></div><span class="badge">Last 14 days</span></div>
        <div id="daily-chart" class="chart"></div>
        <div class="chart-legend"><span><i style="background:var(--cyan)"></i>Sent</span><span><i style="background:var(--blue)"></i>Delivered</span><span><i style="background:var(--amber)"></i>Clicks</span></div>
      </section>
      <section class="panel">
        <div class="panel-head"><div><p class="eyebrow">Campaign portfolio</p><h2>Package performance</h2><p class="sub">Real reach and delivery by package.</p></div></div>
        <div id="package-list" class="package-list"><p class="empty-state">No paid campaigns yet.</p></div>
      </section>
    </section>

    <section class="lower-grid">
      <section class="panel">
        <div class="panel-head"><div><p class="eyebrow">Live batch lifecycle</p><h2>From evaluation to confirmation</h2></div></div>
        <div id="lifecycle" class="lifecycle"></div>
      </section>
      <section class="panel">
        <div class="panel-head"><div><p class="eyebrow">Channels</p><h2>Distribution mix</h2></div></div>
        <div id="channel-mix" class="channel-mix"></div>
      </section>
      <section class="panel">
        <div class="panel-head"><div><p class="eyebrow">Operational health</p><h2>Live safeguards</h2></div></div>
        <div id="network-health" class="health-list"></div>
      </section>
    </section>

    <section class="operations" id="operations">
      <div class="section-head"><div><p class="eyebrow">Operations</p><h2>Connection and controls</h2></div><span class="privacy-pill">Owner only</span></div>
      <div class="ops-grid">
        <section class="panel ops-panel" id="connection-panel">
          <div class="panel-head" style="padding:0"><div><p class="eyebrow">WhatsApp connection</p><h3>Service link</h3></div><span id="status" class="status-chip">loading</span></div>
          <div class="connection-grid" style="margin-top:14px">
            <div class="connection-copy">
              <div class="status-line"><span id="side-status-light-2" class="status-light"></span><span id="phone" class="fine"></span></div>
              <p id="last-error" class="error" hidden></p>
              <div class="control-row"><button id="restart" class="primary small" type="button">Restart / new QR</button><button id="reset" class="danger small" type="button">Reset session</button></div>
              <div style="margin-top:16px"><label class="field" for="phone-input">Pair with a phone number</label><input id="phone-input" placeholder="+2348000000000" inputmode="tel"><div class="control-row"><button id="pair" class="ghost small" type="button">Request pairing code</button></div><div id="pairing" class="note" hidden></div></div>
            </div>
            <div class="qrbox"><img id="qr" alt="WhatsApp QR code" hidden><span id="qr-placeholder">No QR right now.<br>Restart to request one.</span></div>
          </div>
        </section>

        <section class="panel ops-panel" id="settings-panel">
          <div class="panel-head" style="padding:0"><div><p class="eyebrow">Distribution controls</p><h3>Frequency safeguards</h3></div><span id="auto-state" class="badge">OFF</span></div>
          <p class="sub" style="margin-top:10px">Auto Approve is off by default. When off, new opt-ins and groups wait for review. The engine never overrides STOP, spacing, per-recipient or global send limits.</p>
          <div class="field-row">
            <label class="field">Ads / recipient / day<input id="daily-limit" type="number" min="0" max="10" step="1"></label>
            <label class="field">Ads / rolling 7 days<input id="weekly-limit" type="number" min="1" max="20" step="1"></label>
            <label class="field">Engine batch floor<input id="batch-size" type="number" min="1" max="100" step="1"></label>
            <label class="field">Minimum gap between ads (hours)<input id="min-spacing" type="number" min="1" max="168" step="1"></label>
            <label class="field">Global sends / hour<input id="hourly-limit" type="number" min="5" max="300" step="1"></label>
            <label class="field">Global sends / day<input id="daily-limit-global" type="number" min="50" max="2000" step="1"></label>
          </div>
          <div class="control-row"><button id="save-settings" class="primary small" type="button">Save controls</button></div>
          <div id="settings-note" class="note" hidden></div>
        </section>
      </div>

      <section class="panel" style="margin-bottom:16px">
        <div class="panel-head"><div><p class="eyebrow">Queue health</p><h2>Submission queue</h2></div><span class="badge" id="worker-label">worker</span></div>
        <p id="current" class="sub" style="padding:6px 18px 0"></p>
        <div id="queue-error" class="error" style="margin:0 18px 12px" hidden></div>
        <div id="queue-rows" class="table-wrap"><p class="empty-state">Loading queue…</p></div>
      </section>

      <div class="ops-grid">
        <section class="panel" id="approvals">
          <div class="panel-head"><div><p class="eyebrow">Audience</p><h2>Recipient approvals</h2></div><span class="badge" id="approval-count">0 pending</span></div>
          <div id="recipient-rows" class="table-wrap"><p class="empty-state">Loading approvals…</p></div>
        </section>
        <section class="panel" id="groups">
          <div class="panel-head"><div><p class="eyebrow">Group network</p><h2>Distribution groups</h2></div><span class="badge" id="group-count">0 groups</span></div>
          <div id="group-rows" class="table-wrap"><p class="empty-state">Loading groups…</p></div>
        </section>
      </div>

      <section class="panel" id="participants" style="margin-bottom:16px">
        <div class="panel-head">
          <div><p class="eyebrow">Recipient directory</p><h2>Group participants</h2><p class="sub" id="participant-summary">Deduplicated across every discovered group. Participants can receive private ads until they reply STOP.</p></div>
          <span class="badge" id="participant-count">0 participants</span>
        </div>
        <div class="toolbar">
          <input id="participant-search" type="search" placeholder="Search by name or phone" aria-label="Search participants">
          <select id="participant-view" aria-label="Participant view">
            <option value="all">All participants</option>
            <option value="new">New (last 7 days)</option>
            <option value="multi">In multiple groups</option>
            <option value="removed">Removed</option>
            <option value="eligible">Messageable for private ads</option>
            <option value="unsubscribed">Unsubscribed</option>
          </select>
          <select id="participant-group" aria-label="Filter by group"><option value="">All groups</option></select>
          <div class="pagination"><button id="participant-prev" class="ghost small" type="button">Prev</button><span id="participant-page">Page 1</span><button id="participant-next" class="ghost small" type="button">Next</button></div>
        </div>
        <div id="participant-rows" class="table-wrap"><p class="empty-state">Loading participants…</p></div>
        <div id="participant-detail" class="participant-panel" hidden></div>
      </section>
    </section>

    <footer class="footer"><span>Quick Ads intelligence command centre · server-side distribution</span><span id="footer-source">${escapeHtml(publicUrl || 'Railway service')}</span></footer>
  </main>
</div>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<script type="module" src="/owner/dashboard.js"></script>
</body></html>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}
