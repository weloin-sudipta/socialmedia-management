/* Maxagency OS — Contracts: client-wide agreements or project-specific SOWs, sent to the client and e-signed in the portal. */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, C = AOS.C, Calc = AOS.Calc, UI = AOS.UI, Auth = AOS.Auth, Scope = AOS.Scope, esc = U.esc;

  /** A sent contract past its end date without a signature shows as Expired. */
  const statusOf = (c) => (c.status === 'Sent' && U.daysFromToday(c.endDate) < 0 ? 'Expired' : c.status);
  const awaiting = (c) => statusOf(c) === 'Sent';
  const forClient = (clientId) => Scope.contracts().filter((c) => c.clientId === clientId);
  const forProject = (projectId) => Scope.contracts().filter((c) => c.projectId === projectId);
  const adminUsers = () => S.where('employees', (e) => e.role === 'admin').map((e) => S.userIdForEmployee(e.id));
  const scopeLabel = (c) => (c.projectId ? `<a href="projects/${c.projectId}">${esc(Calc.projectName(c.projectId))}</a>` : '<span class="muted">Whole account</span>');
  const docHref = (c) => 'data:text/plain;charset=utf-8,' + encodeURIComponent(`${c.title}\n${c.type} · ${Calc.clientName(c.clientId)}\nTerm: ${U.date(c.startDate)} – ${U.date(c.endDate)}\n\n${c.terms || ''}\n\n${c.signerName ? `Signed by ${c.signerName} on ${U.date(c.signedAt)}` : 'Not signed'}`);

  /* ---------------- list (used on the Contracts page, client page and project page) ---------------- */
  function renderList(host, { clientId = null, projectId = null } = {}) {
    const rows = Scope.contracts().filter((c) => (!clientId || c.clientId === clientId) && (!projectId || c.projectId === projectId));
    const manage = Auth.can('contract.manage');
    host.innerHTML = '<div class="card"><div class="card-b" data-t></div></div>';
    UI.table(host.querySelector('[data-t]'), {
      rows, pageSize: 10, sort: { key: 'created', dir: 'desc' },
      search: clientId || projectId ? null : (c) => c.title + ' ' + c.id + ' ' + Calc.clientName(c.clientId),
      filters: clientId || projectId ? null : [{ key: 'status', label: 'Status', options: C.CONTRACT_STATUS, test: (c, v) => statusOf(c) === v }],
      toolbar: manage ? `<button class="btn btn-primary btn-sm" data-new>${UI.icon('plus')}New contract</button>` : '',
      columns: [
        { key: 'title', label: 'Contract', sortable: true, render: (c) => `<a href="contracts/${c.id}" class="fw-6" style="color:var(--text)">${esc(c.title)}</a><div class="muted" style="font-size:12px">${c.id} · ${esc(c.type)}</div>` },
        clientId ? null : { key: 'client', label: 'Client', sortable: true, sortValue: (c) => Calc.clientName(c.clientId), render: (c) => esc(Calc.clientName(c.clientId)), hideSm: true },
        projectId ? null : { key: 'scope', label: 'Applies to', render: scopeLabel, hideSm: true },
        { key: 'value', label: 'Value', sortable: true, render: (c) => (c.value ? U.money(c.value) : '<span class="muted">—</span>'), hideSm: true },
        { key: 'created', label: 'Term', sortable: true, sortValue: (c) => c.startDate, render: (c) => `<span style="font-size:12.5px">${U.date(c.startDate)} – ${U.date(c.endDate)}</span>`, hideSm: true },
        { key: 'status', label: 'Status', sortable: true, sortValue: statusOf, render: (c) => `${UI.badge(statusOf(c))}${c.signedAt ? `<div class="muted" style="font-size:11.5px;margin-top:2px">${esc(c.signerName)} · ${U.date(c.signedAt)}</div>` : ''}` },
      ].filter(Boolean),
      onRowClick: (c) => AOS.Router.go('contracts/' + c.id),
      empty: { icon: 'file-signature', title: 'No contracts yet', text: manage ? 'Create a master agreement for the client, or a SOW for a single project.' : 'Agreements from your agency will appear here.' },
    });
    const n = host.querySelector('[data-new]');
    if (n) n.onclick = () => openForm({ clientId, projectId });
  }

  function listPage(el) {
    const all = Scope.contracts(), client = Auth.is('client');
    const wait = all.filter(awaiting);
    el.innerHTML = UI.pageHeader({ actions: Auth.can('contract.manage') ? `<button class="btn btn-primary" data-new>${UI.icon('plus')}New contract</button>` : '' })
      + (client && wait.length ? `<div style="margin-bottom:16px">${UI.callout(`<b>${wait.length} contract${wait.length > 1 ? 's are' : ' is'} waiting for your signature.</b> Open ${wait.length > 1 ? 'each one' : 'it'} to review the terms and sign online.`, 'warning', 'pen-line')}</div>` : '')
      + `<div class="stats" style="margin-bottom:16px">
        ${UI.stat({ label: client ? 'Waiting for you' : 'Awaiting signature', value: wait.length, icon: 'pen-line', tone: 'warning' })}
        ${UI.stat({ label: 'Signed', value: all.filter((c) => c.status === 'Signed').length, icon: 'file-check-2', tone: 'success' })}
        ${client ? '' : UI.stat({ label: 'Drafts', value: all.filter((c) => c.status === 'Draft').length, icon: 'file-pen', tone: 'neutral' })}
        ${UI.stat({ label: 'Signed value', value: U.money(U.sum(all.filter((c) => c.status === 'Signed'), (c) => c.value || 0), { compact: true }), icon: 'indian-rupee', tone: 'primary' })}
      </div><div data-list></div>`;
    renderList(el.querySelector('[data-list]'));
    const n = el.querySelector('[data-new]');
    if (n) n.onclick = () => openForm({});
  }

  /* ---------------- create / edit ---------------- */
  function openForm({ contract = null, clientId = '', projectId = '' } = {}) {
    const c = contract || { clientId, projectId, type: projectId ? 'Statement of work' : 'Master agreement' };
    const projOpts = (cid) => S.where('projects', (p) => p.clientId === cid && p.status !== 'Cancelled').map((p) => ({ value: p.id, label: p.name }));
    UI.modal({
      title: contract ? 'Edit contract' : 'New contract', size: 'lg',
      desc: 'A contract can cover the whole client account, or just one project.',
      body: `<form class="form-grid" id="ctf">
        ${UI.field('Title', `<input class="input" name="title" required maxlength="120" value="${esc(c.title || '')}" placeholder="e.g. SOW — Member App Phase 2">`, { required: true, span: true })}
        ${UI.field('Client', `<select class="select" name="clientId" required>${UI.options(UI.clientOptions(), c.clientId, 'Choose client…')}</select>`, { required: true })}
        ${UI.field('Applies to', `<select class="select" name="projectId">${UI.options(projOpts(c.clientId), c.projectId || '', 'Whole account (all projects)')}</select>`, { tip: 'Leave as “Whole account” for master agreements, NDAs and retainers.' })}
        ${UI.field('Type', `<select class="select" name="type">${UI.options(C.CONTRACT_TYPES, c.type)}</select>`)}
        ${UI.field('Contract value', `<div class="input-group"><span class="addon">₹</span><input class="input" type="number" min="0" step="500" name="value" value="${c.value || ''}" placeholder="0"></div>`, { help: 'Leave empty for NDAs or rate-card agreements.' })}
        ${UI.field('Start date', `<input class="input" type="date" name="startDate" required value="${U.ymd(c.startDate) || U.ymd(new Date())}">`, { required: true })}
        ${UI.field('End date', `<input class="input" type="date" name="endDate" required value="${U.ymd(c.endDate) || U.ymd(U.rel(365))}">`, { required: true })}
        ${UI.field('Key terms', `<textarea class="textarea" name="terms" rows="4" required placeholder="Scope, deliverables, payment terms, notice period…">${esc(c.terms || '')}</textarea>`, { required: true, span: true })}
        ${UI.field('Contract document', `<input class="input" type="file" name="doc" accept=".pdf,.doc,.docx">`, { span: true, help: c.fileName ? `Current: ${esc(c.fileName)}. Demo: only the file name is kept.` : 'PDF or Word. Demo: only the file name is kept.' })}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn" data-save>${UI.icon('save')}Save draft</button><button class="btn btn-primary" data-send>${UI.icon('send')}Save & send to client</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#ctf');
        f.clientId.addEventListener('change', () => { f.projectId.innerHTML = UI.options(projOpts(f.clientId.value), '', 'Whole account (all projects)'); });
        const save = (send) => {
          if (!UI.validate(f)) return;
          const v = UI.formValues(f), file = f.doc.files[0];
          if (v.endDate < v.startDate) { f.endDate.setCustomValidity('End date must be after the start date.'); f.endDate.reportValidity(); f.endDate.oninput = () => f.endDate.setCustomValidity(''); return; }
          const data = { title: v.title, clientId: v.clientId, projectId: v.projectId || null, type: v.type, value: v.value || 0, startDate: U.combine(v.startDate, '09:00'), endDate: U.combine(v.endDate, '18:00'), terms: v.terms };
          if (file) data.fileName = file.name;
          const rec = contract ? S.update('contracts', contract.id, data, { noSave: true }) : S.insert('contracts', Object.assign(data, { status: 'Draft', fileName: data.fileName || '', createdBy: Auth.empId }), { noSave: true });
          if (send) sendContract(rec); else { S.save(); UI.toast(contract ? 'Contract updated.' : 'Draft saved.'); }
          close();
          if (contract) AOS.Router.reload(); else AOS.Router.go('contracts/' + rec.id);
        };
        root.querySelector('[data-save]').onclick = () => save(false);
        root.querySelector('[data-send]').onclick = () => save(true);
      },
    });
  }

  function sendContract(c) {
    const resend = c.status === 'Sent';
    S.update('contracts', c.id, { status: 'Sent', sentAt: new Date().toISOString() }, { noSave: true });
    S.log({ type: 'client', text: `${resend ? 're-sent' : 'sent'} contract "${c.title}" for signature`, clientId: c.clientId, projectId: c.projectId, clientVisible: true, link: 'contracts/' + c.id }, { noSave: true });
    S.notify(S.userIdsForClient(c.clientId), `Please review and sign: ${c.title}`, 'contracts/' + c.id, 'file-signature');
    UI.toast(`Contract ${resend ? 're-sent' : 'sent'} to <b>${esc(Calc.clientName(c.clientId))}</b>.`);
  }

  function markSigned(c, data) {
    S.update('contracts', c.id, Object.assign({ status: 'Signed', signedAt: new Date().toISOString() }, data), { noSave: true });
    S.log({ type: 'client', text: `signed contract "${c.title}" ✍️`, clientId: c.clientId, projectId: c.projectId, company: true, clientVisible: true, link: 'contracts/' + c.id }, { noSave: true });
    S.notify(adminUsers(), `${Calc.clientName(c.clientId)} signed "${c.title}"`, 'contracts/' + c.id, 'file-check-2');
  }

  function offlineForm(c) {
    UI.modal({
      title: 'Record a signed copy', size: 'sm', desc: 'For contracts signed on paper or by email.',
      body: `<form class="form-grid" id="ofs">
        ${UI.field('Signed by', `<input class="input" name="signerName" required placeholder="Full name of the signatory">`, { required: true, span: true })}
        ${UI.field('Signed on', `<input class="input" type="date" name="signedOn" required value="${U.ymd(new Date())}">`, { required: true, span: true })}
        ${UI.field('Scanned copy', `<input class="input" type="file" name="scan" accept=".pdf,.jpg,.png">`, { span: true })}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('check')}Mark as signed</button>`,
      onOpen(root, close) {
        root.querySelector('[data-ok]').onclick = () => {
          const f = root.querySelector('#ofs');
          if (!UI.validate(f)) return;
          const v = UI.formValues(f), scan = f.scan.files[0];
          markSigned(c, { signerName: v.signerName, signedVia: 'offline', signature: null, scanName: scan ? scan.name : '' });
          S.update('contracts', c.id, { signedAt: U.combine(v.signedOn, '12:00') });
          UI.toast('Contract marked as signed.'); close(); AOS.Router.reload();
        };
      },
    });
  }

  /* ---------------- signature pad (optional, drawn with mouse / finger / pen) ---------------- */
  function signaturePad(canvas) {
    const ctx = canvas.getContext('2d');
    let down = false, drawn = false;
    const dpr = window.devicePixelRatio || 1, box = canvas.getBoundingClientRect();
    canvas.width = box.width * dpr; canvas.height = box.height * dpr;
    ctx.scale(dpr, dpr); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14213d';
    const pt = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => { down = true; canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pt(e)); });
    canvas.addEventListener('pointermove', (e) => { if (!down) return; ctx.lineTo(...pt(e)); ctx.stroke(); drawn = true; });
    ['pointerup', 'pointercancel'].forEach((ev) => canvas.addEventListener(ev, () => { down = false; }));
    return {
      clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; },
      get() { return drawn ? canvas.toDataURL('image/png') : null; },
    };
  }

  function signCard(c) {
    const st = statusOf(c), client = Auth.is('client');
    if (c.status === 'Signed') {
      return `<div class="card card-pad"><div class="section-title">${UI.icon('file-check-2')}Signature</div>
        ${UI.callout(`<b>Signed by ${esc(c.signerName)}</b> on ${U.dateTime(c.signedAt)} — ${c.signedVia === 'offline' ? 'paper copy recorded by the agency' : 'signed online in the client portal'}.`, 'success', 'badge-check')}
        ${c.signature ? `<div style="margin-top:12px;background:#fff;border:1px solid var(--border);border-radius:8px;padding:8px"><img src="${c.signature}" alt="Signature of ${esc(c.signerName)}" style="width:100%;max-height:120px;object-fit:contain"></div>` : `<div style="margin-top:12px;font:italic 26px/1.2 'Brush Script MT', 'Segoe Script', cursive;color:var(--text)">${esc(c.signerName)}</div>`}
        ${c.scanName ? `<div class="muted" style="font-size:12px;margin-top:8px">${UI.icon('paperclip', 'ico-xs')} ${esc(c.scanName)}</div>` : ''}</div>`;
    }
    if (st === 'Declined') return `<div class="card card-pad"><div class="section-title">${UI.icon('file-x-2')}Declined</div>${UI.callout(esc(c.declineReason || 'The client declined this contract.'), 'danger')}</div>`;
    if (st === 'Expired') return `<div class="card card-pad"><div class="section-title">${UI.icon('clock')}Expired</div><p class="text-2" style="font-size:13px">This contract passed its end date before it was signed.</p></div>`;
    if (st === 'Draft') return `<div class="card card-pad"><div class="section-title">${UI.icon('file-pen')}Draft</div><p class="text-2" style="font-size:13px">Not sent yet — the client can't see it. Use <b>Send to client</b> when it's ready.</p></div>`;
    if (!client) return `<div class="card card-pad"><div class="section-title">${UI.icon('pen-line')}Waiting for signature</div><p class="text-2" style="font-size:13px">Sent to ${esc(Calc.clientName(c.clientId))} on ${U.date(c.sentAt)}. They sign online from their portal.</p></div>`;
    return `<div class="card card-pad"><div class="section-title">${UI.icon('pen-line')}Sign this contract</div>
      <form id="sgf" class="stack" style="gap:12px">
        ${UI.field('Your full name', `<input class="input" name="signerName" required autocomplete="name" value="${esc(Auth.user.name || '')}">`, { required: true })}
        <div class="field"><div class="row between"><label class="label">Draw your signature <span class="muted" style="font-weight:400">(optional)</span></label><button type="button" class="btn btn-ghost btn-sm" data-clear>${UI.icon('eraser')}Clear</button></div>
          <canvas data-pad aria-label="Signature pad — optional, draw with mouse or finger" style="width:100%;height:140px;background:#fff;border:1.5px dashed var(--border-strong, var(--border));border-radius:8px;touch-action:none;cursor:crosshair"></canvas></div>
        <label class="switch" style="align-items:flex-start"><input type="checkbox" name="agree" required><span>I have read and agree to the terms of this contract, and I am authorised to sign for ${esc(Calc.clientName(c.clientId))}.</span></label>
        <div class="btn-group"><button type="submit" class="btn btn-primary">${UI.icon('signature')}Sign contract</button><button type="button" class="btn btn-ghost" data-decline>Decline</button></div>
      </form></div>`;
  }

  /* ---------------- detail ---------------- */
  function detailPage(el, params) {
    const c = Scope.contracts().find((x) => x.id === params.id);
    if (!c) { el.innerHTML = UI.empty({ icon: 'file-x-2', title: 'Contract not found', text: `No contract with ID ${esc(params.id)} in your workspace.`, action: '<a class="btn btn-primary" href="contracts">Back to contracts</a>' }); return; }
    const manage = Auth.can('contract.manage'), st = statusOf(c);
    const actions = manage ? (st === 'Draft' ? `<button class="btn btn-ghost" data-del>${UI.icon('trash-2')}Delete</button><button class="btn" data-edit>${UI.icon('pencil')}Edit</button><button class="btn btn-primary" data-send>${UI.icon('send')}Send to client</button>`
      : st === 'Sent' ? `<button class="btn" data-edit>${UI.icon('pencil')}Edit</button><button class="btn" data-offline>${UI.icon('file-up')}Record signed copy</button><button class="btn btn-primary" data-send>${UI.icon('send')}Resend</button>` : '') : '';
    el.innerHTML = UI.pageHeader({
      crumbs: [{ label: 'Contracts', href: 'contracts' }, { label: c.id }], title: c.title,
      desc: `${UI.badge(st)} &nbsp;${esc(c.type)} · ${manage ? `<a href="clients/${c.clientId}?tab=contracts">${esc(Calc.clientName(c.clientId))}</a>` : esc(Calc.clientName(c.clientId))} · ${scopeLabel(c)}`,
      actions: actions + `<a class="btn" href="${docHref(c)}" download="${esc((c.fileName || c.title).replace(/\.\w+$/, ''))}.txt">${UI.icon('download')}Download</a>`,
    }) + `<div class="grid grid-12">
      <div class="col-8 stack"><div class="card card-pad"><div class="section-title">Agreement</div>
        <dl class="kv"><dt>Type</dt><dd>${esc(c.type)}</dd><dt>Client</dt><dd>${esc(Calc.clientName(c.clientId))}</dd><dt>Applies to</dt><dd>${scopeLabel(c)}</dd>
          <dt>Value</dt><dd>${c.value ? U.money(c.value) : '—'}</dd><dt>Term</dt><dd>${U.date(c.startDate)} – ${U.date(c.endDate)}</dd>
          ${c.fileName ? `<dt>Document</dt><dd>${UI.icon('file-text', 'ico-sm')} ${esc(c.fileName)}</dd>` : ''}</dl>
        <div class="section-title" style="margin-top:18px">Key terms</div><p class="text-2" style="white-space:pre-wrap;font-size:13.5px;line-height:1.6">${esc(c.terms || '')}</p></div>
        <div class="card card-pad"><div class="section-title">${UI.icon('history')}History</div><div class="list">
          ${[[c.createdAt, 'Created', 'file-plus'], [c.sentAt, 'Sent to client', 'send'], [c.signedAt, c.signedAt ? 'Signed by ' + c.signerName : '', 'file-check-2'], [c.declinedAt, 'Declined by client', 'file-x-2']]
            .filter((x) => x[0] && x[1]).map(([d, t, i]) => `<div class="list-item">${UI.icon(i)}<span class="grow">${esc(t)}</span><span class="muted" style="font-size:12px">${U.date(d)}</span></div>`).join('')}</div></div></div>
      <div class="col-4 stack" data-sign>${signCard(c)}</div></div>`;
    const q = (s) => el.querySelector(s);
    if (q('[data-edit]')) q('[data-edit]').onclick = () => openForm({ contract: c });
    if (q('[data-send]')) q('[data-send]').onclick = () => { sendContract(c); AOS.Router.reload(); };
    if (q('[data-offline]')) q('[data-offline]').onclick = () => offlineForm(c);
    if (q('[data-del]')) q('[data-del]').onclick = async () => { if (await UI.confirm({ title: 'Delete draft?', message: `"${esc(c.title)}" will be removed.`, confirm: 'Delete' })) { S.remove('contracts', c.id); UI.toast('Draft deleted.'); AOS.Router.go('contracts'); } };
    const f = q('#sgf');
    if (!f) return;
    const pad = signaturePad(q('[data-pad]'));
    q('[data-clear]').onclick = () => pad.clear();
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!UI.validate(f)) return;
      markSigned(c, { signerName: f.signerName.value.trim(), signedVia: 'portal', signature: pad.get() });
      UI.toast('Contract signed — thank you! A copy is saved here.'); AOS.Router.reload();
    });
    q('[data-decline]').onclick = () => {
      UI.modal({
        title: 'Decline this contract?', size: 'sm',
        body: `<form id="dcl">${UI.field('Tell the agency why', `<textarea class="textarea" name="reason" required placeholder="e.g. Please change the payment schedule to 3 milestones."></textarea>`)}</form>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-danger" data-ok>Decline</button>`,
        onOpen(root, close) {
          root.querySelector('[data-ok]').onclick = () => {
            const d = root.querySelector('#dcl');
            if (!UI.validate(d)) return;
            S.update('contracts', c.id, { status: 'Declined', declineReason: d.reason.value.trim(), declinedAt: new Date().toISOString() }, { noSave: true });
            S.notify(adminUsers(), `${Calc.clientName(c.clientId)} declined "${c.title}"`, 'contracts/' + c.id, 'file-x-2');
            UI.toast('Your feedback was sent to the agency.'); close(); AOS.Router.reload();
          };
        },
      });
    };
  }

  AOS.Router.register('contracts', { title: 'Contracts', roles: ['admin', 'client'], render: listPage });
  AOS.Router.register('contracts/:id', { title: (pr) => (S.get('contracts', pr.id) || {}).title || 'Contract', roles: ['admin', 'client'], render: detailPage });

  AOS.Contracts = { renderList, openForm, forClient, forProject, awaiting };
})(window.AOS);
