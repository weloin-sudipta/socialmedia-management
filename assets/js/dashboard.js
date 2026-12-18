/* Maxagency OS — role dashboards (route 'home'). One route, five distinct bento layouts. */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, UI = AOS.UI, C = AOS.C, Calc = AOS.Calc, Auth = AOS.Auth, Scope = AOS.Scope, esc = U.esc, R = AOS.Router;

  /* Module CSS. NOTE: Tailwind CDN ships a `.list-item {display:list-item}` utility that beats core .list-item → force flex. */
  if (!document.getElementById('css-dashboard')) {
    const st = document.createElement('style'); st.id = 'css-dashboard';
    st.textContent = `.list > .list-item{display:flex}
      @media (min-width:721px){.stats.dense{grid-template-columns:repeat(auto-fill,minmax(165px,1fr))}}
      .feed-scroll{max-height:520px;overflow-y:auto;margin-right:-8px;padding-right:8px}`;
    document.head.appendChild(st);
  }

  /* ---------------- helpers ---------------- */
  const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
  const firstName = () => (Auth.user.name || '').split(' ')[0];
  const today = () => new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const open = (t) => !['Approved', 'Cancelled'].includes(t.status);
  const card = (cls, title, icon, body, extra = '') => `<div class="card ${cls}"><div class="card-h"><h3>${UI.icon(icon)}${title}</h3>${extra}</div><div class="card-b">${body}</div></div>`;

  /** Feed with graceful fallback if the feed module isn't loaded. */
  function feedInto(el, opts) {
    if (!el) return;
    if (AOS.Feed && AOS.Feed.render) { AOS.Feed.render(el, Object.assign({ limit: 6 }, opts)); return; }
    const list = Scope.activities(opts.feed, opts.clientId).slice().sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, opts.limit || 6);
    el.innerHTML = list.length ? list.map((a) => { const p = Calc.person(a.actorId); return `<div class="feed-item">${UI.avatar(p, 'sm')}<div class="body"><div><b>${esc(p.name)}</b> ${esc(a.text)}</div><div class="meta">${U.ago(a.ts)}</div></div></div>`; }).join('') : UI.empty({ icon: 'activity', title: 'No activity yet' });
  }

  function taskRow(t, actions = '') {
    return `<div class="list-item"><div class="grow"><a href="tasks/${t.id}" class="fw-6 truncate" style="display:block;color:var(--text)">${esc(t.title)}</a>
      <div class="row wrap" style="gap:6px;margin-top:4px;font-size:12px"><span class="muted">${esc(Calc.projectName(t.projectId))} · due ${U.dateShort(t.deadline)}</span>${UI.badge(t.status)}${UI.flags(t)}</div></div>${actions}</div>`;
  }

  function deadlineList(tasks, limit = 6) {
    const up = tasks.filter(open).filter((t) => t.deadline).sort((a, b) => new Date(a.deadline) - new Date(b.deadline)).slice(0, limit);
    if (!up.length) return UI.empty({ icon: 'calendar-check', title: 'No upcoming deadlines', text: 'Nothing due — enjoy the calm.' });
    return `<div class="list">${up.map((t) => {
      const d = U.daysFromToday(t.deadline);
      const tone = d < 0 ? 'danger' : d === 0 ? 'warning' : d <= 2 ? 'info' : 'neutral';
      return `<div class="list-item"><div class="stat" style="padding:0"><span class="ic tone-${tone}" style="width:42px;height:42px;flex-direction:column;line-height:1"><b style="font-size:14px">${new Date(t.deadline).getDate()}</b><span style="font-size:9.5px;text-transform:uppercase">${new Date(t.deadline).toLocaleDateString('en-IN', { month: 'short' })}</span></span></div>
        <div class="grow"><a href="tasks/${t.id}" class="fw-6 truncate" style="display:block;color:var(--text)">${esc(t.title)}</a><div class="muted truncate" style="font-size:12px">${esc(Calc.projectName(t.projectId))}</div></div>
        <div style="text-align:right">${UI.avatarStack(t.assignees, 'xs', 2)}<div style="font-size:11.5px;margin-top:2px" class="${d < 0 ? 'text-danger' : 'muted'} fw-6">${d < 0 ? Math.abs(d) + 'd overdue' : d === 0 ? 'Today' : 'in ' + d + 'd'}</div></div></div>`;
    }).join('')}</div>`;
  }

  function projectProgressList(projects, limit = 6) {
    const list = projects.filter((p) => ['Active', 'Planning', 'On Hold'].includes(p.status)).slice(0, limit);
    if (!list.length) return UI.empty({ icon: 'folder-kanban', title: 'No active projects' });
    return `<div class="list">${list.map((p) => { const pr = Calc.progress(p); return `<div class="list-item"><div class="grow"><div class="row between" style="gap:8px"><a href="projects/${p.id}" class="fw-6 truncate" style="color:var(--text)">${esc(p.name)}</a>${UI.badge(p.status)}</div>
      <div class="muted truncate" style="font-size:12px;margin:2px 0 6px">${esc(Calc.clientName(p.clientId))} · due ${U.dateShort(p.deadline)}</div>${UI.progress(pr, { tone: pr >= 100 ? 'success' : p.status === 'On Hold' ? 'warning' : '' })}</div></div>`; }).join('')}</div>`;
  }

  /** Open-task count per employee (horizontal bar). */
  function workloadChart(canvas, emps) {
    const tasks = S.all('tasks');
    const rows = emps.map((e) => ({ e, open: tasks.filter((t) => open(t) && (t.assignees || []).includes(e.id)), hours: 0 }));
    rows.forEach((r) => { r.hours = U.sum(r.open, (t) => t.estHours || 0); });
    UI.chart(canvas, {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.e.name.split(' ')[0]),
        datasets: [
          { label: 'Open tasks', data: rows.map((r) => r.open.length) },
          { label: 'Overdue', data: rows.map((r) => r.open.filter(Calc.isOverdue).length), color: UI.css('--danger') || '#e5484d' },
        ],
      },
      options: { indexAxis: 'y', scales: { x: { grid: { display: true, color: UI.css('--border') }, ticks: { precision: 0 } }, y: { grid: { display: false } } } },
    });
  }

  /* ---------------- client approvals (shared with other modules if needed) ---------------- */
  function clientReview(postId, approve, note) {
    const post = S.get('posts', postId);
    if (!post) return;
    post.approvals.client = { status: approve ? 'Approved' : 'Changes Requested', ts: new Date().toISOString(), note: note || '' };
    if (approve) {
      if (post.approvals.manager.status === 'Approved') {
        post.status = 'Scheduled';
        post.targets.forEach((t) => { if (['Awaiting Approval', 'Draft'].includes(t.status)) { t.status = 'Scheduled'; t.scheduledAt = t.scheduledAt || post.scheduledAt; } });
      }
    } else {
      post.status = 'Changes Requested';
      post.notes = post.notes || [];
      post.notes.push({ by: Auth.actorId(), text: note, ts: new Date().toISOString() });
    }
    S.log({ type: 'social', text: `${approve ? 'approved' : 'requested changes on'} post "${post.caption.slice(0, 48)}${post.caption.length > 48 ? '…' : ''}"`, clientId: post.clientId, postId: post.id, projectId: post.projectId, link: 'social/post/' + post.id, clientVisible: true }, { noSave: true });
    const proj = Calc.project(post.projectId);
    const notifyEmp = U.uniq([proj && proj.managerId, post.createdBy]).filter(Boolean).map((e) => S.userIdForEmployee(e));
    S.notify(notifyEmp, `${Calc.clientName(post.clientId)} ${approve ? 'approved' : 'requested changes on'} a post`, 'social/post/' + post.id, approve ? 'check-circle-2' : 'message-square-warning');
    UI.toast(approve ? 'Thanks! Post approved — it will publish as scheduled.' : 'Change request sent to your account manager.', approve ? 'success' : 'info');
  }

  /* ================= SUPER ADMIN ================= */
  function superDash(el) {
    const ag = S.all('agencies'), pays = S.all('platformPayments'), req = S.where('subRequests', (r) => r.status === 'Pending');
    const Sup = AOS.Super || { paid: (l) => U.sum(l.filter((p) => p.status === 'Paid'), (p) => p.amount), mrrOf: () => 0, planName: (id) => (S.get('plans', id) || {}).name };
    const revenue = Sup.paid(pays);
    const subs = ag.filter((a) => ['Active', 'Trial'].includes(a.status)).length;
    const attention = ag.filter((a) => a.status !== 'Active' || U.daysFromToday(a.renewalDate) <= 14).sort((a, b) => new Date(a.renewalDate) - new Date(b.renewalDate));
    el.innerHTML = UI.pageHeader({ title: `${greet()}, ${esc(firstName())}`, desc: `Platform health for ${today()}. You see agency accounts and billing — never agency client data.`, actions: `<a class="btn" href="requests">${UI.icon('inbox')}Review requests</a><button class="btn btn-primary" data-new-agency>${UI.icon('plus')}Create agency</button>` })
      + `<div class="stats dense stagger" style="margin-bottom:16px">
        ${UI.stat({ label: 'Registered agencies', value: ag.length, icon: 'building-2', href: 'agencies' })}
        ${UI.stat({ label: 'Active agencies', value: ag.filter((a) => a.status === 'Active').length, icon: 'circle-check', tone: 'success', foot: `${ag.filter((a) => a.status === 'Trial').length} on trial` })}
        ${UI.stat({ label: 'Clients across agencies', value: U.num(U.sum(ag, (a) => a.clients)), icon: 'users-round', tone: 'info', tip: 'Aggregate count reported by each agency. Client details stay private.' })}
        ${UI.stat({ label: 'Subscriptions', value: subs, icon: 'layers', tone: 'purple', href: 'plans', foot: 'Active + trial' })}
        ${UI.stat({ label: 'Platform revenue', value: U.money(revenue, { compact: true }), icon: 'indian-rupee', tone: 'success', href: 'payments', foot: 'MRR ' + U.money(U.sum(ag, Sup.mrrOf)) })}
        ${UI.stat({ label: 'Pending requests', value: req.length, icon: 'inbox', tone: req.length ? 'warning' : 'neutral', href: 'requests' })}
      </div>
      <div class="grid grid-12">
        ${card('col-8', 'Platform revenue', 'line-chart', '<div class="chart-box"><canvas id="rev"></canvas></div>', '<span class="sub">Paid invoices · last 12 months</span>')}
        ${card('col-4', 'Agencies by plan', 'pie-chart', '<div class="chart-box"><canvas id="plans"></canvas></div>')}
        ${card('col-7', 'Pending subscription requests', 'inbox', `<div id="reqs"></div>`, '<a class="btn btn-ghost btn-sm" href="requests">View all</a>')}
        ${card('col-5', 'Needs attention', 'alert-triangle', attention.length ? `<div class="list">${attention.slice(0, 5).map((a) => `<div class="list-item">${UI.avatar({ name: a.name }, 'sm', { square: true })}<div class="grow"><a href="agencies/${a.id}" class="fw-6" style="color:var(--text)">${esc(a.name)}</a><div class="muted" style="font-size:12px">${a.status === 'Inactive' ? 'Inactive since renewal lapsed' : a.status === 'Trial' ? 'Trial ends ' + U.ago(a.renewalDate) : 'Renews ' + U.ago(a.renewalDate)}</div></div>${UI.badge(a.status)}</div>`).join('')}</div>` : UI.empty({ icon: 'party-popper', title: 'All agencies healthy' }))}
      </div>`;
    const months = U.lastMonths(12);
    UI.chart(el.querySelector('#rev'), { type: 'bar', data: { labels: months.map(U.monthLabel), datasets: [{ label: 'Revenue (₹)', data: months.map((m) => Sup.paid(pays.filter((p) => U.monthKey(p.date) === m))) }] }, options: { plugins: { legend: { display: false } } } });
    const plans = S.all('plans');
    UI.chart(el.querySelector('#plans'), { type: 'doughnut', data: { labels: plans.map((p) => p.name), datasets: [{ data: plans.map((p) => ag.filter((a) => a.planId === p.id).length) }] } });
    const drawReqs = () => { el.querySelector('#reqs').innerHTML = req.length && AOS.Super ? `<div class="list">${S.where('subRequests', (r) => r.status === 'Pending').map((r) => AOS.Super.requestRow(r, true)).join('')}</div>` : UI.empty({ icon: 'inbox', title: 'No pending requests' }); };
    drawReqs();
    if (AOS.Super) AOS.Super.bindRequestActions(el);
    U.on(el, 'click', '[data-new-agency]', () => AOS.Super && AOS.Super.openAgencyForm());
  }

  /* ================= AGENCY ADMIN ================= */
  function adminDash(el) {
    const clients = S.all('clients').filter((c) => c.status !== 'Archived');
    const projects = S.all('projects'), tasks = S.all('tasks'), emps = S.where('employees', (e) => e.status !== 'Inactive');
    const posts = S.all('posts'), leads = S.all('leads');
    const fin = Calc.finance();
    const month = U.monthKey(new Date());
    const publishedTargets = posts.flatMap((p) => p.targets.filter((t) => t.status === 'Published'));
    const ls = Calc.leadStats(leads);
    const awaiting = tasks.filter((t) => ['Submitted', 'Under Review'].includes(t.status));
    el.innerHTML = UI.welcome({ title: `${greet()}, ${esc(firstName())}`, date: today(), desc: `Here's what's happening at ${esc(S.db.settings.agencyName)} today — <b>${awaiting.length}</b> task${awaiting.length === 1 ? '' : 's'} waiting for review.`, actions: `<a class="btn" href="reports">${UI.icon('bar-chart-3')}Reports</a><a class="btn btn-primary" href="clients/new">${UI.icon('user-plus')}Add New Client</a>`,
        stats: [{ label: 'Active clients', value: clients.filter((c) => c.status === 'Active').length }, { label: 'Active projects', value: projects.filter((p) => p.status === 'Active').length }, { label: 'Team members', value: emps.length, dot: true }] })
      + `<div class="stats dense stagger" style="margin-bottom:16px">
        ${UI.stat({ label: 'Total clients', value: clients.length, icon: 'users-round', href: 'clients' })}
        ${UI.stat({ label: 'Active clients', value: clients.filter((c) => c.status === 'Active').length, icon: 'user-check', tone: 'success', href: 'clients' })}
        ${UI.stat({ label: 'New this month', value: clients.filter((c) => U.monthKey(c.createdAt) === month).length, icon: 'sparkles', tone: 'pink', foot: 'Clients onboarded' })}
        ${UI.stat({ label: 'Active projects', value: projects.filter((p) => p.status === 'Active').length, icon: 'folder-kanban', tone: 'info', href: 'projects' })}
        ${UI.stat({ label: 'Completed projects', value: projects.filter((p) => p.status === 'Completed').length, icon: 'folder-check', tone: 'success', href: 'projects' })}
        ${UI.stat({ label: 'Pending tasks', value: tasks.filter(open).length, icon: 'list-todo', tone: 'warning', href: 'tasks', foot: `${awaiting.length} awaiting review` })}
        ${UI.stat({ label: 'Overdue tasks', value: tasks.filter(Calc.isOverdue).length, icon: 'alarm-clock-off', tone: 'danger', href: 'tasks?flag=overdue' })}
        ${UI.stat({ label: 'Employees', value: emps.length, icon: 'id-card', tone: 'purple', href: 'employees' })}
        ${UI.stat({ label: 'Posts published', value: posts.filter((p) => ['Published', 'Partially Published'].includes(Calc.postStatus(p)) || p.targets.some((t) => t.status === 'Published')).length, icon: 'send', tone: 'info', href: 'social/published', foot: `${publishedTargets.length} platform versions` })}
        ${UI.stat({ label: 'Genuine leads', value: ls.genuine, icon: 'magnet', tone: 'pink', href: 'leads', foot: `${ls.converted} converted` })}
        ${UI.stat({ label: 'Subscription revenue', value: U.money(fin.collected, { compact: true }), icon: 'indian-rupee', tone: 'success', href: 'subscriptions', foot: 'MRR ' + U.money(fin.mrr, { compact: true }), tip: 'Verified payments collected. MRR = normalised monthly value of active contracts.' })}
        ${UI.stat({ label: 'Outstanding payments', value: U.money(fin.outstanding, { compact: true }), icon: 'wallet', tone: 'warning', href: 'subscriptions', foot: U.money(fin.pending, { compact: true }) + ' awaiting verification' })}
      </div>
      <div class="grid grid-12">
        ${card('col-8', 'Project progress', 'folder-kanban', projectProgressList(projects), '<span class="sub">Weighted by approved tasks & milestones</span>')}
        ${card('col-4', 'Recent activity', 'activity', '<div id="feed" class="feed-scroll"></div>', '<a class="btn btn-ghost btn-sm" href="activity">Open hub</a>')}
        ${card('col-6', 'Employee workload', 'bar-chart-horizontal', '<div class="chart-box"><canvas id="wl"></canvas></div>', '<span class="sub">Open & overdue tasks per person</span>')}
        ${card('col-6', 'Upcoming deadlines', 'calendar-clock', deadlineList(tasks), '<a class="btn btn-ghost btn-sm" href="tasks">All tasks</a>')}
        ${card('col-7', 'Revenue collection', 'line-chart', '<div class="chart-box sm"><canvas id="col"></canvas></div>', '<span class="sub">Verified client payments · 6 months</span>')}
        ${card('col-5', 'Leads by source', 'pie-chart', `<div class="chart-box sm"><canvas id="lsrc"></canvas></div><div style="margin-top:8px">${UI.demoTag('Sample leads')}</div>`)}
      </div>`;
    feedInto(el.querySelector('#feed'), { feed: 'company', limit: 6 });
    workloadChart(el.querySelector('#wl'), emps.filter((e) => e.role !== 'admin'));
    const months = U.lastMonths(6);
    const pays = S.where('payments', (p) => p.status === 'Verified');
    UI.chart(el.querySelector('#col'), { type: 'bar', data: { labels: months.map(U.monthLabel), datasets: [{ label: 'Collected (₹)', data: months.map((m) => U.sum(pays.filter((p) => U.monthKey(p.date) === m), (p) => p.amount)) }] }, options: { plugins: { legend: { display: false } } } });
    const bySrc = U.countBy(leads, (l) => l.source);
    UI.chart(el.querySelector('#lsrc'), { type: 'doughnut', data: { labels: Object.keys(bySrc), datasets: [{ data: Object.values(bySrc) }] } });
  }

  /* ================= PROJECT MANAGER ================= */
  function managerDash(el) {
    const projects = Scope.projects(), tasks = Scope.tasks();
    const review = tasks.filter((t) => ['Submitted', 'Under Review'].includes(t.status));
    const team = Scope.employees().filter((e) => e.id !== Auth.empId);
    const postsAwait = Scope.posts().filter((p) => p.status === 'Awaiting Approval' && p.approvals.manager.status === 'Pending');
    const risky = tasks.filter((t) => open(t) && Calc.taskFlags(t).some((f) => ['overdue', 'due-today', 'due-soon'].includes(f)));
    el.innerHTML = UI.welcome({ title: `${greet()}, ${esc(firstName())}`, date: today(), desc: `<b>${review.length}</b> item${review.length === 1 ? '' : 's'} waiting for your review and <b>${risky.length}</b> task${risky.length === 1 ? '' : 's'} at risk.`, actions: `<button class="btn" data-new-project>${UI.icon('folder-plus')}New project</button><button class="btn btn-primary" data-new-task>${UI.icon('plus')}Create task</button>`,
        stats: [{ label: 'My projects', value: projects.length }, { label: 'Awaiting review', value: review.length }, { label: 'Team members', value: team.length, dot: true }] })
      + `<div class="stats dense stagger" style="margin-bottom:16px">
        ${UI.stat({ label: 'My projects', value: projects.filter((p) => p.status === 'Active').length, icon: 'folder-kanban', href: 'projects', foot: `${projects.length} total` })}
        ${UI.stat({ label: 'Awaiting my review', value: review.length, icon: 'user-check', tone: 'purple', href: 'tasks' })}
        ${UI.stat({ label: 'Overdue', value: tasks.filter(Calc.isOverdue).length, icon: 'alarm-clock-off', tone: 'danger', href: 'tasks?flag=overdue' })}
        ${UI.stat({ label: 'Due in 2 days', value: risky.filter((t) => !Calc.isOverdue(t)).length, icon: 'clock', tone: 'warning' })}
        ${UI.stat({ label: 'Posts to approve', value: postsAwait.length, icon: 'image', tone: 'pink', href: 'social' })}
        ${UI.stat({ label: 'Team members', value: team.length, icon: 'users', tone: 'info', href: 'employees' })}
      </div>
      <div class="grid grid-12">
        ${card('col-7', 'Tasks awaiting review', 'user-check', '<div id="review"></div>', '<a class="btn btn-ghost btn-sm" href="tasks">Open tasks</a>')}
        ${card('col-5', 'My projects', 'folder-kanban', projectProgressList(projects, 5))}
        ${card('col-6', 'Team workload', 'bar-chart-horizontal', '<div class="chart-box"><canvas id="wl"></canvas></div>')}
        ${card('col-6', 'At risk — overdue & due soon', 'alarm-clock', risky.length ? `<div class="list">${risky.slice(0, 6).map((t) => taskRow(t)).join('')}</div>` : UI.empty({ icon: 'shield-check', title: 'Nothing at risk', text: 'All tasks are on track.' }))}
        ${card('col-6', 'Posts awaiting approval', 'image', postsAwait.length ? `<div class="list">${postsAwait.map((p) => `<div class="list-item">${p.media[0] ? `<img src="${esc(p.media[0].url)}" alt="" style="width:44px;height:44px;border-radius:9px;object-fit:cover">` : `<span class="avatar avatar-md sq" style="background:var(--surface-3);color:var(--muted)">${UI.icon('type')}</span>`}<div class="grow"><a class="fw-6 truncate" style="display:block;color:var(--text)" href="social/post/${p.id}">${esc(p.caption)}</a><div class="row" style="gap:4px;margin-top:3px">${p.targets.map((t) => UI.platform(t.platform, 'sm')).join('')}<span class="muted" style="font-size:12px;margin-left:4px">${esc(Calc.clientName(p.clientId))} · by ${esc(Calc.empName(p.createdBy))}</span></div></div><a class="btn btn-sm" href="social/post/${p.id}">Review</a></div>`).join('')}</div>` : UI.empty({ icon: 'image', title: 'No posts waiting', text: 'Posts submitted by your team appear here.' }))}
        ${card('col-6', 'Team feed', 'activity', '<div id="feed" class="feed-scroll"></div>', '<a class="btn btn-ghost btn-sm" href="activity">Open hub</a>')}
      </div>`;
    const drawReview = () => {
      const list = Scope.tasks().filter((t) => ['Submitted', 'Under Review'].includes(t.status));
      el.querySelector('#review').innerHTML = list.length ? `<div class="list">${list.map((t) => taskRow(t, `<div class="btn-group"><button class="btn btn-sm btn-success" data-approve="${t.id}">${UI.icon('check')}Approve</button><button class="btn btn-sm" data-rework="${t.id}">${UI.icon('rotate-ccw')}Rework</button></div>`)).join('')}</div>`
        : UI.empty({ icon: 'check-check', title: 'Review queue is empty', text: 'Submitted work from your team will appear here.' });
    };
    drawReview();
    U.on(el, 'click', '[data-approve]', async (e, b) => {
      if (AOS.Tasks && AOS.Tasks.approve) { await AOS.Tasks.approve(b.dataset.approve); R.reload(); } else R.go('tasks/' + b.dataset.approve);
    });
    U.on(el, 'click', '[data-rework]', (e, b) => R.go('tasks/' + b.dataset.rework));
    U.on(el, 'click', '[data-new-task]', () => AOS.Tasks && AOS.Tasks.openForm ? AOS.Tasks.openForm({}) : R.go('tasks'));
    U.on(el, 'click', '[data-new-project]', () => AOS.Projects && AOS.Projects.openForm ? AOS.Projects.openForm({}) : R.go('projects'));
    workloadChart(el.querySelector('#wl'), team);
    feedInto(el.querySelector('#feed'), { feed: 'employee', limit: 6 });
  }

  /* ================= EMPLOYEE ================= */
  function employeeDash(el) {
    const tasks = Scope.tasks();
    const mine = tasks.filter(open);
    const todays = mine.filter((t) => U.isToday(t.deadline) || (t.status === 'In Progress'));
    const perf = Calc.employeePerf(Auth.empId);
    const loggedToday = S.all('worklogs').some((w) => w.employeeId === Auth.empId && U.isToday(w.date));
    el.innerHTML = UI.welcome({ title: `${greet()}, ${esc(firstName())} 👋`, date: today(), desc: `You have <b>${mine.length}</b> open task${mine.length === 1 ? '' : 's'}${todays.length ? `, ${todays.length} of them for today` : ''}.`, actions: `<button class="btn" data-log>${UI.icon('notebook-pen')}Daily work log</button><a class="btn btn-primary" href="social/compose">${UI.icon('plus')}Create post</a>`,
        stats: [{ label: 'Open tasks', value: mine.length }, { label: 'For today', value: todays.length }, { label: 'Performance', value: perf.score, dot: true }] })
      + (loggedToday ? '' : `<div style="margin-bottom:16px">${UI.callout(`You haven't posted today's work report yet. <button class="btn btn-xs btn-soft" data-log style="margin-left:6px">Add it now</button>`, 'warning', 'notebook-pen')}</div>`)
      + `<div class="stats dense stagger" style="margin-bottom:16px">
        ${UI.stat({ label: 'My open tasks', value: mine.length, icon: 'list-checks', href: 'tasks' })}
        ${UI.stat({ label: "Today's focus", value: todays.length, icon: 'target', tone: 'info' })}
        ${UI.stat({ label: 'Upcoming (7 days)', value: mine.filter((t) => { const d = U.daysFromToday(t.deadline); return d >= 0 && d <= 7; }).length, icon: 'calendar-clock', tone: 'purple' })}
        ${UI.stat({ label: 'Overdue', value: tasks.filter(Calc.isOverdue).length, icon: 'alarm-clock-off', tone: 'danger' })}
        ${UI.stat({ label: 'Submitted', value: tasks.filter((t) => ['Submitted', 'Under Review'].includes(t.status)).length, icon: 'send', tone: 'warning', foot: 'Awaiting approval' })}
        ${UI.stat({ label: 'Approved', value: tasks.filter((t) => t.status === 'Approved').length, icon: 'badge-check', tone: 'success' })}
      </div>
      <div class="grid grid-12">
        ${card('col-8', 'My tasks', 'list-checks', '<div id="tasks"></div>', '<a class="btn btn-ghost btn-sm" href="tasks">View all</a>')}
        <div class="card col-4"><div class="card-h"><h3>${UI.icon('gauge')}My performance</h3>${UI.tip('Blends on-time delivery, quality (low rework), daily reporting and throughput — never task count alone.')}</div><div class="card-b">
          <div class="row" style="gap:16px;margin-bottom:14px"><div style="position:relative;width:92px;height:92px"><canvas id="score"></canvas><div style="position:absolute;inset:0;display:grid;place-items:center;font-weight:750;font-size:22px">${perf.score}</div></div>
          <div class="muted" style="font-size:12.5px">Overall score<br><b style="color:var(--text);font-size:14px">${perf.score >= 80 ? 'Excellent' : perf.score >= 60 ? 'Good' : 'Building up'}</b></div></div>
          <dl class="kv" style="grid-template-columns:1fr auto;gap:8px">
            <dt>On-time completion</dt><dd>${perf.onTimeRate}%</dd><dt>Rework rate</dt><dd>${perf.reworkRate}%</dd>
            <dt>Reporting consistency</dt><dd>${perf.consistency}%</dd><dt>Avg. completion</dt><dd>${perf.avgDays} days</dd><dt>Projects contributed</dt><dd>${perf.projects}</dd>
          </dl></div></div>
        ${card('col-6', 'Upcoming deadlines', 'calendar-clock', deadlineList(tasks, 5))}
        ${card('col-6', 'My activity', 'activity', '<div id="feed" class="feed-scroll"></div>', '<a class="btn btn-ghost btn-sm" href="activity">Open hub</a>')}
      </div>`;
    const drawTasks = () => {
      const list = Scope.tasks().filter(open).sort((a, b) => new Date(a.deadline) - new Date(b.deadline)).slice(0, 7);
      el.querySelector('#tasks').innerHTML = list.length ? `<div class="list">${list.map((t) => taskRow(t, ['Assigned', 'In Progress', 'Rework', 'Created'].includes(t.status) ? `<button class="btn btn-sm btn-soft" data-submit="${t.id}">${UI.icon('upload')}Submit work</button>` : '')).join('')}</div>`
        : UI.empty({ icon: 'coffee', title: 'No open tasks', text: 'New assignments from your manager will appear here.' });
    };
    drawTasks();
    U.on(el, 'click', '[data-submit]', (e, b) => AOS.Tasks && AOS.Tasks.openSubmit ? AOS.Tasks.openSubmit(b.dataset.submit) : R.go('tasks/' + b.dataset.submit));
    U.on(el, 'click', '[data-log]', () => AOS.Employees && AOS.Employees.openWorklog ? AOS.Employees.openWorklog() : R.go('worklogs'));
    UI.chart(el.querySelector('#score'), { type: 'doughnut', data: { labels: ['Score', ''], datasets: [{ data: [perf.score, 100 - perf.score], backgroundColor: [UI.css('--primary'), UI.css('--surface-3')] }] }, options: { cutout: '78%', plugins: { legend: { display: false }, tooltip: { enabled: false } } } });
    feedInto(el.querySelector('#feed'), { feed: 'mine', limit: 6 });
  }

  /* ================= CLIENT PORTAL ================= */
  function clientDash(el) {
    const client = Calc.client(Auth.clientId);
    if (!client) { el.innerHTML = UI.empty({ icon: 'briefcase-business', title: 'Client account not found' }); return; }
    const am = Calc.emp(client.accountManagerId);
    const leads = Scope.leads(), ls = Calc.leadStats(leads);
    const posts = Scope.posts();
    const targets = posts.flatMap((p) => p.targets.filter((t) => t.status === 'Published' && t.metrics));
    const tot = (k) => U.sum(targets, (t) => t.metrics[k] || 0);
    const projects = Scope.projects();
    const ms = Scope.milestones();
    const bugs = Scope.bugs().filter((b) => !['Fixed', 'Closed', 'Released', 'Declined'].includes(b.status));
    const toSign = AOS.Contracts ? Scope.contracts().filter(AOS.Contracts.awaiting) : [];
    const sw = projects.filter((p) => Calc.isSoftware(p) && Calc.releases(p.id).length);
    const approvals = () => Scope.posts().filter((p) => p.requireClientApproval && p.approvals.client.status === 'Pending' && p.status !== 'Draft');
    el.innerHTML = `<div class="hero anim-in" style="margin-bottom:16px"><div class="row between wrap" style="gap:16px;position:relative;z-index:1">
        <div><h2>${greet()}, ${esc(firstName())}</h2><p>Here's how ${esc(client.name)} is growing with ${esc(S.db.settings.agencyName)}.</p></div>
        ${am ? `<div class="row" style="gap:12px;background:rgba(255,255,255,.14);padding:10px 12px;border-radius:14px">${UI.avatar(am, 'md')}<div style="font-size:12.5px"><div style="opacity:.8">Your account manager</div><b style="font-size:14px">${esc(am.name)}</b><div style="opacity:.85">${esc(am.phone)} · ${esc(am.email)}</div></div><a class="btn btn-sm" href="messages" style="color:var(--text)">${UI.icon('message-circle')}Message</a></div>` : ''}
      </div></div>
      ${toSign.length ? `<div style="margin-bottom:16px">${UI.callout(`<b>${toSign.length} contract${toSign.length > 1 ? 's' : ''} waiting for your signature</b> — ${toSign.map((c) => `<a href="contracts/${c.id}">${esc(c.title)}</a>`).join(', ')}.`, 'warning', 'pen-line')}</div>` : ''}
      <div class="row between wrap" style="margin-bottom:10px"><div class="section-title" style="margin:0">${UI.icon('trending-up')}Business growth</div>${UI.demoTag('Sample metrics')}</div>
      <div class="stats dense stagger" style="margin-bottom:16px">
        ${UI.stat({ label: 'Total enquiries', value: ls.total, icon: 'inbox', href: 'leads' })}
        ${UI.stat({ label: 'Genuine leads', value: ls.genuine, icon: 'shield-check', tone: 'success', href: 'leads', tip: 'Verified by our team as real enquiries (spam & duplicates removed).' })}
        ${UI.stat({ label: 'Qualified leads', value: ls.qualified, icon: 'filter', tone: 'info', href: 'leads' })}
        ${UI.stat({ label: 'Converted', value: ls.converted, icon: 'badge-indian-rupee', tone: 'pink', foot: U.money(ls.value) + ' won' })}
        ${UI.stat({ label: 'Reach', value: U.compact(tot('reach')), icon: 'eye', tone: 'purple', href: 'social', foot: 'Across published posts' })}
        ${UI.stat({ label: 'Engagements', value: U.compact(tot('likes') + tot('comments') + tot('shares') + tot('saves')), icon: 'heart', tone: 'danger', href: 'social', foot: `${targets.length} published post versions` })}
      </div>
      <div class="grid grid-12">
        ${card('col-8', 'Social performance', 'line-chart', '<div class="chart-box"><canvas id="soc"></canvas></div>', UI.demoTag())}
        ${card('col-4', 'Waiting for your approval', 'stamp', '<div id="appr"></div>')}
        ${card('col-7', 'Active projects', 'folder-kanban', projects.length ? `<div class="list">${projects.map((p) => { const pm = ms.filter((m) => m.projectId === p.id); const next = pm.filter((m) => m.status !== 'Approved').sort((a, b) => new Date(a.due) - new Date(b.due))[0]; return `<div class="list-item"><div class="grow"><div class="row between"><a href="projects/${p.id}" class="fw-6" style="color:var(--text)">${esc(p.name)}</a>${UI.badge(p.status)}</div><div class="muted" style="font-size:12px;margin:2px 0 6px">${pm.filter((m) => m.status === 'Approved').length}/${pm.length} milestones${next ? ` · Next: ${esc(next.title)} (${U.dateShort(next.due)})` : ''}</div>${UI.progress(Calc.progress(p))}</div></div>`; }).join('')}</div>` : UI.empty({ icon: 'folder-kanban', title: 'No active projects' }))}
        <div class="col-5 stack">
          ${sw.length ? `<div class="card"><div class="card-h"><h3>${UI.icon('rocket')}Latest releases</h3></div><div class="card-b"><div class="list">${sw.map((p) => { const r = Calc.releases(p.id)[0]; return `<div class="list-item"><div class="grow" style="min-width:0"><a class="fw-6 truncate" href="projects/${p.id}?tab=releases" style="color:var(--text);display:block">${esc(p.name)}</a><div class="muted" style="font-size:12px">${esc(r.version)}${p.delivery === 'app' ? ' · ' + esc(r.platform) : ''} · ${U.date(r.date)}</div></div>${p.delivery === 'app' ? AOS.Projects.releaseLink(p, r) : p.liveUrl ? `<a class="btn btn-sm" href="${esc(p.liveUrl)}" target="_blank" rel="noopener" data-external>${UI.icon('external-link')}Open site</a>` : ''}</div>`; }).join('')}</div></div></div>` : ''}
          <div class="card"><div class="card-h"><h3>${UI.icon('ticket')}Your open tickets</h3><a class="btn btn-ghost btn-sm" href="tickets">All tickets</a></div><div class="card-b">${bugs.length ? `<div class="list">${bugs.slice(0, 4).map((b) => `<a class="list-item" href="projects/${b.projectId}?tab=tickets" style="color:inherit">${UI.icon(Calc.isFeature(b) ? 'lightbulb' : 'bug')}<div class="grow" style="min-width:0"><div class="fw-6 truncate">${esc(b.title)}</div><div class="muted" style="font-size:12px">${esc(Calc.projectName(b.projectId))}</div></div>${UI.badge(b.status)}</a>`).join('')}</div>` : UI.empty({ icon: 'ticket', title: 'No open tickets' })}</div></div>
          <div class="card"><div class="card-h"><h3>${UI.icon('activity')}Latest updates</h3><a class="btn btn-ghost btn-sm" href="activity">All updates</a></div><div class="card-b feed-scroll" id="feed"></div></div>
        </div>
        <div class="card col-12"><div class="card-b row between wrap" style="gap:12px"><div class="row" style="gap:12px">${UI.icon('file-bar-chart', 'ico-lg')}<div><b>Your monthly marketing report is ready</b><div class="muted" style="font-size:12.5px">Social growth, post performance, leads and project progress.</div></div></div><a class="btn btn-primary" href="reports">${UI.icon('arrow-right')}View report</a></div></div>
      </div>`;
    // social chart: reach + engagement per published post date (last 30 days)
    const pub = targets.slice().sort((a, b) => new Date(a.publishedAt) - new Date(b.publishedAt));
    const byDay = U.groupBy(pub, (t) => U.dateShort(t.publishedAt));
    const labels = Object.keys(byDay);
    UI.chart(el.querySelector('#soc'), {
      type: 'line',
      data: { labels, datasets: [
        { label: 'Reach / impressions', data: labels.map((d) => U.sum(byDay[d], (t) => t.metrics.reach || t.metrics.impressions || 0)) },
        { label: 'Engagements', data: labels.map((d) => U.sum(byDay[d], (t) => (t.metrics.likes || 0) + (t.metrics.comments || 0) + (t.metrics.shares || 0) + (t.metrics.saves || 0))), fill: false },
      ] },
    });
    const drawAppr = () => {
      const list = approvals();
      el.querySelector('#appr').innerHTML = list.length ? `<div class="list">${list.map((p) => `<div class="list-item" style="align-items:flex-start">${p.media[0] ? `<img src="${esc(p.media[0].url)}" alt="" style="width:52px;height:52px;border-radius:10px;object-fit:cover">` : ''}<div class="grow"><a href="social/post/${p.id}" class="fw-6" style="color:var(--text);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.caption)}</a>
        <div class="row" style="gap:4px;margin:4px 0 8px">${p.targets.map((t) => UI.platform(t.platform, 'sm')).join('')}<span class="muted" style="font-size:12px;margin-left:4px">${p.scheduledAt ? 'Goes live ' + U.dateTime(p.scheduledAt) : ''}</span></div>
        <div class="btn-group"><button class="btn btn-xs btn-success" data-ok="${p.id}">${UI.icon('check')}Approve</button><button class="btn btn-xs" data-chg="${p.id}">${UI.icon('pencil')}Request changes</button></div></div></div>`).join('')}</div>`
        : UI.empty({ icon: 'check-check', title: 'Nothing to approve', text: 'New posts needing your sign-off will appear here.' });
    };
    drawAppr();
    U.on(el, 'click', '[data-ok]', (e, b) => { clientReview(b.dataset.ok, true); drawAppr(); });
    U.on(el, 'click', '[data-chg]', async (e, b) => {
      const note = await UI.prompt({ title: 'Request changes', label: 'What should we change?', placeholder: 'e.g. Please use the new logo and mention our Bandra outlet.', multiline: true, confirm: 'Send request' });
      if (note) { clientReview(b.dataset.chg, false, note); drawAppr(); }
    });
    feedInto(el.querySelector('#feed'), { feed: 'client', limit: 4 });
  }

  R.register('home', {
    title: 'Dashboard',
    render(el) {
      ({ super: superDash, admin: adminDash, manager: managerDash, employee: employeeDash, client: clientDash })[Auth.role](el);
    },
  });

  AOS.Dashboard = { clientReview };
})(window.AOS);
