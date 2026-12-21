/* JobPilot dashboard. Reads data/dashboard.json from your PRIVATE GitHub repo with your own key (kept in this
   browser only) and acts through the same commands as your phone cards (/send, /skip, /redraft, /applied ...).
   Safety: every value from your data is set as TEXT (never as HTML), links must start with https://, and the
   page loads nothing from anywhere except itself and api.github.com (see the Content-Security-Policy). */
'use strict';
(() => {
  // ------------------------------------------------------------------ tiny DOM helpers (text only)
  const SVGNS = 'http://www.w3.org/2000/svg';
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') el.style.cssText = v;   // CSSOM: allowed by the page's CSP (style="" attributes are not)
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    add(el, kids);
    return el;
  }
  function add(el, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k === null || k === undefined || k === false || k === '') continue;
      el.append(k instanceof Node ? k : document.createTextNode(String(k)));
    }
    return el;
  }
  function sv(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, String(v));
    }
    for (const k of kids.flat()) if (k) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
    return el;
  }
  const ICONS = {
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
    briefcase: 'M3 7h18v13H3z M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2 M3 13h18',
    mail: 'M3 5h18v14H3z M3 7l9 6 9-6',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
    news: 'M4 4h13v16H6a2 2 0 0 1-2-2z M17 8h3v10a2 2 0 0 1-2 2 M8 8h5 M8 12h5 M8 16h3',
    cloud: 'M7 18a5 5 0 1 1 1.3-9.83A6 6 0 0 1 20 11a4 4 0 0 1-1 7z',
    sliders: 'M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6',
    refresh: 'M21 12a9 9 0 1 1-2.64-6.36 M21 3v6h-6',
    sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.22 4.22l1.42 1.42 M18.36 18.36l1.42 1.42 M1 12h2 M21 12h2 M4.22 19.78l1.42-1.42 M18.36 5.64l1.42-1.42',
    moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35',
    send: 'M22 2 11 13 M22 2l-7 20-4-9-9-4z',
    x: 'M18 6 6 18 M6 6l12 12',
    pen: 'M12 20h9 M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2',
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M9 13h6 M9 17h6',
    ext: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6 M15 3h6v6 M10 14 21 3',
    check: 'M20 6 9 17l-5-5',
    alert: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z M12 9v4 M12 17h.01',
    zap: 'M13 2 3 14h9l-1 8 10-12h-9z',
    userplus: 'M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M20 8v6 M23 11h-6',
    link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71 M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
    play: 'M6 4l14 8-14 8z',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9',
    key: 'M21 2l-2 2 M15.5 7.5l3 3L22 7l-3-3 M11.39 11.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78z M11.39 11.61 15.5 7.5',
    info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 16v-4 M12 8h.01',
    reply: 'M9 17l-5-5 5-5 M20 18v-2a4 4 0 0 0-4-4H4',
    globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M2 12h20 M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
    star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z',
    ban: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M4.93 4.93l14.14 14.14',
    hourglass: 'M5 22h14 M5 2h14 M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22 M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2',
    logo: 'M4 16l5-10 3 6 2-3 6 9',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3',
    sparkle: 'M12 3v4 M12 17v4 M3 12h4 M17 12h4 M5.6 5.6l2.8 2.8 M15.6 15.6l2.8 2.8 M5.6 18.4l2.8-2.8 M15.6 8.4l2.8-2.8',
    copy: 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2z M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  };
  function icon(name, cls) {
    const svg = sv('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: cls || null });
    for (const d of (ICONS[name] || '').split(' M')) svg.append(sv('path', { d: d.startsWith('M') ? d : 'M' + d }));
    return svg;
  }
  const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : null);
  const extLink = (url, label, cls) => {
    const u = safeUrl(url);
    return u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', class: cls || null }, label) : null;
  };
  // A link written out so you can see where it goes: "linkedin.com/jobs/view/4500982234".
  const prettyUrl = (url) => {
    const u = safeUrl(url);
    if (!u) return '';
    const t = u.replace(/^https:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/$/, '');
    return t.length > 64 ? `${t.slice(0, 61)}…` : t;
  };
  const plural = (n, one, many) => `${fmtN(n)} ${n === 1 ? one : (many || one + 's')}`;
  const fmtN = (n) => (n === null || n === undefined ? '–' : Number(n).toLocaleString('en-IN'));

  // ------------------------------------------------------------------ time (always IST)
  const IST = 'Asia/Kolkata';
  const fTime = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hour12: false });
  const fDay = new Intl.DateTimeFormat('en-GB', { timeZone: IST, weekday: 'short', day: 'numeric', month: 'short' });
  const fShort = new Intl.DateTimeFormat('en-GB', { timeZone: IST, day: 'numeric', month: 'short' });
  const fKey = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' });
  const fHour = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: 'numeric', hour12: false });
  const toDate = (iso) => (iso ? new Date(iso) : null);
  const time = (iso) => (iso ? fTime.format(toDate(iso)) : '');
  const day = (iso) => (iso ? fDay.format(toDate(iso)) : '');
  const dayKey = (d) => fKey.format(d instanceof Date ? d : toDate(d));
  const when = (iso) => (iso ? `${day(iso)}, ${time(iso)}` : '');
  function ago(iso) {
    if (!iso) return '';
    const s = (Date.now() - toDate(iso).getTime()) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    const d = Math.round(s / 86400);
    return d === 1 ? 'yesterday' : `${d} days ago`;
  }
  function dayLabel(key) {
    const today = dayKey(new Date());
    const yest = dayKey(new Date(Date.now() - 86400000));
    if (key === today) return 'Today';
    if (key === yest) return 'Yesterday';
    return fDay.format(new Date(key + 'T12:00:00+05:30'));
  }
  // Each cloud run is started by an hourly timer in your Google account, 6 am to midnight IST
  // (GitHub's own schedule is only a backup: it runs hours late on new accounts).
  const isAutoRun = (r) => r.event === 'schedule' || /^Hourly check/.test(r.display_title || '');
  function nextRun(now = new Date()) {         // "~22:15 IST", "within the hour" or "about 6 am"
    const istHour = (ms) => new Date(ms + 5.5 * 3600000).getUTCHours();
    if (istHour(now.getTime()) < 6) return 'about 6 am';
    const last = (S.runs || []).find(isAutoRun);
    if (last) {
      const t = toDate(last.created_at).getTime() + 3600000;
      if (istHour(t) < 6) return 'about 6 am';
      if (t > now.getTime() && t - now.getTime() <= 3600000) return `~${time(new Date(t).toISOString())} IST`;
    }
    return 'within the hour';
  }
  function nextWindow(now = new Date()) {      // 09:30-17:30 IST, Mon-Fri
    const ist = (x) => new Date(x.getTime() + 5.5 * 3600000);
    for (let i = 0; i < 8; i++) {
      const c = new Date(now.getTime() + i * 86400000);
      const l = ist(c);
      const dow = l.getUTCDay();
      if (dow === 0 || dow === 6) continue;
      const start = Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate(), 9, 30) - 5.5 * 3600000;
      const end = Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate(), 17, 30) - 5.5 * 3600000;
      if (now.getTime() < end) return new Date(Math.max(start, now.getTime()));
    }
    return null;
  }

  // ------------------------------------------------------------------ settings & key (this browser only)
  const KEY = 'jobpilot.dashboard.v1';
  const LOCAL = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  function guessRepo() {
    const m = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
    return m ? `${m[1]}/jobpilot` : '';
  }
  function loadCfg() {
    for (const store of [localStorage, sessionStorage]) {
      try {
        const v = JSON.parse(store.getItem(KEY) || 'null');
        if (v && v.token && v.repo) return v;
      } catch (_) { /* ignore */ }
    }
    return null;
  }
  function saveCfg(cfg, remember) {
    clearCfg();
    (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(cfg));
  }
  function clearCfg() { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch (_) { /* ignore */ } }
  const theme = {
    get: () => localStorage.getItem('jobpilot.theme') || 'system',
    set(v) { localStorage.setItem('jobpilot.theme', v); theme.apply(); },
    apply() { const v = theme.get(); if (v === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v; },
    dark: () => (theme.get() === 'dark') || (theme.get() === 'system' && matchMedia('(prefers-color-scheme: dark)').matches),
  };
  theme.apply();

  // ------------------------------------------------------------------ state
  const S = {
    cfg: loadCfg(), data: null, etag: null, error: null, loading: false, runs: null, runsError: null,
    idx: null, pending: JSON.parse(sessionStorage.getItem('jobpilot.pending') || '{}'),
    f: { feed: 'all', feedQ: '', feedN: 150, jobs: 'open', jobsQ: '', fam: 'all', remote: false, pay: false, prio: 'all',
         group: true, sort: 'score', mail: 'waiting', people: 'contacts', newsCo: 'all', newsTag: 'all' },
    dirty: false,
  };
  const savePending = () => sessionStorage.setItem('jobpilot.pending', JSON.stringify(S.pending));

  // ------------------------------------------------------------------ GitHub API
  class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  async function api(path, { method = 'GET', body = null, accept = 'application/vnd.github+json', etag = null, raw = false } = {}) {
    if (!S.cfg) throw new ApiError(0, 'Not connected');
    const headers = { Authorization: `Bearer ${S.cfg.token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' };
    if (etag) headers['If-None-Match'] = etag;
    if (body) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(`https://api.github.com${path}`, { method, headers, body: body ? JSON.stringify(body) : null, cache: 'no-store' });
    } catch (e) { throw new ApiError(0, 'No connection to GitHub. Check your internet.'); }
    if (res.status === 304) return { notModified: true };
    if (!res.ok) {
      let msg = '';
      try { msg = (await res.json()).message || ''; } catch (_) { /* ignore */ }
      throw new ApiError(res.status, msg || res.statusText);
    }
    if (res.status === 204) return { ok: true };
    if (raw === 'blob') return { blob: await res.blob() };
    return { json: raw ? null : await res.json(), text: raw ? await res.text() : null, etag: res.headers.get('ETag') };
  }
  const repoPath = () => `/repos/${S.cfg.repo}`;

  async function loadData(force = false) {
    if (S.loading) return;
    S.loading = true;
    let changed = force;
    try {
      let d = null, etag = null;
      if (!S.cfg && LOCAL) {
        const r = await fetch('data.json', { cache: 'no-store' });
        if (!r.ok) throw new ApiError(r.status, 'data.json not found next to this page');
        d = await r.json();
      } else {
        const r = await api(`${repoPath()}/contents/data/dashboard.json?ref=main`,
          { accept: 'application/vnd.github.raw+json', etag: force ? null : S.etag, raw: true });
        if (!r.notModified) { d = JSON.parse(r.text); etag = r.etag; }
      }
      if (d && (!S.data || d.generated_at !== S.data.generated_at)) { setData(d, etag); changed = true; }
      else if (etag) S.etag = etag;
      if (S.error) changed = true;
      S.error = null;
    } catch (e) {
      changed = true;
      S.error = e;
      if (e.status === 401) { S.connectError = 'GitHub did not accept that key (it may have expired). Make a new one and connect again.'; S.cfg = null; clearCfg(); }
      else if (e.status === 404) S.error = new ApiError(404, S.data ? e.message
        : 'No dashboard data yet. It appears after the next cloud run (every hour, 6 am to midnight IST). If it stays empty, check that your key can read the jobpilot repository.');
      else if (e instanceof SyntaxError) S.error = new ApiError(0, 'The dashboard data could not be read. It is rebuilt on the next cloud run.');
    } finally {
      S.loading = false;
      if (changed) paint(!!S.page);              // first load draws everything; later ones are quiet refreshes
    }
  }
  // A draft's "fingerprint": when it changes after a command, the cloud has handled that command.
  const fp = (x) => (x ? [x.status, x.approved, x.test_sent, x.snoozed_until, x.subject, (x.body || '').length].join('|') : '');
  function setData(d, etag) {
    S.data = d; S.etag = etag;
    S.idx = {
      jobs: new Map(d.jobs.map((j) => [j.id, j])),
      drafts: new Map(d.drafts.map((x) => [x.id, x])),
      contacts: new Map(d.contacts.map((c) => [c.id, c])),
    };
    const gen = toDate(d.generated_at).getTime();
    let changed = false;
    for (const [k, p] of Object.entries(S.pending)) {
      if (k[0] === 'j') {                                // "Prepare this job": done once the cloud has the request
        const j = S.idx.jobs.get(Number(k.slice(1)));
        if ((j && j.picked && toDate(j.picked).getTime() >= p.at - 120000) || Date.now() - p.at > 20 * 60000) { delete S.pending[k]; changed = true; }
        continue;
      }
      const x = S.idx.drafts.get(Number(k.slice(1)));
      if (fp(x) !== p.fp || gen > p.at + 6 * 60000 || Date.now() - p.at > 20 * 60000) { delete S.pending[k]; changed = true; }
    }
    if (changed) savePending();
  }
  async function loadRuns() {
    if (!S.cfg) return;
    try {
      const r = await api(`${repoPath()}/actions/runs?per_page=40`);
      S.runs = r.json.workflow_runs || []; S.runsError = null;
    } catch (e) {
      S.runsError = e.status === 403 ? 'Your key cannot read Actions. Give it “Actions: Read” to see runs here.' : e.message;
    }
    if (route().page === 'cloud') paint(true);
  }
  let fastUntil = 0;
  function watchCloud(minutes = 6) { fastUntil = Date.now() + minutes * 60000; }
  setInterval(() => {
    if (!S.cfg && !LOCAL) return;
    const fast = Date.now() < fastUntil;
    const due = fast ? 20000 : 5 * 60000;
    if (!S.lastPoll || Date.now() - S.lastPoll >= due) {
      S.lastPoll = Date.now();
      loadData();
      if (fast || route().page === 'cloud') loadRuns();
    }
  }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.cfg) { S.lastPoll = Date.now(); loadData(); } });

  // Commands go to the same places as on your phone: a draft's issue, or the control panel issue.
  async function command(issue, text, { pendingKey = null, label = '' } = {}) {
    if (!S.cfg) { toast('Connect your GitHub key first (Settings).', true); return false; }
    if (!issue) { toast('This item has no phone card yet. It gets one on the next cloud run.', true); return false; }
    try {
      await api(`${repoPath()}/issues/${issue}/comments`, { method: 'POST', body: { body: text } });
    } catch (e) {
      toast(e.status === 403 || e.status === 404
        ? 'Your key cannot post commands. Give it “Issues: Read and write” for the jobpilot repository.'
        : `GitHub said: ${e.message}`, true);
      return false;
    }
    if (pendingKey) { S.pending[pendingKey] = { cmd: text, at: Date.now(), label, fp: pendingKey[0] === 'd' ? fp(D(Number(pendingKey.slice(1)))) : '' }; savePending(); }
    toast(`${label || text} sent to the cloud. It runs in about a minute.`);
    watchCloud();
    paint(true);
    return true;
  }
  async function runNow() {
    try {
      await api(`${repoPath()}/actions/workflows/jobpilot.yml/dispatches`, { method: 'POST', body: { ref: 'main' } });
      toast('Cloud run started. New data in about 2 minutes.');
      watchCloud(8); setTimeout(loadRuns, 4000);
    } catch (e) {
      toast(e.status === 403 || e.status === 404 ? 'Your key cannot start runs. Give it “Actions: Read and write”.' : `GitHub said: ${e.message}`, true);
    }
  }
  async function openFile(path, title) {
    if (!path) return;
    if (!S.cfg) { toast('Connect your GitHub key to open CVs here.', true); return; }
    const box = h('div', { class: 'empty' }, h('span', { class: 'spin', style: 'display:inline-block' }), ' Loading…');
    const d = drawer(title || path.split('/').pop(), box);
    try {
      const r = await api(`${repoPath()}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=main`,
        { accept: 'application/vnd.github.raw+json', raw: 'blob' });
      const blob = new Blob([r.blob], { type: path.endsWith('.pdf') ? 'application/pdf' : r.blob.type });
      const url = URL.createObjectURL(blob);
      d.onClose = () => URL.revokeObjectURL(url);
      box.replaceWith(h('div', { class: 'grid', style: 'gap:10px' },
        h('div', { class: 'links' }, h('a', { class: 'btn primary', href: url, download: path.split('/').pop() }, icon('download'), 'Download'),
          h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener' }, icon('ext'), 'Open in a new tab')),
        path.endsWith('.pdf') ? h('iframe', { src: url, title: 'CV preview', style: 'width:100%;height:70vh;border:1px solid var(--border);border-radius:10px;background:#fff' }) : null));
    } catch (e) {
      box.replaceWith(h('div', { class: 'error-box' }, e.status === 404 ? 'That file is not in the repository yet.' : `Could not open it: ${e.message}`));
    }
  }

  // ------------------------------------------------------------------ overlays
  function toast(msg, bad = false) {
    const t = h('div', { class: `toast${bad ? ' bad' : ''}`, text: msg });
    document.getElementById('toasts').append(t);
    setTimeout(() => t.remove(), bad ? 7000 : 4500);
  }
  // Copy text to the clipboard (with a fallback for older phones). Puts focus back where it was.
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back below */ }
    const back = document.activeElement;
    const t = h('textarea', { style: 'position:fixed;top:-1000px;opacity:0', 'aria-hidden': 'true' });
    t.value = text; document.body.append(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    t.remove(); if (back && back.focus) back.focus();
    return ok;
  }
  function copyBtn(text, label = 'Copy') {
    const txt = h('span', { text: label });
    return h('button', { class: 'btn sm', type: 'button', onclick: async () => {
      if (await copyText(text)) { txt.textContent = 'Copied ✓'; setTimeout(() => { txt.textContent = label; }, 1800); }
      else toast('Could not copy. Select the text and copy it by hand.', true);
    } }, icon('copy'), txt);
  }
  let openDrawer = null;
  function drawer(title, body, { sub = null, actions = null } = {}) {
    closeDrawer();
    const scrim = h('div', { class: 'scrim', onclick: () => closeDrawer(true) });
    const panel = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'drawer-h' },
        h('div', { style: 'flex:1;min-width:0' }, h('h2', { text: title }), sub ? h('div', { class: 'muted', style: 'margin-top:4px' }, sub) : null),
        h('button', { class: 'btn icon ghost', 'aria-label': 'Close', onclick: () => closeDrawer(true) }, icon('x'))),
      h('div', { class: 'drawer-b' }, body, actions));
    document.body.append(scrim, panel);
    openDrawer = { scrim, panel, onClose: null };
    panel.querySelector('button').focus();
    return openDrawer;
  }
  // fromUser: closed with X, the dark backdrop or Escape -> also drop the item number from the address.
  function closeDrawer(fromUser = false) {
    if (!openDrawer) return;
    const d = openDrawer; openDrawer = null;
    d.scrim.remove(); d.panel.remove();
    if (d.onClose) d.onClose();
    if (fromUser && /^#\/jobs\/\d+$/.test(location.hash)) history.replaceState(null, '', location.hash.replace(/\/\d+$/, ''));
  }
  function confirmBox({ title, text, ok = 'Confirm', danger = false, type = null }) {
    return new Promise((resolve) => {
      const input = type ? h('input', { type: 'text', class: 'search', style: 'width:100%', placeholder: type, 'aria-label': `Type ${type}` }) : null;
      const okBtn = h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, text: ok });
      const scrim = h('div', { class: 'scrim modal-scrim' });
      const box = h('div', { class: 'modal', role: 'alertdialog', 'aria-modal': 'true' },
        h('h2', { text: title }), ...[].concat(text).map((t) => h('p', { text: t })), input,
        h('div', { class: 'row' }, h('button', { class: 'btn ghost', text: 'Cancel', onclick: () => done(false) }), okBtn));
      const done = (v) => { scrim.remove(); box.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') done(false); };
      okBtn.addEventListener('click', () => { if (type && input.value.trim().toUpperCase() !== type) { input.focus(); return; } done(true); });
      document.addEventListener('keydown', onKey);
      document.body.append(scrim, box);
      (input || okBtn).focus();
    });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openDrawer && !document.querySelector('.modal')) closeDrawer(true); });

  // ------------------------------------------------------------------ routing
  const PAGES = [
    ['overview', 'Overview', 'home'], ['activity', 'Activity', 'activity'], ['jobs', 'Jobs', 'briefcase'],
    ['emails', 'Emails', 'mail'], ['people', 'People', 'users'], ['news', 'News', 'news'],
    ['cloud', 'Cloud', 'cloud'], ['settings', 'Settings', 'sliders'],
  ];
  function route() {
    const [, page, id] = (location.hash || '#/overview').split('/');
    return { page: PAGES.some((p) => p[0] === page) ? page : 'overview', id: id ? Number(id) : null };
  }
  window.addEventListener('hashchange', () => {
    const r = route();
    if (S.data && r.page === S.page) {               // same page: only open / close the detail, keep scroll + filters
      if (r.page === 'jobs') { if (r.id && J(r.id)) jobDrawer(J(r.id)); else closeDrawer(); return; }
      if (r.page === 'emails' && r.id && D(r.id)) { closeDrawer(); focusMail(r.id); return; }
    }
    closeDrawer();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    paint();
    window.scrollTo(0, 0);
  });
  function focusMail(id) {
    setTimeout(() => {
      const el = document.getElementById(`mail-${id}`);
      if (!el) return;
      el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      el.classList.add('target');
      setTimeout(() => el.classList.remove('target'), 2400);
    }, 40);
  }

  // ------------------------------------------------------------------ lookups & words
  const J = (id) => S.idx && S.idx.jobs.get(id);
  const D = (id) => S.idx && S.idx.drafts.get(id);
  const C = (id) => S.idx && S.idx.contacts.get(id);
  const first = (name) => (name || '').trim().split(/\s+/)[0] || 'them';
  const initials = (name) => (name || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase() || '?';
  const KIND = { initial: 'First email', followup1: 'Follow-up 1', followup2: 'Follow-up 2', referral: 'Referral ask',
    linkedin_note: 'LinkedIn note (send by hand)', cover_letter: 'Cover letter' };
  const CTYPE = { hiring_manager: 'Hiring manager', recruiter: 'Recruiter', ta_campus: 'Campus recruiter', hrbp: 'HR partner',
    alumni: 'MICA alum', job_poster: 'Posted the job', other: 'Contact' };
  const SOURCE = { smartrecruiters: 'SmartRecruiters', greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', workday: 'Workday',
    linkedin_post: 'LinkedIn post', linkedin_jobs: 'LinkedIn', alert_email: 'Job alert email', jsearch: 'Google Jobs', adzuna: 'Adzuna',
    remotive: 'Remotive', jobicy: 'Jobicy', himalayas: 'Himalayas', serpapi: 'Google', manual: 'Added by you',
    'alert:linkedin': 'LinkedIn job alert', 'alert:naukri': 'Naukri job alert', 'alert:iimjobs': 'iimjobs job alert',
    'alert:instahyre': 'Instahyre job alert', 'alert:foundit': 'foundit job alert', 'alert:hirist': 'hirist job alert',
    'alert:cutshort': 'Cutshort job alert', 'alert:wellfound': 'Wellfound job alert', 'alert:indeed': 'Indeed job alert',
    'alert:other': 'Job alert email' };
  const isAlert = (j) => /^alert:/.test(j.source || '');
  const STATUS_PILL = {
    NEW: ['New', 'blue'], SHORTLISTED: ['Shortlisted', 'violet'], APPLIED: ['Applied', 'good'], INTERVIEW: ['Interview', 'good'],
    OFFER: ['Offer', 'good'], REJECTED: ['Rejected', 'bad'], SKIPPED: ['Not for me', ''], CLOSED: ['Closed', ''],
  };
  const MAIL_PILL = {
    PENDING: ['Waiting for you', 'warn'], DRAFT: ['Draft', ''], APPROVED: ['Approved · queued', 'blue'], SENT: ['Sent', 'good'],
    CANCELLED: ['Cancelled', ''], REJECTED: ['Skipped', ''], FAILED: ['Failed', 'bad'],
  };
  const pill = (txt, cls) => h('span', { class: `pill ${cls || ''}`, text: txt });
  const statusPill = (st) => pill(...(STATUS_PILL[st] || [st, '']));
  const mailPill = (d) => pill(...(MAIL_PILL[d.status] || [d.status, '']));
  const CONN = { NEW: ['Not asked yet', ''], ASKED: ['Asked', 'blue'], REFERRED: ['Referred you', 'good'], DECLINED: ['Declined', ''], NO_REPLY: ['No reply', 'warn'] };
  const payText = (j) => (j.pay_lpa ? `₹${fmtN(j.pay_lpa)} LPA${j.pay_type === 'estimated' ? ' (est.)' : ''}` : 'Pay not stated');
  const place = (j) => (j.remote ? 'Remote' : j.city || 'Location not stated');

  // ------------------------------------------------------------------ activity wording
  function describe(e) {
    const d = e.data || {};
    const job = (id) => J(id);
    const jobTxt = (j) => (j ? `${j.title} at ${j.company}` : '');
    switch (`${e.entity}.${e.type}`) {
      case 'job.found': { const j = job(e.entity_id); return { ico: 'briefcase', cls: 'job', cat: 'jobs', t: `New job: ${d.title || j?.title || ''} at ${d.company || j?.company || ''}`, s: SOURCE[d.source] || d.source, link: `#/jobs/${e.entity_id}` }; }
      case 'job.status': { const j = job(e.entity_id); return { ico: 'check', cls: 'good', cat: 'jobs', t: `${jobTxt(j) || 'Job ' + e.entity_id} → ${(STATUS_PILL[d.to] || [d.to])[0]}`, s: d.via === 'github_issue' ? 'From your phone / dashboard' : '', link: `#/jobs/${e.entity_id}` }; }
      case 'job.shortlisted': case 'job.skipped': case 'job.closed': { const j = job(e.entity_id); return { ico: e.type === 'shortlisted' ? 'star' : 'ban', cls: '', cat: 'jobs', t: `${jobTxt(j) || 'Job ' + e.entity_id} ${e.type}`, s: d.why || '', link: j ? `#/jobs/${e.entity_id}` : null }; }
      case 'cv.created': { const j = job(d.job_id); return { ico: 'file', cls: 'good', cat: 'cvs', t: `Tailored CV made for ${jobTxt(j) || 'job ' + d.job_id}`, s: [`${d.mode === 'campus' ? 'Campus' : 'Off-campus'} format`, d.ats ? `ATS check ${d.ats}` : '', d.passed ? 'checked against your master CV ✓' : 'check found issues'].filter(Boolean).join(' · '), link: j ? `#/jobs/${d.job_id}` : null }; }
      case 'job.picked': { const j = job(e.entity_id); return { ico: 'sparkle', cls: 'job', cat: 'jobs', t: `You asked JobPilot to prepare ${jobTxt(j) || 'job ' + e.entity_id}`, s: d.via === 'github_issue' ? 'From your phone / dashboard' : '', link: j ? `#/jobs/${e.entity_id}` : null }; }
      case 'job.prepared': { const j = job(e.entity_id); const x = d.draft && D(d.draft); const c = x && C(x.contact_id);
        return { ico: d.draft ? 'mail' : 'info', cls: d.draft ? 'email' : 'warn', cat: 'jobs', link: j ? `#/jobs/${e.entity_id}` : null,
          t: `Prepared ${jobTxt(j) || 'job ' + e.entity_id}${d.draft ? `: email${c ? ' to ' + c.name : ''} ready for your OK` : ': no email drafted'}`,
          s: [d.cv ? 'new tailored CV' : '', d.draft ? '' : contactWhy(d.contact), noteWords(d.note)].filter(Boolean).join(' · ') }; }
      case 'company.hunter_searched': { const j = job(d.job); return { ico: 'search', cls: '', cat: 'people', link: j ? `#/jobs/${d.job}` : null,
        t: `Hunter found nobody suitable to email${j ? ' at ' + j.company : ''}`, s: 'JobPilot will not search there again for 2 weeks, to save your free credits' }; }
      case 'contact.auto_found': { const c = C(e.entity_id); const j = job(d.job); return { ico: 'userplus', cls: 'job', cat: 'people', t: `Found ${c ? c.name : 'a contact'}${c?.title ? ', ' + c.title : ''}${c?.company ? ' at ' + c.company : ''}`, s: `Hunter · email ${d.status || ''}${j ? ' · for ' + jobTxt(j) : ''}`, link: '#/people' }; }
      case 'contact.added': { const c = C(e.entity_id); return { ico: 'userplus', cls: '', cat: 'people', t: `Contact saved: ${c ? c.name : '#' + e.entity_id}`, s: [CTYPE[d.type] || d.type, d.source].filter(Boolean).join(' · '), link: '#/people' }; }
      case 'contact.forgotten': return { ico: 'ban', cls: '', cat: 'people', t: 'A contact was removed (privacy clean-up)', s: '' };
      case 'draft.created': { const x = D(e.entity_id); const c = C(d.contact_id); const j = job(d.job_id); return { ico: 'mail', cls: 'email', cat: 'emails', t: `${KIND[d.kind] || 'Email'} drafted to ${c ? c.name : 'contact'}`, s: jobTxt(j), link: x ? `#/emails/${e.entity_id}` : null }; }
      case 'draft.issue_opened': return { ico: 'mail', cls: 'email', cat: 'emails', t: `Email ${e.entity_id} sent to your phone for approval`, s: `Card #${d.issue}`, link: `#/emails/${e.entity_id}` };
      case 'draft.approved': return { ico: 'check', cls: 'good', cat: 'emails', t: `You approved email ${e.entity_id}`, s: who(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'draft.sent': return { ico: 'send', cls: 'good', cat: 'emails', t: `Email sent to ${who(e.entity_id) || 'contact'}`, s: subj(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'draft.dry_run_sent': return { ico: 'send', cls: 'job', cat: 'emails', t: `Test send: a copy of email ${e.entity_id} went to you (DRY RUN)`, s: who(e.entity_id) ? `Would go to ${who(e.entity_id)}` : '', link: `#/emails/${e.entity_id}` };
      case 'draft.cancelled_duplicate': return { ico: 'ban', cls: '', cat: 'emails', t: `Duplicate email ${e.entity_id} cancelled`, s: `One email per person: kept email ${d.kept}`, link: `#/emails/${e.entity_id}` };
      case 'draft.cancelled': case 'draft.rejected': return { ico: 'ban', cls: '', cat: 'emails', t: `Email ${e.entity_id} ${e.type === 'rejected' ? 'skipped' : 'cancelled'}`, s: d.why || who(e.entity_id), link: D(e.entity_id) ? `#/emails/${e.entity_id}` : null };
      case 'draft.edited': return { ico: 'pen', cls: 'email', cat: 'emails', t: `Email ${e.entity_id} edited`, s: who(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'draft.personal_line': return { ico: 'sparkle', cls: 'email', cat: 'emails', t: d.added ? `Your personal line added to email ${e.entity_id}` : `Personal line removed from email ${e.entity_id}`, s: who(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'draft.cv_updated': return { ico: 'file', cls: 'email', cat: 'emails', t: `Email ${e.entity_id} now attaches the new CV`, s: who(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'draft.redrafted': return { ico: 'sparkle', cls: 'email', cat: 'emails', t: `Email ${e.entity_id} rewritten with the latest wording`, s: who(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'draft.snoozed': return { ico: 'clock', cls: '', cat: 'emails', t: `Email ${e.entity_id} snoozed for ${d.days || 2} days`, s: who(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'draft.failed': return { ico: 'alert', cls: 'bad', cat: 'emails', t: `Email ${e.entity_id} failed to send`, s: d.error || D(e.entity_id)?.failure || '', link: `#/emails/${e.entity_id}` };
      case 'draft.approval_expired': return { ico: 'hourglass', cls: 'warn', cat: 'emails', t: `Approval of email ${e.entity_id} expired; it needs a new OK`, s: who(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'draft.approval_reset': return { ico: 'hourglass', cls: 'warn', cat: 'emails', t: `Email ${e.entity_id} is waiting again: your earlier OK was for a test copy, so going live needs a fresh Send`, s: who(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'draft.cancelled_on_reply': return { ico: 'reply', cls: 'good', cat: 'emails', t: `Follow-up ${e.entity_id} cancelled: they replied`, s: who(e.entity_id), link: `#/emails/${e.entity_id}` };
      case 'reply.received': { const r = (S.data.replies || []).find((y) => y.id === e.entity_id); return { ico: 'reply', cls: 'good', cat: 'emails', t: `Reply received${r && r.from ? ' from ' + r.from : ''}`, s: [d.class, who(d.draft_id) && `to your email to ${who(d.draft_id)}`].filter(Boolean).join(' · '), link: '#/emails' }; }
      case 'news.found': return { ico: 'news', cls: '', cat: 'news', t: `${plural(d.new || 0, 'news story', 'news stories')} about ${!d.company || d.company === 'Industry' ? 'the industry' : d.company}`, s: '', link: '#/news' };
      case 'autopilot.cycle': {
        const bits = [], sent = cycleSent(d);
        if (d.new_jobs) bits.push(plural(d.new_jobs, 'new job')); if (d.news) bits.push(`${d.news} news`);
        if (d.posters) bits.push(plural(d.posters, 'contact') + ' from posts');
        if (d.prepared) bits.push(`${plural(d.prepared, 'top job')} prepared`); if (d.retired) bits.push(`${d.retired} duplicate${d.retired === 1 ? '' : 's'} cancelled`);
        if (d.replies) bits.push(plural(d.replies, 'reply', 'replies')); if (d.followups) bits.push(plural(d.followups, 'follow-up'));
        if (sent.live) bits.push(`${sent.live} sent`); if (sent.test) bits.push(`${sent.test} test cop${sent.test === 1 ? 'y' : 'ies'} to you`);
        const errs = (d.errors || []).length;
        return { ico: 'cloud', cls: errs ? 'warn' : '', cat: 'cloud', t: `Cloud check: ${bits.length ? bits.join(' · ') : 'nothing new'}`, s: errs ? `${plural(errs, 'problem')}: ${(d.errors || []).slice(0, 2).join(' | ')}` : sent.note, link: '#/cloud' };
      }
      case 'connections.imported': return { ico: 'users', cls: 'good', cat: 'people', t: `Imported ${plural(d.rows || 0, 'LinkedIn connection')}${d.updated ? `, ${d.updated} updated` : ''}`, s: d.file || '', link: '#/people' };
      case 'connection.status': return { ico: 'users', cls: '', cat: 'people', t: `Connection ${e.entity_id} → ${d.to || d.status || ''}`, s: '', link: '#/people' };
      case 'config.sending_live': return { ico: 'zap', cls: d.live ? 'bad' : 'good', cat: 'settings', t: d.live ? 'Live sending turned ON' : 'Back to test mode (DRY RUN)', s: d.via === 'github_issue' ? 'From your phone / dashboard' : '' };
      case 'settings.key_saved': return { ico: 'key', cls: '', cat: 'settings', t: `Key saved: ${d.name || ''}`, s: '' };
      case 'system.cleanup': return { ico: 'ban', cls: '', cat: 'settings', t: `Removed test data: ${(d.jobs || []).join(', ') || 'sample rows'}`,
        s: `${d.why || ''} · ${plural(d.drafts || 0, 'draft')}, ${plural(d.cvs || 0, 'CV')}, ${plural(d.contacts || 0, 'contact')}, ${plural(d.log_lines || 0, 'log line')}` };
      case 'system.restyled': return { ico: 'sparkle', cls: 'email', cat: 'emails', link: '#/emails',
        t: 'Waiting emails rewritten in the new, more professional wording',
        s: `${plural(d.rewritten || 0, 'email')} rewritten${d.kept ? ` · ${d.kept} kept their old text (could not be rewritten)` : ''}` };
      case 'system.rescored': {
        const back = d.now_shown || [], gone = d.now_hidden || [];
        return { ico: 'refresh', cls: back.length ? 'good' : '', cat: 'jobs', link: '#/jobs',
          t: `Re-checked ${plural(d.jobs || 0, 'saved job')} with updated rules${back.length ? `: ${back.length} back in your list` : ''}`,
          s: [back.length ? `Back: ${back.slice(0, 4).join(', ')}${back.length > 4 ? ` +${back.length - 4} more` : ''}` : '',
              gone.length ? `Now hidden: ${gone.slice(0, 3).join(', ')}${gone.length > 3 ? ` +${gone.length - 3} more` : ''}` : '',
              d.rules ? `Rules: ${d.rules}` : ''].filter(Boolean).join(' · ') };
      }
      case 'system.alert_unread': return { ico: 'alert', cls: 'warn', cat: 'jobs', link: '#/jobs',
        t: `JobPilot couldn't read ${plural(d.missed || 0, 'job')} in a ${d.source || 'job'} alert email`,
        s: [d.subject ? `"${d.subject}"` : '', `read ${d.read || 0}`, 'tell Claude so it can fix the reading'].filter(Boolean).join(' · ') };
      case 'dnc.added': return { ico: 'ban', cls: '', cat: 'people', t: 'Added to do-not-contact', s: '' };
      case 'campus.added': return { ico: 'briefcase', cls: '', cat: 'jobs', t: 'Campus application added', s: '' };
      default: return { ico: 'info', cls: '', cat: 'other', t: `${e.entity} ${e.type.replace(/_/g, ' ')}`, s: '' };
    }
  }
  function who(draftId) { const x = D(draftId); const c = x && C(x.contact_id); return c ? c.name : ''; }
  // A run's "sent" is the sender's own log lines; count real and test sends, keep a stop reason as a note.
  function cycleSent(d) {
    const lines = Array.isArray(d.sent) ? d.sent : [];
    return { live: lines.filter((l) => / SENT to /.test(l)).length, test: lines.filter((l) => /DRY RUN copy sent/.test(l)).length,
      note: (lines.find((l) => /^Outside the send window|^Daily cap/.test(l)) || '').replace(/ Stopping.*$/, '') };
  }
  function subj(draftId) { const x = D(draftId); return x ? x.subject : ''; }

  // ------------------------------------------------------------------ shell
  // soft = a background refresh: never pull the page out from under someone typing, and leave an open drawer alone.
  function paint(soft = false) {
    const app = document.getElementById('app');
    if (soft && S.data && document.activeElement && document.activeElement.matches('input, select, textarea') && app.contains(document.activeElement)) { S.dirty = true; return; }
    if (soft && document.querySelector('.modal')) { S.dirty = true; return; }
    S.dirty = false;
    if (!S.cfg && !LOCAL) { app.replaceChildren(connectScreen()); return; }
    if (!S.data) {
      app.replaceChildren(h('div', { class: 'connect' }, S.error
        ? h('div', { class: 'connect-card' }, h('h1', { text: 'Can’t load your dashboard' }), h('div', { class: 'error-box', text: S.error.message }),
          h('div', { class: 'links' }, h('button', { class: 'btn primary', onclick: () => loadData(true) }, icon('refresh'), 'Try again'),
            S.cfg ? h('button', { class: 'btn', onclick: () => { clearCfg(); S.cfg = null; paint(); } }, icon('logout'), 'Use another key') : null))
        : h('div', { class: 'connect-card' }, h('div', { class: 'skeleton' }, h('div', { class: 'skel' }), h('div', { class: 'skel' })))));
      return;
    }
    const r = route();
    const d = S.data;
    const nav = h('nav', { class: 'nav', 'aria-label': 'Pages' }, PAGES.map(([id, label, ico]) => {
      let count = null;
      if (id === 'emails' && d.kpis.waiting) count = h('span', { class: 'count', text: d.kpis.waiting });
      if (id === 'jobs' && d.kpis.new_24h) count = h('span', { class: 'count quiet', text: d.kpis.new_24h });
      return h('a', { href: `#/${id}`, 'aria-current': r.page === id ? 'page' : null }, icon(ico), h('span', { class: 'lbl', text: label }), count);
    }));
    const live = d.settings.live;
    const side = h('aside', { class: 'side' },
      h('div', { class: 'brand' }, h('span', { class: 'brand-mark' }, (() => { const s = icon('logo'); s.setAttribute('stroke', '#fff'); s.setAttribute('stroke-width', '2.6'); return s; })()), 'JobPilot'),
      nav,
      h('div', { class: 'side-foot' },
        h('div', null, h('span', { class: `chip ${live ? 'live' : 'test'}` }, h('span', { class: 'dot', style: `background:${live ? 'var(--bad)' : 'var(--good)'}` }), live ? 'LIVE sending' : 'Test mode (DRY RUN)')),
        h('div', { text: `Data from ${when(d.generated_at)} IST` }),
        h('div', { text: `Next cloud check ${nextRun()}` })));
    const title = PAGES.find((p) => p[0] === r.page)[1];
    const top = h('header', { class: 'top' },
      h('h1', { text: title }),
      h('span', { class: 'spacer' }),
      S.error ? h('span', { class: 'chip warn hide-sm', title: S.error.message }, h('span', { class: 'dot' }), 'Offline, showing last data') : null,
      h('span', { class: 'chip', id: 'fresh', title: `Data from ${when(d.generated_at)} IST` }, h('span', { class: 'dot', style: `background:${fresh(d) ? 'var(--good)' : 'var(--warn)'}` }), h('span', { class: 'hide-sm', text: 'Updated\u00a0' }), h('span', { text: ago(d.generated_at) })),
      h('button', { class: 'btn icon', 'aria-label': 'Refresh', title: 'Refresh now', onclick: () => { S.lastPoll = Date.now(); loadData(true); if (r.page === 'cloud') loadRuns(); toast('Refreshing…'); } }, icon('refresh')),
      h('button', { class: 'btn icon', 'aria-label': 'Switch light / dark', title: 'Light / dark', onclick: () => { theme.set(theme.dark() ? 'light' : 'dark'); paint(); } }, icon(theme.dark() ? 'sun' : 'moon')));
    const body = ({ overview, activity, jobs, emails, people, news, cloud, settings })[r.page]();
    const y = window.scrollY;
    app.replaceChildren(side, h('div', { class: 'main' }, top, h('main', { class: 'content', id: 'content' }, body)));
    S.page = r.page;
    if (soft) { window.scrollTo(0, y); return; }
    if (r.id && r.page === 'jobs' && J(r.id)) jobDrawer(J(r.id));
    if (r.id && r.page === 'emails' && D(r.id)) focusMail(r.id);
  }
  const fresh = (d) => Date.now() - toDate(d.generated_at).getTime() < 2.5 * 3600000;
  setInterval(() => {                                   // keep "Updated N min ago" honest without redrawing the page
    const el = document.getElementById('fresh');
    if (el && S.data) el.lastChild.textContent = ago(S.data.generated_at);
  }, 30000);

  // ------------------------------------------------------------------ connect screen
  function connectScreen() {
    const repo = h('input', { type: 'text', id: 'repo', value: (S.cfg && S.cfg.repo) || guessRepo(), placeholder: 'your-github-name/jobpilot', autocomplete: 'off', spellcheck: 'false' });
    const token = h('input', { type: 'password', id: 'token', placeholder: 'github_pat_…', autocomplete: 'off', spellcheck: 'false' });
    const remember = h('input', { type: 'checkbox', checked: true });
    const err = h('div', { class: 'error-box', hidden: !S.connectError, text: S.connectError || '' });
    const go = h('button', { class: 'btn primary', type: 'submit' }, icon('key'), 'Connect');
    const form = h('form', { class: 'connect-card', onsubmit: async (ev) => {
      ev.preventDefault();
      const cfg = { repo: repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), token: token.value.trim() };
      if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) { err.hidden = false; err.textContent = 'Repository should look like your-name/jobpilot.'; return; }
      if (cfg.token.length < 20) { err.hidden = false; err.textContent = 'Paste the whole key (it starts with github_pat_).'; return; }
      go.disabled = true; go.textContent = 'Checking…';
      S.cfg = cfg;
      try {
        await api(`/repos/${cfg.repo}`);
        saveCfg(cfg, remember.checked); S.connectError = null; S.data = null; S.etag = null;
        await loadData(true); loadRuns();
      } catch (e) {
        S.cfg = null; go.disabled = false; go.textContent = 'Connect';
        err.hidden = false;
        err.textContent = e.status === 401 ? 'GitHub did not accept that key. Copy it again, or make a new one.'
          : e.status === 404 ? 'That key cannot see this repository. When making the key, choose “Only select repositories” → jobpilot.'
            : `Could not reach GitHub: ${e.message}`;
      }
    } },
    h('div', { class: 'brand', style: 'padding:0' }, h('span', { class: 'brand-mark' }, (() => { const s = icon('logo'); s.setAttribute('stroke', '#fff'); s.setAttribute('stroke-width', '2.6'); return s; })()), 'JobPilot'),
    h('h1', { text: 'Connect your dashboard' }),
    h('p', { class: 'help', style: 'margin:0', text: 'Your jobs, emails and contacts stay in your private GitHub repository. This page reads them with a key that is stored only in this browser and sent only to GitHub.' }),
    h('div', { class: 'field' }, h('label', { for: 'repo', text: 'Repository' }), repo),
    h('div', { class: 'field' }, h('label', { for: 'token', text: 'GitHub key (fine-grained token)' }), token),
    h('label', { class: 'toggle' }, remember, 'Remember on this device'),
    err, go,
    h('details', { class: 'help' }, h('summary', { text: 'How to make the key (2 minutes)' }),
      h('ol', null,
        h('li', null, 'Open ', extLink('https://github.com/settings/personal-access-tokens/new', 'github.com → Settings → Developer settings → Fine-grained tokens → Generate new token'), '.'),
        h('li', { text: 'Name: JobPilot dashboard. Expiration: 1 year.' }),
        h('li', { text: 'Repository access: Only select repositories → jobpilot.' }),
        h('li', { text: 'Permissions → Repository: Contents “Read-only”, Issues “Read and write”, Actions “Read and write”.' }),
        h('li', { text: 'Generate token, copy it, and paste it above straight away.' }))));
    return h('div', { class: 'connect' }, form);
  }

  // ------------------------------------------------------------------ charts
  function barChart(days, values, { label = 'Jobs found', height = 170 } = {}) {
    const W = 720, H = height, ml = 30, mr = 8, mt = 12, mb = 24;
    const n = values.length, pw = W - ml - mr, ph = H - mt - mb;
    const max = Math.max(1, ...values);
    const top = max <= 5 ? max : Math.ceil(max / 5) * 5;
    const band = pw / n, bw = Math.min(24, Math.max(3, band - 2));
    const tip = h('div', { class: 'tip', hidden: true });
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label} per day, last ${n} days. Highest ${max}.` });
    svg.append(sv('line', { class: 'grid-line', x1: ml, x2: W - mr, y1: mt, y2: mt }));
    svg.append(sv('text', { x: ml - 6, y: mt + 4, 'text-anchor': 'end' }, String(top)));
    svg.append(sv('text', { x: ml - 6, y: mt + ph + 4, 'text-anchor': 'end' }, '0'));
    const today = dayKey(new Date());
    values.forEach((v, i) => {
      const x = ml + i * band + (band - bw) / 2;
      const g = sv('g');
      const hit = sv('rect', { class: 'hit', x: ml + i * band, y: mt, width: band, height: ph });
      const lbl = `${fDay.format(new Date(days[i] + 'T12:00:00+05:30'))} · ${v} ${v === 1 ? label.toLowerCase().replace(/s$/, '') : label.toLowerCase()}`;
      const show = () => { tip.hidden = false; tip.textContent = lbl; const r = svg.getBoundingClientRect(); tip.style.left = `${((x + bw / 2) / W) * r.width}px`; tip.style.top = `${((mt + ph - (v / top) * ph) / H) * r.height}px`; };
      hit.addEventListener('mouseenter', show); hit.addEventListener('mouseleave', () => { tip.hidden = true; });
      hit.append(sv('title', null, lbl));
      g.append(hit);
      if (v > 0) {
        const bh = Math.max(2, (v / top) * ph), y = mt + ph - bh, r = Math.min(4, bw / 2, bh);
        g.append(sv('path', { class: `bar${days[i] === today ? ' today' : ''}`, d: `M${x},${mt + ph} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${mt + ph} Z`, 'pointer-events': 'none' }));
      }
      svg.append(g);
      if (i === 0 || i === n - 1 || i === Math.floor((n - 1) / 2)) {
        svg.append(sv('text', { x: x + bw / 2, y: H - 6, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, fShort.format(new Date(days[i] + 'T12:00:00+05:30'))));
      }
    });
    svg.append(sv('line', { class: 'axis', x1: ml, x2: W - mr, y1: mt + ph, y2: mt + ph }));
    const table = h('details', { class: 'table-view' }, h('summary', { text: 'Show as table' }),
      h('div', { class: 'table-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, h('th', { text: 'Day' }), h('th', { class: 'num', text: label }))),
        h('tbody', null, days.map((dd, i) => ({ dd, v: values[i] })).reverse().filter((x) => x.v).map((x) => h('tr', null, h('td', { text: fDay.format(new Date(x.dd + 'T12:00:00+05:30')) }), h('td', { class: 'num', text: x.v })))))));
    return h('div', null, h('div', { class: 'chart' }, svg, tip), h('div', { class: 'chart-foot' }, h('span', { text: `${values.reduce((a, b) => a + b, 0)} in ${n} days` }), table));
  }
  function funnel(rows) {
    const max = Math.max(1, ...rows.map((r) => r.n));
    return h('div', { class: 'funnel', role: 'list' }, rows.map((r) => h('div', { class: 'funnel-row', role: 'listitem', 'aria-label': `${r.stage}: ${r.n}` },
      h('span', { class: 'muted', text: r.stage }),
      h('div', { class: 'track' }, h('div', { class: `fill${r.n ? '' : ' zero'}`, style: `width:${Math.max(1, (r.n / max) * 100)}%` })),
      h('span', { class: 'n', text: fmtN(r.n) }))));
  }
  function meter(label, used, limit, note) {
    const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
    const level = pct >= 95 ? 'bad' : pct >= 80 ? 'warn' : '';
    return h('div', { class: `meter ${level}` },
      h('div', { class: 'meter-top' }, h('span', null, label), h('span', null, h('b', { text: fmtN(used) }), h('span', { class: 'muted', text: ` of ${fmtN(limit)}` }),
        level ? h('span', { class: `pill ${level === 'bad' ? 'bad' : 'warn'}`, style: 'margin-left:6px' }, icon('alert'), level === 'bad' ? 'Almost out' : 'Running low') : null)),
      h('div', { class: 'meter-bar', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': limit, 'aria-valuenow': used, 'aria-label': label }, h('span', { style: `width:${pct}%` })),
      note ? h('div', { class: 'meter-note', text: note }) : null);
  }
  const card = (title, sub, body, right) => h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('div', null, h('h2', { text: title }), sub ? h('div', { class: 'sub', text: sub }) : null), right ? h('div', { class: 'right' }, right) : null),
    h('div', { class: 'card-b' }, body));
  const tile = (label, value, note, href, hero = false) => h(href ? 'a' : 'div', { class: `tile${hero ? ' hero' : ''}`, href: href || null },
    h('span', { class: 'label', text: label }), h('span', { class: typeof value === 'string' ? 'value text' : 'value', text: typeof value === 'string' ? value : fmtN(value) }), note ? h('span', { class: 'note', text: note }) : null);
  const empty = (title, text) => h('div', { class: 'empty' }, h('strong', { text: title }), text ? h('span', { text }) : null);

  // ------------------------------------------------------------------ pages: overview
  function overview() {
    const d = S.data, k = d.kpis;
    const hr = Number(fHour.format(new Date()));
    const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    const hello = h('div', { class: 'hello' }, h('div', null,
      h('h2', { text: `${greet}${d.name ? ', ' + d.name : ''}` }),
      h('p', { text: `JobPilot checked ${plural(k.tracked, 'job')} and found ${plural(k.new_24h, 'new one')} in the last 24 hours. ${k.waiting ? `${plural(k.waiting, 'email')} ${k.waiting === 1 ? 'is' : 'are'} waiting for your OK.` : 'No emails are waiting for you.'}` })));
    const tiles = h('div', { class: 'tiles' },
      tile('New jobs, last 24 h', k.new_24h, `${fmtN(k.open_jobs)} open · ${fmtN(k.p1_open)} strong fits`, '#/jobs', true),
      tile('Emails waiting', k.waiting, k.approved ? `${k.approved} approved, queued` : 'need your OK', '#/emails'),
      tile('Emails sent', k.sent_total, `${k.sent_week} this week · ${k.dry_runs} test sends`, '#/emails'),
      tile('Replies', k.replies, `${k.positive_replies} positive`, '#/emails'),
      tile('Applications', k.applied, `${k.interviews} interviews · ${k.offers} offers`, '#/jobs'),
      tile('Tailored CVs', k.cvs, `${k.drafted_jobs} jobs with an email`, '#/jobs'));
    const row1 = h('div', { class: 'grid cols-3', style: 'margin-top:16px' },
      h('div', { class: 'span-2' }, card('Needs you', 'The few things only you can do', todoList())),
      card('Your pipeline', 'From job found to interview', funnel(d.funnel)));
    const s = d.series;
    const row2 = h('div', { class: 'grid cols-3', style: 'margin-top:16px' },
      h('div', { class: 'span-2' }, card('Jobs found per day', 'Last 30 days, India time', barChart(s.days, s.jobs_found))),
      card('Free plan usage', 'Resets every month', budgets()));
    const recent = d.events.slice(0, 7);
    const topJobs = groupJobs(d.jobs.filter((j) => !j.hidden && ['NEW', 'SHORTLISTED'].includes(j.status))).slice(0, 6);
    const row3 = h('div', { class: 'grid cols-2', style: 'margin-top:16px' },
      card('Latest activity', null, recent.length ? h('div', null, recent.map(evRow)) : empty('Nothing yet'), h('a', { href: '#/activity', class: 'btn sm', text: 'All activity' })),
      card('Top jobs right now', 'Best match first, one line per role', h('div', { class: 'todo' }, topJobs.map(({ job: j, also }) => h('div', { class: 'todo-item' },
        prioBadge(j.priority),
        h('div', { class: 'todo-main' }, h('a', { class: 'todo-title', href: `#/jobs/${j.id}`, style: 'color:var(--text);display:block', text: j.title }),
          h('div', { class: 'todo-sub', text: `${j.company} · ${place(j)}${also.length ? ` · +${also.length} more ${also.length === 1 ? 'city' : 'cities'}` : ''} · ${payText(j)}` })),
        h('span', { class: 'score', text: j.score })))), h('a', { href: '#/jobs', class: 'btn sm', text: 'All jobs' })));
    return h('div', null, hello, tiles, row1, row2, row3);
  }
  function budgets() {
    const b = S.data.budgets;
    const mins = actionsMinutes();
    return h('div', null,
      meter('Hunter (email finder) credits', b.hunter.used, b.hunter.limit, `Auto lookups: up to ${b.hunter.auto_per_day} a day, ${b.hunter.auto_cap} a month · ${b.hunter.today} used today`),
      meter('Serper (Google search) searches', b.serper.used, b.serper.limit, `${b.serper.today} of ${b.serper.per_day} today`),
      mins !== null ? meter('GitHub Actions minutes', mins, 2000, 'Estimated from this month’s runs (free: 2,000)') : null);
  }
  function actionsMinutes() {
    if (!S.runs) return null;
    const m0 = new Date(); m0.setUTCDate(1); m0.setUTCHours(0, 0, 0, 0);
    let total = 0;
    for (const r of S.runs) {
      const st = toDate(r.run_started_at || r.created_at), en = toDate(r.updated_at);
      if (st >= m0 && r.status === 'completed') total += Math.max(1, Math.ceil((en - st) / 60000));
    }
    return total;
  }
  function todoList() {
    const d = S.data, items = [];
    const waiting = d.drafts.filter((x) => x.status === 'PENDING' && x.kind !== 'linkedin_note' && x.kind !== 'cover_letter');
    for (const x of waiting) {
      const c = C(x.contact_id), j = J(x.job_id), pend = S.pending[`d${x.id}`];
      items.push(h('div', { class: 'todo-item' }, h('span', { class: 'todo-ico violet' }, icon('mail')),
        h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: `Email to ${c ? c.name : 'contact'}${j ? ` · ${j.title} at ${j.company}` : ''}` }),
          h('div', { class: 'todo-sub', text: pend ? `${pend.label} sent to the cloud ${ago(new Date(pend.at).toISOString())}…`
            : x.test_sent ? `Test copy reached your inbox ${ago(x.test_sent)} · ${d.settings.live ? 'send it for real, or skip' : 'turn on live sending when it looks right'}`
              : `${KIND[x.kind] || 'Email'} · drafted ${ago(x.created)} · read it, then send or skip` })),
        h('div', { class: 'todo-actions' }, h('a', { class: 'btn sm', href: `#/emails/${x.id}`, text: 'Read' }), pend ? null : sendBtn(x, true))));
    }
    for (const x of d.drafts.filter((y) => y.status === 'APPROVED')) {
      const c = C(x.contact_id), nw = nextWindow();
      items.push(h('div', { class: 'todo-item' }, h('span', { class: 'todo-ico' }, icon('hourglass')),
        h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: `Queued: email to ${c ? c.name : 'contact'}` }),
          h('div', { class: 'todo-sub', text: `Goes out ${nw ? `${day(nw.toISOString())} after ${time(nw.toISOString())} IST` : 'in the next send window'} (${d.settings.live ? 'live' : 'test copy to you'})` })),
        h('div', { class: 'todo-actions' }, h('a', { class: 'btn sm', href: `#/emails/${x.id}`, text: 'View' }))));
    }
    for (const r of d.replies.slice(0, 3)) {
      items.push(h('div', { class: 'todo-item' }, h('span', { class: 'todo-ico good' }, icon('reply')),
        h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: `Reply from ${r.from}` }), h('div', { class: 'todo-sub', text: `${r.class} · ${ago(r.at)} · ${r.snippet || ''}` })),
        h('div', { class: 'todo-actions' }, h('a', { class: 'btn sm', href: '#/emails', text: 'Open' }))));
    }
    for (const x of d.drafts.filter((y) => y.status === 'FAILED').slice(0, 2)) {
      items.push(h('div', { class: 'todo-item' }, h('span', { class: 'todo-ico warn' }, icon('alert')),
        h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: `Email ${x.id} failed to send` }), h('div', { class: 'todo-sub', text: x.failure || '' })),
        h('div', { class: 'todo-actions' }, h('a', { class: 'btn sm', href: `#/emails/${x.id}`, text: 'View' }))));
    }
    const apply = groupJobs(d.jobs.filter((j) => j.status === 'NEW' && !j.hidden && j.priority === 'P1' && j.cv)).slice(0, 3);
    for (const { job: j } of apply) {
      items.push(h('div', { class: 'todo-item' }, h('span', { class: 'todo-ico' }, icon('briefcase')),
        h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: `Apply: ${j.title} at ${j.company}` }), h('div', { class: 'todo-sub', text: `Strong fit (${j.score}) · tailored CV ready · ${place(j)}` })),
        h('div', { class: 'todo-actions' }, h('a', { class: 'btn sm', href: `#/jobs/${j.id}`, text: 'Details' }), extLink(j.url, 'Apply', 'btn sm primary'))));
    }
    if (!d.connections.total) {
      items.push(h('div', { class: 'todo-item' }, h('span', { class: 'todo-ico' }, icon('users')),
        h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: 'Import your LinkedIn connections' }), h('div', { class: 'todo-sub', text: 'Download LinkedIn’s data archive, then run “jobpilot connections import” on your laptop' }))));
    }
    if (!d.settings.live && !d.kpis.dry_runs && waiting.length) {
      items.push(h('div', { class: 'todo-item' }, h('span', { class: 'todo-ico good' }, icon('sparkle')),
        h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: 'Try one test send' }), h('div', { class: 'todo-sub', text: 'In test mode, Send emails the copy to YOU, so you can see exactly what they would get' }))));
    }
    return items.length ? h('div', { class: 'todo' }, items) : empty('All clear', 'Nothing needs you right now.');
  }

  // ------------------------------------------------------------------ pages: activity
  const FEED_CATS = [['all', 'All'], ['jobs', 'Jobs'], ['emails', 'Emails'], ['people', 'People'], ['cvs', 'CVs'], ['news', 'News'], ['cloud', 'Cloud runs'], ['settings', 'Settings']];
  function evRow(e) {
    const x = describe(e);
    const text = h('div', { class: 'ev-text' }, x.link ? h('a', { href: x.link, class: 't', style: 'color:var(--text);display:block', text: x.t }) : h('div', { class: 't', text: x.t }), x.s ? h('div', { class: 's', text: x.s }) : null);
    return h('div', { class: 'ev' }, h('span', { class: `ev-ico ${x.cls}` }, icon(x.ico)), text, h('time', { datetime: e.at, title: `${when(e.at)} IST`, text: time(e.at) }));
  }
  function activity() {
    const f = S.f;
    const all = S.data.events.map((e) => ({ e, x: describe(e) }));
    const counts = {};
    for (const { x } of all) counts[x.cat] = (counts[x.cat] || 0) + 1;
    const list = h('div', { class: 'feed' });
    const draw = () => {
      const q = f.feedQ.trim().toLowerCase();
      const rows = all.filter(({ x }) => (f.feed === 'all' || x.cat === f.feed) && (!q || `${x.t} ${x.s}`.toLowerCase().includes(q)));
      list.replaceChildren();
      if (!rows.length) { list.append(empty('Nothing here', q ? 'Try another word.' : 'No activity of this kind yet.')); return; }
      let last = '';
      for (const { e } of rows.slice(0, f.feedN)) {
        const k = dayKey(e.at);
        if (k !== last) { list.append(h('div', { class: 'day', text: dayLabel(k) })); last = k; }
        list.append(evRow(e));
      }
      if (rows.length > f.feedN) list.append(h('div', { class: 'more' }, h('button', { class: 'btn', text: `Show more (${rows.length - f.feedN} older)`, onclick: () => { f.feedN += 200; draw(); } })));
    };
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Filter activity' }, FEED_CATS.map(([id, label]) => h('button', {
      'aria-pressed': String(f.feed === id), onclick: (ev) => { f.feed = id; f.feedN = 150; for (const b of ev.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget)); draw(); } },
    label, h('span', { class: 'c', text: id === 'all' ? all.length : counts[id] || 0 }))));
    const search = h('label', { class: 'search' }, icon('search'), h('input', { type: 'search', class: 'q', placeholder: 'Search activity', value: f.feedQ, 'aria-label': 'Search activity', oninput: (ev) => { f.feedQ = ev.target.value; draw(); }, onblur: () => { if (S.dirty) paint(); } }));
    draw();
    return h('div', null,
      h('div', { class: 'callout', style: 'margin-bottom:14px' }, icon('info'), h('span', { text: 'Everything JobPilot does is logged here: jobs found, CVs made, people found, emails drafted, approved, sent or cancelled, replies, news and every cloud run. Times are India time.' })),
      h('div', { class: 'toolbar' }, seg, h('span', { class: 'grow' }), search), list);
  }

  // ------------------------------------------------------------------ pages: jobs
  const normTitle = (t) => (t || '').toLowerCase().replace(/[–—-]/g, ' ').replace(/\b(i{1,3}|iv|[1-4]|sr|senior|jr|junior)\b/g, ' ').replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim();
  function groupJobs(jobs) {
    const groups = new Map();
    for (const j of jobs) {
      const key = S.f.group ? `${(j.company || '').toLowerCase()}|${normTitle(j.title)}` : `id${j.id}`;
      if (!groups.has(key)) groups.set(key, { job: j, also: [] });
      else groups.get(key).also.push(j);
    }
    return [...groups.values()];
  }
  const JOB_SEGS = [['open', 'Open'], ['applied', 'Applied'], ['interview', 'Interviews & offers'], ['hidden', 'Hidden by JobPilot'],
    ['closed', 'Not for me / closed'], ['all', 'All']];
  const jobSeg = (j) => (['APPLIED'].includes(j.status) ? 'applied' : ['INTERVIEW', 'OFFER'].includes(j.status) ? 'interview'
    : ['SKIPPED', 'CLOSED', 'REJECTED'].includes(j.status) ? 'closed' : j.hidden && j.status !== 'SHORTLISTED' ? 'hidden' : 'open');
  // Where JobPilot found a job, in words. LinkedIn is only ever found through Google: JobPilot never opens it (R4).
  const isLinkedIn = (j) => /^linkedin/.test(j.source || '') || /(^|\.)linkedin\.com\//i.test(prettyUrl(j.url));
  function foundOn(j) {
    const site = SOURCE[j.source] || j.source || 'the web';
    if (j.source === 'linkedin_jobs') return 'LinkedIn (a job post found through Google)';
    if (j.source === 'linkedin_post') return `LinkedIn (a hiring post${j.poster ? ` by ${j.poster}` : ''}, found through Google)`;
    if (['lever', 'greenhouse', 'smartrecruiters', 'ashby', 'workday'].includes(j.source)) return `${j.company}'s careers page (${site})`;
    if (isAlert(j)) return `your ${site} email`;
    return site;
  }
  function jdBlock(j) {
    const text = (j.jd || '').trim();
    const preview = isLinkedIn(j) && !isAlert(j) && text.length < 400;
    const head = h('div', { class: 'section-title', style: 'margin:4px 0 8px' }, h('h2', { text: preview ? 'Preview' : 'Job description' }),
      h('span', { class: 'sub', text: isAlert(j) ? 'The alert email gives only the title, company and place' : preview ? 'What Google shows for this post' : j.jd_cut ? 'Shortened here: the full text is on the job post' : `As posted on ${SOURCE[j.source] || 'the job post'}` }));
    if (!text) return h('div', null, head, h('p', { class: 'muted', style: 'margin:0', text: 'No description was saved for this job. Open the job post to read it.' }));
    const box = h('div', { class: 'jd', text });
    return h('div', null, head, box,
      text.length > 1200 ? h('button', { class: 'btn sm ghost', style: 'margin-top:8px', text: 'Show all', onclick: (ev) => {
        box.classList.toggle('open'); ev.currentTarget.textContent = box.classList.contains('open') ? 'Show less' : 'Show all'; } }) : null,
      preview ? h('p', { class: 'help', style: 'margin:8px 0 0', text: 'JobPilot never opens LinkedIn itself, so it only has this preview. The full description is on LinkedIn: use "Open on LinkedIn" above.' }) : null);
  }
  // ------------------------------------------------------------------ what P1 / P2 / tiers mean
  const PRIO_WORDS = { P1: ['Apply first', 'strong match'], P2: ['Worth applying', 'good match'], P3: ['Weaker match', 'apply only if it excites you'] };
  const TIER_SHORT = { A: 'top target', B: 'strong option', C: 'lower on your list' };
  function prioRange(p) {
    const pr = (S.data && S.data.settings.priority) || { P1: 78, P2: 64 };
    return p === 'P1' ? `score ${pr.P1} or more` : p === 'P2' ? `score ${pr.P2}–${pr.P1 - 1}` : `score below ${pr.P2}`;
  }
  const prioTip = (p) => (PRIO_WORDS[p] ? `${p} = ${PRIO_WORDS[p][0].toLowerCase()}: ${PRIO_WORDS[p][1]}, ${prioRange(p)}` : '');
  const prioBadge = (p) => h('span', { class: `prio ${p || ''}`, text: p || '–', title: prioTip(p) || null });
  // The explainer on the Jobs page and in every job's details. key = where its open / closed state is kept.
  function fitHelp(key = 'fitHelp') {
    const st = S.data.settings, w = st.weights || {}, tb = st.tier_bonus || {}, tiers = st.tiers || {};
    const parts = [
      ['role_fit', 'Role: brand marketing first, then other marketing, product, consulting'],
      ['cv_match', 'How much of the job description your CV already proves'],
      ['pay_signal', `Pay: ₹${st.min_fixed_lpa} LPA+ fixed (a big brand counts as likely when pay isn't stated)`],
      ['location', 'Place: remote first, then Delhi NCR, then other cities'],
      ['ease', 'Fresher-friendly: 0–3 years asked, not a senior title'],
      ['fresh', 'Posted in the last few days'],
    ].filter(([k]) => w[k]);
    return h('details', { class: 'explain', open: S.f[key] || null, ontoggle: (ev) => { S.f[key] = ev.currentTarget.open; } },
      h('summary', null, icon('info'), h('span', { text: 'What do P1, P2, P3 and Tier A, B, C mean?' })),
      h('div', { class: 'explain-b' },
        h('p', null, 'Every job gets a ', h('b', { text: 'score out of 100' }), ' for how well it fits what you want. ',
          h('b', { text: 'P1, P2, P3' }), ' is the priority that score gives. The ', h('b', { text: 'tier' }), ' is how much you want that company.'),
        h('div', { class: 'explain-grid' }, ['P1', 'P2', 'P3'].map((p) => h('div', { class: 'explain-row' }, prioBadge(p),
          h('div', null, h('b', { text: PRIO_WORDS[p][0] }), h('span', { class: 'muted', text: ` · ${PRIO_WORDS[p][1]}, ${prioRange(p)}` }))))),
        st.top_n ? h('p', { class: 'muted', text: `Every cloud run, JobPilot prepares its best ${st.top_n} jobs scoring ${st.min_score}+ by itself (at most ${st.max_jobs_per_company} per company): a tailored CV and an email for you to approve. For any other job, open it and press “Prepare this job”.` }) : null,
        h('h3', { text: 'How the score is made' }),
        h('ul', { class: 'explain-list' }, parts.map(([k, t]) => h('li', null, h('b', { text: `${Math.round(w[k] * 100)}%` }), h('span', { text: t })))),
        h('p', { class: 'muted', text: `Then the company's tier adds a bonus: Tier A +${tb.A || 0}, Tier B +${tb.B || 0}, Tier C +${tb.C || 0}. Senior roles never go above P3, and posts older than 2 months lose points.` }),
        h('h3', { text: 'Company tiers' }),
        h('div', { class: 'explain-grid' }, ['A', 'B', 'C'].filter((t) => tiers[t]).map((t) => h('div', { class: 'explain-row' },
          h('span', { class: 'tier', text: `Tier ${t}` }),
          h('div', null, h('div', { text: tiers[t].means }),
            tiers[t].examples && tiers[t].examples.length ? h('div', { class: 'muted', text: `e.g. ${tiers[t].examples.join(', ')}` }) : null))))));
  }

  // ------------------------------------------------------------------ one job: CV check and the plan
  function cvBlock(j) {
    const v = j.cv;
    if (!v) return null;
    const a = v.ats, kw = a && a.keywords;
    return h('div', null,
      h('div', { class: 'section-title', style: 'margin:4px 0 8px' }, h('h2', { text: 'Your CV for this job' }),
        h('span', { class: 'sub', text: `${v.mode === 'campus' ? 'Campus' : 'Off-campus'} format · made ${ago(v.created)}` })),
      h('div', { class: 'links' },
        v.pdf ? h('button', { class: 'btn', onclick: () => openFile(v.pdf, `CV for ${j.title}`) }, icon('file'), 'Open the PDF') : null,
        v.docx ? h('button', { class: 'btn', onclick: () => openFile(v.docx, `CV for ${j.title} (Word)`) }, icon('download'), 'Word copy to edit') : null),
      h('div', { class: 'links', style: 'margin-top:10px' },
        a ? pill(`ATS check: ${a.passed} of ${a.total} passed${a.ok ? ' ✓' : ''}`, a.ok ? 'good' : 'warn') : pill('Made before the ATS check existed', ''),
        v.passed ? pill('Every line is from your master CV ✓', 'good') : pill('Check found issues', 'warn'),
        v.current === false ? pill('Older layout', 'warn') : null),
      a && a.checks ? h('details', { class: 'table-view', style: 'margin-top:8px' }, h('summary', { text: 'What the ATS check looked at' }),
        h('ul', { class: 'checks' }, a.checks.map((c) => h('li', { class: c.ok ? 'ok' : 'bad' }, icon(c.ok ? 'check' : 'alert'),
          h('span', null, c.label, !c.ok && c.detail ? h('span', { class: 'muted', text: ` (${c.detail})` }) : null))))) : null,
      kw && kw.total ? h('p', { class: 'help', style: 'margin:8px 0 0' },
        h('b', { text: `${kw.found.length} of ${kw.total} keywords` }), ' from the job description are in this CV',
        kw.found.length ? `: ${kw.found.join(', ')}.` : '.',
        kw.missing.length ? ` Not in it: ${kw.missing.join(', ')}. Add these to your master CV only if they are true for you.` : '') : null,
      v.current === false ? h('p', { class: 'help', style: 'margin:8px 0 0', text: 'Made with the older layout. Press “Prepare this job” to get one in the new layout.' }) : null);
  }
  // Why there is nobody to email yet, in plain words (from the cloud's preparation result).
  function contactWhy(how) {
    if (!how) return '';
    if (/^no contact yet/.test(how)) return 'nobody to email yet';
    if (/^no company domain/.test(how)) return "JobPilot doesn't know this company's email address format yet";
    if (/auto-find is off|HUNTER_API_KEY/.test(how)) return 'automatic email finding is off';
    if (/already today/.test(how)) return "today's free email searches are used up; it tries again on tomorrow's runs";
    if (/this month|monthly Hunter credits/.test(how)) return "this month's free email searches are used up";
    if (/^found |^job poster|^existing |already in your contacts/.test(how)) return '';
    return how;
  }
  // The cloud's notes about a job, in plain words.
  function noteWords(note) {
    return (note || '')
      .replace(/(\S+) already has draft (\d+); one email per person/g, '$1 already has email $2 from you about a similar job (one email per person)')
      .replace(/(\S+) was emailed draft (\d+); one email per person/g, 'you already emailed $1 (email $2) about a similar job (one email per person)')
      .replace(/draft: Email status is '(\w+)'[^;]*/g, "the email address found couldn't be confirmed (Hunter rates it '$1'), so no email was drafted to it")
      .replace(/CV failed: /g, "the CV couldn't be made: ")
      .replace(/draft: /g, 'no email drafted: ');
  }
  function msgBox(label, text, extra = null) {
    return h('div', { class: 'msg' }, h('div', { class: 'msg-h' }, h('b', { text: label }), extra, copyBtn(text)), h('div', { class: 'msg-t', text }));
  }
  function planBlock(j, drafts, act) {
    const p = j.plan || {}, st = S.data.settings, ctrl = S.data.control_issue;
    const applied = ['APPLIED', 'INTERVIEW', 'OFFER'].includes(j.status);
    const prep = p.prepared;
    const pickedAt = j.picked ? toDate(j.picked).getTime() : 0;
    const preparing = !!S.pending[`j${j.id}`] || (pickedAt > 0 && Date.now() - pickedAt < 25 * 60000
      && !(prep && prep.at && toDate(prep.at).getTime() >= pickedAt - 1000));
    const firsts = drafts.filter((x) => x.kind === 'initial' && !['CANCELLED', 'REJECTED'].includes(x.status)).sort((a, b) => b.id - a.id);
    const emailed = firsts.some((x) => x.status === 'SENT');
    const showPrep = !preparing && (!j.cv || j.cv.current === false || (!firsts.length && !prep));
    const prepBtn = h('button', { class: 'btn primary', disabled: !ctrl || null, title: ctrl ? null : 'Needs your control panel card (made on the next cloud run)', onclick: async () => {
      const ok = await confirmBox({ title: 'Prepare this job?', ok: 'Prepare',
        text: [`${j.title} at ${j.company}.`,
          'JobPilot makes a CV tailored to this job, finds the best person to email (whoever posted it, or one Hunter search) and drafts the email for your OK. Nothing is sent until you approve it.',
          'It takes about 3 minutes. This page updates by itself.'] });
      if (ok) command(ctrl, `/prepare ${j.id}`, { label: 'Prepare', pendingKey: `j${j.id}` });
    } }, icon('sparkle'), 'Prepare this job');
    const step = (n, title, done, ...kids) => h('li', { class: `step${done ? ' done' : ''}` },
      h('span', { class: 'step-n', 'aria-hidden': 'true' }, done ? icon('check') : String(n)),
      h('div', { class: 'step-b' }, h('div', { class: 'step-t' }, title, done ? h('span', { class: 'sr-only', text: ' (done)' }) : null), ...kids));
    const where = isLinkedIn(j) ? 'LinkedIn' : SOURCE[j.source] && !isAlert(j) ? `the ${SOURCE[j.source]} page` : 'the job post';

    // 1. apply
    const s1 = step(1, 'Apply on the job post', applied,
      applied ? h('p', { text: `Done: you marked it applied${j.applied_via ? ` (${j.applied_via})` : ''}.` })
        : h('p', { text: `Apply on ${where} with your tailored CV, then press “Mark applied” so your email says you've applied.` }),
      applied ? null : h('div', { class: 'links' },
        safeUrl(j.url) ? extLink(j.url, h('span', null, icon('ext'), ' Open the job post'), 'btn sm') : null,
        j.cv && j.cv.pdf ? h('button', { class: 'btn sm', onclick: () => openFile(j.cv.pdf, `CV for ${j.title}`) }, icon('file'), 'Tailored CV') : null,
        ctrl ? act('Mark applied', '/applied', 'check', 'sm') : null));

    // 2. email
    let s2kids;
    if (preparing) {
      s2kids = [h('p', { class: 'working' }, h('span', { class: 'spin' }), ` Preparing… JobPilot is making your CV and looking for the right person to email (asked ${ago(j.picked || new Date(S.pending[`j${j.id}`]?.at || Date.now()).toISOString())}).`)];
    } else if (firsts.length) {
      s2kids = [h('div', { class: 'todo' }, firsts.slice(0, 3).map((x) => {
        const c = C(x.contact_id);
        const next = x.status === 'PENDING' || x.status === 'DRAFT' ? 'Read it, then press Send (or edit it first)'
          : x.status === 'APPROVED' ? `Approved: goes out in the send window (${st.send_window})`
            : x.status === 'SENT' ? `Sent ${ago(x.sent)}` : x.status === 'FAILED' ? (x.failure || 'Failed to send') : '';
        return h('div', { class: 'todo-item' },
          h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: `To ${c ? c.name : 'contact'}${c && CTYPE[c.type] ? `, ${CTYPE[c.type].toLowerCase()}` : ''}` }), h('div', { class: 'todo-sub', text: next })),
          mailPill(x), h('a', { class: 'btn sm', href: `#/emails/${x.id}`, text: 'Open' }));
      }))];
    } else if (prep) {
      const why = [contactWhy(prep.contact), noteWords(prep.note)].filter(Boolean).join('; ');
      s2kids = [h('p', { text: `No email yet${why ? `: ${why}` : ''}.` }),
        h('p', { class: 'muted', text: 'Meanwhile, apply on the site (step 1) and ask for a referral (step 3).' })];
    } else {
      s2kids = [h('p', { text: st.top_n ? `JobPilot prepares its top ${st.top_n} jobs by itself. Press “Prepare this job” to get a tailored CV and a drafted email for this one too.` : 'Press “Prepare this job” to get a tailored CV and a drafted email.' })];
    }
    if (showPrep && ctrl) s2kids.push(h('div', { class: 'links' }, prepBtn));
    const s2 = step(2, 'Email the recruiter or hiring manager', emailed, ...s2kids);

    // 3. referral
    const people = p.people || [];
    let s3kids;
    if (!j.plan && /^\(/.test(j.company || '')) {
      s3kids = [h('p', { class: 'muted', text: `This post doesn't name the company. Open the post to see who is hiring${j.poster ? ` and message ${j.poster}` : ''}, then ask someone there for a referral.` })];
    } else if (!j.plan) {
      s3kids = [h('p', { class: 'muted', text: 'After you press “Prepare this job”, this shows who to ask at the company and the exact messages to send.' })];
    } else {
      s3kids = [h('p', { class: 'muted', text: 'A referral from someone inside makes a shortlist far more likely. JobPilot never opens LinkedIn for you (LinkedIn bans bots), so you send these yourself: copy, paste, send.' })];
      if (people.length) {
        s3kids.push(h('div', { class: 'sub-t', text: `People you know at ${j.company}` }),
          ...people.map((c) => h('div', { class: 'person' },
            h('div', { class: 'person-h' },
              h('div', { class: 'todo-main' }, c.url ? extLink(c.url, c.name, 'todo-title') : h('div', { class: 'todo-title', text: c.name }),
                h('div', { class: 'todo-sub', text: [c.position, c.alum ? 'MICA alum' : ''].filter(Boolean).join(' · ') })),
              pill(...(CONN[c.status] || [c.status, '']))),
            c.note ? msgBox('1. Connection request note', c.note) : null,
            msgBox(c.note ? '2. After they accept' : 'Message to send', c.dm))));
      }
      const links = Object.entries(p.links || {});
      if (links.length) {
        s3kids.push(h('div', { class: 'sub-t', text: people.length ? 'Find more people' : `Find people at ${j.company} (opens LinkedIn in a new tab)` }),
          h('div', { class: 'links' }, links.map(([label, url]) => extLink(url, label, 'btn sm'))));
      }
      if (p.notes) {
        s3kids.push(h('div', { class: 'sub-t', text: 'Send a connection request with one of these notes (free accounts allow 200 characters). Replace [Name] with their first name.' }),
          p.notes.alumni ? msgBox('To a MICA alum', p.notes.alumni) : null,
          p.notes.recruiter ? msgBox('To a recruiter', p.notes.recruiter) : null,
          p.notes.team ? msgBox('To someone in the team', p.notes.team) : null);
      }
      if (p.referral_dm) s3kids.push(h('div', { class: 'sub-t', text: 'When they accept, send this referral request:' }), msgBox('Referral request', p.referral_dm));
      if (p.poster_dm && j.poster) {
        s3kids.push(h('div', { class: 'sub-t', text: `${j.poster} posted this job. Comment on the post or message them:` }),
          msgBox(`To ${j.poster}`, p.poster_dm, safeUrl(j.poster_url) ? extLink(j.poster_url, 'Profile', 'btn sm ghost') : null));
      }
      if (!people.length) s3kids.push(h('p', { class: 'help', style: 'margin:0', text: 'Once your LinkedIn connections are imported, people you already know here show up first.' }));
    }
    const s3 = step(3, 'Ask for a referral', people.some((c) => c.status === 'REFERRED'), ...s3kids);

    // 4. follow up
    const fd = st.followup_days || [4, 10];
    const s4 = step(4, 'Follow up', false,
      h('p', { class: 'muted', text: `No reply? JobPilot drafts a polite follow-up after ${fd[0]} days and a last one after ${fd[1]} days. Each waits for your OK, and they stop as soon as someone replies.` }));

    return h('div', { class: 'plan' },
      h('div', { class: 'section-title', style: 'margin:4px 0 8px' }, h('h2', { text: 'Your plan for this job' }),
        h('span', { class: 'sub', text: j.picked ? `You picked this ${ago(j.picked)}` : '4 steps' })),
      h('ol', { class: 'steps' }, s1, s2, s3, s4));
  }

  function jobs() {
    const f = S.f, d = S.data;
    const fams = [...new Set(d.jobs.map((j) => j.family).filter(Boolean))].sort();
    const grid = h('div', { class: 'jobs' });
    const countLine = h('div', { class: 'muted', style: 'margin:-4px 2px 12px;font-size:13px' });
    const segCounts = {};
    for (const j of d.jobs) segCounts[jobSeg(j)] = (segCounts[jobSeg(j)] || 0) + 1;
    const draw = () => {
      const q = f.jobsQ.trim().toLowerCase();
      let rows = d.jobs.filter((j) => (f.jobs === 'all' || jobSeg(j) === f.jobs) && (f.fam === 'all' || j.family === f.fam)
        && (!f.remote || j.remote) && (!f.pay || (j.pay_lpa || 0) >= d.settings.min_fixed_lpa) && (f.prio === 'all' || j.priority === f.prio)
        && (!q || `${j.title} ${j.company} ${j.city} ${j.reasons}`.toLowerCase().includes(q)));
      rows = rows.sort(f.sort === 'new' ? (a, b) => (b.first_seen || '').localeCompare(a.first_seen || '') : f.sort === 'company' ? (a, b) => a.company.localeCompare(b.company) || b.score - a.score : (a, b) => b.score - a.score);
      const groups = groupJobs(rows);
      countLine.textContent = `${plural(rows.length, 'job')}${groups.length !== rows.length ? ` in ${plural(groups.length, 'line')} (same role in several cities shown once)` : ''}`;
      grid.replaceChildren(...(groups.length ? groups.slice(0, 300).map(jobCard) : [empty('No jobs match', 'Loosen a filter.')]));
    };
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Job status' }, JOB_SEGS.map(([id, label]) => h('button', {
      'aria-pressed': String(f.jobs === id), onclick: (ev) => { f.jobs = id; for (const b of ev.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget)); draw(); } },
    label, h('span', { class: 'c', text: id === 'all' ? d.jobs.length : segCounts[id] || 0 }))));
    const sel = (value, opts, on, label) => h('select', { class: 'select', 'aria-label': label, onchange: (ev) => { on(ev.target.value); draw(); } },
      opts.map(([v, t]) => h('option', { value: v, selected: v === value, text: t })));
    const tog = (label, key) => h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: f[key], onchange: (ev) => { f[key] = ev.target.checked; draw(); } }), label);
    const search = h('label', { class: 'search' }, icon('search'), h('input', { type: 'search', class: 'q', placeholder: 'Search title, company, city', value: f.jobsQ, 'aria-label': 'Search jobs', oninput: (ev) => { f.jobsQ = ev.target.value; draw(); }, onblur: () => { if (S.dirty) paint(); } }));
    draw();
    return h('div', null,
      h('div', { class: 'toolbar' }, seg),
      h('div', { class: 'toolbar' }, search,
        sel(f.fam, [['all', 'All role types'], ...fams.map((x) => [x, x[0].toUpperCase() + x.slice(1)])], (v) => { f.fam = v; }, 'Role type'),
        sel(f.prio, [['all', 'Any priority'], ['P1', 'P1 · apply first'], ['P2', 'P2 · worth applying'], ['P3', 'P3 · weaker match']], (v) => { f.prio = v; }, 'Priority'),
        sel(f.sort, [['score', 'Best match first'], ['new', 'Newest first'], ['company', 'By company']], (v) => { f.sort = v; }, 'Sort'),
        tog('Remote only', 'remote'), tog(`₹${d.settings.min_fixed_lpa} LPA+ stated`, 'pay'), tog('One line per role', 'group')),
      fitHelp(), countLine, grid);
  }
  function jobCard({ job: j, also }) {
    const draft = j.drafts.map(D).filter(Boolean).sort((a, b) => b.id - a.id)[0];
    const src = safeUrl(j.url);
    // The whole card opens the details (the title link stretches over it); the link at the bottom opens the post.
    return h('article', { class: 'job' },
      h('div', { class: 'job-top' }, prioBadge(j.priority), statusPill(j.status),
        j.remote ? h('span', { class: 'pill blue' }, icon('globe'), 'Remote') : null, h('span', { class: 'score', text: `${j.score}` })),
      h('h3', null, h('a', { class: 'job-open', href: `#/jobs/${j.id}`, text: j.title })),
      h('div', { class: 'co', text: `${j.company} · ${place(j)}${also.length ? ` +${also.length} more` : ''}` }),
      h('div', { class: 'job-meta' },
        h('span', { class: `pill ${j.pay_lpa && j.pay_lpa >= S.data.settings.min_fixed_lpa ? 'good' : ''}`, text: payText(j) }),
        j.picked ? h('span', { class: 'pill violet' }, icon('sparkle'), 'You picked this') : null,
        j.cv ? h('span', { class: 'pill good' }, icon('file'), j.cv.ats && j.cv.ats.ok ? 'CV ready · ATS ✓' : 'CV ready') : null,
        draft ? h('span', { class: `pill ${draft.status === 'SENT' ? 'good' : draft.status === 'PENDING' ? 'warn' : ''}` }, icon('mail'), draft.status === 'SENT' ? 'Emailed' : draft.status === 'PENDING' ? 'Email waiting' : 'Email ' + draft.status.toLowerCase()) : null,
        h('span', { class: 'pill', text: `Found ${ago(j.first_seen)}` })),
      jobSeg(j) === 'hidden' && j.hidden_why ? h('div', { class: 'job-why hid', text: `Hidden: ${j.hidden_why}` }) : null,
      j.reasons ? h('div', { class: 'job-why', text: j.reasons }) : null,
      src ? h('a', { class: 'job-src', href: src, target: '_blank', rel: 'noopener noreferrer', title: `Open the post on ${isLinkedIn(j) ? 'LinkedIn' : SOURCE[j.source] || 'its site'}` },
        icon('ext'), h('span', { class: 'job-src-site', text: isLinkedIn(j) ? 'LinkedIn' : SOURCE[j.source] || 'Job post' }), h('span', { class: 'job-src-url', text: prettyUrl(src) }))
        : h('div', { class: 'job-src none', text: 'No link saved for this job' }));
  }
  function jobDrawer(j) {
    const sameRole = groupJobs(S.data.jobs.filter((x) => x.company === j.company)).find((g) => g.job.id === j.id || g.also.some((a) => a.id === j.id));
    const others = sameRole ? [sameRole.job, ...sameRole.also].filter((x) => x.id !== j.id) : [];
    const drafts = j.drafts.map(D).filter(Boolean);
    const ctrl = S.data.control_issue;
    const act = (label, cmd, ico, cls = '') => h('button', { class: `btn ${cls}`, onclick: async () => {
      if (await confirmBox({ title: `${label}?`, text: `${j.title} at ${j.company}. The cloud updates it in about a minute.`, ok: label })) command(ctrl, `${cmd} ${j.id}`, { label });
    } }, icon(ico), label);
    const body = h('div', { class: 'grid', style: 'gap:16px' },
      h('div', { class: 'links' }, prioBadge(j.priority), statusPill(j.status), j.remote ? pill('Remote', 'blue') : null, pill(`Score ${j.score} of 100`, 'blue'),
        j.tier ? h('span', { class: 'tier', text: `Tier ${j.tier}`, title: (S.data.settings.tiers || {})[j.tier]?.means || null }) : null),
      h('dl', { class: 'kv' },
        h('dt', { text: 'Priority' }), h('dd', { text: PRIO_WORDS[j.priority] ? `${j.priority}: ${PRIO_WORDS[j.priority][0].toLowerCase()} (${PRIO_WORDS[j.priority][1]}, ${prioRange(j.priority)})` : '–' }),
        h('dt', { text: 'Company' }), h('dd', { text: [j.company, j.tier ? `Tier ${j.tier} (${TIER_SHORT[j.tier] || ''})` : '', j.sector].filter(Boolean).join(' · ') }),
        h('dt', { text: 'Where' }), h('dd', { text: place(j) }),
        h('dt', { text: 'Pay' }), h('dd', { text: j.salary_text || payText(j) }),
        h('dt', { text: 'Experience asked' }), h('dd', { text: j.min_exp !== null && j.min_exp !== undefined ? `${j.min_exp}+ years` : 'Not stated' }),
        h('dt', { text: 'Role type' }), h('dd', { text: j.family || '–' }),
        h('dt', { text: 'Found' }), h('dd', { text: `${when(j.first_seen)} IST, on ${foundOn(j)}` }),
        h('dt', { text: 'Job post' }), h('dd', null, safeUrl(j.url) ? extLink(j.url, prettyUrl(j.url)) : 'No link saved for this job'),
        j.posted ? h('dt', { text: 'Posted' }) : null, j.posted ? h('dd', { text: `${day(j.posted)} (${ago(j.posted)})` }) : null,
        j.poster ? h('dt', { text: 'Posted by' }) : null, j.poster ? h('dd', null, safeUrl(j.poster_url) ? extLink(j.poster_url, j.poster) : j.poster) : null,
        jobSeg(j) === 'hidden' ? h('dt', { text: 'Hidden because' }) : null, jobSeg(j) === 'hidden' ? h('dd', { text: j.hidden_why || 'low fit' }) : null,
        h('dt', { text: 'Why it fits' }), h('dd', { text: j.reasons || '–' })),
      fitHelp('fitHelpJob'),
      h('div', { class: 'links' },
        extLink(j.url, h('span', null, icon('ext'), isLinkedIn(j) ? ' Open on LinkedIn' : ' Open job / apply'), 'btn primary'),
        j.cv && j.cv.pdf ? h('button', { class: 'btn', onclick: () => openFile(j.cv.pdf, `CV for ${j.title}`) }, icon('file'), 'Tailored CV') : null),
      planBlock(j, drafts, act),
      cvBlock(j),
      jdBlock(j),
      drafts.length ? h('div', null, h('div', { class: 'section-title', style: 'margin:4px 0 8px' }, h('h2', { text: 'Emails for this job' })),
        h('div', { class: 'todo' }, drafts.map((x) => { const c = C(x.contact_id); return h('div', { class: 'todo-item' }, h('span', { class: 'todo-ico violet' }, icon('mail')),
          h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: `${KIND[x.kind] || 'Email'} to ${c ? c.name : 'contact'}` }), h('div', { class: 'todo-sub', text: c ? `${c.title || ''} · ${c.email}` : '' })),
          mailPill(x), h('a', { class: 'btn sm', href: `#/emails/${x.id}`, text: 'Open' })); }))) : null,
      others.length ? h('div', null, h('div', { class: 'section-title', style: 'margin:4px 0 8px' }, h('h2', { text: 'Same role in other places' })),
        h('div', { class: 'todo' }, others.map((o) => h('div', { class: 'todo-item' }, h('div', { class: 'todo-main' }, h('a', { href: `#/jobs/${o.id}`, class: 'todo-title', style: 'color:var(--text);display:block', text: o.title }), h('div', { class: 'todo-sub', text: `${place(o)} · score ${o.score} · ${(STATUS_PILL[o.status] || [o.status])[0]}` })), extLink(o.url, 'Open', 'btn sm'))))) : null,
      ctrl ? h('div', null, h('div', { class: 'section-title', style: 'margin:4px 0 8px' }, h('h2', { text: 'Update this job' }), h('span', { class: 'sub', text: 'Same as commenting on your control panel' })),
        h('div', { class: 'links' }, act('Mark applied', '/applied', 'check', 'primary'), act('Shortlist', '/shortlist', 'star'), act('Not for me', '/skipjob', 'ban', 'danger'))) : null);
    drawer(j.title, body, { sub: `${j.company} · job ${j.id}` });
  }

  // ------------------------------------------------------------------ pages: emails
  const MAIL_SEGS = [['waiting', 'Waiting for you', (x) => x.status === 'PENDING' || x.status === 'DRAFT'], ['queued', 'Approved', (x) => x.status === 'APPROVED'],
    ['sent', 'Sent', (x) => x.status === 'SENT'], ['closed', 'Skipped & cancelled', (x) => ['CANCELLED', 'REJECTED', 'FAILED'].includes(x.status)], ['all', 'All', () => true]];
  function sendBtn(x, small = false) {
    const live = S.data.settings.live;
    return h('button', { class: `btn primary${small ? ' sm' : ''}`, disabled: !x.issue || null, title: x.issue ? null : 'Gets a phone card on the next cloud run', onclick: async () => {
      const c = C(x.contact_id);
      const ok = await confirmBox({
        title: live ? `Send to ${c ? c.name : 'this person'}?` : 'Send a test copy to yourself?',
        text: live ? [`To: ${c ? `${c.name} <${c.email}>` : '?'}`, `Subject: ${x.subject}`, 'Live sending is ON: this goes to them, in the 09:30–17:30 IST weekday window.']
          : [`Test mode (DRY RUN) is on, so the email goes to YOU, not to ${c ? c.name : 'them'}.`, 'It goes out in the 09:30–17:30 IST weekday window.'],
        ok: live ? 'Send email' : 'Send test copy', danger: live });
      if (ok) command(x.issue, '/send', { pendingKey: `d${x.id}`, label: live ? 'Send' : 'Test send' });
    } }, icon('send'), small ? 'Send' : live ? 'Send' : 'Send (test copy to you)');
  }
  function emails() {
    const f = S.f, d = S.data;
    const target = route().id && D(route().id);         // opened from a link: show the tab that email is in
    if (target) f.mail = (MAIL_SEGS.find((m) => m[0] !== 'all' && m[2](target)) || ['all'])[0];
    const list = h('div');
    const draw = () => {
      const fn = MAIL_SEGS.find((m) => m[0] === f.mail)[2];
      const rows = d.drafts.filter(fn);
      const replies = f.mail === 'sent' || f.mail === 'all' ? d.replies : [];
      list.replaceChildren(...(rows.length ? rows.map(mailCard) : [empty(f.mail === 'waiting' ? 'Nothing waiting for you' : 'Nothing here yet', f.mail === 'waiting' ? 'New drafts appear here after the hourly cloud runs.' : '')]));
      if (replies.length) list.prepend(card('Replies', null, h('div', { class: 'todo' }, replies.map((r) => h('div', { class: 'todo-item' }, h('span', { class: 'todo-ico good' }, icon('reply')), h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: r.from }), h('div', { class: 'todo-sub', text: `${r.class} · ${when(r.at)} · ${r.snippet}` })))))));
    };
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Email status' }, MAIL_SEGS.map(([id, label, fn]) => h('button', {
      'aria-pressed': String(f.mail === id), onclick: (ev) => { f.mail = id; for (const b of ev.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget)); draw(); } },
    label, h('span', { class: 'c', text: d.drafts.filter(fn).length }))));
    draw();
    return h('div', null,
      h('div', { class: 'callout', style: 'margin-bottom:14px' }, icon('info'), h('span', { text: d.settings.live
        ? 'LIVE: Send emails the real person (one at a time, 09:30–17:30 IST on weekdays). Every email still needs your OK.'
        : 'Test mode (DRY RUN): Send emails a copy to YOU, so you can check it. Turn on live sending in Settings when you are happy.' })),
      h('div', { class: 'toolbar' }, seg), list);
  }
  // Your own first line for this person. You look at their LinkedIn yourself (JobPilot never opens it) and write
  // one true sentence; the cloud puts it first in the email and the email waits for your OK again.
  function personalBox(x, c) {
    if (!c || x.kind !== 'initial' || !(x.status === 'PENDING' || x.status === 'DRAFT')) return null;
    const first = (c.name || 'them').split(' ')[0];
    const key = `p${x.id}`;
    S.typed = S.typed || {};
    const send = (text) => command(x.issue, `/personal ${text}`, { pendingKey: `d${x.id}`, label: text === 'off' ? 'Remove personal line' : 'Personal line' });
    const look = safeUrl(c.find) ? extLink(c.find, h('span', null, icon('ext'), ` Open ${first}’s LinkedIn`), 'btn sm') : null;
    if (c.personal) {
      return h('div', { class: 'personal' },
        h('div', { class: 'personal-h' }, icon('sparkle'), h('b', { text: 'Your personal line' })),
        h('div', { class: 'personal-line', text: `“${c.personal}”` }),
        h('div', { class: 'links' }, look,
          h('button', { class: 'btn sm ghost', disabled: !x.issue || null, onclick: async () => {
            if (await confirmBox({ title: 'Remove your personal line?', text: 'The email goes back to “I hope you’re doing well.”', ok: 'Remove it' })) send('off');
          } }, icon('x'), 'Remove')));
    }
    const ta = h('textarea', { class: 'personal-in', rows: 2, maxlength: 300, placeholder: `e.g. I really enjoyed your recent post on how ${c.company || 'your team'} builds its brand.`,
      'aria-label': `Your personal first line for ${first}`, value: S.typed[key] || '', oninput: (ev) => { S.typed[key] = ev.target.value; } });
    S.openBox = S.openBox || {};
    return h('details', { class: 'personal', open: (S.typed[key] || S.openBox[key]) ? true : null, ontoggle: (ev) => { S.openBox[key] = ev.currentTarget.open; } },
      h('summary', { class: 'personal-h' }, icon('sparkle'), h('b', { text: 'Make it personal' }), h('span', { class: 'muted', text: ' · optional, 1 minute' })),
      h('div', { class: 'personal-b' },
        h('p', { class: 'muted', text: `Look at ${first}’s LinkedIn (you open it; JobPilot never does). Pick one real thing: a post they wrote, a campaign or launch they led, a talk they gave. Write one warm sentence about it. It replaces “I hope you’re doing well.” as the first line, and the email waits for your OK again.` }),
        look ? h('div', { class: 'links' }, look) : null,
        ta,
        h('div', { class: 'links' },
          h('button', { class: 'btn sm primary', disabled: !x.issue || null, onclick: () => {
            const t = (ta.value || '').replace(/\s+/g, ' ').trim();
            if (t.length < 15) { toast('Write one full sentence (at least a few words).', true); return; }
            if (/^\/|^(off|remove|none|clear)$/i.test(t)) { toast('Start with your sentence, not a command.', true); return; }
            delete S.typed[key];
            send(t);
          } }, icon('check'), 'Add as first line'))));
  }

  function mailCard(x) {
    const c = C(x.contact_id), j = J(x.job_id), pend = S.pending[`d${x.id}`];
    const body = h('div', { class: 'mail-body', text: x.body });
    const longText = (x.body || '').length > 700;
    const meta = h('div', { class: 'mail-meta' },
      h('span', { text: `Drafted ${when(x.created)}` }), x.approved ? h('span', { text: `Approved ${when(x.approved)}` }) : null,
      x.sent ? h('span', { text: `Sent ${when(x.sent)}` }) : null,
      x.test_sent && x.status !== 'SENT' ? h('span', { class: 'pill blue' }, icon('check'), `Test copy sent to you ${when(x.test_sent)}`) : null,
      x.snoozed_until ? h('span', { text: `Snoozed until ${when(x.snoozed_until)}` }) : null,
      x.issue && S.cfg ? extLink(`https://github.com/${S.cfg.repo}/issues/${x.issue}`, `Phone card #${x.issue}`) : x.issue ? h('span', { text: `Phone card #${x.issue}` }) : null);
    const actions = [];
    if ((x.status === 'PENDING' || x.status === 'DRAFT') && !pend) {
      actions.push(sendBtn(x),
        h('button', { class: 'btn', disabled: !x.issue || null, onclick: () => command(x.issue, '/redraft', { pendingKey: `d${x.id}`, label: 'Rewrite' }) }, icon('sparkle'), 'Rewrite'),
        h('button', { class: 'btn', disabled: !x.issue || null, onclick: () => command(x.issue, '/snooze', { pendingKey: `d${x.id}`, label: 'Snooze' }) }, icon('clock'), 'Snooze 2 days'),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn danger', disabled: !x.issue || null, onclick: async () => { if (await confirmBox({ title: 'Skip this email?', text: `It will not be sent${c ? ` to ${c.name}` : ''}.`, ok: 'Skip it', danger: true })) command(x.issue, '/skip', { pendingKey: `d${x.id}`, label: 'Skip' }); } }, icon('x'), 'Skip'));
    }
    return h('article', { class: 'mail', id: `mail-${x.id}` },
      h('div', { class: 'mail-h' }, h('span', { class: 'avatar', text: initials(c ? c.name : '?') }),
        h('div', { class: 'mail-who' }, h('div', { class: 'n', text: c ? c.name : 'Unknown contact' }),
          h('div', { class: 'r', text: c ? [c.title, c.company, `${c.email} (${c.email_status})`].filter(Boolean).join(' · ') : '' }),
          j ? h('a', { href: `#/jobs/${j.id}`, class: 'r', style: 'display:block', text: `${j.title} at ${j.company}` }) : null,
          j && safeUrl(j.url) ? extLink(j.url, h('span', null, icon('ext'), ` Job post on ${isLinkedIn(j) ? 'LinkedIn' : SOURCE[j.source] || 'its site'}`), 'r mail-src') : null),
        h('div', { class: 'mail-status' }, mailPill(x), h('span', { class: 'faint', text: `${KIND[x.kind] || x.kind} · #${x.id}` }))),
      h('div', { class: 'mail-subj', text: x.subject }),
      body,
      longText ? h('div', { style: 'padding:0 18px 10px' }, h('button', { class: 'btn sm ghost', text: 'Show all', onclick: (ev) => { body.classList.toggle('open'); ev.currentTarget.textContent = body.classList.contains('open') ? 'Show less' : 'Show all'; } })) : null,
      x.attachment ? h('div', { style: 'padding:0 18px 12px' }, h('button', { class: 'btn sm', title: 'Open the CV attached to this email', onclick: () => openFile(x.attachment, 'Attached CV') }, icon('file'), h('span', { class: 'fn', text: x.attachment.split('/').pop() }))) : null,
      x.failure ? h('div', { style: 'padding:0 18px 12px' }, h('div', { class: x.status === 'FAILED' ? 'error-box' : 'callout', text: x.failure })) : null,
      pend ? null : personalBox(x, c),
      meta,
      pend ? h('div', { class: 'pending-note' }, h('span', { class: 'spin' }), `${pend.label}: sent to the cloud ${ago(new Date(pend.at).toISOString())}. This updates after the run finishes.`) : null,
      actions.length ? h('div', { class: 'mail-actions' }, actions) : null);
  }

  // ------------------------------------------------------------------ pages: people
  function people() {
    const f = S.f, d = S.data;
    const segs = [['contacts', `Contacts (${d.contacts.length})`], ['referrals', `Referrals by company (${d.referrals.length})`], ['connections', `LinkedIn connections (${d.connections.total})`]];
    const box = h('div');
    const draw = () => {
      if (f.people === 'contacts') {
        box.replaceChildren(d.contacts.length ? h('section', { class: 'card' }, h('div', { class: 'table-wrap' }, h('table', { class: 't' },
          h('thead', null, h('tr', null, ['Person', 'Company', 'Role', 'Email', 'How found', 'Found', 'Last emailed'].map((t) => h('th', { text: t })))),
          h('tbody', null, d.contacts.map((c) => h('tr', null,
            h('td', null, h('div', { style: 'font-weight:600', text: c.name || '–' }), h('div', { class: 'muted', style: 'font-size:12.5px', text: c.title || '' }), safeUrl(c.linkedin) ? extLink(c.linkedin, 'LinkedIn') : null),
            h('td', { text: c.company || '–' }), h('td', { text: CTYPE[c.type] || c.type }),
            h('td', null, h('div', { text: c.email }), pill(c.email_status || 'unknown', c.email_status === 'verified' || c.email_status === 'published' ? 'good' : c.email_status === 'invalid' ? 'bad' : 'warn')),
            h('td', { text: c.source === 'hunter' ? 'Hunter' : c.source === 'linkedin_post' ? 'LinkedIn post' : c.source }),
            h('td', { class: 'nowrap', text: day(c.created) }), h('td', { class: 'nowrap', text: c.last_contacted ? day(c.last_contacted) : '–' }))))))) : empty('No contacts yet', 'JobPilot finds one person per top job (Hunter, 2 a day on the free plan).'));
      } else if (f.people === 'referrals') {
        box.replaceChildren(h('div', { class: 'callout', style: 'margin-bottom:12px' }, icon('info'), h('span', { text: 'Companies ranked for referral outreach: strong open roles, people you know, tier and recent news. You message people yourself on LinkedIn; JobPilot never touches your account.' })),
          h('div', { class: 'grid cols-2' }, d.referrals.map((r) => { const bj = J(r.best_job); return h('section', { class: 'card' }, h('div', { class: 'card-b ref', style: 'padding-top:16px' },
            h('div', { class: 'ref-h' }, prioBadge(r.priority), h('h3', { text: r.company }), h('span', { class: 'muted', style: 'margin-left:auto;font-size:12.5px', text: `${plural(r.jobs, 'open job')} · ${plural(r.news, 'news item')}` })),
            bj ? h('a', { href: `#/jobs/${bj.id}`, text: `Best job: ${bj.title} (${bj.score})` }) : null,
            r.people.length ? h('div', null, r.people.map((p) => h('div', { class: 'person' }, h('span', { class: 'avatar', style: 'width:30px;height:30px;font-size:12px', text: initials(p.name) }),
              h('div', { class: 'todo-main' }, h('div', { class: 'todo-title', text: p.name }), h('div', { class: 'todo-sub', text: `${p.position || ''}${p.alum ? ' · MICA alum' : ''} · #${p.id}` })), pill(...(CONN[p.status] || [p.status, ''])), extLink(p.url, 'Profile', 'btn sm'))))
              : h('div', { class: 'muted', style: 'font-size:13px', text: d.connections.total ? 'Nobody you know there yet. Use the links to find MICA alumni or the team.' : 'Import your LinkedIn connections to see who you know here.' }),
            h('div', { class: 'links' }, Object.entries(r.links).map(([k, u]) => extLink(u, k, 'btn sm'))))); })));
      } else {
        const c = d.connections;
        box.replaceChildren(h('div', { class: 'tiles four' },
          tile('Connections', c.total, `${c.companies} companies`), tile('MICA alumni', c.alumni, 'marked as alumni'), tile('With a company', c.with_company, 'usable for referrals'),
          tile('Asked for a referral', (c.by_status.ASKED || 0) + (c.by_status.REFERRED || 0), `${c.by_status.REFERRED || 0} referred you`)),
        h('div', { class: 'callout', style: 'margin-top:14px' }, icon('info'), h('span', { text: c.total
          ? 'Mark progress from your phone’s control panel (/asked 12, /referred 12) and it shows here.'
          : 'No connections yet. On LinkedIn: Settings → Data privacy → Get a copy of your data → the larger archive. When the zip arrives, run “jobpilot connections import” and then “jobpilot cloud push” on your laptop.' })));
      }
    };
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'People' }, segs.map(([id, label]) => h('button', {
      'aria-pressed': String(f.people === id), onclick: (ev) => { f.people = id; for (const b of ev.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget)); draw(); } }, label)));
    draw();
    return h('div', null, h('div', { class: 'toolbar' }, seg), box);
  }

  // ------------------------------------------------------------------ pages: news
  function news() {
    const f = S.f, d = S.data;
    const cos = [...new Set(d.news.map((n) => n.company))].sort((a, b) => (a === 'Industry') - (b === 'Industry') || a.localeCompare(b));
    const tags = [...new Set(d.news.flatMap((n) => n.tags || []))].sort();
    const list = h('div');
    const draw = () => {
      const rows = d.news.filter((n) => (f.newsCo === 'all' || n.company === f.newsCo) && (f.newsTag === 'all' || (n.tags || []).includes(f.newsTag)));
      list.replaceChildren(rows.length ? h('section', { class: 'card' }, h('div', { class: 'card-b', style: 'padding-top:6px' }, rows.slice(0, 300).map((n) => h('div', { class: 'news' },
        safeUrl(n.url) ? extLink(n.url, n.title) : h('span', { style: 'font-weight:600', text: n.title }),
        h('div', { class: 's' }, h('span', { class: 'pill blue', text: n.company }), h('span', { text: n.publisher || '' }), h('span', { text: n.published ? `${day(n.published)} (${ago(n.published)})` : '' }),
          (n.tags || []).map((t) => h('span', { class: 'pill', text: t }))))))) : empty('No news here', 'Try another company or tag.'));
    };
    const selCo = h('select', { class: 'select', 'aria-label': 'Company', onchange: (ev) => { f.newsCo = ev.target.value; draw(); } }, h('option', { value: 'all', text: `All companies (${d.news.length})` }),
      cos.map((c) => h('option', { value: c, selected: f.newsCo === c, text: `${c} (${d.news.filter((n) => n.company === c).length})` })));
    const selTag = h('select', { class: 'select', 'aria-label': 'Kind of news', onchange: (ev) => { f.newsTag = ev.target.value; draw(); } }, h('option', { value: 'all', text: 'All kinds' }),
      tags.map((t) => h('option', { value: t, selected: f.newsTag === t, text: t[0].toUpperCase() + t.slice(1) })));
    draw();
    return h('div', null, h('div', { class: 'callout', style: 'margin-bottom:14px' }, icon('info'), h('span', { text: 'Marketing news at the companies you target, last 30 days. One of these makes a great first line when you write to someone there.' })),
      h('div', { class: 'toolbar' }, selCo, selTag), list);
  }

  // ------------------------------------------------------------------ pages: cloud
  function cloud() {
    const d = S.data;
    if (S.cfg && !S.runs && !S.runsError) loadRuns();
    const cycles = d.events.filter((e) => e.entity === 'autopilot' && e.type === 'cycle').slice(0, 40);
    const runsBody = !S.cfg ? empty('Connect your key to see live runs', '')
      : S.runsError ? h('div', { class: 'error-box', text: S.runsError })
        : !S.runs ? h('div', { class: 'skeleton' }, h('div', { class: 'skel', style: 'height:40px' }), h('div', { class: 'skel', style: 'height:40px' }))
          : h('div', { class: 'table-wrap' }, h('table', { class: 't' },
            h('thead', null, h('tr', null, ['', 'Started (IST)', 'Why', 'Took', ''].map((t) => h('th', { text: t })))),
            h('tbody', null, S.runs.slice(0, 25).map((r) => {
              const st = r.status !== 'completed' ? ['Running', 'blue'] : r.conclusion === 'success' ? ['OK', 'good'] : r.conclusion === 'cancelled' ? ['Replaced', ''] : r.conclusion === 'skipped' ? ['Skipped', ''] : ['Failed', 'bad'];
              const why = isAutoRun(r) ? 'Hourly check' : { workflow_dispatch: 'Started by you', issue_comment: 'Your command' }[r.event] || r.event;
              const took = r.status === 'completed' ? Math.max(1, Math.round((toDate(r.updated_at) - toDate(r.run_started_at || r.created_at)) / 1000)) : null;
              return h('tr', null, h('td', null, pill(...st)), h('td', { class: 'nowrap', text: when(r.run_started_at || r.created_at) }), h('td', { text: why }),
                h('td', { class: 'nowrap num', text: took === null ? '…' : took < 90 ? `${took} s` : `${Math.round(took / 60)} min` }), h('td', null, extLink(r.html_url, 'Log')));
            }))));
    const s = d.settings;
    return h('div', null,
      h('div', { class: 'tiles four' },
        tile('Data updated', ago(d.generated_at), `${when(d.generated_at)} IST`), tile('Next hourly check', nextRun().replace(/ IST$/, ''), 'IST · every hour, 6 am to midnight'),
        tile('Sending mode', s.live ? 'LIVE' : 'Test mode', s.live ? 'emails go to the real people' : 'DRY RUN: copies come to you'), tile('Send window', s.send_window.split(' IST')[0], `IST${s.send_window.split(' IST')[1] || ''}`)),
      h('div', { class: 'grid cols-3', style: 'margin-top:16px' },
        h('div', { class: 'span-2' }, card('Cloud runs', 'Live from GitHub Actions', runsBody, S.cfg ? h('button', { class: 'btn sm primary', onclick: async () => { if (await confirmBox({ title: 'Run JobPilot now?', text: 'It fetches jobs and news, prepares drafts and sends only what you approved. About 2 minutes.', ok: 'Run now' })) runNow(); } }, icon('play'), 'Run now') : null)),
        card('Free plan usage', null, budgets())),
      h('div', { class: 'section-title' }, h('h2', { text: 'What each run did' }), h('span', { class: 'sub', text: 'Two lines per hourly run: checking, then preparing your top jobs' })),
      h('section', { class: 'card' }, cycles.length ? h('div', { class: 'table-wrap' }, h('table', { class: 't' },
        h('thead', null, h('tr', null, ['When (IST)', 'New jobs', 'News', 'Prepared', 'Duplicates cut', 'Replies', 'Follow-ups', 'Sent', 'Problems'].map((t, i) => h('th', { class: i && i < 8 ? 'num' : null, text: t })))),
        h('tbody', null, cycles.map((e) => { const x = e.data || {}, sn = cycleSent(x); return h('tr', null, h('td', { class: 'nowrap', text: when(e.at) }),
          [x.new_jobs, x.news, x.prepared, x.retired, x.replies, x.followups].map((v) => h('td', { class: 'num', text: v ? v : '–' })),
          h('td', { class: 'num', text: sn.live || sn.test ? [sn.live && `${sn.live}`, sn.test && `${sn.test} test`].filter(Boolean).join(' + ') : '–' }),
          problems(x.errors || [], sn.note)); })))) : empty('No runs logged yet')),
      h('div', { class: 'section-title' }, h('h2', { text: 'Rules JobPilot follows' })),
      h('section', { class: 'card' }, h('div', { class: 'card-b', style: 'padding-top:14px' }, h('dl', { class: 'kv' },
        h('dt', { text: 'Your OK' }), h('dd', { text: 'Every email waits for your Send. An OK lasts 24 hours, or until 3 hours into the next send window (so a weekend OK goes out on Monday).' }),
        h('dt', { text: 'One per person' }), h('dd', { text: `One email per person; no repeat within ${s.cooldown_days} days; at most ${s.max_jobs_per_company} job per company in the daily top ${s.top_n}.` }),
        h('dt', { text: 'Pace' }), h('dd', { text: `At most ${s.cloud_max_per_run} sends per hourly run and ${s.max_per_day} a day, ${s.send_window}.` }),
        h('dt', { text: 'Follow-ups' }), h('dd', { text: `Up to ${s.followups}, only if they have not replied, each needing your OK.` }),
        h('dt', { text: 'Pay target' }), h('dd', { text: `₹${s.min_fixed_lpa} LPA fixed or more; remote preferred.` }),
        h('dt', { text: 'Morning email' }), h('dd', { text: `A summary to your Gmail at ${s.digest_hour_ist}:00 IST${d.last_digest ? ` (last: ${d.last_digest})` : ''}.` })))));
  }

  function problems(errs, note) {
    if (!errs.length) return h('td', { class: 'faint', text: note || '–' });
    const first = errs[0].length > 110 ? errs[0].slice(0, 107) + '…' : errs[0];
    return h('td', { title: errs.join('\n') }, h('span', { class: 'pill warn', style: 'margin-right:6px' }, icon('alert'), plural(errs.length, 'problem')), first);
  }

  // ------------------------------------------------------------------ pages: settings
  function settings() {
    const d = S.data;
    const thSel = h('select', { class: 'select', 'aria-label': 'Theme', onchange: (ev) => { theme.set(ev.target.value); paint(); } },
      [['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => h('option', { value: v, selected: theme.get() === v, text: t })));
    const ctrl = d.control_issue;
    const liveBtn = d.settings.live
      ? h('button', { class: 'btn', onclick: async () => { if (await confirmBox({ title: 'Back to test mode?', text: 'Send will email copies to you again.', ok: 'Switch to test mode' })) command(ctrl, '/live off', { label: 'Test mode' }); } }, icon('ban'), 'Switch back to test mode')
      : h('button', { class: 'btn danger', onclick: async () => {
        if (await confirmBox({ title: 'Turn on live sending?', danger: true, type: 'SEND LIVE', ok: 'Turn on live sending',
          text: ['From then on, Send emails the real person (still one at a time, each with your OK).', 'JobPilot refuses unless you have done at least one test send. Type SEND LIVE to confirm.'] })) command(ctrl, '/live on', { label: 'Live sending' });
      } }, icon('zap'), 'Turn on live sending');
    return h('div', { class: 'grid cols-2' },
      card('Connection', 'This browser only', S.cfg ? h('div', { class: 'grid', style: 'gap:12px' },
        h('dl', { class: 'kv' }, h('dt', { text: 'Repository' }), h('dd', { text: S.cfg.repo }), h('dt', { text: 'Key' }), h('dd', { text: `•••• ${S.cfg.token.slice(-4)} (saved ${localStorage.getItem(KEY) ? 'on this device' : 'until you close the tab'})` })),
        h('div', { class: 'links' }, h('button', { class: 'btn', onclick: () => { clearCfg(); S.cfg = null; S.data = null; S.runs = null; paint(); } }, icon('logout'), 'Forget key on this device'),
          extLink(`https://github.com/${S.cfg.repo}/issues?q=is%3Aopen+label%3Adraft`, 'Phone cards on GitHub', 'btn'),
          ctrl ? extLink(`https://github.com/${S.cfg.repo}/issues/${ctrl}`, 'Control panel', 'btn') : null))
        : h('div', { class: 'grid', style: 'gap:10px' }, h('p', { class: 'muted', style: 'margin:0', text: LOCAL ? 'Preview on this computer: showing a local copy of your data. Buttons that change things need your GitHub key.' : 'Not connected.' }),
          h('button', { class: 'btn primary', onclick: () => { S.cfg = null; app.replaceChildren(connectScreen()); } }, icon('key'), 'Connect GitHub key'))),
      card('Look', null, h('div', { class: 'grid', style: 'gap:12px' }, h('label', { class: 'toggle', style: 'justify-content:space-between' }, 'Theme', thSel))),
      card('Sending', d.settings.live ? 'LIVE' : 'Test mode (DRY RUN)', h('div', { class: 'grid', style: 'gap:12px' },
        h('p', { class: 'muted', style: 'margin:0', text: d.settings.live ? 'Send emails the real person. You can switch back any time.' : 'Send emails a copy to you. When the copies look right, turn on live sending.' }),
        S.cfg && ctrl ? h('div', null, liveBtn) : h('p', { class: 'faint', style: 'margin:0', text: 'Connect your key to change this.' }))),
      card('Privacy', null, h('ul', { class: 'help', style: 'margin:0;padding-left:18px;display:grid;gap:6px' },
        h('li', { text: 'This page holds no data. It reads your private repository directly from your browser.' }),
        h('li', { text: 'Your key is stored only in this browser and sent only to api.github.com.' }),
        h('li', { text: 'Your prep books never leave your laptop; they are not in the repository.' }),
        h('li', { text: 'Every action here is a comment on your own private repository, the same as from your phone.' }))));
  }
  const app = document.getElementById('app');

  // ------------------------------------------------------------------ start
  paint();
  if (S.cfg || LOCAL) { S.lastPoll = Date.now(); loadData(true).then(() => { if (S.cfg) loadRuns(); }); }
})();
