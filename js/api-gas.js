// =====================================================================
//  מצב חי — Google Apps Script + גיליון + דרייב (כמו יאגו שטח)
//  ממשק זהה ל-api-local.js
// =====================================================================
(function () {
  const C = window.YAGO_CONFIG;
  if (!C.GAS_URL) { window.GasAPI = null; return; }
  const M = window.YMedia;
  let TOK = ''; try { TOK = localStorage.getItem('yago_panels_tok') || ''; } catch (e) { /* */ }
  const saveTok = (t) => { TOK = t || ''; try { t ? localStorage.setItem('yago_panels_tok', t) : localStorage.removeItem('yago_panels_tok'); } catch (e) { /* */ } };
  let me = null, cfg = null;

  // ---------- מדידת ביצועים (נשמר במכשיר; מוצג בניהול ← מערכת) ----------
  const PERF = 'yago_panels_perf';
  function perfLog(fn, total, server, ok) {
    try { const a = JSON.parse(localStorage.getItem(PERF) || '[]'); a.push([fn, Math.round(total), server == null ? -1 : server, ok ? 1 : 0, Date.now()]); localStorage.setItem(PERF, JSON.stringify(a.slice(-400))); } catch (e) { /* */ }
  }
  async function post(body) {
    let r; const t0 = performance.now();
    try { r = await fetch(C.GAS_URL, { method: 'POST', credentials: 'omit', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('אין חיבור לאינטרנט. נסו שוב.'); }
    let j; try { j = await r.json(); } catch (e) { throw new Error('השרת לא הגיב כראוי. נסו שוב.'); }
    perfLog(body.fn, performance.now() - t0, j.ms, j.ok);
    if (!j.ok) throw new Error(j.error || 'שגיאה');
    return j.data;
  }
  // ---------- מטמון מקומי (הצגה מיידית; מתנקה בכל פעולת כתיבה ובהתנתקות) ----------
  const READS = { me: 1, boot: 1, config: 1, listProfiles: 1, listProjects: 1, getProject: 1, getFile: 1, listFormTemplates: 1, listTestTemplates: 1,
    adminUnlock: 1, listStaff: 1, listClients: 1, listContacts: 1, securityStatus: 1, projectsMini: 1 };
  const LC = 'yago_panels_c:';
  const lcKey = (k) => LC + (me ? me.id : '') + ':' + k;
  const lcGet = (k) => { try { const v = localStorage.getItem(lcKey(k)); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  const lcSet = (k, v) => { try { localStorage.setItem(lcKey(k), JSON.stringify(v)); } catch (e) { lcClear(); } };
  const lcClear = () => { try { Object.keys(localStorage).filter((k) => k.startsWith(LC)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ } };
  const memo = (key, fn) => fn().then((v) => { lcSet(key, v); return v; });
  let profiles = null;
  // תבניות טפסים ובדיקות כמעט לא משתנות: מוצגות מהמטמון מיד, ומתרעננות ברקע פעם בפתיחה
  const tplMem = {};
  function tplCached(key, fn) {
    const hit = tplMem[key] || lcGet(key);
    const fresh = () => call(fn).then((v) => { tplMem[key] = v; lcSet(key, v); return v; });
    if (hit) { if (!tplMem[key + '_r']) { tplMem[key + '_r'] = 1; fresh().catch(() => {}); } return Promise.resolve(hit); }
    return fresh();
  }
  const tplDrop = (key) => { delete tplMem[key]; delete tplMem[key + '_r']; try { localStorage.removeItem(lcKey(key)); } catch (e) { /* */ } };
  const BK = 'yago_panels_boot';
  const bootGet = () => { try { return JSON.parse(localStorage.getItem(BK) || 'null'); } catch (e) { return null; } };
  const bootSet = (b) => { try { b ? localStorage.setItem(BK, JSON.stringify(b)) : localStorage.removeItem(BK); } catch (e) { /* */ } };
  async function fetchBoot() {
    let b; try { b = await call('boot'); }
    catch (e) { if (!/לא מוכרת/.test(e.message)) throw e; b = { me: await call('me'), config: await call('config') }; }   // שרת בגרסה קודמת
    me = b.me; cfg = b.config; profiles = b.profiles || profiles; bootSet({ me: b.me, config: b.config, profiles: b.profiles || null });
    return b;
  }

  // אחרי פעולת כתיבה: פרויקטים שמורים נמחקים (כדי לא להציג מצב ישן), אבל רשימת לוח הבקרה נשארת להצגה מיידית ומתרעננת ברקע
  const lcDirty = () => { try { Object.keys(localStorage).filter((k) => k.startsWith(LC) && !/:(listProjects|tpl_forms|tpl_tests)$/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ } };
  const call = (fn, ...args) => { if (!READS[fn]) lcDirty(); return post({ fn, args, tok: TOK }).catch((e) => {
    if (String(e.message).includes('NEED_LOGIN')) { saveTok(''); lcClear(); try { localStorage.removeItem('yago_panels_boot'); } catch (x) { /* */ } me = null; location.hash = '#/login'; throw new Error('תוקף ההתחברות פג או שנותקת מרחוק. יש להתחבר מחדש.'); }
    throw e;
  }); };
  // פתיחה בטוחה: רק תמונות ו-PDF מוצגים; כל סוג אחר יורד כקובץ (מניעת הרצת קוד מקובץ מועלה)
  const safeMime = (m) => (/^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(m || '') ? m : 'application/octet-stream');
  async function packFile(file) {
    const { blob, thumb } = await M.prepare(file);
    if (blob.size > 35 * 1048576) throw new Error(`${file.name}: קובץ גדול מ-35MB. יש להעלות ישירות לתיקייה בדרייב.`);
    return { name: blob.name || file.name, mime: blob.type || file.type || 'application/octet-stream', b64: await M.toB64(blob), thumb };
  }

  const API = {
    mode: 'gas',
    async init() {
      if (!TOK) return;
      const c = bootGet();
      if (c && c.me) {   // פתיחה מיידית מהנתונים השמורים; אימות מול השרת ברקע
        me = c.me; cfg = c.config; profiles = c.profiles;
        fetchBoot().then((b) => {   // רשימת העובדים התעדכנה (למשל צוות חדש) — מציגים מחדש
          const Y = window.__Y; if (!Y || !Y.S || !b.profiles) return;
          const changed = JSON.stringify(b.profiles) !== JSON.stringify(Y.S.profiles); Y.S.profiles = b.profiles;
          const ae = document.activeElement;
          if (changed && Y.route && !document.querySelector('#modal-root .modal-bg') && !(ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) Y.route();
        }).catch(() => {});
        return;
      }
      try { await fetchBoot(); }
      catch (e) { if (/NEED_LOGIN|התחברות/.test(e.message)) me = null; else { me = null; throw e; } }
    },
    bootProfiles: () => profiles,
    peek: (k) => lcGet(k),
    perf: () => { try { return JSON.parse(localStorage.getItem(PERF) || '[]'); } catch (e) { return []; } },
    perfClear: () => { try { localStorage.removeItem(PERF); } catch (e) { /* */ } },
    stash: (k, v) => lcSet(k, v),
    async session() { return me; },
    async signIn(phone, code) { lcClear(); bootSet(null); const r = await post({ fn: 'login', args: [phone, code] }); saveTok(r.token); me = r.me; try { await fetchBoot(); } catch (e) { /* */ } return me; },
    async signOut() { saveTok(''); lcClear(); bootSet(null); me = null; },
    config() { return cfg || {}; },
    listProfiles: () => call('listProfiles'),
    async updateProfile() { throw new Error('עובדים מנוהלים במסך ניהול ← עובדים'); },

    listProjects: () => memo('listProjects', () => call('listProjects')),
    getProject: (id) => memo('getProject:' + id, () => call('getProject', id)),
    createProject: (data, members) => call('createProject', data, members || []),
    updateProject: (id, patch) => call('updateProject', id, patch),
    deleteProject: (id) => call('deleteProject', id),
    setMembers: (pid, ids) => call('setMembers', pid, ids),
    updateStage: (pid, no, patch, logText) => call('updateStage', pid, no, patch, logText || ''),

    setWorkItem: (id, patch) => call('setWorkItem', id, patch),
    addWorkItem: (pid, stageNo, text) => call('addWorkItem', pid, stageNo, text),
    deleteWorkItem: (id) => call('deleteWorkItem', id),

    createIssue: (d) => call('createIssue', d),
    updateIssue: (id, patch) => call('updateIssue', id, patch),
    addIssueMessage: (id, body) => call('addIssueMessage', id, body),

    async uploadFile(project, folder, file, clientVisible, extra) { return call('uploadFile', project.id, folder, await packFile(file), !!clientVisible, extra || {}); },
    async fileBlob(row) { const d = await call('getFile', row.id); return M.fromB64(d.b64, safeMime(d.mime)); },
    async fileUrl(row) { return URL.createObjectURL(await API.fileBlob(row)); },
    updateFile: (id, patch) => call('updateFile', id, patch),
    deleteFile: (row) => call('deleteFile', { id: row.id }),

    listFormTemplates: () => tplCached('tpl_forms', 'listFormTemplates'),
    saveFormTemplate: (t) => call('saveFormTemplate', t).finally(() => tplDrop('tpl_forms')),
    async submitForm(d) { if (d.signature) d.signature = await M.smallSig(d.signature); return call('submitForm', d); },
    listTestTemplates: () => tplCached('tpl_tests', 'listTestTemplates'),
    saveTestTemplate: (t) => call('saveTestTemplate', t).finally(() => tplDrop('tpl_tests')),
    createTest: (pid, tpl) => call('createTest', pid, tpl),
    async saveTest(id, patch) { if (patch.tester_signature) patch.tester_signature = await M.smallSig(patch.tester_signature); return call('saveTest', id, patch); },
    saveRemark: (r) => call('saveRemark', r),
    signTest: (id, who, sig) => call('signTest', id, who, sig),
    setTeam: (code, pmId, ids) => call('setTeam', code, pmId, ids),
    async batch(ops) {   // כמה פעולות בפנייה אחת; בשרת ישן — אחת אחרי השנייה
      try { return await call('batch', ops); }
      catch (e) { if (!/לא מוכרת/.test(e.message)) throw e; const out = []; for (const [fn, args] of ops) out.push(await call(fn, ...args)); return out; }
    },
    listContacts: (pid) => call('listContacts', pid),
    saveContact: (pid, c) => call('saveContact', pid, c),
    removeContact: (pid, id) => call('removeContact', pid, id),
    setCompanyPhone: (code, ph) => call('setCompanyPhone', code, ph),
    resetTestSignatures: (id) => call('resetTestSignatures', id),
    saveTestPdf: (id, file) => call('saveTestPdf', id, file),
    log: (pid, action, details) => call('log', pid, action, details || ''),

    // ---------- ניהול עובדים ולקוחות (קוד מנהל) ----------
    adminUnlock: (code) => call('adminUnlock', code),
    listStaff: (code) => call('listStaff', code),
    saveStaff: (code, u) => call('saveStaff', code, u),
    deleteStaff: (code, id) => call('deleteStaff', code, id),
    listClients: (code) => call('listClients', code),
    saveClient: (code, c) => call('saveClient', code, c),
    deleteClient: (code, id) => call('deleteClient', code, id),
    setAdminCode: (code, nc) => call('setAdminCode', code, nc),
    projectsMini: () => call('projectsMini'),
    revokeStaff: (code, id) => call('revokeStaff', code, id),
    async logoutAll() { await call('logoutAll'); saveTok(''); me = null; },
    securityStatus: (code) => call('securityStatus', code),
    clearLocks: (code) => call('clearLocks', code),
    backupNow: (code) => call('backupNow', code),

    // ---------- תוכניות ----------
    async uploadPlan(project, file, meta) { return call('uploadPlan', project.id, await packFile(file), meta || {}); },
    setPlanStatus: (id, status, note) => call('setPlanStatus', id, status, note || ''),

    // ---------- לקוח ----------
    async clientPlanDecision(cred, planId, decision, name, sig, note) { return post({ fn: 'clientPlanDecision', args: [cred.phone, cred.code, cred.catalog, planId, decision, name, sig ? await M.smallSig(sig) : '', note || ''] }); },
    async clientSignForm(cred, formId, name, sig) { return post({ fn: 'clientSignForm', args: [cred.phone, cred.code, cred.catalog, formId, name, await M.smallSig(sig)] }); },
    async clientLogin(phone, code, catalog) { return post({ fn: 'clientLogin', args: [phone, code, catalog || ''] }); },
    async clientSign(cred, kind, name, sig) { return post({ fn: 'clientSign', args: [cred.phone, cred.code, cred.catalog, kind, name, await M.smallSig(sig)] }); },
    async clientFileUrl(cred, fileId) { const d = await post({ fn: 'clientFile', args: [cred.phone, cred.code, cred.catalog, fileId] }); return URL.createObjectURL(M.fromB64(d.b64, safeMime(d.mime))); },
  };
  window.GasAPI = API;
})();
