/* Maxagency OS — client subscriptions & manual (partial) payment tracking.
 * Financial records live here, separate from client marketing growth metrics.
 */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, UI = AOS.UI, C = AOS.C, Calc = AOS.Calc, Auth = AOS.Auth, esc = U.esc;

  const SERVICES = ['Social media management', 'Paid ads', 'SEO content', 'Website development', 'Online ordering web app', 'Mobile app', 'Product photoshoot', 'Branding & design', 'Video production', 'IT support & maintenance'];
  const PACKAGE_SERVICES = {
    Marketing: ['Social media management', 'Paid ads'],
    'Marketing + Software': ['Social media management', 'Paid ads', 'Website development'],
    'IT Services': ['Website development', 'IT support & maintenance'],
    'Custom Package': [],
  };

  const isAdmin = () => Auth.is('admin');
  const visibleSub = (id) => { const s = S.get('subscriptions', id); return s && (isAdmin() || (Auth.is('client') && s.clientId === Auth.clientId)) ? s : null; };
  const paymentsFor = (subId) => Calc.subPayments(subId).filter((p) => isAdmin() || p.status !== 'Rejected');
  const adminUserIds = () => S.where('users', (u) => u.role === 'admin' && u.agencyId === (S.db.settings.agencyId || 'AG-101')).map((u) => u.id);

  /** live advance / remaining calculator markup */
  const calcBox = (agreed, pct) => {
    const adv = Math.round((Number(agreed) || 0) * (Number(pct) || 0) / 100);
    return `<div class="grid grid-2" style="gap:10px">
      <div class="metric"><div class="k">Advance amount</div><div class="v">${U.money(adv)}</div></div>
      <div class="metric"><div class="k">Remaining balance</div><div class="v">${U.money(Math.max(0, (Number(agreed) || 0) - adv))}</div></div></div>`;
  };

  /* ---------------- status side-effects ---------------- */
  function afterPaymentChange(sub) {
    const f = Calc.subFinance(sub);
    if (f.advancePaid && f.collected > 0 && ['Pending', 'Under Review', 'Approved'].includes(sub.status)) {
      sub.status = 'Active'; sub.servicesActive = true;
      S.log({ type: 'payment', text: `activated subscription ${sub.id} for ${Calc.clientName(sub.clientId)} — advance received`, clientId: sub.clientId, link: 'subscriptions/' + sub.id }, { noSave: true });
      UI.toast('Advance received — subscription is now <b>Active</b>.', 'info');
    } else if (sub.status === 'Pending' && f.pending > 0) sub.status = 'Under Review';
    S.save();
  }

  function verify(payId) {
    const p = S.get('payments', payId); if (!p) return;
    const sub = S.get('subscriptions', p.subscriptionId);
    Object.assign(p, { status: 'Verified', verifiedBy: Auth.actorId(), verifiedAt: new Date().toISOString() });
    S.log({ type: 'payment', text: `verified payment of ${U.money(p.amount)} from ${Calc.clientName(p.clientId)} (${p.reference || p.mode})`, clientId: p.clientId, link: 'subscriptions/' + p.subscriptionId }, { noSave: true });
    S.notify(S.userIdsForClient(p.clientId), `Payment of ${U.money(p.amount)} received and verified — thank you!`, 'subscriptions/' + p.subscriptionId, 'badge-check');
    if (sub) afterPaymentChange(sub); else S.save();
    UI.toast(`Payment ${p.id} verified.`);
  }
  async function reject(payId) {
    const p = S.get('payments', payId); if (!p) return false;
    const reason = await UI.prompt({ title: 'Reject payment', label: 'Reason for rejection', placeholder: 'e.g. Cheque returned, UTR not found in bank statement', confirm: 'Reject payment', multiline: true, help: 'The client will not see rejected payments; this reason is kept for your records.' });
    if (!reason) return false;
    Object.assign(p, { status: 'Rejected', rejectReason: reason, verifiedBy: Auth.actorId(), verifiedAt: new Date().toISOString() });
    S.log({ type: 'payment', text: `rejected payment of ${U.money(p.amount)} from ${Calc.clientName(p.clientId)} — ${reason}`, clientId: p.clientId, link: 'subscriptions/' + p.subscriptionId });
    UI.toast(`Payment ${p.id} rejected.`, 'warning');
    return true;
  }

  function viewProof(p) {
    const pr = p.proof;
    UI.modal({
      title: 'Payment proof', desc: `${esc(p.id)} · ${U.money(p.amount)} · ${esc(p.reference || p.mode)}`, size: 'md',
      body: pr && pr.dataUrl && pr.dataUrl.startsWith('data:image')
        ? `<img src="${esc(pr.dataUrl)}" alt="Payment proof" style="border-radius:12px;border:1px solid var(--border);margin:0 auto;max-height:60vh">`
        : pr ? UI.callout(`<b>${esc(pr.name)}</b><br>File preview is not stored in this demo (only metadata).`, 'info') : UI.empty({ icon: 'file-x', title: 'No proof uploaded' }),
      footer: '<button class="btn" data-close>Close</button>',
    });
  }

  /* ---------------- create / edit subscription ---------------- */
  function openForm({ clientId, sub } = {}) {
    if (!isAdmin()) return UI.toast('Only the agency admin can manage subscriptions.', 'error');
    const s = sub || {};
    const pkg = s.package || 'Marketing';
    const services = s.services || PACKAGE_SERVICES[pkg];
    const cid = s.clientId || clientId || '';
    UI.modal({
      title: sub ? 'Edit subscription terms' : 'Create subscription', size: 'lg',
      desc: 'Record the commercially agreed price — discounts and partial advances are fully supported.',
      body: `<form class="form-grid" id="subForm">
        ${UI.field('Client', '<div id="sf-client" data-required="Select the client for this subscription."></div>', { required: true, span: true })}
        ${UI.field('Service package', `<select class="select" name="package" required>${UI.options(C.PACKAGES, pkg)}</select>`, { required: true })}
        ${UI.field('Billing frequency', `<select class="select" name="billing">${UI.options(C.BILLING, s.billing || 'Monthly')}</select>`, { tip: 'How often invoices are raised. The agreed amount below is the total contract value for the whole term.' })}
        <div class="field span-2"><span class="label">Services included</span><div class="row wrap" style="gap:8px 16px" id="sf-services">${SERVICES.map((x) => `<label class="check"><input type="checkbox" name="services[]" value="${esc(x)}" ${services.includes(x) ? 'checked' : ''}>${esc(x)}</label>`).join('')}</div></div>
        ${UI.field('List price (₹)', `<input class="input" type="number" min="0" step="1" name="listPrice" value="${esc(s.listPrice || '')}" placeholder="Standard rate card price">`, { help: 'Optional — shows the discount given.' })}
        ${UI.field('Agreed contract value (₹)', `<input class="input" type="number" min="1" step="1" name="agreedPrice" value="${esc(s.agreedPrice || '')}" required placeholder="e.g. 30000">`, { required: true, tip: 'The manually negotiated total for the subscription term.' })}
        ${UI.field('Advance payment %', `<input class="input" type="number" min="0" max="100" step="1" name="advancePct" value="${esc(s.advancePct !== undefined ? s.advancePct : 50)}" required>`, { required: true, tip: 'Share of the agreed value expected up-front. 100% advance is not required.' })}
        <div class="field"><span class="label">Calculated</span><div id="sf-calc"></div></div>
        ${UI.field('Start date', `<input class="input" type="date" name="startDate" value="${U.ymd(s.startDate || new Date())}" required>`, { required: true })}
        ${UI.field('End date', `<input class="input" type="date" name="endDate" value="${U.ymd(s.endDate || U.addMonths(new Date(), 12))}" required>`, { required: true })}
        ${sub ? '' : UI.field('Initial status', `<select class="select" name="status">${UI.options(C.SUB_STATUS.slice(0, 4), 'Pending')}</select>`)}
        <div class="field ${sub ? 'span-2' : ''}" style="justify-content:flex-end"><label class="switch"><input type="checkbox" name="partial" ${s.partialActivationApproved ? 'checked' : ''}>Activate services before full payment ${UI.tip('Turn on when the commercial agreement allows work to start on a partial payment.')}</label></div>
        ${UI.field('Internal notes', `<textarea class="textarea" name="notes" placeholder="Negotiation notes (never shown to the client)">${esc(s.notes || '')}</textarea>`, { span: true })}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>${UI.icon('check')}${sub ? 'Save changes' : 'Create subscription'}</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#subForm');
        const pick = UI.picker(root.querySelector('#sf-client'), { name: 'clientId', options: UI.clientOptions(S.all('clients')), value: cid, placeholder: 'Search clients…' });
        if (sub || clientId) pick.el.querySelector('.picker-btn').disabled = true;
        const recalc = () => { root.querySelector('#sf-calc').innerHTML = calcBox(f.agreedPrice.value, f.advancePct.value); };
        f.addEventListener('input', recalc);
        f.package.addEventListener('change', () => { const pre = PACKAGE_SERVICES[f.package.value] || []; f.querySelectorAll('[name="services[]"]').forEach((c) => { c.checked = pre.includes(c.value); }); });
        recalc();
        root.querySelector('[data-save]').onclick = () => {
          if (!UI.validate(f)) return;
          const v = UI.formValues(f);
          if (new Date(v.endDate) <= new Date(v.startDate)) { f.endDate.setCustomValidity('End date must be after the start date.'); f.endDate.reportValidity(); f.endDate.setCustomValidity(''); return; }
          const data = {
            clientId: v.clientId, package: v.package, services: v.services, listPrice: Number(v.listPrice) || 0, agreedPrice: Number(v.agreedPrice),
            billing: v.billing, advancePct: Number(v.advancePct), startDate: new Date(v.startDate).toISOString(), endDate: new Date(v.endDate).toISOString(),
            renewalDate: new Date(new Date(v.endDate).getTime() - 7 * U.DAY).toISOString(), partialActivationApproved: v.partial, notes: v.notes,
          };
          let rec;
          if (sub) {
            rec = S.update('subscriptions', sub.id, Object.assign(data, v.partial && !sub.servicesActive ? { servicesActive: true } : {}));
            S.log({ type: 'payment', text: `updated subscription terms for ${Calc.clientName(rec.clientId)} (${U.money(rec.agreedPrice)})`, clientId: rec.clientId, link: 'subscriptions/' + rec.id });
            UI.toast('Subscription updated.');
          } else {
            rec = S.insert('subscriptions', Object.assign(data, { status: v.status || 'Pending', servicesActive: v.status === 'Active' || v.partial, adjustments: [], createdBy: Auth.actorId() }), { noSave: true });
            S.log({ type: 'payment', text: `created ${rec.package} subscription for ${Calc.clientName(rec.clientId)} — ${U.money(rec.agreedPrice)}, ${rec.advancePct}% advance`, clientId: rec.clientId, link: 'subscriptions/' + rec.id });
            UI.toast(`Subscription <b>${rec.id}</b> created.`);
          }
          close();
          AOS.Router.go('subscriptions/' + rec.id);
        };
      },
    });
  }

  /* ---------------- record payment (admin) / upload proof (client) ---------------- */
  function openPayment(subId, opts = {}) {
    const clientMode = Auth.is('client');
    if (!isAdmin() && !clientMode) return UI.toast('You do not have permission to record payments.', 'error');
    let sub = subId ? visibleSub(subId) : null;
    const subs = (isAdmin() ? S.all('subscriptions') : AOS.Scope.subscriptions()).filter((s) => !['Cancelled'].includes(s.status));
    if (!sub && !subs.length) return UI.toast('Create a subscription first.', 'warning');
    UI.modal({
      title: clientMode ? 'Upload payment proof' : 'Record payment', size: 'md',
      desc: clientMode ? 'Share your transfer details — our accounts team will verify and confirm.' : 'Each payment is saved as an individual transaction. Partial payments are fine.',
      body: `<form class="form-grid" id="payForm">
        ${sub ? '' : UI.field('Subscription', `<select class="select" name="subId" required>${UI.options(subs.map((s) => ({ value: s.id, label: `${Calc.clientName(s.clientId)} — ${s.package} (${s.id})` })), '', 'Select subscription…')}</select>`, { span: true, required: true })}
        <div class="span-2" id="pf-sum"></div>
        ${UI.field('Amount (₹)', '<input class="input" type="number" name="amount" min="1" step="1" required>', { required: true })}
        ${UI.field('Payment date', `<input class="input" type="date" name="date" value="${U.ymd(new Date())}" max="${U.ymd(new Date())}" required>`, { required: true })}
        ${UI.field('Payment mode', `<select class="select" name="mode">${UI.options(C.PAY_MODES, 'UPI')}</select>`)}
        ${UI.field('Transaction reference', '<input class="input" name="reference" placeholder="UTR / UPI ref / cheque no." required>', { required: true, help: 'Not required for cash payments.' })}
        <div class="field span-2"><span class="label">Payment proof ${UI.tip('Screenshot or receipt of the transfer. Images are compressed and stored in this demo.')}</span>
          <label class="dropzone" id="pf-drop">${UI.icon('upload-cloud')}<div style="margin-top:6px;font-weight:600">Click to upload or drop a file</div><div style="font-size:12px">PNG, JPG or PDF</div><input type="file" name="proofFile" accept="image/*,application/pdf"></label>
          <div id="pf-prev" class="help"></div></div>
        ${UI.field('Note', '<input class="input" name="note" placeholder="e.g. Advance (50%), Instalment 2">', { span: true })}
        ${clientMode ? '' : `<div class="span-2"><label class="check"><input type="checkbox" name="verifyNow">Mark as verified now (funds already confirmed in bank)</label></div>`}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>${UI.icon(clientMode ? 'send' : 'indian-rupee')}${clientMode ? 'Submit for verification' : 'Record payment'}</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#payForm');
        let proof = null;
        const paint = () => {
          const s = sub || (f.subId && S.get('subscriptions', f.subId.value));
          const box = root.querySelector('#pf-sum');
          if (!s) { box.innerHTML = ''; return; }
          const fin = Calc.subFinance(s);
          box.innerHTML = `<div class="metric-grid">
            <div class="metric"><div class="k">Agreed value</div><div class="v">${U.money(fin.agreed)}</div></div>
            <div class="metric"><div class="k">Collected</div><div class="v text-success">${U.money(fin.collected)}</div></div>
            <div class="metric"><div class="k">Awaiting verification</div><div class="v text-warning">${U.money(fin.pending)}</div></div>
            <div class="metric"><div class="k">Outstanding</div><div class="v">${U.money(fin.outstanding)}</div></div></div>`;
          const def = fin.collected === 0 && fin.pending === 0 ? fin.advance : Math.max(0, fin.outstanding - fin.pending);
          if (!f.amount.dataset.touched) f.amount.value = def || '';
          f.amount.max = Math.max(1, fin.outstanding);
          if (!f.note.value) f.note.value = fin.collected === 0 && fin.pending === 0 ? `Advance (${s.advancePct}%)` : 'Instalment';
        };
        f.amount.addEventListener('input', () => { f.amount.dataset.touched = '1'; });
        if (f.subId) f.subId.addEventListener('change', () => { f.note.value = ''; paint(); });
        f.mode.addEventListener('change', () => { f.reference.required = f.mode.value !== 'Cash'; });
        const fileInp = f.proofFile, drop = root.querySelector('#pf-drop');
        const take = async (file) => { proof = await UI.readFile(file); root.querySelector('#pf-prev').innerHTML = proof ? `${UI.icon('paperclip', 'ico-xs')} ${esc(proof.name)} · ${U.fileSize(proof.size)}${proof.tooLarge ? ' (metadata only — file too large for demo storage)' : ''}` : ''; };
        fileInp.addEventListener('change', () => take(fileInp.files[0]));
        drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('over'));
        drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); });
        paint();
        root.querySelector('[data-save]').onclick = () => {
          const s = sub || (f.subId && S.get('subscriptions', f.subId.value));
          if (!UI.validate(f) || !s) return;
          const fin = Calc.subFinance(s);
          const v = UI.formValues(f);
          if (v.amount > fin.outstanding) { f.amount.setCustomValidity(`Amount exceeds the outstanding balance of ${U.money(fin.outstanding)}. Use “Add adjustment” on the subscription if the agreed value changed.`); f.amount.reportValidity(); f.amount.setCustomValidity(''); return; }
          const verified = !clientMode && v.verifyNow;
          const p = S.insert('payments', {
            subscriptionId: s.id, clientId: s.clientId, amount: v.amount, date: new Date(v.date).toISOString(), mode: v.mode, reference: v.reference,
            proof: proof ? { name: proof.name, mime: proof.mime, dataUrl: proof.dataUrl || null } : null, status: verified ? 'Verified' : 'Pending', note: v.note,
            recordedBy: Auth.actorId(), verifiedBy: verified ? Auth.actorId() : null, verifiedAt: verified ? new Date().toISOString() : null,
          }, { noSave: true });
          S.log({ type: 'payment', text: clientMode ? `uploaded payment proof of ${U.money(p.amount)} for verification` : `recorded ${verified ? 'verified ' : ''}payment of ${U.money(p.amount)} from ${Calc.clientName(s.clientId)}`, clientId: s.clientId, link: 'subscriptions/' + s.id }, { noSave: true });
          if (clientMode || !verified) S.notify(adminUserIds(), `Payment of ${U.money(p.amount)} from ${Calc.clientName(s.clientId)} needs verification`, 'subscriptions/' + s.id, 'indian-rupee');
          afterPaymentChange(s);
          UI.toast(clientMode ? 'Thanks! Your payment proof was sent for verification.' : `Payment <b>${p.id}</b> recorded${verified ? ' and verified' : ' — awaiting verification'}.`);
          close();
          if (opts.onDone) opts.onDone(); else AOS.Router.reload();
        };
      },
    });
  }

  /* ---------------- shared bits ---------------- */
  function finTiles(sub) {
    const f = Calc.subFinance(sub);
    return `<div class="stats">
      ${UI.stat({ label: 'Agreed value', value: U.money(f.agreed), icon: 'handshake', tone: 'primary', foot: sub.listPrice && sub.listPrice > sub.agreedPrice ? `<s>${U.money(sub.listPrice)}</s> list · ${Math.round((1 - sub.agreedPrice / sub.listPrice) * 100)}% off` : (sub.adjustments || []).length ? 'Includes adjustments' : '' })}
      ${UI.stat({ label: `Advance (${sub.advancePct}%)`, value: U.money(f.advance), icon: 'wallet', tone: f.advancePaid ? 'success' : 'warning', foot: f.advancePaid ? UI.badge('Advance received', 'success') : UI.badge('Advance pending', 'warning') })}
      ${UI.stat({ label: 'Collected', value: U.money(f.collected), icon: 'badge-check', tone: 'success', foot: `${f.paidPct}% of agreed value` })}
      ${UI.stat({ label: 'Awaiting verification', value: U.money(f.pending), icon: 'hourglass', tone: 'warning' })}
      ${UI.stat({ label: 'Outstanding balance', value: U.money(f.outstanding), icon: 'scale', tone: f.outstanding ? 'danger' : 'success' })}
    </div>`;
  }

  function paymentTable(host, sub, onChange) {
    const rows = paymentsFor(sub.id);
    UI.table(host, {
      rows, pageSize: 8, sort: { key: 'date', dir: 'desc' },
      empty: { icon: 'receipt', title: 'No payments yet', text: isAdmin() ? 'Record the advance or any instalment the client has paid.' : 'Payments you make will appear here.' },
      columns: [
        { key: 'id', label: 'Txn ID', sortable: true, render: (p) => `<span class="mono">${esc(p.id)}</span>` },
        { key: 'date', label: 'Date', sortable: true, sortValue: (p) => new Date(p.date).getTime(), render: (p) => U.date(p.date) },
        { key: 'amount', label: 'Amount', sortable: true, cls: 'num', render: (p) => `<b>${U.money(p.amount)}</b>` },
        { key: 'mode', label: 'Mode', hideSm: true },
        { key: 'reference', label: 'Reference', hideSm: true, render: (p) => `<span class="mono">${esc(p.reference || '—')}</span>${p.note ? `<div class="muted" style="font-size:12px">${esc(p.note)}</div>` : ''}` },
        { key: 'proof', label: 'Proof', render: (p) => p.proof ? `<button class="btn btn-ghost btn-xs" data-proof="${p.id}">${UI.icon('paperclip')}View</button>` : '<span class="muted">—</span>' },
        { key: 'status', label: 'Status', sortable: true, render: (p) => UI.badge(p.status === 'Pending' ? 'Pending' : p.status) + (p.rejectReason && isAdmin() ? `<div class="muted" style="font-size:11.5px;margin-top:3px">${esc(p.rejectReason)}</div>` : '') },
        { key: 'by', label: 'Recorded / verified', hideSm: true, render: (p) => `<div style="font-size:12.5px">${esc(Calc.person(p.recordedBy).name)}</div>${p.verifiedBy ? `<div class="muted" style="font-size:11.5px">✓ ${esc(Calc.person(p.verifiedBy).name)} · ${U.dateShort(p.verifiedAt)}</div>` : ''}` },
        ...(isAdmin() ? [{ key: 'act', label: '', render: (p) => p.status === 'Pending' ? `<div class="btn-group" style="flex-wrap:nowrap"><button class="btn btn-success btn-xs" data-verify="${p.id}">${UI.icon('check')}Verify</button><button class="btn btn-xs" data-reject="${p.id}">Reject</button></div>` : '' }] : []),
      ],
    });
    bindPayActions(host, onChange);
  }
  function bindPayActions(host, onChange) {
    U.on(host, 'click', '[data-proof]', (e, el) => viewProof(S.get('payments', el.dataset.proof)));
    U.on(host, 'click', '[data-verify]', (e, el) => { verify(el.dataset.verify); onChange(); });
    U.on(host, 'click', '[data-reject]', async (e, el) => { if (await reject(el.dataset.reject)) onChange(); });
  }

  /* ---------------- list page ---------------- */
  function renderList(el) {
    if (Auth.is('client')) return renderBilling(el);
    const subs = S.all('subscriptions');
    const fin = Calc.finance(subs);
    const pending = S.where('payments', (p) => p.status === 'Pending').sort((a, b) => new Date(b.date) - new Date(a.date));
    el.innerHTML = `${UI.pageHeader({
      title: 'Subscriptions & Payments', icon: null,
      desc: 'Negotiated contracts, advances and every individual payment. These financial records are kept separate from client marketing growth metrics.',
      actions: `<button class="btn" data-pay>${UI.icon('indian-rupee')}Record payment</button><button class="btn btn-primary" data-new>${UI.icon('plus')}Create subscription</button>`,
    })}
      <div class="stats stagger" style="margin-bottom:16px">
        ${UI.stat({ label: 'Total agreed value', value: U.money(fin.agreed, { compact: true }), icon: 'handshake', tone: 'primary', tip: 'Sum of negotiated contract values (incl. adjustments), excluding cancelled subscriptions.' })}
        ${UI.stat({ label: 'Amount collected', value: U.money(fin.collected, { compact: true }), icon: 'badge-check', tone: 'success', foot: fin.agreed ? Math.round(fin.collected / fin.agreed * 100) + '% of agreed' : '' })}
        ${UI.stat({ label: 'Pending verification', value: U.money(fin.pending, { compact: true }), icon: 'hourglass', tone: 'warning', foot: pending.length + ' payment' + (pending.length === 1 ? '' : 's') })}
        ${UI.stat({ label: 'Outstanding balance', value: U.money(fin.outstanding, { compact: true }), icon: 'scale', tone: 'danger' })}
        ${UI.stat({ label: 'Recurring monthly value', value: U.money(fin.mrr, { compact: true }), icon: 'repeat', tone: 'info', tip: 'Active/approved recurring contracts normalised to a monthly amount. One-time projects are excluded.' })}
      </div>
      <div class="card" style="margin-bottom:16px"><div class="card-h"><div><h3>${UI.icon('hourglass')}Payments awaiting verification</h3><div class="sub">Check the bank statement, then verify or reject each transaction.</div></div></div>
        <div class="card-b" id="pendBox"></div></div>
      <div class="card card-flush" id="subTable"></div>`;
    const pend = el.querySelector('#pendBox');
    pend.innerHTML = pending.length ? `<div class="list">${pending.map((p) => `<div class="list-item">
        <span class="file-ic tone-warning">${UI.icon('indian-rupee')}</span>
        <div class="grow"><div class="fw-6">${U.money(p.amount)} · ${esc(Calc.clientName(p.clientId))}</div><div class="muted" style="font-size:12.5px">${esc(p.mode)} · <span class="mono">${esc(p.reference || '—')}</span> · ${U.date(p.date)} · ${esc(p.note || '')}</div></div>
        ${p.proof ? `<button class="btn btn-ghost btn-sm" data-proof="${p.id}">${UI.icon('paperclip')}Proof</button>` : ''}
        <a class="btn btn-ghost btn-sm hide-sm" href="subscriptions/${p.subscriptionId}">Open</a>
        <button class="btn btn-success btn-sm" data-verify="${p.id}">${UI.icon('check')}Verify</button><button class="btn btn-sm" data-reject="${p.id}">Reject</button></div>`).join('')}</div>`
      : UI.empty({ icon: 'check-check', title: 'All payments verified', text: 'New payments and client-uploaded proofs will appear here.' });
    bindPayActions(pend, () => AOS.Router.reload());
    el.querySelector('[data-new]').onclick = () => openForm({});
    el.querySelector('[data-pay]').onclick = () => openPayment(null);
    UI.table(el.querySelector('#subTable'), {
      rows: subs, pageSize: 10, sort: { key: 'renewalDate', dir: 'asc' },
      search: (s) => [s.id, Calc.clientName(s.clientId), s.package, s.status].join(' '), searchPlaceholder: 'Search client, package, ID…',
      filters: [{ key: 'status', label: 'Statuses', options: C.SUB_STATUS }, { key: 'package', label: 'Packages', options: C.PACKAGES }, { key: 'billing', label: 'Billing', options: C.BILLING }],
      onRowClick: (s) => AOS.Router.go('subscriptions/' + s.id),
      empty: { icon: 'receipt-indian-rupee', title: 'No subscriptions yet', action: '<button class="btn btn-primary" data-new2>Create subscription</button>' },
      columns: [
        { key: 'client', label: 'Client', sortable: true, sortValue: (s) => Calc.clientName(s.clientId), render: (s) => { const c = Calc.client(s.clientId); return `<div class="person">${UI.avatar(c ? { name: c.name, photo: c.logo } : 'Client', 'sm', { square: true })}<div><a class="nm" href="subscriptions/${s.id}" style="color:var(--text)">${esc(c ? c.name : '—')}</a><div class="sb mono">${esc(s.id)}</div></div></div>`; } },
        { key: 'package', label: 'Package', sortable: true },
        { key: 'agreedPrice', label: 'Agreed vs list', sortable: true, cls: 'num', sortValue: (s) => Calc.adjustedPrice(s), render: (s) => `<b>${U.money(Calc.adjustedPrice(s))}</b>${s.listPrice > s.agreedPrice ? `<div class="muted" style="font-size:11.5px"><s>${U.money(s.listPrice)}</s></div>` : ''}` },
        { key: 'billing', label: 'Billing', hideSm: true },
        { key: 'advancePct', label: 'Advance', sortable: true, hideSm: true, render: (s) => s.advancePct + '%' },
        { key: 'paid', label: 'Paid', sortable: true, sortValue: (s) => Calc.subFinance(s).paidPct, render: (s) => `<div style="min-width:110px">${UI.progress(Calc.subFinance(s).paidPct)}</div>` },
        { key: 'outstanding', label: 'Outstanding', sortable: true, cls: 'num', sortValue: (s) => Calc.subFinance(s).outstanding, render: (s) => U.money(Calc.subFinance(s).outstanding) },
        { key: 'status', label: 'Status', sortable: true, render: (s) => UI.badge(s.status) + (s.partialActivationApproved && Calc.subFinance(s).outstanding ? `<div style="margin-top:3px"><span class="chip" style="height:20px;font-size:11px" data-tip="Services active on partial payment as agreed">${UI.icon('zap')}Partial</span></div>` : '') },
        { key: 'renewalDate', label: 'Renewal', sortable: true, hideSm: true, sortValue: (s) => new Date(s.renewalDate).getTime(), render: (s) => { const d = U.daysFromToday(s.renewalDate); return `${U.date(s.renewalDate)}${['Active', 'Approved'].includes(s.status) && d <= 30 && d >= -7 ? `<div style="font-size:11.5px" class="${d < 0 ? 'text-danger' : 'text-warning'}">${d < 0 ? 'overdue' : 'in ' + d + ' days'}</div>` : ''}`; } },
      ],
    });
  }

  /* ---------------- client billing page ---------------- */
  function renderBilling(el) {
    const subs = AOS.Scope.subscriptions();
    el.innerHTML = `${UI.pageHeader({ title: 'Billing', desc: 'Your plan with us, what you have paid and what is due. Upload a payment proof and our accounts team will confirm it.', actions: subs.length ? `<button class="btn btn-primary" data-up>${UI.icon('upload')}Upload payment proof</button>` : '' })}<div class="stack" id="bl"></div>`;
    const host = el.querySelector('#bl');
    if (!subs.length) { host.innerHTML = `<div class="card">${UI.empty({ icon: 'receipt', title: 'No active plan', text: 'Your account manager will share your subscription details here.' })}</div>`; return; }
    subs.forEach((s) => {
      const box = document.createElement('div');
      box.className = 'card';
      box.innerHTML = `<div class="card-h"><div><h3>${UI.icon('package')}${esc(s.package)} ${UI.badge(s.status)}</h3><div class="sub">${U.date(s.startDate)} – ${U.date(s.endDate)} · ${esc(s.billing)} billing · Renews ${U.date(s.renewalDate)}</div></div><a class="btn btn-sm" href="subscriptions/${s.id}">View details</a></div>
        <div class="card-b">${finTiles(s)}<div class="row wrap" style="gap:6px;margin-top:14px">${(s.services || []).map((x) => UI.chip(x, 'check')).join('')}</div></div>
        <div class="card-b" style="padding-top:0"><div class="section-title">Payment history</div><div class="card card-flush" data-pt></div></div>`;
      host.appendChild(box);
      paymentTable(box.querySelector('[data-pt]'), s, () => AOS.Router.reload());
    });
    el.querySelector('[data-up]').onclick = () => openPayment(subs.length === 1 ? subs[0].id : null);
  }

  /* ---------------- detail page ---------------- */
  function renderDetail(el, { id }) {
    const sub = visibleSub(id);
    if (!sub) { el.innerHTML = UI.empty({ icon: 'file-x', title: 'Subscription not found', text: 'It may have been removed or you do not have access.', action: '<a class="btn btn-primary" href="subscriptions">Back to subscriptions</a>' }); return; }
    const c = Calc.client(sub.clientId);
    const admin = isAdmin();
    const f = Calc.subFinance(sub);
    const months = Calc.termMonths(sub);
    el.innerHTML = `${UI.pageHeader({
      title: `${c ? c.name : 'Client'} — ${sub.package}`,
      crumbs: [{ label: admin ? 'Subscriptions' : 'Billing', href: 'subscriptions' }, { label: sub.id }],
      desc: `${UI.badge(sub.status)} ${sub.servicesActive ? UI.badge('Services active', 'success', { icon: 'zap' }) : UI.badge('Services not active', 'neutral')} <span class="muted" style="margin-left:6px">${U.date(sub.startDate)} – ${U.date(sub.endDate)}</span>`,
      actions: admin ? `<button class="btn" data-status>${UI.icon('toggle-right')}Change status</button><button class="btn" data-edit>${UI.icon('pencil')}Edit terms</button><button class="btn" data-renew>${UI.icon('refresh-cw')}Renew</button><button class="btn btn-primary" data-pay>${UI.icon('indian-rupee')}Record payment</button>`
        : (sub.status !== 'Cancelled' && f.outstanding ? `<button class="btn btn-primary" data-pay>${UI.icon('upload')}Upload payment proof</button>` : ''),
    })}
    ${finTiles(sub)}
    <div style="margin:14px 0 16px">${UI.progress(f.paidPct, { tone: f.paidPct >= 100 ? 'success' : '' })}<div class="muted" style="font-size:12px;margin-top:4px">${U.money(f.collected)} collected of ${U.money(f.agreed)}${f.pending ? ` · ${U.money(f.pending)} awaiting verification` : ''}</div></div>
    <div class="grid grid-12">
      <div class="card col-7"><div class="card-h"><h3>${UI.icon('file-signature')}Commercial terms</h3></div><div class="card-b"><dl class="kv">
        <dt>Client</dt><dd>${admin ? `<a href="clients/${sub.clientId}">${esc(c ? c.name : '—')}</a>` : esc(c ? c.name : '—')}</dd>
        <dt>Package</dt><dd>${esc(sub.package)}</dd>
        <dt>Services</dt><dd><div class="row wrap" style="gap:6px">${(sub.services || []).map((x) => UI.chip(x)).join('') || '—'}</div></dd>
        ${sub.listPrice ? `<dt>List price</dt><dd>${U.money(sub.listPrice)}</dd>` : ''}
        <dt>Agreed value</dt><dd>${U.money(sub.agreedPrice)}${sub.listPrice > sub.agreedPrice ? ` <span class="badge tone-success no-dot">${Math.round((1 - sub.agreedPrice / sub.listPrice) * 100)}% negotiated discount</span>` : ''}</dd>
        ${(sub.adjustments || []).length ? `<dt>After adjustments</dt><dd>${U.money(f.agreed)}</dd>` : ''}
        <dt>Billing</dt><dd>${esc(sub.billing)} · ${months} month term</dd>
        <dt>Monthly value</dt><dd>${sub.billing === 'One-time' ? 'One-time contract' : U.money(Math.round(f.agreed / months))}</dd>
        <dt>Advance</dt><dd>${sub.advancePct}% = ${U.money(f.advance)} · Balance after advance ${U.money(f.agreed - f.advance)}</dd>
        <dt>Renewal date</dt><dd>${U.date(sub.renewalDate)} ${admin ? '<button class="btn btn-ghost btn-xs" data-renewal>' + UI.icon('calendar') + 'Change</button>' : ''}</dd>
        ${admin && sub.notes ? `<dt>Internal notes</dt><dd class="text-2" style="font-weight:450">${esc(sub.notes)}</dd>` : ''}
      </dl></div></div>
      <div class="col-5 stack">
        ${admin ? `<div class="card card-pad"><div class="section-title">${UI.icon('zap')}Service activation</div>
          <label class="switch"><input type="checkbox" data-active ${sub.servicesActive ? 'checked' : ''}>Services active</label>
          <p class="help" style="margin-top:8px">${sub.partialActivationApproved ? 'Partial-payment activation is <b>approved</b> under the commercial agreement.' : 'Services normally start once the advance is verified.'} ${UI.tip('You can activate services before full payment when the agreement allows it — the outstanding balance keeps being tracked.')}</p></div>` : ''}
        <div class="card"><div class="card-h"><div><h3>${UI.icon('sliders-horizontal')}Adjustments ${UI.tip('Manual changes to the agreed value: extra scope (+) or credits/discounts (−). Every change is recorded with a reason.')}</h3></div>${admin ? '<button class="btn btn-sm" data-adj>' + UI.icon('plus') + 'Add adjustment</button>' : ''}</div>
          <div class="card-b">${(sub.adjustments || []).length ? `<div class="list">${sub.adjustments.map((a) => `<div class="list-item"><span class="file-ic tone-${a.amount < 0 ? 'success' : 'warning'}">${UI.icon(a.amount < 0 ? 'minus' : 'plus')}</span><div class="grow"><div class="fw-6">${a.amount < 0 ? '−' : '+'}${U.money(Math.abs(a.amount))}</div><div class="muted" style="font-size:12.5px">${esc(a.reason)} · ${U.date(a.date)}${admin ? ' · ' + esc(Calc.person(a.by).name) : ''}</div></div></div>`).join('')}</div>` : '<p class="muted" style="font-size:13px">No adjustments to the agreed value.</p>'}</div></div>
      </div>
      <div class="card col-12"><div class="card-h"><div><h3>${UI.icon('receipt')}Payment history</h3><div class="sub">Every payment is an individual transaction record.</div></div></div><div class="card-b" style="padding:12px 0 0"><div data-pt></div></div></div>
    </div>`;
    paymentTable(el.querySelector('[data-pt]'), sub, () => AOS.Router.reload());
    const q = (s) => el.querySelector(s);
    if (q('[data-pay]')) q('[data-pay]').onclick = () => openPayment(sub.id);
    if (!admin) return;
    q('[data-edit]').onclick = () => openForm({ sub });
    q('[data-renew]').onclick = () => renew(sub);
    q('[data-adj]').onclick = () => addAdjustment(sub);
    q('[data-renewal]').onclick = () => changeRenewal(sub);
    q('[data-status]').onclick = (e) => UI.menu(e.currentTarget, [{ header: 'Set status' }].concat(C.SUB_STATUS.map((st) => ({ label: st + (st === sub.status ? ' (current)' : ''), icon: st === 'Cancelled' ? 'ban' : st === 'Active' ? 'zap' : 'circle-dot', danger: st === 'Cancelled', onClick: () => setStatus(sub, st) }))));
    q('[data-active]').onchange = async (e) => {
      const on = e.target.checked;
      if (on && !f.advancePaid && !sub.partialActivationApproved) {
        const ok = await UI.confirm({ title: 'Activate on partial payment?', message: `The advance of ${U.money(f.advance)} has not been fully received. Activate services anyway under the commercial agreement? The outstanding balance will continue to be tracked.`, confirm: 'Activate services', tone: 'primary', icon: 'zap' });
        if (!ok) { e.target.checked = false; return; }
        sub.partialActivationApproved = true;
      }
      sub.servicesActive = on;
      if (on && ['Pending', 'Under Review', 'Approved'].includes(sub.status)) sub.status = 'Active';
      S.log({ type: 'payment', text: `${on ? 'activated' : 'paused'} services for ${Calc.clientName(sub.clientId)}${on && f.outstanding ? ' (partial payment agreement)' : ''}`, clientId: sub.clientId, link: 'subscriptions/' + sub.id });
      UI.toast(on ? 'Services activated.' : 'Services paused.', on ? 'success' : 'warning');
      AOS.Router.reload();
    };
  }

  async function setStatus(sub, st) {
    if (st === sub.status) return;
    if (['Cancelled', 'Expired'].includes(st)) {
      const ok = await UI.confirm({ title: `Mark as ${st}?`, message: `Services for ${esc(Calc.clientName(sub.clientId))} will be deactivated. Payment history is kept.`, confirm: 'Mark as ' + st });
      if (!ok) return;
    }
    sub.status = st;
    if (['Cancelled', 'Expired'].includes(st)) sub.servicesActive = false;
    if (st === 'Active') sub.servicesActive = true;
    S.log({ type: 'payment', text: `changed subscription ${sub.id} (${Calc.clientName(sub.clientId)}) to ${st}`, clientId: sub.clientId, link: 'subscriptions/' + sub.id });
    UI.toast(`Status changed to <b>${st}</b>.`);
    AOS.Router.reload();
  }

  function addAdjustment(sub) {
    UI.modal({
      title: 'Add adjustment', size: 'sm', desc: 'Change the agreed value — e.g. extra scope or a goodwill credit.',
      body: `<form class="stack" style="gap:12px" id="adjF">
        <div class="seg" role="radiogroup"><button type="button" class="active" data-sign="1">${UI.icon('plus')}Increase</button><button type="button" data-sign="-1">${UI.icon('minus')}Credit / discount</button></div>
        ${UI.field('Amount (₹)', '<input class="input" type="number" min="1" step="1" name="amount" required>', { required: true })}
        ${UI.field('Reason', '<input class="input" name="reason" required placeholder="e.g. Added 4 extra reels in October">', { required: true })}</form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>Add adjustment</button>`,
      onOpen(root, close) {
        let sign = 1;
        U.on(root, 'click', '[data-sign]', (e, b) => { sign = +b.dataset.sign; root.querySelectorAll('[data-sign]').forEach((x) => x.classList.toggle('active', x === b)); });
        const f = root.querySelector('#adjF');
        f.onsubmit = (e) => { e.preventDefault(); root.querySelector('[data-ok]').click(); };
        root.querySelector('[data-ok]').onclick = () => {
          if (!UI.validate(f)) return;
          const amt = sign * Number(f.amount.value);
          if (Calc.adjustedPrice(sub) + amt < Calc.subFinance(sub).collected) { f.amount.setCustomValidity('The agreed value cannot drop below the amount already collected.'); f.amount.reportValidity(); f.amount.setCustomValidity(''); return; }
          sub.adjustments = sub.adjustments || [];
          sub.adjustments.push({ id: U.uid('adj'), date: new Date().toISOString(), amount: amt, reason: f.reason.value.trim(), by: Auth.actorId() });
          S.log({ type: 'payment', text: `adjusted ${Calc.clientName(sub.clientId)} subscription by ${amt < 0 ? '−' : '+'}${U.money(Math.abs(amt))} — ${f.reason.value.trim()}`, clientId: sub.clientId, link: 'subscriptions/' + sub.id });
          UI.toast('Adjustment recorded.'); close(); AOS.Router.reload();
        };
      },
    });
  }

  function changeRenewal(sub) {
    UI.modal({
      title: 'Change renewal date', size: 'sm',
      body: `<form id="rnF">${UI.field('Renewal date', `<input class="input" type="date" name="d" value="${U.ymd(sub.renewalDate)}" required>`, { help: 'We\'ll remind you before this date.' })}</form>`,
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>Save</button>',
      onOpen(root, close) {
        const f = root.querySelector('#rnF');
        const save = () => { if (!UI.validate(f)) return; S.update('subscriptions', sub.id, { renewalDate: new Date(f.d.value).toISOString() }); UI.toast('Renewal date updated.'); close(); AOS.Router.reload(); };
        root.querySelector('[data-ok]').onclick = save; f.onsubmit = (e) => { e.preventDefault(); save(); };
      },
    });
  }

  function renew(sub) {
    const months = Calc.termMonths(sub);
    UI.modal({
      title: 'Renew subscription', size: 'md', desc: 'Creates a new subscription period. The current one is marked Expired; its payment history is kept.',
      body: `<form class="form-grid" id="rwF">
        ${UI.field('New start date', `<input class="input" type="date" name="start" value="${U.ymd(sub.endDate)}" required>`, { required: true })}
        ${UI.field('New end date', `<input class="input" type="date" name="end" value="${U.ymd(U.addMonths(sub.endDate, months))}" required>`, { required: true })}
        ${UI.field('Agreed value (₹)', `<input class="input" type="number" min="1" name="price" value="${Calc.adjustedPrice(sub)}" required>`, { required: true })}
        ${UI.field('Advance %', `<input class="input" type="number" min="0" max="100" name="pct" value="${sub.advancePct}" required>`, { required: true })}
        ${Calc.subFinance(sub).outstanding ? `<div class="span-2">${UI.callout(`Current period still has ${U.money(Calc.subFinance(sub).outstanding)} outstanding — it stays on record after renewal.`, 'warning')}</div>` : ''}</form>`,
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>' + UI.icon('refresh-cw') + 'Renew</button>',
      onOpen(root, close) {
        const f = root.querySelector('#rwF');
        root.querySelector('[data-ok]').onclick = () => {
          if (!UI.validate(f)) return;
          if (new Date(f.end.value) <= new Date(f.start.value)) { f.end.setCustomValidity('End date must be after the start date.'); f.end.reportValidity(); f.end.setCustomValidity(''); return; }
          sub.status = 'Expired'; sub.servicesActive = false;
          const n = S.insert('subscriptions', {
            clientId: sub.clientId, package: sub.package, services: (sub.services || []).slice(), listPrice: sub.listPrice, agreedPrice: Number(f.price.value), billing: sub.billing,
            advancePct: Number(f.pct.value), startDate: new Date(f.start.value).toISOString(), endDate: new Date(f.end.value).toISOString(),
            renewalDate: new Date(new Date(f.end.value).getTime() - 7 * U.DAY).toISOString(), status: 'Pending', servicesActive: false,
            partialActivationApproved: sub.partialActivationApproved, adjustments: [], notes: 'Renewal of ' + sub.id, createdBy: Auth.actorId(), renewedFrom: sub.id,
          }, { noSave: true });
          S.log({ type: 'payment', text: `renewed subscription for ${Calc.clientName(sub.clientId)} — ${U.money(n.agreedPrice)}`, clientId: sub.clientId, link: 'subscriptions/' + n.id });
          UI.toast(`Renewed as <b>${n.id}</b>.`); close(); AOS.Router.go('subscriptions/' + n.id);
        };
      },
    });
  }

  /* ---------------- embeddable: client profile tab ---------------- */
  function renderClient(el, clientId) {
    if (!isAdmin()) { el.innerHTML = UI.empty({ icon: 'lock', title: 'Restricted', text: 'Subscription and payment records are visible to the agency admin only.' }); return; }
    const subs = S.where('subscriptions', (s) => s.clientId === clientId).sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
    const draw = () => renderClient(el, clientId);
    if (!subs.length) { el.innerHTML = `<div class="card">${UI.empty({ icon: 'receipt-indian-rupee', title: 'No subscription yet', text: 'Set up the agreed price, advance and billing for this client.', action: '<button class="btn btn-primary" data-new>' + UI.icon('plus') + 'Create subscription</button>' })}</div>`; el.querySelector('[data-new]').onclick = () => openForm({ clientId }); return; }
    el.innerHTML = `<div class="row between wrap" style="margin-bottom:12px"><p class="text-2">${subs.length} subscription${subs.length > 1 ? 's' : ''} · financial records are separate from marketing metrics.</p><div class="btn-group"><button class="btn btn-sm" data-new>${UI.icon('plus')}New subscription</button></div></div><div class="stack" id="cs"></div>`;
    el.querySelector('[data-new]').onclick = () => openForm({ clientId });
    const host = el.querySelector('#cs');
    subs.forEach((s) => {
      const box = document.createElement('div'); box.className = 'card';
      box.innerHTML = `<div class="card-h"><div><h3>${esc(s.package)} ${UI.badge(s.status)} <span class="mono muted" style="font-size:12px;font-weight:500">${esc(s.id)}</span></h3><div class="sub">${U.date(s.startDate)} – ${U.date(s.endDate)} · ${esc(s.billing)} · ${s.advancePct}% advance</div></div>
        <div class="btn-group"><button class="btn btn-sm btn-primary" data-pay>${UI.icon('indian-rupee')}Record payment</button><a class="btn btn-sm" href="subscriptions/${s.id}">Open</a></div></div>
        <div class="card-b">${finTiles(s)}</div><div class="card-b" style="padding-top:0"><div class="card card-flush" data-pt></div></div>`;
      host.appendChild(box);
      box.querySelector('[data-pay]').onclick = () => openPayment(s.id, { onDone: draw });
      paymentTable(box.querySelector('[data-pt]'), s, draw);
    });
  }

  AOS.Router.register('subscriptions', { title: 'Subscriptions', roles: ['admin', 'client'], render: renderList });
  AOS.Router.register('subscriptions/:id', { title: (p) => 'Subscription ' + p.id, roles: ['admin', 'client'], render: renderDetail });

  AOS.Subs = { SERVICES, PACKAGE_SERVICES, renderClient, openForm, openPayment, verify, reject, calcBox };
})(window.AOS);
