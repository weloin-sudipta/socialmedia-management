/* Maxagency OS — Super Admin (platform owner) module.
 * Only platform-level data: agencies, plans, subscription requests, platform payments, user accounts.
 * Never reads an agency's clients, messages or projects.
 */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, UI = AOS.UI, esc = U.esc, R = AOS.Router;
  const ROLES = ['super'];

  const plan = (id) => S.get('plans', id);
  const planName = (id) => (plan(id) || {}).name || '—';
  const agency = (id) => S.get('agencies', id);
  const adminOf = (a) => S.get('users', a.adminUserId);
  const paid = (list) => U.sum(list.filter((p) => p.status === 'Paid'), (p) => p.amount);
  const mrrOf = (a) => { const p = plan(a.planId); if (!p || a.status !== 'Active') return 0; return a.billingCycle === 'Yearly' ? Math.round(p.priceYearly / 12) : p.priceMonthly; };

  const Super = {
    paid, mrrOf, planName,

    /** Approve / reject a subscription request. Returns true if changed. */
    async reviewRequest(id, approve, opts = {}) {
      const rq = S.get('subRequests', id);
      if (!rq || rq.status !== 'Pending') return false;
      let note = opts.note;
      if (note === undefined) {
        note = await UI.prompt({ title: approve ? 'Approve request' : 'Reject request', label: 'Review note', placeholder: approve ? 'e.g. Payment verified via UTR' : 'Reason for rejection', required: !approve, multiline: true, confirm: approve ? 'Approve' : 'Reject', value: approve ? 'Approved.' : '' });
        if (note === null) return false;
      }
      rq.status = approve ? 'Approved' : 'Rejected';
      rq.reviewedAt = new Date().toISOString();
      rq.reviewNote = note;
      if (approve) {
        const p = plan(rq.planId);
        let ag = rq.agencyId ? agency(rq.agencyId) : null;
        if (!ag) {
          ag = S.insert('agencies', { name: rq.agencyName, city: rq.city || '—', state: '', ownerName: rq.contactName, email: rq.email, phone: '', gstin: '', website: '', planId: rq.planId, billingCycle: rq.cycle, status: 'Active', adminUserId: null, clients: 0, users: 1, joinedAt: new Date().toISOString(), renewalDate: U.addMonths(new Date(), rq.cycle === 'Yearly' ? 12 : 1) }, { noSave: true });
          const u = S.insert('users', { name: rq.contactName, email: rq.email, role: 'admin', agencyId: ag.id, title: 'Owner', status: 'Invited', loginDisabled: true, lastLogin: null }, { noSave: true });
          ag.adminUserId = u.id;
          rq.agencyId = ag.id;
        } else {
          ag.planId = rq.planId; ag.billingCycle = rq.cycle;
          if (ag.status !== 'Suspended') ag.status = 'Active';
          ag.renewalDate = U.addMonths(new Date(), rq.cycle === 'Yearly' ? 12 : 1);
        }
        S.insert('platformPayments', { agencyId: ag.id, planId: rq.planId, amount: rq.amount || (p ? (rq.cycle === 'Yearly' ? p.priceYearly : p.priceMonthly) : 0), date: new Date().toISOString(), mode: 'NEFT / RTGS', reference: 'REQ/' + rq.id, status: 'Paid', invoiceNo: 'AOS/INV/' + U.randInt(rq.id, 3000, 9999) }, { noSave: true });
      }
      S.save();
      UI.toast(`Request from <b>${esc(rq.agencyName)}</b> ${approve ? 'approved' : 'rejected'}.`, approve ? 'success' : 'info');
      return true;
    },

    openAgencyForm(ag) {
      const isNew = !ag;
      ag = ag || { status: 'Trial', planId: 'PL-12', billingCycle: 'Monthly' };
      const admins = S.where('users', (u) => u.role === 'admin');
      UI.modal({
        title: isNew ? 'Create agency' : 'Edit agency', desc: 'Agencies are tenants of Maxagency OS. Their client data stays private to them.', size: 'lg',
        body: `<form class="form-grid" id="agf">
          ${UI.field('Agency name', `<input class="input" name="name" required value="${esc(ag.name || '')}" placeholder="e.g. Mumbai Pixel Co.">`, { required: true })}
          ${UI.field('Owner name', `<input class="input" name="ownerName" required value="${esc(ag.ownerName || '')}">`, { required: true })}
          ${UI.field('Email', `<input class="input" type="email" name="email" required value="${esc(ag.email || '')}">`, { required: true })}
          ${UI.field('Phone', `<input class="input" name="phone" value="${esc(ag.phone || '')}" placeholder="+91 98xxx xxxxx" pattern="[+0-9 ]{8,16}">`)}
          ${UI.field('City', `<input class="input" name="city" required value="${esc(ag.city || '')}">`, { required: true })}
          ${UI.field('State', `<input class="input" name="state" value="${esc(ag.state || '')}">`)}
          ${UI.field('GSTIN', `<input class="input" name="gstin" value="${esc(ag.gstin || '')}" placeholder="Optional">`)}
          ${UI.field('Website', `<input class="input" name="website" value="${esc(ag.website || '')}" placeholder="agency.in">`)}
          ${UI.field('Plan', `<select class="select" name="planId">${UI.options(S.all('plans').map((p) => ({ value: p.id, label: p.name + ' — ' + U.money(p.priceMonthly) + '/mo' })), ag.planId)}</select>`)}
          ${UI.field('Billing cycle', `<select class="select" name="billingCycle">${UI.options(['Monthly', 'Yearly'], ag.billingCycle)}</select>`)}
          ${UI.field('Status', `<select class="select" name="status">${UI.options(AOS.C.AGENCY_STATUS, ag.status)}</select>`)}
          ${UI.field('Agency Admin', `<select class="select" name="adminUserId">${UI.options([{ value: '__new', label: '➕ Create admin from owner details' }].concat(admins.map((u) => ({ value: u.id, label: u.name + ' · ' + u.email }))), ag.adminUserId || '__new')}</select>`, { tip: 'The person who manages this agency workspace.' })}
        </form>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>${UI.icon('check')}${isNew ? 'Create agency' : 'Save changes'}</button>`,
        onOpen(root, close) {
          root.querySelector('[data-save]').onclick = () => {
            const f = root.querySelector('#agf');
            if (!UI.validate(f)) return;
            const v = UI.formValues(f);
            let adminId = v.adminUserId;
            delete v.adminUserId;
            let rec;
            if (isNew) rec = S.insert('agencies', Object.assign(v, { clients: 0, users: 1, joinedAt: new Date().toISOString(), renewalDate: U.addMonths(new Date(), v.billingCycle === 'Yearly' ? 12 : 1) }), { noSave: true });
            else rec = S.update('agencies', ag.id, v, { noSave: true });
            if (adminId === '__new') {
              const u = S.insert('users', { name: v.ownerName, email: v.email, role: 'admin', agencyId: rec.id, title: 'Owner', status: 'Invited', loginDisabled: true, lastLogin: null }, { noSave: true });
              adminId = u.id;
            } else { const u = S.get('users', adminId); if (u) u.agencyId = rec.id; }
            rec.adminUserId = adminId;
            S.save();
            close();
            UI.toast(isNew ? `Agency <b>${esc(rec.name)}</b> created.` : 'Agency updated.');
            R.reload();
          };
        },
      });
    },

    async setAgencyStatus(id, status) {
      const a = agency(id);
      const danger = status !== 'Active';
      const ok = await UI.confirm({ title: `${status === 'Active' ? 'Activate' : status === 'Suspended' ? 'Suspend' : 'Deactivate'} ${a.name}?`, message: danger ? 'Users of this agency will lose access to their workspace until it is re-activated. Their data is kept.' : 'The agency and its users regain access immediately.', confirm: status === 'Active' ? 'Activate' : status === 'Suspended' ? 'Suspend' : 'Deactivate', tone: danger ? 'danger' : 'primary' });
      if (!ok) return;
      S.update('agencies', id, { status });
      UI.toast(`${esc(a.name)} is now <b>${status}</b>.`, danger ? 'info' : 'success');
      R.reload();
    },

    openPlanForm(p) {
      const isNew = !p;
      p = p || { features: [], active: true };
      UI.modal({
        title: isNew ? 'Create subscription plan' : 'Edit plan — ' + p.name,
        body: `<form class="form-grid" id="plf">
          ${UI.field('Plan name', `<input class="input" name="name" required value="${esc(p.name || '')}">`, { required: true })}
          ${UI.field('Monthly price (₹)', `<input class="input" type="number" min="0" name="priceMonthly" required value="${esc(p.priceMonthly ?? '')}">`, { required: true })}
          ${UI.field('Yearly price (₹)', `<input class="input" type="number" min="0" name="priceYearly" required value="${esc(p.priceYearly ?? '')}">`, { required: true, help: 'Tip: ~10× monthly = 2 months free.' })}
          ${UI.field('Max clients', `<input class="input" type="number" min="1" name="maxClients" required value="${esc(p.maxClients ?? 10)}">`)}
          ${UI.field('Max users', `<input class="input" type="number" min="1" name="maxUsers" required value="${esc(p.maxUsers ?? 5)}">`)}
          ${UI.field('Storage (GB)', `<input class="input" type="number" min="1" name="storageGb" required value="${esc(p.storageGb ?? 20)}">`)}
          ${UI.field('Features (one per line)', `<textarea class="textarea" name="features">${esc((p.features || []).join('\n'))}</textarea>`, { span: true })}
          <label class="switch span-2"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Plan is available for new agencies</label>
          <label class="switch span-2"><input type="checkbox" name="popular" ${p.popular ? 'checked' : ''}> Highlight as "Most popular"</label>
        </form>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>${UI.icon('check')}${isNew ? 'Create plan' : 'Save plan'}</button>`,
        onOpen(root, close) {
          root.querySelector('[data-save]').onclick = () => {
            const f = root.querySelector('#plf');
            if (!UI.validate(f)) return;
            const v = UI.formValues(f);
            v.features = String(v.features || '').split('\n').map((x) => x.trim()).filter(Boolean);
            if (v.popular) S.all('plans').forEach((x) => { x.popular = false; });
            if (isNew) S.insert('plans', v); else S.update('plans', p.id, v);
            close(); UI.toast(`Plan <b>${esc(v.name)}</b> saved.`); R.reload();
          };
        },
      });
    },

    openPaymentForm(agencyId) {
      UI.modal({
        title: 'Record platform payment', desc: 'Manual record of a payment received from an agency.',
        body: `<form class="form-grid" id="ppf">
          ${UI.field('Agency', `<select class="select" name="agencyId" required>${UI.options(S.all('agencies').map((a) => ({ value: a.id, label: a.name })), agencyId, 'Select agency')}</select>`, { required: true, span: true })}
          ${UI.field('Plan', `<select class="select" name="planId">${UI.options(S.all('plans').map((p) => ({ value: p.id, label: p.name })), agencyId ? agency(agencyId).planId : '')}</select>`)}
          ${UI.field('Amount (₹)', `<input class="input" type="number" min="1" name="amount" required>`, { required: true })}
          ${UI.field('Date', `<input class="input" type="date" name="date" required value="${U.ymd(new Date())}">`, { required: true })}
          ${UI.field('Mode', `<select class="select" name="mode">${UI.options(AOS.C.PAY_MODES, 'UPI')}</select>`)}
          ${UI.field('Transaction reference', `<input class="input" name="reference" required placeholder="UTR / UPI ref">`, { required: true })}
          ${UI.field('Status', `<select class="select" name="status">${UI.options(['Paid', 'Pending', 'Failed'], 'Paid')}</select>`)}
        </form>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>${UI.icon('check')}Record payment</button>`,
        onOpen(root, close) {
          const f = root.querySelector('#ppf');
          f.agencyId.onchange = () => { const a = agency(f.agencyId.value); if (a) { f.planId.value = a.planId; const p = plan(a.planId); if (p && !f.amount.value) f.amount.value = a.billingCycle === 'Yearly' ? p.priceYearly : p.priceMonthly; } };
          root.querySelector('[data-save]').onclick = () => {
            if (!UI.validate(f)) return;
            const v = UI.formValues(f);
            v.date = new Date(v.date + 'T12:00').toISOString();
            v.invoiceNo = 'AOS/INV/' + (3000 + S.all('platformPayments').length);
            S.insert('platformPayments', v);
            close(); UI.toast(`Payment of <b>${U.money(v.amount)}</b> recorded.`); R.reload();
          };
        },
      });
    },

    openAdminForm(user) {
      const isNew = !user;
      user = user || { status: 'Invited' };
      UI.modal({
        title: isNew ? 'Invite agency admin' : 'Edit agency admin',
        body: `<form class="form-grid" id="adf">
          ${UI.field('Full name', `<input class="input" name="name" required value="${esc(user.name || '')}">`, { required: true })}
          ${UI.field('Email', `<input class="input" type="email" name="email" required value="${esc(user.email || '')}">`, { required: true })}
          ${UI.field('Title', `<input class="input" name="title" value="${esc(user.title || 'Owner')}">`)}
          ${UI.field('Agency', `<select class="select" name="agencyId" required>${UI.options(S.all('agencies').map((a) => ({ value: a.id, label: a.name })), user.agencyId, 'Select agency')}</select>`, { required: true })}
          <label class="switch span-2"><input type="checkbox" name="primary" ${!isNew && user.agencyId && (agency(user.agencyId) || {}).adminUserId === user.id ? 'checked' : (isNew ? 'checked' : '')}> Make primary admin of this agency</label>
        </form>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>${UI.icon(isNew ? 'send' : 'check')}${isNew ? 'Send invite' : 'Save'}</button>`,
        onOpen(root, close) {
          root.querySelector('[data-save]').onclick = () => {
            const f = root.querySelector('#adf');
            if (!UI.validate(f)) return;
            const v = UI.formValues(f);
            const dup = S.all('users').find((u) => u.email.toLowerCase() === v.email.toLowerCase() && u.id !== user.id);
            if (dup) { UI.toast('A user with this email already exists.', 'error'); return; }
            const primary = v.primary; delete v.primary;
            let rec;
            if (isNew) rec = S.insert('users', Object.assign(v, { role: 'admin', status: 'Invited', loginDisabled: v.agencyId !== 'AG-101', lastLogin: null }), { noSave: true });
            else rec = S.update('users', user.id, v, { noSave: true });
            if (primary) agency(v.agencyId).adminUserId = rec.id;
            S.save(); close();
            UI.toast(isNew ? `Invite sent to <b>${esc(v.email)}</b> (simulated).` : 'Admin updated.');
            R.reload();
          };
        },
      });
    },

    async toggleUser(id) {
      const u = S.get('users', id);
      if (u.id === AOS.Auth.user.id) { UI.toast('You cannot disable your own account.', 'error'); return; }
      const disable = u.status !== 'Disabled';
      const ok = await UI.confirm({ title: `${disable ? 'Disable' : 'Enable'} ${u.name}?`, message: disable ? 'They will not be able to sign in until re-enabled.' : 'They will be able to sign in again.', confirm: disable ? 'Disable' : 'Enable', tone: disable ? 'danger' : 'primary' });
      if (!ok) return;
      S.update('users', id, { status: disable ? 'Disabled' : 'Active' });
      UI.toast(`${esc(u.name)} ${disable ? 'disabled' : 'enabled'}.`, disable ? 'info' : 'success');
      R.reload();
    },
  };

  /* ---------------- shared bits ---------------- */
  function statusMenu(btn, a) {
    UI.menu(btn, [
      { label: 'View analytics', icon: 'bar-chart-3', href: 'agencies/' + a.id },
      { label: 'Edit details', icon: 'pencil', onClick: () => Super.openAgencyForm(a) },
      { label: 'Record payment', icon: 'indian-rupee', onClick: () => Super.openPaymentForm(a.id) },
      { sep: true },
      a.status !== 'Active' ? { label: 'Activate', icon: 'circle-check', onClick: () => Super.setAgencyStatus(a.id, 'Active') } : null,
      a.status !== 'Suspended' ? { label: 'Suspend', icon: 'pause-circle', danger: true, onClick: () => Super.setAgencyStatus(a.id, 'Suspended') } : null,
      a.status !== 'Inactive' ? { label: 'Deactivate', icon: 'power', danger: true, onClick: () => Super.setAgencyStatus(a.id, 'Inactive') } : null,
    ]);
  }
  const privacyNote = () => UI.callout('Privacy by design: as platform owner you see agency accounts, plans and billing only — never an agency\'s clients, conversations or project data.', 'info', 'shield-check');

  /* ---------------- agencies ---------------- */
  R.register('agencies', {
    title: 'Agencies', roles: ROLES,
    render(el) {
      const list = S.all('agencies');
      el.innerHTML = UI.pageHeader({ title: 'Agencies', desc: 'Every marketing agency subscribed to Maxagency OS. Create agencies, assign admins and control access.', actions: `<button class="btn btn-primary" data-new>${UI.icon('plus')}Create agency</button>` })
        + `<div class="stats stagger" style="margin-bottom:16px">
          ${UI.stat({ label: 'Total agencies', value: list.length, icon: 'building-2' })}
          ${UI.stat({ label: 'Active', value: list.filter((a) => a.status === 'Active').length, icon: 'circle-check', tone: 'success' })}
          ${UI.stat({ label: 'On trial', value: list.filter((a) => a.status === 'Trial').length, icon: 'hourglass', tone: 'warning' })}
          ${UI.stat({ label: 'Platform MRR', value: U.money(U.sum(list, mrrOf)), icon: 'trending-up', tone: 'purple', tip: 'Monthly recurring revenue from active agencies (yearly plans ÷ 12).' })}
        </div><div class="card card-flush" id="tbl"></div><div style="margin-top:16px">${privacyNote()}</div>`;
      UI.table(el.querySelector('#tbl'), {
        rows: list, search: (a) => [a.name, a.city, a.ownerName, a.email, a.id].join(' '), searchPlaceholder: 'Search agencies…',
        filters: [{ key: 'status', label: 'Statuses', options: AOS.C.AGENCY_STATUS }, { key: 'planId', label: 'Plans', options: S.all('plans').map((p) => ({ value: p.id, label: p.name })) }],
        sort: { key: 'name', dir: 'asc' },
        onRowClick: (a) => R.go('agencies/' + a.id),
        columns: [
          { key: 'name', label: 'Agency', sortable: true, render: (a) => `<div class="person">${UI.avatar({ name: a.name }, 'md', { square: true })}<div><div class="nm">${esc(a.name)}</div><div class="sb">${esc(a.id)} · ${esc(a.city)}</div></div></div>` },
          { key: 'admin', label: 'Agency admin', hideSm: true, render: (a) => { const u = adminOf(a); return u ? `${esc(u.name)}<div class="muted" style="font-size:12px">${esc(u.email)}</div>` : '<span class="muted">Not assigned</span>'; } },
          { key: 'planId', label: 'Plan', sortable: true, sortValue: (a) => planName(a.planId), render: (a) => `${esc(planName(a.planId))}<div class="muted" style="font-size:12px">${esc(a.billingCycle)}</div>` },
          { key: 'clients', label: 'Clients', sortable: true, cls: 'num' },
          { key: 'users', label: 'Users', sortable: true, cls: 'num hide-sm' },
          { key: 'renewalDate', label: 'Renewal', sortable: true, hideSm: true, render: (a) => `${U.date(a.renewalDate)}<div class="muted" style="font-size:12px">${U.ago(a.renewalDate)}</div>` },
          { key: 'status', label: 'Status', sortable: true, render: (a) => UI.badge(a.status) },
          { key: 'x', label: '', render: (a) => `<button class="btn btn-ghost btn-icon btn-sm" data-menu="${a.id}" aria-label="Actions for ${esc(a.name)}">${UI.icon('ellipsis')}</button>` },
        ],
      });
      U.on(el, 'click', '[data-new]', () => Super.openAgencyForm());
      U.on(el, 'click', '[data-menu]', (e, b) => statusMenu(b, agency(b.dataset.menu)));
    },
  });

  R.register('agencies/:id', {
    title: 'Agency', roles: ROLES,
    render(el, { id }) {
      const a = agency(id);
      if (!a) { el.innerHTML = UI.empty({ icon: 'building-2', title: 'Agency not found', action: '<a class="btn" href="agencies">Back to agencies</a>' }); return; }
      const p = plan(a.planId) || {};
      const pays = S.where('platformPayments', (x) => x.agencyId === id).sort((x, y) => new Date(y.date) - new Date(x.date));
      const admin = adminOf(a);
      const users = S.where('users', (u) => u.agencyId === id);
      el.innerHTML = UI.pageHeader({
        title: a.name, crumbs: [{ label: 'Agencies', href: 'agencies' }, { label: a.name }],
        desc: `${esc(a.city)}${a.state ? ', ' + esc(a.state) : ''} · Joined ${U.date(a.joinedAt)} · ${UI.badge(a.status)}`,
        actions: `<button class="btn" data-edit>${UI.icon('pencil')}Edit</button><button class="btn" data-pay>${UI.icon('indian-rupee')}Record payment</button><button class="btn btn-primary" data-status>${UI.icon('settings-2')}Change status</button>`,
      }) + `<div class="stats stagger" style="margin-bottom:16px">
          ${UI.stat({ label: 'Plan', value: esc(p.name || '—'), icon: 'layers', foot: esc(a.billingCycle) + ' billing' })}
          ${UI.stat({ label: 'Clients', value: a.clients, icon: 'users-round', tone: 'info', foot: `of ${p.maxClients || '—'} allowed` })}
          ${UI.stat({ label: 'Users', value: a.users, icon: 'user', tone: 'purple', foot: `of ${p.maxUsers || '—'} seats` })}
          ${UI.stat({ label: 'Lifetime revenue', value: U.money(paid(pays)), icon: 'indian-rupee', tone: 'success', foot: 'MRR ' + U.money(mrrOf(a)) })}
        </div>
        <div class="grid grid-12">
          <div class="card col-8"><div class="card-h"><h3>${UI.icon('line-chart')}Payments — last 12 months</h3></div><div class="card-b"><div class="chart-box"><canvas id="ch"></canvas></div></div></div>
          <div class="card col-4"><div class="card-h"><h3>${UI.icon('id-card')}Account</h3></div><div class="card-b">
            <dl class="kv" style="grid-template-columns:110px 1fr">
              <dt>Owner</dt><dd>${esc(a.ownerName)}</dd><dt>Email</dt><dd>${esc(a.email)}</dd><dt>Phone</dt><dd>${esc(a.phone || '—')}</dd>
              <dt>GSTIN</dt><dd class="mono">${esc(a.gstin || '—')}</dd><dt>Website</dt><dd>${esc(a.website || '—')}</dd><dt>Renewal</dt><dd>${U.date(a.renewalDate)}</dd>
            </dl><hr>
            <div class="section-title">Agency admin</div>
            ${admin ? `<div class="row between">${UI.person(admin.id, admin.email)}${UI.badge(admin.status)}</div>` : UI.callout('No admin assigned. Edit the agency to assign one.', 'warning')}
            <div class="muted" style="font-size:12px;margin-top:10px">${users.length} user account(s) on this agency</div>
          </div></div>
          <div class="card col-12 card-flush"><div class="card-h" style="padding-bottom:14px"><h3>${UI.icon('receipt')}Payment history</h3></div><div id="pt"></div></div>
          <div class="col-12">${privacyNote()}</div>
        </div>`;
      const months = U.lastMonths(12);
      UI.chart(el.querySelector('#ch'), { type: 'bar', data: { labels: months.map(U.monthLabel), datasets: [{ label: 'Paid (₹)', data: months.map((m) => paid(pays.filter((x) => U.monthKey(x.date) === m))) }] }, options: { plugins: { legend: { display: false } } } });
      UI.table(el.querySelector('#pt'), {
        rows: pays, pageSize: 6, empty: { icon: 'receipt', title: 'No payments yet', text: 'Recorded payments will appear here.' },
        columns: [
          { key: 'invoiceNo', label: 'Invoice', render: (x) => `<span class="mono">${esc(x.invoiceNo)}</span>` },
          { key: 'date', label: 'Date', render: (x) => U.date(x.date) },
          { key: 'planId', label: 'Plan', render: (x) => esc(planName(x.planId)) },
          { key: 'mode', label: 'Mode', hideSm: true },
          { key: 'reference', label: 'Reference', hideSm: true, render: (x) => `<span class="mono">${esc(x.reference)}</span>` },
          { key: 'amount', label: 'Amount', cls: 'num', render: (x) => U.money(x.amount) },
          { key: 'status', label: 'Status', render: (x) => UI.badge(x.status) },
        ],
      });
      U.on(el, 'click', '[data-edit]', () => Super.openAgencyForm(a));
      U.on(el, 'click', '[data-pay]', () => Super.openPaymentForm(a.id));
      U.on(el, 'click', '[data-status]', (e, b) => statusMenu(b, a));
    },
  });

  /* ---------------- admins ---------------- */
  R.register('admins', {
    title: 'Agency Admins', roles: ROLES,
    render(el) {
      const list = S.where('users', (u) => u.role === 'admin');
      el.innerHTML = UI.pageHeader({ title: 'Agency Admins', desc: 'People who administer each agency workspace. Invite new admins or disable access.', actions: `<button class="btn btn-primary" data-new>${UI.icon('user-plus')}Invite admin</button>` }) + '<div class="card card-flush" id="tbl"></div>';
      UI.table(el.querySelector('#tbl'), {
        rows: list, search: (u) => [u.name, u.email, (agency(u.agencyId) || {}).name].join(' '), searchPlaceholder: 'Search admins…',
        filters: [{ key: 'status', label: 'Statuses', options: ['Active', 'Invited', 'Disabled'] }],
        columns: [
          { key: 'name', label: 'Admin', sortable: true, render: (u) => UI.person(u.id, u.email) },
          { key: 'agency', label: 'Agency', sortable: true, sortValue: (u) => (agency(u.agencyId) || {}).name, render: (u) => { const a = agency(u.agencyId); return a ? `<a href="agencies/${a.id}">${esc(a.name)}</a>${a.adminUserId === u.id ? ' <span class="chip">Primary</span>' : ''}` : '—'; } },
          { key: 'title', label: 'Title', hideSm: true },
          { key: 'lastLogin', label: 'Last login', hideSm: true, sortable: true, render: (u) => u.lastLogin ? U.ago(u.lastLogin) : '<span class="muted">Never</span>' },
          { key: 'status', label: 'Status', render: (u) => UI.badge(u.status) },
          { key: 'x', label: '', render: (u) => `<div class="btn-group"><button class="btn btn-sm" data-edit="${u.id}">Edit</button><button class="btn btn-sm ${u.status === 'Disabled' ? '' : 'btn-ghost'}" data-toggle="${u.id}">${u.status === 'Disabled' ? 'Enable' : 'Disable'}</button></div>` },
        ],
      });
      U.on(el, 'click', '[data-new]', () => Super.openAdminForm());
      U.on(el, 'click', '[data-edit]', (e, b) => Super.openAdminForm(S.get('users', b.dataset.edit)));
      U.on(el, 'click', '[data-toggle]', (e, b) => Super.toggleUser(b.dataset.toggle));
    },
  });

  /* ---------------- plans ---------------- */
  R.register('plans', {
    title: 'Subscription Plans', roles: ROLES,
    render(el) {
      const plans = S.all('plans');
      const agencies = S.all('agencies');
      el.innerHTML = UI.pageHeader({ title: 'Subscription Plans', desc: 'Pricing tiers agencies can subscribe to. Changes apply to new subscriptions and renewals.', actions: `<button class="btn btn-primary" data-new>${UI.icon('plus')}Create plan</button>` })
        + `<div class="grid grid-4 stagger">${plans.map((p) => {
          const n = agencies.filter((a) => a.planId === p.id).length;
          return `<div class="card card-pad" style="display:flex;flex-direction:column;gap:12px;${p.popular ? 'border-color:var(--primary);box-shadow:0 0 0 1px var(--primary) inset' : ''}${p.active ? '' : ';opacity:.65'}">
            <div class="row between"><h3 style="font-size:16px">${esc(p.name)}</h3>${p.popular ? UI.badge('Most popular', 'primary', { noDot: true }) : ''}${p.active ? '' : UI.badge('Inactive')}</div>
            <div><span style="font-size:28px;font-weight:750;letter-spacing:-.03em">${U.money(p.priceMonthly)}</span><span class="muted">/month</span><div class="muted" style="font-size:12.5px">${U.money(p.priceYearly)} billed yearly</div></div>
            <div class="row wrap" style="gap:6px">${UI.chip(p.maxClients + ' clients', 'users-round')}${UI.chip(p.maxUsers + ' users', 'user')}${UI.chip(p.storageGb + ' GB', 'hard-drive')}</div>
            <ul style="margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px;font-size:13px;flex:1">${(p.features || []).map((f) => `<li class="row" style="gap:8px;align-items:flex-start"><span class="text-success">${UI.icon('check', 'ico-sm')}</span>${esc(f)}</li>`).join('')}</ul>
            <div class="muted" style="font-size:12px">${n} agenc${n === 1 ? 'y' : 'ies'} on this plan</div>
            <div class="btn-group"><button class="btn btn-sm" data-edit="${p.id}">${UI.icon('pencil')}Edit</button><button class="btn btn-sm btn-ghost" data-toggle="${p.id}">${p.active ? 'Deactivate' : 'Activate'}</button></div>
          </div>`;
        }).join('')}</div>`;
      U.on(el, 'click', '[data-new]', () => Super.openPlanForm());
      U.on(el, 'click', '[data-edit]', (e, b) => Super.openPlanForm(plan(b.dataset.edit)));
      U.on(el, 'click', '[data-toggle]', async (e, b) => {
        const p = plan(b.dataset.toggle);
        if (p.active && !(await UI.confirm({ title: `Deactivate ${p.name}?`, message: 'Existing agencies keep their plan; new agencies won\'t be able to choose it.', confirm: 'Deactivate' }))) return;
        S.update('plans', p.id, { active: !p.active }); UI.toast(`${esc(p.name)} ${p.active ? 'activated' : 'deactivated'}.`); R.reload();
      });
    },
  });

  /* ---------------- requests ---------------- */
  function requestRow(rq, compact) {
    const p = plan(rq.planId);
    return `<div class="list-item"><span class="stat" style="padding:0"><span class="ic tone-${rq.type === 'New' ? 'success' : rq.type === 'Upgrade' ? 'purple' : 'info'}">${UI.icon(rq.type === 'New' ? 'sparkles' : rq.type === 'Upgrade' ? 'arrow-up-circle' : 'refresh-cw')}</span></span>
      <div class="grow"><div class="fw-6 truncate">${esc(rq.agencyName)} <span class="muted" style="font-weight:500">· ${esc(rq.type)}</span></div>
      <div class="muted" style="font-size:12px">${esc(p ? p.name : '—')} · ${esc(rq.cycle)} · ${U.money(rq.amount)} · ${U.ago(rq.requestedAt)}</div>
      ${!compact && rq.note ? `<div class="text-2" style="font-size:12.5px;margin-top:3px">“${esc(rq.note)}”</div>` : ''}
      ${!compact && rq.reviewNote ? `<div class="muted" style="font-size:12px;margin-top:3px">Review: ${esc(rq.reviewNote)} · ${U.date(rq.reviewedAt)}</div>` : ''}</div>
      ${rq.status === 'Pending' ? `<div class="btn-group"><button class="btn btn-sm btn-success" data-approve="${rq.id}">${UI.icon('check')}Approve</button><button class="btn btn-sm" data-reject="${rq.id}">${UI.icon('x')}Reject</button></div>` : UI.badge(rq.status)}</div>`;
  }
  Super.requestRow = requestRow;
  Super.bindRequestActions = (el, after) => {
    U.on(el, 'click', '[data-approve]', async (e, b) => { if (await Super.reviewRequest(b.dataset.approve, true)) (after || R.reload)(); });
    U.on(el, 'click', '[data-reject]', async (e, b) => { if (await Super.reviewRequest(b.dataset.reject, false)) (after || R.reload)(); });
  };

  R.register('requests', {
    title: 'Subscription Requests', roles: ROLES,
    render(el, p, q) {
      const all = S.all('subRequests').slice().sort((a, b) => new Date(b.requestedAt) - new Date(a.requestedAt));
      let filter = q.status || 'Pending';
      el.innerHTML = UI.pageHeader({ title: 'Subscription Requests', desc: 'New sign-ups, upgrades and renewals waiting for your review. Approving activates the plan and records the payment.' })
        + `<div class="row wrap" style="margin-bottom:14px" id="fl">${['Pending', 'Approved', 'Rejected', 'All'].map((s) => `<button class="chip chip-btn ${s === filter ? 'active' : ''}" data-f="${s}">${s} <b>${s === 'All' ? all.length : all.filter((r) => r.status === s).length}</b></button>`).join('')}</div>
        <div class="card"><div class="card-b" id="list" style="padding-top:6px;padding-bottom:6px"></div></div>`;
      const draw = () => {
        const rows = filter === 'All' ? all : all.filter((r) => r.status === filter);
        el.querySelector('#list').innerHTML = rows.length ? `<div class="list">${rows.map((r) => requestRow(r)).join('')}</div>` : UI.empty({ icon: 'inbox', title: filter === 'Pending' ? 'No pending requests' : 'Nothing here', text: 'You\'re all caught up.' });
        el.querySelectorAll('[data-f]').forEach((b) => b.classList.toggle('active', b.dataset.f === filter));
      };
      U.on(el, 'click', '[data-f]', (e, b) => { filter = b.dataset.f; draw(); });
      Super.bindRequestActions(el);
      draw();
    },
  });

  /* ---------------- users ---------------- */
  R.register('users', {
    title: 'Platform Users', roles: ROLES,
    render(el) {
      const list = S.all('users');
      const meta = AOS.Auth.ROLE_META;
      el.innerHTML = UI.pageHeader({ title: 'Platform Users', desc: 'All login accounts on Maxagency OS. You can enable or disable access — you cannot open an agency\'s workspace data.' })
        + `<div class="stats stagger" style="margin-bottom:16px">${Object.keys(meta).map((r) => UI.stat({ label: meta[r].label + 's', value: list.filter((u) => u.role === r).length, icon: meta[r].icon, tone: meta[r].tone })).join('')}</div>
        <div class="card card-flush" id="tbl"></div><div style="margin-top:16px">${privacyNote()}</div>`;
      UI.table(el.querySelector('#tbl'), {
        rows: list, search: (u) => [u.name, u.email, u.title].join(' '), searchPlaceholder: 'Search by name or email…',
        filters: [{ key: 'role', label: 'Roles', options: Object.keys(meta).map((r) => ({ value: r, label: meta[r].label })) }, { key: 'status', label: 'Statuses', options: ['Active', 'Invited', 'Disabled'] }, { key: 'agencyId', label: 'Agencies', options: S.all('agencies').map((a) => ({ value: a.id, label: a.name })) }],
        columns: [
          { key: 'name', label: 'User', sortable: true, render: (u) => UI.person(u.id, u.email) },
          { key: 'role', label: 'Role', sortable: true, render: (u) => `<span class="role-pill tone-${meta[u.role].tone}">${meta[u.role].label}</span>` },
          { key: 'agencyId', label: 'Agency', hideSm: true, render: (u) => u.agencyId ? esc((agency(u.agencyId) || {}).name || '—') : '<span class="muted">Platform</span>' },
          { key: 'lastLogin', label: 'Last login', sortable: true, hideSm: true, render: (u) => u.lastLogin ? U.ago(u.lastLogin) : '<span class="muted">Never</span>' },
          { key: 'status', label: 'Status', render: (u) => UI.badge(u.status) },
          { key: 'x', label: '', render: (u) => u.id === AOS.Auth.user.id ? '<span class="muted" style="font-size:12px">You</span>' : `<button class="btn btn-sm ${u.status === 'Disabled' ? '' : 'btn-ghost'}" data-toggle="${u.id}">${u.status === 'Disabled' ? 'Enable' : 'Disable'}</button>` },
        ],
      });
      U.on(el, 'click', '[data-toggle]', (e, b) => Super.toggleUser(b.dataset.toggle));
    },
  });

  /* ---------------- payments ---------------- */
  R.register('payments', {
    title: 'Payments', roles: ROLES,
    render(el) {
      const list = S.all('platformPayments');
      const month = U.monthKey(new Date());
      el.innerHTML = UI.pageHeader({ title: 'Payments', desc: 'Subscription payments received from agencies. Record manual payments and fix failed ones.', actions: `<button class="btn btn-primary" data-new>${UI.icon('plus')}Record payment</button>` })
        + `<div class="stats stagger" style="margin-bottom:16px">
          ${UI.stat({ label: 'Total collected', value: U.money(paid(list)), icon: 'indian-rupee', tone: 'success' })}
          ${UI.stat({ label: 'This month', value: U.money(paid(list.filter((p) => U.monthKey(p.date) === month))), icon: 'calendar', tone: 'info' })}
          ${UI.stat({ label: 'Pending', value: U.money(U.sum(list.filter((p) => p.status === 'Pending'), (p) => p.amount)), icon: 'clock', tone: 'warning' })}
          ${UI.stat({ label: 'Failed', value: list.filter((p) => p.status === 'Failed').length, icon: 'x-circle', tone: 'danger' })}
        </div><div class="card card-flush" id="tbl"></div>`;
      UI.table(el.querySelector('#tbl'), {
        rows: list, sort: { key: 'date', dir: 'desc' }, search: (p) => [p.invoiceNo, p.reference, (agency(p.agencyId) || {}).name].join(' '), searchPlaceholder: 'Search invoice, reference or agency…',
        filters: [{ key: 'status', label: 'Statuses', options: ['Paid', 'Pending', 'Failed'] }, { key: 'agencyId', label: 'Agencies', options: S.all('agencies').map((a) => ({ value: a.id, label: a.name })) }],
        columns: [
          { key: 'invoiceNo', label: 'Invoice', render: (p) => `<span class="mono">${esc(p.invoiceNo)}</span>` },
          { key: 'agencyId', label: 'Agency', sortable: true, sortValue: (p) => (agency(p.agencyId) || {}).name, render: (p) => `<a href="agencies/${p.agencyId}">${esc((agency(p.agencyId) || {}).name || '—')}</a>` },
          { key: 'planId', label: 'Plan', hideSm: true, render: (p) => esc(planName(p.planId)) },
          { key: 'date', label: 'Date', sortable: true, sortValue: (p) => new Date(p.date).getTime(), render: (p) => U.date(p.date) },
          { key: 'mode', label: 'Mode', hideSm: true },
          { key: 'reference', label: 'Reference', hideSm: true, render: (p) => `<span class="mono">${esc(p.reference)}</span>` },
          { key: 'amount', label: 'Amount', sortable: true, cls: 'num', render: (p) => U.money(p.amount) },
          { key: 'status', label: 'Status', render: (p) => UI.badge(p.status) },
          { key: 'x', label: '', render: (p) => `<button class="btn btn-ghost btn-icon btn-sm" data-pm="${p.id}" aria-label="Payment actions">${UI.icon('ellipsis')}</button>` },
        ],
      });
      U.on(el, 'click', '[data-new]', () => Super.openPaymentForm());
      U.on(el, 'click', '[data-pm]', (e, b) => {
        const p = S.get('platformPayments', b.dataset.pm);
        const set = (status) => { S.update('platformPayments', p.id, { status }); UI.toast(`Invoice ${esc(p.invoiceNo)} marked <b>${status}</b>.`); R.reload(); };
        UI.menu(b, [
          p.status !== 'Paid' ? { label: 'Mark as paid', icon: 'check', onClick: () => set('Paid') } : null,
          p.status !== 'Pending' ? { label: 'Mark as pending', icon: 'clock', onClick: () => set('Pending') } : null,
          p.status !== 'Failed' ? { label: 'Mark as failed', icon: 'x', danger: true, onClick: async () => { if (await UI.confirm({ title: 'Mark payment as failed?', message: 'Use this when a transfer bounced or was reversed.', confirm: 'Mark failed' })) set('Failed'); } } : null,
        ]);
      });
    },
  });

  AOS.Super = Super;
})(window.AOS);
