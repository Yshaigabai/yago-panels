// =====================================================================
//  מצב הדגמה — שכבת נתונים מקומית (localStorage + IndexedDB לקבצים)
//  ממשק זהה ל-api-supabase.js, כך שכל המסכים עובדים בשני המצבים.
// =====================================================================
(function () {
  const KEY = 'yago_panels_demo_v1';
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now());
  const now = () => new Date().toISOString();
  const daysAgo = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const dateIn = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
  const normPhone = (p) => { let s = String(p || '').replace(/\D/g, ''); if (s.startsWith('972')) s = '0' + s.slice(3); return s; };
  const MANAGERS = ['admin', 'designer', 'sales', 'production_manager', 'purchasing'];

  // ---------- אחסון ----------
  let mem = null;
  function load() {
    if (mem) return mem;
    try { const s = localStorage.getItem(KEY); if (s) mem = JSON.parse(s); } catch (e) { /* אין גישה לאחסון */ }
    if (!mem || !mem.work || !mem.clients || !mem.plans) { mem = seed(); save(); }   // גרסה קודמת ללא משימות עבודה → נתוני הדגמה חדשים
    return mem;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* זיכרון בלבד */ } }

  // קבצים ב-IndexedDB (ובזיכרון כגיבוי)
  const blobMem = {};
  function idb() {
    return new Promise((res) => {
      try {
        const r = indexedDB.open('yago_panels_files', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('f');
        r.onsuccess = () => res(r.result); r.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  async function putBlob(k, blob) {
    blobMem[k] = blob; const db = await idb(); if (!db) return;
    await new Promise((r) => { const t = db.transaction('f', 'readwrite'); t.objectStore('f').put(blob, k); t.oncomplete = r; t.onerror = r; });
  }
  async function getBlob(k) {
    if (blobMem[k]) return blobMem[k]; const db = await idb(); if (!db) return null;
    return new Promise((r) => { const q = db.transaction('f').objectStore('f').get(k); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); });
  }

  // חתימה מדומה לנתוני ההדגמה
  function fakeSig(name) {
    try {
      const c = document.createElement('canvas'); c.width = 360; c.height = 120;
      const g = c.getContext('2d'); g.strokeStyle = '#1b2a6b'; g.lineWidth = 2.4; g.beginPath();
      let x = 30, y = 70; g.moveTo(x, y);
      for (let i = 0; i < 28; i++) { x += 10; y = 70 + Math.sin(i * 1.3) * (14 + (i % 5) * 4); g.quadraticCurveTo(x - 5, y - 18, x, y); }
      g.stroke(); g.font = 'italic 15px sans-serif'; g.fillStyle = '#1b2a6b'; g.fillText(name, 40, 108);
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  }

  // ---------- נתוני הדגמה ----------
  function seed() {
    const T = window.YAGO_TEMPLATES;
    const users = [
      ['u_admin', 'ישי גבאי', 'admin'], ['u_design', 'רוני — מתכנן', 'designer'], ['u_sales', 'מיכל — מכירות', 'sales'],
      ['u_prod', 'אבי — מנהל ייצור', 'production_manager'], ['u_buy', 'דנה — רכש', 'purchasing'],
      ['u_worker', 'יוסי — עובד ייצור', 'worker'], ['u_tester', 'משה — בודק', 'tester'],
    ].map(([id, full_name, role], i) => ({ id, full_name, role, active: true, phone: '05000000' + String(10 + i), code: String(1000 + i), created_at: daysAgo(90) }));
    users.forEach((u) => { if (['worker', 'tester'].includes(u.role)) u.manager_id = 'u_prod'; });
    users.push({ id: 'u_new', full_name: 'עובד לא פעיל', role: 'worker', active: false, phone: '0500000099', code: '9999', created_at: daysAgo(1) });

    const formTemplates = T.FORM_TEMPLATES.map((f) => ({ id: uid(), active: true, ...JSON.parse(JSON.stringify(f)) }));
    const testTpl = { id: uid(), active: true, ...JSON.parse(JSON.stringify(T.TEST_TEMPLATE)) };
    const t303 = { id: uid(), active: true, ...JSON.parse(JSON.stringify(T.TEST_TEMPLATES[0])) };

    const db = { seq: 1145, admin_code: '1234', clients: [], plans: [], users, projects: [], members: [], stages: [], work: [], issues: [], messages: [], files: [], forms: [], formTemplates, testTemplates: [t303, testTpl], tests: [], remarks: [], signatures: [], log: [] };

    const mk = (o, doneUpTo, curStatus, members) => {
      const p = { id: uid(), status: 'active', standard: 'IEC 61439-1/2', created_by: 'u_sales', created_at: daysAgo(40), updated_at: now(), notes: '', client_message: '', ...o };
      db.projects.push(p);
      for (let n = 1; n <= 8; n++) {
        const st = { id: uid(), project_id: p.id, stage_no: n, status: 'pending', assigned_to: null, planned_date: null, started_at: null, completed_at: null, note: '', client_note: '', updated_at: now() };
        if (n < doneUpTo) { st.status = (n === 3 && o._skip3) ? 'skipped' : 'done'; st.started_at = daysAgo(40 - n * 4); st.completed_at = daysAgo(38 - n * 4); }
        if (n === doneUpTo) { st.status = curStatus; st.started_at = daysAgo(2); }
        db.stages.push(st);
      }
      delete p._skip3; p.current_stage = doneUpTo;
      T.WORK_TEMPLATE.forEach(([sn, text], i) => {
        const done = sn < doneUpTo || (sn === doneUpTo && i % 3 === 0);
        db.work.push({ id: uid(), project_id: p.id, stage_no: sn, ord: i + 1, text, done, done_by: done ? 'יוסי — עובד ייצור' : '', done_at: done ? daysAgo(Math.max(1, 30 - sn * 3)) : '', note: '' });
      });
      members.forEach((u) => db.members.push({ project_id: p.id, user_id: u }));
      return p;
    };

    const p1 = mk({ pm_id: 'u_prod', catalog: 'YG-2026121143', name: 'לוח חלוקה ראשי 1600A — מפעל מזון', client_name: 'דני כהן', client_company: 'מפעל מזון דרום בע"מ',
      client_phone: '0501234567', site: 'אזור תעשייה נתיבות', panel_type: 'לוח חלוקה ראשי LV', rated_current: 1600, icw_ka: 50, ip_rating: 'IP54',
      enclosure: 'Rittal VX25 — 5 שדות', order_no: 'PO-88412', due_date: dateIn(5), client_message: 'הלוח עבר בדיקה והוא באריזה. משלוח צפוי השבוע.', _skip3: true }, 7, 'in_progress', ['u_worker', 'u_tester']);
    const p2 = mk({ pm_id: 'u_prod', catalog: 'YG-2026121144', name: 'לוח בקרה משאבות — מכון שאיבה', client_name: 'אורית לוי', client_company: 'תאגיד מים אזורי',
      client_phone: '0527654321', site: 'שדרות', panel_type: 'לוח בקרה ופיקוד', rated_current: 250, icw_ka: 25, ip_rating: 'IP55',
      enclosure: 'Rittal AX', order_no: 'PO-90133', due_date: dateIn(21) }, 4, 'blocked', ['u_worker']);
    const p3 = mk({ catalog: 'YG-2026121145', name: 'לוח קבלים APFC 600kVAR', client_name: 'אלון מזרחי', client_company: 'אנרגיה סולארית בע"מ',
      client_phone: '0549998877', site: 'אשלים', panel_type: 'לוח קבלים APFC', rated_current: 1000, icw_ka: 50, ip_rating: 'IP31',
      enclosure: 'Rittal VX25 — 3 שדות', order_no: 'PO-91020', due_date: dateIn(35) }, 2, 'in_progress', []);

    db.work.find((w) => w.project_id === p2.id && w.stage_no === 4 && !w.done).note = 'מפסק ראשי בהזמנה — צפי 10 ימים';
    db.stages.find((s) => s.project_id === p1.id && s.stage_no === 6).client_note = 'בדיקה שגרתית לפי IEC 61439 הושלמה בהצלחה.';
    db.stages.find((s) => s.project_id === p2.id && s.stage_no === 4).note = 'ממתינים למפסק ראשי Eaton NZM 250A';

    // חוסר בפרויקט 2 + שאלה למתכנן שנענתה
    const i1 = { id: uid(), project_id: p2.id, stage_no: 4, kind: 'shortage', title: 'חסר מפסק ראשי NZMN2-A250', description: 'הספק מעדכן אספקה בעוד 10 ימים. לבדוק חלופה ABB XT3.', priority: 'high', status: 'open', client_visible: false, created_by: 'u_buy', assigned_to: 'u_design', created_at: daysAgo(3) };
    const i2 = { id: uid(), project_id: p2.id, stage_no: 5, kind: 'question', title: 'חתך כבל פיקוד למצופים?', description: 'בתוכנית לא מצוין חתך לחיווט המצופים. 0.75 או 1.5?', priority: 'normal', status: 'answered', client_visible: false, created_by: 'u_worker', assigned_to: 'u_design', created_at: daysAgo(2) };
    const i3 = { id: uid(), project_id: p3.id, stage_no: 3, kind: 'change', title: 'הוספת דרגה 13 — 25kVAR', description: 'לבקשת הלקוח נוספת דרגת קבלים. השפעה על לו"ז: +4 ימים.', priority: 'normal', status: 'open', client_visible: true, created_by: 'u_design', assigned_to: 'u_sales', created_at: daysAgo(1) };
    db.issues.push(i1, i2, i3);
    db.messages.push({ id: uid(), issue_id: i2.id, author: 'u_design', author_name: 'רוני — מתכנן', body: '1.5 ממ"ר, כבל מסוכך. עדכנתי את התוכנית במהדורה B.', created_at: daysAgo(1) });
    db.messages.push({ id: uid(), issue_id: i1.id, author: 'u_design', author_name: 'רוני — מתכנן', body: 'בודק חלופה, אעדכן עד מחר.', created_at: daysAgo(2) });

    // בדיקה שהושלמה לפרויקט 1 עם 2 הערות
    const results = {};
    testTpl.items.forEach((it) => {
      results[it.id] = it.type === 'value'
        ? { result: 'pass', value: { D1: '0.03', I1: '2.5', I2: '>2000', I3: '>2000', J3: '28' }[it.id] || '' }
        : { result: it.id === 'J4' ? 'na' : 'pass' };
    });
    results.A3 = { result: 'fail', note: 'חסר שילוט ל-3 מעגלים בשדה 4' };
    results.F1 = { result: 'fail', note: 'חסר סימון מומנט על 2 ברגים בפס N' };
    const t1 = { id: uid(), project_id: p1.id, template_id: testTpl.id, template_snapshot: testTpl.items, results, status: 'completed', conclusion: 'pass_remarks',
      summary: 'הלוח עומד בדרישות הבדיקה השגרתית. נמצאו 2 הערות קלות לתיקון לפני משלוח.', tester_id: 'u_tester', tester_name: 'משה — בודק', tester_signature: fakeSig('משה'),
      test_date: daysAgo(3).slice(0, 10), completed_at: daysAgo(3), created_at: daysAgo(4) };
    db.tests.push(t1);
    db.remarks.push({ id: uid(), project_id: p1.id, test_id: t1.id, item_ref: 'A3', description: 'חסר שילוט ל-3 מעגלים בשדה 4', severity: 'minor', status: 'verified', fix_note: 'שלטים הודפסו והותקנו', fixed_by: 'יוסי — עובד ייצור', fixed_at: daysAgo(2), verified_by: 'משה — בודק', verified_at: daysAgo(2), created_at: daysAgo(3) });
    db.remarks.push({ id: uid(), project_id: p1.id, test_id: t1.id, item_ref: 'F1', description: 'חסר סימון מומנט על 2 ברגים בפס N', severity: 'normal', status: 'open', created_at: daysAgo(3) });

    // תוכניות לדוגמה
    const addPlan = (p, type, rev, status, extra) => db.plans.push({ id: uid(), project_id: p.id, plan_type: type, rev, file_id: '', display_name: `${p.catalog}_${type}_${rev}.pdf`, status,
      note: '', uploaded_by: 'רוני — מתכנן', created_at: daysAgo(10), ...extra });
    addPlan(p1, 'production', 'B', 'production', { approved_by: 'דני כהן (לקוח)', approved_at: daysAgo(20) });
    addPlan(p1, 'terminals', 'A', 'production', { approved_by: 'דני כהן (לקוח)', approved_at: daysAgo(20) });
    addPlan(p1, 'wiring', 'A', 'production', { approved_by: 'אבי — מנהל ייצור (אישור פנימי)', approved_at: daysAgo(19), internal_approval: true });
    addPlan(p3, 'production', 'A', 'sent', { sent_at: daysAgo(1), note: 'חד-קווית + חזיתות, 13 דרגות' });
    addPlan(p3, 'terminals', 'A', 'draft', {});
    [p1, p2, p3].forEach((p) => db.clients.push({ id: uid(), client_name: p.client_name, phone: p.client_phone, digits: p.catalog.slice(-4), catalog: p.catalog, project_name: p.name, active: true, created_at: p.created_at }));
    db.log.push({ id: 1, project_id: p1.id, user_name: 'משה — בודק', action: 'בדיקה הושלמה', details: 'תקין עם הערות', created_at: daysAgo(3) });
    db.log.push({ id: 2, project_id: p2.id, user_name: 'דנה — רכש', action: 'דיווח חוסר', details: 'חסר מפסק ראשי NZMN2-A250', created_at: daysAgo(3) });
    return db;
  }

  // ---------- עזר ----------
  let me = null;
  try { const s = sessionStorage.getItem('yago_demo_me'); if (s) me = s; } catch (e) { /* */ }
  const user = () => load().users.find((u) => u.id === me) || null;
  const isMgr = () => { const u = user(); return !!u && MANAGERS.includes(u.role); };
  const seeAll = () => { const u = user(); return !!u && ['admin', 'designer', 'sales'].includes(u.role); };
  const canAccess = (pid) => {
    if (seeAll()) return true; const u = user(); const p = load().projects.find((x) => x.id === pid);
    if (u && u.role === 'production_manager' && p && (!p.pm_id || p.pm_id === me)) return true;
    return load().members.some((m) => m.project_id === pid && m.user_id === me);
  };
  const teamCheck = (pid, ids) => {
    const u = user(); if (!u || u.role !== 'production_manager') return; const db = load();
    const cur = db.members.filter((m) => m.project_id === pid).map((m) => m.user_id);
    (ids || []).forEach((id) => { if (id === me || cur.includes(id)) return; const w = db.users.find((x) => x.id === id); if (!w || w.manager_id !== me) throw new Error('אפשר לשבץ רק עובדים מהצוות שלך'); });
  };
  const guard = (pid) => { if (!canAccess(pid)) throw new Error('אין הרשאה לפרויקט'); };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function syncStage(pid) {
    const db = load(); const open = db.stages.filter((s) => s.project_id === pid && !['done', 'skipped'].includes(s.status)).map((s) => s.stage_no);
    const p = db.projects.find((x) => x.id === pid); p.current_stage = open.length ? Math.min(...open) : 8; p.updated_at = now();
    const w = db.work.filter((x) => x.project_id === pid); p.progress = w.length ? Math.round(w.filter((x) => x.done).length / w.length * 100) : 0;
  }
  function log(pid, action, details) {
    const db = load(); const u = user();
    db.log.push({ id: Date.now() + Math.random(), project_id: pid, user_id: me, user_name: u ? u.full_name : '', action, details: details || '', created_at: now() });
  }

  const API = {
    mode: 'demo',
    async init() { load(); },
    async session() { return user() ? clone(user()) : null; },
    demoUsers() { return clone(load().users.filter((u) => u.active)); },
    async signIn(id) {
      const u = load().users.find((x) => x.id === id || x.email === id);
      if (!u) throw new Error('משתמש לא נמצא'); if (!u.active) throw new Error('inactive');
      me = u.id; try { sessionStorage.setItem('yago_demo_me', me); } catch (e) { /* */ } return clone(u);
    },
    async signUp({ email, full_name, phone }) {
      load().users.push({ id: uid(), email, full_name, phone, role: 'worker', active: false, created_at: now() }); save();
    },
    async signOut() { me = null; try { sessionStorage.removeItem('yago_demo_me'); } catch (e) { /* */ } },
    async listProfiles() { return clone(load().users); },
    async updateProfile(id, patch) { Object.assign(load().users.find((u) => u.id === id), patch); save(); },

    async listProjects() {
      const db = load();
      return clone(db.projects.filter((p) => canAccess(p.id)).map((p) => ({
        ...p,
        stages: db.stages.filter((s) => s.project_id === p.id).sort((a, b) => a.stage_no - b.stage_no),
        open_issues: db.issues.filter((i) => i.project_id === p.id && i.status !== 'closed').length,
        issues_min: db.issues.filter((i) => i.project_id === p.id && i.status !== 'closed').map(({ id, kind, status, title, assigned_to, stage_no }) => ({ id, kind, status, title, assigned_to, stage_no })),
        open_remarks: db.remarks.filter((r) => r.project_id === p.id && r.status === 'open').length,
        member_ids: db.members.filter((m) => m.project_id === p.id).map((m) => m.user_id),
        work_total: db.work.filter((w) => w.project_id === p.id).length,
        work_done: db.work.filter((w) => w.project_id === p.id && w.done).length,
      })).sort((a, b) => b.catalog.localeCompare(a.catalog)));
    },
    async getProject(id) {
      guard(id); const db = load(); const by = (arr) => arr.filter((x) => x.project_id === id);
      const issues = by(db.issues).map((i) => ({ ...i, messages: db.messages.filter((m) => m.issue_id === i.id).sort((a, b) => a.created_at.localeCompare(b.created_at)) }));
      return clone({
        project: db.projects.find((p) => p.id === id),
        stages: by(db.stages).sort((a, b) => a.stage_no - b.stage_no),
        work: by(db.work).sort((a, b) => (a.stage_no - b.stage_no) || (a.ord - b.ord)),
        members: db.members.filter((m) => m.project_id === id).map((m) => m.user_id),
        issues: issues.sort((a, b) => b.created_at.localeCompare(a.created_at)),
        files: by(db.files).sort((a, b) => b.created_at.localeCompare(a.created_at)),
        forms: by(db.forms).sort((a, b) => b.created_at.localeCompare(a.created_at)),
        tests: by(db.tests).sort((a, b) => b.created_at.localeCompare(a.created_at)),
        remarks: by(db.remarks).sort((a, b) => a.created_at.localeCompare(b.created_at)),
        signatures: by(db.signatures),
        plans: by(db.plans).sort((a, b) => b.created_at.localeCompare(a.created_at)),
        log: by(db.log).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 200),
      });
    },
    async createProject(data, memberIds) {
      if (!isMgr()) throw new Error('אין הרשאה'); const db = load();
      data = { ...data }; if (user().role === 'production_manager') { data.pm_id = me; teamCheck(null, memberIds); } else if (!seeAll()) delete data.pm_id;
      db.seq += 1; const d = new Date();
      const catalog = 'YG-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(db.seq % 10000).padStart(4, '0');
      const p = { id: uid(), catalog, status: 'active', current_stage: 1, created_by: me, created_at: now(), updated_at: now(), ...data, client_phone: normPhone(data.client_phone) };
      db.projects.push(p);
      for (let n = 1; n <= 8; n++) db.stages.push({ id: uid(), project_id: p.id, stage_no: n, status: 'pending', note: '', client_note: '', updated_at: now() });
      window.YAGO_TEMPLATES.WORK_TEMPLATE.forEach(([sn, text], i) => db.work.push({ id: uid(), project_id: p.id, stage_no: sn, ord: i + 1, text, done: false, done_by: '', done_at: '', note: '' }));
      (memberIds || []).forEach((u) => db.members.push({ project_id: p.id, user_id: u }));
      if (p.client_phone) db.clients.push({ id: uid(), client_name: p.client_name || p.client_company || '', phone: p.client_phone, digits: catalog.slice(-4), catalog, project_name: p.name, active: true, created_at: now() });
      log(p.id, 'פרויקט נפתח', catalog); save(); return clone(p);
    },
    async updateProject(id, patch) {
      guard(id); if ('pm_id' in patch && !seeAll()) delete patch.pm_id; if (patch.client_phone !== undefined) patch.client_phone = normPhone(patch.client_phone);
      Object.assign(load().projects.find((p) => p.id === id), patch, { updated_at: now() }); log(id, 'עדכון פרטי פרויקט'); save();
    },
    async deleteProject(id) {
      if (user()?.role !== 'admin') throw new Error('אין הרשאה'); const db = load();
      ['stages', 'work', 'plans', 'members', 'issues', 'files', 'forms', 'tests', 'remarks', 'signatures', 'log'].forEach((k) => { db[k] = db[k].filter((x) => x.project_id !== id); });
      db.projects = db.projects.filter((p) => p.id !== id); save();
    },
    async setMembers(pid, ids) {
      if (!isMgr()) throw new Error('אין הרשאה'); guard(pid); teamCheck(pid, ids); const db = load();
      db.members = db.members.filter((m) => m.project_id !== pid).concat(ids.map((u) => ({ project_id: pid, user_id: u }))); log(pid, 'עדכון צוות'); save();
    },
    async updateStage(pid, no, patch, logText) {
      guard(pid); const s = load().stages.find((x) => x.project_id === pid && x.stage_no === no);
      Object.assign(s, patch, { updated_by: me, updated_at: now() }); syncStage(pid); if (logText) log(pid, logText); save();
    },

    config() { return { fm_id: 'u_admin' }; },
    async setWorkItem(id, patch) {
      const w = load().work.find((x) => x.id === id); guard(w.project_id); const u = user();
      if ('note' in patch) w.note = patch.note;
      if ('done' in patch) { w.done = !!patch.done; w.done_by = patch.done ? u.full_name : ''; w.done_at = patch.done ? now() : ''; log(w.project_id, (patch.done ? 'סימן בוצע: ' : 'ביטל סימון: ') + w.text); }
      if ('text' in patch && isMgr()) w.text = patch.text;
      const stg = load().stages.find((x) => x.project_id === w.project_id && x.stage_no === w.stage_no);
      if (patch.done && stg && stg.status === 'pending') Object.assign(stg, { status: 'in_progress', started_at: now(), updated_by: me, updated_at: now() });
      syncStage(w.project_id); save(); return clone({ ...w, stage: stg || null });
    },
    async addWorkItem(pid, stageNo, text) {
      guard(pid); const db = load(); const max = db.work.filter((w) => w.project_id === pid).reduce((m, w) => Math.max(m, w.ord || 0), 0);
      const w = { id: uid(), project_id: pid, stage_no: +stageNo, ord: max + 1, text, done: false, done_by: '', done_at: '', note: '' };
      db.work.push(w); log(pid, 'משימה נוספה', text); syncStage(pid); save(); return clone(w);
    },
    async deleteWorkItem(id) { if (!isMgr()) throw new Error('אין הרשאה'); const db = load(); const w = db.work.find((x) => x.id === id); db.work = db.work.filter((x) => x.id !== id); syncStage(w.project_id); save(); },
    async createIssue(d) { guard(d.project_id); const i = { id: uid(), status: 'open', created_by: me, created_at: now(), ...d }; load().issues.push(i); log(d.project_id, 'נפתח: ' + d.title); save(); return clone(i); },
    async updateIssue(id, patch) {
      const i = load().issues.find((x) => x.id === id); guard(i.project_id);
      if (patch.status === 'closed') patch.closed_at = now(); Object.assign(i, patch); save();
    },
    async addIssueMessage(issueId, body) {
      const db = load(); const i = db.issues.find((x) => x.id === issueId); guard(i.project_id);
      db.messages.push({ id: uid(), issue_id: issueId, author: me, author_name: user().full_name, body, created_at: now() }); save();
    },

    async uploadFile(project, folder, file0, clientVisible, extra) {
      guard(project.id); const id = uid(); extra = extra || {};
      const prep = window.YMedia ? await window.YMedia.prepare(file0) : { blob: file0, thumb: '' }; const file = prep.blob;
      const safe = file.name.replace(/[^\w.\-]+/g, '_');
      const path = `${project.catalog}/${folder}/${Date.now()}_${safe}`;
      await putBlob(path, file);
      const row = { id, project_id: project.id, folder, display_name: file.name, storage_path: path, mime: file.type, size_bytes: file.size, client_visible: !!clientVisible && (isMgr() || folder === '06_tests'), uploaded_by: user().full_name, created_at: now(),
        thumb: prep.thumb, stage_no: extra.stage_no || '', item_id: extra.item_id || '', note: extra.note || '' };
      load().files.push(row); log(project.id, /^image\//.test(file.type) ? 'העלה תמונה' : 'הועלה קובץ', file.name + (extra.note ? ' — ' + extra.note : '')); save(); return clone(row);
    },
    async fileBlob(row) { return getBlob(row.storage_path); },
    async fileUrl(row) { const b = await getBlob(row.storage_path); return b ? URL.createObjectURL(b) : null; },
    async updateFile(id, patch) { const f = load().files.find((x) => x.id === id); guard(f.project_id); Object.assign(f, patch); save(); },
    async deleteFile(row) { if (!isMgr() && row.uploaded_by !== user().full_name) throw new Error('אין הרשאה'); const db = load(); db.files = db.files.filter((f) => f.id !== row.id); log(row.project_id, 'קובץ נמחק', row.display_name); save(); },

    async listFormTemplates() { return clone(load().formTemplates); },
    async saveFormTemplate(t) { const db = load(); if (t.id) Object.assign(db.formTemplates.find((x) => x.id === t.id), t); else db.formTemplates.push({ id: uid(), active: true, ...t }); save(); },
    async submitForm(d) {
      guard(d.project_id); const u = user(); const db = load(); db.forms.push({ id: uid(), created_by: me, created_by_name: u.full_name, created_at: now(), ...d });
      const tpl = db.formTemplates.find((t) => t.id === d.template_id); const p = db.projects.find((x) => x.id === d.project_id);
      if (tpl && isMgr()) tpl.fields.forEach((f) => { if (f.to_project && d.data[f.key] !== undefined && d.data[f.key] !== '' && d.data[f.key] !== null) p[f.to_project] = f.type === 'number' ? +d.data[f.key] : d.data[f.key]; });
      log(d.project_id, 'טופס מולא', d.template_name); save();
    },

    async listTestTemplates() { return clone(load().testTemplates).sort((a, b) => (b.is_default ? 1 : 0) - (a.is_default ? 1 : 0)); },
    async saveTestTemplate(t) { const db = load(); if (t.id) Object.assign(db.testTemplates.find((x) => x.id === t.id), t); else db.testTemplates.push({ id: uid(), active: true, ...t }); save(); },
    async createTest(pid, tpl) {
      guard(pid); const t = { id: uid(), project_id: pid, template_id: tpl.id, template_name: tpl.name, template_snapshot: tpl.phases ? { phases: tpl.phases, items: tpl.items, code: tpl.code } : tpl.items, results: {}, status: 'draft', tester_id: me, tester_name: user().full_name, test_date: now().slice(0, 10), created_at: now() };
      load().tests.push(t); log(pid, 'נפתחה בדיקה'); save(); return clone(t);
    },
    async batch(ops) { const out = []; for (const [fn, args] of ops) out.push(await API[fn](...args)); return out; },
    async setTeam(code, pmId, ids) { API._adm(code); const db = load(); db.users.forEach((u) => { if (u.id === pmId) return; if (ids.includes(u.id)) u.manager_id = pmId; else if (u.manager_id === pmId) u.manager_id = ''; }); save(); },
    async listContacts(pid) { guard(pid); const db = load(); const p = db.projects.find((x) => x.id === pid); return clone(db.clients.filter((c) => c.catalog === p.catalog)); },
    async saveContact(pid, c) {
      if (!isMgr()) throw new Error('אין הרשאה'); guard(pid); const db = load(); const p = db.projects.find((x) => x.id === pid); const phone = normPhone(c.phone);
      if (!/^0\d{8,9}$/.test(phone)) throw new Error('מספר טלפון לא תקין'); if (db.clients.some((x) => x.catalog === p.catalog && normPhone(x.phone) === phone && x.id !== c.id)) throw new Error('הטלפון כבר רשום ללוח הזה');
      db.clients.push({ id: uid(), client_name: c.client_name, phone, digits: p.catalog.slice(-4), catalog: p.catalog, project_name: p.name, active: true, created_at: now() }); save();
    },
    async removeContact(pid, id) { guard(pid); const db = load(); db.clients = db.clients.filter((x) => x.id !== id); save(); },
    async setCompanyPhone(code, ph) { API._adm(code); load().company_phone = normPhone(ph); save(); },
    async signTest(id, who, sig) {
      const db = load(); const t = db.tests.find((x) => x.id === id); guard(t.project_id); const p = db.projects.find((x) => x.id === t.project_id); const u = user();
      if (t.status !== 'completed') throw new Error('אפשר לחתום רק על בדיקה שהושלמה');
      if (who === 'pm') { if (p.pm_id ? me !== p.pm_id : !(u.role === 'production_manager' || me === 'u_admin')) throw new Error('רק מנהל הייצור של הלוח יכול לחתום כאן'); Object.assign(t, { pm_name: u.full_name, pm_signature: sig, pm_signed_at: now() }); }
      else { if (!t.pm_signed_at) throw new Error('נדרשת קודם חתימת מנהל הייצור'); if (me !== 'u_admin') throw new Error('רק מנהל המפעל יכול לחתום כאן'); Object.assign(t, { fm_name: u.full_name, fm_signature: sig, fm_signed_at: now() }); }
      log(t.project_id, who === 'pm' ? 'דוח בדיקה נחתם ע"י מנהל הייצור' : 'דוח בדיקה נחתם ע"י מנהל המפעל'); save(); return clone(t);
    },
    async resetTestSignatures(id) { const t = load().tests.find((x) => x.id === id); Object.assign(t, { pm_name: '', pm_signature: '', pm_signed_at: '', fm_name: '', fm_signature: '', fm_signed_at: '', pdf_file_id: '' }); save(); },
    async saveTestPdf(id, file) {
      const db = load(); const t = db.tests.find((x) => x.id === id); if (!t.fm_signed_at) throw new Error('הדוח טרם נחתם ע"י מנהל המפעל');
      const bin = atob(file.b64); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const row = await API.uploadFile(db.projects.find((x) => x.id === t.project_id), '06_tests', new File([arr], file.name, { type: 'application/pdf' }), true, { note: 'דוח בדיקה חתום' });
      const db2 = load(); db2.tests.find((x) => x.id === id).pdf_file_id = row.id; save(); return row;
    },
    async saveTest(id, patch) { const t = load().tests.find((x) => x.id === id); guard(t.project_id); if (t.pm_signed_at) throw new Error('הדוח נחתם ונעול לשינויים'); Object.assign(t, patch); if (patch.status === 'completed') log(t.project_id, 'בדיקה הושלמה'); save(); },

    async saveRemark(r) {
      guard(r.project_id); const db = load();
      if (r.id) Object.assign(db.remarks.find((x) => x.id === r.id), r); else db.remarks.push({ id: uid(), status: 'open', severity: 'normal', created_at: now(), ...r });
      log(r.project_id, r.id ? 'עדכון הערה' : 'הערה נוספה', r.description); save();
    },
    async log(pid, action, details) { log(pid, action, details); save(); },

    // ---------- פורטל לקוח ----------
    async clientLogin(phone, code, catalog) {
      const db = load(); const c4 = String(code).replace(/\D/g, '').slice(-4);
      const cats = db.clients.filter((c) => c.active !== false && normPhone(c.phone) === normPhone(phone) && c.digits === c4).map((c) => c.catalog);
      const p = db.projects.filter((x) => cats.includes(x.catalog) && (!catalog || x.catalog === catalog) && x.status !== 'archived')
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      if (!p) return null;
      const t = db.tests.filter((x) => x.project_id === p.id && x.status === 'completed').sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''))[0] || null;
      const files = await Promise.all(db.files.filter((f) => f.project_id === p.id && f.client_visible).map(async (f) => ({ ...f, url: await API.fileUrl(f) })));
      const mine = db.clients.find((c) => normPhone(c.phone) === normPhone(phone) && c.catalog === p.catalog);
      const pm = p.pm_id && db.users.find((u) => u.id === p.pm_id);
      const contact = pm && pm.phone ? { name: pm.full_name.split(' — ')[0], role: 'מנהל הייצור של הלוח', phone: pm.phone } : (db.company_phone ? { name: 'יאגו הנדסת חשמל', role: 'משרד ושירות לקוחות', phone: db.company_phone } : null);
      return clone({
        greet_name: (mine && mine.client_name) || p.client_name || '', contact,
        project: p,
        stages: db.stages.filter((s) => s.project_id === p.id).sort((a, b) => a.stage_no - b.stage_no).map((s) => {
          const w = db.work.filter((x) => x.project_id === p.id && x.stage_no === s.stage_no);
          return { ...s, note: undefined, work_total: w.length, work_done: w.filter((x) => x.done).length };
        }),
        changes: db.issues.filter((i) => i.project_id === p.id && i.client_visible),
        test: t, remarks: db.remarks.filter((r) => r.project_id === p.id), files,
        signatures: db.signatures.filter((s) => s.project_id === p.id).map(({ kind, signer_name, signed_at }) => ({ kind, signer_name, signed_at })),
        plans: db.plans.filter((x) => x.project_id === p.id && x.status !== 'draft').map(({ client_signature, ...x }) => x),
        forms: db.forms.filter((f) => f.project_id === p.id && db.formTemplates.some((t) => t.id === f.template_id && t.client_sign)).map((f) => ({
          id: f.id, template_name: f.template_name, data: f.data, fields: db.formTemplates.find((t) => t.id === f.template_id).fields, signer_name: f.signer_name,
          created_at: f.created_at, client_signer: f.client_signer, client_signed_at: f.client_signed_at })),
      });
    },
    async clientSign(cred, kind, name, signature) {
      const data = await API.clientLogin(cred.phone, cred.code, cred.catalog); if (!data) return false;
      const db = load(); db.signatures.push({ id: uid(), project_id: data.project.id, kind, signer_name: name, signature, signed_at: now() });
      if (kind === 'test' && data.test) Object.assign(db.tests.find((x) => x.id === data.test.id), { client_signer: name, client_signature: signature, client_signed_at: now() });
      db.log.push({ id: Date.now(), project_id: data.project.id, user_name: name + ' (לקוח)', action: 'חתימת לקוח', details: kind, created_at: now() });
      save(); return true;
    },
    // ---------- תוכניות ----------
    async uploadPlan(project, file, meta) {
      guard(project.id); const T = { production: 'תוכנית לייצור', terminals: 'תוכנית מהדקים', wiring: 'תוכנית חיווט', other: 'תוכנית אחרת' };
      const db = load(); const same = db.plans.filter((x) => x.project_id === project.id && x.plan_type === meta.plan_type);
      const rev = (meta.rev || '').trim() || String.fromCharCode(65 + same.length);
      const f = await API.uploadFile(project, '02_design', file, false, { note: T[meta.plan_type] + ' מהדורה ' + rev, stage_no: 2 });
      const pl = { id: uid(), project_id: project.id, plan_type: meta.plan_type, rev, file_id: f.id, display_name: f.display_name, status: 'draft', note: meta.note || '', uploaded_by: user().full_name, created_at: now() };
      load().plans.push(pl); log(project.id, 'תוכנית הועלתה', T[meta.plan_type] + ' ' + rev); save(); return clone(pl);
    },
    async setPlanStatus(id, status, note) {
      const db = load(); const pl = db.plans.find((x) => x.id === id); guard(pl.project_id);
      if (status === 'sent') Object.assign(pl, { status, sent_at: now() });
      else if (status === 'production') {
        db.plans.filter((x) => x.project_id === pl.project_id && x.plan_type === pl.plan_type && x.id !== id && x.status === 'production').forEach((x) => { x.status = 'superseded'; });
        Object.assign(pl, { status, internal_approval: true, approved_by: user().full_name + (note ? ' — ' + note : ''), approved_at: now() });
      } else pl.status = status;
      log(pl.project_id, 'תוכנית: ' + status); save();
    },
    async clientPlanDecision(cred, planId, decision, name, sig, note) {
      const data = await API.clientLogin(cred.phone, cred.code, cred.catalog); if (!data) return false;
      const db = load(); const pl = db.plans.find((x) => x.id === planId && x.project_id === data.project.id);
      if (!pl || pl.status !== 'sent') throw new Error('התוכנית אינה ממתינה לאישור');
      if (decision === 'approve') {
        db.plans.filter((x) => x.project_id === pl.project_id && x.plan_type === pl.plan_type && x.id !== pl.id && x.status === 'production').forEach((x) => { x.status = 'superseded'; });
        Object.assign(pl, { status: 'production', approved_by: name + ' (לקוח)', approved_at: now(), client_signature: sig, client_note: note || '' });
      } else {
        if (!note) throw new Error('נא לפרט את ההערות');
        Object.assign(pl, { status: 'rejected', client_note: note, approved_by: name + ' (לקוח)', approved_at: now() });
        db.issues.push({ id: uid(), project_id: pl.project_id, stage_no: 2, kind: 'change', title: 'הלקוח החזיר תוכנית ' + pl.rev, description: note, priority: 'high', status: 'open', client_visible: false, created_by: name + ' (לקוח)', created_at: now() });
      }
      save(); return true;
    },
    async clientSignForm(cred, formId, name, sig) {
      const data = await API.clientLogin(cred.phone, cred.code, cred.catalog); if (!data) return false;
      const f = load().forms.find((x) => x.id === formId && x.project_id === data.project.id); if (!f) throw new Error('טופס לא נמצא');
      Object.assign(f, { client_signer: name, client_signature: sig, client_signed_at: now() }); save(); return true;
    },

    // ---------- ניהול עובדים ולקוחות (קוד מנהל) ----------
    _adm(code) { if (user()?.role !== 'admin') throw new Error('אין הרשאה — מנהל מערכת בלבד'); if (String(code) !== String(load().admin_code)) throw new Error('קוד מנהל שגוי'); },
    async adminUnlock(code) { API._adm(code); return true; },
    async listStaff(code) { API._adm(code); return clone(load().users); },
    async saveStaff(code, u) {
      API._adm(code); const db = load(); const phone = normPhone(u.phone);
      if (!u.full_name || !phone) throw new Error('נדרש שם וטלפון'); if (!/^\d{4,8}$/.test(String(u.code || ''))) throw new Error('הקוד חייב להיות 4–8 ספרות');
      if (db.users.some((x) => x.phone === phone && x.id !== u.id)) throw new Error('הטלפון כבר קיים אצל עובד אחר');
      const data = { full_name: u.full_name, phone, role: u.role || 'worker', code: String(u.code), active: u.active !== false, manager_id: u.manager_id || '' };
      const row = u.id && db.users.find((x) => x.id === u.id);
      if (row) { if (row.id === me && (data.role !== 'admin' || !data.active)) throw new Error('אי אפשר להוריד לעצמך הרשאת מנהל'); Object.assign(row, data); }
      else db.users.push({ id: uid(), created_at: now(), ...data });
      save();
    },
    async deleteStaff(code, id) { API._adm(code); if (id === me) throw new Error('אי אפשר למחוק את עצמך'); const db = load(); db.users = db.users.filter((x) => x.id !== id); save(); },
    async listClients(code) { API._adm(code); return clone(load().clients); },
    async saveClient(code, c) {
      API._adm(code); const db = load(); const phone = normPhone(c.phone); const digits = String(c.digits || '').replace(/\D/g, '').slice(-4);
      if (!phone || digits.length !== 4) throw new Error('נדרש טלפון ו-4 ספרות פרויקט');
      const p = db.projects.filter((x) => (c.catalog ? x.catalog === c.catalog : x.catalog.slice(-4) === digits)).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      const data = { client_name: c.client_name || '', phone, digits, catalog: p ? p.catalog : (c.catalog || ''), project_name: p ? p.name : '', active: c.active !== false };
      const row = c.id && db.clients.find((x) => x.id === c.id);
      if (row) Object.assign(row, data); else db.clients.push({ id: uid(), created_at: now(), ...data });
      save(); return { found: !!p };
    },
    async deleteClient(code, id) { API._adm(code); const db = load(); db.clients = db.clients.filter((x) => x.id !== id); save(); },
    async setAdminCode(code, nc) { API._adm(code); if (!/^\d{6,10}$/.test(String(nc))) throw new Error('קוד מנהל: 6–10 ספרות'); load().admin_code = String(nc); save(); },
    async revokeStaff(code) { API._adm(code); },
    async logoutAll() { return API.signOut(); },
    async securityStatus(code) { API._adm(code); return { locks: [], backups: 0, last_backup: null, alert_email: 'ceoyago@gmail.com (הדגמה)', token_days: 14 }; },
    async clearLocks(code) { API._adm(code); },
    async backupNow(code) { API._adm(code); return 'גיבוי הדגמה'; },
    async projectsMini() { return clone(load().projects.filter((p) => canAccess(p.id)).map(({ catalog, name, client_company }) => ({ catalog, name, client_company }))); },
    async clientFileUrl(cred, fileId) {
      const f = load().files.find((x) => x.id === fileId);
      if (f) return API.fileUrl(f);
      // תוכנית לדוגמה ללא קובץ: PDF הדגמה
      const pdf = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>';
      return URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    },
    resetDemo() { mem = seed(); save(); },
  };
  window.LocalAPI = API;
})();
