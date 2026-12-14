// =====================================================================
//  יאגו — אפליקציית מעקב ייצור לוחות חשמל
//  ממשק משתמש: צוות המפעל + פורטל לקוח. עובד מול LocalAPI (הדגמה) או GasAPI (גיליון + דרייב).
// =====================================================================
(function () {
  'use strict';
  const C = window.YAGO_CONFIG;
  const API = window.GasAPI || window.LocalAPI;
  const app = document.getElementById('app');

  // ---------- קבועים ----------
  const STAGES = [
    { no: 1, name: 'אישור הזמנה', icon: '📝', roles: ['sales'] },
    { no: 2, name: 'תכנון', icon: '📐', roles: ['designer'] },
    { no: 3, name: 'שינויים', icon: '🔁', roles: ['designer', 'sales'] },
    { no: 4, name: 'רכש', icon: '🛒', roles: ['purchasing'] },
    { no: 5, name: 'תהליך ייצור', icon: '🔧', roles: ['production_manager', 'worker'] },
    { no: 6, name: 'בדיקות', icon: '🔍', roles: ['tester', 'production_manager'] },
    { no: 7, name: 'אריזת לוח', icon: '📦', roles: ['production_manager', 'worker'] },
    { no: 8, name: 'מוכן לשליחה', icon: '🚚', roles: ['production_manager', 'sales'] },
  ];
  const ROLES = { admin: 'מנהל מערכת', designer: 'מתכנן', sales: 'מנהל מכירות', production_manager: 'מנהל ייצור', purchasing: 'רכש', worker: 'עובד ייצור', tester: 'בודק' };
  const MANAGERS = ['admin', 'designer', 'sales', 'production_manager', 'purchasing'];
  const ST = { pending: ['ממתין', ''], in_progress: ['בתהליך', 'warn'], done: ['הושלם', 'ok'], skipped: ['לא נדרש', ''], blocked: ['עצור / חוסר', 'bad'] };
  const KIND = { shortage: ['חוסר', 'warn', '📦'], problem: ['בעיה', 'bad', '⚠️'], question: ['שאלה למתכנן', 'info', '❓'], change: ['שינוי', 'g', '🔁'] };
  const IST = { open: ['פתוח', 'bad'], waiting: ['ממתין לתשובה', 'warn'], answered: ['נענה', 'info'], closed: ['סגור', 'ok'] };
  const PRI = { low: 'נמוכה', normal: 'רגילה', high: 'גבוהה', critical: 'קריטית' };
  const RST = { open: ['פתוחה', 'bad'], fixed: ['תוקנה — ממתינה לאימות', 'warn'], verified: ['תוקנה ואומתה', 'ok'] };
  const SEV = { minor: 'קלה', normal: 'רגילה', major: 'מהותית' };
  const CONCL = { pass: ['תקין', 'ok'], pass_remarks: ['תקין עם הערות', 'warn'], fail: ['לא תקין', 'bad'] };
  const PST = { active: ['פעיל', 'g'], on_hold: ['מושהה', 'warn'], shipped: ['נשלח', 'ok'], archived: ['בארכיון', ''] };
  const FOLDERS = C.FOLDERS;
  const PLAN_TYPES = (window.YAGO_TEMPLATES && window.YAGO_TEMPLATES.PLAN_TYPES) || [];
  const PLAN_T = Object.fromEntries(PLAN_TYPES.map(([k, v]) => [k, v]));
  const PLS = { draft: ['טיוטה', ''], sent: ['ממתין לאישור לקוח', 'warn'], production: ['מאושר — לייצור', 'ok'], rejected: ['הוחזר עם הערות', 'bad'], superseded: ['הוחלף', ''] };
  const folderName = (code) => (FOLDERS.find((f) => f[0] === code) || [code, code])[1];

  // ---------- עזרים ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtD = (d) => (d ? new Date(d).toLocaleDateString('he-IL') : '—');
  const fmtDT = (d) => (d ? new Date(d).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) : '—');
  const fmtSize = (b) => (!b ? '' : b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
  const pill = (pair, extra) => `<span class="pill ${pair[1] || ''}">${esc(pair[0])}${extra || ''}</span>`;
  const nowISO = () => new Date().toISOString();
  const today = () => new Date().toISOString().slice(0, 10);
  const baseURL = () => (C.APP_URL || (location.origin + location.pathname)).replace(/#.*$/, '');
  const clientURL = (cat) => baseURL() + '#/c/' + encodeURIComponent(cat);
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const num = (v) => { const m = String(v ?? '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };

  const S = { me: null, profiles: [], cur: null, deferredInstall: null };
  const isMgr = () => !!S.me && MANAGERS.includes(S.me.role);
  const seeAll = () => !!S.me && ['admin', 'designer', 'sales'].includes(S.me.role);
  const pmName = (id) => ((S.profiles || []).find((u) => u.id === id) || {}).full_name || '';
  // הצגה מיידית מהמטמון המקומי + רענון ברקע (stale-while-revalidate)
  async function swr(key, fetcher, rerender) {
    const hit = API.peek ? API.peek(key) : null;
    if (!hit) return fetcher();
    const h0 = location.hash;
    fetcher().then((fresh) => {
      if (location.hash !== h0 || JSON.stringify(fresh) === JSON.stringify(hit)) return;
      const ae = document.activeElement;   // לא מרעננים באמצע הקלדה או כשחלון פתוח
      if (document.querySelector('#modal-root .modal-bg') || (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && ae.id !== 'q')) return;
      rerender(fresh);
    }).catch(() => {});
    return hit;
  }
  const isAdmin = () => S.me?.role === 'admin';
  const canStage = (no) => isAdmin() || (S.me && STAGES[no - 1].roles.includes(S.me.role)) || S.me?.role === 'production_manager';
  const canTest = () => ['admin', 'tester', 'production_manager', 'designer'].includes(S.me?.role);
  const pname = (id) => S.profiles.find((p) => p.id === id)?.full_name || id || '';

  function toast(msg, err) {
    const d = document.createElement('div'); d.textContent = msg; if (err) d.className = 'err';
    document.getElementById('toast').appendChild(d); setTimeout(() => d.remove(), err ? 5000 : 2600);
  }
  async function guarded(fn, okMsg) {
    try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { console.error(e); toast(e.message || 'שגיאה', true); throw e; }
  }

  function modal(html, onMount) {
    const root = document.getElementById('modal-root');
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal" role="dialog"><button class="x" data-x aria-label="סגור">×</button>${html}</div>`;
    root.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.hasAttribute('data-x')) close(); });
    const el = bg.querySelector('.modal');
    if (onMount) onMount(el, close);
    return { el, close };
  }
  function confirmBox(text) {
    return new Promise((res) => {
      modal(`<h2>אישור</h2><p>${esc(text)}</p><div class="row"><button class="btn p" data-y>כן</button><button class="btn" data-x>ביטול</button></div>`,
        (el, close) => { el.querySelector('[data-y]').onclick = () => { close(); res(true); }; el.querySelector('.btn[data-x]').onclick = () => { close(); res(false); }; });
    });
  }

  // לוח חתימה דיגיטלית
  function mountSig(canvas) {
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const fit = () => { const w = canvas.offsetWidth || 500, h = canvas.offsetHeight || 180; canvas.width = w * ratio; canvas.height = h * ratio; canvas.getContext('2d').scale(ratio, ratio); };
    fit();
    const pad = new window.SignaturePad(canvas, { penColor: '#1b2a6b', minWidth: 0.8, maxWidth: 2.6 });
    return { pad, get: () => (pad.isEmpty() ? null : pad.toDataURL('image/png')), clear: () => pad.clear() };
  }
  function sigModal(title, defaultName) {
    return new Promise((res) => {
      modal(`<h2>${esc(title)}</h2>
        <label class="f"><span>שם החותם <b class="req">*</b></span><input type="text" id="sg-name" value="${esc(defaultName || '')}"></label>
        <p class="sm mut">חתמו באצבע או בעכבר בתוך המסגרת</p>
        <canvas class="sigpad" id="sg-c"></canvas>
        <div class="row" style="margin-top:10px"><button class="btn p" id="sg-ok">אישור חתימה</button><button class="btn" id="sg-clr">נקה</button><span class="sp"></span><button class="btn" data-x>ביטול</button></div>`,
      (el, close) => {
        const sig = mountSig(el.querySelector('#sg-c'));
        el.querySelector('#sg-clr').onclick = () => sig.clear();
        el.querySelector('#sg-ok').onclick = () => {
          const name = el.querySelector('#sg-name').value.trim(); const img = sig.get();
          if (!name || !img) return toast('נדרש שם וחתימה', true);
          close(); res({ name, img });
        };
        el.querySelector('.btn[data-x]').addEventListener('click', () => res(null));
      });
    });
  }

  // ---------- תצוגת טופס (קריאה בלבד) — משותף לצוות וללקוח ----------
  function renderFormRO(fields, data) {
    data = data || {};
    return (fields || []).map((f) => {
      const v = data[f.key];
      if (f.type === 'section') return `<h3 class="fsec">${esc(f.label)}</h3>`;
      if (f.type === 'signature') return '';
      if (f.type === 'table') {
        const t = Array.isArray(v) ? v : [];
        return `<div class="ftbl"><div class="sm mut">${esc(f.label)}</div><div class="scroll-x"><table class="t"><tr><th></th>${f.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>
          ${f.rows.map((r, ri) => `<tr><th>${esc(r)}</th>${f.cols.map((c, ci) => `<td>${esc((t[ri] || [])[ci] || '')}</td>`).join('')}</tr>`).join('')}</table></div></div>`;
      }
      if (f.type === 'radio' || f.type === 'multi') {
        const sel = Array.isArray(v) ? v : (v ? [v] : []);
        return `<div class="frow2"><span class="lbl">${esc(f.label)}</span><span class="opts-ro">${(f.options || []).map((o) => `<span class="opt ${sel.includes(o) ? 'on' : ''}">${sel.includes(o) ? '☑' : '☐'} ${esc(o)}</span>`).join('')}</span></div>`;
      }
      const shown = f.type === 'checkbox' ? (v ? '☑ כן' : '☐') : (v === undefined || v === null || v === '' ? '—' : f.type === 'date' ? fmtD(v) : String(v));
      return `<div class="frow2"><span class="lbl">${esc(f.label)}</span><span class="val">${esc(shown)}</span></div>`;
    }).join('');
  }
  function openFile(url, f) {
    if (/^image\//.test(f.mime || '') || f.thumb) {
      modal(`<h3>${esc(f.note || f.display_name)}</h3><img src="${esc(url)}" style="width:100%;border-radius:8px"><div class="row" style="margin-top:8px"><a class="btn s" href="${esc(url)}" download="${esc(f.display_name)}">הורדה</a></div>`);
    } else {
      const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = f.display_name; document.body.appendChild(a); a.click(); a.remove();
    }
  }
  function qrSVG(text, cell = 4) {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
  }

  // ---------- מעטפת ונווט ----------
  function shell(active, client) {
    const top = document.getElementById('topbar'), bn = document.getElementById('bottomnav');
    if (!S.me || client) { top.hidden = true; bn.hidden = true; return; }
    top.hidden = false; bn.hidden = false;
    const links = [['#/', 'לוח בקרה', '🏭', 'dash'], ['#/tasks', 'המשימות שלי', '✅', 'tasks']];
    if (seeAll() || S.me.role === 'production_manager') links.splice(1, 0, ['#/board', 'סקירת צוותים', '📊', 'board']);
    if (isMgr()) links.push(['#/new', 'פרויקט חדש', '➕', 'new']);
    if (isAdmin() || S.me.role === 'designer') links.push(['#/admin', 'ניהול', '⚙️', 'admin']);
    document.getElementById('nav').innerHTML = links.map(([h, t, , k]) => `<a href="${h}" class="${k === active ? 'on' : ''}">${t}</a>`).join('');
    bn.innerHTML = links.map(([h, t, i, k]) => `<a href="${h}" class="${k === active ? 'on' : ''}"><b>${i}</b>${t}</a>`).join('');
    const brand = document.querySelector('#topbar .brand'); if (brand && !brand.dataset.lg) { brand.dataset.lg = 1; brand.innerHTML = `<img src="icons/logo-mark.png" alt="YAGO" class="tlogo"><span class="brand-t">מעקב ייצור<small>לוחות חשמל</small></span>`; }
    document.getElementById('me').innerHTML = `<span class="nm">${esc(S.me.full_name)}</span><span class="role">${esc(ROLES[S.me.role] || '')}</span><button id="logout">יציאה</button>`;
    document.getElementById('logout').onclick = async () => { await API.signOut(); S.me = null; location.hash = '#/login'; };
  }

  // ---------- נתב ----------
  const routes = [
    [/^#\/c\/report$/, clientReport],
    [/^#\/c(?:\/([^/]+))?$/, clientRoute],
    [/^#\/login$/, viewLogin],
    [/^#\/start$/, viewStart],
    [/^#\/install$/, viewInstall],
    [/^#\/?$/, staff(viewDashboard)],
    [/^#\/tasks$/, staff(viewTasks)],
    [/^#\/new$/, staff((...a) => viewNew(...a))],
    [/^#\/p\/([^/]+)(?:\/(\w+))?$/, staff((...a) => viewProject(...a))],
    [/^#\/report\/([^/]+)(?:\/([^/]+))?$/, staff((...a) => viewReport(...a))],
    [/^#\/qr\/([^/]+)$/, staff((...a) => viewQR(...a))],
    [/^#\/form\/([^/]+)\/([^/]+)$/, staff((...a) => viewFormPrint(...a))],
    [/^#\/admin(?:\/(\w+))?$/, staff((...a) => viewAdmin(...a))],
    [/^#\/board$/, staff(() => viewBoard())],
  ];
  function go(h) { if (location.hash === h) route(); else location.hash = h; }
  function staff(fn) {
    return async (...a) => {
      if (!S.me) { location.hash = savedClients().length ? '#/c' : '#/start'; return; }
      return fn(...a);
    };
  }
  async function route() {
    const h = location.hash || '#/';
    window.scrollTo(0, 0);
    for (const [re, fn] of routes) {
      const m = h.match(re);
      if (m) {
        try { await fn(...m.slice(1).map((x) => (x ? decodeURIComponent(x) : x))); }
        catch (e) { console.error(e); app.innerHTML = `<div class="card empty">שגיאה: ${esc(e.message)}<br><a href="#/">חזרה</a></div>`; }
        return;
      }
    }
    location.hash = '#/';
  }

  // =================================================================
  //  כניסה
  // =================================================================
  // ---------- רקע ומבנה למסכי כניסה ----------
  const LOGO = () => `<img class="lg" src="${esc(C.COMPANY.logo || 'icons/logo.png')}" alt="YAGO — ${esc(C.COMPANY.name)}" width="320" height="135">`;
  const ENERGY_BG = `<div class="auth-bg" aria-hidden="true"><svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="eg" x1="0" x2="1"><stop offset="0" stop-color="#44c01f" stop-opacity="0"/><stop offset=".5" stop-color="#44c01f"/><stop offset="1" stop-color="#0f4c3a" stop-opacity="0"/></linearGradient></defs>
      <path class="ln l1" d="M-20 60 H40 V260 H70 V420"/><path class="ln l2" d="M420 120 H360 V330 H335 V520"/>
      <path class="ln l3" d="M-20 640 H55 V760 H140 V820"/><path class="ln l4" d="M420 600 H350 V700 H300 V820"/>
      <circle class="nd" cx="40" cy="260" r="4"/><circle class="nd" cx="360" cy="330" r="4"/><circle class="nd" cx="55" cy="760" r="4"/><circle class="nd" cx="350" cy="700" r="4"/>
    </svg></div>`;
  function authPage(inner, cls) {
    return `${ENERGY_BG}<div class="auth2 ${cls || ''}"><div class="hero2">${LOGO()}</div>${inner}
      <div class="foot2">${esc(C.COMPANY.name)} · ${esc(C.COMPANY.license_note)}</div></div>`;
  }
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inAppBrowser = () => /FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\//i.test(navigator.userAgent);
  function lastPhone() { try { return localStorage.getItem('yago_last_phone') || ''; } catch (e) { return ''; } }
  function rememberPhone(p) { try { localStorage.setItem('yago_last_phone', p); } catch (e) { /* */ } }
  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  function busy(btn, on, label) { btn.disabled = on; btn.classList.toggle('loading', on); if (label) btn.querySelector('span').textContent = label; }

  function viewStart() {
    shell();
    app.innerHTML = authPage(`
      <h1 class="t2">מעקב ייצור לוחות חשמל</h1>
      <p class="s2">מהזמנה ועד משלוח — כל שלב, כל בדיקה, בזמן אמת</p>
      <a class="choice" href="#/c"><span class="ic">📦</span><span><b>אני לקוח</b><small>מעקב אחר הלוח שלי ודוח הבדיקה</small></span><span class="arr">‹</span></a>
      <a class="choice" href="#/login"><span class="ic dark">🏭</span><span><b>צוות יאגו</b><small>כניסה לעובדים ומנהלים</small></span><span class="arr">‹</span></a>
      <div id="inst"></div>`);
    installCard(app.querySelector('#inst'));
  }

  function viewLogin() {
    if (S.me) { location.hash = '#/'; return; }
    shell();
    if (API.mode === 'demo') {
      const users = API.demoUsers();
      app.innerHTML = authPage(`<div class="card2"><h2>כניסת צוות <span class="pill warn">הדגמה</span></h2>
        <p class="sm mut">בחרו משתמש כדי לראות את האפליקציה לפי תפקיד</p>
        ${users.map((u) => `<button class="btn" style="width:100%;justify-content:space-between;margin-bottom:8px" data-u="${u.id}"><span>${esc(u.full_name)}</span><span class="pill g">${ROLES[u.role]}</span></button>`).join('')}
        <p class="sm mut">לקוח לדוגמה: <b class="mono">050-1234567</b> · קוד <b class="mono">1143</b> — <a href="#/c">כניסת לקוח</a></p></div>`);
      app.querySelectorAll('[data-u]').forEach((b) => (b.onclick = async () => { S.me = await API.signIn(b.dataset.u); S.profiles = await API.listProfiles(); location.hash = '#/'; }));
      return;
    }
    app.innerHTML = authPage(`<form class="card2" id="lf" autocomplete="on">
        <h2>ברוכים הבאים 👋</h2><p class="sm mut">כניסה לצוות יאגו עם הטלפון והקוד האישי שלך</p>
        <label class="fld"><span class="fi">📱</span><input type="tel" name="phone" inputmode="tel" autocomplete="username" placeholder="מספר טלפון" value="${esc(lastPhone())}" required></label>
        <label class="fld"><span class="fi">🔑</span><input type="password" name="code" inputmode="numeric" autocomplete="current-password" maxlength="10" placeholder="קוד אישי" required class="codein">
          <button type="button" class="eye" aria-label="הצגת הקוד">👁️</button></label>
        <button class="btn p big go"><span>כניסה</span></button>
        <p class="xs mut" style="margin:12px 0 0;text-align:center">🔒 החיבור מוצפן · ההתחברות תקפה ${'14'} יום · אין לך קוד? פנה למנהל</p>
      </form>
      <a class="back2" href="#/start">→ חזרה</a>`);
    wireAuthForm('#lf', async (f, btn) => {
      S.me = await API.signIn(f.phone, f.code); rememberPhone(f.phone); S.profiles = await API.listProfiles();
      location.hash = '#/';
    });
  }
  function wireAuthForm(sel, onSubmit) {
    const form = app.querySelector(sel);
    const eye = form.querySelector('.eye');
    if (eye) eye.onclick = () => { const i = form.querySelector('.codein'); i.type = i.type === 'password' ? 'text' : 'password'; };
    const first = [...form.querySelectorAll('input')].find((i) => !i.value); if (first && window.innerWidth > 700) first.focus();
    form.onsubmit = async (e) => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(form)); const btn = form.querySelector('.go');
      busy(btn, true, 'מתחבר…');
      try { await onSubmit(f, btn); }
      catch (err) { toast(err.message, true); shake(form); busy(btn, false, 'כניסה'); }
    };
  }

  // ---------- התקנת האפליקציה בטלפון ----------
  function installCard(box, compact) {
    if (!box || isStandalone()) return;
    const label = isIOS() ? '📲 התקנת האפליקציה באייפון' : '📲 התקנת האפליקציה בטלפון';
    box.innerHTML = `<button class="install ${compact ? 'sm' : ''}" type="button"><span class="ii">⬇</span><span><b>${label}</b><small>אייקון במסך הבית · פתיחה במסך מלא</small></span></button>`;
    box.querySelector('button').onclick = () => doInstall();
  }
  async function doInstall() {
    if (S.deferredInstall) { S.deferredInstall.prompt(); const r = await S.deferredInstall.userChoice.catch(() => ({})); S.deferredInstall = null; if (r && r.outcome === 'accepted') toast('האפליקציה הותקנה ✓'); return; }
    const share = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0a84ff" stroke-width="2"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
    if (inAppBrowser()) {
      modal(`<h2>📲 התקנת האפליקציה</h2><p>פתחתם את הקישור מתוך אפליקציה אחרת (וואטסאפ / פייסבוק). כדי להתקין:</p>
        <ol class="steps"><li>לחצו על <b>⋮</b> או <b>⋯</b> למעלה</li><li>בחרו <b>"פתח בדפדפן"</b> (${isIOS() ? 'Safari' : 'Chrome'})</li><li>לחצו שוב על "התקנת האפליקציה"</li></ol>`);
    } else if (isIOS()) {
      modal(`<h2>📲 התקנה באייפון — 3 צעדים</h2>
        <ol class="steps"><li>לחצו על כפתור <b>השיתוף</b> ${share} בתחתית ספארי</li><li>גללו ובחרו <b>"הוסף למסך הבית"</b> ➕</li><li>לחצו <b>"הוסף"</b> בפינה — והאייקון של יאגו יופיע במסך הבית</li></ol>
        <p class="xs mut">ההתקנה אפשרית רק מספארי. בכרום באייפון: ⋯ ← "הוסף למסך הבית".</p>`);
    } else {
      modal(`<h2>📲 התקנה בטלפון</h2>
        <ol class="steps"><li>פתחו את תפריט הדפדפן <b>⋮</b> (למעלה)</li><li>בחרו <b>"התקנת אפליקציה"</b> או <b>"הוספה למסך הבית"</b></li><li>אשרו — האייקון של יאגו יופיע במסך הבית</li></ol>
        <p class="xs mut">במחשב (Chrome / Edge): אייקון ⊕ בשורת הכתובת ← "התקנה".</p>`);
    }
  }
  function viewInstall() {
    shell(null, !S.me);
    const url = baseURL();
    app.innerHTML = authPage(`<div class="card2" style="text-align:center"><h2>📲 הורדת האפליקציה</h2>
      <p class="sm mut">סרקו את הקוד במצלמת הטלפון, או שלחו את הקישור לעובדים וללקוחות</p>
      <div class="qrbig">${qrSVG(url, 6)}</div><div class="xs mono" style="word-break:break-all;margin:6px 0">${esc(url)}</div>
      <div class="row" style="justify-content:center;margin:10px 0"><button class="btn p" id="shr">📤 שיתוף הקישור</button>
        <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('אפליקציית יאגו — מעקב ייצור לוחות: ' + url)}">💬 וואטסאפ</a></div>
      <div id="inst"></div>
      <div class="grid g2" style="text-align:right;margin-top:12px"><div><b>אייפון</b><ol class="steps sm"><li>פותחים בספארי</li><li>שיתוף ⬆︎ ← "הוסף למסך הבית"</li></ol></div>
        <div><b>אנדרואיד</b><ol class="steps sm"><li>פותחים בכרום</li><li>⋮ ← "התקנת אפליקציה"</li></ol></div></div></div>
      <a class="back2" href="${S.me ? '#/' : '#/start'}">→ חזרה</a>`);
    installCard(app.querySelector('#inst'));
    app.querySelector('#shr').onclick = async () => {
      try { if (navigator.share) await navigator.share({ title: 'יאגו — מעקב ייצור לוחות', url }); else { await navigator.clipboard.writeText(url); toast('הקישור הועתק'); } } catch (e) { /* בוטל */ }
    };
  }

  // =================================================================
  //  לוח בקרה
  // =================================================================
  function pipe(stages) {
    return `<div class="pipe">${stages.map((s) => `<i class="${s.status}" title="${esc(STAGES[s.stage_no - 1].name)}: ${esc(ST[s.status][0])}"></i>`).join('')}</div>`;
  }
  function projCard(p) {
    const cur = p.stages.find((s) => s.stage_no === p.current_stage) || {};
    const late = p.due_date && p.status === 'active' && p.due_date < today();
    return `<a class="card pcard" href="#/p/${p.id}">
      <div class="row"><span class="cat">${esc(p.catalog)}</span>${pill(PST[p.status])}${late ? pill(['באיחור', 'bad']) : ''}<span class="sp"></span>
        ${p.open_issues ? `<span class="pill warn">${p.open_issues} חוסרים/בעיות</span>` : ''}${p.open_remarks ? `<span class="pill bad">${p.open_remarks} הערות בדיקה</span>` : ''}</div>
      <h3 style="margin:8px 0 2px">${esc(p.name)}</h3>
      <div class="sm mut">${esc(p.client_company || p.client_name || '')}${p.due_date ? ' · אספקה: ' + fmtD(p.due_date) : ''}${isMgr() ? ` · 👷 ${p.pm_id ? esc(pmName(p.pm_id)) : '<span style="color:var(--warn)">ללא מנהל ייצור</span>'}` : ''}</div>
      ${pipe(p.stages)}
      <div class="sm"><b>${STAGES[p.current_stage - 1]?.icon} ${esc(STAGES[p.current_stage - 1]?.name)}</b> — ${pill(ST[cur.status || 'pending'])}
        ${p.work_total ? `<span class="mut"> · משימות ${p.work_done}/${p.work_total}</span>` : ''}</div>
    </a>`;
  }

  async function viewDashboard(fresh) {
    shell('dash');
    const prevF = S.dashF;
    if (!fresh && !(API.peek && API.peek('listProjects'))) app.innerHTML = '<div class="loading">טוען פרויקטים…</div>';
    const list = fresh || await swr('listProjects', () => API.listProjects(), (f) => viewDashboard(f));
    const active = list.filter((p) => p.status === 'active');
    const kpi = (n, t, cls, f) => `<a class="kpi ${cls || ''}" href="#" data-f="${f || ''}" style="text-decoration:none;color:inherit"><b>${n}</b><span>${t}</span></a>`;
    const inStage = (no) => active.filter((p) => p.current_stage === no).length;
    let F = prevF || { q: '', stage: '', status: 'active', pm: '' }; S.dashF = F;
    const pms = (S.profiles || []).filter((u) => u.role === 'production_manager');
    app.innerHTML = `
      <div class="row"><h1>${seeAll() ? 'כל הפרויקטים' : S.me.role === 'production_manager' ? 'הפרויקטים שלי ושל הצוות' : 'הפרויקטים שלי'}</h1><span class="sp"></span>
        ${isMgr() ? '<a class="btn p" href="#/new">➕ פרויקט חדש</a>' : ''}<button class="btn" id="rf">⟳</button></div>
      <div class="grid g4" style="margin-bottom:14px">
        ${kpi(active.length, 'פרויקטים פעילים', '', 'all')}
        ${kpi(inStage(5), 'בייצור', '', 's5')}
        ${kpi(inStage(6), 'בבדיקות', '', 's6')}
        ${kpi(inStage(8) + inStage(7), 'באריזה / מוכנים', 'ok', 's78')}
        ${kpi(list.reduce((a, p) => a + p.open_issues, 0), 'חוסרים ובעיות פתוחים', 'warn', 'iss')}
        ${kpi(active.filter((p) => p.stages.some((s) => s.status === 'blocked')).length, 'פרויקטים עצורים', 'bad', 'blk')}
      </div>
      <div class="searchbar">
        <input type="text" id="q" placeholder="חיפוש לפי קיטלוג, שם, לקוח…">
        <select id="fs"><option value="">כל השלבים</option>${STAGES.map((s) => `<option value="${s.no}">${s.icon} ${s.name}</option>`).join('')}</select>
        ${seeAll() && pms.length ? `<select id="fpm"><option value="">כל מנהלי הייצור</option>${pms.map((u) => `<option value="${u.id}">${esc(u.full_name)}</option>`).join('')}<option value="-">ללא מנהל ייצור</option></select>` : ''}
        <select id="fst"><option value="active">פעילים</option><option value="">הכל</option><option value="on_hold">מושהים</option><option value="shipped">נשלחו</option><option value="archived">ארכיון</option></select>
      </div>
      <div id="plist" class="grid g2"></div><div id="inst" style="margin-top:12px"></div>`;
    installCard(app.querySelector('#inst'), true);
    const draw = (extra) => {
      const q = F.q.toLowerCase();
      const rows = list.filter((p) => (!F.status || p.status === F.status) && (!F.stage || p.current_stage == F.stage)
        && (!F.pm || (F.pm === '-' ? !p.pm_id : p.pm_id === F.pm))
        && (!q || [p.catalog, p.name, p.client_name, p.client_company, p.site, p.order_no].join(' ').toLowerCase().includes(q))
        && (!extra || extra(p)));
      app.querySelector('#plist').innerHTML = rows.length ? rows.map(projCard).join('') : '<div class="card empty">אין פרויקטים להצגה</div>';
    };
    app.querySelector('#q').oninput = (e) => { F.q = e.target.value; draw(); };
    app.querySelector('#fs').onchange = (e) => { F.stage = e.target.value; draw(); };
    app.querySelector('#fst').onchange = (e) => { F.status = e.target.value; draw(); };
    const fpm = app.querySelector('#fpm'); if (fpm) { fpm.value = F.pm; fpm.onchange = (e) => { F.pm = e.target.value; draw(); }; }
    app.querySelector('#q').value = F.q; app.querySelector('#fs').value = F.stage; app.querySelector('#fst').value = F.status;
    app.querySelector('#rf').onclick = () => { S.dashF = null; route(); };
    app.querySelectorAll('.kpi').forEach((k) => (k.onclick = (e) => {
      e.preventDefault(); const f = k.dataset.f; F.status = 'active'; app.querySelector('#fst').value = 'active';
      const m = { all: null, s5: (p) => p.current_stage === 5, s6: (p) => p.current_stage === 6, s78: (p) => p.current_stage >= 7, iss: (p) => p.open_issues > 0, blk: (p) => p.stages.some((s) => s.status === 'blocked') };
      draw(m[f]);
    }));
    draw();
    // טעינה מוקדמת ברקע של הפרויקטים הפעילים האחרונים — פתיחתם תהיה מיידית
    if (API.peek && !S.prefetching) {
      S.prefetching = true;
      setTimeout(async () => {
        try { await API.listFormTemplates(); } catch (e) { /* */ }
        const top = active.slice().sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || ''))).slice(0, 6);
        for (const p of top) { if (API.peek('getProject:' + p.id)) continue; try { await API.getProject(p.id); } catch (e) { break; } }
        S.prefetching = false;
      }, 1200);
    }
  }

  // =================================================================
  //  המשימות שלי
  // =================================================================
  async function viewTasks() {
    shell('tasks');
    app.innerHTML = '<div class="loading">טוען…</div>';
    const list = (await API.listProjects()).filter((p) => p.status === 'active');
    const role = S.me.role;
    const stageTasks = [];
    list.forEach((p) => p.stages.forEach((s) => {
      const mine = s.assigned_to === S.me.id;
      const roleMatch = STAGES[s.stage_no - 1].roles.includes(role) && s.stage_no === p.current_stage;
      if ((mine || roleMatch) && !['done', 'skipped'].includes(s.status)) stageTasks.push({ p, s });
    }));
    const issueTasks = [];
    list.forEach((p) => (p.issues_min || []).forEach((i) => {
      if (i.assigned_to === S.me.id || (role === 'designer' && i.kind === 'question' && i.status !== 'answered') || (role === 'purchasing' && i.kind === 'shortage'))
        issueTasks.push({ p, i });
    }));
    const remarkTasks = list.filter((p) => p.open_remarks > 0 && ['worker', 'production_manager', 'tester', 'admin'].includes(role));
    app.innerHTML = `<h1>המשימות שלי</h1>
      <div class="card"><h2>שלבים לביצוע (${stageTasks.length})</h2>
        ${stageTasks.length ? stageTasks.map(({ p, s }) => `<a class="frow" style="text-decoration:none;color:inherit" href="#/p/${p.id}/stages">
          <span class="pcard"><span class="cat">${esc(p.catalog)}</span></span><span class="nm"><b>${STAGES[s.stage_no - 1].icon} ${STAGES[s.stage_no - 1].name}</b> · ${esc(p.name)}</span>${pill(ST[s.status])}
          ${s.planned_date ? `<span class="sm mut">יעד: ${fmtD(s.planned_date)}</span>` : ''}</a>`).join('') : '<div class="empty">אין שלבים פתוחים עבורך</div>'}</div>
      <div class="card"><h2>חוסרים, בעיות ושאלות (${issueTasks.length})</h2>
        ${issueTasks.length ? issueTasks.map(({ p, i }) => `<a class="frow" style="text-decoration:none;color:inherit" href="#/p/${p.id}/issues">
          <span>${KIND[i.kind][2]}</span><span class="nm"><b>${esc(i.title)}</b><br><span class="sm mut">${esc(p.catalog)} · ${esc(p.name)}</span></span>${pill(IST[i.status])}</a>`).join('') : '<div class="empty">אין פריטים פתוחים</div>'}</div>
      ${remarkTasks.length ? `<div class="card"><h2>הערות בדיקה לתיקון</h2>${remarkTasks.map((p) => `<a class="frow" style="text-decoration:none;color:inherit" href="#/p/${p.id}/remarks">
          <span class="nm"><b>${esc(p.catalog)}</b> · ${esc(p.name)}</span><span class="pill bad">${p.open_remarks} פתוחות</span></a>`).join('')}</div>` : ''}`;
  }

  // =================================================================
  //  פורטל לקוח
  // =================================================================
  function savedClients() { try { return JSON.parse(localStorage.getItem('yago_client') || '[]'); } catch (e) { return S._clients || []; } }
  function saveClients(arr) { S._clients = arr; try { localStorage.setItem('yago_client', JSON.stringify(arr)); } catch (e) { /* */ } }

  async function clientRoute(catalog) {
    shell(null, true);
    const saved = savedClients();
    const match = catalog ? saved.find((c) => c.catalog === catalog) : (saved.length === 1 ? saved[0] : null);
    if (match) return clientPortal(match);
    if (!catalog && saved.length > 1) {
      app.innerHTML = `<div class="auth"><div class="hero"><div class="logo">YG</div><h1>הלוחות שלי</h1></div>
        ${saved.map((c) => `<a class="card pcard" href="#/c/${encodeURIComponent(c.catalog)}"><span class="cat">${esc(c.catalog)}</span><h3 style="margin:6px 0 0">${esc(c.name || '')}</h3></a>`).join('')}
        <a class="btn big" href="#/c/new">➕ הוספת לוח נוסף</a></div>`;
      return;
    }
    clientLogin(catalog === 'new' ? null : catalog);
  }

  function clientLogin(catalog) {
    app.innerHTML = authPage(`<form class="card2" id="cf">
        <h2>מעקב אחר הלוח שלכם</h2>
        <p class="sm mut">${catalog ? `לוח מספר <b class="mono">${esc(catalog)}</b> — ` : ''}הזינו את מספר הטלפון שמסרתם ליאגו ואת 4 הספרות של מספר הלוח</p>
        <label class="fld"><span class="fi">📱</span><input type="tel" name="phone" inputmode="tel" autocomplete="tel" placeholder="מספר טלפון" required value="${esc(lastPhone())}"></label>
        <label class="fld"><span class="fi">#</span><input type="text" name="code" inputmode="numeric" maxlength="4" pattern="\\d{4}" required placeholder="4 ספרות הלוח" class="codein" autocomplete="one-time-code"></label>
        <div class="hint2"><span class="tag">YG-202612<b>1143</b></span> ← הקוד הוא <b>1143</b> · מופיע במדבקת ה-QR שעל הלוח</div>
        <button class="btn a big go"><span>כניסה למעקב</span></button>
      </form>
      <div id="inst"></div>
      <a class="back2" href="#/start">→ חזרה</a>`);
    installCard(app.querySelector('#inst'), true);
    wireAuthForm('#cf', async (f, btn) => {
      const data = await API.clientLogin(f.phone, f.code, catalog || null);
      if (!data) throw new Error('לא נמצא לוח עם הפרטים האלה. בדקו את מספר הטלפון והקוד.');
      rememberPhone(f.phone);
      const cred = { phone: f.phone, code: f.code, catalog: data.project.catalog, name: data.project.name };
      saveClients(savedClients().filter((c) => c.catalog !== cred.catalog).concat(cred));
      go('#/c/' + encodeURIComponent(cred.catalog));
    });
  }

  const greetWord = () => { const h = new Date().getHours(); return h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב'; };
  // כרטיס איש קשר: התקשרות + וואטסאפ
  function contactCard(c, p, who) {
    if (!c || !c.phone) return '';
    const digits = String(c.phone).replace(/\D/g, ''); const intl = digits.startsWith('0') ? '972' + digits.slice(1) : digits;
    const msg = `שלום ${c.name.split(' ')[0]}, ${who ? 'כאן ' + who + '. ' : ''}אני פונה לגבי הלוח ${p.name} (${p.catalog}).`;
    const pretty = digits.length === 10 ? digits.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3') : digits.replace(/(\d{2})(\d{7})/, '$1-$2');
    return `<div class="card contact"><div class="row"><div class="av">👷</div><div style="flex:1;min-width:0"><div class="xs mut">${esc(c.role)}</div><b style="font-size:17px">${esc(c.name)}</b>
        <div class="sm mono" style="direction:ltr;text-align:right">${esc(pretty)}</div></div></div>
      <div class="row" style="margin-top:10px"><a class="btn p" href="tel:${esc(digits)}" style="flex:1">📞 התקשרות</a>
        <a class="btn wa" href="https://wa.me/${esc(intl)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" style="flex:1">💬 וואטסאפ</a></div></div>`;
  }
  async function clientPortal(cred) {
    app.innerHTML = '<div class="loading">טוען את פרטי הלוח…</div>';
    let d;
    try { d = await API.clientLogin(cred.phone, cred.code, cred.catalog); } catch (e) { app.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
    if (!d) { saveClients(savedClients().filter((c) => c.catalog !== cred.catalog)); return clientLogin(cred.catalog); }
    S.client = { cred, data: d };
    const p = d.project, stages = d.stages;
    const doneN = stages.filter((s) => ['done', 'skipped'].includes(s.status)).length;
    const pct = Math.round((doneN / 8) * 100);
    const signed = (k) => d.signatures.find((s) => s.kind === k);
    const t = d.test;
    const openR = d.remarks.filter((r) => r.status === 'open').length;
    app.innerHTML = `
      <div class="client-head">
        <div class="row"><span class="cat">${esc(p.catalog)}</span><span class="sp"></span><button class="btn s" id="cl-out" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.4)">יציאה</button></div>
        ${d.greet_name ? `<div class="greet">${greetWord()} ${esc(String(d.greet_name).split(/[ —–-]/)[0])} 👋</div><div class="sm" style="opacity:.8">שמחים לעדכן אותך במצב הלוח שלך</div>` : ''}
        <h1 style="margin:10px 0 2px">${esc(p.name)}</h1>
        <div class="sm" style="opacity:.85">${esc(p.client_company || '')}${p.site ? ' · ' + esc(p.site) : ''}</div>
        <div class="row" style="margin-top:12px;align-items:flex-end"><div><div class="bigpct">${pct}%</div><div class="sm">הושלמו ${doneN} מתוך 8 שלבים</div></div><span class="sp"></span>
          ${p.due_date ? `<div class="sm" style="text-align:left">מועד אספקה משוער<br><b style="font-size:17px">${fmtD(p.due_date)}</b></div>` : ''}</div>
        <div class="progress"><i style="width:${pct}%"></i></div>
      </div>
      ${p.client_message ? `<div class="card" style="border-right:4px solid var(--acc)"><b>הודעה מיאגו:</b> ${esc(p.client_message)}</div>` : ''}
      ${contactCard(d.contact, p, d.greet_name)}
      <div id="inst"></div>
      <div class="card"><h2>שלבי הייצור</h2><div class="timeline">
        ${stages.map((s) => { const st = STAGES[s.stage_no - 1]; return `<div class="tl ${s.status}"><div class="dot">${s.status === 'done' ? '✓' : s.stage_no}</div><div class="body">
          <div class="row"><b>${st.icon} ${st.name}</b>${pill(ST[s.status])}</div>
          <div class="sm mut">${s.completed_at ? 'הושלם ' + fmtD(s.completed_at) : s.started_at ? 'התחיל ' + fmtD(s.started_at) : s.planned_date ? 'מתוכנן ' + fmtD(s.planned_date) : ''}</div>
          ${s.work_total && s.status === 'in_progress' ? `<div class="sm">בוצעו ${s.work_done} מתוך ${s.work_total} משימות עבודה</div><div class="mini"><i style="width:${Math.round(s.work_done / s.work_total * 100)}%"></i></div>` : ''}
          ${s.client_note ? `<div class="sm">${esc(s.client_note)}</div>` : ''}</div></div>`; }).join('')}
      </div></div>
      ${(d.plans || []).length ? `<div class="card"><h2>📐 תוכניות ${(d.plans || []).some((x) => x.status === 'sent') ? '<span class="pill warn">ממתינות לאישורכם</span>' : ''}</h2>
        ${d.plans.filter((x) => x.status !== 'superseded').sort((a, b) => (a.status === 'sent' ? -1 : 0) - (b.status === 'sent' ? -1 : 0)).map((x) => `<div class="plan ${x.status}">
          <div class="row"><b>${esc(PLAN_T[x.plan_type] || x.plan_type)}</b><span class="pill">מהדורה ${esc(x.rev)}</span>${pill(PLS[x.status])}<span class="sp"></span><button class="btn s" data-pf="${esc(x.file_id)}" data-pn="${esc(x.display_name)}">📄 פתיחה</button></div>
          ${x.note ? `<div class="sm">${esc(x.note)}</div>` : ''}
          ${x.status === 'production' ? `<div class="xs mut">אושר ע"י ${esc(x.approved_by || '')} · ${fmtD(x.approved_at)}</div>` : ''}
          ${x.status === 'rejected' ? `<div class="sm" style="color:var(--bad)">ההערות שלכם: ${esc(x.client_note || '')} — יאגו מעדכנים מהדורה חדשה</div>` : ''}
          ${x.status === 'sent' ? `<div class="row" style="margin-top:8px"><button class="btn a s" data-pa="${esc(x.id)}">✓ אישור בחתימה</button><button class="btn s" data-pr="${esc(x.id)}">↩ הערות / החזרה</button></div>` : ''}
        </div>`).join('')}</div>` : ''}
      ${(d.forms || []).length ? `<div class="card"><h2>📋 טפסים לאישור</h2>${d.forms.map((f) => `<div class="frow"><span class="nm"><b>${esc(f.template_name)}</b><br><span class="xs mut">${fmtD(f.created_at)} · ${esc(f.signer_name || '')}</span></span>
          ${f.client_signer ? `<span class="pill ok">✓ אושר ע"י ${esc(f.client_signer)}</span>` : '<span class="pill warn">ממתין לאישורכם</span>'}<button class="btn s ${f.client_signer ? '' : 'a'}" data-fv="${esc(f.id)}">${f.client_signer ? 'צפייה' : 'צפייה ואישור'}</button></div>`).join('')}</div>` : ''}
      ${d.changes.length ? `<div class="card"><h2>🔁 שינויים בפרויקט</h2>${d.changes.map((c) => `<div class="frow"><span class="nm"><b>${esc(c.title)}</b><br><span class="sm">${esc(c.description || '')}</span></span>${pill(IST[c.status])}<span class="xs mut">${fmtD(c.created_at)}</span></div>`).join('')}</div>` : ''}
      <div class="card"><h2>🔍 דוח בדיקת הלוח</h2>
        ${t ? `<div class="row"><span>תוצאה:</span>${pill(CONCL[t.conclusion] || ['—', ''])}<span class="sm mut">נבדק ב-${fmtD(t.test_date)} ע"י ${esc(t.tester_name || '')}</span></div>
          ${t.summary ? `<p>${esc(t.summary)}</p>` : ''}
          <div class="row" style="margin-top:8px"><a class="btn p" href="#/c/report">📄 צפייה בדוח המלא</a>
          ${t.client_signature ? `<span class="pill ok">✓ אישור קבלת הדוח נחתם ע"י ${esc(t.client_signer)}</span>` : `<button class="btn a" data-sign="test">✍️ חתימה על קבלת דוח הבדיקה</button>`}</div>`
        : '<div class="empty">הדוח יופיע כאן בסיום בדיקות הלוח</div>'}
      </div>
      <div class="card"><h2>📝 הערות ותיקונים ${d.remarks.length ? `<span class="pill ${openR ? 'bad' : 'ok'}">${openR ? openR + ' פתוחות' : 'הכל תוקן'}</span>` : ''}</h2>
        ${d.remarks.length ? d.remarks.map((r) => `<div class="frow"><span class="nm">${r.item_ref ? `<span class="mono xs mut">${esc(r.item_ref)}</span> ` : ''}${esc(r.description)}
          ${r.fix_note ? `<br><span class="sm" style="color:var(--ok)">✓ ${esc(r.fix_note)}</span>` : ''}</span>${pill(RST[r.status])}</div>`).join('') : '<div class="empty">אין הערות</div>'}
      </div>
      <div class="card"><h2>📁 מסמכים</h2>
        ${d.files.length ? d.files.map((f) => `<div class="frow">${f.thumb ? `<img class="th" src="${esc(f.thumb)}" alt="">` : '<span>📄</span>'}<span class="nm">${esc(f.note || f.display_name)}<br><span class="xs mut">${esc(folderName(f.folder))} · ${fmtD(f.created_at)}</span></span><button class="btn s" data-cf="${esc(f.id)}">פתיחה</button></div>`).join('') : '<div class="empty">אין מסמכים משותפים עדיין</div>'}
      </div>
      <div class="card"><h2>✍️ אישורים וחתימות</h2>
        <div class="frow"><span class="nm"><b>אישור הזמנה ותוכניות</b></span>${signed('order') ? `<span class="pill ok">נחתם ע"י ${esc(signed('order').signer_name)} · ${fmtD(signed('order').signed_at)}</span>` : '<button class="btn s a" data-sign="order">חתימה</button>'}</div>
        <div class="frow"><span class="nm"><b>קבלת הלוח (אספקה)</b></span>${signed('delivery') ? `<span class="pill ok">נחתם ע"י ${esc(signed('delivery').signer_name)} · ${fmtD(signed('delivery').signed_at)}</span>` : (p.current_stage >= 8 || p.status === 'shipped' ? '<button class="btn s a" data-sign="delivery">חתימה</button>' : '<span class="sm mut">זמין כשהלוח מוכן לשליחה</span>')}</div>
      </div>
      <p class="sm mut" style="text-align:center">${esc(C.COMPANY.name)} · ח.פ ${esc(C.COMPANY.hp)}${C.COMPANY.phone ? ' · ' + esc(C.COMPANY.phone) : ''}</p>`;
    app.querySelectorAll('[data-pf]').forEach((b) => (b.onclick = async () => {
      b.disabled = true; try { const u = await API.clientFileUrl(cred, b.dataset.pf); openFile(u, { display_name: b.dataset.pn, mime: 'application/pdf' }); } catch (e) { toast(e.message, true); } finally { b.disabled = false; }
    }));
    app.querySelectorAll('[data-pa]').forEach((b) => (b.onclick = async () => {
      const pl = d.plans.find((x) => x.id === b.dataset.pa);
      const r = await sigModal(`אישור ${PLAN_T[pl.plan_type]} — מהדורה ${pl.rev}`, p.client_name); if (!r) return;
      await guarded(() => API.clientPlanDecision(cred, pl.id, 'approve', r.name, r.img, ''), 'התוכנית אושרה ✓ ועוברת לייצור'); clientPortal(cred);
    }));
    app.querySelectorAll('[data-pr]').forEach((b) => (b.onclick = () => {
      const pl = d.plans.find((x) => x.id === b.dataset.pr);
      modal(`<h2>↩ הערות ל${esc(PLAN_T[pl.plan_type])} — מהדורה ${esc(pl.rev)}</h2><label class="f"><span>שם</span><input type="text" id="rn" value="${esc(p.client_name || '')}"></label>
        <label class="f"><span>מה צריך לתקן?</span><textarea id="rt" rows="5" placeholder="פרטו את השינויים הנדרשים"></textarea></label><button class="btn p" id="rok">שליחה ליאגו</button>`, (el, close) => {
        el.querySelector('#rok').onclick = async () => {
          const note = el.querySelector('#rt').value.trim(); if (!note) return toast('נא לפרט את ההערות', true);
          await guarded(() => API.clientPlanDecision(cred, pl.id, 'reject', el.querySelector('#rn').value.trim(), '', note), 'ההערות נשלחו למתכנן'); close(); clientPortal(cred);
        };
      });
    }));
    app.querySelectorAll('[data-fv]').forEach((b) => (b.onclick = () => {
      const f = d.forms.find((x) => x.id === b.dataset.fv);
      modal(`<h2>${esc(f.template_name)}</h2><div class="formro">${renderFormRO(f.fields, f.data)}</div>
        <div class="hr"></div>${f.client_signer ? `<p class="pill ok">✓ אושר ע"י ${esc(f.client_signer)} · ${fmtD(f.client_signed_at)}</p>` : '<button class="btn a big" id="fs">✍️ אני מאשר/ת את הנתונים — חתימה</button>'}`, (el, close) => {
        const fs = el.querySelector('#fs');
        if (fs) fs.onclick = async () => { const r = await sigModal('אישור ' + f.template_name, p.client_name); if (!r) return; await guarded(() => API.clientSignForm(cred, f.id, r.name, r.img), 'הטופס אושר ✓'); close(); clientPortal(cred); };
      });
    }));
    app.querySelectorAll('[data-cf]').forEach((b) => (b.onclick = async () => {
      const f = d.files.find((x) => x.id === b.dataset.cf); b.disabled = true;
      try { const u = f.url || await API.clientFileUrl(cred, f.id); openFile(u, f); } catch (e) { toast(e.message, true); } finally { b.disabled = false; }
    }));
    app.querySelector('#cl-out').onclick = () => { saveClients(savedClients().filter((c) => c.catalog !== cred.catalog)); location.hash = '#/c'; };
    app.querySelectorAll('[data-sign]').forEach((b) => (b.onclick = async () => {
      const kind = b.dataset.sign;
      const titles = { order: 'אישור הזמנה ותוכניות', test: 'אישור קבלת דוח בדיקה', delivery: 'אישור קבלת הלוח' };
      const r = await sigModal(titles[kind], p.client_name);
      if (!r) return;
      await guarded(() => API.clientSign(cred, kind, r.name, r.img), 'החתימה נשמרה. תודה!');
      clientPortal(cred);
    }));
    installCard(app.querySelector('#inst'), true);
  }

  async function clientReport() {
    shell(null, true);
    if (!S.client) { const s = savedClients(); if (!s.length) { location.hash = '#/c'; return; } const d = await API.clientLogin(s[0].phone, s[0].code, s[0].catalog); if (!d) { location.hash = '#/c'; return; } S.client = { cred: s[0], data: d }; }
    const d = S.client.data;
    if (!d.test) { location.hash = '#/c/' + d.project.catalog; return; }
    app.innerHTML = `<div class="row noprint" style="margin-bottom:10px"><a class="btn" href="#/c/${encodeURIComponent(d.project.catalog)}">→ חזרה</a><span class="sp"></span><button class="btn p" data-print>🖨️ הדפסה / שמירה כ-PDF</button></div>${reportHTML(d.project, d.test, d.remarks)}`;
  }

  // ---- המשך: מסכי פרויקט, בדיקה, דוחות, ניהול (חלק 2) ----
  window.__Y = { seeAll, pmName, swr, C, API, S, app, STAGES, ROLES, MANAGERS, ST, KIND, IST, PRI, RST, SEV, CONCL, PST, FOLDERS, folderName, esc, fmtD, fmtDT, fmtSize, pill, nowISO, today, baseURL, clientURL, debounce, num, isMgr, isAdmin, canStage, canTest, pname, toast, guarded, modal, confirmBox, mountSig, sigModal, qrSVG, openFile, shell, route, go, pipe, installCard, isStandalone, renderFormRO, PLAN_TYPES, PLAN_T, PLS };
  let viewProject, viewNew, viewReport, viewQR, viewAdmin, reportHTML, viewFormPrint, viewBoard;
  window.__Y.register = (o) => ({ viewProject, viewNew, viewReport, viewQR, viewAdmin, reportHTML, viewFormPrint, viewBoard } = o);

  // ---------- אתחול ----------
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.deferredInstall = e; });
  window.addEventListener('appinstalled', () => { S.deferredInstall = null; toast('האפליקציה הותקנה ✓'); });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-print]')) window.print(); });
  // מניעת הטמעה באתר זר (Clickjacking)
  if (window.top !== window.self && !/claude|claudeusercontent|localhost/.test(location.hostname)) { try { window.top.location = window.location; } catch (e) { document.body.innerHTML = ''; } }
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me && /^#\/($|p\/)/.test(location.hash || '#/')) route(); });

  window.__Y.boot = async function boot() {
    if (API.mode === 'demo') document.getElementById('demo-banner').hidden = false;
    try { await API.init(); S.me = await API.session(); if (S.me && !S.me.active) S.me = null; if (S.me) S.profiles = (API.bootProfiles && API.bootProfiles()) || await API.listProfiles(); }
    catch (e) { console.error(e); toast('אין חיבור לשרת', true); }
    const sp = document.getElementById('splash'); if (sp) { sp.classList.add('out'); setTimeout(() => sp.remove(), 350); }
    if (!location.hash) location.hash = S.me ? '#/' : (savedClients().length ? '#/c' : '#/start');
    else route();
    if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) navigator.serviceWorker.register('sw.js').catch(() => {});
  };
})();
