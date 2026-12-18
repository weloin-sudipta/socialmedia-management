/* Maxagency OS — Lead management (CRM). */
(function (AOS) {
  'use strict';
  const U = AOS.U, esc = U.esc;
  const S = () => AOS.Store;

  const VERIFIED = ['Genuine', 'Qualified', 'Converted'];
  const STAGE_ICON = { New: 'sparkles', 'Verification Pending': 'shield-question', Genuine: 'badge-check', Qualified: 'target', Converted: 'trophy', Rejected: 'x-circle', Spam: 'ban' };

  /** Indian mobile: optional +91 / 0, then 10 digits starting 6–9 (spaces/dashes allowed). */
  const validPhone = (v) => { const d = String(v).replace(/[\s-]/g, ''); return /^(\+91|91|0)?[6-9]\d{9}$/.test(d); };

  const isVerified = (l) => VERIFIED.includes(l.status) && !!l.verifiedBy;
  const leadTags = (l) => {
    const UI = AOS.UI;
    return [l.sample ? UI.demoTag('Sample lead') : '', isVerified(l) ? `<span class="badge tone-success no-dot" data-tip="Verified as a real enquiry by ${esc(AOS.Calc.empName(l.verifiedBy))}">${UI.icon('badge-check')}Verified</span>` : '',
      l.duplicateOf ? `<a class="badge tone-danger no-dot" href="leads/${esc(l.duplicateOf)}" data-tip="Possible duplicate of ${esc(l.duplicateOf)}">${UI.icon('copy')}Duplicate</a>` : ''].join(' ');
  };

  function stats(leads) {
    const UI = AOS.UI, st = AOS.Calc.leadStats(leads);
    return `<div class="stats" style="margin-bottom:16px">
      ${UI.stat({ label: 'Total enquiries', value: U.num(st.total), icon: 'inbox', tone: 'primary' })}
      ${UI.stat({ label: 'Genuine leads', value: U.num(st.genuine), icon: 'badge-check', tone: 'success', tip: 'Verified real enquiries (Genuine, Qualified or Converted).' })}
      ${UI.stat({ label: 'Qualified', value: U.num(st.qualified), icon: 'target', tone: 'info' })}
      ${UI.stat({ label: 'Converted', value: U.num(st.converted), icon: 'trophy', tone: 'warning', foot: `${st.rate}% conversion rate` })}
      ${UI.stat({ label: 'Open pipeline', value: U.money(st.pipeline, { compact: true }), icon: 'trending-up', tone: 'purple', tip: 'Expected revenue from leads that are still open.' })}
      ${UI.stat({ label: 'Converted value', value: U.money(st.value, { compact: true }), icon: 'indian-rupee', tone: 'pink' })}
    </div>`;
  }

  function charts(el, leads) {
    const UI = AOS.UI, C = AOS.C, st = AOS.Calc.leadStats(leads);
    el.innerHTML = `<div class="grid grid-3" style="margin-bottom:16px">
      <div class="card"><div class="card-h"><h3>Leads by platform</h3></div><div class="card-b"><div class="chart-box sm"><canvas data-c="src"></canvas></div></div></div>
      <div class="card"><div class="card-h"><h3>Leads by campaign</h3></div><div class="card-b"><div class="chart-box sm"><canvas data-c="camp"></canvas></div></div></div>
      <div class="card"><div class="card-h"><h3>Conversion funnel</h3></div><div class="card-b"><div class="chart-box sm"><canvas data-c="fun"></canvas></div></div></div></div>`;
    if (!leads.length) return;
    const bySrc = U.countBy(leads, (l) => l.source);
    const srcs = C.LEAD_SOURCES.filter((s) => bySrc[s]);
    UI.chart(el.querySelector('[data-c=src]'), { type: 'doughnut', data: { labels: srcs, datasets: [{ data: srcs.map((s) => bySrc[s]) }] } });
    const byCamp = Object.entries(U.countBy(leads, (l) => l.campaign || '—')).sort((a, b) => b[1] - a[1]).slice(0, 6);
    UI.chart(el.querySelector('[data-c=camp]'), { type: 'bar', data: { labels: byCamp.map((x) => x[0].length > 18 ? x[0].slice(0, 17) + '…' : x[0]), datasets: [{ label: 'Leads', data: byCamp.map((x) => x[1]) }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } });
    UI.chart(el.querySelector('[data-c=fun]'), { type: 'bar', data: { labels: ['Enquiries', 'Genuine', 'Qualified', 'Converted'], datasets: [{ label: 'Leads', data: [st.total, st.genuine, st.qualified, st.converted], backgroundColor: ['#8b5cf6', '#2e7cf6', '#0ea5a3', '#12a370'] }] }, options: { plugins: { legend: { display: false } } } });
  }

  const Leads = {
    isVerified, validPhone,

    /** Embeddable lead table. opts: { clientId, onChange } */
    renderList(el, opts = {}) {
      const UI = AOS.UI, Auth = AOS.Auth, C = AOS.C, Calc = AOS.Calc;
      const rows = () => AOS.Scope.leads().filter((l) => !opts.clientId || l.clientId === opts.clientId).sort((a, b) => new Date(b.enquiryDate) - new Date(a.enquiryDate));
      const isClient = Auth.is('client');
      const cols = [
        { key: 'id', label: 'Lead ID', sortable: true, render: (l) => `<a href="leads/${esc(l.id)}" class="mono fw-6">${esc(l.id)}</a>` },
        { key: 'name', label: 'Name', sortable: true, render: (l) => `<div class="fw-6">${esc(l.name)}</div><div class="row wrap" style="gap:4px;margin-top:3px">${leadTags(l)}</div>` },
        !isClient && !opts.clientId ? { key: 'clientId', label: 'Client', sortable: true, sortValue: (l) => Calc.clientName(l.clientId), render: (l) => esc(Calc.clientName(l.clientId)), hideSm: true } : null,
        { key: 'source', label: 'Source', sortable: true, render: (l) => UI.chip(l.source) },
        { key: 'campaign', label: 'Campaign', sortable: true, hideSm: true, render: (l) => `<span class="text-2">${esc(l.campaign || '—')}</span>` },
        { key: 'enquiryDate', label: 'Enquiry', sortable: true, sortValue: (l) => new Date(l.enquiryDate).getTime(), render: (l) => `<span class="nowrap">${U.date(l.enquiryDate)}</span>` },
        !isClient ? { key: 'assignedTo', label: 'Assigned to', sortable: true, sortValue: (l) => Calc.empName(l.assignedTo), hideSm: true, render: (l) => l.assignedTo ? UI.person(l.assignedTo, false, 'xs') : '<span class="muted">Unassigned</span>' } : null,
        { key: 'status', label: 'Status', sortable: true, render: (l) => UI.badge(l.status) },
        { key: 'followUpDate', label: 'Follow-up', sortable: true, sortValue: (l) => l.followUpDate ? new Date(l.followUpDate).getTime() : Infinity, render: (l) => {
          if (!l.followUpDate || ['Converted', 'Rejected', 'Spam'].includes(l.status)) return '<span class="muted">—</span>';
          const d = U.daysFromToday(l.followUpDate);
          return `<span class="nowrap ${d < 0 ? 'text-danger fw-6' : d === 0 ? 'text-warning fw-6' : ''}">${d < 0 ? UI.icon('alarm-clock-off', 'ico-xs') + ' ' : ''}${U.dateShort(l.followUpDate)}</span>`;
        } },
        { key: 'expectedRevenue', label: 'Value', sortable: true, cls: 'num', render: (l) => l.status === 'Converted' ? `<b class="text-success">${U.money(l.conversionValue)}</b>` : U.money(l.expectedRevenue) },
      ].filter(Boolean);
      const filters = [
        { key: 'source', label: 'Sources', options: C.LEAD_SOURCES },
        { key: 'status', label: 'Statuses', options: C.LEAD_STATUS },
      ];
      if (!isClient && !opts.clientId) filters.push({ key: 'clientId', label: 'Clients', options: AOS.Scope.clients().map((c) => ({ value: c.id, label: c.name })) });
      if (!isClient && !Auth.is('employee')) filters.push({ key: 'assignedTo', label: 'Assignees', options: Calc.staff().map((e) => ({ value: e.id, label: e.name })) });
      el.innerHTML = '<div class="card card-flush" data-lt></div>';
      const t = UI.table(el.querySelector('[data-lt]'), {
        columns: cols, rows: rows(), pageSize: 10, filters,
        search: (l) => [l.id, l.name, l.email, l.phone, l.campaign, l.source, Calc.clientName(l.clientId)].join(' '), searchPlaceholder: 'Search name, phone, email, campaign…',
        toolbar: Auth.can('lead.create') ? `<button class="btn btn-primary btn-sm" data-addlead>${UI.icon('plus')}Add lead</button>` : '',
        onRowClick: (l) => AOS.Router.go('leads/' + l.id),
        empty: { icon: 'magnet', title: 'No leads yet', text: isClient ? 'Leads from your campaigns will appear here.' : 'Add a lead manually or connect a campaign.' },
      });
      U.on(el, 'click', '[data-addlead]', () => Leads.openForm({ clientId: opts.clientId, onSave: () => { t.refresh(rows()); if (opts.onChange) opts.onChange(); } }));
      return { refresh: () => t.refresh(rows()) };
    },

    /** Create / edit lead modal. opts: { clientId, lead, onSave(lead) } */
    openForm(opts = {}) {
      const UI = AOS.UI, Auth = AOS.Auth, C = AOS.C, Calc = AOS.Calc;
      const l = opts.lead || null;
      const v = l || { clientId: opts.clientId || '', source: 'Manual Entry', status: 'New', enquiryDate: U.rel(0), assignedTo: Auth.is('employee') ? Auth.empId : '', expectedRevenue: '' };
      let force = false;
      UI.modal({
        title: l ? 'Edit lead ' + l.id : 'Add a new lead', desc: l ? '' : 'Record an enquiry. We\'ll check for duplicates by phone and email automatically.', size: 'lg',
        body: `<form id="leadF" class="form-grid" novalidate>
          ${UI.field('Client', '<div data-p="client" data-required="Choose the client this lead belongs to."></div>', { required: true, span: true })}
          ${UI.field('Full name', `<input class="input" name="name" required value="${esc(v.name || '')}" placeholder="e.g. Sameer Khan">`, { required: true })}
          ${UI.field('Phone', `<input class="input" name="phone" type="tel" required value="${esc(v.phone || '')}" placeholder="+91 98190 22113">`, { required: true, help: '10-digit Indian mobile, with or without +91.' })}
          ${UI.field('Email', `<input class="input" name="email" type="email" value="${esc(v.email || '')}" placeholder="name@example.com">`)}
          ${UI.field('Source', `<select class="select" name="source" required>${UI.options(C.LEAD_SOURCES, v.source)}</select>`, { required: true })}
          ${UI.field('Campaign', `<input class="input" name="campaign" value="${esc(v.campaign || '')}" placeholder="e.g. Diwali – Lead Ads" list="campList"><datalist id="campList">${U.uniq(S().all('leads').map((x) => x.campaign).filter(Boolean)).map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`)}
          ${UI.field('Enquiry date', `<input class="input" type="date" name="enquiryDate" required value="${U.ymd(v.enquiryDate)}" max="${U.ymd(new Date())}">`, { required: true })}
          ${UI.field('Status', `<select class="select" name="status">${UI.options(C.LEAD_STATUS, v.status)}</select>`)}
          ${UI.field('Assigned employee', '<div data-p="emp"></div>', { tip: 'The sales person responsible for following up.' })}
          ${UI.field('Next follow-up', `<input class="input" type="date" name="followUpDate" value="${U.ymd(v.followUpDate)}">`)}
          ${UI.field('Expected revenue (₹)', `<input class="input" type="number" name="expectedRevenue" min="0" step="500" value="${esc(v.expectedRevenue ?? '')}" placeholder="0">`)}
          ${UI.field('Internal notes', `<textarea class="textarea" name="notes" placeholder="Context for the sales team (not visible to the client)">${esc(v.notes || '')}</textarea>`, { span: true })}
          <div class="span-2" data-dup></div>
        </form>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('save')}${l ? 'Save changes' : 'Add lead'}</button>`,
        onOpen(root, close) {
          const f = root.querySelector('#leadF');
          const okBtn = root.querySelector('[data-ok]');
          const clientP = UI.picker(f.querySelector('[data-p=client]'), { name: 'clientId', options: UI.clientOptions(), value: v.clientId, placeholder: 'Search clients…', onChange: () => resetDup() });
          if (opts.clientId && !l) clientP.set(opts.clientId);
          UI.picker(f.querySelector('[data-p=emp]'), { name: 'assignedTo', options: UI.empOptions(), value: v.assignedTo, placeholder: 'Unassigned' });
          const dupBox = f.querySelector('[data-dup]');
          const resetDup = () => { force = false; dupBox.innerHTML = ''; okBtn.innerHTML = UI.icon('save') + (l ? 'Save changes' : 'Add lead'); };
          f.phone.addEventListener('input', () => { f.phone.setCustomValidity(''); resetDup(); });
          f.email.addEventListener('input', resetDup);
          const save = () => {
            f.phone.setCustomValidity(f.phone.value && !validPhone(f.phone.value) ? 'Enter a valid Indian mobile number, e.g. +91 98190 22113.' : '');
            if (!UI.validate(f)) return;
            const d = UI.formValues(f);
            const data = {
              clientId: d.clientId, name: d.name, phone: d.phone, email: d.email, source: d.source, campaign: d.campaign,
              enquiryDate: new Date(d.enquiryDate + 'T10:00').toISOString(), status: d.status, assignedTo: d.assignedTo || null,
              followUpDate: d.followUpDate ? new Date(d.followUpDate + 'T10:00').toISOString() : null, expectedRevenue: Number(d.expectedRevenue) || 0, notes: d.notes,
            };
            const dup = Calc.findDuplicateLead(data, l && l.id);
            if (dup && !force && !(l && l.duplicateOf === dup.id)) {
              force = true;
              dupBox.innerHTML = UI.callout(`<b>Possible duplicate.</b> ${esc(dup.name)} (${esc(dup.id)}, ${esc(dup.status)}) already has this ${data.phone && dup.phone.replace(/\D/g, '').slice(-10) === data.phone.replace(/\D/g, '').slice(-10) ? 'phone number' : 'email'} for ${esc(Calc.clientName(dup.clientId))}.
                <div class="row wrap" style="gap:8px;margin-top:8px"><a class="btn btn-sm" href="leads/${esc(dup.id)}" data-close>${UI.icon('external-link')}Open existing lead</a><span class="muted" style="font-size:12px">or click <b>Save anyway</b> to keep both — it will be flagged as a duplicate.</span></div>`, 'warning');
              okBtn.innerHTML = UI.icon('copy-plus') + 'Save anyway';
              return;
            }
            data.duplicateOf = dup ? dup.id : (l ? null : null);
            if (VERIFIED.includes(data.status)) data.verifiedBy = (l && l.verifiedBy) || Auth.actorId();
            else data.verifiedBy = null;
            let rec;
            if (l) {
              rec = S().update('leads', l.id, data);
              UI.toast(`Lead <b>${esc(rec.name)}</b> updated.`);
            } else {
              rec = S().insert('leads', Object.assign(data, { sample: false, conversionValue: 0, followUps: [] }));
              S().log({ type: 'lead', text: `added lead ${rec.name} from ${rec.source}${rec.campaign ? ' (' + rec.campaign + ')' : ''}`, clientId: rec.clientId, link: 'leads/' + rec.id });
              if (rec.assignedTo && rec.assignedTo !== Auth.empId) S().notify(S().userIdForEmployee(rec.assignedTo), `New lead assigned: ${rec.name}`, 'leads/' + rec.id, 'magnet');
              UI.toast(`Lead <b>${esc(rec.name)}</b> added${rec.duplicateOf ? ' — flagged as possible duplicate' : ''}.`, rec.duplicateOf ? 'warning' : 'success');
            }
            close();
            if (opts.onSave) opts.onSave(rec);
          };
          okBtn.onclick = save;
          f.onsubmit = (e) => { e.preventDefault(); save(); };
        },
      });
    },

    /** Change a lead's status with the side-effects each stage needs. Returns Promise<boolean>. */
    async setStatus(l, status) {
      const UI = AOS.UI, Auth = AOS.Auth;
      if (l.status === status) return false;
      let note = '';
      if (status === 'Converted') {
        const v = await UI.prompt({ title: 'Record conversion', label: 'Conversion value (₹)', value: String(l.expectedRevenue || ''), placeholder: 'e.g. 52000', confirm: 'Mark as converted', help: 'The actual deal value won from this lead.' });
        if (v === null) return false;
        const n = Number(String(v).replace(/[^\d.]/g, ''));
        if (!n || n < 0) { UI.toast('Please enter a valid amount greater than 0.', 'error'); return false; }
        l.conversionValue = n;
        note = 'Converted for ' + U.money(n);
      }
      if (status === 'Rejected' || status === 'Spam') {
        const r = await UI.prompt({ title: `Mark as ${status.toLowerCase()}`, label: 'Reason', placeholder: status === 'Spam' ? 'e.g. Fake number / test entry' : 'e.g. Outside service area', confirm: 'Save', multiline: true });
        if (r === null) return false;
        note = r;
      }
      const prev = l.status;
      l.status = status;
      if (VERIFIED.includes(status)) l.verifiedBy = l.verifiedBy || Auth.actorId(); else l.verifiedBy = null;
      l.followUps = l.followUps || [];
      l.followUps.unshift({ ts: new Date().toISOString(), by: Auth.actorId(), note: `Status: ${prev} → ${status}${note ? ' — ' + note : ''}`, next: null, system: true });
      l.updatedAt = new Date().toISOString();
      const client = AOS.Calc.clientName(l.clientId);
      if (status === 'Converted') {
        S().log({ type: 'lead', text: `converted lead ${l.name} for ${client} — worth ${U.money(l.conversionValue)}`, clientId: l.clientId, link: 'leads', company: true, clientVisible: true }, { noSave: true });
        S().notify(S().userIdsForClient(l.clientId), `A lead converted: ${l.name} (${U.money(l.conversionValue)})`, 'leads/' + l.id, 'trophy');
      } else {
        S().log({ type: 'lead', text: `marked lead ${l.name} as ${status}`, clientId: l.clientId, link: 'leads/' + l.id }, { noSave: true });
        S().save();
      }
      UI.toast(`Lead moved to <b>${esc(status)}</b>.`);
      return true;
    },
  };

  /* ------------------------------------------------------------------ pages */
  AOS.Router.register('leads', {
    title: 'Leads', roles: ['admin', 'manager', 'employee', 'client'],
    render(el) {
      const UI = AOS.UI, Auth = AOS.Auth;
      const isClient = Auth.is('client');
      const draw = () => {
        const leads = AOS.Scope.leads();
        el.innerHTML = UI.pageHeader({
          title: isClient ? 'Your leads' : Auth.is('employee') ? 'My leads' : 'Leads',
          desc: isClient ? 'Enquiries generated by your campaigns, verified by our team before they count as genuine.' : 'Track every enquiry from first contact to conversion. Verify leads, schedule follow-ups and record wins.',
          actions: Auth.can('lead.create') ? `<button class="btn btn-primary" data-add>${UI.icon('plus')}Add lead</button>` : '',
        }) + `<div style="margin-bottom:16px">${UI.callout(`<b>Sample vs verified leads.</b> Records tagged ${UI.demoTag('Sample lead')} are illustrative demo data. A lead only counts as <span class="badge tone-success no-dot">${UI.icon('badge-check')}Verified</span> once a team member confirms it as Genuine, Qualified or Converted.`, 'info', 'flask-conical')}</div>`
          + stats(leads) + '<div data-charts></div><div data-list></div>';
        charts(el.querySelector('[data-charts]'), leads);
        Leads.renderList(el.querySelector('[data-list]'), { onChange: draw });
      };
      U.on(el, 'click', '[data-add]', () => Leads.openForm({ onSave: draw }));
      draw();
    },
  });

  AOS.Router.register('leads/:id', {
    title: (p) => 'Lead ' + p.id, roles: ['admin', 'manager', 'employee', 'client'],
    render(el, params) {
      const UI = AOS.UI, Auth = AOS.Auth, C = AOS.C, Calc = AOS.Calc;
      const isClient = Auth.is('client');
      const draw = () => {
        const l = AOS.Scope.leads().find((x) => x.id === params.id);
        if (!l) { el.innerHTML = UI.empty({ icon: 'search-x', title: 'Lead not found', text: 'It may have been removed, or it isn\'t assigned to you.', action: '<a class="btn btn-primary" href="leads">Back to leads</a>' }); return; }
        const canEdit = Auth.can('lead.edit');
        const dups = S().where('leads', (x) => x.id !== l.id && (x.duplicateOf === l.id || x.id === l.duplicateOf));
        const stageIdx = ['New', 'Verification Pending', 'Genuine', 'Qualified', 'Converted'].indexOf(l.status);
        el.innerHTML = UI.pageHeader({
          crumbs: [{ label: 'Leads', href: 'leads' }, { label: l.id }],
          title: l.name, desc: `${esc(l.source)} enquiry${l.campaign ? ' · ' + esc(l.campaign) : ''} · ${U.date(l.enquiryDate)}`,
          actions: canEdit ? `<button class="btn" data-edit>${UI.icon('pencil')}Edit</button>${Auth.can('lead.assign') ? `<button class="btn" data-assign>${UI.icon('user-plus')}Assign</button>` : ''}<button class="btn btn-primary" data-follow>${UI.icon('phone-call')}Record follow-up</button>` : '',
        }) + `<div class="grid grid-12">
          <div class="col-8 stack">
            <div class="card"><div class="card-h"><h3>${UI.icon('git-commit-horizontal')}Lead stage</h3><div class="row wrap" style="gap:6px">${UI.badge(l.status)}${leadTags(l)}</div></div>
              <div class="card-b">
                <div class="row wrap" style="gap:6px">${C.LEAD_STATUS.map((s, i) => {
                  const cur = s === l.status, past = stageIdx >= 0 && i < stageIdx && i < 5;
                  const cls = cur ? 'btn-primary' : past ? 'btn-soft' : '';
                  return canEdit ? `<button class="btn btn-sm ${cls}" data-st="${esc(s)}" ${cur ? 'aria-current="step"' : ''}>${UI.icon(STAGE_ICON[s])}${esc(s)}</button>` : `<span class="chip ${cur ? 'chip-btn active' : ''}">${UI.icon(STAGE_ICON[s])}${esc(s)}</span>`;
                }).join('')}</div>
                ${canEdit ? '<p class="help" style="margin-top:10px">Click a stage to move the lead. Genuine / Qualified marks it as verified. Converted asks for the deal value.</p>' : ''}
              </div></div>
            ${!isClient ? `<div class="card"><div class="card-h"><h3>${UI.icon('history')}Follow-up timeline</h3></div><div class="card-b">
              ${(l.followUps || []).length ? `<div class="list">${l.followUps.slice().sort((a, b) => new Date(b.ts) - new Date(a.ts)).map((f) => `<div class="list-item" style="align-items:flex-start">${UI.avatarOf(f.by, 'sm')}<div class="grow"><div style="font-size:13.5px">${f.system ? `<span class="muted">${esc(f.note)}</span>` : esc(f.note)}</div><div class="muted" style="font-size:12px">${esc(Calc.person(f.by).name)} · ${U.dateTime(f.ts)}${f.next ? ` · next follow-up ${U.dateShort(f.next)}` : ''}</div></div></div>`).join('')}</div>`
                : UI.empty({ icon: 'phone-call', title: 'No follow-ups yet', text: 'Log every call, WhatsApp or meeting so the whole team has context.', action: canEdit ? `<button class="btn btn-sm btn-primary" data-follow>${UI.icon('plus')}Record follow-up</button>` : '' })}
            </div></div>` : ''}
          </div>
          <div class="col-4 stack">
            <div class="card"><div class="card-h"><h3>${UI.icon('contact-round')}Details</h3></div><div class="card-b"><dl class="kv" style="grid-template-columns:120px 1fr">
              <dt>Lead ID</dt><dd class="mono">${esc(l.id)}</dd>
              ${!isClient ? `<dt>Client</dt><dd><a href="clients/${esc(l.clientId)}">${esc(Calc.clientName(l.clientId))}</a></dd>` : ''}
              <dt>Phone</dt><dd>${esc(l.phone || '—')}</dd><dt>Email</dt><dd>${esc(l.email || '—')}</dd>
              <dt>Source</dt><dd>${esc(l.source)}</dd><dt>Campaign</dt><dd>${esc(l.campaign || '—')}</dd>
              <dt>Enquiry date</dt><dd>${U.date(l.enquiryDate)}</dd>
              <dt>Follow-up</dt><dd>${l.followUpDate ? U.date(l.followUpDate) + (U.daysFromToday(l.followUpDate) < 0 && !['Converted', 'Rejected', 'Spam'].includes(l.status) ? ' <span class="badge tone-danger no-dot">Overdue</span>' : '') : '—'}</dd>
              <dt>Expected</dt><dd>${U.money(l.expectedRevenue)}</dd>
              <dt>Converted</dt><dd>${l.status === 'Converted' ? `<b class="text-success">${U.money(l.conversionValue)}</b>` : '—'}</dd>
              ${!isClient ? `<dt>Assigned to</dt><dd>${l.assignedTo ? UI.person(l.assignedTo, null, 'xs') : '<span class="muted">Unassigned</span>'}</dd>` : ''}
              ${l.verifiedBy && !isClient ? `<dt>Verified by</dt><dd>${esc(Calc.empName(l.verifiedBy))}</dd>` : ''}
            </dl>${!isClient && l.notes ? `<hr><div class="label" style="margin-bottom:4px">Internal notes</div><p class="text-2" style="font-size:13px;white-space:pre-wrap">${esc(l.notes)}</p>` : ''}</div></div>
            ${!isClient ? `<div class="card"><div class="card-h"><h3>${UI.icon('copy')}Duplicates</h3>${canEdit ? `<button class="btn btn-xs" data-markdup>${l.duplicateOf ? 'Change' : 'Mark as duplicate'}</button>` : ''}</div><div class="card-b">
              ${dups.length ? `<div class="list">${dups.map((d) => `<div class="list-item"><span class="grow"><a href="leads/${esc(d.id)}" class="fw-6">${esc(d.name)}</a><div class="muted" style="font-size:12px">${esc(d.id)} · ${esc(d.source)} · ${U.dateShort(d.enquiryDate)}</div></span>${d.id === l.duplicateOf ? '<span class="badge tone-neutral no-dot">Original</span>' : '<span class="badge tone-danger no-dot">Duplicate</span>'}</div>`).join('')}</div>` : '<p class="muted" style="font-size:13px">No duplicates detected for this phone number or email.</p>'}
              ${l.duplicateOf && canEdit ? `<div class="row wrap" style="gap:6px;margin-top:10px"><button class="btn btn-sm" data-merge>${UI.icon('merge')}Merge into ${esc(l.duplicateOf)}</button><button class="btn btn-sm btn-ghost" data-cleardup>Not a duplicate</button></div>` : ''}
            </div></div>` : ''}
          </div></div>`;
      };

      U.on(el, 'click', '[data-st]', async (e, b) => { const l = S().get('leads', params.id); if (await Leads.setStatus(l, b.dataset.st)) draw(); });
      U.on(el, 'click', '[data-edit]', () => Leads.openForm({ lead: S().get('leads', params.id), onSave: draw }));
      U.on(el, 'click', '[data-follow]', () => {
        const UI = AOS.UI;
        UI.modal({
          title: 'Record follow-up', desc: 'Log what happened and when to follow up next.',
          body: `<form id="fuF" class="stack" style="gap:12px">${UI.field('What happened?', '<textarea class="textarea" name="note" required placeholder="e.g. Called — wants a quote for 40 people by Friday."></textarea>', { required: true })}${UI.field('Next follow-up date', `<input class="input" type="date" name="next" min="${U.ymd(new Date())}" value="${U.ymd(U.rel(2))}">`, { help: 'Leave empty if no further follow-up is needed.' })}</form>`,
          footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('save')}Save follow-up</button>`,
          onOpen(root, close) {
            const f = root.querySelector('#fuF');
            const ok = () => {
              if (!UI.validate(f)) return;
              const next = f.next.value ? new Date(f.next.value + 'T10:00').toISOString() : null;
              S().update('leads', params.id, (l) => { l.followUps = l.followUps || []; l.followUps.unshift({ ts: new Date().toISOString(), by: AOS.Auth.actorId(), note: f.note.value.trim(), next }); l.followUpDate = next; });
              close(); UI.toast('Follow-up recorded.'); draw();
            };
            root.querySelector('[data-ok]').onclick = ok; f.onsubmit = (e) => { e.preventDefault(); ok(); };
          },
        });
      });
      U.on(el, 'click', '[data-assign]', () => {
        const UI = AOS.UI, l = S().get('leads', params.id);
        UI.modal({
          title: 'Assign lead', desc: 'Choose the sales person who will follow up with ' + esc(l.name) + '.', size: 'sm',
          body: '<form id="asF"><div data-p data-required="Choose an employee."></div></form>',
          footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>Assign</button>`,
          onOpen(root, close) {
            const f = root.querySelector('#asF');
            UI.picker(f.querySelector('[data-p]'), { name: 'emp', options: UI.empOptions(), value: l.assignedTo, placeholder: 'Search employees…' });
            root.querySelector('[data-ok]').onclick = () => {
              if (!UI.validate(f)) return;
              const emp = UI.formValues(f).emp;
              S().update('leads', l.id, { assignedTo: emp });
              if (emp !== AOS.Auth.empId) S().notify(S().userIdForEmployee(emp), `Lead assigned to you: ${l.name}`, 'leads/' + l.id, 'magnet');
              close(); UI.toast(`Assigned to <b>${esc(Calc.empName(emp))}</b>.`); draw();
            };
          },
        });
      });
      U.on(el, 'click', '[data-markdup]', () => {
        const UI = AOS.UI, l = S().get('leads', params.id);
        const others = S().where('leads', (x) => x.id !== l.id && x.clientId === l.clientId && x.duplicateOf !== l.id);
        if (!others.length) { UI.toast('No other leads for this client to compare with.', 'info'); return; }
        UI.modal({
          title: 'Mark as duplicate', desc: 'Pick the original lead this one duplicates.', size: 'sm',
          body: '<form id="mdF"><div data-p data-required="Choose the original lead."></div></form>',
          footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>Mark duplicate</button>`,
          onOpen(root, close) {
            const f = root.querySelector('#mdF');
            UI.picker(f.querySelector('[data-p]'), { name: 'orig', options: others.map((x) => ({ value: x.id, label: x.name, sub: `${x.id} · ${x.phone} · ${x.source}` })), value: l.duplicateOf, placeholder: 'Search leads…' });
            root.querySelector('[data-ok]').onclick = () => { if (!UI.validate(f)) return; S().update('leads', l.id, { duplicateOf: UI.formValues(f).orig }); close(); UI.toast('Lead flagged as duplicate.'); draw(); };
          },
        });
      });
      U.on(el, 'click', '[data-cleardup]', () => { S().update('leads', params.id, { duplicateOf: null }); AOS.UI.toast('Duplicate flag removed.'); draw(); });
      U.on(el, 'click', '[data-merge]', async () => {
        const l = S().get('leads', params.id), orig = S().get('leads', l.duplicateOf);
        if (!orig) { AOS.UI.toast('The original lead no longer exists.', 'error'); return; }
        const ok = await AOS.UI.confirm({ title: 'Merge duplicate lead?', message: `Follow-ups and notes from <b>${esc(l.id)}</b> will be moved into <b>${esc(orig.id)}</b> (${esc(orig.name)}), then ${esc(l.id)} will be deleted. This can't be undone.`, confirm: 'Merge & delete' });
        if (!ok) return;
        orig.followUps = (orig.followUps || []).concat(l.followUps || [], [{ ts: new Date().toISOString(), by: AOS.Auth.actorId(), note: `Merged duplicate ${l.id} (${l.source}${l.campaign ? ', ' + l.campaign : ''})`, next: null, system: true }]);
        if (l.notes) orig.notes = (orig.notes ? orig.notes + '\n' : '') + l.notes;
        S().where('leads', (x) => x.duplicateOf === l.id).forEach((x) => { x.duplicateOf = orig.id; });
        S().remove('leads', l.id);
        AOS.UI.toast(`Merged into <b>${esc(orig.id)}</b>.`);
        AOS.Router.go('leads/' + orig.id, { replace: true });
      });
      draw();
    },
  });

  AOS.Leads = Leads;
})(window.AOS);
