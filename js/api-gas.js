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

  async function post(body) {
    let r;
    try { r = await fetch(C.GAS_URL, { method: 'POST', credentials: 'omit', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('אין חיבור לאינטרנט. נסו שוב.'); }
    let j; try { j = await r.json(); } catch (e) { throw new Error('השרת לא הגיב כראוי. נסו שוב.'); }
    if (!j.ok) throw new Error(j.error || 'שגיאה');
    return j.data;
  }
  const call = (fn, ...args) => post({ fn, args, tok: TOK }).catch((e) => {
    if (String(e.message).includes('NEED_LOGIN')) { saveTok(''); me = null; location.hash = '#/login'; throw new Error('תוקף ההתחברות פג או שנותקת מרחוק. יש להתחבר מחדש.'); }
    throw e;
  });
  // פתיחה בטוחה: רק תמונות ו-PDF מוצגים; כל סוג אחר יורד כקובץ (מניעת הרצת קוד מקובץ מועלה)
  const safeMime = (m) => (/^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(m || '') ? m : 'application/octet-stream');
  async function packFile(file) {
    const { blob, thumb } = await M.prepare(file);
    if (blob.size > 35 * 1048576) throw new Error(`${file.name}: קובץ גדול מ-35MB. יש להעלות ישירות לתיקייה בדרייב.`);
    return { name: blob.name || file.name, mime: blob.type || file.type || 'application/octet-stream', b64: await M.toB64(blob), thumb };
  }

  const API = {
    mode: 'gas',
    async init() { if (TOK) { try { me = await call('me'); cfg = await call('config'); } catch (e) { me = null; } } },
    async session() { return me; },
    async signIn(phone, code) { const r = await post({ fn: 'login', args: [phone, code] }); saveTok(r.token); me = r.me; try { cfg = await call('config'); } catch (e) { /* */ } return me; },
    async signOut() { saveTok(''); me = null; },
    config() { return cfg || {}; },
    listProfiles: () => call('listProfiles'),
    async updateProfile() { throw new Error('עובדים מנוהלים במסך ניהול ← עובדים'); },

    listProjects: () => call('listProjects'),
    getProject: (id) => call('getProject', id),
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

    listFormTemplates: () => call('listFormTemplates'),
    saveFormTemplate: (t) => call('saveFormTemplate', t),
    async submitForm(d) { if (d.signature) d.signature = await M.smallSig(d.signature); return call('submitForm', d); },
    listTestTemplates: () => call('listTestTemplates'),
    saveTestTemplate: (t) => call('saveTestTemplate', t),
    createTest: (pid, tpl) => call('createTest', pid, tpl),
    async saveTest(id, patch) { if (patch.tester_signature) patch.tester_signature = await M.smallSig(patch.tester_signature); return call('saveTest', id, patch); },
    saveRemark: (r) => call('saveRemark', r),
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
