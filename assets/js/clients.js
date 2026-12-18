/* Maxagency OS — client management: listing, 5-step onboarding wizard, client workspace. */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, UI = AOS.UI, C = AOS.C, Calc = AOS.Calc, Auth = AOS.Auth, esc = U.esc;

  // ponytail: guards Tailwind's `.list-item{display:list-item}` clash until core CSS raises specificity.
  if (!document.getElementById('css-clients')) document.head.insertAdjacentHTML('beforeend', '<style id="css-clients">.list>.list-item{display:flex}</style>');

  const STATUSES = ['Active', 'Onboarding', 'Paused', 'Archived'];
  const STEPS = ['Business', 'Contact', 'Acquisition', 'Subscription', 'Account', 'Review'];

  const activeProjects = (cid) => S.where('projects', (p) => p.clientId === cid && ['Active', 'Planning'].includes(p.status)).length;
  const logoOf = (c) => UI.avatar({ name: c.name, photo: c.logo }, 'sm', { square: true });
  const phoneDigits = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d; };
  const fmtPhone = (v) => { const d = phoneDigits(v); return /^[6-9]\d{9}$/.test(d) ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : v; };
  const validPhone = (v) => /^[6-9]\d{9}$/.test(phoneDigits(v));

  /* ---------------- archive / restore ---------------- */
  async function archive(id, after) {
    const c = S.get('clients', id); if (!c) return;
    const ok = await UI.confirm({ title: 'Archive client?', message: `<b>${esc(c.name)}</b> will be hidden from active lists and new projects. All history is kept and you can restore it any time.`, confirm: 'Archive client' });
    if (!ok) return;
    c.archivedFrom = c.status; c.status = 'Archived';
    S.log({ type: 'client', text: `archived client ${c.name}`, clientId: c.id, link: 'clients/' + c.id });
    UI.toast(`${esc(c.name)} archived.`, 'warning');
    (after || AOS.Router.reload)();
  }
  function restore(id, after) {
    const c = S.get('clients', id); if (!c) return;
    c.status = c.archivedFrom && c.archivedFrom !== 'Archived' ? c.archivedFrom : 'Active'; delete c.archivedFrom;
    S.log({ type: 'client', text: `restored client ${c.name}`, clientId: c.id, link: 'clients/' + c.id });
    UI.toast(`${esc(c.name)} restored.`);
    (after || AOS.Router.reload)();
  }

  /* ================= LIST ================= */
  function renderList(el) {
    const admin = Auth.can('client.create');
    const all = AOS.Scope.clients();
    const live = all.filter((c) => c.status !== 'Archived');
    const thisMonth = U.monthKey(new Date());
    const fin = admin ? Calc.finance(S.all('subscriptions')) : null;
    el.innerHTML = `${UI.pageHeader({
      title: 'Clients',
      desc: admin ? 'Every business you work with — who brought them in, what they pay for and how their projects are going.' : 'Clients you work with on your projects (read-only).',
      actions: admin ? `<a class="btn btn-primary" href="clients/new">${UI.icon('user-plus')}Add New Client</a>` : '',
    })}
    <div class="stats stagger" style="margin-bottom:16px">
      ${UI.stat({ label: 'Total clients', value: live.length, icon: 'users-round', tone: 'primary' })}
      ${UI.stat({ label: 'Active clients', value: live.filter((c) => c.status === 'Active').length, icon: 'circle-check', tone: 'success' })}
      ${UI.stat({ label: 'New this month', value: all.filter((c) => U.monthKey(c.createdAt) === thisMonth).length, icon: 'sparkles', tone: 'info' })}
      ${UI.stat({ label: 'Onboarding', value: live.filter((c) => c.status === 'Onboarding').length, icon: 'loader', tone: 'warning' })}
      ${admin ? UI.stat({ label: 'Outstanding from clients', value: U.money(fin.outstanding, { compact: true }), icon: 'scale', tone: 'danger', href: 'subscriptions' }) : ''}
    </div>
    <div class="card card-flush" id="clTable"></div>`;
    let showArchived = false;
    const rows = () => all.filter((c) => showArchived || c.status !== 'Archived');
    const t = UI.table(el.querySelector('#clTable'), {
      rows: rows(), pageSize: 10, sort: { key: 'id', dir: 'desc' },
      search: (c) => [c.id, c.name, c.contact.name, c.contact.email, c.contact.phone, c.industry, c.location].join(' '), searchPlaceholder: 'Search name, ID, contact, phone…',
      filters: [
        { key: 'status', label: 'Statuses', options: STATUSES },
        { key: 'source', label: 'Sources', options: C.ACQ_SOURCES, test: (c, v) => c.acquisition && c.acquisition.source === v },
        { key: 'am', label: 'Account managers', options: U.uniq(all.map((c) => c.accountManagerId)).filter(Boolean).map((id) => ({ value: id, label: Calc.empName(id) })), test: (c, v) => c.accountManagerId === v },
        { key: 'pkg', label: 'Packages', options: C.PACKAGES, test: (c, v) => { const s = Calc.clientSub(c.id); return s && s.package === v; } },
      ],
      toolbar: `<label class="check" style="font-size:13px"><input type="checkbox" data-arch>Show archived</label>`,
      onRowClick: (c) => AOS.Router.go('clients/' + c.id),
      empty: { icon: 'users-round', title: 'No clients yet', text: 'Add your first client to start creating projects and posts.', action: admin ? '<a class="btn btn-primary" href="clients/new">Add New Client</a>' : '' },
      columns: [
        { key: 'id', label: 'Client ID', sortable: true, render: (c) => `<span class="mono">${esc(c.id)}</span>` },
        { key: 'name', label: 'Business name', sortable: true, render: (c) => `<div class="person">${logoOf(c)}<div style="min-width:0"><a class="nm" href="clients/${c.id}" style="color:var(--text)">${esc(c.name)}</a><div class="sb truncate">${esc(c.industry)} · ${esc(c.location)}</div></div></div>` },
        { key: 'contact', label: 'Contact person', sortable: true, hideSm: true, sortValue: (c) => c.contact.name, render: (c) => `<div class="fw-6" style="font-size:13px">${esc(c.contact.name)}</div><div class="muted" style="font-size:12px">${esc(c.contact.phone)}</div>` },
        { key: 'source', label: 'Acquisition source', sortable: true, hideSm: true, sortValue: (c) => c.acquisition.source, render: (c) => UI.chip(c.acquisition.source) + (c.acquisition.leadGeneratedBy ? `<div class="muted" style="font-size:11.5px;margin-top:3px">by ${esc(Calc.empName(c.acquisition.leadGeneratedBy))}</div>` : '') },
        { key: 'am', label: 'Account manager', sortable: true, hideSm: true, sortValue: (c) => Calc.empName(c.accountManagerId), render: (c) => c.accountManagerId ? UI.person(c.accountManagerId, false, 'xs') : '—' },
        { key: 'sub', label: 'Subscription', sortable: true, sortValue: (c) => (Calc.clientSub(c.id) || {}).package || '', render: (c) => { const s = Calc.clientSub(c.id); return s ? `<div style="font-size:13px;font-weight:550">${esc(s.package)}</div>${UI.badge(s.status)}` : '<span class="muted">None</span>'; } },
        { key: 'projects', label: 'Active projects', sortable: true, cls: 'num', sortValue: (c) => activeProjects(c.id), render: (c) => activeProjects(c.id) },
        { key: 'status', label: 'Status', sortable: true, render: (c) => UI.badge(c.status) },
        { key: 'act', label: '', render: (c) => `<button class="btn btn-ghost btn-icon btn-sm" data-menu="${c.id}" aria-label="Actions for ${esc(c.name)}">${UI.icon('ellipsis')}</button>` },
      ],
    });
    el.querySelector('[data-arch]').onchange = (e) => { showArchived = e.target.checked; t.refresh(rows()); };
    U.on(el, 'click', '[data-menu]', (e, b) => {
      const c = S.get('clients', b.dataset.menu);
      UI.menu(b, [
        { label: 'View workspace', icon: 'eye', href: 'clients/' + c.id },
        admin && { label: 'Edit client', icon: 'pencil', href: `clients/${c.id}/edit` },
        admin && AOS.Projects && Auth.can('project.create') && c.status !== 'Archived' && { label: 'New project', icon: 'folder-plus', onClick: () => AOS.Projects.openForm({ clientId: c.id }) },
        admin && { sep: true },
        admin && (c.status === 'Archived' ? { label: 'Restore client', icon: 'archive-restore', onClick: () => restore(c.id) } : { label: 'Archive client', icon: 'archive', danger: true, onClick: () => archive(c.id) }),
      ]);
    });
  }

  /* ================= WIZARD ================= */
  function draftFrom(c) {
    const me = Auth.empId || '';
    if (!c) {
      return {
        name: '', logo: null, industry: '', website: '', location: '', description: '',
        contactName: '', designation: '', email: '', phone: '', altPhone: '', altEmail: '',
        source: '', leadGeneratedBy: '', referredBy: '', referringEmp: '', referringClient: '', salesEmployee: '', enquiryDate: U.ymd(new Date()), originalSource: '', acqNotes: '', onboardedBy: me,
        package: 'Marketing', services: AOS.Subs ? AOS.Subs.PACKAGE_SERVICES.Marketing.slice() : [], listPrice: '', agreedPrice: '', billing: 'Monthly', advancePct: 50,
        startDate: U.ymd(new Date()), endDate: U.ymd(U.addMonths(new Date(), 12)), partial: false,
        accountManagerId: '', projectManagerId: '', portalAccess: true, portalEmail: '', notes: '',
      };
    }
    const a = c.acquisition || {}, s = Calc.clientSub(c.id) || {};
    return {
      name: c.name, logo: c.logo, industry: c.industry, website: c.website, location: c.location, description: c.description,
      contactName: c.contact.name, designation: c.contact.designation, email: c.contact.email, phone: c.contact.phone, altPhone: c.contact.altPhone || '', altEmail: c.contact.altEmail || '',
      source: a.source || '', leadGeneratedBy: a.leadGeneratedBy || '', referredBy: a.referredBy || '', referringEmp: a.referringEmployee || '', referringClient: a.referringClientId || '',
      salesEmployee: a.salesEmployee || '', enquiryDate: U.ymd(a.enquiryDate), originalSource: a.originalSource || '', acqNotes: a.notes || '', onboardedBy: a.onboardedBy || '',
      package: s.package || 'Marketing', services: s.services || [], listPrice: s.listPrice || '', agreedPrice: s.agreedPrice || '', billing: s.billing || 'Monthly', advancePct: s.advancePct !== undefined ? s.advancePct : 50,
      startDate: U.ymd(s.startDate || new Date()), endDate: U.ymd(s.endDate || U.addMonths(new Date(), 12)), partial: !!s.partialActivationApproved, subId: s.id || null,
      accountManagerId: c.accountManagerId || '', projectManagerId: c.projectManagerId || '', portalAccess: !!c.portalAccess, portalEmail: c.portalEmail || '', notes: c.notes || '',
    };
  }

  function renderWizard(el, params) {
    const editing = params && params.id ? S.get('clients', params.id) : null;
    if (params && params.id && !editing) { el.innerHTML = UI.empty({ icon: 'user-x', title: 'Client not found', action: '<a class="btn btn-primary" href="clients">Back to clients</a>' }); return; }
    const d = draftFrom(editing);
    let step = 0, maxStep = editing ? STEPS.length - 1 : 0;
    const pickers = {};

    el.innerHTML = `${UI.pageHeader({
      title: editing ? `Edit ${editing.name}` : 'Add New Client',
      crumbs: [{ label: 'Clients', href: 'clients' }, editing ? { label: editing.name, href: 'clients/' + editing.id } : null, { label: editing ? 'Edit' : 'New client' }].filter(Boolean),
      desc: 'Five short steps. You can go back at any time — nothing is saved until you confirm on the review screen.',
    })}
    <div class="card" style="max-width:980px">
      <div class="card-b" style="padding-bottom:4px"><div class="stepper" id="wzSteps"></div></div>
      <form id="wz" class="card-b" novalidate></form>
      <div class="card-f" style="justify-content:space-between"><a class="btn btn-ghost" href="${editing ? 'clients/' + editing.id : 'clients'}">Cancel</a>
        <div class="btn-group"><button type="button" class="btn" data-back>${UI.icon('arrow-left')}Back</button><button type="button" class="btn btn-primary" data-next></button></div></div>
    </div>`;
    const form = el.querySelector('#wz');
    const stepsEl = el.querySelector('#wzSteps');

    /** pull current step values into draft */
    const read = () => {
      const v = UI.formValues(form);
      Object.keys(v).forEach((k) => { if (k in d || ['services'].includes(k)) d[k] = v[k]; });
      if (step === 3 && !('services' in v)) d.services = [];
    };
    const mountPicker = (id, cfg) => { const host = form.querySelector('#' + id); if (host) pickers[id] = UI.picker(host, cfg); };
    const staffOpts = () => UI.empOptions(Calc.staff());

    function stepHtml() {
      switch (step) {
        case 0: return `<div class="form-grid">
          <div class="form-section">Business information</div>
          ${UI.field('Business name', `<input class="input" name="name" value="${esc(d.name)}" required minlength="2" placeholder="e.g. Spice Route Kitchens" autofocus>`, { required: true })}
          ${UI.field('Industry', `<select class="select" name="industry" required>${UI.options(C.INDUSTRIES, d.industry, 'Select industry…')}</select>`, { required: true })}
          ${UI.field('Website', `<div class="input-group"><span class="addon">https://</span><input class="input" name="website" value="${esc(d.website)}" placeholder="example.in" pattern="[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}.*"></div>`, { help: 'Optional' })}
          ${UI.field('Business location', `<input class="input" name="location" value="${esc(d.location)}" required placeholder="Area, City">`, { required: true })}
          <div class="field span-2"><span class="label">Logo</span><div class="row" style="gap:14px">
            <div id="wzLogo">${UI.avatar({ name: d.name || '?', photo: d.logo }, 'xl', { square: true })}</div>
            <label class="btn btn-sm">${UI.icon('upload')}Upload logo<input type="file" accept="image/*" data-logo hidden></label>
            ${d.logo ? '<button type="button" class="btn btn-ghost btn-sm" data-logo-rm>Remove</button>' : ''}<span class="help">PNG or JPG, square works best.</span></div></div>
          ${UI.field('Business description', `<textarea class="textarea" name="description" placeholder="What does the business do? Who are their customers?">${esc(d.description)}</textarea>`, { span: true })}
        </div>`;
        case 1: return `<div class="form-grid">
          <div class="form-section">Primary contact</div>
          ${UI.field('Contact person', `<input class="input" name="contactName" value="${esc(d.contactName)}" required placeholder="Full name" autofocus>`, { required: true })}
          ${UI.field('Designation', `<input class="input" name="designation" value="${esc(d.designation)}" placeholder="e.g. Founder, Marketing Head">`)}
          ${UI.field('Email', `<input class="input" type="email" name="email" value="${esc(d.email)}" required placeholder="name@business.in">`, { required: true })}
          ${UI.field('Phone', `<input class="input" type="tel" name="phone" value="${esc(d.phone)}" required placeholder="+91 98765 43210" data-phone>`, { required: true, help: '10-digit Indian mobile number' })}
          <div class="form-section">Alternative contact (optional)</div>
          ${UI.field('Alternative phone', `<input class="input" type="tel" name="altPhone" value="${esc(d.altPhone)}" placeholder="+91 or landline">`)}
          ${UI.field('Alternative email', `<input class="input" type="email" name="altEmail" value="${esc(d.altEmail)}" placeholder="accounts@business.in">`)}
        </div>`;
        case 2: {
          const src = d.source;
          let cond = '';
          if (src === 'Employee Referral') cond = UI.field('Referring employee', '<div id="pkRefEmp" data-required="Choose the employee who referred this client."></div>', { required: true, help: '“Referred by” is filled automatically.' });
          else if (src === 'Existing Client Referral') cond = UI.field('Referring client', '<div id="pkRefCl" data-required="Choose the client who referred them."></div>', { required: true });
          else if (src) cond = UI.field('Referred by', `<input class="input" name="referredBy" value="${esc(d.referredBy)}" placeholder="${['Website Enquiry', 'Direct Contact'].includes(src) ? 'Leave empty for inbound enquiries' : 'Name of person / partner'}">`, { help: ['Website Enquiry', 'Direct Contact'].includes(src) ? 'Can stay empty — this client came to you directly.' : 'Optional' });
          return `<div class="form-grid">
          <div class="form-section">How did this client find you?</div>
          ${UI.field('Acquisition source', `<select class="select" name="source" required data-src>${UI.options(C.ACQ_SOURCES, src, 'Select source…')}</select>`, { required: true, tip: 'The channel through which the client first came to you. Used for attribution reports.' })}
          ${cond || '<div></div>'}
          ${UI.field('Lead generated by', '<div id="pkLead"></div>', { tip: 'The team member who found or generated this lead. Searchable.', help: src === 'Employee Referral' ? 'Defaults to the referring employee.' : '' })}
          ${UI.field(src === 'Sales Team' ? 'Sales team member' : 'Assigned sales employee', `<div id="pkSales" ${src === 'Sales Team' ? 'data-required="Choose the sales team member responsible."' : ''}></div>`, { required: src === 'Sales Team' })}
          ${UI.field('Enquiry date', `<input class="input" type="date" name="enquiryDate" value="${esc(d.enquiryDate)}" max="${U.ymd(new Date())}" required>`, { required: true })}
          ${UI.field('Onboarded / converted by', '<div id="pkOnb" data-required="Who converted or onboarded this client?"></div>', { required: true, tip: 'The employee responsible for closing and onboarding — may differ from the original source.' })}
          ${UI.field('Original lead source (details)', `<input class="input" name="originalSource" value="${esc(d.originalSource)}" placeholder="e.g. Instagram DM after Diwali ad">`, { span: true })}
          ${UI.field('Internal notes', `<textarea class="textarea" name="acqNotes" placeholder="Decision makers, budget hints… (never visible to the client)">${esc(d.acqNotes)}</textarea>`, { span: true })}
        </div>`;
        }
        case 3: {
          const svc = AOS.Subs ? AOS.Subs.SERVICES : [];
          return `<div class="form-grid">
          <div class="form-section">Service package</div>
          <div class="span-2 choice-grid">${C.PACKAGES.map((p) => `<label class="choice"><input type="radio" name="package" value="${esc(p)}" ${d.package === p ? 'checked' : ''}><span>${UI.icon({ Marketing: 'megaphone', 'Marketing + Software': 'layers', 'IT Services': 'code-2', 'Custom Package': 'puzzle' }[p])}</span><span><span class="t" style="display:block">${esc(p)}</span><span class="d">${{ Marketing: 'Social, ads & content', 'Marketing + Software': 'Marketing plus web/app build', 'IT Services': 'Websites, apps & support', 'Custom Package': 'Pick services manually' }[p]}</span></span></label>`).join('')}</div>
          <div class="field span-2"><span class="label">Services included</span><div class="row wrap" style="gap:8px 16px">${svc.map((x) => `<label class="check"><input type="checkbox" name="services[]" value="${esc(x)}" ${d.services.includes(x) ? 'checked' : ''}>${esc(x)}</label>`).join('')}</div></div>
          <div class="form-section">Commercials</div>
          ${UI.field('List price (₹)', `<input class="input" type="number" min="0" name="listPrice" value="${esc(d.listPrice)}" placeholder="Rate-card price">`, { help: 'Optional — shows the discount given.' })}
          ${UI.field('Agreed subscription amount (₹)', `<input class="input" type="number" min="1" name="agreedPrice" value="${esc(d.agreedPrice)}" required placeholder="e.g. 30000">`, { required: true, tip: 'Total contract value you negotiated for the term below.' })}
          ${UI.field('Billing frequency', `<select class="select" name="billing">${UI.options(C.BILLING, d.billing)}</select>`)}
          ${UI.field('Advance payment %', `<input class="input" type="number" min="0" max="100" name="advancePct" value="${esc(d.advancePct)}" required>`, { required: true, tip: 'Up-front share of the agreed amount. Doesn’t need to be 100%.' })}
          <div class="span-2" id="wzCalc"></div>
          ${UI.field('Subscription start date', `<input class="input" type="date" name="startDate" value="${esc(d.startDate)}" required>`, { required: true })}
          ${UI.field('Subscription end date', `<input class="input" type="date" name="endDate" value="${esc(d.endDate)}" required>`, { required: true })}
          <div class="span-2"><label class="switch"><input type="checkbox" name="partial" ${d.partial ? 'checked' : ''}>Activate services before full payment (partial activation agreed) ${UI.tip('Turn on when the commercial agreement lets work start on a partial or advance payment. The subscription starts as Active.')}</label></div>
        </div>`;
        }
        case 4: return `<div class="form-grid">
          <div class="form-section">Account team</div>
          ${UI.field('Account manager', '<div id="pkAM" data-required="Every client needs an account manager."></div>', { required: true, tip: 'Main point of contact for the client.' })}
          ${UI.field('Primary project manager', '<div id="pkPM"></div>', { help: 'Optional — can be set per project later.' })}
          <div class="form-section">Client portal</div>
          <div class="span-2"><label class="switch"><input type="checkbox" name="portalAccess" data-portal ${d.portalAccess ? 'checked' : ''}>Give the client access to their portal ${UI.tip('The client can log in to see their own projects, posts, leads and reports — never other clients or internal notes.')}</label></div>
          ${UI.field('Client login email', `<input class="input" type="email" name="portalEmail" value="${esc(d.portalEmail || d.email)}" ${d.portalAccess ? 'required' : 'disabled'}>`, { required: true, help: editing ? '' : 'Demo password will be 123456.' })}
          <div></div>
          ${UI.field('Internal notes', `<textarea class="textarea" name="notes" placeholder="Anything the team should know (internal only)">${esc(d.notes)}</textarea>`, { span: true })}
        </div>`;
        default: return reviewHtml();
      }
    }

    function reviewHtml() {
      const adv = Math.round((Number(d.agreedPrice) || 0) * (Number(d.advancePct) || 0) / 100);
      const sec = (n, title, rows) => `<div class="card card-pad"><div class="row between" style="margin-bottom:10px"><div class="section-title" style="margin:0">${esc(title)}</div><button type="button" class="btn btn-ghost btn-xs" data-goto="${n}">${UI.icon('pencil')}Edit</button></div><dl class="kv">${rows.filter((r) => r[1] !== null).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v || '<span class="muted">—</span>'}</dd>`).join('')}</dl></div>`;
      const e = (id) => id ? esc(Calc.empName(id)) : '';
      return `<div class="stack">
        ${UI.callout('Please review the details. Click <b>Edit</b> on any section to change it.', 'info')}
        <div class="row" style="gap:14px">${UI.avatar({ name: d.name, photo: d.logo }, 'lg', { square: true })}<div><h3>${esc(d.name)}</h3><div class="muted">${esc(d.industry)} · ${esc(d.location)}</div></div></div>
        <div class="grid grid-2">
          ${sec(0, 'Business', [['Website', esc(d.website)], ['Description', esc(d.description)]])}
          ${sec(1, 'Contact', [['Contact', esc(d.contactName) + (d.designation ? ' · ' + esc(d.designation) : '')], ['Email', esc(d.email)], ['Phone', esc(d.phone)], ['Alternative', esc([d.altPhone, d.altEmail].filter(Boolean).join(' · '))]])}
          ${sec(2, 'Acquisition', [['Source', esc(d.source)], ['Referred by', esc(d.referredBy)], ['Lead generated by', e(d.leadGeneratedBy)], ['Sales employee', e(d.salesEmployee)], ['Onboarded by', e(d.onboardedBy)], ['Enquiry date', U.date(d.enquiryDate)], ['Lead source detail', esc(d.originalSource)]])}
          ${sec(3, 'Subscription', [['Package', esc(d.package)], ['Services', d.services.map(esc).join(', ')], ['Agreed amount', U.money(d.agreedPrice) + (d.listPrice > d.agreedPrice ? ` <span class="muted"><s>${U.money(d.listPrice)}</s></span>` : '')], ['Billing', esc(d.billing)], ['Advance', `${d.advancePct}% = <b>${U.money(adv)}</b> · remaining ${U.money((Number(d.agreedPrice) || 0) - adv)}`], ['Term', `${U.date(d.startDate)} – ${U.date(d.endDate)}`], ['Partial activation', d.partial ? UI.badge('Agreed', 'success') : 'No']])}
          ${sec(4, 'Account management', [['Account manager', e(d.accountManagerId)], ['Project manager', e(d.projectManagerId)], ['Portal access', d.portalAccess ? `Yes · ${esc(d.portalEmail || d.email)}` : 'No'], ['Internal notes', esc(d.notes)]])}
        </div></div>`;
    }

    function syncAcq() {
      if (d.source === 'Employee Referral' && d.referringEmp) { d.referredBy = Calc.empName(d.referringEmp) + ' (employee referral)'; if (!d.leadGeneratedBy) d.leadGeneratedBy = d.referringEmp; }
      if (d.source === 'Existing Client Referral' && d.referringClient) d.referredBy = Calc.clientName(d.referringClient) + ' (client referral)';
    }

    function paint() {
      stepsEl.innerHTML = STEPS.map((s, i) => `<button type="button" class="step ${i < step ? 'done' : ''} ${i === step ? 'active' : ''}" ${i <= maxStep && i !== step ? `data-goto="${i}"` : 'tabindex="-1"'} aria-current="${i === step ? 'step' : 'false'}"><span class="bar"></span><span class="n">Step ${i + 1}</span><span>${s}</span></button>`).join('');
      form.innerHTML = stepHtml();
      el.querySelector('[data-back]').disabled = step === 0;
      el.querySelector('[data-next]').innerHTML = step === STEPS.length - 1 ? `${UI.icon('check')}${editing ? 'Save changes' : 'Create client'}` : step === STEPS.length - 2 ? `Review${UI.icon('arrow-right')}` : `Next${UI.icon('arrow-right')}`;
      // per-step wiring
      if (step === 0) {
        const fi = form.querySelector('[data-logo]');
        fi.onchange = async () => { const r = await UI.readFile(fi.files[0], { maxDim: 240 }); if (r && r.dataUrl) { read(); d.logo = r.dataUrl; paint(); } else UI.toast('Please choose an image file.', 'error'); };
        const rm = form.querySelector('[data-logo-rm]'); if (rm) rm.onclick = () => { read(); d.logo = null; paint(); };
        form.name.addEventListener('input', () => { if (!d.logo) form.querySelector('#wzLogo').innerHTML = UI.avatar({ name: form.name.value || '?' }, 'xl', { square: true }); });
      }
      if (step === 1) form.querySelector('[data-phone]').addEventListener('blur', (e) => { e.target.value = fmtPhone(e.target.value); });
      if (step === 2) {
        form.querySelector('[data-src]').onchange = () => { read(); d.referredBy = ''; d.referringEmp = ''; d.referringClient = ''; paint(); };
        mountPicker('pkRefEmp', { name: 'referringEmp', options: staffOpts(), value: d.referringEmp, placeholder: 'Search employees…' });
        mountPicker('pkRefCl', { name: 'referringClient', options: UI.clientOptions(S.all('clients').filter((c) => !editing || c.id !== editing.id)), value: d.referringClient, placeholder: 'Search clients…' });
        mountPicker('pkLead', { name: 'leadGeneratedBy', options: staffOpts(), value: d.leadGeneratedBy, placeholder: 'Search employees…' });
        mountPicker('pkSales', { name: 'salesEmployee', options: staffOpts(), value: d.salesEmployee, placeholder: 'Search employees…' });
        mountPicker('pkOnb', { name: 'onboardedBy', options: staffOpts(), value: d.onboardedBy, placeholder: 'Search employees…' });
      }
      if (step === 3) {
        const calc = () => { const host = form.querySelector('#wzCalc'); host.innerHTML = AOS.Subs ? AOS.Subs.calcBox(form.agreedPrice.value, form.advancePct.value) : ''; };
        form.addEventListener('input', calc);
        form.querySelectorAll('[name="package"]').forEach((r) => r.addEventListener('change', () => { const pre = (AOS.Subs && AOS.Subs.PACKAGE_SERVICES[r.value]) || []; form.querySelectorAll('[name="services[]"]').forEach((c) => { c.checked = pre.includes(c.value); }); }));
        calc();
      }
      if (step === 4) {
        mountPicker('pkAM', { name: 'accountManagerId', options: UI.empOptions(Calc.staff().filter((e) => ['admin', 'manager'].includes(e.role) || e.department === 'Sales')), value: d.accountManagerId, placeholder: 'Search team…' });
        mountPicker('pkPM', { name: 'projectManagerId', options: UI.empOptions(Calc.managers()), value: d.projectManagerId, placeholder: 'Optional' });
        form.querySelector('[data-portal]').onchange = (e) => { const i = form.portalEmail; i.disabled = !e.target.checked; i.required = e.target.checked; if (e.target.checked && !i.value) i.value = d.email; };
      }
      const f = form.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 30);
    }

    function validateStep() {
      if (!UI.validate(form)) return false;
      const bad = (input, msg) => { input.setCustomValidity(msg); input.reportValidity(); input.addEventListener('input', () => input.setCustomValidity(''), { once: true }); return false; };
      if (step === 0) {
        const dup = S.all('clients').find((c) => c.name.trim().toLowerCase() === form.name.value.trim().toLowerCase() && (!editing || c.id !== editing.id));
        if (dup) return bad(form.name, `A client named “${dup.name}” already exists (${dup.id}).`);
      }
      if (step === 1) {
        if (!validPhone(form.phone.value)) return bad(form.phone, 'Enter a valid 10-digit Indian mobile number, e.g. +91 98765 43210.');
        form.phone.value = fmtPhone(form.phone.value);
      }
      if (step === 3) {
        if (new Date(form.endDate.value) <= new Date(form.startDate.value)) return bad(form.endDate, 'End date must be after the start date.');
        if (!form.querySelector('[name="services[]"]:checked')) { UI.toast('Select at least one service for this package.', 'error'); return false; }
      }
      if (step === 4 && form.portalAccess.checked) {
        const em = form.portalEmail.value.trim().toLowerCase();
        const taken = S.all('users').find((u) => u.email.toLowerCase() === em && (!editing || u.clientId !== editing.id));
        if (taken) return bad(form.portalEmail, 'This email is already used by another login.');
      }
      return true;
    }

    function go(n) { step = n; maxStep = Math.max(maxStep, n); paint(); window.scrollTo({ top: 0 }); }
    el.querySelector('[data-back]').onclick = () => { read(); syncAcq(); if (step > 0) go(step - 1); };
    const next = () => {
      if (step === STEPS.length - 1) return save();
      if (!validateStep()) return;
      read(); syncAcq();
      go(step + 1);
    };
    el.querySelector('[data-next]').onclick = next;
    form.addEventListener('submit', (e) => { e.preventDefault(); next(); });
    form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); next(); } });
    U.on(el, 'click', '[data-goto]', (e, b) => {
      const n = +b.dataset.goto;
      if (n > step && !validateStep()) return;
      if (step < STEPS.length - 1) { read(); syncAcq(); }
      go(n);
    });

    function save() {
      const acquisition = {
        source: d.source, leadGeneratedBy: d.leadGeneratedBy || null, referredBy: d.referredBy || '', referringEmployee: d.source === 'Employee Referral' ? d.referringEmp : null,
        referringClientId: d.source === 'Existing Client Referral' ? d.referringClient : null, salesEmployee: d.salesEmployee || null,
        enquiryDate: new Date(d.enquiryDate).toISOString(), originalSource: d.originalSource, notes: d.acqNotes, onboardedBy: d.onboardedBy,
      };
      const contact = { name: d.contactName, designation: d.designation, email: d.email, phone: d.phone, altPhone: d.altPhone, altEmail: d.altEmail };
      const core = {
        name: d.name, logo: d.logo || AOS.Seed.logo(esc(U.initials(d.name)), U.hash(d.name) % 360), industry: d.industry, website: d.website.replace(/^https?:\/\//, ''), location: d.location, description: d.description,
        contact, acquisition, accountManagerId: d.accountManagerId, projectManagerId: d.projectManagerId || null, portalAccess: !!d.portalAccess, portalEmail: d.portalAccess ? (d.portalEmail || d.email) : '', notes: d.notes,
      };
      const subData = {
        package: d.package, services: d.services, listPrice: Number(d.listPrice) || 0, agreedPrice: Number(d.agreedPrice), billing: d.billing, advancePct: Number(d.advancePct),
        startDate: new Date(d.startDate).toISOString(), endDate: new Date(d.endDate).toISOString(), renewalDate: new Date(new Date(d.endDate).getTime() - 7 * U.DAY).toISOString(), partialActivationApproved: !!d.partial,
      };
      const ensurePortalUser = (c) => {
        const existing = S.all('users').find((u) => u.clientId === c.id);
        if (c.portalAccess) {
          if (existing) Object.assign(existing, { email: c.portalEmail, name: contact.name, status: 'Active' });
          else S.insert('users', { name: contact.name, email: c.portalEmail, password: '123456', role: 'client', clientId: c.id, agencyId: S.db.settings.agencyId, title: (contact.designation ? contact.designation + ', ' : '') + c.name, status: 'Active', lastLogin: null }, { noSave: true });
        } else if (existing) existing.status = 'Disabled';
      };

      if (editing) {
        Object.assign(editing, core);
        if (d.subId) { const s = S.get('subscriptions', d.subId); Object.assign(s, subData); if (d.partial && !s.servicesActive && !['Expired', 'Cancelled'].includes(s.status)) { s.servicesActive = true; s.status = 'Active'; } }
        else S.insert('subscriptions', Object.assign(subData, { clientId: editing.id, status: d.partial ? 'Active' : 'Pending', servicesActive: !!d.partial, adjustments: [], notes: '', createdBy: Auth.actorId() }), { noSave: true });
        ensurePortalUser(editing);
        S.log({ type: 'client', text: `updated client details for ${editing.name}`, clientId: editing.id, link: 'clients/' + editing.id });
        UI.toast(`<b>${esc(editing.name)}</b> updated.`);
        AOS.Router.go('clients/' + editing.id);
        return;
      }
      const c = S.insert('clients', Object.assign(core, { status: d.partial ? 'Active' : 'Onboarding', createdBy: Auth.actorId() }), { noSave: true });
      const sub = S.insert('subscriptions', Object.assign(subData, { clientId: c.id, status: d.partial ? 'Active' : 'Pending', servicesActive: !!d.partial, adjustments: [], notes: '', createdBy: Auth.actorId() }), { noSave: true });
      ensurePortalUser(c);
      S.log({ type: 'client', text: `onboarded new client ${c.name}${d.source ? ' (via ' + d.source + ')' : ''}`, clientId: c.id, company: true, link: 'clients/' + c.id }, { noSave: true });
      const amUser = S.userIdForEmployee(c.accountManagerId);
      S.notify([amUser, c.projectManagerId && S.userIdForEmployee(c.projectManagerId)].filter((x) => x && x !== Auth.user.id), `You are now the account manager for new client ${c.name}`, 'clients/' + c.id, 'user-plus');
      UI.toast(`Client <b>${esc(c.name)}</b> created with ID <b>${c.id}</b>.`);
      AOS.Router.go(`clients/${c.id}?created=${sub.id}`);
    }

    paint();
  }

  /* ================= PROFILE / WORKSPACE ================= */
  function renderProfile(el, { id }, query) {
    const c = AOS.Scope.clients().find((x) => x.id === id);
    if (!c) { el.innerHTML = UI.empty({ icon: 'user-x', title: 'Client not found', text: 'This client doesn\'t exist or isn\'t assigned to you.', action: '<a class="btn btn-primary" href="clients">Back to clients</a>' }); return; }
    const admin = Auth.can('client.edit');
    const sub = Calc.clientSub(c.id);
    const projects = S.where('projects', (p) => p.clientId === c.id);
    const tasks = S.where('tasks', (t) => t.clientId === c.id);
    const openTasks = tasks.filter((t) => !['Approved', 'Cancelled'].includes(t.status));
    const posts = S.where('posts', (p) => p.clientId === c.id);
    const leads = S.where('leads', (l) => l.clientId === c.id);
    const accounts = Calc.accountsFor(c.id);
    const files = S.where('files', (f) => f.clientId === c.id);
    const threads = S.where('threads', (t) => t.clientId === c.id);
    const acts = S.where('activities', (a) => a.clientId === c.id);
    const archived = c.status === 'Archived';
    const a = c.acquisition || {};
    const newSub = query && query.created ? S.get('subscriptions', query.created) : null;

    el.innerHTML = `${UI.pageHeader({ title: c.name, crumbs: [{ label: 'Clients', href: 'clients' }, { label: c.id }] })}
    ${archived ? `<div style="margin-bottom:14px">${UI.callout(`This client is archived. ${admin ? '<button class="btn btn-sm" data-restore style="margin-left:8px">' + UI.icon('archive-restore') + 'Restore client</button>' : ''}`, 'warning', 'archive')}</div>` : ''}
    ${newSub && admin ? `<div style="margin-bottom:14px" data-created>${UI.callout(`<b>Client created.</b> Subscription ${esc(newSub.id)} is ${esc(newSub.status)} — advance due: <b>${U.money(Calc.subFinance(newSub).advance)}</b>. <button class="btn btn-sm btn-primary" data-adv style="margin-left:8px">${UI.icon('indian-rupee')}Record advance payment</button>`, 'success')}</div>` : ''}
    <div class="card card-pad" style="margin-bottom:16px">
      <div class="row wrap" style="gap:16px;align-items:flex-start">
        ${UI.avatar({ name: c.name, photo: c.logo }, 'xl', { square: true })}
        <div class="grow">
          <div class="row wrap" style="gap:8px"><h2 style="font-size:20px">${esc(c.name)}</h2>${UI.badge(c.status)}${sub ? UI.badge(sub.package, 'primary', { noDot: true }) : ''}</div>
          <div class="muted" style="margin-top:2px">${esc(c.industry)} · ${UI.icon('map-pin', 'ico-xs')} ${esc(c.location)}${c.website ? ` · <a href="https://${esc(c.website)}" target="_blank" rel="noopener">${esc(c.website)}</a>` : ''}</div>
          <div class="row wrap" style="gap:18px;margin-top:12px;font-size:13px">
            <span class="row" style="gap:6px">${UI.icon('user-round', 'ico-sm')}${esc(c.contact.name)}${c.contact.designation ? ' · ' + esc(c.contact.designation) : ''}</span>
            <a class="row" style="gap:6px" href="mailto:${esc(c.contact.email)}">${UI.icon('mail', 'ico-sm')}${esc(c.contact.email)}</a>
            <a class="row" style="gap:6px" href="tel:${esc(c.contact.phone.replace(/\s/g, ''))}">${UI.icon('phone', 'ico-sm')}${esc(c.contact.phone)}</a>
            ${c.accountManagerId ? `<span class="row" style="gap:6px">${UI.avatarOf(c.accountManagerId, 'xs')} AM: ${esc(Calc.empName(c.accountManagerId))}</span>` : ''}
          </div>
        </div>
        <div class="btn-group">
          ${admin ? `<a class="btn" href="clients/${c.id}/edit">${UI.icon('pencil')}Edit</a>` : ''}
          ${Auth.can('project.create') && !archived ? `<button class="btn" data-newproj>${UI.icon('folder-plus')}New project</button>` : ''}
          ${admin && sub ? `<button class="btn btn-primary" data-pay>${UI.icon('indian-rupee')}Record payment</button>` : ''}
          ${admin ? `<button class="btn btn-ghost btn-icon" data-more aria-label="More actions">${UI.icon('ellipsis')}</button>` : ''}
        </div>
      </div>
    </div>
    <div id="clTabs"></div>`;

    const q = (s) => el.querySelector(s);
    if (q('[data-restore]')) q('[data-restore]').onclick = () => restore(c.id);
    if (q('[data-newproj]')) q('[data-newproj]').onclick = () => AOS.Projects ? AOS.Projects.openForm({ clientId: c.id }) : UI.toast('Projects module is loading…', 'info');
    if (q('[data-pay]')) q('[data-pay]').onclick = () => AOS.Subs.openPayment(sub.id);
    if (q('[data-adv]')) q('[data-adv]').onclick = () => AOS.Subs.openPayment(newSub.id, { onDone: () => AOS.Router.go('clients/' + c.id) });
    if (q('[data-more]')) q('[data-more]').onclick = (e) => UI.menu(e.currentTarget, [
      { label: 'Message client', icon: 'messages-square', href: 'messages' },
      Auth.can('lead.create') && AOS.Leads && { label: 'Add lead', icon: 'magnet', onClick: () => AOS.Leads.openForm({ clientId: c.id }) },
      { label: 'New subscription', icon: 'receipt', onClick: () => AOS.Subs.openForm({ clientId: c.id }) },
      { sep: true },
      archived ? { label: 'Restore client', icon: 'archive-restore', onClick: () => restore(c.id) } : { label: 'Archive client', icon: 'archive', danger: true, onClick: () => archive(c.id) },
    ]);

    const embed = (fn, ...args) => (host) => { if (typeof fn === 'function') fn(host, ...args); else host.innerHTML = `<div class="card">${UI.empty({ icon: 'loader', title: 'Not available', text: 'This section is still loading.' })}</div>`; };
    const mod = (ns, fn) => AOS[ns] && AOS[ns][fn] ? AOS[ns][fn].bind(AOS[ns]) : null;

    UI.tabs(q('#clTabs'), {
      key: 'tab',
      tabs: [
        { id: 'overview', label: 'Overview', icon: 'layout-dashboard', render: (host) => overview(host, c, { projects, openTasks, posts, leads, sub, acts }) },
        { id: 'projects', label: 'Projects', icon: 'folder-kanban', count: projects.length, render: embed(mod('Projects', 'renderList'), { clientId: c.id }) },
        { id: 'tasks', label: 'Tasks', icon: 'list-checks', count: openTasks.length, render: embed(mod('Tasks', 'renderList'), { clientId: c.id }) },
        { id: 'accounts', label: 'Social Accounts', icon: 'at-sign', count: accounts.length, render: embed(mod('Social', 'renderAccounts'), { clientId: c.id }) },
        { id: 'posts', label: 'Social Posts', icon: 'image', count: posts.length, render: embed(mod('Social', 'renderPosts'), { clientId: c.id }) },
        { id: 'leads', label: 'Leads', icon: 'magnet', count: leads.length, render: embed(mod('Leads', 'renderList'), { clientId: c.id }) },
        { id: 'reports', label: 'Reports', icon: 'bar-chart-3', render: embed(mod('Reports', 'renderClient'), c.id) },
        { id: 'comms', label: 'Communication', icon: 'messages-square', count: threads.length, render: embed(mod('Comm', 'renderThreads'), { clientId: c.id }) },
        { id: 'files', label: 'Files', icon: 'folder-open', count: files.length, render: embed(mod('Comm', 'renderFiles'), { clientId: c.id }) },
        admin && AOS.Contracts && { id: 'contracts', label: 'Contracts', icon: 'file-signature', count: AOS.Contracts.forClient(c.id).length, render: (host) => AOS.Contracts.renderList(host, { clientId: c.id }) },
        { id: 'subscription', label: 'Subscription', icon: 'indian-rupee', render: (host) => admin ? AOS.Subs.renderClient(host, c.id) : (host.innerHTML = `<div class="card">${UI.empty({ icon: 'lock', title: 'Restricted', text: 'Subscription and payment details are visible to the agency admin only.' })}</div>`) },
        { id: 'activity', label: 'Activity', icon: 'activity', count: acts.length, render: (host) => activity(host, acts) },
      ].filter(Boolean),
    });
  }

  function overview(host, c, { projects, openTasks, posts, leads, sub, acts }) {
    const a = c.acquisition || {};
    const admin = Auth.can('finance.view');
    const published = posts.filter((p) => (p.targets || []).some((t) => t.status === 'Published')).length;
    const ls = Calc.leadStats(leads);
    const emp = (id) => id ? UI.person(id, false, 'xs') : '<span class="muted">—</span>';
    host.innerHTML = `
    <div class="stats" style="margin-bottom:16px">
      ${UI.stat({ label: 'Active projects', value: projects.filter((p) => p.status === 'Active').length, icon: 'folder-kanban', tone: 'primary', foot: `${projects.length} total` })}
      ${UI.stat({ label: 'Open tasks', value: openTasks.length, icon: 'list-checks', tone: 'info', foot: `${openTasks.filter((t) => Calc.isOverdue(t)).length} overdue` })}
      ${UI.stat({ label: 'Posts published', value: published, icon: 'send', tone: 'pink' })}
      ${UI.stat({ label: 'Genuine leads', value: ls.genuine, icon: 'magnet', tone: 'success', foot: `${ls.converted} converted` })}
      ${admin && sub ? UI.stat({ label: 'Outstanding', value: U.money(Calc.subFinance(sub).outstanding), icon: 'scale', tone: 'danger', foot: `${Calc.subFinance(sub).paidPct}% paid` }) : ''}
    </div>
    <div class="grid grid-12">
      <div class="col-7 stack">
        <div class="card"><div class="card-h"><h3>${UI.icon('building-2')}About</h3></div><div class="card-b">
          <p class="text-2" style="margin-bottom:14px">${esc(c.description) || '<span class="muted">No description yet.</span>'}</p>
          <dl class="kv"><dt>Client ID</dt><dd class="mono">${esc(c.id)}</dd><dt>Industry</dt><dd>${esc(c.industry)}</dd><dt>Location</dt><dd>${esc(c.location)}</dd>
          <dt>Client since</dt><dd>${U.date(c.createdAt)}</dd><dt>Portal access</dt><dd>${c.portalAccess ? `${UI.badge('Enabled', 'success')} <span class="muted">${esc(c.portalEmail)}</span>` : UI.badge('Disabled', 'neutral')}</dd>
          ${Auth.is('admin', 'manager') && c.notes ? `<dt>Internal notes</dt><dd style="font-weight:450" class="text-2">${esc(c.notes)}</dd>` : ''}</dl></div></div>
        <div class="card"><div class="card-h"><h3>${UI.icon('target')}Acquisition attribution ${UI.tip('Where this client came from and who on the team brought them in and closed them.')}</h3></div><div class="card-b">
          <dl class="kv"><dt>Acquisition source</dt><dd>${UI.chip(a.source || '—')}</dd>
          <dt>Lead generated by</dt><dd>${emp(a.leadGeneratedBy)}</dd>
          <dt>Referred by</dt><dd>${a.referringClientId ? `<a href="clients/${esc(a.referringClientId)}">${esc(Calc.clientName(a.referringClientId))}</a>` : esc(a.referredBy) || '<span class="muted">— (direct)</span>'}</dd>
          <dt>Sales employee</dt><dd>${emp(a.salesEmployee)}</dd>
          <dt>Onboarded / converted by</dt><dd>${emp(a.onboardedBy)}</dd>
          <dt>Enquiry date</dt><dd>${U.date(a.enquiryDate)}${a.enquiryDate ? ` <span class="muted">· converted in ${Math.max(0, U.daysBetween(a.enquiryDate, c.createdAt))} days</span>` : ''}</dd>
          <dt>Original lead source</dt><dd>${esc(a.originalSource) || '—'}</dd>
          ${Auth.is('admin', 'manager') && a.notes ? `<dt>Internal notes</dt><dd style="font-weight:450" class="text-2">${esc(a.notes)}</dd>` : ''}</dl></div></div>
      </div>
      <div class="col-5 stack">
        <div class="card"><div class="card-h"><h3>${UI.icon('contact')}Contacts</h3></div><div class="card-b"><div class="list">
          <div class="list-item">${UI.avatar(c.contact.name, 'md')}<div class="grow"><div class="fw-6">${esc(c.contact.name)}</div><div class="muted" style="font-size:12.5px">${esc(c.contact.designation || 'Primary contact')}</div><div style="font-size:12.5px"><a href="mailto:${esc(c.contact.email)}">${esc(c.contact.email)}</a> · ${esc(c.contact.phone)}</div></div></div>
          ${c.contact.altPhone || c.contact.altEmail ? `<div class="list-item"><span class="file-ic tone-neutral">${UI.icon('phone-forwarded')}</span><div class="grow"><div class="fw-6" style="font-size:13px">Alternative</div><div class="muted" style="font-size:12.5px">${esc([c.contact.altPhone, c.contact.altEmail].filter(Boolean).join(' · '))}</div></div></div>` : ''}
        </div></div></div>
        <div class="card"><div class="card-h"><h3>${UI.icon('users')}Account team</h3></div><div class="card-b"><div class="list">
          <div class="list-item">${emp(c.accountManagerId)}<span class="chip" style="margin-left:auto">Account manager</span></div>
          ${c.projectManagerId ? `<div class="list-item">${emp(c.projectManagerId)}<span class="chip" style="margin-left:auto">Project manager</span></div>` : ''}
        </div></div></div>
        ${sub && admin ? `<div class="card"><div class="card-h"><h3>${UI.icon('receipt-indian-rupee')}Subscription</h3><a class="btn btn-sm btn-ghost" href="subscriptions/${sub.id}">Open</a></div><div class="card-b">
          <div class="row between"><b>${esc(sub.package)}</b>${UI.badge(sub.status)}</div>
          <div class="muted" style="font-size:12.5px;margin:4px 0 10px">${U.money(Calc.adjustedPrice(sub))} · ${esc(sub.billing)} · renews ${U.date(sub.renewalDate)}</div>${UI.progress(Calc.subFinance(sub).paidPct)}</div></div>` : ''}
        <div class="card"><div class="card-h"><h3>${UI.icon('activity')}Recent activity</h3></div><div class="card-b" style="padding-top:4px">${acts.slice(0, 4).map(feedItem).join('') || '<p class="muted">No activity yet.</p>'}</div></div>
      </div>
    </div>`;
  }

  function feedItem(a) {
    if (AOS.Feed && AOS.Feed.item) return AOS.Feed.item(a);
    const p = Calc.person(a.actorId);
    return `<div class="feed-item">${UI.avatar(p, 'sm')}<div class="body"><div><b>${esc(p.name)}</b> ${esc(a.text)}</div><div class="meta">${U.ago(a.ts)}</div></div></div>`;
  }

  function activity(host, acts) {
    let mode = 'all';
    host.innerHTML = `<div class="card"><div class="card-h"><div><h3>Client activity</h3><div class="sub">Everything that happened for this client. Client-visible items also appear in their portal.</div></div>
      <div class="seg"><button class="active" data-m="all">All</button><button data-m="client">Client-visible</button><button data-m="internal">Internal only</button></div></div><div class="card-b" data-list></div></div>`;
    const draw = () => {
      const rows = acts.filter((a) => mode === 'all' || (mode === 'client' ? a.clientVisible : !a.clientVisible)).sort((x, y) => new Date(y.ts) - new Date(x.ts));
      host.querySelector('[data-list]').innerHTML = rows.length ? rows.map(feedItem).join('') : UI.empty({ icon: 'activity', title: 'No activity', text: 'Actions on this client\'s projects, posts and leads will show here.' });
    };
    U.on(host, 'click', '[data-m]', (e, b) => { mode = b.dataset.m; host.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('active', x === b)); draw(); });
    draw();
  }

  /* ---------------- routes (order matters: 'new' before ':id') ---------------- */
  AOS.Router.register('clients', { title: 'Clients', roles: ['admin', 'manager'], render: renderList });
  AOS.Router.register('clients/new', { title: 'Add New Client', roles: ['admin'], render: (el) => renderWizard(el, null) });
  AOS.Router.register('clients/:id/edit', { title: 'Edit Client', roles: ['admin'], render: renderWizard });
  AOS.Router.register('clients/:id', { title: (p) => Calc.clientName(p.id), roles: ['admin', 'manager'], render: renderProfile });

  AOS.Clients = { archive, restore, fmtPhone, validPhone };
})(window.AOS);
