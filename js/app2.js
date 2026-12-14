// =====================================================================
//  יאגו — חלק 2: מסך פרויקט, שלבים, חוסרים, קבצים, טפסים, בדיקה, הערות,
//  דוח בדיקה, מדבקת QR, פתיחת פרויקט וניהול מערכת
// =====================================================================
(function () {
  'use strict';
  const Y = window.__Y;
  const seeAllY = () => Y.seeAll();
  const isPM = () => !!Y.S.me && Y.S.me.role === 'production_manager';
  // עובדים שאפשר לשבץ: מנהל ייצור — רק הצוות שלו; מי שרואה הכל — כולם, עם שם המנהל הישיר
  function teamPool(pmId, keep) {
    const base = Y.S.profiles.filter((u) => u.active && ['worker', 'tester', 'purchasing'].includes(u.role));
    const list = isPM() ? base.filter((u) => u.manager_id === Y.S.me.id || (keep || []).includes(u.id)) : base;
    return list.slice().sort((a, b) => ((b.manager_id === pmId) - (a.manager_id === pmId)) || a.full_name.localeCompare(b.full_name));
  }
  const teamChk = (u, name, checked, dis) => `<label class="chk"><input type="checkbox" ${name ? `name="${name}"` : ''} value="${u.id}" ${checked ? 'checked' : ''} ${dis ? 'disabled' : ''}> ${Y.esc(u.full_name)} <span class="pill">${Y.ROLES[u.role]}</span>${!isPM() && u.manager_id ? ` <span class="xs mut">צוות ${Y.esc(Y.pmName(u.manager_id))}</span>` : ''}</label>`;
  function pmField(cur) {
    const pms = Y.S.profiles.filter((u) => u.role === 'production_manager' && (u.active || u.id === cur));
    if (!seeAllY()) return `<label class="f"><span>מנהל ייצור</span><input type="text" value="${Y.esc(cur ? Y.pmName(cur) : (isPM() ? Y.S.me.full_name : 'ללא'))}" disabled></label>`;
    return `<label class="f"><span>מנהל ייצור</span><select name="pm_id"><option value="">— ללא (גלוי לכל מנהלי הייצור) —</option>${pms.map((u) => `<option value="${u.id}" ${u.id === cur ? 'selected' : ''}>${Y.esc(u.full_name)}</option>`).join('')}</select></label>`;
  }
  const { C, API, S, app, STAGES, ROLES, ST, KIND, IST, PRI, RST, SEV, CONCL, PST, FOLDERS, folderName, esc, fmtD, fmtDT, fmtSize, pill,
    nowISO, today, clientURL, debounce, num, isMgr, isAdmin, canStage, canTest, pname, toast, guarded, modal, confirmBox, mountSig, sigModal, qrSVG, openFile, shell, route, go, pipe, renderFormRO, PLAN_TYPES, PLAN_T, PLS } = Y;

  const TABS = [
    ['stages', 'שלבים'], ['plans', 'תוכניות'], ['issues', 'חוסרים ובעיות'], ['files', 'קבצים ותוכניות'], ['forms', 'טפסים'],
    ['test', 'בדיקת לוח'], ['remarks', 'הערות בדיקה'], ['details', 'פרטים וצוות'], ['log', 'יומן'],
  ];

  // =================================================================
  //  מסך פרויקט
  // =================================================================
  async function viewProject(id, tab, fresh) {
    tab = tab || 'stages';
    shell('dash');
    if (!fresh && (!S.cur || S.cur.project.id !== id) && !(API.peek && API.peek('getProject:' + id))) app.innerHTML = '<div class="loading">טוען פרויקט…</div>';
    const d = fresh || await Y.swr('getProject:' + id, () => API.getProject(id), (f) => viewProject(id, tab, f));
    S.cur = d;
    const p = d.project;
    const openIss = d.issues.filter((i) => i.status !== 'closed').length;
    const openRem = d.remarks.filter((r) => r.status === 'open').length;
    const cnt = { issues: openIss, remarks: openRem, plans: (d.plans || []).filter((x) => x.status === 'rejected').length };
    const late = p.due_date && p.status === 'active' && p.due_date < today();
    app.innerHTML = `
      <div class="card">
        <div class="row"><a href="#/" class="btn s">→</a><span class="pcard"><span class="cat">${esc(p.catalog)}</span></span>${pill(PST[p.status])}${late ? pill(['באיחור', 'bad']) : ''}<span class="sp"></span>
          <a class="btn s" href="#/qr/${p.id}">🏷️ מדבקת QR</a>
          ${isMgr() ? `<button class="btn s" id="share">📲 שליחה ללקוח</button>` : ''}
          ${p.folder_url && isMgr() ? `<a class="btn s" href="${esc(p.folder_url)}" target="_blank" rel="noopener">📂 תיקייה בדרייב</a>` : ''}
          <button class="btn s" id="zip">🗂️ ייצוא ZIP</button></div>
        <h1 style="margin:10px 0 2px">${esc(p.name)}</h1>
        <div class="sm mut">${esc(p.client_company || '')} ${p.client_name ? '· ' + esc(p.client_name) : ''} ${p.site ? '· ' + esc(p.site) : ''}
          ${p.rated_current ? ' · ' + p.rated_current + 'A' : ''}${p.icw_ka ? ' · ' + p.icw_ka + 'kA' : ''}${p.ip_rating ? ' · ' + esc(p.ip_rating) : ''}${p.due_date ? ' · אספקה ' + fmtD(p.due_date) : ''}</div>
        ${pipe(d.stages)}
        ${d.work && d.work.length ? `<div class="sm mut">משימות עבודה: ${d.work.filter((w) => w.done).length}/${d.work.length} (${Math.round(d.work.filter((w) => w.done).length / d.work.length * 100)}%)</div>` : ''}
      </div>
      <nav class="tabs">${TABS.map(([k, t]) => `<a href="#/p/${p.id}/${k}" class="${k === tab ? 'on' : ''}">${t}${cnt[k] ? `<span class="n">${cnt[k]}</span>` : ''}</a>`).join('')}</nav>
      <section id="tab"></section>`;
    app.querySelector('#zip').onclick = () => exportZip(d);
    const sh = app.querySelector('#share'); if (sh) sh.onclick = () => shareClient(p);
    const box = app.querySelector('#tab');
    const fn = { stages: tabStages, plans: tabPlans, issues: tabIssues, files: tabFiles, forms: tabForms, test: tabTest, remarks: tabRemarks, details: tabDetails, log: tabLog }[tab] || tabStages;
    await fn(box, d);
  }
  const reload = () => route();

  // ---------- שלבים ----------
  async function tabStages(box, d) {
    const p = d.project;
    const ftpl = await API.listFormTemplates();
    const team = S.profiles.filter((u) => u.active);
    box.innerHTML = d.stages.map((s) => {
      const st = STAGES[s.stage_no - 1]; const can = canStage(s.stage_no);
      const forms = ftpl.filter((f) => f.active && f.stage_no === s.stage_no);
      const active = ['in_progress', 'blocked'].includes(s.status) || (s.status === 'pending' && s.stage_no === p.current_stage);
      const actionsRow = `<div class="row" style="margin-top:8px">
          ${forms.map((f) => `<button class="btn s" data-form="${f.id}">📋 ${esc(f.name)}</button>`).join('')}
          ${s.stage_no === 6 ? `<a class="btn s" href="#/p/${p.id}/test">🔍 לבדיקת הלוח</a>` : ''}
          ${[2, 3].includes(s.stage_no) ? `<button class="btn s" data-a="plan">📐 העלאת תוכנית</button>` : ''}
          ${[5, 6].includes(s.stage_no) ? (d.plans || []).filter((x) => x.status === 'production').map((x) => `<button class="btn s" data-plan="${esc(x.id)}">📐 ${esc(PLAN_T[x.plan_type])} ${esc(x.rev)}</button>`).join('') : ''}
          <button class="btn s" data-a="issue">⚠️ דיווח חוסר / בעיה</button>
        </div>`;
      return `<div class="stage ${s.status}" data-no="${s.stage_no}">
        <div class="hd"><span class="no">${s.status === 'done' ? '✓' : s.stage_no}</span><b>${st.icon} ${st.name}</b>${pill(ST[s.status])}
          <span class="xs mut">${s.completed_at ? 'הושלם ' + fmtDT(s.completed_at) : s.started_at ? 'התחיל ' + fmtDT(s.started_at) : ''}</span>
          ${s.assigned_to ? `<span class="pill">👤 ${esc(pname(s.assigned_to))}</span>` : ''}<span class="sp"></span>
          ${can && s.status === 'pending' ? '<button class="btn s p" data-a="start">▶ התחלה</button>' : ''}
          ${can && ['in_progress', 'blocked'].includes(s.status) ? '<button class="btn s p" data-a="done">✓ סיום שלב</button>' : ''}
          ${can && s.stage_no === 3 && s.status === 'pending' ? '<button class="btn s" data-a="skip">אין שינויים</button>' : ''}
          <button class="btn s" data-a="more">פרטים</button>
        </div>
        ${s.note ? `<div class="sm" style="margin-top:6px">📌 ${esc(s.note)}</div>` : ''}
        ${s.client_note ? `<div class="sm mut">👁️ ללקוח: ${esc(s.client_note)}</div>` : ''}
        ${active ? actionsRow : ''}
        ${workHTML(d, s)}
        <div class="more" hidden style="margin-top:10px">
          ${active ? '' : actionsRow}
          <div class="grid g3">
            <label class="f"><span>סטטוס</span><select name="status" ${can ? '' : 'disabled'}>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${k === s.status ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
            <label class="f"><span>אחראי</span><select name="assigned_to" ${isMgr() ? '' : 'disabled'}><option value="">—</option>${team.map((u) => `<option value="${u.id}" ${u.id === s.assigned_to ? 'selected' : ''}>${esc(u.full_name)} (${ROLES[u.role]})</option>`).join('')}</select></label>
            <label class="f"><span>תאריך יעד</span><input type="date" name="planned_date" value="${s.planned_date || ''}" ${isMgr() || can ? '' : 'disabled'}></label>
          </div>
          <label class="f"><span>הערה פנימית</span><textarea name="note" rows="2">${esc(s.note || '')}</textarea></label>
          <label class="f"><span>הערה גלויה ללקוח</span><input type="text" name="client_note" value="${esc(s.client_note || '')}" ${can || isMgr() ? '' : 'disabled'}></label>
          <button class="btn p s" data-a="save">שמירה</button>
        </div></div>`;
    }).join('');

    box.querySelectorAll('.stage').forEach((el) => {
      const no = +el.dataset.no; const s = d.stages[no - 1]; const name = STAGES[no - 1].name;
      el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
        const a = b.dataset.a;
        if (a === 'more') { el.querySelector('.more').hidden = !el.querySelector('.more').hidden; return; }
        if (a === 'issue') return issueModal(d.project, { stage_no: no });
        if (a === 'photo') return photoModal(d.project, { stage_no: no, title: 'עדכון לשלב ' + name });
        if (a === 'additem') return addItemModal(d.project, no);
        if (a === 'plan') return planUploadModal(d.project);
        const stg = (patch, msg, ok) => bgSave(d, (dd) => { Object.assign(dd.stages[no - 1], patch, { updated_by: S.me.full_name, updated_at: nowISO() });
          const cur = dd.stages.find((x) => !['done', 'skipped'].includes(x.status)); dd.project.current_stage = cur ? cur.stage_no : 8; }, [['updateStage', [d.project.id, no, patch, msg]]], ok);
        if (a === 'start') return stg({ status: 'in_progress', started_at: nowISO() }, `התחלת שלב: ${name}`, 'השלב התחיל');
        if (a === 'skip') return stg({ status: 'skipped', completed_at: nowISO() }, 'שלב שינויים: לא נדרש');
        if (a === 'done') {
          if (no === 6 && !d.tests.some((t) => t.status === 'completed') && !(await confirmBox('לא קיימת בדיקת לוח שהושלמה. לסיים את שלב הבדיקות בכל זאת?'))) return;
          if (no === 7 && d.remarks.some((r) => r.status === 'open') && !(await confirmBox('קיימות הערות בדיקה פתוחות. לסיים את האריזה בכל זאת?'))) return;
          return stg({ status: 'done', completed_at: nowISO(), started_at: s.started_at || nowISO() }, `סיום שלב: ${name}`, 'השלב הושלם ✓');
        }
        if (a === 'save') {
          const v = (n) => el.querySelector(`[name=${n}]`).value;
          const patch = { status: v('status'), assigned_to: v('assigned_to') || null, planned_date: v('planned_date') || null, note: v('note'), client_note: v('client_note') };
          if (patch.status === 'done' && !s.completed_at) patch.completed_at = nowISO();
          if (patch.status === 'in_progress' && !s.started_at) patch.started_at = nowISO();
          return stg(patch, `עדכון שלב: ${name}`, 'נשמר');
        }
      }));
      el.querySelectorAll('[data-form]').forEach((b) => (b.onclick = () => formModal(d.project, ftpl.find((f) => f.id === b.dataset.form))));
      bindWork(el, d, s);
      el.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => uploadModal(d.project, b.dataset.up)));
      el.querySelectorAll('[data-plan]').forEach((b) => (b.onclick = () => openPlan(d, (d.plans || []).find((x) => x.id === b.dataset.plan))));
    });
  }


  // ---------- משימות עבודה בשלב (צ'ק ליסט + הערות + תמונות) ----------
  function thumbsHTML(files) {
    return files.length ? `<div class="thumbs">${files.map((f) => `<img src="${esc(f.thumb)}" data-ph="${esc(f.id)}" alt="${esc(f.note || f.display_name)}" title="${esc(f.note || f.display_name)}" loading="lazy">`).join('')}</div>` : '';
  }
  function workHTML(d, s) {
    const items = (d.work || []).filter((w) => w.stage_no === s.stage_no);
    const stagePh = d.files.filter((f) => !f.item_id && Number(f.stage_no) === s.stage_no && f.thumb);
    if (!items.length && !stagePh.length) return `<div class="row" style="margin-top:6px"><button class="btn s" data-a="photo">📷 צילום / תמונות</button>${isMgr() ? '<button class="btn s" data-a="additem">➕ משימה</button>' : ''}</div>`;
    const done = items.filter((w) => w.done).length; const pct = items.length ? Math.round(done / items.length * 100) : 0;
    const open = s.status === 'in_progress' || s.status === 'blocked' || (s.status === 'pending' && s.stage_no === d.project.current_stage);
    return `<details class="work" ${open ? 'open' : ''}><summary class="row sm" style="cursor:pointer"><b>🧰 משימות עבודה</b><span class="pill ${done === items.length && items.length ? 'ok' : ''}">${done}/${items.length}</span><span class="mini" style="flex:1;min-width:80px"><i style="width:${pct}%"></i></span></summary>
      ${items.map((w) => { const ph = d.files.filter((f) => f.item_id === w.id && f.thumb); return `<div class="witem ${w.done ? 'done' : ''}" data-w="${esc(w.id)}">
        <button class="wchk ${w.done ? 'on' : ''}" data-wa="tog" aria-label="${w.done ? 'ביטול סימון' : 'סימון בוצע'}">${w.done ? '✓' : ''}</button>
        <div><div class="wt">${esc(w.text)}</div>${w.done ? `<div class="xs mut">✓ ${esc(w.done_by || '')} · ${fmtDT(w.done_at)}</div>` : ''}
          ${w.note ? `<div class="wnote">📝 ${esc(w.note)}</div>` : ''}${thumbsHTML(ph)}</div>
        <div class="wbtns"><button class="btn s" data-wa="note" title="הערה">📝</button><button class="btn s" data-wa="photo" title="צילום / תמונות">📷${ph.length ? ' ' + ph.length : ''}</button>
          ${isMgr() ? '<button class="btn s" data-wa="del" title="הסרת משימה">✕</button>' : ''}</div></div>`; }).join('')}
      ${stagePh.length ? `<div class="sm" style="margin-top:6px">תמונות לשלב:</div>${thumbsHTML(stagePh)}` : ''}
      <div class="row" style="margin-top:8px"><button class="btn s" data-a="photo">📷 עדכון עם תמונות לשלב</button>${isMgr() ? '<button class="btn s" data-a="additem">➕ משימה</button>' : ''}</div>
    </details>`;
  }
  function bindWork(el, d, s) {
    el.querySelectorAll('[data-ph]').forEach((img) => (img.onclick = async () => {
      const f = d.files.find((x) => x.id === img.dataset.ph); try { openFile(await API.fileUrl(f), f); } catch (e) { toast(e.message, true); }
    }));
    el.querySelectorAll('.witem').forEach((row) => {
      const w = d.work.find((x) => x.id === row.dataset.w);
      row.querySelectorAll('[data-wa]').forEach((b) => (b.onclick = async () => {
        const a = b.dataset.wa;
        if (a === 'note') return noteModal(w);
        if (a === 'photo') return photoModal(d.project, { item_id: w.id, stage_no: w.stage_no, title: w.text, done: w.done });
        if (a === 'del') { if (await confirmBox(`להסיר את המשימה "${w.text}"?`)) { await guarded(() => API.deleteWorkItem(w.id)); reload(); } return; }
        if (a === 'tog') { b.disabled = true; await markItem(d, s, w, !w.done); }
      }));
    });
  }
  // סימון משימה: המסך מתעדכן מיד, והשמירה לשרת רצה ברקע (אם נכשלה — הסימון חוזר אחורה)
  // שמירה ברקע: המסך מתעדכן מיד, הפעולות נשלחות לשרת בפנייה אחת; אם נכשל — חוזרים למצב הקודם
  let bgSeq = 0;
  async function bgSave(d, apply, ops, okMsg) {
    const snap = JSON.parse(JSON.stringify(d)); const my = ++bgSeq;
    try { apply(d); } catch (e) { /* */ }
    const pr = ops.length === 1 ? API[ops[0][0]](...ops[0][1]) : API.batch(ops);
    if (API.stash) API.stash('getProject:' + d.project.id, d);
    redrawProject(d);
    try {
      await pr; if (okMsg) toast(okMsg);
      if (API.stash) API.stash('getProject:' + d.project.id, d);
      if (API.peek) setTimeout(() => API.getProject(d.project.id).then((f) => {   // סנכרון שקט מול השרת
        if (my !== bgSeq) return; const ae = document.activeElement;
        if (document.querySelector('#modal-root .modal-bg') || (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) return;
        if (JSON.stringify(f) !== JSON.stringify(S.cur)) redrawProject(f);
      }).catch(() => {}), 300);
      return true;
    } catch (e) {
      Object.keys(d).forEach((k) => delete d[k]); Object.assign(d, snap); redrawProject(d);
      toast('הפעולה לא נשמרה: ' + e.message, true); return false;
    }
  }
  const tmpId = () => 'tmp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function showTab(pid, tab) { const h = `#/p/${pid}/${tab}`; if (location.hash !== h) history.replaceState(null, '', h); }

  function redrawProject(d) { const m = (location.hash || '').match(/^#\/p\/([^/]+)(?:\/(\w+))?$/); if (m && m[1] === d.project.id) viewProject(d.project.id, m[2], d); }
  async function markItem(d, s, w, done) {
    const prev = { done: w.done, done_by: w.done_by, done_at: w.done_at, status: s.status, started_at: s.started_at };
    Object.assign(w, { done, done_by: done ? S.me.full_name : '', done_at: done ? nowISO() : '' });
    if (done && s.status === 'pending') Object.assign(s, { status: 'in_progress', started_at: nowISO() });
    const items = d.work.filter((x) => x.stage_no === s.stage_no);
    const prog = d.work.length ? Math.round(d.work.filter((x) => x.done).length / d.work.length * 100) : d.project.progress; d.project.progress = prog;
    redrawProject(d);
    try {
      const r = await API.setWorkItem(w.id, { done });
      if (r && r.stage) Object.assign(s, r.stage);
      else if (done && prev.status === 'pending') await API.updateStage(d.project.id, s.stage_no, { status: 'in_progress', started_at: nowISO() }, 'התחלת שלב: ' + STAGES[s.stage_no - 1].name);   // שרת בגרסה קודמת
      if (API.stash) API.stash('getProject:' + d.project.id, d);
    } catch (e) {
      Object.assign(w, { done: prev.done, done_by: prev.done_by, done_at: prev.done_at }); Object.assign(s, { status: prev.status, started_at: prev.started_at });
      redrawProject(d); toast('הסימון לא נשמר: ' + e.message, true); return;
    }
    const allDone = done && items.every((x) => x.done);
    if (allDone && s.status !== 'done' && canStage(s.stage_no) && await confirmBox(`כל משימות השלב "${STAGES[s.stage_no - 1].name}" בוצעו. לסמן את השלב כהושלם?`)) {
      const patch = { status: 'done', completed_at: nowISO() };
      bgSave(d, (dd) => Object.assign(dd.stages[s.stage_no - 1], patch), [['updateStage', [d.project.id, s.stage_no, patch, 'סיום שלב: ' + STAGES[s.stage_no - 1].name]]], 'השלב הושלם ✓');
    }
  }
  function noteModal(w) {
    modal(`<h2>📝 הערה למשימה</h2><p class="b">${esc(w.text)}</p><textarea id="wn" rows="4" placeholder="מה בוצע, מה חסר, מידות, הערות לבודק…">${esc(w.note || '')}</textarea>
      <div class="row" style="margin-top:10px"><button class="btn p" id="wok">שמירה</button></div>`, (el, close) => {
      el.querySelector('#wok').onclick = async () => { await guarded(() => API.setWorkItem(w.id, { note: el.querySelector('#wn').value.trim() }), 'נשמר'); close(); reload(); };
    });
  }
  function addItemModal(project, stageNo) {
    modal(`<h2>➕ משימה חדשה — ${esc(STAGES[stageNo - 1].name)}</h2><input type="text" id="ai" placeholder="תיאור המשימה"><div class="row" style="margin-top:10px"><button class="btn p" id="aok">הוספה</button></div>`, (el, close) => {
      el.querySelector('#aok').onclick = async () => { const t = el.querySelector('#ai').value.trim(); if (!t) return; await guarded(() => API.addWorkItem(project.id, stageNo, t), 'נוספה'); close(); reload(); };
    });
  }
  function photoModal(project, opt) {
    const files = [];
    modal(`<h2>📷 ${esc(opt.title)}</h2>
      <div class="pick"><label class="btn p">📷 צילום<input type="file" accept="image/*" capture="environment" id="pc"></label>
        <label class="btn">🖼️ גלריה / קובץ<input type="file" accept="image/*,application/pdf" multiple id="pg"></label></div>
      <div class="prev" id="pv"></div>
      <label class="f"><span>הערה</span><textarea id="pn" rows="3" placeholder="מה בוצע / מה רואים בתמונה"></textarea></label>
      ${opt.item_id && !opt.done ? '<label class="chk"><input type="checkbox" id="pd"> לסמן את המשימה כבוצעה</label>' : ''}
      ${isMgr() ? '<label class="chk"><input type="checkbox" id="pcv"> להציג ללקוח</label>' : ''}
      <div id="pp" class="sm mut"></div>
      <button class="btn p big" id="ps">שמירה</button>`, (el, close) => {
      const add = (list) => [...list].forEach((f) => {
        files.push(f);
        el.querySelector('#pv').insertAdjacentHTML('beforeend', /^image\//.test(f.type) ? `<img src="${URL.createObjectURL(f)}" alt="">` : `<span class="pill">${esc(f.name)}</span>`);
      });
      el.querySelector('#pc').onchange = (e) => { add(e.target.files); e.target.value = ''; };
      el.querySelector('#pg').onchange = (e) => { add(e.target.files); e.target.value = ''; };
      el.querySelector('#ps').onclick = async () => {
        const note = el.querySelector('#pn').value.trim(); const pd = el.querySelector('#pd'); const cv = el.querySelector('#pcv');
        if (!files.length && !note && !(pd && pd.checked)) return toast('יש לצלם, לבחור תמונה או לכתוב הערה', true);
        const btn = el.querySelector('#ps'); btn.disabled = true;
        try {
          for (let k = 0; k < files.length; k++) {
            el.querySelector('#pp').textContent = `מעלה ${k + 1} מתוך ${files.length}…`;
            await API.uploadFile(project, /^image\//.test(files[k].type) ? '08_photos' : '05_production', files[k], cv && cv.checked, { item_id: opt.item_id || '', stage_no: opt.stage_no || '', note });
          }
          if (note && opt.item_id && !files.length) await API.setWorkItem(opt.item_id, { note });
          if (note && !opt.item_id && !files.length) await API.log(project.id, 'עדכון לשלב ' + STAGES[opt.stage_no - 1].name, note);
          if (pd && pd.checked) await API.setWorkItem(opt.item_id, { done: true });
          toast('נשמר ✓'); close(); reload();
        } catch (e) { toast(e.message, true); btn.disabled = false; el.querySelector('#pp').textContent = ''; }
      };
    });
  }

  // ---------- חוסרים, בעיות ושאלות ----------
  function issueModal(project, preset) {
    const team = S.profiles.filter((u) => u.active);
    const designer = team.find((u) => u.role === 'designer');
    modal(`<h2>דיווח חדש</h2><form id="if">
      <div class="grid g2">
        <label class="f"><span>סוג</span><select name="kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${preset.kind === k ? 'selected' : ''}>${v[2]} ${v[0]}</option>`).join('')}</select></label>
        <label class="f"><span>שלב</span><select name="stage_no">${STAGES.map((s) => `<option value="${s.no}" ${preset.stage_no === s.no ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
      </div>
      <label class="f"><span>כותרת <b class="req">*</b></span><input type="text" name="title" required></label>
      <label class="f"><span>תיאור</span><textarea name="description"></textarea></label>
      <div class="grid g2">
        <label class="f"><span>עדיפות</span><select name="priority">${Object.entries(PRI).map(([k, v]) => `<option value="${k}" ${k === 'normal' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="f"><span>מיועד ל־</span><select name="assigned_to"><option value="">—</option>${team.map((u) => `<option value="${u.id}" ${designer && u.id === designer.id ? 'selected' : ''}>${esc(u.full_name)} (${ROLES[u.role]})</option>`).join('')}</select></label>
      </div>
      ${isMgr() ? '<label class="chk"><input type="checkbox" name="client_visible"> להציג ללקוח (מתאים לשינויים)</label>' : ''}
      <label class="chk"><input type="checkbox" name="block"> לסמן את השלב כ"עצור"</label>
      <button class="btn p">שליחה</button></form>`, (el, close) => {
      const kind = el.querySelector('[name=kind]'), cv = el.querySelector('[name=client_visible]');
      kind.onchange = () => { if (cv) cv.checked = kind.value === 'change'; };
      el.querySelector('#if').onsubmit = async (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        const iss = { project_id: project.id, kind: f.kind, stage_no: +f.stage_no, title: f.title, description: f.description, priority: f.priority, assigned_to: f.assigned_to || null, client_visible: !!f.client_visible, status: f.kind === 'question' ? 'waiting' : 'open' };
        const ops = [['createIssue', [iss]]]; if (f.block) ops.push(['updateStage', [project.id, +f.stage_no, { status: 'blocked' }, 'שלב נעצר: ' + f.title]]);
        close();
        const d = S.cur && S.cur.project.id === project.id ? S.cur : null;
        if (!d) { await guarded(() => API.batch(ops), 'הדיווח נשלח'); return go(`#/p/${project.id}/issues`); }
        showTab(project.id, 'issues');
        bgSave(d, (dd) => {
          dd.issues.unshift({ ...iss, id: tmpId(), created_by: S.me.id, created_by_name: S.me.full_name, created_at: nowISO(), messages: [] });
          if (f.block) dd.stages[+f.stage_no - 1].status = 'blocked';
        }, ops, 'הדיווח נשלח');
      };
    });
  }

  async function tabIssues(box, d) {
    let showClosed = false;
    const draw = () => {
      const list = d.issues.filter((i) => showClosed || i.status !== 'closed');
      box.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn p" id="ni">⚠️ דיווח חדש</button><span class="sp"></span>
        <label class="chk sm"><input type="checkbox" id="sc" ${showClosed ? 'checked' : ''}> הצג סגורים</label></div>
        ${list.length ? list.map((i) => `<div class="card flat" data-id="${i.id}">
          <div class="row">${pill([KIND[i.kind][2] + ' ' + KIND[i.kind][0], KIND[i.kind][1]])}${pill(IST[i.status])}
            ${['high', 'critical'].includes(i.priority) ? pill(['עדיפות ' + PRI[i.priority], 'bad']) : ''}${i.client_visible ? pill(['👁️ גלוי ללקוח', 'g']) : ''}
            <span class="sp"></span><span class="xs mut">${STAGES[(i.stage_no || 1) - 1].name} · ${fmtDT(i.created_at)}</span></div>
          <h3 style="margin:8px 0 4px">${esc(i.title)}</h3>
          ${i.description ? `<div class="sm">${esc(i.description)}</div>` : ''}
          <div class="xs mut">דווח ע"י ${esc(pname(i.created_by) || '')}${i.assigned_to ? ' · מיועד ל: ' + esc(pname(i.assigned_to)) : ''}</div>
          ${(i.messages || []).map((m) => `<div class="msg"><div class="who">${esc(m.author_name || pname(m.author))} · ${fmtDT(m.created_at)}</div>${esc(m.body)}</div>`).join('')}
          ${i.status !== 'closed' ? `<div class="row" style="margin-top:8px"><input type="text" class="reply" placeholder="${S.me.role === 'designer' ? 'תשובת מתכנן…' : 'תגובה…'}" style="flex:1"><button class="btn s p" data-a="reply">שליחה</button></div>` : ''}
          <div class="row" style="margin-top:8px">
            ${i.status !== 'closed' ? '<button class="btn s" data-a="close">✓ סגירה (טופל)</button>' : '<button class="btn s" data-a="reopen">פתיחה מחדש</button>'}
            ${isMgr() ? `<button class="btn s" data-a="vis">${i.client_visible ? 'הסתר מהלקוח' : 'הצג ללקוח'}</button>` : ''}
          </div></div>`).join('') : '<div class="card empty">אין חוסרים או בעיות פתוחים 👍</div>'}`;
      box.querySelector('#ni').onclick = () => issueModal(d.project, {});
      box.querySelector('#sc').onchange = (e) => { showClosed = e.target.checked; draw(); };
      box.querySelectorAll('[data-id]').forEach((el) => {
        const i = d.issues.find((x) => x.id === el.dataset.id);
        el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
          const a = b.dataset.a;
          if (String(i.id).startsWith('tmp')) return toast('הדיווח עדיין נשמר — נסו שוב בעוד רגע');
          const upd = (patch, extraOps, extraApply, ok) => bgSave(d, (dd) => { Object.assign(dd.issues.find((x) => x.id === i.id), patch); if (extraApply) extraApply(dd); },
            [['updateIssue', [i.id, patch]], ...(extraOps || [])], ok);
          if (a === 'reply') {
            const body = el.querySelector('.reply').value.trim(); if (!body) return;
            const ans = S.me.role === 'designer' || (i.assigned_to === S.me.id && i.created_by !== S.me.id);
            const ops = [['addIssueMessage', [i.id, body]]]; if (ans) ops.push(['updateIssue', [i.id, { status: 'answered' }]]);
            return bgSave(d, (dd) => { const x = dd.issues.find((y) => y.id === i.id); (x.messages = x.messages || []).push({ id: tmpId(), issue_id: i.id, body, user_name: S.me.full_name, user_id: S.me.id, created_at: nowISO() }); if (ans) x.status = 'answered'; }, ops);
          }
          if (a === 'close') {
            const st = d.stages[(i.stage_no || 1) - 1];
            const rel = st.status === 'blocked' && !d.issues.some((x) => x.id !== i.id && x.stage_no === i.stage_no && x.status !== 'closed')
              && await confirmBox(`לשחרר את שלב "${STAGES[i.stage_no - 1].name}" מעצירה?`);
            return upd({ status: 'closed', closed_at: nowISO() }, rel ? [['updateStage', [d.project.id, i.stage_no, { status: 'in_progress' }, 'שלב שוחרר מעצירה']]] : null,
              rel ? (dd) => { dd.stages[i.stage_no - 1].status = 'in_progress'; } : null, 'נסגר');
          }
          if (a === 'reopen') return upd({ status: 'open', closed_at: null });
          if (a === 'vis') return upd({ client_visible: !i.client_visible });
        }));
      });
    };
    draw();
  }

  // ---------- קבצים ----------
  function uploadModal(project, folder) {
    modal(`<h2>העלאת קבצים</h2><p class="sm mut">נשמר תחת <b class="mono">${esc(project.catalog)}</b> / ${esc(project.name)}</p>
      <label class="f"><span>תיקייה</span><select id="uf">${FOLDERS.map(([k, n]) => `<option value="${k}" ${k === folder ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label class="f"><span>קבצים (PDF, DWG, תמונות, Excel…)</span><input type="file" id="ufl" multiple></label>
      <label class="chk"><input type="checkbox" id="ucv"> לשתף עם הלקוח</label>
      <div id="upr" class="sm mut"></div>
      <button class="btn p" id="ugo">העלאה</button>`, (el, close) => {
      el.querySelector('#ugo').onclick = async () => {
        const files = [...el.querySelector('#ufl').files]; if (!files.length) return toast('לא נבחרו קבצים', true);
        const btn = el.querySelector('#ugo'); btn.disabled = true;
        for (let k = 0; k < files.length; k++) {
          el.querySelector('#upr').textContent = `מעלה ${k + 1}/${files.length}: ${files[k].name}`;
          try { await API.uploadFile(project, el.querySelector('#uf').value, files[k], el.querySelector('#ucv').checked); }
          catch (e) { toast(`${files[k].name}: ${e.message}`, true); }
        }
        toast('הקבצים הועלו'); close(); go(`#/p/${project.id}/files`);
      };
    });
  }

  async function tabFiles(box, d) {
    const p = d.project;
    box.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn p" id="up">⬆️ העלאת קבצים</button>
      <label class="btn" style="position:relative;overflow:hidden">📷 צילום<input type="file" accept="image/*" capture="environment" id="cam" style="position:absolute;opacity:0;inset:0"></label>
      ${p.folder_url && isMgr() ? `<a class="btn" href="${esc(p.folder_url)}" target="_blank" rel="noopener">📂 פתיחה בדרייב</a>` : ''}
      <span class="sp"></span><span class="sm mut">${d.files.length} קבצים · תיקייה: <b>${esc(p.catalog)}_${esc(p.name)}</b></span></div>
      ${FOLDERS.map(([code, name]) => {
        const fs = d.files.filter((f) => f.folder === code);
        const imgs = fs.filter((f) => f.thumb);
        const gal = imgs.length ? `<div class="gallery">${imgs.map((f) => `<figure data-f="${f.id}"><img src="${esc(f.thumb)}" data-a="open" alt="" loading="lazy"><figcaption>${esc(f.note || f.display_name)}<br>${esc(pname(f.uploaded_by))} · ${fmtD(f.created_at)}${f.client_visible ? ' · 👁️' : ''}</figcaption>
          ${isMgr() ? `<div class="row" style="padding:0 6px 6px"><button class="btn s" data-a="vis">${f.client_visible ? 'הסתר' : 'ללקוח'}</button><button class="btn s d" data-a="del">🗑</button></div>` : ''}</figure>`).join('')}</div>` : '';
        return `<details class="folder" ${fs.length ? 'open' : ''}><summary>${esc(name)} <span class="pill">${fs.length}</span></summary>${gal}
          ${fs.filter((f) => !f.thumb).map((f) => `<div class="frow" data-f="${f.id}"><span class="nm">📄 ${esc(f.display_name)}<br><span class="xs mut">${fmtSize(f.size_bytes)} · ${fmtDT(f.created_at)} · ${esc(pname(f.uploaded_by))}</span>${f.note ? `<br><span class="xs">📝 ${esc(f.note)}</span>` : ''}</span>
            ${f.client_visible ? pill(['👁️ לקוח', 'g']) : ''}
            <button class="btn s" data-a="open">פתיחה</button>
            ${isMgr() ? `<button class="btn s" data-a="vis">${f.client_visible ? 'הסתר מלקוח' : 'שתף ללקוח'}</button><button class="btn s d" data-a="del">🗑</button>` : ''}</div>`).join('')}
        </details>`;
      }).join('')}`;
    box.querySelector('#up').onclick = () => uploadModal(p, '02_design');
    box.querySelector('#cam').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const named = new File([f], `${p.catalog}_${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.jpg`, { type: f.type });
      await guarded(() => API.uploadFile(p, '08_photos', named, false, { stage_no: p.current_stage }), 'התמונה נשמרה'); reload();
    };
    box.querySelectorAll('[data-f]').forEach((el) => {
      const f = d.files.find((x) => x.id === el.dataset.f);
      el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
        if (b.dataset.a === 'open') { const u = await guarded(() => API.fileUrl(f)); if (u) openFile(u, f); return; }
        if (b.dataset.a === 'vis') await guarded(() => API.updateFile(f.id, { client_visible: !f.client_visible }));
        if (b.dataset.a === 'del') { if (!(await confirmBox(`למחוק את ${f.display_name}?`))) return; await guarded(() => API.deleteFile(f), 'נמחק'); }
        reload();
      }));
    });
  }

  async function exportZip(d) {
    const p = d.project; const root = `${p.catalog}_${p.name}`.replace(/[\\/:*?"<>|]+/g, '-');
    toast('מכין קובץ ZIP…');
    try {
      const zip = new window.JSZip(); const dir = zip.folder(root);
      FOLDERS.forEach(([, n]) => dir.folder(n));
      for (const f of d.files) { const b = await API.fileBlob(f); if (b) dir.folder(folderName(f.folder)).file(f.display_name, b); }
      dir.file('פרטי_פרויקט.json', JSON.stringify({ project: p, stages: d.stages, issues: d.issues, remarks: d.remarks, forms: d.forms.map(({ signature, ...r }) => r) }, null, 2));
      const blob = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = root + '.zip'; document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast('שגיאה ביצירת ZIP: ' + e.message, true); }
  }

  function shareClient(p) {
    const url = clientURL(p.catalog);
    const msg = `שלום ${p.client_name || ''},\nניתן לעקוב אחר ייצור הלוח "${p.name}" (${p.catalog}) באפליקציית ${C.COMPANY.short}:\n${url}\n\nכניסה עם מספר הטלפון שלכם ו-4 הספרות האחרונות של מספר הלוח: ${p.catalog.slice(-4)}\n\n${C.COMPANY.name}`;
    const phone = String(p.client_phone || '').replace(/\D/g, '').replace(/^0/, '972');
    modal(`<h2>שליחת קישור מעקב ללקוח</h2>
      <textarea id="sm" rows="8">${esc(msg)}</textarea>
      <div class="row" style="margin-top:10px">
        <a class="btn p" id="wa" target="_blank" rel="noopener">💬 וואטסאפ</a>
        <a class="btn" id="sms">✉️ SMS</a>
        <button class="btn" id="cp">📋 העתקה</button></div>
      ${!p.client_phone ? '<p class="sm" style="color:var(--bad)">לא הוזן טלפון לקוח — הלקוח לא יוכל להיכנס. יש לעדכן בלשונית "פרטים וצוות".</p>' : ''}`, (el) => {
      const upd = () => { const t = encodeURIComponent(el.querySelector('#sm').value); el.querySelector('#wa').href = `https://wa.me/${phone}?text=${t}`; el.querySelector('#sms').href = `sms:${p.client_phone || ''}?&body=${t}`; };
      upd(); el.querySelector('#sm').oninput = upd;
      el.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(el.querySelector('#sm').value); toast('הועתק'); } catch (e) { toast('ההעתקה נכשלה', true); } };
    });
  }

  // ---------- טפסים (מנוע מורחב: section / radio / multi / table) ----------
  function prefillVal(f, p) {
    if (f.prefill === 'client_project') return [p.client_company, p.name].filter(Boolean).join(' — ');
    if (f.prefill) return p[f.prefill] ?? '';
    return f.default ?? '';
  }
  function fieldInput(f, p) {
    const rq = f.required ? ' <b class="req">*</b>' : ''; const v = prefillVal(f, p);
    switch (f.type) {
      case 'section': return `<h3 class="fsec">${esc(f.label)}</h3>`;
      case 'signature': return `<div class="f"><span class="sm mut">${esc(f.label)}${rq}</span><input type="text" name="__signer" placeholder="שם החותם" value="${esc(S.me.full_name)}" style="margin-bottom:6px"><canvas class="sigpad" data-sig="${f.key}"></canvas><button type="button" class="btn s" data-clr="${f.key}">נקה חתימה</button></div>`;
      case 'checkbox': return `<label class="chk"><input type="checkbox" name="${f.key}"> ${esc(f.label)}${rq}</label>`;
      case 'textarea': return `<label class="f"><span>${esc(f.label)}${rq}</span><textarea name="${f.key}" ${f.required ? 'required' : ''}>${esc(v)}</textarea></label>`;
      case 'select': return `<label class="f"><span>${esc(f.label)}${rq}</span><select name="${f.key}"><option value=""></option>${(f.options || []).map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
      case 'radio': return `<div class="f"><span class="sm mut">${esc(f.label)}${rq}</span><div class="opts">${(f.options || []).map((o) => `<label class="opt"><input type="radio" name="${f.key}" value="${esc(o)}" ${String(o) === String(v) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div></div>`;
      case 'multi': return `<div class="f"><span class="sm mut">${esc(f.label)}${rq}</span><div class="opts">${(f.options || []).map((o) => `<label class="opt"><input type="checkbox" name="${f.key}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('')}</div></div>`;
      case 'table': return `<div class="f ftbl"><span class="sm mut">${esc(f.label)}</span><div class="scroll-x"><table class="t tin"><tr><th></th>${f.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>
        ${f.rows.map((r, ri) => `<tr><th>${esc(r)}</th>${f.cols.map((c, ci) => `<td><input type="text" name="${f.key}__${ri}__${ci}"></td>`).join('')}</tr>`).join('')}</table></div></div>`;
      default: return `<label class="f"><span>${esc(f.label)}${rq}</span><input type="${f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}" step="any" name="${f.key}" value="${esc(v)}" ${f.required ? 'required' : ''}></label>`;
    }
  }
  function formModal(project, tpl) {
    const sigs = {};
    modal(`<h2>${esc(tpl.name)}</h2><p class="sm mut"><span class="mono">${esc(project.catalog)}</span> · ${esc(project.name)}${tpl.client_sign ? ' · <span class="pill info">יישלח לאישור הלקוח בפורטל</span>' : ''}</p>
      <form id="ff">${tpl.fields.map((f) => fieldInput(f, project)).join('')}<button class="btn p big">שמירת טופס</button></form>`, (el, close) => {
      el.classList.add('wide');
      el.querySelectorAll('[data-sig]').forEach((c) => { sigs[c.dataset.sig] = mountSig(c); });
      el.querySelectorAll('[data-clr]').forEach((b) => (b.onclick = () => sigs[b.dataset.clr].clear()));
      el.querySelector('#ff').onsubmit = async (e) => {
        e.preventDefault(); const fd = new FormData(e.target); const out = {};
        for (const f of tpl.fields) {
          if (['signature', 'section'].includes(f.type)) continue;
          if (f.type === 'checkbox') out[f.key] = fd.has(f.key);
          else if (f.type === 'multi') out[f.key] = fd.getAll(f.key);
          else if (f.type === 'table') out[f.key] = f.rows.map((r, ri) => f.cols.map((c, ci) => fd.get(`${f.key}__${ri}__${ci}`) || ''));
          else out[f.key] = fd.get(f.key) ?? '';
          if (f.required && (out[f.key] === '' || out[f.key] === false || (Array.isArray(out[f.key]) && !out[f.key].length))) return toast(`חובה למלא: ${f.label}`, true);
        }
        const sigF = tpl.fields.find((f) => f.type === 'signature'); let signature = null;
        if (sigF) { signature = sigs[sigF.key].get(); if (sigF.required && !signature) return toast('נדרשת חתימה', true); }
        await guarded(() => API.submitForm({ project_id: project.id, template_id: tpl.id, template_name: tpl.name, data: out, signer_name: fd.get('__signer') || S.me.full_name, signature }), tpl.client_sign ? 'הטופס נשמר ונשלח לאישור הלקוח' : 'הטופס נשמר');
        if (tpl.code === 'F01_ORDER' && out.order_no) await API.updateProject(project.id, { order_no: out.order_no });
        close(); go(`#/p/${project.id}/forms`);
      };
    });
  }
  function formViewModal(project, f, tpl) {
    const fields = tpl ? tpl.fields : Object.keys(f.data || {}).map((k) => ({ key: k, label: k, type: 'text' }));
    modal(`<h2>${esc(f.template_name)}</h2><p class="xs mut">מולא ע"י ${esc(f.created_by_name || pname(f.created_by))} · ${fmtDT(f.created_at)}</p>
      <div class="formro">${renderFormRO(fields, f.data)}</div>
      <div class="sigs2">${f.signature ? `<div><div class="xs mut">חתימת יאגו</div><img class="sigimg" src="${esc(f.signature)}"><b>${esc(f.signer_name || '')}</b></div>` : ''}
        ${f.client_signature ? `<div><div class="xs mut">אישור לקוח</div><img class="sigimg" src="${esc(f.client_signature)}"><b>${esc(f.client_signer || '')}</b> · ${fmtD(f.client_signed_at)}</div>` : (tpl && tpl.client_sign ? '<div class="pill warn">ממתין לאישור הלקוח בפורטל</div>' : '')}</div>
      <div class="row" style="margin-top:10px"><a class="btn p" href="#/form/${project.id}/${f.id}">🖨️ הדפסה / PDF</a></div>`, (el) => el.classList.add('wide'));
  }

  async function tabForms(box, d) {
    const tpls = (await API.listFormTemplates()).filter((t) => t.active).sort((a, b) => (a.stage_no || 9) - (b.stage_no || 9));
    box.innerHTML = `<div class="card"><h2>מילוי טופס חדש</h2><div class="row">${tpls.map((t) => `<button class="btn" data-t="${t.id}">📋 ${esc(t.name)}<span class="xs mut">${t.stage_no ? ' · ' + STAGES[t.stage_no - 1].name : ''}</span></button>`).join('')}</div></div>
      <div class="card"><h2>טפסים שמולאו (${d.forms.length})</h2>
      ${d.forms.length ? d.forms.map((f) => { const t = tpls.find((x) => x.id === f.template_id); return `<div class="frow" data-v="${f.id}"><span class="nm"><b>${esc(f.template_name)}</b><br><span class="xs mut">${esc(f.signer_name || '')} · ${fmtDT(f.created_at)}</span></span>
        ${f.signature ? '<span class="pill ok">✍️ חתום</span>' : ''}${t && t.client_sign ? (f.client_signer ? `<span class="pill ok">✓ לקוח: ${esc(f.client_signer)}</span>` : '<span class="pill warn">ממתין ללקוח</span>') : ''}<button class="btn s">צפייה</button></div>`; }).join('') : '<div class="empty">עדיין לא מולאו טפסים</div>'}</div>`;
    box.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => formModal(d.project, tpls.find((t) => t.id === b.dataset.t))));
    box.querySelectorAll('[data-v]').forEach((r) => (r.onclick = () => { const f = d.forms.find((x) => x.id === r.dataset.v); formViewModal(d.project, f, tpls.find((t) => t.id === f.template_id)); }));
  }
  async function viewFormPrint(pid, fid) {
    shell('dash');
    const d = await API.getProject(pid); const f = d.forms.find((x) => x.id === fid);
    const tpl = (await API.listFormTemplates()).find((t) => t.id === f.template_id);
    const p = d.project;
    app.innerHTML = `<div class="row noprint" style="margin-bottom:10px"><a class="btn" href="#/p/${pid}/forms">→ חזרה</a><span class="sp"></span><button class="btn p" data-print>🖨️ הדפסה / PDF</button></div>
      <div class="report">${letterhead(p)}<h1>${esc(f.template_name)} — <span class="mono">${esc(p.catalog)}</span></h1>
      <table class="t"><tr><th>פרויקט / לוח</th><td>${esc(p.name)}</td><th>לקוח</th><td>${esc(p.client_company || p.client_name || '')}</td></tr></table>
      <div class="formro print">${renderFormRO(tpl ? tpl.fields : [], f.data)}</div>
      <div class="sigs"><div><div class="xs mut">מאשר (יאגו)</div>${f.signature ? `<img class="sigimg" src="${esc(f.signature)}">` : ''}<div><b>${esc(f.signer_name || '')}</b></div><div class="xs">${fmtD(f.created_at)}</div></div>
        <div><div class="xs mut">אישור הלקוח</div>${f.client_signature ? `<img class="sigimg" src="${esc(f.client_signature)}"><div><b>${esc(f.client_signer)}</b></div><div class="xs">${fmtD(f.client_signed_at)}</div>` : '<div class="xs mut">טרם אושר</div>'}</div></div>
      <div class="foot"><span>${esc(C.COMPANY.name)} · ח.פ ${esc(C.COMPANY.hp)}</span><span>הופק ${fmtDT(nowISO())}</span></div></div>`;
  }

  // ---------- תוכניות ----------
  function planUploadModal(project, presetType) {
    modal(`<h2>📐 העלאת תוכנית</h2><p class="sm mut">${esc(project.catalog)} · נשמרת בתיקיית 02_תכנון בדרייב</p>
      <label class="f"><span>סוג התוכנית</span><select id="pt">${PLAN_TYPES.map(([k, v]) => `<option value="${k}" ${k === presetType ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
      <label class="f"><span>מהדורה (ריק = הבאה בתור: A, B, C…)</span><input type="text" id="pr" maxlength="10" placeholder="אוטומטי"></label>
      <label class="f"><span>קובץ (PDF / DWG)</span><input type="file" id="pf" accept=".pdf,.dwg,.dxf,image/*"></label>
      <label class="f"><span>הערה / מה השתנה</span><input type="text" id="pn"></label>
      <label class="chk"><input type="checkbox" id="ps" checked> לשלוח מיד לאישור הלקוח בפורטל</label>
      <div id="pp" class="sm mut"></div><button class="btn p big" id="pok">העלאה</button>`, (el, close) => {
      el.querySelector('#pok').onclick = async () => {
        const file = el.querySelector('#pf').files[0]; if (!file) return toast('לא נבחר קובץ', true);
        const btn = el.querySelector('#pok'); btn.disabled = true; el.querySelector('#pp').textContent = 'מעלה…';
        try {
          const pl = await API.uploadPlan(project, file, { plan_type: el.querySelector('#pt').value, rev: el.querySelector('#pr').value, note: el.querySelector('#pn').value });
          if (el.querySelector('#ps').checked) await API.setPlanStatus(pl.id, 'sent');
          toast(el.querySelector('#ps').checked ? 'התוכנית הועלתה ונשלחה לאישור הלקוח' : 'התוכנית הועלתה'); close(); go(`#/p/${project.id}/plans`);
        } catch (e) { toast(e.message, true); btn.disabled = false; el.querySelector('#pp').textContent = ''; }
      };
    });
  }
  async function openPlan(d, pl) {
    const f = d.files.find((x) => x.id === pl.file_id);
    try { const u = f ? await API.fileUrl(f) : await API.clientFileUrl(null, pl.file_id); openFile(u, { display_name: pl.display_name, mime: (f && f.mime) || 'application/pdf' }); } catch (e) { toast(e.message, true); }
  }
  async function tabPlans(box, d) {
    const canPlan = ['admin', 'designer', 'production_manager', 'sales'].includes(S.me.role);
    const plans = d.plans || [];
    box.innerHTML = `<div class="row" style="margin-bottom:10px">${canPlan ? '<button class="btn p" id="np">📐 העלאת תוכנית</button>' : ''}<span class="sp"></span>
      <span class="sm mut">תוכנית שאושרה ע"י הלקוח מסומנת "לייצור" ומופיעה לצוות בשלב הייצור</span></div>
      ${PLAN_TYPES.map(([k, label]) => {
        const list = plans.filter((x) => x.plan_type === k);
        const prod = list.find((x) => x.status === 'production');
        return `<div class="card"><div class="row"><h2 style="margin:0">${esc(label)}</h2><span class="sp"></span>${prod ? `<span class="pill ok">לייצור: מהדורה ${esc(prod.rev)}</span>` : '<span class="pill">אין מהדורה מאושרת</span>'}
          ${canPlan ? `<button class="btn s" data-new="${k}">➕ מהדורה</button>` : ''}</div>
          ${list.length ? list.map((x) => `<div class="frow" data-pl="${esc(x.id)}"><span class="pill mono">${esc(x.rev)}</span><span class="nm">${esc(x.display_name || '')}<br>
            <span class="xs mut">${esc(x.uploaded_by || '')} · ${fmtDT(x.created_at)}${x.note ? ' · ' + esc(x.note) : ''}</span>
            ${x.approved_by ? `<br><span class="xs" style="color:${x.status === 'rejected' ? 'var(--bad)' : 'var(--ok)'}">${x.status === 'rejected' ? '↩' : '✓'} ${esc(x.approved_by)} · ${fmtDT(x.approved_at)}${x.client_note ? ' — ' + esc(x.client_note) : ''}</span>` : ''}</span>
            ${pill(PLS[x.status])}<button class="btn s" data-a="open">📄</button>
            ${canPlan && x.status === 'draft' ? '<button class="btn s a" data-a="send">שליחה ללקוח</button>' : ''}
            ${canPlan && ['draft', 'sent', 'rejected'].includes(x.status) ? '<button class="btn s" data-a="prod">אישור פנימי לייצור</button>' : ''}
            ${canPlan && x.status === 'sent' ? '<button class="btn s" data-a="draft">ביטול שליחה</button>' : ''}</div>`).join('') : '<div class="empty sm">לא הועלו תוכניות</div>'}</div>`;
      }).join('')}`;
    const np = box.querySelector('#np'); if (np) np.onclick = () => planUploadModal(d.project);
    box.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => planUploadModal(d.project, b.dataset.new)));
    box.querySelectorAll('[data-pl]').forEach((row) => {
      const pl = plans.find((x) => x.id === row.dataset.pl);
      row.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
        const a = b.dataset.a;
        if (a === 'open') return openPlan(d, pl);
        if (a === 'send') await guarded(() => API.setPlanStatus(pl.id, 'sent'), 'נשלח לאישור הלקוח');
        if (a === 'draft') await guarded(() => API.setPlanStatus(pl.id, 'draft'));
        if (a === 'prod') {
          const ok = await confirmBox(`לסמן את ${PLAN_T[pl.plan_type]} מהדורה ${pl.rev} כ"לייצור" בלי חתימת לקוח בפורטל? (למשל אישור שהתקבל במייל)`); if (!ok) return;
          await guarded(() => API.setPlanStatus(pl.id, 'production', 'אישור פנימי'), 'סומן לייצור');
        }
        reload();
      }));
    });
  }

  // ---------- בדיקת לוח ----------
  function evalValue(item, value) {
    const v = num(value); if (isNaN(v)) return null;
    if (item.min != null && item.min !== '' && v < +item.min) return 'fail';
    if (item.max != null && item.max !== '' && v > +item.max) return 'fail';
    return 'pass';
  }

  async function tabTest(box, d) {
    const draft = d.tests.find((t) => t.status === 'draft');
    const done = d.tests.filter((t) => t.status === 'completed');
    if (draft) return testEditor(box, d, draft);
    const tpls = (await API.listTestTemplates()).filter((t) => t.active);
    box.innerHTML = `
      ${canTest() ? `<div class="card"><h2>בדיקה חדשה</h2><div class="row"><select id="tt" style="flex:1">${tpls.map((t) => `<option value="${t.id}">${esc(t.name)} (${t.items.length} סעיפים${t.phases ? ', ' + t.phases.length + ' שלבים' : ''})</option>`).join('')}</select>
        <button class="btn p" id="ts">▶ התחלת בדיקה</button></div><p class="sm mut">טופס T303: בדיקה אחת שממולאת ב-3 שלבים — בסיום ההרכבה, בסיום החיווט ובבדיקה הסופית. ניתן לפתוח אותה כבר בשלב הייצור.</p></div>` : ''}
      <div class="card"><h2>בדיקות שהושלמו</h2>${done.length ? done.map((t) => `<div class="frow"><span class="nm"><b>${esc(t.template_name || 'בדיקת לוח')}</b><br><span class="xs mut">${fmtD(t.test_date)} · ${esc(t.tester_name || '')}</span></span>
        ${pill(CONCL[t.conclusion] || ['—', ''])}${t.pdf_file_id ? '<span class="pill ok">📄 חתום</span>' : t.pm_signed_at ? '<span class="pill warn">ממתין למנהל המפעל</span>' : '<span class="pill warn">ממתין למנהל ייצור</span>'}${t.client_signature ? '<span class="pill ok">✍️ לקוח אישר</span>' : ''}
        <a class="btn s p" href="#/report/${d.project.id}/${t.id}">📄 דוח</a></div>`).join('') : '<div class="empty">טרם בוצעה בדיקה</div>'}</div>`;
    const ts = box.querySelector('#ts');
    if (ts) ts.onclick = async () => {
      const tpl = tpls.find((t) => t.id === box.querySelector('#tt').value);
      await guarded(() => API.createTest(d.project.id, tpl));
      const st = d.stages[5]; if (!tpl.phases && st.status === 'pending') await API.updateStage(d.project.id, 6, { status: 'in_progress', started_at: nowISO() }, 'התחלת שלב: בדיקות');
      reload();
    };
  }

  function phaseEditor(box, d, t) {
    const snap = t.template_snapshot; const items = snap.items; const phases = snap.phases;
    const R = t.results || {}; t.results = R; R._phases = R._phases || {};
    const editable = canTest();
    const appl = (i, ph) => !(i.skip || []).includes(ph);
    const firstOpen = (phases.find((ph) => !R._phases[ph.key]) || phases[phases.length - 1]).key;
    let cur = S.testPhase && S.testPhaseTest === t.id && phases.some((p) => p.key === S.testPhase) ? S.testPhase : firstOpen;
    const save = debounce(() => API.saveTest(t.id, { results: R, test_date: t.test_date }).catch((e) => toast('שמירה נכשלה: ' + e.message, true)), 600);
    const st = (ph) => { const a = items.filter((i) => appl(i, ph)); return { total: a.length, done: a.filter((i) => R[i.id]?.[ph]).length, fail: a.filter((i) => R[i.id]?.[ph] === 'fail').length }; };
    const MK = { pass: '✓', fail: '✗', na: '—' };
    const chip = (i, ph) => (!appl(i, ph.key) ? `<span class="ph skip" title="${esc(ph.label)}: לא רלוונטי"></span>` : `<span class="ph ${R[i.id]?.[ph.key] || ''}" title="${esc(ph.label)}">${MK[R[i.id]?.[ph.key]] || ''}</span>`);
    const sections = [...new Set(items.map((i) => i.section))];
    const draw = () => {
      const phase = phases.find((p) => p.key === cur); const isFinal = cur === phases[phases.length - 1].key; const s0 = st(cur); const signed = R._phases[cur];
      box.innerHTML = `<div class="card phbar"><div class="row"><b>🔍 ${esc(t.template_name)}</b><span class="pill warn">נשמר אוטומטית</span><span class="sp"></span>
          <span class="sm">תאריך <input type="date" id="tdt" value="${t.test_date || today()}" style="width:auto" ${editable ? '' : 'disabled'}></span></div>
        <div class="phtabs">${phases.map((ph) => { const x = st(ph.key); const sg = R._phases[ph.key]; return `<button class="phtab ${ph.key === cur ? 'on' : ''} ${sg ? 'signed' : ''}" data-ph="${ph.key}">
          <b>${sg ? '✓ ' : ''}${esc(ph.label)}</b><small>${x.done}/${x.total}${x.fail ? ` · <span style="color:var(--bad)">${x.fail} ✗</span>` : ''}</small>${sg ? `<small>${esc(sg.by)} · ${fmtD(sg.at)}</small>` : ''}</button>`; }).join('')}</div>
        ${editable ? `<div class="row" style="margin-top:8px"><button class="btn s" id="allok">✓ סמן את הנותרים כתקין (${esc(phase.label)})</button><span class="sp"></span>
          ${isFinal ? '<button class="btn a" id="fin">✓ סיום הבדיקה וחתימה</button>' : `<button class="btn p" id="phdone">${signed ? 'עדכון חתימת שלב' : '✓ סיום שלב ' + esc(phase.label)}</button>`}</div>` : ''}
        <div class="xs mut" style="margin-top:4px">עמודות: ${phases.map((p) => esc(p.label)).join(' · ')} — משבצת אפורה = לא רלוונטי לשלב</div></div>
        ${sections.map((sec) => `<div class="card"><h3>${esc(sec)}</h3>${items.filter((i) => i.section === sec).map((i) => {
          const r = R[i.id] || {}; const ok = appl(i, cur); const res = r[cur];
          const fieldVal = r.value ?? (i.prefill ? (d.project[i.prefill] || '') : '');
          return `<div class="titem ph3" data-i="${esc(i.id)}"><span class="id">${esc(i.id)}</span>
            <div>${esc(i.text)}${i.field || i.type === 'value' ? `<div class="val" style="margin-top:4px"><input type="text" class="fv" value="${esc(fieldVal)}" placeholder="${esc(i.field || 'ערך')}" ${editable ? '' : 'disabled'}><span class="sm">${esc(i.unit || '')}</span>${i.type === 'value' ? `<span class="xs mut">${i.max != null ? 'מקס׳ ' + i.max : ''}${i.min != null ? ' מינ׳ ' + i.min : ''}</span>` : ''}</div>` : ''}
              <div class="chips">${phases.map((ph) => chip(i, ph)).join('')}</div></div>
            <div class="ctl">${ok ? `<span class="seg">${[['pass', '✓'], ['fail', '✗'], ['na', 'N/A']].map(([k, l]) => `<button type="button" data-r="${k}" class="${k} ${res === k ? 'on' : ''}" ${editable ? '' : 'disabled'}>${l}</button>`).join('')}</span>` : '<span class="xs mut">לא רלוונטי לשלב זה</span>'}</div>
            <input type="text" class="note" placeholder="${res === 'fail' ? 'תיאור הליקוי (ייפתח כהערה לתיקון)' : 'הערה'}" value="${esc(r.note || '')}" ${res === 'fail' || r.note ? '' : 'hidden'} ${editable ? '' : 'disabled'}></div>`;
        }).join('')}</div>`).join('')}`;
      box.querySelector('#tdt').onchange = (e) => { t.test_date = e.target.value; save(); };
      box.querySelectorAll('[data-ph]').forEach((b) => (b.onclick = () => { cur = b.dataset.ph; S.testPhase = cur; S.testPhaseTest = t.id; draw(); }));
      box.querySelectorAll('.titem').forEach((el) => {
        const it = items.find((x) => x.id === el.dataset.i); const note = el.querySelector('.note');
        const setR = (res) => { R[it.id] = { ...(R[it.id] || {}), [cur]: res }; el.querySelectorAll('[data-r]').forEach((b) => b.classList.toggle('on', b.dataset.r === res));
          note.hidden = !(res === 'fail' || note.value); if (res === 'fail') note.focus();
          el.querySelector('.chips').innerHTML = phases.map((ph) => chip(it, ph)).join(''); save(); updTabs(); };
        el.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => setR(b.dataset.r)));
        const fv = el.querySelector('.fv');
        if (fv) fv.oninput = () => { R[it.id] = { ...(R[it.id] || {}), value: fv.value }; if (it.type === 'value' && appl(it, cur)) { const ev = evalValue(it, fv.value); if (ev) return setR(ev); } save(); };
        note.oninput = () => { R[it.id] = { ...(R[it.id] || {}), note: note.value }; save(); };
      });
      const updTabs = () => box.querySelectorAll('[data-ph]').forEach((b) => { const x = st(b.dataset.ph); b.querySelector('small').innerHTML = `${x.done}/${x.total}${x.fail ? ` · <span style="color:var(--bad)">${x.fail} ✗</span>` : ''}`; });
      const allok = box.querySelector('#allok');
      if (allok) allok.onclick = () => { items.forEach((i) => { if (appl(i, cur) && !R[i.id]?.[cur] && i.type !== 'value') R[i.id] = { ...(R[i.id] || {}), [cur]: 'pass' }; }); save(); draw(); };
      const pd = box.querySelector('#phdone');
      if (pd) pd.onclick = () => finishPhase(d, t, items, R, phase, appl);
      const fin = box.querySelector('#fin');
      if (fin) fin.onclick = () => {
        const unsigned = phases.slice(0, -1).filter((p) => !R._phases[p.key]).map((p) => p.label);
        finishTest(d, t, items.filter((i) => appl(i, cur)), R, { key: cur, label: phase.label, unsigned });
      };
    };
    draw();
  }

  function finishPhase(d, t, items, R, phase, appl) {
    const list = items.filter((i) => appl(i, phase.key));
    const missing = list.filter((i) => !R[i.id]?.[phase.key]); const fails = list.filter((i) => R[i.id]?.[phase.key] === 'fail');
    modal(`<h2>✓ סיום שלב ${esc(phase.label)}</h2>
      ${missing.length ? `<p style="color:var(--bad)">⚠️ ${missing.length} סעיפים לא סומנו בשלב זה: ${missing.map((i) => i.id).join(', ')}</p>` : '<p>כל הסעיפים בשלב סומנו.</p>'}
      <p>${fails.length ? `<b>${fails.length}</b> ליקויים ייפתחו כהערות לתיקון (עמוד הליקויים בטופס).` : 'לא נמצאו ליקויים בשלב זה.'}</p>
      <label class="f"><span>שם הבודק בשלב</span><input type="text" id="pn" value="${esc(S.me.full_name)}"></label>
      <button class="btn p big" id="pok">חתימת שלב ${esc(phase.label)}</button>`, (el, close) => {
      el.querySelector('#pok').onclick = async () => {
        const rems = fails.map((i) => ({ ref: `${i.id} (${phase.label})`, i })).filter((x) => !d.remarks.some((r) => r.test_id === t.id && r.item_ref === x.ref))
          .map((x) => ({ project_id: d.project.id, test_id: t.id, item_ref: x.ref, description: R[x.i.id].note || x.i.text, severity: 'normal', status: 'open' }));
        R._phases[phase.key] = { by: el.querySelector('#pn').value.trim() || S.me.full_name, at: nowISO() };
        const ops = [...rems.map((r) => ['saveRemark', [r]]), ['saveTest', [t.id, { results: R, test_date: t.test_date || today() }]],
          ['log', [d.project.id, 'בדיקת לוח: שלב ' + phase.label + ' נחתם', fails.length ? fails.length + ' ליקויים' : 'תקין']]];
        close();
        bgSave(d, (dd) => { const tt = dd.tests.find((x) => x.id === t.id); tt.results = JSON.parse(JSON.stringify(R)); rems.forEach((r) => dd.remarks.unshift({ ...r, id: tmpId(), created_at: nowISO() })); }, ops, `שלב ${phase.label} נחתם ✓`);
      };
    });
  }

  function testEditor(box, d, t) {
    if (isPhased(t)) return phaseEditor(box, d, t);
    const items = t.template_snapshot || []; const R = t.results || {};
    const sections = [...new Set(items.map((i) => i.section))];
    const save = debounce(() => API.saveTest(t.id, { results: R, test_date: t.test_date }).catch((e) => toast('שמירה נכשלה: ' + e.message, true)), 600);
    const prog = () => { const n = items.filter((i) => R[i.id]?.result).length; const f = items.filter((i) => R[i.id]?.result === 'fail').length;
      box.querySelector('#tp').innerHTML = `${n}/${items.length} נבדקו${f ? ` · <b style="color:var(--bad)">${f} ליקויים</b>` : ''}`; };
    const editable = canTest();
    box.innerHTML = `<div class="card" style="position:sticky;top:58px;z-index:5"><div class="row"><b>🔍 ${esc(t.template_name || 'בדיקת לוח')}</b><span class="pill warn">טיוטה — נשמרת אוטומטית</span><span class="sp"></span>
        <span class="sm" id="tp"></span>${editable ? '<button class="btn a" id="fin">✓ סיום וחתימה</button>' : ''}</div>
        <div class="row sm" style="margin-top:6px">תאריך בדיקה <input type="date" id="tdt" value="${t.test_date || today()}" style="width:auto" ${editable ? '' : 'disabled'}><span>בודק: ${esc(t.tester_name || '')}</span>
        ${editable ? '<button class="btn s" id="allok">סמן את כל הלא-מסומנים כתקין</button>' : ''}</div></div>
      ${sections.map((sec) => `<div class="card"><h3>${esc(sec)}</h3>${items.filter((i) => i.section === sec).map((i) => {
        const r = R[i.id] || {};
        return `<div class="titem" data-i="${i.id}"><span class="id">${esc(i.id)}</span><div>${esc(i.text)}${i.type === 'value' ? `<div class="xs mut">${i.min != null && i.min !== '' ? 'מינ׳ ' + i.min + ' ' : ''}${i.max != null && i.max !== '' ? 'מקס׳ ' + i.max + ' ' : ''}${esc(i.unit || '')}</div>` : ''}</div>
          <div class="ctl row">${i.type === 'value' ? `<span class="val"><input type="text" inputmode="decimal" value="${esc(r.value || '')}" placeholder="ערך" ${editable ? '' : 'disabled'}><span class="sm">${esc(i.unit || '')}</span></span>` : ''}
            <span class="seg">${[['pass', '✓'], ['fail', '✗'], ['na', 'N/A']].map(([k, l]) => `<button type="button" data-r="${k}" class="${k} ${r.result === k ? 'on' : ''}" ${editable ? '' : 'disabled'}>${l}</button>`).join('')}</span></div>
          <input type="text" class="note" placeholder="${r.result === 'fail' ? 'תיאור הליקוי (יופיע כהערה לתיקון)' : 'הערה'}" value="${esc(r.note || '')}" ${r.result === 'fail' || r.note ? '' : 'hidden'} ${editable ? '' : 'disabled'}></div>`;
      }).join('')}</div>`).join('')}`;
    prog();
    box.querySelector('#tdt').onchange = (e) => { t.test_date = e.target.value; save(); };
    box.querySelectorAll('.titem').forEach((el) => {
      const it = items.find((x) => x.id === el.dataset.i); const note = el.querySelector('.note');
      const setR = (res) => { R[it.id] = { ...(R[it.id] || {}), result: res }; el.querySelectorAll('[data-r]').forEach((b) => b.classList.toggle('on', b.dataset.r === res)); note.hidden = !(res === 'fail' || note.value); if (res === 'fail') { note.placeholder = 'תיאור הליקוי (יופיע כהערה לתיקון)'; note.focus(); } prog(); save(); };
      el.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => setR(b.dataset.r)));
      const vi = el.querySelector('.val input');
      if (vi) vi.oninput = () => { R[it.id] = { ...(R[it.id] || {}), value: vi.value }; const ev = evalValue(it, vi.value); if (ev) setR(ev); else save(); };
      note.oninput = () => { R[it.id] = { ...(R[it.id] || {}), note: note.value }; save(); };
    });
    const allok = box.querySelector('#allok');
    if (allok) allok.onclick = () => { items.forEach((i) => { if (!R[i.id]?.result && i.type !== 'value') R[i.id] = { ...(R[i.id] || {}), result: 'pass' }; }); save(); setTimeout(reload, 700); };
    const fin = box.querySelector('#fin');
    if (fin) fin.onclick = () => finishTest(d, t, items, R);
  }

  function finishTest(d, t, items, R, ph) {
    const res = (i) => (ph ? R[i.id]?.[ph.key] : R[i.id]?.result);
    const missing = items.filter((i) => !res(i));
    const fails = items.filter((i) => res(i) === 'fail');
    const sugg = fails.length ? 'pass_remarks' : 'pass';
    modal(`<h2>סיום בדיקה וחתימת בודק</h2>
      ${ph && ph.unsigned.length ? `<p style="color:var(--warn)">⚠️ שלבים שלא נחתמו: ${ph.unsigned.map(esc).join(', ')}</p>` : ''}
      ${missing.length ? `<p style="color:var(--bad)">⚠️ ${missing.length} סעיפים לא סומנו: ${missing.map((i) => i.id).join(', ')}</p>` : ''}
      <p>${fails.length ? `נמצאו <b>${fails.length}</b> ליקויים — ייפתחו אוטומטית כהערות לתיקון.` : 'לא נמצאו ליקויים.'}</p>
      <label class="f"><span>מסקנה</span><select id="fc">${Object.entries(CONCL).map(([k, v]) => `<option value="${k}" ${k === sugg ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
      <label class="f"><span>סיכום הבדיקה</span><textarea id="fsm">${esc(fails.length ? 'הלוח נבדק בבדיקה שגרתית לפי IEC 61439. נמצאו הערות לתיקון כמפורט.' : 'הלוח נבדק בבדיקה שגרתית לפי IEC 61439 ונמצא תקין.')}</textarea></label>
      <label class="chk"><input type="checkbox" id="fst" ${fails.length ? '' : 'checked'}> לסמן את שלב "בדיקות" כהושלם</label>
      <label class="f"><span>שם הבודק</span><input type="text" id="fn" value="${esc(S.me.full_name)}"></label>
      <canvas class="sigpad" id="fsg"></canvas><button class="btn s" id="fclr">נקה</button>
      <div class="row" style="margin-top:12px"><button class="btn p" id="fok">✓ סיום הבדיקה</button></div>`, (el, close) => {
      const sig = mountSig(el.querySelector('#fsg'));
      el.querySelector('#fclr').onclick = () => sig.clear();
      el.querySelector('#fok').onclick = async () => {
        const img = sig.get(); if (!img) return toast('נדרשת חתימת בודק', true);
        el.querySelector('#fok').disabled = true;
        await guarded(async () => {
          const ops = [];
          for (const i of fails) {
            const ref = ph ? `${i.id} (${ph.label})` : i.id;
            if (!d.remarks.some((r) => r.test_id === t.id && r.item_ref === ref))
              ops.push(['saveRemark', [{ project_id: d.project.id, test_id: t.id, item_ref: ref, description: R[i.id].note || i.text, severity: 'normal', status: 'open' }]]);
          }
          if (ph) R._phases[ph.key] = { by: el.querySelector('#fn').value, at: nowISO() };
          const sig = window.YMedia ? await window.YMedia.smallSig(img) : img;
          ops.push(['saveTest', [t.id, { results: R, status: 'completed', conclusion: el.querySelector('#fc').value, summary: el.querySelector('#fsm').value,
            tester_name: el.querySelector('#fn').value, tester_signature: sig, completed_at: nowISO(), test_date: t.test_date || today() }]]);
          if (el.querySelector('#fst').checked) ops.push(['updateStage', [d.project.id, 6, { status: 'done', completed_at: nowISO() }, 'סיום שלב: בדיקות']]);
          await API.batch(ops);
        }, 'הבדיקה הושלמה ונחתמה');
        close(); location.hash = `#/report/${d.project.id}/${t.id}`;
      };
    });
  }

  // ---------- הערות בדיקה ----------
  async function tabRemarks(box, d) {
    box.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn" id="nr">➕ הערה ידנית</button><span class="sp"></span>
      <span class="sm">${d.remarks.filter((r) => r.status === 'open').length} פתוחות · ${d.remarks.filter((r) => r.status === 'fixed').length} ממתינות לאימות · ${d.remarks.filter((r) => r.status === 'verified').length} אומתו</span></div>
      ${d.remarks.length ? d.remarks.map((r) => `<div class="card flat" data-r="${r.id}"><div class="row">${r.item_ref ? `<span class="mono pill">${esc(r.item_ref)}</span>` : ''}${pill(RST[r.status])}<span class="pill">${SEV[r.severity]}</span><span class="sp"></span><span class="xs mut">${fmtD(r.created_at)}</span></div>
        <div style="margin:6px 0"><b>${esc(r.description)}</b></div>
        ${r.fix_note ? `<div class="sm" style="color:var(--ok)">🔧 ${esc(r.fix_note)} — ${esc(r.fixed_by || '')} ${fmtDT(r.fixed_at)}</div>` : ''}
        ${r.verified_by ? `<div class="sm" style="color:var(--ok)">✓ אומת ע"י ${esc(r.verified_by)} ${fmtDT(r.verified_at)}</div>` : ''}
        <div class="row" style="margin-top:6px">${r.status === 'open' ? '<button class="btn s p" data-a="fix">🔧 דיווח תיקון</button>' : ''}
          ${r.status === 'fixed' && canTest() ? '<button class="btn s p" data-a="ver">✓ אימות תיקון</button>' : ''}
          ${r.status !== 'open' && (canTest() || isMgr()) ? '<button class="btn s" data-a="reo">פתיחה מחדש</button>' : ''}</div></div>`).join('') : '<div class="card empty">אין הערות בדיקה</div>'}`;
    box.querySelector('#nr').onclick = () => modal(`<h2>הערה חדשה</h2><label class="f"><span>תיאור</span><textarea id="rd"></textarea></label>
      <label class="f"><span>חומרה</span><select id="rs">${Object.entries(SEV).map(([k, v]) => `<option value="${k}" ${k === 'normal' ? 'selected' : ''}>${v}</option>`).join('')}</select></label><button class="btn p" id="rok">שמירה</button>`, (el, close) => {
      el.querySelector('#rok').onclick = async () => {
        const desc = el.querySelector('#rd').value.trim(); if (!desc) return;
        const t = d.tests.find((x) => x.status === 'completed') || d.tests[0];
        const r = { project_id: d.project.id, test_id: t ? t.id : null, description: desc, severity: el.querySelector('#rs').value, status: 'open' };
        close(); bgSave(d, (dd) => dd.remarks.unshift({ ...r, id: tmpId(), created_at: nowISO(), created_by_name: S.me.full_name }), [['saveRemark', [r]]], 'נשמר');
      };
    });
    box.querySelectorAll('[data-r]').forEach((el) => {
      const r = d.remarks.find((x) => x.id === el.dataset.r);
      const remUpd = (patch, ok) => {
        if (String(r.id).startsWith('tmp')) return toast('ההערה עדיין נשמרת — נסו שוב בעוד רגע');
        return bgSave(d, (dd) => Object.assign(dd.remarks.find((x) => x.id === r.id), patch), [['saveRemark', [{ id: r.id, project_id: r.project_id, description: r.description, ...patch }]]], ok);
      };
      el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
        const a = b.dataset.a;
        if (a === 'fix') {
          modal(`<h2>דיווח תיקון</h2><p>${esc(r.description)}</p><label class="f"><span>מה בוצע</span><textarea id="fx"></textarea></label><button class="btn p" id="fok">שמירה</button>`, (el2, close) => {
            el2.querySelector('#fok').onclick = async () => {
              const fx = el2.querySelector('#fx').value.trim(); if (!fx) return toast('יש לתאר את התיקון', true);
              close(); remUpd({ status: 'fixed', fix_note: fx, fixed_by: S.me.full_name, fixed_at: nowISO() }, 'התיקון דווח');
            };
          });
          return;
        }
        if (a === 'ver') return remUpd({ status: 'verified', verified_by: S.me.full_name, verified_at: nowISO() }, 'אומת');
        if (a === 'reo') return remUpd({ status: 'open', verified_by: null, verified_at: null });
      }));
    });
  }

  // ---------- פרטים וצוות ----------
  const PFIELDS = [
    ['name', 'שם הפרויקט / הלוח', 'text', true], ['client_company', 'חברת לקוח', 'text'], ['client_name', 'איש קשר', 'text'],
    ['client_phone', 'טלפון לקוח (לכניסה לאפליקציה)', 'tel', true], ['client_email', 'אימייל לקוח', 'email'], ['site', 'אתר / כתובת', 'text'],
    ['panel_type', 'סוג לוח', 'list:לוח חלוקה ראשי LV|לוח משנה|לוח בקרה ופיקוד|לוח קבלים APFC|לוח MV|לוח סולארי AC|לוח מנועים MCC|אחר'],
    ['rated_current', 'זרם נקוב In (A)', 'number'], ['icw_ka', 'Icw (kA)', 'number'], ['ip_rating', 'דרגת הגנה IP', 'text'],
    ['enclosure', 'מבנה', 'text'], ['standard', 'תקן', 'text'], ['form_sep', 'רמת מידור', 'list:Form1|Form2a|Form2b|Form3a|Form3b|Form4a|Form4b'], ['order_no', 'מספר הזמנת לקוח', 'text'], ['due_date', 'מועד אספקה', 'date'],
  ];
  function pfieldsHTML(p) {
    return `<div class="grid g3">${PFIELDS.map(([k, l, t, req]) => {
      const v = p[k] ?? '';
      if (t.startsWith('list:')) return `<label class="f"><span>${l}</span><input type="text" name="${k}" list="dl-${k}" value="${esc(v)}"><datalist id="dl-${k}">${t.slice(5).split('|').map((o) => `<option value="${esc(o)}">`).join('')}</datalist></label>`;
      return `<label class="f"><span>${l}${req ? ' <b class="req">*</b>' : ''}</span><input type="${t}" name="${k}" value="${esc(v)}" ${req ? 'required' : ''} ${t === 'number' ? 'step="any"' : ''}></label>`;
    }).join('')}</div>`;
  }
  function readPFields(fd) {
    const o = {}; PFIELDS.forEach(([k, , t]) => { let v = fd.get(k); if (v === '' || v == null) v = null; else if (t === 'number') v = +v; o[k] = v; }); return o;
  }

  async function tabDetails(box, d) {
    const p = d.project; const team = teamPool(p.pm_id, d.members);
    box.innerHTML = `<form class="card" id="pf"><h2>פרטי הפרויקט</h2>${pfieldsHTML(p)}
      <div class="grid g2"><label class="f"><span>סטטוס פרויקט</span><select name="status" ${isMgr() ? '' : 'disabled'}>${Object.entries(PST).map(([k, v]) => `<option value="${k}" ${k === p.status ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>${pmField(p.pm_id)}</div>
      <label class="f"><span>הודעה ללקוח (מוצגת בראש פורטל הלקוח)</span><textarea name="client_message" rows="2">${esc(p.client_message || '')}</textarea></label>
      <label class="f"><span>הערות פנימיות</span><textarea name="notes" rows="2">${esc(p.notes || '')}</textarea></label>
      ${isMgr() ? '<button class="btn p">שמירה</button>' : ''}</form>
      <div class="card"><h2>צוות מוקצה</h2><p class="sm mut">עובדי ייצור, בודקים ורכש רואים רק פרויקטים שהוקצו להם. מנהל ייצור רואה את הפרויקטים שמשויכים אליו ומשבץ רק עובדים מהצוות שלו.</p>
        <div id="mem">${team.map((u) => teamChk(u, '', d.members.includes(u.id), !isMgr())).join('') || '<div class="mut sm">אין עובדים בצוות. מנהל המערכת משייך עובדים למנהל ישיר במסך ניהול ← עובדים.</div>'}</div>
        ${isMgr() ? '<button class="btn" id="msave">שמירת צוות</button>' : ''}</div>
      ${isMgr() ? '<div class="card" id="ctc"><h2>👤 אנשי קשר של הלקוח — כניסה לפורטל</h2><div class="loading">טוען…</div></div>' : ''}
      <div class="card"><h2>חתימות לקוח</h2>${d.signatures.length ? d.signatures.map((s) => `<div class="frow"><span class="nm">${{ order: 'אישור הזמנה', test: 'קבלת דוח בדיקה', delivery: 'קבלת לוח' }[s.kind]} — ${esc(s.signer_name)} · ${fmtDT(s.signed_at)}</span>${s.signature ? `<img class="sigimg" src="${s.signature}">` : ''}</div>`).join('') : '<div class="empty">אין חתימות לקוח</div>'}</div>
      ${isAdmin() ? '<div class="card"><h2 style="color:var(--bad)">אזור מסוכן</h2><button class="btn d" id="pdel">מחיקת פרויקט לצמיתות</button></div>' : ''}`;
    const pf = box.querySelector('#pf');
    pf.onsubmit = async (e) => {
      e.preventDefault(); const fd = new FormData(pf);
      const patch = { ...readPFields(fd), status: fd.get('status') || p.status, client_message: fd.get('client_message'), notes: fd.get('notes') };
      if (fd.has('pm_id')) patch.pm_id = fd.get('pm_id') || '';
      await guarded(() => API.updateProject(p.id, patch), 'נשמר'); reload();
    };
    const ms = box.querySelector('#msave');
    if (ms) ms.onclick = async () => { const ids = [...box.querySelectorAll('#mem input:checked')].map((i) => i.value); await guarded(() => API.setMembers(p.id, ids), 'הצוות עודכן'); };
    const ctc = box.querySelector('#ctc');
    if (ctc) {
      const drawC = async () => {
        const list = await API.listContacts(p.id).catch((e) => { ctc.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return null; }); if (!list) return;
        ctc.innerHTML = `<h2>👤 אנשי קשר של הלקוח — כניסה לפורטל</h2><p class="sm mut">כל איש קשר נכנס לפורטל עם הטלפון שלו + <b class="mono">${esc(p.catalog.slice(-4))}</b>, ומקבל ברכה בשמו.</p>
          ${list.map((c) => `<div class="frow"><span class="nm"><b>${esc(c.client_name || '')}</b> <span class="mono sm" style="direction:ltr">${esc(c.phone)}</span>${c.active === false ? ' <span class="pill bad">חסום</span>' : ''}</span><button class="btn s d" data-rc="${esc(c.id)}">הסרה</button></div>`).join('') || '<div class="empty">אין אנשי קשר</div>'}
          <form class="row" id="addc" style="margin-top:8px"><input name="n" placeholder="שם (למשל: אורי — מהנדס)" required style="flex:2;min-width:140px"><input name="ph" type="tel" placeholder="טלפון נייד" required style="flex:1;min-width:120px;direction:ltr"><button class="btn p">➕ הוספה</button></form>`;
        ctc.querySelector('#addc').onsubmit = async (e) => { e.preventDefault(); const f = e.target; await guarded(() => API.saveContact(p.id, { client_name: f.n.value.trim(), phone: f.ph.value.trim() }), 'איש הקשר נוסף'); drawC(); };
        ctc.querySelectorAll('[data-rc]').forEach((b) => (b.onclick = async () => { if (!(await confirmBox('להסיר את איש הקשר? הוא לא יוכל להיכנס לפורטל.'))) return; await guarded(() => API.removeContact(p.id, b.dataset.rc), 'הוסר'); drawC(); }));
      };
      drawC();
    }
    const del = box.querySelector('#pdel');
    if (del) del.onclick = async () => { if (await confirmBox(`למחוק לצמיתות את ${p.catalog} כולל כל הקבצים?`)) { await guarded(() => API.deleteProject(p.id), 'נמחק'); location.hash = '#/'; } };
  }

  async function tabLog(box, d) {
    box.innerHTML = `<div class="card">${d.log.length ? `<table class="t"><tr><th>מועד</th><th>משתמש</th><th>פעולה</th><th>פרטים</th></tr>${d.log.map((l) => `<tr><td class="xs">${fmtDT(l.created_at)}</td><td>${esc(l.user_name || '')}</td><td>${esc(l.action)}</td><td class="sm">${esc(l.details || '')}</td></tr>`).join('')}</table>` : '<div class="empty">אין רשומות</div>'}</div>`;
  }

  // =================================================================
  //  פרויקט חדש
  // =================================================================
  async function viewNew() {
    shell('new');
    if (!isMgr()) { app.innerHTML = '<div class="card empty">אין הרשאה לפתיחת פרויקט</div>'; return; }
    const team = teamPool(isPM() ? S.me.id : '');
    app.innerHTML = `<h1>פתיחת פרויקט / לוח חדש</h1>
      <form class="card" id="nf"><p class="sm mut">מספר קיטלוג יאגו (YG-שנה-חודש-מספר רץ) יוקצה אוטומטית בשמירה.</p>
      ${pfieldsHTML({ standard: 'IEC 61439-1/2', enclosure: 'Rittal VX25' })}
      <div class="grid g2">${pmField(isPM() ? S.me.id : '')}</div>
      <h3>צוות ייצור ובדיקה</h3>${team.map((u) => teamChk(u, 'm', false, false)).join('') || '<div class="mut sm">אין עובדים בצוות</div>'}
      <div class="row" style="margin-top:12px"><button class="btn p big" style="width:auto">יצירת פרויקט</button></div></form>`;
    app.querySelector('#nf').onsubmit = async (e) => {
      e.preventDefault(); const fd = new FormData(e.target);
      const data = readPFields(fd); if (fd.has('pm_id')) data.pm_id = fd.get('pm_id') || '';
      const p = await guarded(() => API.createProject(data, fd.getAll('m')), 'הפרויקט נוצר');
      S.cur = null; location.hash = `#/qr/${p.id}`;
    };
  }

  // =================================================================
  //  מדבקת QR
  // =================================================================
  async function viewQR(id) {
    shell('dash');
    const { project: p } = await API.getProject(id);
    const url = clientURL(p.catalog);
    app.innerHTML = `<div class="row noprint" style="margin-bottom:10px"><a class="btn" href="#/p/${p.id}">→ לפרויקט</a><span class="sp"></span>
      <button class="btn" id="sh">📲 שליחה ללקוח</button><button class="btn p" data-print>🖨️ הדפסת מדבקה</button></div>
      <div class="card noprint sm">מדבקה זו מודבקת על דלת הלוח. סריקה פותחת את פורטל הלקוח; הכניסה עם טלפון הלקוח + <b class="mono">${esc(p.catalog.slice(-4))}</b>.<br>קישור: <a href="${esc(url)}" class="mono" style="word-break:break-all">${esc(url)}</a></div>
      <div class="label"><div class="q">${qrSVG(url, 4)}</div><div class="t">
        <div><div style="font-weight:800;color:var(--g);font-size:13px">${esc(C.COMPANY.name)}</div><div class="xs">${esc(C.COMPANY.license_note)}</div></div>
        <div><div class="cat">${esc(p.catalog)}</div><div class="b" style="font-size:12px">${esc(p.name)}</div>
          <div class="xs">${p.rated_current ? 'In=' + p.rated_current + 'A ' : ''}${p.icw_ka ? 'Icw=' + p.icw_ka + 'kA ' : ''}${esc(p.ip_rating || '')}</div><div class="xs">${esc(p.standard || '')}</div></div>
        <div class="xs">סרקו למעקב ייצור ודוח בדיקה</div></div></div>`;
    app.querySelector('#sh').onclick = () => shareClient(p);
  }

  // =================================================================
  //  דוח בדיקה (לצוות וללקוח)
  // =================================================================
  function letterhead(p) {
    const logo = C.COMPANY.logo ? `<img src="${esc(C.COMPANY.logo)}" alt="">` : '<div class="logo">YG</div>';
    return `<div class="lh">${logo}<div style="flex:1"><div style="font-weight:800;font-size:16px;color:var(--g)">${esc(C.COMPANY.name)}</div>
        <div class="xs mut">ח.פ ${esc(C.COMPANY.hp)} · ${esc(C.COMPANY.address)}${C.COMPANY.phone ? ' · ' + esc(C.COMPANY.phone) : ''}${C.COMPANY.email ? ' · ' + esc(C.COMPANY.email) : ''}</div>
        <div class="xs mut">${esc(C.COMPANY.license_note)}</div></div>
        <div style="width:80px">${qrSVG(clientURL(p.catalog), 2)}</div></div>`;
  }
  const isPhased = (t) => t && t.template_snapshot && !Array.isArray(t.template_snapshot) && Array.isArray(t.template_snapshot.phases);

  const sigCell = (label, img, name, date) => `<div><div class="xs mut">${label}</div>${img ? `<img class="sigimg" src="${esc(img)}">` : ''}<div><b>${esc(name || '')}</b></div><div class="xs">${date ? fmtD(date) : '<span class="mut">טרם נחתם</span>'}</div></div>`;
  function sigBlock(t) {
    return `<div class="sigs sigs4">${sigCell('הבודק', t.tester_signature, t.tester_name, t.completed_at || t.test_date)}${sigCell('מנהל ייצור', t.pm_signature, t.pm_name, t.pm_signed_at)}${sigCell('מנהל המפעל — אישור סופי', t.fm_signature, t.fm_name, t.fm_signed_at)}${sigCell('אישור קבלה — לקוח', t.client_signature, t.client_signer, t.client_signed_at)}</div>`;
  }

  // ---------- הפקת PDF מהדוח (בדפדפן — נראה בדיוק כמו המסך) ----------
  function loadScript(src) {
    if (document.querySelector(`script[src="${src}"]`)) return Promise.resolve();
    return new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = () => rej(new Error('טעינת רכיב ה-PDF נכשלה')); document.head.appendChild(el); });
  }
  async function reportPdf(reportEl) {
    await loadScript('vendor/html2canvas.min.js'); await loadScript('vendor/jspdf.umd.min.js');
    const W = 794, MM = 194 / W, PAGE = Math.floor(281 / MM);   // A4, שוליים 8 מ"מ
    const host = document.createElement('div'); host.style.cssText = `position:fixed;left:-12000px;top:0;width:${W}px;background:#fff;z-index:-1`;
    document.body.appendChild(host);
    try {
      const src = reportEl.cloneNode(true); const groups = []; let cur = null;
      const newGroup = () => { cur = document.createElement('div'); cur.className = src.className; cur.style.cssText = 'max-width:none;width:100%;box-shadow:none;border-radius:0;margin:0'; groups.push(cur); host.appendChild(cur); };
      newGroup();
      [...src.childNodes].forEach((n) => { if (n.nodeType === 1 && n.classList.contains('pgbreak')) newGroup(); else cur.appendChild(n); });
      const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }); let first = true;
      for (const g of groups) {
        if (!g.textContent.trim() && !g.querySelector('img')) continue;
        const top = g.getBoundingClientRect().top;
        const cuts = [...g.querySelectorAll('tr, h1, h2, p, .sigs, .lh, .foot, table')].filter((e) => !e.matches('tr.sec, h1, h2')).map((e) => Math.ceil(e.getBoundingClientRect().bottom - top)).sort((a, b) => a - b);
        const canvas = await window.html2canvas(g, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true, windowWidth: W });
        const H = canvas.height / 2; let y = 0;
        while (y < H - 2) {
          let end = Math.min(H, y + PAGE);
          if (end < H) { const c = cuts.filter((v) => v > y + 80 && v <= end).pop(); if (c) end = c; }
          const part = document.createElement('canvas'); part.width = canvas.width; part.height = Math.ceil((end - y) * 2);
          part.getContext('2d').drawImage(canvas, 0, y * 2, canvas.width, part.height, 0, 0, canvas.width, part.height);
          if (!first) pdf.addPage(); first = false;
          pdf.addImage(part.toDataURL('image/jpeg', 0.86), 'JPEG', 8, 8, 194, (end - y) * MM);
          y = end;
        }
      }
      return pdf.output('datauristring').split(',')[1];
    } finally { host.remove(); }
  }

  function reportT303(p, t, remarks) {
    const snap = t.template_snapshot; const items = snap.items; const phases = snap.phases; const R = t.results || {}; const PH = R._phases || {};
    const sections = [...new Set(items.map((i) => i.section))];
    const mark = { pass: '✓', fail: '✗', na: '—' };
    const cell = (i, ph) => ((i.skip || []).includes(ph.key) ? '<td class="gray"></td>' : `<td class="c ${R[i.id]?.[ph.key] || ''}">${mark[R[i.id]?.[ph.key]] || ''}</td>`);
    const rems = remarks || [];
    const rows = Math.max(10, rems.length);
    return `<div class="report t303">${letterhead(p)}
      <div class="row" style="justify-content:space-between"><h1 style="margin:0">טופס (T303) בקרת איכות — בדיקה בתהליך ובדיקה סופית</h1><span class="xs mut">מבוסס על ת"י / IEC 61439-1&2 סעיף 11</span></div>
      <h2>א. פרטי פרויקט</h2>
      <table class="t"><tr><th>שם מזמין</th><td>${esc(p.client_company || p.client_name || '')}</td><th>שם הלוח</th><td>${esc(p.name)}</td></tr>
        <tr><th>שם הפרויקט</th><td>${esc(p.site || p.name)}</td><th>מספר עבודה</th><td class="mono">${esc(p.catalog)}</td></tr>
        <tr><th>In / Icw / IP / Form</th><td>${p.rated_current ? p.rated_current + 'A' : '—'} / ${p.icw_ka ? p.icw_ka + 'kA' : '—'} / ${esc(p.ip_rating || '—')} / ${esc(p.form_sep || '—')}</td><th>מבנה</th><td>${esc(p.enclosure || '')}</td></tr></table>
      <h2>ב. פרטי הבדיקה</h2>
      <table class="t grid303"><tr><th style="width:34px">מס</th><th>פרוט</th>${phases.map((ph) => `<th style="width:52px">${esc(ph.label)}</th>`).join('')}<th style="width:22%">הערות</th></tr>
        ${sections.map((sec) => `<tr class="sec"><td colspan="${3 + phases.length}">${esc(sec)}</td></tr>${items.filter((i) => i.section === sec).map((i) => {
          const r = R[i.id] || {}; const v = r.value || (i.prefill ? p[i.prefill] || '' : '');
          return `<tr><td class="mono">${esc(i.id)}</td><td>${esc(i.text)}${v ? ` <b class="mono">[${esc(v)}${i.unit ? ' ' + esc(i.unit) : ''}]</b>` : ''}</td>${phases.map((ph) => cell(i, ph)).join('')}<td>${esc(r.note || '')}</td></tr>`;
        }).join('')}`).join('')}
        <tr><td colspan="2"><b>חתימת שלב</b></td>${phases.map((ph) => `<td class="xs">${PH[ph.key] ? esc(PH[ph.key].by) + '<br>' + fmtD(PH[ph.key].at) : ''}</td>`).join('')}<td></td></tr></table>
      <p><b>מסקנה: </b><span class="${t.conclusion === 'fail' ? 'res-fail' : 'res-pass'}">${esc((CONCL[t.conclusion] || ['בתהליך'])[0])}</span>${t.summary ? ' — ' + esc(t.summary) : ''}</p>
      ${sigBlock(t)}
      <div class="pgbreak"></div>
      <h2>ג. פרטי הליקויים</h2>
      <table class="t"><tr><th>שם הפרויקט</th><td>${esc(p.name)}</td><th>מספר עבודה</th><td class="mono">${esc(p.catalog)}</td></tr></table>
      <table class="t grid303" style="margin-top:8px"><tr><th style="width:34px">מס'</th><th>תיאור הליקוי</th><th style="width:22%">תוקן ע"י</th><th style="width:22%">בדק</th></tr>
        ${Array.from({ length: rows }, (_, k) => { const r = rems[k]; return `<tr><td>${k + 1}</td><td>${r ? (r.item_ref ? `<span class="mono">${esc(r.item_ref)}</span> ` : '') + esc(r.description) + (r.fix_note ? `<div class="xs">🔧 ${esc(r.fix_note)}</div>` : '') : ''}</td>
          <td>${r && r.fixed_by ? esc(r.fixed_by) + '<div class="xs">' + fmtD(r.fixed_at) + '</div>' : ''}</td><td>${r && r.verified_by ? esc(r.verified_by) + '<div class="xs">' + fmtD(r.verified_at) + '</div>' : ''}</td></tr>`; }).join('')}</table>
      <div class="foot"><span>${esc(C.COMPANY.name)} · ח.פ ${esc(C.COMPANY.hp)} · טופס T303</span><span>הופק ${fmtDT(new Date().toISOString())}</span></div>
    </div>`;
  }

  function reportHTML(p, t, remarks) {
    if (isPhased(t)) return reportT303(p, t, remarks);
    const items = t.template_snapshot || []; const R = t.results || {};
    const sections = [...new Set(items.map((i) => i.section))];
    const resTxt = { pass: ['תקין', 'res-pass'], fail: ['לא תקין', 'res-fail'], na: ['לא רלוונטי', 'res-na'] };
    const rems = remarks || [];
    const cnt = (k) => items.filter((i) => R[i.id]?.result === k).length;
    return `<div class="report">${letterhead(p)}
      <h1>דוח בדיקה שגרתית ללוח חשמל — ${esc(p.catalog)}</h1>
      <table class="t"><tr><th>פרויקט / לוח</th><td>${esc(p.name)}</td><th>מספר קיטלוג</th><td class="mono">${esc(p.catalog)}</td></tr>
        <tr><th>לקוח</th><td>${esc(p.client_company || '')} ${esc(p.client_name || '')}</td><th>אתר</th><td>${esc(p.site || '')}</td></tr>
        <tr><th>סוג לוח</th><td>${esc(p.panel_type || '')}</td><th>מבנה</th><td>${esc(p.enclosure || '')}</td></tr>
        <tr><th>In / Icw / IP</th><td>${p.rated_current ? p.rated_current + 'A' : '—'} / ${p.icw_ka ? p.icw_ka + 'kA' : '—'} / ${esc(p.ip_rating || '—')}</td><th>תקן</th><td>${esc(p.standard || '')}</td></tr>
        <tr><th>תבנית בדיקה</th><td>${esc(t.template_name || '')}</td><th>תאריך בדיקה</th><td>${fmtD(t.test_date)}</td></tr></table>
      <h2>סיכום</h2>
      <p><b>מסקנה: </b><span class="${t.conclusion === 'fail' ? 'res-fail' : 'res-pass'}">${esc((CONCL[t.conclusion] || ['טיוטה'])[0])}</span> · ${cnt('pass')} תקין · ${cnt('fail')} ליקויים · ${cnt('na')} לא רלוונטי</p>
      ${t.summary ? `<p>${esc(t.summary)}</p>` : ''}
      <h2>תוצאות הבדיקה</h2>
      <table class="t"><tr><th style="width:40px">סעיף</th><th>בדיקה</th><th style="width:90px">ערך נמדד</th><th style="width:70px">תוצאה</th><th>הערה</th></tr>
        ${sections.map((s) => `<tr><td colspan="5" style="background:#eef4f1;font-weight:700">${esc(s)}</td></tr>${items.filter((i) => i.section === s).map((i) => {
          const r = R[i.id] || {}; const rt = resTxt[r.result] || ['—', ''];
          return `<tr><td class="mono">${esc(i.id)}</td><td>${esc(i.text)}</td><td class="mono">${r.value ? esc(r.value) + ' ' + esc(i.unit || '') : ''}</td><td class="${rt[1]}">${rt[0]}</td><td>${esc(r.note || '')}</td></tr>`;
        }).join('')}`).join('')}</table>
      ${rems.length ? `<h2>הערות ותיקונים</h2><table class="t"><tr><th>סעיף</th><th>הערה</th><th>סטטוס</th><th>תיקון</th></tr>${rems.map((r) => `<tr><td class="mono">${esc(r.item_ref || '')}</td><td>${esc(r.description)}</td><td>${esc(RST[r.status][0])}</td><td>${esc(r.fix_note || '')}${r.fixed_at ? ' (' + fmtD(r.fixed_at) + ')' : ''}</td></tr>`).join('')}</table>` : ''}
      ${sigBlock(t)}
      <div class="foot"><span>${esc(C.COMPANY.name)} · ח.פ ${esc(C.COMPANY.hp)}</span><span>הופק ${fmtDT(new Date().toISOString())}</span></div>
    </div>`;
  }

  async function viewReport(pid, tid) {
    shell('dash');
    const d = await API.getProject(pid);
    const t = (tid && d.tests.find((x) => x.id === tid)) || d.tests.find((x) => x.status === 'completed') || d.tests[0];
    if (!t) { app.innerHTML = `<div class="card empty">אין בדיקה לפרויקט זה. <a href="#/p/${pid}/test">לבדיקת לוח</a></div>`; return; }
    const p = d.project; const fmId = (API.config() || {}).fm_id || '';
    const done = t.status === 'completed';
    const canPM = done && !t.pm_signed_at && (p.pm_id ? S.me.id === p.pm_id : (S.me.role === 'production_manager' || S.me.id === fmId));
    const canFM = done && t.pm_signed_at && !t.fm_signed_at && S.me.id === fmId;
    const pdfFile = t.pdf_file_id && d.files.find((f) => f.id === t.pdf_file_id);
    const canPdf = t.fm_signed_at && !pdfFile && (S.me.id === fmId || S.me.id === p.pm_id || isAdmin());
    const canReset = t.pm_signed_at && (S.me.id === fmId || isAdmin());
    const status = !done ? 'הבדיקה עדיין לא הושלמה' : !t.pm_signed_at ? `ממתין לחתימת מנהל הייצור${p.pm_id ? ' — ' + esc(Y.pmName(p.pm_id)) : ''}` : !t.fm_signed_at ? 'ממתין לחתימת מנהל המפעל' : pdfFile ? 'הדוח חתום ע"י מנהל הייצור ומנהל המפעל ✓' : 'נחתם — ממתין להפקת PDF';
    app.innerHTML = `<div class="row noprint" style="margin-bottom:10px"><a class="btn" href="#/p/${pid}/test">→ חזרה</a><span class="pill ${pdfFile ? 'ok' : 'warn'}">${status}</span><span class="sp"></span>
      ${canPM ? '<button class="btn p" id="spm">✍️ חתימת מנהל ייצור</button>' : ''}
      ${canFM ? '<button class="btn p" id="sfm">✍️ חתימת מנהל מפעל והפקת PDF</button>' : ''}
      ${canPdf ? '<button class="btn p" id="mkpdf">📄 הפקת PDF חתום</button>' : ''}
      ${pdfFile ? '<button class="btn p" id="opdf">📄 PDF חתום</button>' : ''}
      ${canReset ? '<button class="btn s" id="rst">↩ ביטול חתימות</button>' : ''}
      <button class="btn" data-print>🖨️ הדפסה</button></div>${reportHTML(p, t, d.remarks.filter((r) => r.test_id === t.id))}`;
    const again = () => { S.cur = null; viewReport(pid, t.id); };
    const makePdf = async () => {
      const busy = document.createElement('div'); busy.className = 'loading noprint'; busy.textContent = 'מפיק PDF חתום ושומר בדרייב…'; app.prepend(busy);
      try {
        const b64 = await reportPdf(app.querySelector('.report'));
        await API.saveTestPdf(t.id, { name: `${p.catalog}_דוח_בדיקה_חתום_${(t.fm_signed_at || nowISO()).slice(0, 10)}.pdf`, mime: 'application/pdf', b64 });
        toast('ה-PDF החתום נשמר בתיקיית הבדיקות ושותף ללקוח ✓');
      } catch (e) { toast('הפקת ה-PDF נכשלה: ' + e.message, true); }
      again();
    };
    const sign = async (who, title) => {
      const r = await sigModal(title, S.me.full_name); if (!r) return;
      const img = await (window.YMedia ? window.YMedia.smallSig(r.img) : r.img);
      const ok = await guarded(() => API.signTest(t.id, who, img), who === 'pm' ? 'נחתם ע"י מנהל הייצור ✓' : 'נחתם ע"י מנהל המפעל ✓');
      if (!ok) return;
      if (who === 'fm') { const d2 = await API.getProject(pid); const t2 = d2.tests.find((x) => x.id === t.id);
        app.querySelector('.report').outerHTML = reportHTML(d2.project, t2, d2.remarks.filter((r2) => r2.test_id === t.id)); return makePdf(); }
      again();
    };
    const on = (id, fn) => { const b = app.querySelector(id); if (b) b.onclick = fn; };
    on('#spm', () => sign('pm', 'חתימת מנהל ייצור על דוח הבדיקה'));
    on('#sfm', () => sign('fm', 'אישור סופי וחתימת מנהל המפעל'));
    on('#mkpdf', makePdf);
    on('#opdf', async () => { try { openFile(await API.fileUrl(pdfFile), pdfFile); } catch (e) { toast(e.message, true); } });
    on('#rst', async () => { if (!(await confirmBox('לבטל את חתימות מנהל הייצור ומנהל המפעל ולפתוח את הדוח לעריכה?'))) return; await guarded(() => API.resetTestSignatures(t.id), 'החתימות בוטלו'); again(); });
  }

  // =================================================================
  //  ניהול
  // =================================================================
  async function viewAdmin(tab) {
    shell('admin');
    if (!(isAdmin() || S.me.role === 'designer')) { app.innerHTML = '<div class="card empty">אין הרשאה</div>'; return; }
    tab = tab || (isAdmin() ? 'staff' : 'tests');
    const tabs = [...(isAdmin() ? [['staff', '🔒 עובדים'], ['teams', '🔒 צוותים'], ['clients', '🔒 לקוחות']] : []), ['tests', 'תבניות בדיקה'], ['forms', 'טפסים סטנדרטיים'], ['system', 'מערכת']];
    app.innerHTML = `<h1>ניהול</h1><nav class="tabs">${tabs.map(([k, t]) => `<a href="#/admin/${k}" class="${k === tab ? 'on' : ''}">${t}</a>`).join('')}</nav><section id="ad"></section>`;
    const box = app.querySelector('#ad');
    if (tab === 'staff' && isAdmin()) return withAdminCode(box, adminStaff);
    if (tab === 'teams' && isAdmin()) return withAdminCode(box, adminTeams);
    if (tab === 'clients' && isAdmin()) return withAdminCode(box, adminClients);
    if (tab === 'tests') return adminTests(box);
    if (tab === 'forms') return adminForms(box);
    return adminSystem(box);
  }

  // ---------- נעילה בקוד מנהל ----------
  function withAdminCode(box, fn) {
    if (S.adminCode) return fn(box);
    box.innerHTML = `<form class="card auth" id="ul" style="margin:20px auto"><h2>🔒 אזור מנהל</h2>
      <p class="sm mut">ניהול עובדים ולקוחות דורש קוד מנהל נוסף.</p>
      <label class="f"><span>קוד מנהל</span><input type="password" inputmode="numeric" name="c" maxlength="8" required autocomplete="off" class="code4"></label>
      <button class="btn p big">פתיחה</button></form>`;
    box.querySelector('#ul').onsubmit = async (e) => {
      e.preventDefault(); const c = e.target.c.value.trim();
      try { await API.adminUnlock(c); S.adminCode = c; fn(box); } catch (err) { toast(err.message, true); }
    };
  }
  const ROLE_OPTS = (sel) => Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');

  async function adminStaff(box) {
    const list = await guarded(() => API.listStaff(S.adminCode));
    const pms = list.filter((m) => m.role === 'production_manager' && m.active !== false);
    const row = (u) => `<tr data-id="${esc(u.id || '')}">
      <td data-l="שם"><input type="text" data-k="full_name" value="${esc(u.full_name || '')}" placeholder="שם"></td>
      <td data-l="טלפון"><input type="tel" data-k="phone" value="${esc(u.phone || '')}" placeholder="050…" style="direction:ltr"></td>
      <td data-l="תפקיד"><select data-k="role">${ROLE_OPTS(u.role || 'worker')}</select></td>
      <td data-l="מנהל ישיר"><select data-k="manager_id"><option value="">—</option>${pms.filter((m) => m.id !== u.id).map((m) => `<option value="${m.id}" ${m.id === u.manager_id ? 'selected' : ''}>${esc(m.full_name)}</option>`).join('')}</select></td>
      <td data-l="קוד"><input type="text" data-k="code" value="${esc(u.code || '')}" inputmode="numeric" maxlength="8" style="width:90px;direction:ltr"></td>
      <td data-l="פעיל"><input type="checkbox" data-k="active" ${u.active !== false ? 'checked' : ''} style="width:22px;height:22px"></td>
      <td class="row" style="flex-wrap:nowrap"><button class="btn s p" data-a="save">שמירה</button>${u.id && u.id !== S.me.id ? '<button class="btn s" data-a="rev" title="ניתוק מכל המכשירים">⏏ נתק</button><button class="btn s d" data-a="del">🗑</button>' : ''}</td></tr>`;
    box.innerHTML = `<div class="card"><div class="row"><h2 style="margin:0">👷 עובדים</h2><span class="sp"></span><button class="btn" id="lock">🔒 נעילה</button></div>
      <p class="sm mut">כל עובד נכנס עם הטלפון והקוד שמוגדרים כאן. התפקיד קובע מה הוא רואה ומעדכן. שינוי קוד, תפקיד או "לא פעיל" — מנתקים את העובד מיד מכל המכשירים. למנהל מערכת נדרש קוד של 6 ספרות לפחות.</p>
      <div class="scroll-x"><table class="t edit" id="st"><tr><th>שם</th><th>טלפון</th><th>תפקיד</th><th>מנהל ישיר</th><th>קוד</th><th>פעיל</th><th></th></tr>
      ${list.map(row).join('')}${row({})}</table></div></div>
      <div class="card sm"><b>מה כל תפקיד רואה:</b> מנהל מערכת, מתכנן ומנהל מכירות רואים את כל הלוחות. <b>מנהל ייצור</b> רואה את הלוחות שמשויכים אליו (ולוחות שעוד לא שויכו למנהל ייצור), ומשבץ רק עובדים שהוא המנהל הישיר שלהם. עובד ייצור, בודק ורכש רואים רק לוחות שהוקצו להם בלשונית "פרטים וצוות". שייכו כל עובד ל"מנהל ישיר" כדי שיופיע בצוות של מנהל הייצור.</div>`;
    box.querySelector('#lock').onclick = () => { S.adminCode = null; route(); };
    box.querySelectorAll('#st tr[data-id]').forEach((tr) => {
      const get = () => { const o = { id: tr.dataset.id || undefined }; tr.querySelectorAll('[data-k]').forEach((i) => { o[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value.trim(); }); return o; };
      tr.querySelector('[data-a=save]').onclick = async () => { await guarded(() => API.saveStaff(S.adminCode, get()), 'העובד נשמר'); S.profiles = await API.listProfiles(); adminStaff(box); };
      const rev = tr.querySelector('[data-a=rev]');
      if (rev) rev.onclick = async () => { if (!(await confirmBox('לנתק את העובד מכל המכשירים? הוא יצטרך להתחבר מחדש (למשל אם הטלפון אבד).'))) return; await guarded(() => API.revokeStaff(S.adminCode, tr.dataset.id), 'העובד נותק מכל המכשירים'); };
      const del = tr.querySelector('[data-a=del]');
      if (del) del.onclick = async () => { if (!(await confirmBox('למחוק את העובד? (עדיף לסמן "לא פעיל")'))) return; await guarded(() => API.deleteStaff(S.adminCode, tr.dataset.id), 'נמחק'); adminStaff(box); };
    });
  }

  async function adminClients(box) {
    const [list, projects] = await Promise.all([guarded(() => API.listClients(S.adminCode)), API.projectsMini()]);
    let q = '';
    const row = (c) => `<tr data-id="${esc(c.id || '')}">
      <td data-l="שם לקוח"><input type="text" data-k="client_name" value="${esc(c.client_name || '')}" placeholder="שם לקוח"></td>
      <td data-l="טלפון"><input type="tel" data-k="phone" value="${esc(c.phone || '')}" placeholder="050…" style="direction:ltr"></td>
      <td data-l="4 ספרות"><input type="text" data-k="digits" value="${esc(c.digits || '')}" inputmode="numeric" maxlength="4" style="width:80px;direction:ltr" placeholder="1143"></td>
      <td class="sm" data-l="לוח">${c.catalog ? `<span class="mono">${esc(c.catalog)}</span><br><span class="mut">${esc(c.project_name || '')}</span>` : '<span class="mut">ייקבע לפי הספרות</span>'}</td>
      <td data-l="פעיל"><input type="checkbox" data-k="active" ${c.active !== false ? 'checked' : ''} style="width:22px;height:22px"></td>
      <td class="row" style="flex-wrap:nowrap"><button class="btn s p" data-a="save">שמירה</button>${c.id ? '<button class="btn s d" data-a="del">🗑</button>' : ''}</td></tr>`;
    const draw = () => {
      const rows = list.filter((c) => !q || [c.client_name, c.phone, c.digits, c.catalog, c.project_name].join(' ').includes(q));
      box.querySelector('#ct').innerHTML = `<tr><th>שם לקוח</th><th>טלפון</th><th>4 ספרות הפרויקט</th><th>לוח</th><th>פעיל</th><th></th></tr>${rows.map(row).join('')}${row({})}`;
      bind();
    };
    box.innerHTML = `<div class="card"><div class="row"><h2 style="margin:0">👤 לקוחות — גישה לפורטל</h2><span class="sp"></span><button class="btn" id="lock">🔒 נעילה</button></div>
      <p class="sm mut">שורה לכל לוח. הלקוח נכנס עם הטלפון שבשורה ו-4 הספרות של הפרויקט. שורה נוצרת אוטומטית כשפותחים לוח עם טלפון לקוח; כאן מוסיפים אנשי קשר נוספים (מהנדס, מנהל אתר) או חוסמים גישה.</p>
      <input type="text" id="cq" placeholder="חיפוש לפי שם, טלפון או קיטלוג…" style="margin-bottom:8px">
      <datalist id="dl-digits">${projects.map((p) => `<option value="${esc(String(p.catalog).slice(-4))}">${esc(p.catalog + ' · ' + p.name)}</option>`).join('')}</datalist>
      <div class="scroll-x"><table class="t edit" id="ct"></table></div></div>`;
    box.querySelector('#lock').onclick = () => { S.adminCode = null; route(); };
    box.querySelector('#cq').oninput = (e) => { q = e.target.value.trim(); draw(); };
    function bind() {
      box.querySelectorAll('#ct [data-k=digits]').forEach((i) => i.setAttribute('list', 'dl-digits'));
      box.querySelectorAll('#ct tr[data-id]').forEach((tr) => {
        const get = () => { const o = { id: tr.dataset.id || undefined }; tr.querySelectorAll('[data-k]').forEach((i) => { o[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value.trim(); }); return o; };
        tr.querySelector('[data-a=save]').onclick = async () => {
          const r = await guarded(() => API.saveClient(S.adminCode, get()));
          toast(r && r.found === false ? 'נשמר — שימו לב: לא נמצא לוח עם הספרות האלה' : 'נשמר', r && r.found === false);
          adminClients(box);
        };
        const del = tr.querySelector('[data-a=del]');
        if (del) del.onclick = async () => { if (!(await confirmBox('להסיר את גישת הלקוח?'))) return; await guarded(() => API.deleteClient(S.adminCode, tr.dataset.id), 'הוסר'); adminClients(box); };
      });
    }
    draw();
  }

  async function adminTests(box) {
    const tpls = await API.listTestTemplates();
    let cur = JSON.parse(JSON.stringify(tpls[0] || { name: 'תבנית חדשה', items: [] }));
    const draw = () => {
      box.innerHTML = `<div class="card"><div class="row"><select id="ts" style="flex:1">${tpls.map((t) => `<option value="${t.id}" ${t.id === cur.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}${!cur.id ? '<option selected>— חדשה —</option>' : ''}</select>
        <button class="btn" id="dup">שכפול לתבנית חדשה</button>
        <label class="btn" style="position:relative;overflow:hidden">⬆️ ייבוא CSV<input type="file" accept=".csv,text/csv" id="csv" style="position:absolute;opacity:0;inset:0"></label></div>
        <p class="xs mut">פורמט CSV (שורת כותרת): id,section,text,type,unit,min,max — type = check או value. מתאים להמרה מקובץ הבדיקה הקיים של המפעל.</p>
        <label class="f"><span>שם התבנית</span><input type="text" id="tn" value="${esc(cur.name)}"></label>
        <label class="chk"><input type="checkbox" id="ta" ${cur.active !== false ? 'checked' : ''}> פעילה</label></div>
        <div class="card scroll-x"><table class="t" id="it"><tr><th>מזהה</th><th>פרק</th><th>סעיף בדיקה</th><th>סוג</th><th>יחידה</th><th>מינ׳</th><th>מקס׳</th><th></th></tr>
        ${cur.items.map((i, k) => `<tr data-k="${k}"><td><input type="text" data-f="id" value="${esc(i.id)}" style="width:60px"></td><td><input type="text" data-f="section" value="${esc(i.section)}" style="min-width:140px"></td>
          <td><input type="text" data-f="text" value="${esc(i.text)}" style="min-width:260px"></td><td><select data-f="type"><option value="check" ${i.type === 'check' ? 'selected' : ''}>תקין/לא</option><option value="value" ${i.type === 'value' ? 'selected' : ''}>ערך נמדד</option></select></td>
          <td><input type="text" data-f="unit" value="${esc(i.unit || '')}" style="width:60px"></td><td><input type="text" data-f="min" value="${esc(i.min ?? '')}" style="width:70px"></td><td><input type="text" data-f="max" value="${esc(i.max ?? '')}" style="width:70px"></td>
          <td><button class="btn s d" data-del="${k}">✕</button></td></tr>`).join('')}</table>
        <div class="row" style="margin-top:10px"><button class="btn" id="add">➕ סעיף</button><span class="sp"></span><button class="btn p" id="sv">שמירת תבנית</button></div></div>`;
      const sync = () => { cur.name = box.querySelector('#tn').value; cur.active = box.querySelector('#ta').checked;
        box.querySelectorAll('#it tr[data-k]').forEach((tr) => { const it = cur.items[+tr.dataset.k]; tr.querySelectorAll('[data-f]').forEach((i) => { let v = i.value; if (['min', 'max'].includes(i.dataset.f)) v = v === '' ? null : +v; it[i.dataset.f] = v; }); }); };
      box.querySelector('#ts').onchange = (e) => { cur = JSON.parse(JSON.stringify(tpls.find((t) => t.id === e.target.value))); draw(); };
      box.querySelector('#dup').onclick = () => { sync(); cur = { name: cur.name + ' (עותק)', items: cur.items, active: true }; draw(); };
      box.querySelector('#add').onclick = () => { sync(); const last = cur.items[cur.items.length - 1]; cur.items.push({ id: 'X' + (cur.items.length + 1), section: last ? last.section : 'כללי', text: '', type: 'check' }); draw(); };
      box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { sync(); cur.items.splice(+b.dataset.del, 1); draw(); }));
      box.querySelector('#csv').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return; const txt = await f.text();
        const rows = txt.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()));
        const head = rows.shift().map((h) => h.toLowerCase());
        const ix = (k) => head.indexOf(k);
        cur = { name: f.name.replace(/\.csv$/i, ''), active: true, items: rows.map((r, k) => ({ id: r[ix('id')] || 'S' + (k + 1), section: r[ix('section')] || 'כללי', text: r[ix('text')] || '', type: r[ix('type')] === 'value' ? 'value' : 'check', unit: r[ix('unit')] || '', min: r[ix('min')] ? +r[ix('min')] : null, max: r[ix('max')] ? +r[ix('max')] : null })) };
        toast(`יובאו ${cur.items.length} סעיפים — יש לשמור`); draw();
      };
      box.querySelector('#sv').onclick = async () => { sync(); await guarded(() => API.saveTestTemplate(cur), 'התבנית נשמרה'); route(); };
    };
    draw();
  }

  async function adminForms(box) {
    const tpls = await API.listFormTemplates();
    box.innerHTML = `<div class="card sm mut">כל טופס מוגדר כרשימת שדות. סוגי שדה: text, textarea, number, date, select (עם options), checkbox, signature. ניתן לקשר טופס לשלב (stage_no 1–8) כך שיופיע ככפתור בשלב.</div>
      ${tpls.map((t) => `<details class="card" data-t="${t.id}"><summary class="b">📋 ${esc(t.name)} <span class="xs mut">${t.stage_no ? '· שלב ' + t.stage_no : ''} · ${t.fields.length} שדות ${t.active ? '' : '· לא פעיל'}</span></summary>
        <div class="grid g3" style="margin-top:10px"><label class="f"><span>שם</span><input type="text" data-k="name" value="${esc(t.name)}"></label>
        <label class="f"><span>שלב</span><select data-k="stage_no"><option value="">—</option>${STAGES.map((s) => `<option value="${s.no}" ${s.no === t.stage_no ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
        <label class="chk"><input type="checkbox" data-k="active" ${t.active ? 'checked' : ''}> פעיל</label></div>
        <label class="f"><span>שדות (JSON)</span><textarea data-k="fields" rows="10" class="mono" style="direction:ltr;text-align:left">${esc(JSON.stringify(t.fields, null, 1))}</textarea></label>
        <button class="btn p s" data-save>שמירה</button></details>`).join('')}
      <button class="btn" id="nf">➕ טופס חדש</button>`;
    box.querySelectorAll('[data-t]').forEach((el) => (el.querySelector('[data-save]').onclick = async () => {
      let fields; try { fields = JSON.parse(el.querySelector('[data-k=fields]').value); } catch (e) { return toast('JSON לא תקין', true); }
      const stage = el.querySelector('[data-k=stage_no]').value;
      await guarded(() => API.saveFormTemplate({ id: el.dataset.t, name: el.querySelector('[data-k=name]').value, stage_no: stage ? +stage : null, active: el.querySelector('[data-k=active]').checked, fields }), 'נשמר');
    }));
    box.querySelector('#nf').onclick = async () => {
      await guarded(() => API.saveFormTemplate({ code: 'F_' + Date.now(), name: 'טופס חדש', stage_no: null, active: true, fields: [{ key: 'notes', label: 'הערות', type: 'textarea' }, { key: 'sig', label: 'חתימה', type: 'signature', required: true }] }));
      route();
    };
  }

  function adminSystem(box) {
    box.innerHTML = `<div class="card"><h2>מצב מערכת</h2>
      <p>מצב: ${API.mode === 'gas' ? '<span class="pill ok">מחובר לגיליון ולדרייב (Apps Script)</span>' : '<span class="pill warn">הדגמה מקומית</span>'}</p>
      ${API.mode === 'gas' && API.config().sheet_url ? `<p><a class="btn" href="${esc(API.config().sheet_url)}" target="_blank" rel="noopener">📊 גיליון הנתונים</a> ${API.config().root_url ? `<a class="btn" href="${esc(API.config().root_url)}" target="_blank" rel="noopener">📂 תיקיית הפרויקטים בדרייב</a>` : ''}</p>` : ''}
      <p class="sm">כתובת לקוחות: <span class="mono">${esc(clientURL('YG-…'))}</span></p>
      <p class="sm">פורמט קיטלוג: <b class="mono">YG-YYYYMMNNNN</b> — שנה, חודש ו-4 ספרות רצות. קביעת המספר הרץ הבא: בגיליון, לשונית <b>הגדרות</b> ← <span class="mono">next_seq</span></p>
      ${API.mode === 'demo' ? '<p class="sm">קוד מנהל בהדגמה: <b class="mono">1234</b></p><button class="btn d" id="rst">איפוס נתוני ההדגמה</button>' : ''}</div>
      <div class="card"><h2>📲 הורדת האפליקציה</h2><p class="sm">דף התקנה עם קוד QR לשליחה לעובדים וללקוחות.</p><a class="btn p" href="#/install">פתיחת דף ההתקנה</a>
        <button class="btn" id="lo-all">⏏ התנתקות שלי מכל המכשירים</button></div>
      ${isAdmin() ? `<div class="card" id="secbox"><h2>🛡️ אבטחה</h2><p class="sm mut">פתיחה בקוד מנהל</p><button class="btn" id="secopen">הצגת מצב אבטחה</button></div>` : ''}
      ${API.perf ? '<div class="card" id="perf"></div>' : ''}
      ${isAdmin() ? `<div class="card"><h2>☎️ טלפון כללי של יאגו</h2><p class="sm mut">מוצג ללקוח בפורטל (התקשרות ווואטסאפ) כשללוח שלו עוד לא שויך מנהל ייצור. נדרש קוד מנהל.</p>
        <div class="grid g2"><label class="f"><span>טלפון</span><input type="tel" id="cph" value="${esc((API.config() || {}).company_phone || '')}" style="direction:ltr"></label><label class="f"><span>קוד מנהל</span><input type="password" id="cphc" inputmode="numeric"></label></div><button class="btn" id="cphs">שמירה</button></div>` : ''}
      ${isAdmin() ? `<div class="card"><h2>🔒 שינוי קוד מנהל</h2><div class="grid g2"><label class="f"><span>קוד נוכחי</span><input type="password" id="oc" inputmode="numeric"></label>
        <label class="f"><span>קוד חדש (6–10 ספרות)</span><input type="password" id="nc" inputmode="numeric"></label></div><button class="btn" id="chg">עדכון קוד מנהל</button></div>` : ''}`;
    const pf = box.querySelector('#perf');
    if (pf) {
      const NAMES = { boot: 'פתיחת האפליקציה', listProjects: 'רשימת פרויקטים', getProject: 'פתיחת פרויקט', setWorkItem: 'סימון משימה', updateStage: 'עדכון שלב', saveIssue: 'חוסר/בעיה', addMessage: 'הודעה', saveRemark: 'הערת בדיקה', saveTest: 'שמירת בדיקה', uploadFile: 'העלאת קובץ/תמונה', submitForm: 'טופס', updateProject: 'עדכון פרויקט', getFile: 'פתיחת קובץ', login: 'כניסה' };
      const drawP = () => {
        const a = API.perf(); const by = {};
        a.forEach(([fn, tot, srv, ok]) => { const o = by[fn] || (by[fn] = { n: 0, tot: [], srv: [] }); o.n++; o.tot.push(tot); if (srv >= 0) o.srv.push(srv); });
        const med = (v) => { if (!v.length) return null; const x = v.slice().sort((p, q) => p - q); return x[Math.floor(x.length / 2)]; };
        const sec = (ms) => ms == null ? '—' : (ms / 1000).toFixed(1) + ' ש׳';
        const rows = Object.entries(by).map(([fn, o]) => ({ fn, n: o.n, t: med(o.tot), s: med(o.srv) })).sort((p, q) => q.n - p.n);
        pf.innerHTML = `<h2>⏱️ מדידת מהירות (במכשיר הזה)</h2><p class="sm mut">${a.length} פעולות נמדדו. <b>זמן כולל</b> — מהלחיצה עד התשובה. <b>עבודת השרת</b> — הזמן שהקוד שלנו עבד. ההפרש הוא זמן התקשורת והעלייה של השרת של גוגל.</p>
          ${rows.length ? `<table class="t"><tr><th>פעולה</th><th>מספר</th><th>זמן כולל (חציון)</th><th>עבודת השרת</th><th>תקשורת + גוגל</th></tr>${rows.map((r) => `<tr><td>${esc(NAMES[r.fn] || r.fn)}</td><td>${r.n}</td><td><b>${sec(r.t)}</b></td><td>${sec(r.s)}</td><td>${r.s == null ? '—' : sec(r.t - r.s)}</td></tr>`).join('')}</table>` : '<div class="empty">עוד אין מדידות — עבדו כרגיל באפליקציה וחזרו לכאן</div>'}
          <div class="row" style="margin-top:8px"><button class="btn" id="pfcp">📋 העתקת הנתונים לשליחה</button><button class="btn s" id="pfclr">איפוס</button></div>`;
        pf.querySelector('#pfcp').onclick = async () => { const txt = rows.map((r) => `${r.fn}\t${r.n}\t${r.t}\t${r.s == null ? '' : r.s}`).join('\n'); try { await navigator.clipboard.writeText('fn\tn\ttotal_ms\tserver_ms\n' + txt); toast('הועתק — הדביקו בצ׳אט'); } catch (e) { toast('ההעתקה נכשלה', true); } };
        pf.querySelector('#pfclr').onclick = () => { API.perfClear(); drawP(); };
      };
      drawP();
    }
    const cphs = box.querySelector('#cphs');
    if (cphs) cphs.onclick = async () => { await guarded(() => API.setCompanyPhone(box.querySelector('#cphc').value.trim(), box.querySelector('#cph').value.trim()), 'הטלפון נשמר'); const c = API.config(); if (c) c.company_phone = box.querySelector('#cph').value.trim(); };
    box.querySelector('#lo-all').onclick = async () => { if (!(await confirmBox('להתנתק מכל המכשירים שבהם נכנסת? (כולל זה)'))) return; await guarded(() => API.logoutAll()); S.me = null; location.hash = '#/login'; };
    const so = box.querySelector('#secopen');
    const showSec = async (b) => {
      const st = await guarded(() => API.securityStatus(S.adminCode));
      b.innerHTML = `<h2>🛡️ אבטחה</h2><table class="t">
        <tr><th>ניתוק אוטומטי</th><td>כל התחברות תקפה ${st.token_days} יום</td></tr>
        <tr><th>התראות מייל</th><td class="mono">${esc(st.alert_email)}</td></tr>
        <tr><th>גיבוי יומי</th><td>${st.backups} גיבויים · אחרון: ${st.last_backup ? fmtDT(st.last_backup) : '—'}</td></tr>
        <tr><th>חסימות פעילות</th><td>${st.locks.length ? st.locks.map((l) => `<div class="mono xs">${esc(l.key)} עד ${fmtDT(l.until)}</div>`).join('') : 'אין'}</td></tr></table>
        <div class="row" style="margin-top:10px"><button class="btn" id="bk">💾 גיבוי עכשיו</button>${st.locks.length ? '<button class="btn d" id="cl">שחרור חסימות</button>' : ''}</div>`;
      b.querySelector('#bk').onclick = async () => { await guarded(() => API.backupNow(S.adminCode), 'הגיבוי נשמר'); };
      const cl = b.querySelector('#cl'); if (cl) cl.onclick = async () => { await guarded(() => API.clearLocks(S.adminCode), 'החסימות שוחררו'); showSec(b); };
    };
    if (so) so.onclick = () => withAdminCode(box.querySelector('#secbox'), showSec);
    const chg = box.querySelector('#chg');
    if (chg) chg.onclick = async () => { const oc = box.querySelector('#oc').value, nc = box.querySelector('#nc').value; await guarded(() => API.setAdminCode(oc, nc), 'קוד המנהל עודכן'); S.adminCode = null; };
    const r = box.querySelector('#rst');
    if (r) r.onclick = async () => { if (await confirmBox('לאפס את כל נתוני ההדגמה?')) { API.resetDemo(); await API.signOut(); S.me = null; location.hash = '#/login'; location.reload(); } };
  }

  // =====================================================================
  // סקירת צוותים — כל הפרויקטים וקצב ההתקדמות, מקובצים לפי מנהל ייצור
  // =====================================================================
  async function viewBoard(fresh) {
    shell('board');
    if (!(seeAllY() || isPM())) { app.innerHTML = '<div class="card empty">אין הרשאה</div>'; return; }
    if (!fresh && !(API.peek && API.peek('listProjects'))) app.innerHTML = '<div class="loading">טוען סקירה…</div>';
    const list = fresh || await Y.swr('listProjects', () => API.listProjects(), (f) => viewBoard(f));
    const F = S.boardF || (S.boardF = { status: 'active', sort: 'due' });
    const td = today();
    const pct = (p) => (p.work_total ? Math.round(p.work_done / p.work_total * 100) : Math.round(((p.stages || []).filter((x) => ['done', 'skipped'].includes(x.status)).length / 8) * 100));
    const late = (p) => p.status === 'active' && p.due_date && String(p.due_date).slice(0, 10) < td && pct(p) < 100;
    const blocked = (p) => (p.stages || []).some((x) => x.status === 'blocked');
    const daysTo = (d) => Math.round((new Date(String(d).slice(0, 10)) - new Date(td)) / 864e5);
    const rows = list.filter((p) => F.status === 'all' || p.status === F.status);
    const pms = S.profiles.filter((u) => u.role === 'production_manager' && (u.active || rows.some((p) => p.pm_id === u.id)));
    const groups = [...pms.filter((u) => seeAllY() || u.id === S.me.id).map((u) => ({ pm: u, items: rows.filter((p) => p.pm_id === u.id) })),
      { pm: null, items: rows.filter((p) => !p.pm_id || !pms.some((u) => u.id === p.pm_id)) }].filter((g) => g.pm || g.items.length);
    const sorter = { due: (a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')), prog: (a, b) => pct(a) - pct(b), stage: (a, b) => (a.current_stage || 0) - (b.current_stage || 0) }[F.sort];
    const team = (pmId) => S.profiles.filter((u) => u.active && u.manager_id === pmId);
    const stat = (items) => { const act = items.filter((p) => p.status === 'active'); return { n: items.length, avg: act.length ? Math.round(act.reduce((a, p) => a + pct(p), 0) / act.length) : 0, late: items.filter(late).length, blk: items.filter(blocked).length, iss: items.reduce((a, p) => a + (p.open_issues || 0), 0) }; };
    const all = stat(rows);
    const row = (p) => { const v = pct(p), st = STAGES[(p.current_stage || 1) - 1] || STAGES[0], dl = p.due_date ? daysTo(p.due_date) : null;
      const mem = (p.member_ids || []).map((id) => S.profiles.find((u) => u.id === id)).filter(Boolean);
      return `<a class="brow ${late(p) ? 'late' : ''} ${blocked(p) ? 'blk' : ''}" href="#/p/${p.id}">
        <span class="b-cat mono">${esc(p.catalog)}</span>
        <span class="b-name"><b>${esc(p.name)}</b><span class="xs mut">${esc(p.client_company || p.client_name || '')}</span></span>
        <span class="b-stage">${st.icon} ${st.name}${blocked(p) ? ' <span class="pill bad">עצור</span>' : ''}</span>
        <span class="b-prog"><span class="mini"><i style="width:${v}%"></i></span><b>${v}%</b></span>
        <span class="b-due ${late(p) ? 'bad' : dl != null && dl <= 3 ? 'warn' : ''}">${p.due_date ? fmtD(p.due_date) + `<span class="xs">${late(p) ? ` · באיחור ${-dl} ימים` : dl != null && dl >= 0 ? ` · עוד ${dl} ימים` : ''}</span>` : '<span class="mut">—</span>'}</span>
        <span class="b-team">${mem.map((u) => `<i title="${esc(u.full_name)}">${esc(u.full_name.trim().charAt(0))}</i>`).join('') || '<span class="xs mut">ללא צוות</span>'}</span>
        <span class="b-iss">${p.open_issues ? `<span class="pill warn">${p.open_issues} חוסרים/בעיות</span>` : ''}</span></a>`; };
    app.innerHTML = `<div class="row"><h1>📊 סקירת צוותים</h1><span class="sp"></span><button class="btn" id="brf">⟳</button></div>
      <div class="searchbar">
        <select id="bst"><option value="active">פעילים</option><option value="on_hold">מושהים</option><option value="shipped">נשלחו</option><option value="all">הכל</option></select>
        <select id="bso"><option value="due">מיון: מועד אספקה</option><option value="prog">מיון: התקדמות</option><option value="stage">מיון: שלב</option></select></div>
      <div class="grid g4" style="margin-bottom:14px">
        <div class="kpi"><b>${all.n}</b><span>פרויקטים</span></div><div class="kpi"><b>${all.avg}%</b><span>התקדמות ממוצעת</span></div>
        <div class="kpi bad"><b>${all.late}</b><span>באיחור</span></div><div class="kpi warn"><b>${all.blk}</b><span>עצורים</span></div></div>
      ${groups.map((g) => { const t = stat(g.items); const tm = g.pm ? team(g.pm.id) : [];
        return `<section class="card bteam"><div class="row bhead"><div class="av">${g.pm ? '👷' : '❔'}</div>
          <div style="flex:1;min-width:0"><h2 style="margin:0">${g.pm ? esc(g.pm.full_name) : 'ללא מנהל ייצור'}</h2>
            <div class="xs mut">${g.pm ? (tm.length ? 'צוות: ' + tm.map((u) => esc(u.full_name)).join(' · ') : '<span style="color:var(--warn)">לא שויכו עובדים — ניהול ← צוותים</span>') : 'פרויקטים שעוד לא שויכו למנהל ייצור'}</div></div>
          <div class="bstats"><span><b>${t.n}</b> פרויקטים</span><span><b>${t.avg}%</b> ממוצע</span>${t.late ? `<span class="bad"><b>${t.late}</b> באיחור</span>` : ''}${t.blk ? `<span class="warn"><b>${t.blk}</b> עצורים</span>` : ''}</div></div>
          <div class="mini" style="max-width:none;height:8px;margin:10px 0 12px"><i style="width:${t.avg}%"></i></div>
          ${g.items.length ? `<div class="btable"><div class="brow bh"><span>קיטלוג</span><span>לוח / לקוח</span><span>שלב</span><span>התקדמות</span><span>אספקה</span><span>צוות</span><span></span></div>${g.items.slice().sort(sorter).map(row).join('')}</div>` : '<div class="empty">אין פרויקטים</div>'}
        </section>`; }).join('') || '<div class="card empty">אין פרויקטים</div>'}`;
    const bst = app.querySelector('#bst'), bso = app.querySelector('#bso'); bst.value = F.status; bso.value = F.sort;
    bst.onchange = () => { F.status = bst.value; viewBoard(list); }; bso.onchange = () => { F.sort = bso.value; viewBoard(list); };
    app.querySelector('#brf').onclick = () => route();
  }

  // ---------- ניהול ← צוותים: שיוך עובדים למנהלי ייצור ----------
  async function adminTeams(box) {
    const list = await guarded(() => API.listStaff(S.adminCode));
    const pms = list.filter((u) => u.role === 'production_manager' && u.active !== false);
    const pool = list.filter((u) => u.active !== false && ['worker', 'tester', 'purchasing'].includes(u.role));
    const nm = (id) => (list.find((u) => u.id === id) || {}).full_name || '';
    if (!pms.length) { box.innerHTML = `<div class="card empty">אין עובדים בתפקיד <b>מנהל ייצור</b>. בלשונית "עובדים" מגדירים לעובד את התפקיד "מנהל ייצור", ואז חוזרים לכאן לשייך לו צוות.</div>`; return; }
    box.innerHTML = `<p class="sm mut">מסמנים לכל מנהל ייצור את העובדים שבצוות שלו. עובד שייך לצוות אחד; סימון אצל מנהל אחר מעביר אותו. מנהל הייצור יוכל לשבץ לפרויקטים רק את עובדי הצוות שלו.</p>
      ${pms.map((pm) => `<div class="card" data-pm="${esc(pm.id)}"><div class="row"><h2 style="margin:0">👷 ${esc(pm.full_name)}</h2><span class="sp"></span><span class="pill">${pool.filter((u) => u.manager_id === pm.id).length} בצוות</span></div>
        <div class="teamgrid">${pool.map((u) => `<label class="chk"><input type="checkbox" value="${esc(u.id)}" ${u.manager_id === pm.id ? 'checked' : ''}> ${esc(u.full_name)} <span class="pill">${ROLES[u.role]}</span>${u.manager_id && u.manager_id !== pm.id ? ` <span class="xs mut">(כרגע אצל ${esc(nm(u.manager_id))})</span>` : ''}</label>`).join('') || '<div class="mut sm">אין עובדי ייצור פעילים</div>'}</div>
        <button class="btn p" data-save>שמירת הצוות של ${esc(pm.full_name)}</button></div>`).join('')}`;
    box.querySelectorAll('[data-pm]').forEach((c) => (c.querySelector('[data-save]').onclick = async () => {
      const ids = [...c.querySelectorAll('input:checked')].map((i) => i.value);
      await guarded(() => API.setTeam(S.adminCode, c.dataset.pm, ids), 'הצוות נשמר');
      S.profiles = await API.listProfiles(); adminTeams(box);
    }));
  }

  Y.register({ viewProject, viewNew, viewReport, viewQR, viewAdmin, reportHTML, viewFormPrint, viewBoard });
  Y.boot();
})();
