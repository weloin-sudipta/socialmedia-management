/* Maxagency OS — Project management: list (table / kanban / cards), form, detail workspace. */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, C = AOS.C, Calc = AOS.Calc, UI = AOS.UI, Auth = AOS.Auth, Scope = AOS.Scope, esc = U.esc;

  const PROGRESS_TIP = 'Progress = 70% × (approved task hours ÷ total estimated task hours) + 30% × (approved milestones ÷ all milestones). Cancelled tasks are excluded. With no milestones, tasks count 100%.';
  const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

  const canEdit = (p) => Auth.can('project.edit') && (Auth.is('admin') || p.managerId === Auth.empId);
  const dueText = (d, closed) => {
    if (closed) return U.date(d);
    const n = U.daysFromToday(d);
    return `${U.date(d)}<div class="${n < 0 ? 'text-danger' : n <= 3 ? 'text-warning' : 'muted'}" style="font-size:11.5px">${n < 0 ? -n + 'd overdue' : n === 0 ? 'Due today' : n + 'd left'}</div>`;
  };
  const isClosed = (p) => ['Completed', 'Cancelled'].includes(p.status);
  const managerOptions = () => S.where('employees', (e) => ['manager', 'admin'].includes(e.role) && e.status !== 'Inactive').map((e) => ({ value: e.id, label: e.name, sub: e.designation, avatar: e.id }));

  /* ---------------- status change ---------------- */
  async function setStatus(p, status) {
    if (p.status === status) return false;
    if (['Completed', 'Cancelled', 'On Hold'].includes(status)) {
      const ok = await UI.confirm({
        title: `Mark project as ${status}?`, tone: status === 'Cancelled' ? 'danger' : 'primary', confirm: `Mark ${status}`,
        message: status === 'Completed' ? `"${esc(p.name)}" will show 100% progress and appear as completed to the client.` : status === 'Cancelled' ? `"${esc(p.name)}" will be cancelled and hidden from the client portal.` : `Work on "${esc(p.name)}" will be paused.`,
      });
      if (!ok) return false;
    }
    S.update('projects', p.id, { status }, { noSave: true });
    S.log({
      type: 'project', projectId: p.id, clientId: p.clientId, link: 'projects/' + p.id,
      text: status === 'Completed' ? `marked "${p.name}" as completed 🎉` : `changed status of "${p.name}" to ${status}`,
      company: status === 'Completed', clientVisible: ['Completed', 'Active', 'On Hold'].includes(status),
    }, { noSave: true });
    S.notify(p.team.map(S.userIdForEmployee), `Project "${p.name}" is now ${status}`, 'projects/' + p.id, 'folder-kanban');
    UI.toast(`Project marked as <b>${esc(status)}</b>.`);
    return true;
  }

  /* ---------------- form ---------------- */
  function openForm({ project = null, clientId = '', onSave } = {}) {
    if (!Auth.can('project.create')) { UI.toast('You do not have permission to create projects.', 'error'); return; }
    const p = project || {};
    const today = U.ymd(new Date());
    UI.modal({
      title: project ? 'Edit project' : 'Create project', size: 'lg',
      desc: project ? esc(p.id) : 'Projects belong to a client. Progress is calculated automatically from approved tasks and milestones.',
      body: `<form class="form-grid" id="pjf" novalidate>
        ${UI.field('Project name', `<input class="input" name="name" required maxlength="90" value="${esc(p.name || '')}" placeholder="e.g. Diwali Social Campaign">`, { required: true, span: true })}
        ${UI.field('Client', `<div data-pk="client" data-required="Please select a client."></div>`, { required: true })}
        ${UI.field('Project category', `<select class="select" name="category" required>${UI.options(C.PROJECT_CATEGORIES, p.category || 'Social Media Marketing')}</select>`, { required: true })}
        ${UI.field('Description', `<textarea class="textarea" name="description" placeholder="Goals, scope and deliverables">${esc(p.description || '')}</textarea>`, { span: true })}
        ${UI.field('Primary manager', `<div data-pk="manager" data-required="Please choose a manager."></div>`, { required: true })}
        ${UI.field('Team members', `<div data-pk="team"></div>`, { tip: 'Employees can work on many projects at once.' })}
        ${UI.field('Start date', `<input class="input" type="date" name="startDate" required value="${U.ymd(p.startDate) || today}">`, { required: true })}
        ${UI.field('Deadline', `<input class="input" type="date" name="deadline" required value="${U.ymd(p.deadline) || U.ymd(U.rel(30))}">`, { required: true })}
        ${UI.field('Priority', `<select class="select" name="priority">${UI.options(C.PRIORITY, p.priority || 'Medium')}</select>`)}
        ${UI.field('Status', `<select class="select" name="status">${UI.options(C.PROJECT_STATUS, p.status || 'Planning')}</select>`)}
        ${UI.field('Budget (optional)', `<div class="input-group"><span class="addon">₹</span><input class="input" type="number" min="0" step="500" name="budget" value="${p.budget || ''}" placeholder="0"></div>`, { help: 'Internal only — never shown to the client.' })}
        <div class="span-2 form-grid" data-sw ${Calc.isSoftware(p) ? '' : 'hidden'}>
          ${UI.field('Delivery type', `<select class="select" name="delivery">${UI.options(C.DELIVERY, p.delivery || 'web')}</select>`, { tip: 'Web-based projects get a live link. Applications get downloadable builds with version history.', span: true })}
          ${UI.field('Live URL', `<input class="input" type="url" name="liveUrl" value="${esc(p.liveUrl || '')}" placeholder="https://…">`, { help: 'Web-based only. Shown to the client as “Open live site”.' })}
          ${UI.field('Staging / test URL', `<input class="input" type="url" name="stagingUrl" value="${esc(p.stagingUrl || '')}" placeholder="https://staging…">`)}
        </div>
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>${UI.icon('check')}${project ? 'Save changes' : 'Create project'}</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#pjf');
        const clientPk = UI.picker(root.querySelector('[data-pk=client]'), { name: 'clientId', options: UI.clientOptions(), value: p.clientId || clientId, placeholder: 'Search clients…' });
        const mgrPk = UI.picker(root.querySelector('[data-pk=manager]'), { name: 'managerId', options: managerOptions(), value: p.managerId || (Auth.is('manager') ? Auth.empId : ''), placeholder: 'Choose manager…' });
        const teamPk = UI.picker(root.querySelector('[data-pk=team]'), { name: 'team', multiple: true, options: UI.empOptions(), value: p.team || [], placeholder: 'Add team members…' });
        f.category.addEventListener('change', () => { root.querySelector('[data-sw]').hidden = !Calc.isSoftware({ category: f.category.value }); });
        root.querySelector('[data-save]').onclick = () => {
          if (!UI.validate(f)) return;
          const v = UI.formValues(f);
          if (v.deadline < v.startDate) { f.deadline.setCustomValidity('Deadline must be on or after the start date.'); f.deadline.reportValidity(); f.deadline.oninput = () => f.deadline.setCustomValidity(''); return; }
          const data = {
            name: v.name, clientId: clientPk.get(), category: v.category, description: v.description, managerId: mgrPk.get(), team: teamPk.get(),
            startDate: U.combine(v.startDate, '09:00'), deadline: U.combine(v.deadline, '18:00'), priority: v.priority, status: v.status, budget: v.budget || 0,
          };
          if (Calc.isSoftware(data)) Object.assign(data, { delivery: v.delivery, liveUrl: v.liveUrl, stagingUrl: v.stagingUrl });
          let rec;
          if (project) {
            const added = data.team.filter((x) => !project.team.includes(x));
            rec = S.update('projects', project.id, data, { noSave: true });
            if (added.length) S.notify(added.map(S.userIdForEmployee), `You were added to project "${rec.name}"`, 'projects/' + rec.id, 'folder-kanban');
            else S.save();
            UI.toast('Project updated.');
          } else {
            rec = S.insert('projects', Object.assign(data, { createdBy: Auth.actorId() }), { noSave: true });
            S.log({ type: 'project', text: `created project "${rec.name}" for ${Calc.clientName(rec.clientId)}`, projectId: rec.id, clientId: rec.clientId, company: true, clientVisible: true, link: 'projects/' + rec.id }, { noSave: true });
            S.notify(rec.team.concat(rec.managerId).filter((x) => x !== Auth.empId).map(S.userIdForEmployee), `You were added to new project "${rec.name}"`, 'projects/' + rec.id, 'folder-kanban');
            UI.toast(`Project <b>${esc(rec.name)}</b> created.`);
          }
          close();
          if (onSave) onSave(rec);
          else if (project) AOS.Router.reload(); else AOS.Router.go('projects/' + rec.id);
        };
        void f;
      },
    });
  }

  function statusMenu(anchor, p, after) {
    UI.menu(anchor, [{ header: 'Move to…' }].concat(C.PROJECT_STATUS.filter((s) => s !== p.status).map((s) => ({ label: s, icon: 'arrow-right', onClick: async () => { if (await setStatus(p, s) && after) after(); } }))));
  }

  /* ---------------- list (table / kanban / cards) ---------------- */
  function listView(host, opts = {}) {
    const st = { view: opts.embedded ? 'table' : lsGet('aos.projView', 'table'), q: '', client: opts.clientId || '', manager: '', status: '', priority: '' };
    const base = () => Scope.projects().filter((p) => !opts.clientId || p.clientId === opts.clientId);
    const clients = U.uniq(base().map((p) => p.clientId));
    const mgrs = U.uniq(base().map((p) => p.managerId));
    host.innerHTML = `<div class="card">
      <div class="table-toolbar">
        <div class="grow input-icon">${UI.icon('search')}<input class="input" type="search" data-f="q" placeholder="Search projects…" aria-label="Search projects"></div>
        ${opts.clientId || Auth.is('client') ? '' : `<select class="select" data-f="client" aria-label="Client">${UI.options(clients.map((id) => ({ value: id, label: Calc.clientName(id) })), '', 'All clients')}</select>`}
        ${Auth.is('client') ? '' : `<select class="select" data-f="manager" aria-label="Manager">${UI.options(mgrs.map((id) => ({ value: id, label: Calc.empName(id) })), '', 'All managers')}</select>`}
        <select class="select" data-f="status" aria-label="Status">${UI.options(C.PROJECT_STATUS, '', 'All statuses')}</select>
        <select class="select" data-f="priority" aria-label="Priority">${UI.options(C.PRIORITY, '', 'All priorities')}</select>
        <div class="seg" style="margin-left:auto" role="group" aria-label="View">
          <button data-view="table" aria-label="Table view">${UI.icon('table-2')}<span class="hide-sm">Table</span></button>
          <button data-view="kanban" aria-label="Kanban view">${UI.icon('kanban')}<span class="hide-sm">Kanban</span></button>
          <button data-view="cards" aria-label="Card view">${UI.icon('layout-grid')}<span class="hide-sm">Cards</span></button>
        </div>
      </div>
      <div data-body></div></div>`;
    const body = host.querySelector('[data-body]');
    const rows = () => base().filter((p) => {
      if (st.q && !(p.name + ' ' + p.id + ' ' + Calc.clientName(p.clientId) + ' ' + p.category).toLowerCase().includes(st.q.toLowerCase())) return false;
      if (st.client && p.clientId !== st.client) return false;
      if (st.manager && p.managerId !== st.manager) return false;
      if (st.status && p.status !== st.status) return false;
      if (st.priority && p.priority !== st.priority) return false;
      return true;
    });
    const actions = (p) => `<button class="btn btn-ghost btn-icon btn-sm" data-pmenu="${p.id}" aria-label="Actions for ${esc(p.name)}">${UI.icon('ellipsis')}</button>`;
    const draw = () => {
      host.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === st.view));
      const list = rows();
      if (st.view === 'table') {
        UI.table(body, {
          rows: list, pageSize: opts.embedded ? 6 : 10, sort: { key: 'deadline', dir: 'asc' }, onRowClick: (p) => AOS.Router.go('projects/' + p.id),
          empty: { icon: 'folder-kanban', title: 'No projects yet', text: 'Create a project to start planning tasks and milestones.' },
          columns: [
            { key: 'name', label: 'Project', sortable: true, render: (p) => `<a href="projects/${p.id}" class="fw-6" style="color:var(--text)">${esc(p.name)}</a><div class="muted" style="font-size:12px">${p.id} · ${esc(p.category)}</div>` },
            Auth.is('client') ? null : { key: 'clientId', label: 'Client', sortable: true, hideSm: true, sortValue: (p) => Calc.clientName(p.clientId), render: (p) => Auth.is('client') ? esc(Calc.clientName(p.clientId)) : `<a href="clients/${p.clientId}">${esc(Calc.clientName(p.clientId))}</a>` },
            { key: 'managerId', label: 'Manager', hideSm: true, sortable: true, sortValue: (p) => Calc.empName(p.managerId), render: (p) => UI.person(p.managerId, false, 'xs') },
            { key: 'team', label: 'Team', hideSm: true, render: (p) => UI.avatarStack(p.team) },
            { key: 'deadline', label: 'Deadline', sortable: true, sortValue: (p) => new Date(p.deadline).getTime(), render: (p) => dueText(p.deadline, isClosed(p)) },
            { key: 'priority', label: 'Priority', sortable: true, sortValue: (p) => C.PRIORITY.indexOf(p.priority), render: (p) => UI.badge(p.priority) },
            { key: 'status', label: 'Status', sortable: true, render: (p) => UI.badge(p.status) },
            { key: 'progress', label: 'Progress', sortable: true, sortValue: (p) => Calc.progress(p), render: (p) => `<div style="min-width:120px">${UI.progress(Calc.progress(p))}</div>` },
            { key: 'a', label: '', render: actions },
          ].filter(Boolean),
        });
      } else if (st.view === 'kanban') {
        const cols = C.PROJECT_STATUS;
        body.innerHTML = `<div class="kanban" style="padding:14px">${cols.map((s) => {
          const items = list.filter((p) => p.status === s);
          return `<div class="kb-col" data-col="${s}" aria-label="${s}"><div class="kb-col-h"><span class="row" style="gap:8px">${UI.badge(s)}</span><span class="muted">${items.length}</span></div><div class="kb-cards">${items.map((p) => `
            <div class="kb-card" data-open="${p.id}" ${canEdit(p) ? 'draggable="true"' : ''} data-drag="${p.id}" tabindex="0">
              <div class="row between" style="align-items:flex-start"><div class="t">${esc(p.name)}</div>${canEdit(p) ? `<button class="btn btn-ghost btn-icon btn-xs" data-move="${p.id}" aria-label="Move ${esc(p.name)} to another status">${UI.icon('move-horizontal')}</button>` : ''}</div>
              <div class="muted" style="font-size:12px;margin:4px 0 10px">${esc(Calc.clientName(p.clientId))}</div>
              ${UI.progress(Calc.progress(p))}
              <div class="row between" style="margin-top:10px">${UI.avatarStack(p.team)}<span class="row" style="gap:6px">${UI.badge(p.priority)}<span class="muted" style="font-size:11.5px">${U.dateShort(p.deadline)}</span></span></div>
            </div>`).join('') || '<div class="muted" style="font-size:12px;padding:8px;text-align:center">Drop projects here</div>'}</div></div>`;
        }).join('')}</div>`;
        bindDnD();
      } else {
        body.innerHTML = list.length ? `<div class="grid grid-3 stagger" style="padding:16px">${list.map((p) => {
          const tasks = Calc.projectTasks(p.id).filter((t) => t.status !== 'Cancelled');
          return `<a class="card card-pad hover" href="projects/${p.id}" style="color:inherit;display:flex;flex-direction:column;gap:10px">
            <div class="row between" style="align-items:flex-start"><div style="min-width:0"><div class="fw-6 truncate">${esc(p.name)}</div><div class="muted" style="font-size:12px">${esc(Calc.clientName(p.clientId))} · ${esc(p.category)}</div></div>${UI.badge(p.status)}</div>
            ${UI.progress(Calc.progress(p))}
            <div class="row between" style="font-size:12px"><span class="muted">${UI.icon('list-checks', 'ico-xs')} ${tasks.filter((t) => t.status === 'Approved').length}/${tasks.length} tasks</span><span class="muted">${UI.icon('calendar', 'ico-xs')} ${U.dateShort(p.deadline)}</span></div>
            <div class="row between">${UI.avatarStack(p.team.concat(p.managerId))}${UI.badge(p.priority)}</div></a>`;
        }).join('')}</div>` : UI.empty({ icon: 'search-x', title: 'No matching projects', text: 'Try clearing the filters.' });
      }
    };
    function bindDnD() {
      body.querySelectorAll('[draggable=true]').forEach((c) => {
        c.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', c.dataset.drag); c.classList.add('dragging'); });
        c.addEventListener('dragend', () => c.classList.remove('dragging'));
      });
      body.querySelectorAll('.kb-col').forEach((col) => {
        col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
        col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
        col.addEventListener('drop', async (e) => {
          e.preventDefault(); col.classList.remove('drag-over');
          const p = S.get('projects', e.dataTransfer.getData('text/plain'));
          if (p && canEdit(p) && await setStatus(p, col.dataset.col)) draw();
        });
      });
    }
    U.on(host, 'input', '[data-f=q]', U.debounce((e, el) => { st.q = el.value; draw(); }, 150));
    U.on(host, 'change', 'select[data-f]', (e, el) => { st[el.dataset.f] = el.value; draw(); });
    U.on(host, 'click', '[data-view]', (e, el) => { st.view = el.dataset.view; if (!opts.embedded) lsSet('aos.projView', st.view); draw(); });
    U.on(host, 'click', '[data-move]', (e, el) => { e.stopPropagation(); statusMenu(el, S.get('projects', el.dataset.move), draw); });
    U.on(host, 'click', '.kb-card[data-open]', (e, el) => { if (!e.target.closest('button')) AOS.Router.go('projects/' + el.dataset.open); });
    U.on(host, 'keydown', '.kb-card[data-open]', (e, el) => { if (e.key === 'Enter') AOS.Router.go('projects/' + el.dataset.open); });
    U.on(host, 'click', '[data-pmenu]', (e, el) => {
      e.stopPropagation();
      const p = S.get('projects', el.dataset.pmenu);
      UI.menu(el, [
        { label: 'Open project', icon: 'external-link', href: 'projects/' + p.id },
        canEdit(p) && { label: 'Edit project', icon: 'pencil', onClick: () => openForm({ project: p, onSave: draw }) },
        canEdit(p) && { label: 'Change status…', icon: 'arrow-right-left', onClick: () => statusMenu(el, p, draw) },
      ]);
    });
    draw();
    return { refresh: draw };
  }

  function renderList(el, opts = {}) {
    const can = Auth.can('project.create');
    el.innerHTML = `${can ? `<div class="row between" style="margin-bottom:12px"><span class="muted">Projects for this client</span><button class="btn btn-primary btn-sm" data-new>${UI.icon('plus')}New project</button></div>` : ''}<div data-list></div>`;
    const lv = listView(el.querySelector('[data-list]'), Object.assign({ embedded: true }, opts));
    if (can) el.querySelector('[data-new]').onclick = () => openForm({ clientId: opts.clientId, onSave: () => lv.refresh() });
  }

  /* ---------------- list page ---------------- */
  function listPage(el) {
    const all = Scope.projects();
    const active = all.filter((p) => p.status === 'Active');
    const overdue = all.filter((p) => !isClosed(p) && U.daysFromToday(p.deadline) < 0);
    const avg = active.length ? Math.round(U.sum(active, (p) => Calc.progress(p)) / active.length) : 0;
    const titles = { client: ['Your projects', 'Track progress, milestones and issues for the work we are doing for you.'], employee: ['My projects', 'Projects you are part of. Open one to see your tasks, milestones and team discussions.'] };
    const [title, desc] = titles[Auth.role] || ['Projects', 'Plan client work, assign teams and track progress calculated from approved tasks and milestones.'];
    el.innerHTML = UI.pageHeader({ title, desc, actions: Auth.can('project.create') ? `<button class="btn btn-primary" data-new>${UI.icon('plus')}Create project</button>` : '' }) +
      `<div class="stats" style="margin-bottom:16px">
        ${UI.stat({ label: 'Total projects', value: all.length, icon: 'folder-kanban', tone: 'primary' })}
        ${UI.stat({ label: 'Active', value: active.length, icon: 'play-circle', tone: 'info' })}
        ${UI.stat({ label: 'Completed', value: all.filter((p) => p.status === 'Completed').length, icon: 'check-circle-2', tone: 'success' })}
        ${UI.stat({ label: 'Avg. progress (active)', value: avg + '%', icon: 'gauge', tone: 'purple', tip: PROGRESS_TIP })}
        ${Auth.is('client') ? '' : UI.stat({ label: 'Past deadline', value: overdue.length, icon: 'alarm-clock-off', tone: overdue.length ? 'danger' : 'neutral' })}
      </div><div data-list></div>`;
    const lv = listView(el.querySelector('[data-list]'));
    const nb = el.querySelector('[data-new]');
    if (nb) nb.onclick = () => openForm({});
    void lv;
  }

  /* ---------------- detail ---------------- */
  function progressCard(p) {
    const tasks = Calc.projectTasks(p.id).filter((t) => t.status !== 'Cancelled');
    const ms = Calc.projectMilestones(p.id);
    const tw = U.sum(tasks, (t) => t.estHours || 1), dw = U.sum(tasks.filter((t) => t.status === 'Approved'), (t) => t.estHours || 1);
    const pct = Calc.progress(p);
    const deg = Math.round(pct * 3.6);
    return `<div class="card card-pad"><div class="section-title">Progress ${UI.tip(PROGRESS_TIP)}</div>
      <div class="row" style="gap:18px;align-items:center">
        <div style="width:96px;height:96px;border-radius:50%;background:conic-gradient(var(--${pct >= 100 ? 'success' : 'primary'}) ${deg}deg, var(--surface-3) 0);display:grid;place-items:center;flex-shrink:0" role="img" aria-label="${pct}% complete">
          <div style="width:74px;height:74px;border-radius:50%;background:var(--surface);display:grid;place-items:center;font-size:20px;font-weight:750">${pct}%</div></div>
        <div class="stack" style="gap:6px;font-size:12.5px">
          <div><span class="muted">Approved task hours</span><br><b>${dw} / ${tw} h</b></div>
          <div><span class="muted">Approved milestones</span><br><b>${ms.filter((m) => m.status === 'Approved').length} / ${ms.length}</b></div>
        </div></div></div>`;
  }

  function overviewTab(panel, p) {
    const client = Auth.is('client');
    const tasks = Calc.projectTasks(p.id).filter((t) => t.status !== 'Cancelled');
    const ms = Calc.projectMilestones(p.id).filter((m) => !client || m.clientVisible).sort((a, b) => new Date(a.due) - new Date(b.due));
    const upcoming = ms.filter((m) => m.status !== 'Approved');
    const budget = !client && Auth.is('admin', 'manager') && p.budget ? `<dt>Budget</dt><dd>${U.money(p.budget)} <span class="muted" style="font-weight:400">(internal)</span></dd>` : '';
    panel.innerHTML = `<div class="grid grid-12">
      <div class="col-8 stack">
        <div class="card card-pad"><div class="section-title">About this project</div><p class="text-2" style="margin-bottom:16px">${esc(p.description || 'No description yet.')}</p>
          <dl class="kv"><dt>Client</dt><dd>${client ? esc(Calc.clientName(p.clientId)) : `<a href="clients/${p.clientId}">${esc(Calc.clientName(p.clientId))}</a>`}</dd>
          <dt>Category</dt><dd>${esc(p.category)}</dd><dt>Project manager</dt><dd>${UI.person(p.managerId, false, 'xs')}</dd>
          <dt>Start date</dt><dd>${U.date(p.startDate)}</dd><dt>Deadline</dt><dd>${dueText(p.deadline, isClosed(p))}</dd>
          <dt>Priority</dt><dd>${UI.badge(p.priority)}</dd>${budget}</dl></div>
        ${client ? '' : `<div class="card"><div class="card-h"><h3>Task status breakdown</h3><span class="sub">${tasks.length} tasks</span></div><div class="card-b">${tasks.length ? '<div class="chart-box sm"><canvas data-chart></canvas></div>' : UI.empty({ icon: 'list-checks', title: 'No tasks yet', text: 'Add tasks to start tracking progress.' })}</div></div>`}
        ${client ? `<div class="card"><div class="card-h"><h3>${UI.icon('ticket')}Your tickets</h3><button class="btn btn-sm" data-report>${UI.icon('plus')}New ticket</button></div><div class="card-b" data-bugs></div></div>
          <div class="card"><div class="card-h"><h3>${UI.icon('folder-open')}Shared files</h3></div><div class="card-b" data-files></div></div>` : ''}
      </div>
      <div class="col-4 stack">
        ${progressCard(p)}
        <div class="card card-pad"><div class="section-title">${UI.icon('flag')}Upcoming milestones</div>
          <div class="list">${upcoming.length ? upcoming.map((m) => `<div class="list-item"><span class="feed-ic tone-${m.status === 'Submitted' ? 'warning' : 'info'}">${UI.icon('flag')}</span><div class="grow"><div class="fw-6 truncate" style="font-size:13px">${esc(m.title)}</div><div class="muted" style="font-size:12px">Due ${U.date(m.due)}</div></div>${UI.badge(m.status)}</div>`).join('') : `<p class="muted" style="font-size:13px">${ms.length ? 'All milestones are complete.' : 'No milestones planned yet.'}</p>`}</div></div>
      </div></div>`;
    const cv = panel.querySelector('[data-chart]');
    if (cv) {
      const by = U.countBy(tasks, (t) => t.status);
      const labels = C.TASK_STATUS.filter((s) => by[s]);
      UI.chart(cv, { type: 'doughnut', data: { labels, datasets: [{ data: labels.map((l) => by[l]) }] } });
    }
    if (client) {
      renderTickets(panel.querySelector('[data-bugs]'), { projectId: p.id, compact: true });
      const fl = panel.querySelector('[data-files]');
      if (AOS.Comm && AOS.Comm.renderFiles) AOS.Comm.renderFiles(fl, { projectId: p.id, clientId: p.clientId });
      else fl.innerHTML = filesFallback(p);
      panel.querySelector('[data-report]').onclick = () => openTicket({ p, done: () => overviewTab(panel, p) });
    }
  }

  function filesFallback(p) {
    const files = Scope.files().filter((f) => f.projectId === p.id);
    return files.length ? `<div class="list">${files.map((f) => `<div class="list-item">${UI.icon('file')}<span class="grow truncate">${esc(f.name)}</span><span class="muted">${U.fileSize(f.size)}</span></div>`).join('')}</div>` : UI.empty({ icon: 'folder-open', title: 'No files yet' });
  }

  /* milestones */
  function milestonesTab(panel, p, rerender) {
    const ms = Calc.projectMilestones(p.id).filter((m) => !Auth.is('client') || m.clientVisible).sort((a, b) => new Date(a.due) - new Date(b.due));
    const can = canEdit(p) && Auth.can('milestone.approve');
    const member = p.team.includes(Auth.empId) || can;
    panel.innerHTML = `<div class="card"><div class="card-h"><div><h3>${UI.icon('flag')}Milestones</h3><div class="sub">Approved milestones make up 30% of project progress. ${UI.tip('Team members submit a milestone when it is done; the project manager approves it.')}</div></div>${can ? `<button class="btn btn-primary btn-sm" data-add>${UI.icon('plus')}Add milestone</button>` : ''}</div>
      <div class="card-b"><div class="list">${ms.length ? ms.map((m) => `<div class="list-item">
        <span class="feed-ic tone-${m.status === 'Approved' ? 'success' : m.status === 'Submitted' ? 'warning' : 'neutral'}">${UI.icon(m.status === 'Approved' ? 'check' : 'flag')}</span>
        <div class="grow"><div class="fw-6">${esc(m.title)}</div><div class="muted" style="font-size:12px">Due ${U.date(m.due)}${m.approvedAt ? ` · Approved ${U.date(m.approvedAt)} by ${esc(Calc.person(m.approvedBy).name)}` : ''}${m.clientVisible ? '' : ' · Internal only'}</div></div>
        ${UI.badge(m.status)}
        <div class="btn-group">
          ${member && m.status === 'Pending' ? `<button class="btn btn-sm" data-ms-submit="${m.id}">${UI.icon('send')}Submit</button>` : ''}
          ${can && m.status !== 'Approved' ? `<button class="btn btn-success btn-sm" data-ms-approve="${m.id}">${UI.icon('check')}Approve</button>` : ''}
          ${can ? `<button class="btn btn-ghost btn-icon btn-sm" data-ms-menu="${m.id}" aria-label="Milestone actions">${UI.icon('ellipsis')}</button>` : ''}
        </div></div>`).join('') : UI.empty({ icon: 'flag', title: 'No milestones yet', text: 'Milestones mark key deliverables the client cares about.' })}</div></div></div>`;
    const add = panel.querySelector('[data-add]');
    if (add) add.onclick = () => msForm(p, null, rerender);
    U.on(panel, 'click', '[data-ms-submit]', (e, el) => {
      const m = S.update('milestones', el.dataset.msSubmit, { status: 'Submitted', submittedBy: Auth.actorId(), submittedAt: new Date().toISOString() }, { noSave: true });
      S.notify(S.userIdForEmployee(p.managerId), `Milestone "${m.title}" submitted for approval`, 'projects/' + p.id + '?tab=milestones', 'flag');
      UI.toast('Milestone submitted for approval.'); rerender();
    });
    U.on(panel, 'click', '[data-ms-approve]', (e, el) => {
      const m = S.update('milestones', el.dataset.msApprove, { status: 'Approved', approvedAt: new Date().toISOString(), approvedBy: Auth.actorId() }, { noSave: true });
      S.log({ type: 'milestone', text: `completed milestone "${m.title}" on ${p.name}`, projectId: p.id, clientId: p.clientId, company: true, clientVisible: !!m.clientVisible, link: 'projects/' + p.id }, { noSave: true });
      if (m.clientVisible) S.notify(S.userIdsForClient(p.clientId), `Milestone completed: ${m.title}`, 'projects/' + p.id, 'flag');
      else S.save();
      UI.toast(`Milestone approved — project progress is now <b>${Calc.progress(p)}%</b>.`); rerender();
    });
    U.on(panel, 'click', '[data-ms-menu]', (e, el) => {
      const m = S.get('milestones', el.dataset.msMenu);
      UI.menu(el, [
        { label: 'Edit milestone', icon: 'pencil', onClick: () => msForm(p, m, rerender) },
        m.status === 'Approved' && { label: 'Reopen', icon: 'rotate-ccw', onClick: () => { S.update('milestones', m.id, { status: 'Pending', approvedAt: null, approvedBy: null }); UI.toast('Milestone reopened.'); rerender(); } },
        { sep: true },
        { label: 'Delete', icon: 'trash-2', danger: true, onClick: async () => { if (await UI.confirm({ title: 'Delete milestone?', message: `"${esc(m.title)}" will be removed permanently.`, confirm: 'Delete' })) { S.remove('milestones', m.id); UI.toast('Milestone deleted.'); rerender(); } } },
      ]);
    });
  }
  function msForm(p, m, done) {
    UI.modal({
      title: m ? 'Edit milestone' : 'Add milestone', size: 'sm',
      body: `<form class="stack" style="gap:12px" id="msf">${UI.field('Title', `<input class="input" name="title" required value="${esc(m ? m.title : '')}" placeholder="e.g. Campaign live">`, { required: true })}
        ${UI.field('Due date', `<input class="input" type="date" name="due" required value="${U.ymd(m ? m.due : p.deadline)}">`, { required: true })}
        <label class="switch"><input type="checkbox" name="clientVisible" ${!m || m.clientVisible ? 'checked' : ''}>Visible to client</label></form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>Save milestone</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#msf');
        const save = () => {
          if (!UI.validate(f)) return;
          const v = UI.formValues(f);
          const data = { title: v.title, due: U.combine(v.due, '18:00'), clientVisible: v.clientVisible };
          if (m) S.update('milestones', m.id, data); else S.insert('milestones', Object.assign(data, { projectId: p.id, status: 'Pending', approvedAt: null, approvedBy: null }));
          UI.toast(m ? 'Milestone updated.' : 'Milestone added.'); close(); done();
        };
        root.querySelector('[data-ok]').onclick = save;
        f.onsubmit = (e) => { e.preventDefault(); save(); };
      },
    });
  }

  /* team */
  function teamTab(panel, p, rerender) {
    const can = canEdit(p);
    const ids = [p.managerId].concat(p.team.filter((x) => x !== p.managerId));
    panel.innerHTML = `<div class="card"><div class="card-h"><h3>${UI.icon('users')}Project team</h3>${can ? `<button class="btn btn-primary btn-sm" data-add>${UI.icon('user-plus')}Add member</button>` : ''}</div>
      <div class="card-b"><div class="list">${ids.map((id) => {
        const ts = Calc.projectTasks(p.id).filter((t) => (t.assignees || []).includes(id));
        const open = ts.filter((t) => !['Approved', 'Cancelled'].includes(t.status)).length;
        return `<div class="list-item">${UI.person(id, null, 'md')}<div class="grow"></div>
          <span class="chip">${id === p.managerId ? 'Project manager' : 'Team member'}</span>
          <span class="chip hide-sm">${open} open · ${ts.filter((t) => t.status === 'Approved').length} done</span>
          ${Auth.is('admin', 'manager') ? `<a class="btn btn-ghost btn-sm hide-sm" href="employees/${id}">Profile</a>` : ''}
          ${can && id !== p.managerId ? `<button class="btn btn-ghost btn-icon btn-sm" data-rm="${id}" aria-label="Remove ${esc(Calc.empName(id))}">${UI.icon('user-minus')}</button>` : ''}</div>`;
      }).join('')}</div></div></div>`;
    const add = panel.querySelector('[data-add]');
    if (add) add.onclick = () => {
      UI.modal({
        title: 'Add team members', size: 'sm', body: `<div class="field"><label class="label">Employees</label><div data-pk></div><span class="help">They'll be notified and can see this project.</span></div>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>Add</button>`,
        onOpen(root, close) {
          const pk = UI.picker(root.querySelector('[data-pk]'), { multiple: true, options: UI.empOptions(Calc.staff().filter((e) => !ids.includes(e.id))), placeholder: 'Search employees…' });
          root.querySelector('[data-ok]').onclick = () => {
            const add = pk.get();
            if (!add.length) { UI.toast('Select at least one employee.', 'warning'); return; }
            S.update('projects', p.id, (r) => { r.team = U.uniq(r.team.concat(add)); }, { noSave: true });
            S.notify(add.map(S.userIdForEmployee), `You were added to project "${p.name}"`, 'projects/' + p.id, 'folder-kanban');
            UI.toast(`${add.length} member(s) added.`); close(); rerender();
          };
        },
      });
    };
    U.on(panel, 'click', '[data-rm]', async (e, el) => {
      if (!await UI.confirm({ title: 'Remove from project?', message: `${esc(Calc.empName(el.dataset.rm))} will no longer see this project. Their existing tasks stay assigned.`, confirm: 'Remove' })) return;
      S.update('projects', p.id, (r) => { r.team = r.team.filter((x) => x !== el.dataset.rm); });
      UI.toast('Member removed.'); rerender();
    });
  }

  /* ---------------- tickets: bugs + feature requests ----------------
   * One `bugs` collection; kind 'Feature' marks a feature request, anything else is a bug. */
  const isFeat = (t) => Calc.isFeature(t);
  const ticketDone = (t) => ['Fixed', 'Closed', 'Released', 'Declined'].includes(t.status);
  const ticketLink = (t) => 'projects/' + t.projectId + '?tab=tickets';

  function openTicket({ p = null, ticket = null, kind = 'Bug', done } = {}) {
    const client = Auth.is('client');
    const projects = p ? [p] : Scope.projects().filter((x) => !isClosed(x));
    if (!projects.length) { UI.toast('There are no open projects to raise a ticket on.', 'warning'); return; }
    const t = ticket || {};
    let k = ticket ? (isFeat(ticket) ? 'Feature' : 'Bug') : kind;
    const body = (v) => {
      const proj = p || S.get('projects', v.projectId) || projects[0];
      const feat = k === 'Feature';
      return `${ticket ? '' : `<div class="span-2"><div class="seg" role="radiogroup" aria-label="Ticket type">
          <button type="button" role="radio" data-kind="Bug" class="${feat ? '' : 'active'}" aria-checked="${!feat}">${UI.icon('bug')}Report a bug</button>
          <button type="button" role="radio" data-kind="Feature" class="${feat ? 'active' : ''}" aria-checked="${feat}">${UI.icon('lightbulb')}Request a feature</button></div></div>`}
        ${p ? '' : UI.field('Project', `<select class="select" name="projectId" required>${UI.options(projects.map((x) => ({ value: x.id, label: x.name })), proj.id)}</select>`, { required: true, span: true })}
        ${UI.field('Title', `<input class="input" name="title" required maxlength="120" value="${esc(v.title || '')}" placeholder="${feat ? 'What would you like added?' : 'Short summary of the problem'}">`, { required: true, span: true })}
        ${UI.field(feat ? 'What do you need and why?' : 'Description', `<textarea class="textarea" name="description" placeholder="${feat ? 'Who uses it, what it should do, and why it matters…' : 'Steps to reproduce, device, screenshots…'}">${esc(v.description || '')}</textarea>`, { span: true })}
        ${feat ? UI.field('Priority', `<select class="select" name="priority">${UI.options(C.FEATURE_PRIORITY, v.priority || 'Important')}</select>`)
          : UI.field('Severity', `<select class="select" name="severity">${UI.options(C.BUG_SEVERITY, v.severity || 'Medium')}</select>`)}
        ${client ? '' : UI.field('Assignee', `<select class="select" name="assigneeId">${UI.options(UI.empOptions(Calc.staff().filter((e) => proj.team.includes(e.id) || e.id === proj.managerId)), v.assigneeId || '', 'Unassigned')}</select>`)}
        ${!client && feat ? UI.field('Target version', `<input class="input" name="targetVersion" value="${esc(v.targetVersion || '')}" placeholder="e.g. v1.3.0">`) : ''}
        ${!client && feat ? UI.field('Reply to client', `<textarea class="textarea" name="reply" rows="2" placeholder="Decision, timeline or quote — visible to the client">${esc(v.reply || '')}</textarea>`, { span: true }) : ''}
        ${client ? '' : `<div class="span-2"><label class="switch"><input type="checkbox" name="clientVisible" ${v.clientVisible !== false ? 'checked' : ''}>Visible to client ${UI.tip('Internal tickets never appear in the client portal.')}</label></div>`}`;
    };
    UI.modal({
      title: ticket ? `Edit ${isFeat(ticket) ? 'feature request' : 'bug'}` : 'New ticket', size: 'md',
      desc: client && !ticket ? 'Report something that is broken, or ask for something new. The project team is notified right away.' : '',
      body: `<form class="form-grid" id="tkf">${body(t)}</form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${ticket ? 'Save' : 'Submit ticket'}</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#tkf');
        U.on(f, 'click', '[data-kind]', (e, el) => { const keep = UI.formValues(f); k = el.dataset.kind; f.innerHTML = body(Object.assign({}, t, keep)); });
        root.querySelector('[data-ok]').onclick = () => {
          if (!UI.validate(f)) return;
          const v = UI.formValues(f);
          const proj = p || S.get('projects', v.projectId);
          delete v.projectId;
          if (ticket) { S.update('bugs', ticket.id, v); UI.toast('Ticket updated.'); close(); if (done) done(); return; }
          const feat = k === 'Feature';
          const rec = S.insert('bugs', Object.assign({ kind: feat ? 'Feature' : 'Bug', projectId: proj.id, status: feat ? 'Requested' : 'Open', reportedBy: Auth.actorId(), assigneeId: v.assigneeId || null }, v, { clientVisible: client ? true : v.clientVisible }), { noSave: true });
          const what = feat ? 'feature request' : `${rec.severity.toLowerCase()} bug`;
          S.log({ type: 'bug', text: `raised ${feat ? 'feature request' : 'bug'} "${rec.title}"`, projectId: proj.id, clientId: proj.clientId, link: ticketLink(rec), clientVisible: false }, { noSave: true });
          S.notify([S.userIdForEmployee(proj.managerId), rec.assigneeId && S.userIdForEmployee(rec.assigneeId)], `New ${what} on ${proj.name}: ${rec.title}`, ticketLink(rec), feat ? 'lightbulb' : 'bug');
          UI.toast(client ? 'Thanks — your ticket was sent to the team.' : 'Ticket created.'); close(); if (done) done();
        };
      },
    });
  }

  /** Ask for the reason before declining a feature request (the client sees it). */
  function declineReason(t, cb) {
    let reason = null;
    UI.modal({
      title: 'Decline feature request', size: 'sm',
      body: `<form id="dcf">${UI.field('Reason (shown to the client)', `<textarea class="textarea" name="reply" required placeholder="e.g. Outside the agreed scope — we can quote it as a change order.">${esc(t.reply || '')}</textarea>`)}</form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-danger" data-ok>Decline</button>`,
      onOpen(root, close) { root.querySelector('[data-ok]').onclick = () => { const f = root.querySelector('#dcf'); if (!UI.validate(f)) return; reason = f.reply.value.trim(); close(); }; },
      onClose() { cb(reason); },
    });
  }

  function setTicketStatus(t, status, after) {
    const apply = (reply) => {
      const p = S.get('projects', t.projectId);
      const done = ['Fixed', 'Closed', 'Released'].includes(status);
      S.update('bugs', t.id, Object.assign({ status, fixedAt: done ? new Date().toISOString() : null }, reply ? { reply } : {}), { noSave: true });
      if (status === 'Fixed' || status === 'Released') S.log({ type: 'bug', text: `${status === 'Fixed' ? 'fixed bug' : 'shipped feature'} "${t.title}"`, projectId: p.id, clientId: p.clientId, clientVisible: !!t.clientVisible, link: ticketLink(t) }, { noSave: true });
      if (t.clientVisible) S.notify(S.userIdsForClient(p.clientId), `Your ticket "${t.title}" is now ${status}`, ticketLink(t), isFeat(t) ? 'lightbulb' : 'bug');
      else S.save();
      UI.toast(`Ticket marked <b>${esc(status)}</b>.`); after();
    };
    if (status === 'Declined') declineReason(t, (r) => (r ? apply(r) : after()));
    else apply();
  }

  /** Ticket list. projectId → one project; otherwise every ticket in scope (shows project names). */
  function renderTickets(panel, { projectId = null, compact = false } = {}) {
    const client = Auth.is('client');
    const st = { kind: '', open: !compact && !projectId };
    const draw = () => {
      const all = Scope.bugs().filter((t) => !projectId || t.projectId === projectId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const list = all.filter((t) => (!st.kind || (st.kind === 'Feature') === isFeat(t)) && (!st.open || !ticketDone(t)));
      const canChange = (t) => { const p = S.get('projects', t.projectId); return !client && p && (canEdit(p) || t.assigneeId === Auth.empId); };
      const row = (t) => {
        const feat = isFeat(t), rel = t.releaseId && S.get('releases', t.releaseId);
        return `<div class="list-item" style="align-items:flex-start">
        <span class="feed-ic tone-${feat ? 'purple' : UI.toneOf(t.severity)}" style="margin-top:2px">${UI.icon(feat ? 'lightbulb' : 'bug')}</span>
        <div class="grow" style="min-width:0"><div class="fw-6">${esc(t.title)} <span class="muted" style="font-weight:400;font-size:12px">${t.id} · ${feat ? 'Feature request' : 'Bug'}</span></div>
          ${t.description ? `<div class="text-2" style="font-size:12.5px">${esc(t.description)}</div>` : ''}
          ${feat && t.reply ? `<div style="font-size:12.5px;margin-top:4px;padding:6px 10px;border-left:3px solid var(--primary);background:var(--surface-3);border-radius:4px">${UI.icon('reply', 'ico-xs')} <b>Agency reply:</b> ${esc(t.reply)}</div>` : ''}
          <div class="muted" style="font-size:12px;margin-top:3px">${UI.badge(feat ? t.priority : t.severity, null, { noDot: true })}${projectId ? '' : ` · <a href="${ticketLink(t)}">${esc(Calc.projectName(t.projectId))}</a>`} · Raised by ${esc(Calc.person(t.reportedBy).name)} ${U.ago(t.createdAt)}
            ${rel ? ` · ${UI.icon('rocket', 'ico-xs')} Shipped in <a href="projects/${t.projectId}?tab=releases"><b>${esc(rel.version)}</b></a>` : t.targetVersion && !ticketDone(t) ? ` · Target ${esc(t.targetVersion)}` : ''}
            ${client ? '' : ` · ${t.assigneeId ? 'Assigned to ' + esc(Calc.empName(t.assigneeId)) : 'Unassigned'}${t.clientVisible ? '' : ' · <b>Internal</b>'}`}</div></div>
        ${canChange(t) ? `<select class="select input-sm" style="width:auto" data-tstatus="${t.id}" aria-label="Ticket status">${UI.options(feat ? C.FEATURE_STATUS : C.BUG_STATUS, t.status)}</select><button class="btn btn-ghost btn-icon btn-sm" data-tedit="${t.id}" aria-label="Edit ticket">${UI.icon('pencil')}</button>` : UI.badge(t.status)}
      </div>`;
      };
      const chip = (v, label, n) => `<button class="chip chip-btn ${st.kind === v ? 'active' : ''}" data-kind="${v}">${label} <b>${n}</b></button>`;
      const filters = `<div class="row wrap" style="gap:6px;margin-bottom:10px">${chip('', 'All', all.length)}${chip('Bug', 'Bugs', all.filter((t) => !isFeat(t)).length)}${chip('Feature', 'Feature requests', all.filter(isFeat).length)}
        <label class="switch" style="margin-left:auto;font-size:12.5px"><input type="checkbox" data-open ${st.open ? 'checked' : ''}>Open only</label></div>`;
      const html = list.length ? `<div class="list">${list.map(row).join('')}</div>`
        : UI.empty({ icon: 'ticket', title: all.length ? 'No tickets match' : 'No tickets yet', text: client ? 'Something broken or missing? Use “New ticket”.' : 'Bugs and feature requests from the team and the client appear here.' });
      panel.innerHTML = compact ? html : `<div class="card"><div class="card-h"><h3>${UI.icon('ticket')}Tickets</h3>${Auth.can('bug.create') ? `<button class="btn btn-primary btn-sm" data-add>${UI.icon('plus')}New ticket</button>` : ''}</div><div class="card-b">${filters}${html}</div></div>`;
      const add = panel.querySelector('[data-add]');
      if (add) add.onclick = () => openTicket({ p: projectId ? S.get('projects', projectId) : null, done: draw });
    };
    U.on(panel, 'click', '[data-kind]', (e, el) => { st.kind = el.dataset.kind; draw(); });
    U.on(panel, 'change', '[data-open]', (e, el) => { st.open = el.checked; draw(); });
    U.on(panel, 'change', '[data-tstatus]', (e, el) => setTicketStatus(S.get('bugs', el.dataset.tstatus), el.value, draw));
    U.on(panel, 'click', '[data-tedit]', (e, el) => { const t = S.get('bugs', el.dataset.tedit); openTicket({ p: S.get('projects', t.projectId), ticket: t, done: draw }); });
    draw();
  }

  function ticketsPage(el) { renderTickets(el); }

  /* ---------------- releases (software projects) ---------------- */
  const slug = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  /** Download/open link for a release. No real build hosting in the demo → a small placeholder file. */
  function releaseLink(p, r, cls = 'btn btn-sm') {
    if (r.url) return `<a class="${cls}" href="${esc(r.url)}" target="_blank" rel="noopener" data-external>${UI.icon(r.platform === 'Web' ? 'external-link' : 'download')}${r.platform === 'Web' ? 'Open' : 'Get build'}</a>`;
    if (r.platform === 'Web') return p.liveUrl ? `<a class="${cls}" href="${esc(p.liveUrl)}" target="_blank" rel="noopener" data-external>${UI.icon('external-link')}Open</a>` : '';
    const body = encodeURIComponent(`${p.name} ${r.version} (${r.platform})\nDemo build placeholder — real builds are attached by the project team.\n\n${r.notes || ''}`);
    return `<a class="${cls}" href="data:text/plain;charset=utf-8,${body}" download="${slug(p.name)}-${slug(r.version)}-${slug(r.platform)}.txt">${UI.icon('download')}Download</a>`;
  }

  function releasesTab(panel, p, rerender) {
    const client = Auth.is('client');
    const rel = Calc.releases(p.id);
    const can = !client && canEdit(p) && Auth.can('release.manage');
    const web = p.delivery !== 'app';
    const shipped = (r) => Scope.bugs().filter((t) => t.releaseId === r.id);
    const ext = (url, label, icon, cls) => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener" data-external>${UI.icon(icon)}${label}</a>`;
    let top;
    if (web) {
      const cur = rel[0];
      top = `<div class="card card-pad"><div class="row between wrap" style="gap:14px;align-items:center">
        <div style="min-width:0"><div class="section-title" style="margin-bottom:6px">${UI.icon('globe')}Live site</div>
          ${p.liveUrl ? `<a class="fw-6 truncate" href="${esc(p.liveUrl)}" target="_blank" rel="noopener" data-external style="font-size:15px;display:block">${esc(p.liveUrl.replace(/^https?:\/\//, ''))}</a>` : '<div class="fw-6">Not live yet</div>'}
          <div class="muted" style="font-size:12.5px;margin-top:4px">${cur ? `Current version <b>${esc(cur.version)}</b> · deployed ${U.date(cur.date)}` : 'No deployments yet'}${p.stagingUrl ? ` · Staging: <a href="${esc(p.stagingUrl)}" target="_blank" rel="noopener" data-external>${esc(p.stagingUrl.replace(/^https?:\/\//, ''))}</a>` : ''}</div></div>
        <div class="btn-group">${p.stagingUrl ? ext(p.stagingUrl, 'Open staging', 'flask-conical', 'btn') : ''}${p.liveUrl ? ext(p.liveUrl, 'Open live site', 'external-link', 'btn btn-primary') : ''}</div></div></div>`;
    } else {
      const latest = U.uniq(rel.map((r) => r.platform)).map((pf) => rel.find((r) => r.platform === pf));
      top = latest.length ? `<div class="grid grid-12">${latest.map((r) => `<div class="card card-pad col-6"><div class="row between" style="align-items:flex-start;gap:12px">
          <div><div class="section-title" style="margin-bottom:6px">${UI.icon(r.platform === 'Android' ? 'smartphone' : r.platform === 'iOS' ? 'tablet-smartphone' : 'monitor')}${esc(r.platform)} · latest</div>
            <div style="font-size:20px;font-weight:700">${esc(r.version)}</div>
            <div class="muted" style="font-size:12.5px">${U.date(r.date)}${r.size ? ' · ' + U.fileSize(r.size) : ''}</div></div>
          ${releaseLink(p, r, 'btn btn-primary')}</div>
          ${r.notes ? `<p class="text-2" style="font-size:12.5px;margin-top:10px">${esc(r.notes)}</p>` : ''}</div>`).join('')}</div>`
        : `<div class="card card-pad">${UI.empty({ icon: 'package', title: 'No builds yet', text: can ? 'Publish the first build with “New release”.' : 'Your team will publish builds here for you to download.' })}</div>`;
    }
    panel.innerHTML = `<div class="stack">${top}
      <div class="card"><div class="card-h"><h3>${UI.icon('history')}${web ? 'Deployment history' : 'All versions'}</h3><div class="btn-group">${can && web ? `<button class="btn btn-sm" data-links>${UI.icon('link')}Edit links</button>` : ''}${can ? `<button class="btn btn-primary btn-sm" data-new>${UI.icon('rocket')}New release</button>` : ''}</div></div>
        <div class="card-b">${rel.length ? `<div class="list">${rel.map((r, i) => {
          const feats = shipped(r);
          return `<div class="list-item" style="align-items:flex-start">
            <span class="feed-ic tone-${i === 0 ? 'success' : 'neutral'}" style="margin-top:2px">${UI.icon('tag')}</span>
            <div class="grow" style="min-width:0"><div class="fw-6">${esc(r.version)} ${web ? '' : `<span class="chip">${esc(r.platform)}</span>`} ${i === 0 || (!web && rel.find((x) => x.platform === r.platform) === r) ? UI.badge('Latest', 'success') : ''}</div>
              <div class="text-2" style="font-size:12.5px">${esc(r.notes || '')}</div>
              ${feats.length ? `<div style="font-size:12px;margin-top:3px">${UI.icon('lightbulb', 'ico-xs')} Delivers: ${feats.map((t) => esc(t.title)).join(', ')}</div>` : ''}
              <div class="muted" style="font-size:12px;margin-top:3px">${U.date(r.date)}${r.size ? ' · ' + U.fileSize(r.size) : ''}${client ? '' : ' · by ' + esc(Calc.empName(r.createdBy))}</div></div>
            ${web ? '' : releaseLink(p, r)}</div>`;
        }).join('')}</div>` : UI.empty({ icon: 'history', title: 'No releases yet' })}</div></div></div>`;
    const q = (x) => panel.querySelector(x);
    if (q('[data-links]')) q('[data-links]').onclick = () => openForm({ project: p });
    if (q('[data-new]')) q('[data-new]').onclick = () => releaseForm(p, rerender);
  }

  function releaseForm(p, done) {
    const web = p.delivery !== 'app';
    const open = Scope.bugs().filter((t) => t.projectId === p.id && isFeat(t) && !ticketDone(t));
    UI.modal({
      title: `New release — ${p.name}`, size: 'md',
      desc: web ? 'Record a deployment. The client sees it in their portal.' : 'Publish a build. It becomes the latest download for its platform; older builds stay in the history.',
      body: `<form class="form-grid" id="rlf">
        ${UI.field('Version', `<input class="input" name="version" required placeholder="v1.3.0" pattern="v?\\d+(\\.\\d+){0,3}.*">`, { required: true })}
        ${UI.field('Release date', `<input class="input" type="date" name="date" required value="${U.ymd(new Date())}">`, { required: true })}
        ${web ? '' : UI.field('Platform', `<select class="select" name="platform">${UI.options(C.APP_PLATFORMS)}</select>`)}
        ${web ? '' : UI.field('Build file', `<input class="input" type="file" name="build">`, { help: 'Demo: only the file name and size are kept.' })}
        ${web ? '' : UI.field('Download link (optional)', `<input class="input" type="url" name="url" placeholder="https://… (store, TestFlight, drive)">`, { span: true })}
        ${UI.field('Release notes', `<textarea class="textarea" name="notes" required placeholder="What changed in this version?"></textarea>`, { required: true, span: true })}
        ${open.length ? UI.field('Delivers these feature requests', `<div class="stack" style="gap:6px">${open.map((t) => `<label class="switch"><input type="checkbox" name="ships[]" value="${t.id}">${esc(t.title)} <span class="muted">${t.id}</span></label>`).join('')}</div>`, { span: true, help: 'Ticked requests are marked Released and the client is told which version has them.' }) : ''}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('rocket')}Publish release</button>`,
      onOpen(root, close) {
        root.querySelector('[data-ok]').onclick = () => {
          const f = root.querySelector('#rlf');
          if (!UI.validate(f)) return;
          const v = UI.formValues(f), file = f.build && f.build.files[0];
          const r = S.insert('releases', { projectId: p.id, version: v.version.startsWith('v') ? v.version : 'v' + v.version, platform: web ? 'Web' : v.platform, date: U.combine(v.date, '12:00'), notes: v.notes, url: v.url || '', size: file ? file.size : 0, fileName: file ? file.name : '', createdBy: Auth.empId }, { noSave: true });
          (v.ships || []).forEach((id) => S.update('bugs', id, (t) => { t.status = 'Released'; t.releaseId = r.id; t.fixedAt = r.date; t.reply = t.reply || `Shipped in ${r.version}.`; }, { noSave: true }));
          S.log({ type: 'project', text: `released ${r.version}${web ? '' : ' (' + r.platform + ')'} of "${p.name}"`, projectId: p.id, clientId: p.clientId, company: true, clientVisible: true, link: 'projects/' + p.id + '?tab=releases' }, { noSave: true });
          S.notify(S.userIdsForClient(p.clientId), `${p.name} ${r.version} is ${web ? 'live' : 'ready to download'}`, 'projects/' + p.id + '?tab=releases', 'rocket');
          UI.toast(`Release <b>${esc(r.version)}</b> published.`); close(); done();
        };
      },
    });
  }

  /* discussions: inline project thread */
  function discussionTab(panel, p) {
    let th = S.all('threads').find((t) => t.kind === 'internal' && t.type === 'project' && t.projectId === p.id);
    const draw = () => {
      const msgs = th ? th.messages : [];
      panel.innerHTML = `<div class="card"><div class="card-h"><div><h3>${UI.icon('messages-square')}Team discussion</h3><div class="sub">Internal — never visible to the client.</div></div>${th && AOS.Router.match('messages/' + th.id) ? `<a class="btn btn-sm" href="messages/${th.id}">Open in Communication</a>` : ''}</div>
        <div class="card-b"><div class="stack" style="gap:12px;max-height:420px;overflow-y:auto" data-msgs>${msgs.length ? msgs.map((m) => `<div class="row" style="align-items:flex-start;gap:10px">${UI.avatarOf(m.from, 'sm')}<div class="grow"><div style="font-size:12.5px"><b>${esc(Calc.person(m.from).name)}</b> <span class="muted">${U.ago(m.ts)}</span></div><div class="text-2" style="white-space:pre-wrap">${esc(m.text)}</div></div></div>`).join('') : UI.empty({ icon: 'message-circle', title: 'No discussion yet', text: 'Start the conversation with your team.' })}</div>
        <form class="row" style="margin-top:14px;align-items:flex-end" data-form><textarea class="textarea" name="text" rows="2" style="min-height:44px" placeholder="Write a message to the team…" required aria-label="Message"></textarea><button class="btn btn-primary" type="submit">${UI.icon('send')}Send</button></form></div></div>`;
      const box = panel.querySelector('[data-msgs]'); box.scrollTop = box.scrollHeight;
      const f = panel.querySelector('[data-form]');
      f.text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } });
      f.onsubmit = (e) => {
        e.preventDefault();
        const text = f.text.value.trim(); if (!text) return;
        if (!th) th = S.insert('threads', { kind: 'internal', type: 'project', title: p.name, projectId: p.id, clientId: p.clientId, participants: U.uniq([p.managerId].concat(p.team)), messages: [] }, { noSave: true });
        th.messages.push({ id: U.uid('m'), from: Auth.actorId(), text, ts: new Date().toISOString(), kind: 'text' });
        th.updatedAt = new Date().toISOString();
        S.notify(th.participants.filter((x) => x !== Auth.empId).map(S.userIdForEmployee), `${Auth.user.name} in ${p.name}: ${text.slice(0, 60)}`, 'projects/' + p.id + '?tab=discussions', 'message-square');
        draw();
      };
    };
    draw();
  }

  function activityTab(panel, p) {
    const acts = S.all('activities').filter((a) => a.projectId === p.id && (!Auth.is('client') || a.clientVisible)).sort((a, b) => new Date(b.ts) - new Date(a.ts));
    panel.innerHTML = `<div class="card card-pad">${acts.length ? acts.map((a) => AOS.Feed && AOS.Feed.item ? AOS.Feed.item(a) : `<div class="feed-item">${UI.avatarOf(a.actorId)}<div class="body"><b>${esc(Calc.person(a.actorId).name)}</b> ${esc(a.text)}<div class="meta">${U.ago(a.ts)}</div></div></div>`).join('') : UI.empty({ icon: 'activity', title: 'No activity yet' })}</div>`;
  }

  function detailPage(el, params) {
    const p = Scope.projects().find((x) => x.id === params.id);
    if (!p) {
      const exists = S.get('projects', params.id);
      el.innerHTML = UI.empty({ icon: exists ? 'lock' : 'folder-x', title: exists ? 'You don\'t have access to this project' : 'Project not found', text: exists ? (Auth.is('client') ? 'This project is not part of your account.' : 'Ask your manager to add you to the project team.') : `No project with ID ${esc(params.id)}.`, action: '<a class="btn btn-primary" href="projects">Back to projects</a>' });
      return;
    }
    const client = Auth.is('client');
    const rerender = () => AOS.Router.reload();
    const editable = canEdit(p);
    el.innerHTML = UI.pageHeader({
      crumbs: [{ label: 'Projects', href: 'projects' }, { label: p.id }],
      title: p.name,
      desc: `${client ? esc(Calc.clientName(p.clientId)) : `<a href="clients/${p.clientId}">${esc(Calc.clientName(p.clientId))}</a>`} · ${esc(p.category)} &nbsp;${UI.badge(p.status)} ${UI.badge(p.priority)}`,
      actions: (editable ? `<button class="btn" data-status>${UI.icon('arrow-right-left')}Change status</button><button class="btn" data-edit>${UI.icon('pencil')}Edit</button>` : '') +
        (Auth.can('task.create') && editable ? `<button class="btn btn-primary" data-addtask>${UI.icon('plus')}Add task</button>` : ''),
    }) + '<div data-tabs></div>';
    const tasks = Calc.projectTasks(p.id);
    const sw = Calc.isSoftware(p);
    const openTickets = Scope.bugs().filter((b) => b.projectId === p.id && !ticketDone(b)).length;
    const contracts = AOS.Contracts ? AOS.Contracts.forProject(p.id) : [];
    const releasesT = sw && { id: 'releases', label: p.delivery === 'app' ? 'Downloads' : 'Releases', icon: p.delivery === 'app' ? 'download' : 'rocket', count: Calc.releases(p.id).length, render: (pn) => releasesTab(pn, p, rerender) };
    const ticketsT = { id: 'tickets', label: 'Tickets', icon: 'ticket', count: openTickets, render: (pn) => renderTickets(pn, { projectId: p.id }) };
    const contractsT = (Auth.is('admin') || (client && contracts.length)) && AOS.Contracts && { id: 'contracts', label: 'Contracts', icon: 'file-signature', count: contracts.length, render: (pn) => AOS.Contracts.renderList(pn, { clientId: p.clientId, projectId: p.id }) };
    const tabs = (client ? [
      { id: 'overview', label: 'Overview', icon: 'layout-dashboard', render: (pn) => overviewTab(pn, p) },
      releasesT,
      { id: 'milestones', label: 'Milestones', icon: 'flag', count: Calc.projectMilestones(p.id).filter((m) => m.clientVisible).length, render: (pn) => milestonesTab(pn, p, rerender) },
      ticketsT, contractsT,
    ] : [
      { id: 'overview', label: 'Overview', icon: 'layout-dashboard', render: (pn) => overviewTab(pn, p) },
      { id: 'tasks', label: Auth.is('employee') ? 'My tasks' : 'Tasks', icon: 'list-checks', count: Auth.is('employee') ? tasks.filter((t) => (t.assignees || []).includes(Auth.empId)).length : tasks.length, render: (pn) => AOS.Tasks && AOS.Tasks.renderList ? AOS.Tasks.renderList(pn, { projectId: p.id }) : (pn.innerHTML = UI.empty({ title: 'Tasks module unavailable' })) },
      { id: 'milestones', label: 'Milestones', icon: 'flag', count: Calc.projectMilestones(p.id).length, render: (pn) => milestonesTab(pn, p, rerender) },
      releasesT,
      { id: 'team', label: 'Team', icon: 'users', count: U.uniq(p.team.concat(p.managerId)).length, render: (pn) => teamTab(pn, p, rerender) },
      ticketsT,
      { id: 'files', label: 'Files', icon: 'folder-open', render: (pn) => AOS.Comm && AOS.Comm.renderFiles ? AOS.Comm.renderFiles(pn, { projectId: p.id, clientId: p.clientId }) : (pn.innerHTML = `<div class="card card-pad">${filesFallback(p)}</div>`) },
      contractsT,
      { id: 'discussions', label: 'Discussions', icon: 'messages-square', render: (pn) => discussionTab(pn, p) },
      { id: 'activity', label: 'Activity', icon: 'activity', render: (pn) => activityTab(pn, p) },
    ]).filter(Boolean);
    UI.tabs(el.querySelector('[data-tabs]'), { tabs, key: 'tab' });
    const q = (s) => el.querySelector(s);
    if (q('[data-edit]')) q('[data-edit]').onclick = () => openForm({ project: p });
    if (q('[data-status]')) q('[data-status]').onclick = (e) => statusMenu(e.currentTarget, p, rerender);
    if (q('[data-addtask]')) q('[data-addtask]').onclick = () => AOS.Tasks.openForm({ projectId: p.id, onSave: rerender });
  }

  AOS.Router.register('projects', { title: 'Projects', roles: ['admin', 'manager', 'employee', 'client'], render: listPage });
  AOS.Router.register('projects/:id', { title: (pr) => (S.get('projects', pr.id) || {}).name || 'Project', roles: ['admin', 'manager', 'employee', 'client'], render: detailPage });

  AOS.Router.register('tickets', { title: 'Tickets', roles: ['admin', 'manager', 'employee', 'client'], render: ticketsPage });

  AOS.Projects = { renderList, openForm, setStatus, PROGRESS_TIP, openTicket, releaseLink };
})(window.AOS);
