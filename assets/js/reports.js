/* Maxagency OS — Reports & analytics (agency, manager, platform, client). */
(function (AOS) {
  'use strict';
  const U = AOS.U, esc = U.esc;
  const S = () => AOS.Store;

  /* ---------- helpers ---------- */
  const box = (id, title, sub = '', cls = '', size = '') => `<div class="card ${cls}"><div class="card-h"><div><h3>${title}</h3>${sub ? `<div class="sub">${sub}</div>` : ''}</div></div><div class="card-b"><div class="chart-box ${size}"><canvas data-c="${id}"></canvas></div></div></div>`;
  const cv = (el, id) => el.querySelector(`[data-c="${id}"]`);
  const monthsFor = (days) => Math.min(12, Math.max(3, Math.ceil(days / 30)));
  const inRange = (d, days) => d && Date.now() - new Date(d).getTime() <= days * U.DAY && new Date(d).getTime() <= Date.now() + U.DAY;
  const perMonth = (items, dateFn, months, valFn = () => 1) => {
    const keys = U.lastMonths(months), m = Object.fromEntries(keys.map((k) => [k, 0]));
    items.forEach((x) => { const d = dateFn(x); if (!d) return; const k = U.monthKey(d); if (k in m) m[k] += Number(valFn(x)) || 0; });
    return { labels: keys.map(U.monthLabel), data: keys.map((k) => m[k]) };
  };

  function csv(filename, headers, rows) {
    const q = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const body = [headers.map(q).join(',')].concat(rows.map((r) => r.map(q).join(','))).join('\n');
    const url = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    AOS.UI.toast(`Exported <b>${esc(filename)}</b>.`);
  }

  /** Card with a simple table + CSV export. */
  function tableCard(el, title, headers, rows, filename, render) {
    const UI = AOS.UI;
    const div = document.createElement('div');
    div.className = 'card';
    div.style.marginTop = '16px';
    div.innerHTML = `<div class="card-h"><h3>${title}</h3><button class="btn btn-sm" data-csv>${UI.icon('download')}Export CSV</button></div><div class="card-b" style="padding:0;margin-top:12px"><div class="table-wrap"><table class="table"><thead><tr>${headers.map((h, i) => `<th class="${i && typeof rows[0]?.[i] === 'number' ? 'num' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((r) => `<tr>${r.map((c, i) => `<td class="${typeof c === 'number' ? 'num' : ''}">${render ? render(c, i, r) : esc(c)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}">${UI.empty({ icon: 'table', title: 'No data in this range' })}</td></tr>`}</tbody></table></div></div>`;
    div.querySelector('[data-csv]').onclick = () => csv(filename, headers, rows);
    el.appendChild(div);
  }

  /** All published platform versions within scope. */
  function publishedTargets(posts, days) {
    return posts.flatMap((p) => (p.targets || []).filter((t) => t.status === 'Published' && t.metrics && (!days || inRange(t.publishedAt, days))).map((t) => ({ post: p, t })));
  }
  const engagements = (m) => (m.likes || 0) + (m.comments || 0) + (m.shares || 0) + (m.saves || 0);

  /* ================= agency / manager sections ================= */
  const Sections = {
    clients(el, days) {
      const UI = AOS.UI, C = AOS.C;
      const clients = AOS.Scope.clients();
      const fresh = clients.filter((c) => inRange(c.createdAt, days));
      const bySrc = U.countBy(clients, (c) => c.acquisition.source);
      const byInd = U.countBy(clients, (c) => c.industry);
      el.innerHTML = `<div class="stats" style="margin-bottom:16px">
        ${UI.stat({ label: 'Total clients', value: clients.length, icon: 'users-round' })}
        ${UI.stat({ label: 'New in range', value: fresh.length, icon: 'user-plus', tone: 'success' })}
        ${UI.stat({ label: 'Active', value: clients.filter((c) => c.status === 'Active').length, icon: 'circle-check', tone: 'info' })}
        ${UI.stat({ label: 'Top source', value: esc(Object.entries(bySrc).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'), icon: 'compass', tone: 'purple' })}
      </div><div class="grid grid-12">${box('growth', 'Client growth', 'New clients per month', 'col-6')}${box('src', 'By acquisition source', '', 'col-3')}${box('ind', 'By industry', '', 'col-3')}</div>`;
      const g = perMonth(clients, (c) => c.createdAt, Math.max(6, monthsFor(days)));
      let run = clients.filter((c) => new Date(c.createdAt) < new Date(U.lastMonths(g.labels.length)[0] + '-01')).length;
      UI.chart(cv(el, 'growth'), { type: 'line', data: { labels: g.labels, datasets: [{ label: 'Total clients', data: g.data.map((n) => (run += n)) }, { label: 'New clients', data: g.data, type: 'bar', backgroundColor: '#12a370', borderRadius: 6, maxBarThickness: 22 }] } });
      const srcs = C.ACQ_SOURCES.filter((s) => bySrc[s]);
      UI.chart(cv(el, 'src'), { type: 'doughnut', data: { labels: srcs, datasets: [{ data: srcs.map((s) => bySrc[s]) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
      UI.chart(cv(el, 'ind'), { type: 'doughnut', data: { labels: Object.keys(byInd), datasets: [{ data: Object.values(byInd) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
      tableCard(el, 'Client acquisition attribution', ['Client ID', 'Client', 'Source', 'Lead generated by', 'Onboarded by', 'Joined'],
        clients.map((c) => [c.id, c.name, c.acquisition.source, AOS.Calc.empName(c.acquisition.leadGeneratedBy), AOS.Calc.empName(c.acquisition.onboardedBy), U.date(c.createdAt)]), 'client-acquisition.csv');
    },

    revenue(el, days) {
      const UI = AOS.UI, Calc = AOS.Calc;
      const subs = AOS.Scope.subscriptions();
      const fin = Calc.finance(subs);
      const pays = AOS.Scope.payments().filter((p) => p.status === 'Verified');
      const collectedRange = U.sum(pays.filter((p) => inRange(p.date, days)), (p) => p.amount);
      el.innerHTML = `${UI.callout('Financial records are kept separate from client marketing metrics and are only visible to Agency Admins.', 'info', 'lock')}<div class="stats" style="margin:16px 0">
        ${UI.stat({ label: 'Total agreed value', value: U.money(fin.agreed, { compact: true }), icon: 'file-signature' })}
        ${UI.stat({ label: 'Collected (all time)', value: U.money(fin.collected, { compact: true }), icon: 'wallet', tone: 'success', foot: `${U.money(collectedRange, { compact: true })} in range` })}
        ${UI.stat({ label: 'Pending verification', value: U.money(fin.pending, { compact: true }), icon: 'hourglass', tone: 'warning' })}
        ${UI.stat({ label: 'Outstanding', value: U.money(fin.outstanding, { compact: true }), icon: 'alert-circle', tone: 'danger' })}
        ${UI.stat({ label: 'Recurring (MRR)', value: U.money(fin.mrr, { compact: true }), icon: 'repeat', tone: 'purple', tip: 'Monthly value of active recurring subscriptions. One-time contracts are excluded.' })}
      </div><div class="grid grid-12">${box('cl', 'Agreed vs collected by client', '', 'col-7')}${box('mo', 'Verified collections', 'Per month', 'col-5')}</div>`;
      const rows = subs.map((s) => ({ s, f: Calc.subFinance(s) }));
      UI.chart(cv(el, 'cl'), { type: 'bar', data: { labels: rows.map((r) => Calc.clientName(r.s.clientId)), datasets: [{ label: 'Agreed', data: rows.map((r) => r.f.agreed), color: '#8b5cf6' }, { label: 'Collected', data: rows.map((r) => r.f.collected), color: '#12a370' }, { label: 'Outstanding', data: rows.map((r) => r.f.outstanding), color: '#ef4444' }] }, options: { scales: { y: { ticks: { callback: (v) => U.money(v, { compact: true }) } } } } });
      const m = perMonth(pays, (p) => p.date, Math.max(6, monthsFor(days)), (p) => p.amount);
      UI.chart(cv(el, 'mo'), { type: 'line', data: { labels: m.labels, datasets: [{ label: 'Collected', data: m.data, color: '#12a370' }] }, options: { scales: { y: { ticks: { callback: (v) => U.money(v, { compact: true }) } } } } });
      tableCard(el, 'Subscription collection', ['Subscription', 'Client', 'Package', 'Status', 'Agreed', 'Collected', 'Pending', 'Outstanding', 'Paid %'],
        rows.map(({ s, f }) => [s.id, Calc.clientName(s.clientId), s.package, s.status, f.agreed, f.collected, f.pending, f.outstanding, f.paidPct]), 'subscription-collection.csv',
        (c, i) => (i >= 4 && i <= 7 ? U.money(c) : i === 8 ? c + '%' : i === 3 ? UI.badge(c) : esc(c)));
    },

    employees(el) {
      const UI = AOS.UI, Calc = AOS.Calc;
      const emps = AOS.Scope.employees().filter((e) => e.role === 'employee' || (AOS.Auth.is('admin') && e.role === 'manager'));
      const perf = emps.map((e) => ({ e, p: Calc.employeePerf(e.id) }));
      el.innerHTML = `${UI.callout('Performance blends <b>on-time delivery (35%)</b>, <b>quality / low rework (25%)</b>, <b>daily reporting consistency (20%)</b> and <b>throughput (20%)</b> — never task count alone. Values are illustrative demo metrics.', 'info', 'scale')}
        <div class="grid grid-12" style="margin-top:16px">${box('score', 'Overall performance score', '0–100', 'col-5')}${box('cmp', 'On-time · Quality · Consistency', '%', 'col-7')}</div>`;
      if (!perf.length) return;
      const names = perf.map((x) => x.e.name.split(' ')[0]);
      UI.chart(cv(el, 'score'), { type: 'bar', data: { labels: names, datasets: [{ label: 'Score', data: perf.map((x) => x.p.score) }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { max: 100 } } } });
      UI.chart(cv(el, 'cmp'), { type: 'bar', data: { labels: names, datasets: [{ label: 'On-time %', data: perf.map((x) => x.p.onTimeRate) }, { label: 'Quality %', data: perf.map((x) => x.p.quality) }, { label: 'Reporting %', data: perf.map((x) => x.p.consistency) }] }, options: { scales: { y: { max: 100 } } } });
      tableCard(el, 'Employee performance detail', ['Employee', 'Designation', 'Tasks done', 'Open', 'Projects', 'On-time %', 'Avg days', 'Rework %', 'Reporting %', 'Score'],
        perf.map(({ e, p }) => [e.name, e.designation, p.completed, p.open, p.projects, p.onTimeRate, p.avgDays, p.reworkRate, p.consistency, p.score]), 'employee-performance.csv');
    },

    projects(el, days) {
      const UI = AOS.UI, Calc = AOS.Calc;
      const projects = AOS.Scope.projects();
      const ms = AOS.Scope.milestones();
      const approved = ms.filter((m) => m.status === 'Approved');
      const onTime = approved.filter((m) => new Date(m.approvedAt).getTime() <= new Date(m.due).getTime() + U.DAY).length;
      const tasksDone = AOS.Scope.tasks().filter((t) => t.status === 'Approved' && inRange(t.completedAt, days)).length;
      el.innerHTML = `<div class="stats" style="margin-bottom:16px">
        ${UI.stat({ label: 'Projects', value: projects.length, icon: 'folder-kanban' })}
        ${UI.stat({ label: 'Active', value: projects.filter((p) => p.status === 'Active').length, icon: 'play-circle', tone: 'info' })}
        ${UI.stat({ label: 'Completed', value: projects.filter((p) => p.status === 'Completed').length, icon: 'circle-check', tone: 'success' })}
        ${UI.stat({ label: 'Milestones on time', value: approved.length ? Math.round((onTime / approved.length) * 100) + '%' : '—', icon: 'flag', tone: 'warning', foot: `${onTime} of ${approved.length} approved` })}
        ${UI.stat({ label: 'Tasks approved in range', value: tasksDone, icon: 'list-checks', tone: 'purple' })}
      </div><div class="grid grid-12">${box('prog', 'Progress by project', 'Weighted by approved task hours & milestones', 'col-8')}${box('st', 'Projects by status', '', 'col-4')}</div>`;
      UI.chart(cv(el, 'prog'), { type: 'bar', data: { labels: projects.map((p) => p.name.length > 22 ? p.name.slice(0, 21) + '…' : p.name), datasets: [{ label: 'Progress %', data: projects.map((p) => Calc.progress(p)) }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { max: 100 } } } });
      const bySt = U.countBy(projects, (p) => p.status);
      UI.chart(cv(el, 'st'), { type: 'doughnut', data: { labels: Object.keys(bySt), datasets: [{ data: Object.values(bySt) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
      tableCard(el, 'Project completion', ['Project', 'Client', 'Manager', 'Status', 'Deadline', 'Progress %', 'Milestones'],
        projects.map((p) => { const m = ms.filter((x) => x.projectId === p.id); return [p.name, Calc.clientName(p.clientId), Calc.empName(p.managerId), p.status, U.date(p.deadline), Calc.progress(p), `${m.filter((x) => x.status === 'Approved').length}/${m.length}`]; }), 'project-completion.csv',
        (c, i) => (i === 3 ? UI.badge(c) : i === 5 ? UI.progress(c) : esc(c)));
    },

    marketing(el, days) {
      const UI = AOS.UI, Calc = AOS.Calc, C = AOS.C;
      const pts = publishedTargets(AOS.Scope.posts(), days);
      const tot = (k) => U.sum(pts, (x) => x.t.metrics[k] || 0);
      const eng = U.sum(pts, (x) => engagements(x.t.metrics));
      const pool = U.sum(pts, (x) => x.t.metrics.reach || x.t.metrics.impressions || 0);
      el.innerHTML = `<div class="row wrap" style="gap:8px;margin-bottom:12px">${UI.demoTag('Demo analytics')}<span class="muted" style="font-size:12.5px">Sample metrics. Only metrics each platform actually provides are counted.</span></div>
        <div class="stats" style="margin-bottom:16px">
        ${UI.stat({ label: 'Published versions', value: pts.length, icon: 'send' })}
        ${UI.stat({ label: 'Reach', value: U.compact(tot('reach')), icon: 'radio-tower', tone: 'info', tip: 'YouTube does not report reach, so it is excluded.' })}
        ${UI.stat({ label: 'Impressions', value: U.compact(tot('impressions')), icon: 'eye', tone: 'purple' })}
        ${UI.stat({ label: 'Engagements', value: U.compact(eng), icon: 'heart', tone: 'pink' })}
        ${UI.stat({ label: 'Avg engagement rate', value: pool ? (Math.round((eng / pool) * 1000) / 10) + '%' : '—', icon: 'percent', tone: 'success' })}
      </div><div class="grid grid-12">${box('cl', 'Reach & impressions by client', '', 'col-7')}${box('pf', 'Engagements by platform', '', 'col-5')}</div>`;
      if (!pts.length) return;
      const byC = U.groupBy(pts, (x) => x.post.clientId);
      const cids = Object.keys(byC);
      UI.chart(cv(el, 'cl'), { type: 'bar', data: { labels: cids.map(Calc.clientName), datasets: [{ label: 'Reach', data: cids.map((c) => U.sum(byC[c], (x) => x.t.metrics.reach || 0)) }, { label: 'Impressions', data: cids.map((c) => U.sum(byC[c], (x) => x.t.metrics.impressions || 0)) }] } });
      const byP = U.groupBy(pts, (x) => x.t.platform);
      const pfs = Object.keys(byP);
      UI.chart(cv(el, 'pf'), { type: 'doughnut', data: { labels: pfs.map((p) => C.PLATFORMS[p].name), datasets: [{ data: pfs.map((p) => U.sum(byP[p], (x) => engagements(x.t.metrics))), backgroundColor: pfs.map((p) => C.PLATFORMS[p].color) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
      const top = pts.slice().sort((a, b) => b.t.metrics.engagementRate - a.t.metrics.engagementRate).slice(0, 10);
      tableCard(el, 'Top posts by engagement rate', ['Post', 'Client', 'Platform', 'Published', 'Reach', 'Impressions', 'Engagements', 'ER %'],
        top.map(({ post, t }) => [post.caption.slice(0, 60), Calc.clientName(post.clientId), C.PLATFORMS[t.platform].name, U.date(t.publishedAt), t.metrics.reach ?? 'n/a', t.metrics.impressions ?? 'n/a', engagements(t.metrics), t.metrics.engagementRate]), 'post-performance.csv');
    },

    leads(el, days) {
      const UI = AOS.UI, C = AOS.C;
      const all = AOS.Scope.leads();
      const leads = all.filter((l) => inRange(l.enquiryDate, days));
      const st = AOS.Calc.leadStats(leads);
      el.innerHTML = `<div class="stats" style="margin-bottom:16px">
        ${UI.stat({ label: 'Enquiries', value: st.total, icon: 'inbox' })}
        ${UI.stat({ label: 'Genuine', value: st.genuine, icon: 'badge-check', tone: 'success' })}
        ${UI.stat({ label: 'Qualified', value: st.qualified, icon: 'target', tone: 'info' })}
        ${UI.stat({ label: 'Converted', value: st.converted, icon: 'trophy', tone: 'warning', foot: st.rate + '% conversion' })}
        ${UI.stat({ label: 'Converted value', value: U.money(st.value, { compact: true }), icon: 'indian-rupee', tone: 'pink' })}
      </div><div class="grid grid-12">${box('mo', 'Enquiries vs conversions', 'Per month', 'col-6')}${box('src', 'By source', '', 'col-3')}${box('rate', 'Conversion by source', '%', 'col-3')}</div>`;
      const months = monthsFor(days);
      const a = perMonth(all, (l) => l.enquiryDate, months), b = perMonth(all.filter((l) => l.status === 'Converted'), (l) => l.enquiryDate, months);
      UI.chart(cv(el, 'mo'), { type: 'line', data: { labels: a.labels, datasets: [{ label: 'Enquiries', data: a.data }, { label: 'Converted', data: b.data, fill: false }] } });
      const by = U.groupBy(leads, (l) => l.source);
      const srcs = C.LEAD_SOURCES.filter((s) => by[s]);
      UI.chart(cv(el, 'src'), { type: 'doughnut', data: { labels: srcs, datasets: [{ data: srcs.map((s) => by[s].length) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
      UI.chart(cv(el, 'rate'), { type: 'bar', data: { labels: srcs, datasets: [{ label: 'Conversion %', data: srcs.map((s) => Math.round((by[s].filter((l) => l.status === 'Converted').length / by[s].length) * 100)) }] }, options: { plugins: { legend: { display: false } }, scales: { y: { max: 100 } } } });
      tableCard(el, 'Leads in range', ['Lead ID', 'Name', 'Client', 'Source', 'Campaign', 'Enquiry', 'Status', 'Expected ₹', 'Converted ₹'],
        leads.map((l) => [l.id, l.name, AOS.Calc.clientName(l.clientId), l.source, l.campaign, U.date(l.enquiryDate), l.status, l.expectedRevenue, l.conversionValue]), 'leads.csv');
    },

    /* ---------- platform (super admin) ---------- */
    platform(el, days) {
      const UI = AOS.UI;
      const ags = S().all('agencies'), plans = S().all('plans'), pays = S().all('platformPayments');
      const paid = pays.filter((p) => p.status === 'Paid');
      const planOf = (id) => plans.find((p) => p.id === id) || { name: '—', priceMonthly: 0, priceYearly: 0 };
      const mrr = U.sum(ags.filter((a) => a.status === 'Active'), (a) => a.billingCycle === 'Yearly' ? planOf(a.planId).priceYearly / 12 : planOf(a.planId).priceMonthly);
      el.innerHTML = `<div class="stats" style="margin-bottom:16px">
        ${UI.stat({ label: 'Revenue in range', value: U.money(U.sum(paid.filter((p) => inRange(p.date, days)), (p) => p.amount), { compact: true }), icon: 'indian-rupee', tone: 'success' })}
        ${UI.stat({ label: 'Platform MRR', value: U.money(Math.round(mrr), { compact: true }), icon: 'repeat', tone: 'purple', tip: 'Active agencies only; yearly plans divided by 12.' })}
        ${UI.stat({ label: 'Agencies', value: ags.length, icon: 'building-2' })}
        ${UI.stat({ label: 'New sign-ups in range', value: ags.filter((a) => inRange(a.joinedAt, days)).length, icon: 'user-plus', tone: 'info' })}
        ${UI.stat({ label: 'Failed payments', value: pays.filter((p) => p.status === 'Failed').length, icon: 'circle-x', tone: 'danger' })}
      </div><div class="grid grid-12">${box('rev', 'Platform revenue', 'Paid invoices per month', 'col-6')}${box('st', 'Agencies by status', '', 'col-3')}${box('pl', 'Agencies by plan', '', 'col-3')}</div>`;
      const m = perMonth(paid, (p) => p.date, Math.max(6, monthsFor(days)), (p) => p.amount);
      UI.chart(cv(el, 'rev'), { type: 'bar', data: { labels: m.labels, datasets: [{ label: 'Revenue', data: m.data }] }, options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: (v) => U.money(v, { compact: true }) } } } } });
      const bySt = U.countBy(ags, (a) => a.status), byPl = U.countBy(ags, (a) => planOf(a.planId).name);
      UI.chart(cv(el, 'st'), { type: 'doughnut', data: { labels: Object.keys(bySt), datasets: [{ data: Object.values(bySt) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
      UI.chart(cv(el, 'pl'), { type: 'bar', data: { labels: Object.keys(byPl), datasets: [{ label: 'Agencies', data: Object.values(byPl) }] }, options: { plugins: { legend: { display: false } } } });
      tableCard(el, 'Agencies', ['Agency', 'City', 'Plan', 'Billing', 'Status', 'Clients', 'Users', 'Joined', 'Paid to date ₹'],
        ags.map((a) => [a.name, a.city, planOf(a.planId).name, a.billingCycle, a.status, a.clients, a.users, U.date(a.joinedAt), U.sum(paid.filter((p) => p.agencyId === a.id), (p) => p.amount)]), 'agencies.csv');
    },
  };

  /* ================= client monthly report ================= */
  function renderClient(el, clientId) {
    const UI = AOS.UI, Calc = AOS.Calc, C = AOS.C;
    const client = Calc.client(clientId);
    if (!client) { el.innerHTML = UI.empty({ icon: 'search-x', title: 'Client not found' }); return; }
    const months = U.lastMonths(6).reverse();
    let month = months[0];
    const draw = () => {
      UI.destroyCharts(el);
      const label = new Date(month + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      const posts = S().where('posts', (p) => p.clientId === clientId && p.status !== 'Draft');
      const pts = publishedTargets(posts).filter((x) => U.monthKey(x.t.publishedAt) === month);
      const leads = S().where('leads', (l) => l.clientId === clientId && U.monthKey(l.enquiryDate) === month);
      const ls = Calc.leadStats(leads);
      const accts = Calc.accountsFor(clientId);
      const projects = S().where('projects', (p) => p.clientId === clientId && p.status !== 'Cancelled');
      const ms = S().where('milestones', (m) => m.clientVisible && projects.some((p) => p.id === m.projectId));
      const eng = U.sum(pts, (x) => engagements(x.t.metrics));
      const pool = U.sum(pts, (x) => x.t.metrics.reach || x.t.metrics.impressions || 0);
      el.innerHTML = `<div class="row wrap between" style="gap:10px;margin-bottom:14px">
          <div><h2 style="font-size:17px">Monthly marketing report — ${esc(label)}</h2><div class="muted" style="font-size:12.5px">${esc(client.name)} · prepared by ${esc(AOS.Store.db.settings.agencyName || 'your agency')}</div></div>
          <div class="row" style="gap:8px">${UI.demoTag('Demo analytics')}<select class="select input-sm" data-month aria-label="Report month" style="width:auto">${UI.options(months.map((m) => ({ value: m, label: new Date(m + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) })), month)}</select></div></div>
        <div class="stats" style="margin-bottom:16px">
          ${UI.stat({ label: 'Posts published', value: U.uniq(pts.map((x) => x.post.id)).length, icon: 'send', foot: `${pts.length} platform versions` })}
          ${UI.stat({ label: 'Reach', value: U.compact(U.sum(pts, (x) => x.t.metrics.reach || 0)), icon: 'radio-tower', tone: 'info' })}
          ${UI.stat({ label: 'Engagements', value: U.compact(eng), icon: 'heart', tone: 'pink', foot: pool ? `${Math.round((eng / pool) * 1000) / 10}% engagement rate` : '' })}
          ${UI.stat({ label: 'Leads', value: ls.total, icon: 'magnet', tone: 'warning', foot: `${ls.genuine} genuine` })}
          ${UI.stat({ label: 'Converted', value: ls.converted, icon: 'trophy', tone: 'success', foot: ls.value ? U.money(ls.value) + ' won' : '' })}
        </div>
        <div class="grid grid-12">
          ${box('fol', 'Social audience growth', 'Followers — illustrative trend for the last 6 months', 'col-7')}
          ${box('lead', 'Leads this month', 'By source', 'col-5')}
        </div>
        <div class="grid grid-12" style="margin-top:16px">
          <div class="card col-7"><div class="card-h"><h3>Post performance</h3><span class="sub">${pts.length} published versions</span></div><div class="card-b" style="padding:0;margin-top:12px"><div class="table-wrap"><table class="table"><thead><tr><th>Post</th><th>Platform</th><th class="num">Reach</th><th class="num">Engagements</th><th class="num">ER</th></tr></thead><tbody>
            ${pts.length ? pts.sort((a, b) => b.t.metrics.engagementRate - a.t.metrics.engagementRate).map(({ post, t }) => `<tr><td><a href="social/post/${esc(post.id)}" class="truncate" style="display:block;max-width:260px">${esc(post.caption)}</a><span class="muted" style="font-size:12px">${U.date(t.publishedAt)}</span></td><td>${UI.platform(t.platform, 'sm')}</td><td class="num">${t.metrics.reach !== undefined ? U.num(t.metrics.reach) : '<span class="muted" data-tip="Not provided by this platform">n/a</span>'}</td><td class="num">${U.num(engagements(t.metrics))}</td><td class="num">${t.metrics.engagementRate}%</td></tr>`).join('') : `<tr><td colspan="5">${UI.empty({ icon: 'image-off', title: 'No posts published this month', text: 'Pick another month above.' })}</td></tr>`}
          </tbody></table></div></div></div>
          <div class="card col-5"><div class="card-h"><h3>Project performance</h3></div><div class="card-b"><div class="list">
            ${projects.length ? projects.map((p) => { const m = ms.filter((x) => x.projectId === p.id); return `<div class="list-item" style="flex-direction:column;align-items:stretch;gap:6px"><div class="row between"><a href="projects/${esc(p.id)}" class="fw-6">${esc(p.name)}</a>${UI.badge(p.status)}</div>${UI.progress(Calc.progress(p))}<div class="muted" style="font-size:12px">${m.filter((x) => x.status === 'Approved').length} of ${m.length} milestones completed · due ${U.dateShort(p.deadline)}</div></div>`; }).join('') : UI.empty({ icon: 'folder', title: 'No projects' })}
          </div></div></div>
        </div>`;
      const keys = U.lastMonths(6);
      const fl = accts.slice(0, 4);
      UI.chart(cv(el, 'fol'), { type: 'line', data: { labels: keys.map(U.monthLabel), datasets: fl.map((a, i) => ({ label: C.PLATFORMS[a.platform].name + ' · ' + a.handle, data: keys.map((k, j) => Math.round(a.followers * (1 - (5 - j) * (0.025 + U.rand(a.id) * 0.03)))), color: C.PLATFORMS[a.platform].color, fill: false })) }, options: { scales: { y: { beginAtZero: false, ticks: { callback: (v) => U.compact(v) } } } } });
      const by = U.countBy(leads, (l) => l.source);
      if (leads.length) UI.chart(cv(el, 'lead'), { type: 'doughnut', data: { labels: Object.keys(by), datasets: [{ data: Object.values(by) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
      else cv(el, 'lead').parentElement.innerHTML = UI.empty({ icon: 'magnet', title: 'No leads this month' });
    };
    U.on(el, 'change', '[data-month]', (e, s) => { month = s.value; draw(); });
    draw();
  }

  /* ================= route ================= */
  AOS.Router.register('reports', {
    title: 'Reports', roles: ['super', 'admin', 'manager', 'client'],
    render(el) {
      const UI = AOS.UI, Auth = AOS.Auth;
      if (Auth.is('client')) {
        el.innerHTML = UI.pageHeader({ title: 'Monthly Reports', desc: 'Your social growth, post performance, leads and project progress — month by month.', actions: `<button class="btn" data-print>${UI.icon('printer')}Print / save PDF</button>` }) + '<div data-r></div>';
        renderClient(el.querySelector('[data-r]'), Auth.clientId);
        U.on(el, 'click', '[data-print]', () => window.print());
        return;
      }
      let days = 180;
      const tabsByRole = {
        super: [['platform', 'Platform', 'globe']],
        admin: [['clients', 'Client growth', 'users-round'], ['revenue', 'Revenue & collection', 'indian-rupee'], ['employees', 'Employee performance', 'id-card'], ['projects', 'Project completion', 'folder-kanban'], ['marketing', 'Marketing performance', 'trending-up'], ['leads', 'Lead generation', 'magnet']],
        manager: [['projects', 'Projects', 'folder-kanban'], ['employees', 'Team performance', 'id-card'], ['marketing', 'Marketing', 'trending-up'], ['leads', 'Leads', 'magnet']],
      }[Auth.role];
      el.innerHTML = UI.pageHeader({
        title: Auth.is('super') ? 'Platform Reports' : 'Reports & Analytics',
        desc: Auth.is('super') ? 'Revenue, subscriptions and agency growth across Maxagency OS. Agency-private data (clients, conversations) is not included.' : Auth.is('manager') ? 'Delivery, team and marketing performance for the projects you manage.' : 'Agency-wide insight into growth, revenue, delivery, marketing and lead generation.',
        actions: `<select class="select" data-range aria-label="Date range" style="width:auto">${UI.options([{ value: 30, label: 'Last 30 days' }, { value: 90, label: 'Last 90 days' }, { value: 180, label: 'Last 6 months' }, { value: 365, label: 'Last 12 months' }], days)}</select><button class="btn" data-print>${UI.icon('printer')}Print</button>`,
      }) + '<div data-tabs></div>';
      const tabs = UI.tabs(el.querySelector('[data-tabs]'), { key: 'tab', tabs: tabsByRole.map(([id, label, icon]) => ({ id, label, icon, render: (p) => Sections[id](p, days) })) });
      U.on(el, 'change', '[data-range]', (e, s) => { days = Number(s.value); tabs.rerender(); });
      U.on(el, 'click', '[data-print]', () => window.print());
    },
  });

  AOS.Reports = { renderClient, csv, Sections };
})(window.AOS);
