/* Maxagency OS — Employees, performance, teams and daily work logs. */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, C = AOS.C, Calc = AOS.Calc, UI = AOS.UI, Auth = AOS.Auth, Scope = AOS.Scope, esc = U.esc;

  const PERF_TIP = 'Score = 35% on-time completion + 25% quality (100 − rework rate) + 20% daily reporting consistency + 20% throughput (approved tasks, capped). Never based on task count alone.';
  const empProjects = (id) => S.where('projects', (p) => p.team.includes(id) || p.managerId === id);
  const openTasks = (id) => S.where('tasks', (t) => (t.assignees || []).includes(id) && !['Approved', 'Cancelled'].includes(t.status)).length;
  const scoreTone = (s) => s >= 75 ? 'success' : s >= 55 ? 'warning' : 'danger';

  /* ---------------- performance card ---------------- */
  function perfCard(empId) {
    const m = Calc.employeePerf(empId);
    const row = (label, val, pct, tip) => `<div><div class="row between" style="font-size:12.5px;margin-bottom:4px"><span class="text-2">${label}${tip ? ' ' + UI.tip(tip) : ''}</span><b>${val}</b></div>${pct === null ? '' : UI.progress(pct, { label: false, tone: pct >= 75 ? 'success' : pct >= 50 ? 'warning' : 'danger' })}</div>`;
    return `<div class="card card-pad"><div class="row between" style="margin-bottom:14px"><div class="section-title" style="margin:0">${UI.icon('gauge')}Performance ${UI.tip(PERF_TIP)}</div>${UI.demoTag('Illustrative')}</div>
      <div class="row" style="gap:14px;margin-bottom:16px"><div class="stat" style="padding:0"><div class="val text-${scoreTone(m.score)}" style="font-size:32px">${m.score}<span class="muted" style="font-size:14px">/100</span></div><div class="foot">Composite score</div></div>
        <div class="grow stats" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
          <div class="metric"><div class="k">Tasks completed</div><div class="v">${m.completed}</div></div>
          <div class="metric"><div class="k">Projects contributed</div><div class="v">${m.projects}</div></div></div></div>
      <div class="stack" style="gap:12px">
        ${row('On-time completion', m.onTimeRate + '%', m.onTimeRate)}
        ${row('Quality (no rework)', m.quality + '%', m.quality, 'Share of reviewed tasks accepted without corrections.')}
        ${row('Rework rate', m.reworkRate + '%', null)}
        ${row('Daily reporting (last 14 days)', m.consistency + '%', m.consistency, 'Days with a work log out of the last 10 working days.')}
        ${row('Avg. completion time', m.avgDays + ' days', null)}
        ${row('Estimate accuracy', m.efficiency ? m.efficiency + '%' : '—', null, 'Estimated ÷ actual hours on approved tasks. 100% = spot on.')}
      </div></div>`;
  }

  /* ---------------- employee form ---------------- */
  function openForm(emp) {
    if (!Auth.can('employee.manage')) return;
    const e = emp || {};
    const mgrs = S.where('employees', (x) => ['manager', 'admin'].includes(x.role) && x.id !== e.id);
    const roles = e.role === 'admin' ? ['admin'] : ['employee', 'manager'];
    let photo = e.photo || null;
    UI.modal({
      title: emp ? 'Edit employee' : 'Add employee', size: 'lg', desc: emp ? esc(e.id) : 'A login is created automatically with the temporary password <b>123456</b>.',
      body: `<form class="form-grid" id="emf" novalidate>
        <div class="span-2 row" style="gap:14px"><span data-photo>${UI.avatar({ name: e.name || 'New', photo }, 'xl')}</span><div class="field"><label class="label" for="em-photo">Profile photo</label><input class="input" id="em-photo" type="file" accept="image/*" data-photo-in><span class="help">JPG or PNG. Resized automatically.</span></div></div>
        ${UI.field('Full name', `<input class="input" name="name" required value="${esc(e.name || '')}" placeholder="e.g. Kavya Menon">`, { required: true })}
        ${UI.field('Designation', `<input class="input" name="designation" required value="${esc(e.designation || '')}" placeholder="e.g. Video Editor">`, { required: true })}
        ${UI.field('Department', `<select class="select" name="department">${UI.options(C.DEPARTMENTS, e.department || 'Marketing')}</select>`)}
        ${UI.field('Role', `<select class="select" name="role">${UI.options(roles.map((r) => ({ value: r, label: Auth.ROLE_META[r].label })), e.role || 'employee')}</select>`, { tip: 'Project Managers can create projects and approve tasks.' })}
        ${UI.field('Email', `<input class="input" type="email" name="email" required value="${esc(e.email || '')}" placeholder="name@pixelnest.in">`, { required: true, help: 'Used to sign in.' })}
        ${UI.field('Phone', `<input class="input" type="tel" name="phone" pattern="^\\+?[0-9 ]{10,15}$" value="${esc(e.phone || '+91 ')}" placeholder="+91 98xxx xxxxx">`, { help: 'Format: +91 98765 43210' })}
        ${UI.field('Joining date', `<input class="input" type="date" name="joinDate" required value="${U.ymd(e.joinDate) || U.ymd(new Date())}">`, { required: true })}
        ${UI.field('Status', `<select class="select" name="status">${UI.options(['Active', 'On Leave', 'Inactive'], e.status || 'Active')}</select>`)}
        ${e.role === 'admin' ? '' : UI.field('Reports to', `<select class="select" name="managerId">${UI.options(mgrs.map((m) => ({ value: m.id, label: m.name + ' — ' + m.designation })), e.managerId || '', 'No manager')}</select>`)}
        ${UI.field('Skills', `<input class="input" name="skills" value="${esc((e.skills || []).join(', '))}" placeholder="Figma, Reels, SEO">`, { help: 'Separate with commas.' })}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('check')}${emp ? 'Save changes' : 'Add employee'}</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#emf');
        root.querySelector('[data-photo-in]').addEventListener('change', async (ev) => {
          const r = await UI.readFile(ev.target.files[0], { maxDim: 240 });
          if (r && r.dataUrl) { photo = r.dataUrl; root.querySelector('[data-photo]').innerHTML = UI.avatar({ name: f.name.value || 'New', photo }, 'xl'); }
        });
        root.querySelector('[data-ok]').onclick = () => {
          if (!UI.validate(f)) return;
          const v = UI.formValues(f);
          const dup = S.all('users').find((u) => u.email.toLowerCase() === v.email.toLowerCase() && u.employeeId !== e.id);
          if (dup) { f.email.setCustomValidity('This email is already used by another account.'); f.email.reportValidity(); f.email.oninput = () => f.email.setCustomValidity(''); return; }
          const data = { name: v.name, designation: v.designation, department: v.department, role: v.role, email: v.email, phone: v.phone, joinDate: U.combine(v.joinDate, '09:00'), status: v.status, managerId: v.managerId || e.managerId || null, skills: v.skills.split(',').map((s) => s.trim()).filter(Boolean), photo };
          if (emp) {
            S.update('employees', emp.id, data, { noSave: true });
            const u = S.all('users').find((x) => x.employeeId === emp.id);
            if (u) Object.assign(u, { name: data.name, email: data.email, role: data.role, title: data.designation, photo, status: data.status === 'Inactive' ? 'Disabled' : 'Active' });
            S.save(); UI.toast('Employee updated.');
          } else {
            const rec = S.insert('employees', data, { noSave: true });
            S.insert('users', { name: data.name, email: data.email, password: '123456', role: data.role, employeeId: rec.id, agencyId: S.db.settings.agencyId, title: data.designation, status: 'Active', photo }, { noSave: true });
            S.log({ type: 'announcement', text: `welcomed ${data.name} to the team as ${data.designation} 👋`, company: true }, { noSave: true });
            S.save();
            UI.toast(`<b>${esc(data.name)}</b> added. They can sign in with ${esc(data.email)} / 123456.`);
          }
          close(); AOS.Router.reload();
        };
      },
    });
  }

  async function toggleActive(emp) {
    const deact = emp.status !== 'Inactive';
    if (deact && !await UI.confirm({ title: 'Deactivate employee?', message: `${esc(emp.name)} will no longer be able to sign in or receive new tasks. Their history is kept.`, confirm: 'Deactivate' })) return;
    S.update('employees', emp.id, { status: deact ? 'Inactive' : 'Active' }, { noSave: true });
    const u = S.all('users').find((x) => x.employeeId === emp.id);
    if (u) u.status = deact ? 'Disabled' : 'Active';
    S.save();
    UI.toast(deact ? `${esc(emp.name)} deactivated.` : `${esc(emp.name)} reactivated.`, deact ? 'info' : 'success');
    AOS.Router.reload();
  }

  /* ---------------- employees list ---------------- */
  function listPage(el) {
    const admin = Auth.is('admin');
    const list = Scope.employees().filter((e) => admin || e.id !== Auth.empId);
    const perf = Object.fromEntries(list.map((e) => [e.id, Calc.employeePerf(e.id)]));
    const active = list.filter((e) => e.status === 'Active');
    el.innerHTML = UI.pageHeader({
      title: admin ? 'Employees' : 'My team',
      desc: admin ? 'Everyone in your agency — roles, workload and performance. Performance blends on-time delivery, quality, reporting and throughput.' : 'People who work on your projects. Open a profile to see their tasks, work logs and performance.',
      actions: admin ? `<button class="btn btn-primary" data-new>${UI.icon('user-plus')}Add employee</button>` : '',
    }) + `<div class="stats" style="margin-bottom:16px">
      ${UI.stat({ label: admin ? 'Total employees' : 'Team members', value: list.length, icon: 'users', tone: 'primary' })}
      ${UI.stat({ label: 'Active', value: active.length, icon: 'user-check', tone: 'success' })}
      ${UI.stat({ label: 'Open tasks', value: U.sum(list, (e) => openTasks(e.id)), icon: 'list-todo', tone: 'info' })}
      ${UI.stat({ label: 'Avg. performance', value: (active.length ? Math.round(U.sum(active, (e) => perf[e.id].score) / active.length) : 0) + '/100', icon: 'gauge', tone: 'purple', tip: PERF_TIP })}
    </div><div class="grid grid-12"><div class="card col-8" data-table></div>
      <div class="card col-4"><div class="card-h"><h3>${UI.icon('bar-chart-3')}Workload</h3><span class="sub">Open tasks per person</span></div><div class="card-b"><div class="chart-box"><canvas data-chart></canvas></div></div></div></div>`;
    UI.table(el.querySelector('[data-table]'), {
      rows: list, search: (e) => e.name + ' ' + e.designation + ' ' + e.email + ' ' + (e.skills || []).join(' '), searchPlaceholder: 'Search name, role or skill…',
      filters: [{ key: 'department', label: 'Departments', options: U.uniq(list.map((e) => e.department)) }, { key: 'status', label: 'Statuses', options: ['Active', 'On Leave', 'Inactive'] }],
      onRowClick: (e) => AOS.Router.go('employees/' + e.id), sort: { key: 'name', dir: 'asc' },
      empty: { icon: 'users', title: 'No team members yet', text: admin ? 'Add your first employee.' : 'No employees report to you yet.' },
      columns: [
        { key: 'name', label: 'Employee', sortable: true, render: (e) => `<a href="employees/${e.id}" style="color:inherit">${UI.person(e.id, e.designation)}</a>` },
        { key: 'department', label: 'Department', sortable: true, hideSm: true },
        { key: 'projects', label: 'Projects', sortable: true, cls: 'num', sortValue: (e) => empProjects(e.id).length, render: (e) => empProjects(e.id).length },
        { key: 'open', label: 'Open tasks', sortable: true, cls: 'num', sortValue: (e) => openTasks(e.id), render: (e) => openTasks(e.id) },
        { key: 'score', label: 'Performance', sortable: true, hideSm: true, sortValue: (e) => perf[e.id].score, render: (e) => `<div style="min-width:110px">${UI.progress(perf[e.id].score, { tone: scoreTone(perf[e.id].score) })}</div>` },
        { key: 'status', label: 'Status', sortable: true, render: (e) => UI.badge(e.status) },
        admin ? { key: 'a', label: '', render: (e) => `<button class="btn btn-ghost btn-icon btn-sm" data-emenu="${e.id}" aria-label="Actions for ${esc(e.name)}">${UI.icon('ellipsis')}</button>` } : null,
      ].filter(Boolean),
    });
    const workers = active.filter((e) => e.role !== 'admin');
    UI.chart(el.querySelector('[data-chart]'), {
      type: 'bar', data: { labels: workers.map((e) => e.name.split(' ')[0]), datasets: [{ label: 'Open tasks', data: workers.map((e) => openTasks(e.id)) }, { label: 'Awaiting review', data: workers.map((e) => S.where('tasks', (t) => (t.assignees || []).includes(e.id) && ['Submitted', 'Under Review'].includes(t.status)).length) }] },
      options: { indexAxis: 'y', scales: { x: { stacked: true, ticks: { precision: 0 } }, y: { stacked: true } } },
    });
    const nb = el.querySelector('[data-new]'); if (nb) nb.onclick = () => openForm();
    U.on(el, 'click', '[data-emenu]', (ev, b) => {
      const e = S.get('employees', b.dataset.emenu);
      UI.menu(b, [
        { label: 'View profile', icon: 'user-round', href: 'employees/' + e.id },
        { label: 'Edit', icon: 'pencil', onClick: () => openForm(e) },
        e.role !== 'admin' && { sep: true },
        e.role !== 'admin' && { label: e.status === 'Inactive' ? 'Reactivate' : 'Deactivate', icon: e.status === 'Inactive' ? 'user-check' : 'user-x', danger: e.status !== 'Inactive', onClick: () => toggleActive(e) },
      ]);
    });
  }

  /* ---------------- profile ---------------- */
  function logsList(logs) {
    return logs.length ? `<div class="list">${logs.map((l) => `<div class="list-item" style="align-items:flex-start">${UI.avatarOf(l.employeeId, 'sm')}<div class="grow"><div class="row wrap" style="gap:8px"><b style="font-size:13px">${esc(Calc.empName(l.employeeId))}</b><span class="muted" style="font-size:12px">${U.date(l.date)}</span><span class="chip">${UI.icon('clock')}${l.hours}h</span></div>
      <div class="text-2" style="white-space:pre-wrap;margin-top:2px">${esc(l.summary)}</div>
      ${(l.taskIds || []).length ? `<div class="row wrap" style="gap:4px;margin-top:6px">${l.taskIds.map((id) => `<a class="chip" href="tasks/${id}">${UI.icon('list-checks')}${esc((S.get('tasks', id) || {}).title || id)}</a>`).join('')}</div>` : ''}
      ${l.blockers ? `<div class="callout warning" style="margin-top:8px;padding:8px 10px">${UI.icon('octagon-alert')}<div><b>Blocker:</b> ${esc(l.blockers)}</div></div>` : ''}</div></div>`).join('')}</div>` : UI.empty({ icon: 'notebook-pen', title: 'No work logs yet', text: 'Daily reports show up here once they are posted.' });
  }

  function consistencyStrip(empId) {
    const days = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d); }
    const logged = new Set(S.where('worklogs', (w) => w.employeeId === empId).map((w) => U.ymd(w.date)));
    return `<div class="row" style="gap:5px;flex-wrap:wrap" role="img" aria-label="Work logs in the last 14 days">${days.map((d) => {
      const has = logged.has(U.ymd(d)); const sun = d.getDay() === 0;
      return `<div data-tip="${U.dateShort(d)}${sun ? ' (Sunday)' : ''} — ${has ? 'report posted' : 'no report'}" style="width:26px;height:26px;border-radius:7px;display:grid;place-items:center;font-size:10.5px;font-weight:650;background:${has ? 'var(--success)' : sun ? 'var(--surface-3)' : 'var(--danger-soft)'};color:${has ? '#fff' : 'var(--muted)'}">${d.getDate()}</div>`;
    }).join('')}</div>`;
  }

  function profilePage(el, params) {
    const e = S.get('employees', params.id);
    const allowed = e && (Auth.is('admin') || params.id === Auth.empId || (Auth.is('manager') && Scope.employees().some((x) => x.id === params.id)));
    if (!allowed) {
      el.innerHTML = UI.empty({ icon: e ? 'lock' : 'user-x', title: e ? 'You can only view your own profile' : 'Employee not found', text: e ? 'Profiles of other team members are visible to managers and admins.' : '', action: `<a class="btn btn-primary" href="${Auth.is('employee') ? 'employees/' + Auth.empId : 'employees'}">${Auth.is('employee') ? 'Open my profile' : 'Back to employees'}</a>` });
      return;
    }
    const m = Calc.employeePerf(e.id);
    const projects = empProjects(e.id);
    el.innerHTML = UI.pageHeader({
      crumbs: Auth.is('employee') ? null : [{ label: Auth.is('admin') ? 'Employees' : 'My team', href: 'employees' }, { label: e.name }],
      title: e.name, desc: `${esc(e.designation)} · ${esc(e.department)} ${UI.badge(e.status)}`,
      actions: (Auth.can('employee.manage') ? `<button class="btn" data-edit>${UI.icon('pencil')}Edit</button>` : '') + (Auth.can('task.create') && e.role !== 'admin' ? `<button class="btn btn-primary" data-assign>${UI.icon('plus')}Assign task</button>` : ''),
    }) + `<div class="card card-pad" style="margin-bottom:16px"><div class="row wrap" style="gap:18px">${UI.avatar(e, 'xl')}
        <div class="grow" style="min-width:200px"><div class="row wrap" style="gap:14px;font-size:13px">
          <a href="mailto:${esc(e.email)}">${UI.icon('mail', 'ico-sm')} ${esc(e.email)}</a><a href="tel:${esc(e.phone)}">${UI.icon('phone', 'ico-sm')} ${esc(e.phone)}</a>
          <span class="muted">${UI.icon('calendar', 'ico-sm')} Joined ${U.date(e.joinDate)}</span>${e.managerId ? `<span class="muted">${UI.icon('user-round', 'ico-sm')} Reports to ${esc(Calc.empName(e.managerId))}</span>` : ''}</div>
          <div class="row wrap" style="gap:6px;margin-top:10px">${(e.skills || []).map((s) => `<span class="chip">${esc(s)}</span>`).join('') || '<span class="muted">No skills listed</span>'}</div></div>
        <div class="row" style="gap:10px">${[['Open tasks', openTasks(e.id)], ['Completed', m.completed], ['Projects', projects.length], ['Score', m.score]].map(([k, v]) => `<div class="metric" style="min-width:86px"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('')}</div></div></div><div data-tabs></div>`;
    UI.tabs(el.querySelector('[data-tabs]'), {
      key: 'tab',
      tabs: [
        { id: 'overview', label: 'Overview', icon: 'user-round', render: (p) => {
          p.innerHTML = `<div class="grid grid-12"><div class="card col-7"><div class="card-h"><h3>${UI.icon('folder-kanban')}Assigned projects</h3></div><div class="card-b"><div class="list">${projects.length ? projects.map((pr) => `<a class="list-item" href="projects/${pr.id}" style="text-decoration:none"><div class="grow"><div class="fw-6">${esc(pr.name)}</div><div class="muted" style="font-size:12px">${esc(Calc.clientName(pr.clientId))} · ${pr.managerId === e.id ? 'Project manager' : 'Team member'}</div></div><div style="width:140px">${UI.progress(Calc.progress(pr))}</div>${UI.badge(pr.status)}</a>`).join('') : UI.empty({ icon: 'folder', title: 'Not on any project yet' })}</div></div></div>
            <div class="col-5">${perfCard(e.id)}</div></div>`;
        } },
        { id: 'tasks', label: 'Tasks', icon: 'list-checks', count: S.where('tasks', (t) => (t.assignees || []).includes(e.id)).length, render: (p) => {
          if (AOS.Scope.tasks().some((t) => (t.assignees || []).includes(e.id))) AOS.Tasks.renderList(p, { empId: e.id });
          else p.innerHTML = UI.empty({ icon: 'list-checks', title: 'No visible tasks', text: 'Tasks on projects you manage will appear here.' });
        } },
        { id: 'performance', label: 'Performance', icon: 'gauge', render: (p) => {
          const tasks = S.where('tasks', (t) => (t.assignees || []).includes(e.id));
          const byProj = U.groupBy(tasks.filter((t) => t.status === 'Approved'), (t) => t.projectId);
          p.innerHTML = `${UI.callout('Performance blends <b>on-time delivery, quality (rework), daily reporting and throughput</b> — never raw task counts alone. Metrics are illustrative demo calculations from task and work-log data.', 'info')}
            <div class="grid grid-12" style="margin-top:16px"><div class="col-5">${perfCard(e.id)}</div>
            <div class="col-7 stack"><div class="card"><div class="card-h"><h3>Performance profile</h3>${UI.demoTag('Illustrative')}</div><div class="card-b"><div class="chart-box"><canvas data-radar></canvas></div></div></div>
            <div class="card"><div class="card-h"><h3>Approved tasks by project</h3></div><div class="card-b">${Object.keys(byProj).length ? '<div class="chart-box sm"><canvas data-bar></canvas></div>' : UI.empty({ icon: 'bar-chart-3', title: 'No approved tasks yet' })}</div></div></div></div>`;
          UI.chart(p.querySelector('[data-radar]'), {
            type: 'radar', data: { labels: ['On-time', 'Quality', 'Reporting', 'Throughput', 'Estimate accuracy'], datasets: [{ label: e.name, data: [m.onTimeRate, m.quality, m.consistency, Math.min(100, m.completed * 20), Math.min(100, m.efficiency)], borderColor: UI.css('--primary'), backgroundColor: UI.css('--primary') + '33', pointRadius: 3 }] },
            options: { scales: { r: { min: 0, max: 100, ticks: { display: false, stepSize: 25 }, grid: { color: UI.css('--border') }, angleLines: { color: UI.css('--border') }, pointLabels: { color: UI.css('--text-2') } } }, plugins: { legend: { display: false } } },
          });
          const bc = p.querySelector('[data-bar]');
          if (bc) UI.chart(bc, { type: 'bar', data: { labels: Object.keys(byProj).map(Calc.projectName), datasets: [{ label: 'Approved tasks', data: Object.values(byProj).map((a) => a.length) }] }, options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { precision: 0 } } } } });
        } },
        { id: 'logs', label: 'Work logs', icon: 'notebook-pen', render: (p) => {
          const logs = S.where('worklogs', (w) => w.employeeId === e.id).sort((a, b) => new Date(b.date) - new Date(a.date));
          p.innerHTML = `<div class="card card-pad" style="margin-bottom:16px"><div class="section-title">Reporting consistency — last 14 days ${UI.tip('Green = daily report posted.')}</div>${consistencyStrip(e.id)}</div><div class="card card-pad">${logsList(logs)}</div>`;
        } },
        { id: 'activity', label: 'Activity', icon: 'activity', render: (p) => {
          const acts = S.where('activities', (a) => a.actorId === e.id).sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 40);
          p.innerHTML = `<div class="card card-pad">${acts.length ? acts.map((a) => AOS.Feed && AOS.Feed.item ? AOS.Feed.item(a) : `<div class="feed-item"><div class="body">${esc(a.text)}<div class="meta">${U.ago(a.ts)}</div></div></div>`).join('') : UI.empty({ icon: 'activity', title: 'No activity yet' })}</div>`;
        } },
      ],
    });
    const ed = el.querySelector('[data-edit]'); if (ed) ed.onclick = () => openForm(e);
    const as = el.querySelector('[data-assign]');
    if (as) as.onclick = () => AOS.Tasks.openForm({ onSave: (t) => { if (!t.assignees.includes(e.id)) S.update('tasks', t.id, (r) => { r.assignees.push(e.id); if (r.status === 'Created') r.status = 'Assigned'; }); AOS.Router.reload(); } });
  }

  /* ---------------- teams ---------------- */
  function teamForm(team) {
    const t = team || {};
    UI.modal({
      title: team ? 'Edit team' : 'Create team', size: 'md',
      body: `<form class="form-grid" id="tmf">
        ${UI.field('Team name', `<input class="input" name="name" required value="${esc(t.name || '')}" placeholder="e.g. Performance Marketing">`, { required: true, span: true })}
        ${UI.field('Team lead', `<div data-pk="lead" data-required="Choose a team lead."></div>`, { required: true, span: true, tip: 'The lead sees this team\'s activity feed and work logs.' })}
        ${UI.field('Members', `<div data-pk="members"></div>`, { span: true })}
        ${UI.field('Description', `<textarea class="textarea" name="description" rows="2">${esc(t.description || '')}</textarea>`, { span: true })}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${team ? 'Save team' : 'Create team'}</button>`,
      onOpen(root, close) {
        const lead = UI.picker(root.querySelector('[data-pk=lead]'), { name: 'leadId', options: UI.empOptions(S.where('employees', (e) => ['manager', 'admin'].includes(e.role) && e.status !== 'Inactive')), value: t.leadId || '' });
        const mem = UI.picker(root.querySelector('[data-pk=members]'), { multiple: true, options: UI.empOptions(Calc.staff().filter((e) => e.role !== 'admin')), value: t.memberIds || [], placeholder: 'Add members…' });
        root.querySelector('[data-ok]').onclick = () => {
          const f = root.querySelector('#tmf');
          if (!UI.validate(f)) return;
          const v = UI.formValues(f);
          const data = { name: v.name, leadId: lead.get(), memberIds: mem.get().filter((x) => x !== lead.get()), description: v.description };
          if (team) S.update('teams', team.id, data); else S.insert('teams', data);
          UI.toast(team ? 'Team updated.' : `Team <b>${esc(data.name)}</b> created.`); close(); AOS.Router.reload();
        };
      },
    });
  }

  function teamsPage(el) {
    const teams = S.all('teams');
    el.innerHTML = UI.pageHeader({ title: 'Teams', desc: 'Group employees under a lead. Leads see their team\'s activity feed, work logs and workload.', actions: `<button class="btn btn-primary" data-new>${UI.icon('plus')}Create team</button>` }) +
      `<div class="grid grid-12"><div class="col-8"><div class="grid grid-2 stagger">${teams.length ? teams.map((t) => {
        const open = U.sum(t.memberIds, openTasks);
        return `<div class="card card-pad stack" style="gap:12px"><div class="row between" style="align-items:flex-start"><div><h3 style="font-size:15px">${esc(t.name)}</h3><p class="muted" style="font-size:12.5px">${esc(t.description || '')}</p></div><button class="btn btn-ghost btn-icon btn-sm" data-tmenu="${t.id}" aria-label="Team actions">${UI.icon('ellipsis')}</button></div>
          <div><div class="muted" style="font-size:11.5px;font-weight:650;text-transform:uppercase;margin-bottom:6px">Lead</div>${UI.person(t.leadId)}</div>
          <div><div class="muted" style="font-size:11.5px;font-weight:650;text-transform:uppercase;margin-bottom:6px">Members (${t.memberIds.length})</div><div class="stack" style="gap:8px">${t.memberIds.map((id) => `<a href="employees/${id}" style="color:inherit">${UI.person(id, null, 'xs')}</a>`).join('') || '<span class="muted">No members</span>'}</div></div>
          <div class="row between" style="font-size:12.5px;border-top:1px solid var(--border);padding-top:10px"><span class="muted">Open tasks</span><b>${open}</b></div></div>`;
      }).join('') : `<div class="card" style="grid-column:1/-1">${UI.empty({ icon: 'users', title: 'No teams yet', text: 'Create a team to group employees under a lead.' })}</div>`}</div></div>
      <div class="card col-4"><div class="card-h"><h3>${UI.icon('bar-chart-3')}Team workload</h3><span class="sub">Open tasks</span></div><div class="card-b"><div class="chart-box"><canvas data-chart></canvas></div></div></div></div>`;
    UI.chart(el.querySelector('[data-chart]'), { type: 'doughnut', data: { labels: teams.map((t) => t.name), datasets: [{ data: teams.map((t) => U.sum(t.memberIds, openTasks)) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
    el.querySelector('[data-new]').onclick = () => teamForm();
    U.on(el, 'click', '[data-tmenu]', (e, b) => {
      const t = S.get('teams', b.dataset.tmenu);
      UI.menu(b, [{ label: 'Edit team', icon: 'pencil', onClick: () => teamForm(t) }, { sep: true }, { label: 'Delete team', icon: 'trash-2', danger: true, onClick: async () => {
        if (await UI.confirm({ title: 'Delete team?', message: `"${esc(t.name)}" will be removed. Employees stay in the agency.`, confirm: 'Delete team' })) { S.remove('teams', t.id); UI.toast('Team deleted.'); AOS.Router.reload(); }
      } }]);
    });
  }

  /* ---------------- work logs ---------------- */
  function openWorklog(onSave) {
    if (!Auth.empId) { UI.toast('Only agency staff can post work logs.', 'warning'); return; }
    const today = U.ymd(new Date());
    const myTasks = S.where('tasks', (t) => (t.assignees || []).includes(Auth.empId) && t.status !== 'Cancelled').sort((a, b) => ['Approved'].includes(a.status) - ['Approved'].includes(b.status));
    UI.modal({
      title: 'Daily work report', desc: 'Takes a minute. Regular reports improve your reporting-consistency score.', size: 'md',
      body: `<form class="form-grid" id="wlf">
        ${UI.field('Date', `<input class="input" type="date" name="date" required max="${today}" value="${today}">`, { required: true })}
        ${UI.field('Hours worked', `<input class="input" type="number" name="hours" required min="0.5" max="16" step="0.5" value="8">`, { required: true })}
        ${UI.field('What did you work on today?', `<textarea class="textarea" name="summary" required minlength="10" placeholder="e.g. Finished 4 reel edits for Spice Route, scheduled week-3 posts"></textarea>`, { required: true, span: true, help: 'At least 10 characters.' })}
        ${UI.field('Related tasks', `<div data-pk></div>`, { span: true })}
        ${UI.field('Blockers (optional)', `<input class="input" name="blockers" placeholder="Anything stopping you?">`, { span: true })}
        <div class="span-2" data-dupe></div>
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('send')}Post report</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#wlf');
        const pk = UI.picker(root.querySelector('[data-pk]'), { multiple: true, options: myTasks.map((t) => ({ value: t.id, label: t.title, sub: Calc.projectName(t.projectId) + ' · ' + t.status })), placeholder: 'Link tasks you worked on…' });
        const checkDupe = () => { const ex = S.all('worklogs').some((w) => w.employeeId === Auth.empId && U.ymd(w.date) === f.date.value); root.querySelector('[data-dupe]').innerHTML = ex ? UI.callout('You already posted a report for this date — this will add another entry.', 'warning') : ''; };
        f.date.addEventListener('change', checkDupe); checkDupe();
        root.querySelector('[data-ok]').onclick = () => {
          if (!UI.validate(f)) return;
          const v = UI.formValues(f);
          const rec = S.insert('worklogs', { employeeId: Auth.empId, date: U.combine(v.date, '19:00'), hours: Number(v.hours), summary: v.summary, blockers: v.blockers, taskIds: pk.get() }, { noSave: true });
          S.log({ type: 'report', text: `posted a daily work report — "${v.summary.slice(0, 80)}${v.summary.length > 80 ? '…' : ''}"`, actorId: Auth.empId, link: 'worklogs' }, { noSave: true });
          const me = Auth.emp;
          if (v.blockers && me && me.managerId) S.notify(S.userIdForEmployee(me.managerId), `${me.name} reported a blocker: ${v.blockers}`, 'worklogs', 'octagon-alert');
          else S.save();
          UI.toast('Daily report posted. Thanks!');
          close();
          if (onSave) onSave(rec); else AOS.Router.reload();
        };
      },
    });
  }

  function worklogsPage(el) {
    const emp = Auth.is('employee');
    const ids = emp ? [Auth.empId] : Scope.employees().map((e) => e.id);
    const all = S.where('worklogs', (w) => ids.includes(w.employeeId)).sort((a, b) => new Date(b.date) - new Date(a.date));
    const recent = all.filter((w) => (Date.now() - new Date(w.date)) / U.DAY <= 14);
    const todayDone = all.some((w) => w.employeeId === Auth.empId && U.isToday(w.date));
    el.innerHTML = UI.pageHeader({
      title: emp ? 'Daily work log' : 'Work logs',
      desc: emp ? 'Post a short report at the end of each day. Your manager sees it, and it feeds your reporting-consistency score.' : 'Daily reports from your team. Use filters to review a person or a date range.',
      actions: Auth.empId ? `<button class="btn btn-primary" data-new>${UI.icon('plus')}${todayDone ? 'Add another report' : 'Add today\'s report'}</button>` : '',
    }) + (emp && !todayDone ? UI.callout('You haven\'t posted today\'s report yet.', 'info') + '<div style="height:14px"></div>' : '') +
      `<div class="stats" style="margin-bottom:16px">
        ${UI.stat({ label: 'Reports (14 days)', value: recent.length, icon: 'notebook-pen', tone: 'primary' })}
        ${UI.stat({ label: 'Hours logged (14 days)', value: U.sum(recent, (w) => w.hours) + 'h', icon: 'clock', tone: 'info' })}
        ${UI.stat({ label: emp ? 'My consistency' : 'Avg. consistency', value: Math.round(U.sum(ids, (id) => Calc.employeePerf(id).consistency) / Math.max(1, ids.length)) + '%', icon: 'calendar-check', tone: 'success', tip: 'Days with a work log out of the last 10 working days.' })}
        ${UI.stat({ label: 'Blockers reported', value: recent.filter((w) => w.blockers).length, icon: 'octagon-alert', tone: 'warning' })}
      </div>
      ${emp ? `<div class="card card-pad" style="margin-bottom:16px"><div class="section-title">Last 14 days</div>${consistencyStrip(Auth.empId)}</div>` : ''}
      <div class="card">${emp ? '' : `<div class="table-toolbar"><select class="select" data-f="emp" aria-label="Employee">${UI.options(ids.map((id) => ({ value: id, label: Calc.empName(id) })), '', 'All employees')}</select>
        <label class="row" style="gap:6px;font-size:13px"><span class="muted">From</span><input class="input input-sm" type="date" data-f="from" style="width:auto"></label>
        <label class="row" style="gap:6px;font-size:13px"><span class="muted">To</span><input class="input input-sm" type="date" data-f="to" style="width:auto"></label>
        <button class="btn btn-ghost btn-sm" data-clear>Clear filters</button></div>`}<div class="card-b" data-list></div></div>`;
    const st = { emp: '', from: '', to: '' };
    const draw = () => {
      const rows = all.filter((w) => (!st.emp || w.employeeId === st.emp) && (!st.from || U.ymd(w.date) >= st.from) && (!st.to || U.ymd(w.date) <= st.to));
      el.querySelector('[data-list]').innerHTML = logsList(rows.slice(0, 60));
    };
    U.on(el, 'change', '[data-f]', (e, f) => { st[f.dataset.f] = f.value; draw(); });
    const cl = el.querySelector('[data-clear]');
    if (cl) cl.onclick = () => { el.querySelectorAll('[data-f]').forEach((f) => { f.value = ''; }); st.emp = st.from = st.to = ''; draw(); };
    const nb = el.querySelector('[data-new]'); if (nb) nb.onclick = () => openWorklog();
    draw();
  }

  AOS.Router.register('employees', { title: 'Employees', roles: ['admin', 'manager'], render: listPage });
  AOS.Router.register('employees/:id', { title: (p) => (S.get('employees', p.id) || {}).name || 'Employee', roles: ['admin', 'manager', 'employee'], render: profilePage });
  AOS.Router.register('teams', { title: 'Teams', roles: ['admin'], render: teamsPage });
  AOS.Router.register('worklogs', { title: 'Work logs', roles: ['admin', 'manager', 'employee'], render: worklogsPage });

  AOS.Employees = { openWorklog, perfCard, openForm, PERF_TIP };
})(window.AOS);
