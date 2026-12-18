/* Maxagency OS — Task management: list (table/kanban), form, detail, submit → review → approve workflow. */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, C = AOS.C, Calc = AOS.Calc, UI = AOS.UI, Auth = AOS.Auth, Scope = AOS.Scope, esc = U.esc;
  const now = () => new Date().toISOString();
  const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

  /* ---------------- permissions ---------------- */
  const isAssignee = (t) => (t.assignees || []).includes(Auth.empId);
  const canReview = (t) => Auth.can('task.approve') && (Auth.is('admin') || t.managerId === Auth.empId || (Calc.project(t.projectId) || {}).managerId === Auth.empId);
  const isOpen = (t) => !['Approved', 'Cancelled'].includes(t.status);
  /** statuses current user may move a task to (used by kanban drag & drop) */
  function allowedTargets(t) {
    if (canReview(t)) return C.TASK_STATUS.filter((s) => s !== t.status);
    if (isAssignee(t)) {
      if (['Created', 'Assigned', 'Rework'].includes(t.status)) return ['In Progress', 'Submitted'];
      if (t.status === 'In Progress') return ['Submitted'];
    }
    return [];
  }

  function history(t, status, note) { t.history = t.history || []; t.history.push({ ts: now(), by: Auth.actorId(), status, note: note || '' }); }
  const notifyAssignees = (t, text, icon) => S.notify((t.assignees || []).filter((x) => x !== Auth.empId).map(S.userIdForEmployee), text, 'tasks/' + t.id, icon);
  const logTask = (t, text, extra = {}) => S.log(Object.assign({ type: 'task', text, taskId: t.id, projectId: t.projectId, clientId: t.clientId, link: 'tasks/' + t.id }, extra), { noSave: true });

  /* ---------------- workflow actions ---------------- */
  function setStatus(id, status, note) {
    const t = S.update('tasks', id, (r) => { r.status = status; history(r, status, note); }, { noSave: true });
    if (status === 'In Progress') logTask(t, `started working on "${t.title}"`);
    if (status === 'Under Review') notifyAssignees(t, `"${t.title}" is now under review`, 'eye');
    S.save();
    UI.toast(`Task moved to <b>${esc(status)}</b>.`);
    return t;
  }

  function approve(id) {
    const t = S.get('tasks', id);
    if (!t || !canReview(t)) { UI.toast('Only the task manager can approve this task.', 'error'); return; }
    S.update('tasks', id, (r) => { r.status = 'Approved'; r.completedAt = now(); history(r, 'Approved'); }, { noSave: true });
    logTask(t, `approved "${t.title}"`, { company: true });
    (t.assignees || []).forEach((emp) => logTask(t, `completed "${t.title}"`, { actorId: emp }));
    notifyAssignees(t, `Your task "${t.title}" was approved 🎉`, 'check-circle-2');
    const p = Calc.project(t.projectId);
    UI.toast(`Task approved. ${p ? `<b>${esc(p.name)}</b> is now <b>${Calc.progress(p)}%</b> complete.` : ''}`);
    AOS.Router.reload();
  }

  async function requestRework(id) {
    const t = S.get('tasks', id);
    if (!t || !canReview(t)) { UI.toast('Only the task manager can request rework.', 'error'); return; }
    const reason = await UI.prompt({ title: 'Request corrections', label: 'What needs to change?', placeholder: 'Be specific so the assignee can fix it quickly', multiline: true, confirm: 'Send back for rework' });
    if (!reason) return;
    S.update('tasks', id, (r) => {
      r.status = 'Rework'; r.reworkCount = (r.reworkCount || 0) + 1; history(r, 'Rework', reason);
      r.comments.push({ id: U.uid('c'), by: Auth.actorId(), text: 'Rework requested: ' + reason, ts: now(), internal: true });
    }, { noSave: true });
    logTask(t, `requested rework on "${t.title}"`);
    notifyAssignees(t, `Rework requested on "${t.title}"`, 'rotate-ccw');
    UI.toast('Task sent back for rework.', 'info');
    AOS.Router.reload();
  }

  async function cancel(id) {
    const t = S.get('tasks', id);
    if (!await UI.confirm({ title: 'Cancel this task?', message: `"${esc(t.title)}" will be cancelled and excluded from project progress.`, confirm: 'Cancel task' })) return;
    S.update('tasks', id, (r) => { r.status = 'Cancelled'; history(r, 'Cancelled'); }, { noSave: true });
    notifyAssignees(t, `Task "${t.title}" was cancelled`, 'x-circle');
    UI.toast('Task cancelled.', 'info');
    AOS.Router.reload();
  }

  function openSubmit(id) {
    const t = S.get('tasks', id);
    if (!t) return;
    if (!isAssignee(t) && !canReview(t)) { UI.toast('Only assignees can submit this task.', 'error'); return; }
    UI.modal({
      title: 'Submit work for review', desc: esc(t.title), size: 'md',
      body: `<form class="form-grid" id="sbf">
        ${UI.field('What did you complete?', `<textarea class="textarea" name="note" required placeholder="Summary of the work and anything the reviewer should check">${esc(t.submission && t.status === 'Rework' ? '' : '')}</textarea>`, { required: true, span: true })}
        ${UI.field('Link to work (optional)', `<input class="input" type="url" name="link" placeholder="https://drive.google.com/…">`, { help: 'Drive / Figma / staging URL' })}
        ${UI.field('Actual time spent (hours)', `<input class="input" type="number" name="actualHours" min="0" step="0.5" required value="${t.actualHours || ''}" placeholder="e.g. 6">`, { required: true, help: `Estimate was ${t.estHours || 0}h` })}
        ${UI.field('Attachment (optional)', `<input class="input" type="file" name="file">`, { span: true })}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('send')}Submit for review</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#sbf');
        root.querySelector('[data-ok]').onclick = async () => {
          if (!UI.validate(f)) return;
          const v = UI.formValues(f);
          const file = f.file.files[0] ? await UI.readFile(f.file.files[0]) : null;
          S.update('tasks', id, (r) => {
            r.status = 'Submitted'; r.actualHours = Number(v.actualHours) || 0;
            r.submission = { note: v.note, link: v.link, ts: now(), by: Auth.actorId() };
            if (file) r.attachments.push(Object.assign({ id: U.uid('at'), by: Auth.actorId(), ts: now() }, file));
            history(r, 'Submitted', v.note);
          }, { noSave: true });
          logTask(t, `submitted "${t.title}" for review`);
          S.notify(S.userIdForEmployee(t.managerId), `${Auth.user.name} submitted "${t.title}" for review`, 'tasks/' + id, 'user-check');
          UI.toast('Submitted! Your manager has been notified.');
          close(); AOS.Router.reload();
        };
      },
    });
  }

  function openReassign(id) {
    const t = S.get('tasks', id);
    UI.modal({
      title: 'Reassign task', desc: esc(t.title), size: 'sm',
      body: `<div class="field"><label class="label">Assignees</label><div data-pk></div></div>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>Save</button>`,
      onOpen(root, close) {
        const pk = UI.picker(root.querySelector('[data-pk]'), { multiple: true, options: assigneeOptions(t.projectId), value: t.assignees });
        root.querySelector('[data-ok]').onclick = () => {
          const ids = pk.get();
          if (!ids.length) { UI.toast('Choose at least one assignee.', 'warning'); return; }
          const added = ids.filter((x) => !t.assignees.includes(x));
          S.update('tasks', id, (r) => { r.assignees = ids; if (r.status === 'Created') r.status = 'Assigned'; history(r, r.status, 'Reassigned to ' + ids.map(Calc.empName).join(', ')); }, { noSave: true });
          if (added.length) { logTask(t, `assigned "${t.title}" to ${added.map(Calc.empName).join(', ')}`); S.notify(added.map(S.userIdForEmployee), `New task assigned: "${t.title}"`, 'tasks/' + id, 'clipboard-list'); }
          else S.save();
          UI.toast('Assignees updated.'); close(); AOS.Router.reload();
        };
      },
    });
  }

  /* ---------------- form ---------------- */
  function assigneeOptions(projectId) {
    const p = Calc.project(projectId);
    const team = p ? p.team : [];
    return Calc.staff().sort((a, b) => team.includes(b.id) - team.includes(a.id)).map((e) => ({ value: e.id, label: e.name, sub: e.designation + (team.includes(e.id) ? ' · Project team' : ''), avatar: e.id }));
  }

  function openForm({ task = null, projectId = '', onSave } = {}) {
    if (!Auth.can('task.create')) { UI.toast('You do not have permission to create tasks.', 'error'); return; }
    const t = task || {};
    const projects = Scope.projects().filter((p) => p.status !== 'Cancelled' || p.id === t.projectId);
    const pOpts = projects.map((p) => ({ value: p.id, label: p.name, sub: Calc.clientName(p.clientId) + ' · ' + p.status }));
    const mOpts = S.where('employees', (e) => ['manager', 'admin'].includes(e.role) && e.status !== 'Inactive').map((e) => ({ value: e.id, label: e.name, sub: e.designation, avatar: e.id }));
    UI.modal({
      title: task ? 'Edit task' : 'Create task', size: 'lg', desc: task ? esc(t.id) : 'Assigning a task notifies the employee instantly.',
      body: `<form class="form-grid" id="tkf" novalidate>
        ${UI.field('Task title', `<input class="input" name="title" required maxlength="120" value="${esc(t.title || '')}" placeholder="e.g. Design 6 festive Instagram posts">`, { required: true, span: true })}
        ${UI.field('Description', `<textarea class="textarea" name="description" placeholder="What needs to be delivered, references, acceptance criteria">${esc(t.description || '')}</textarea>`, { span: true })}
        ${UI.field('Project', `<div data-pk="project" data-required="Please choose a project."></div>`, { required: true, help: '<span data-client>Client is set automatically from the project.</span>' })}
        ${UI.field('Assigned manager', `<div data-pk="manager" data-required="Please choose a manager."></div>`, { required: true })}
        ${UI.field('Assign employee(s)', `<div data-pk="assignees"></div>`, { span: true, tip: 'Project team members are listed first. Several people can share one task.' })}
        ${UI.field('Start date', `<input class="input" type="date" name="startDate" required value="${U.ymd(t.startDate) || U.ymd(new Date())}">`, { required: true })}
        ${UI.field('Deadline', `<input class="input" type="date" name="deadline" required value="${U.ymd(t.deadline) || U.ymd(U.rel(5))}">`, { required: true })}
        ${UI.field('Priority', `<select class="select" name="priority">${UI.options(C.PRIORITY, t.priority || 'Medium')}</select>`)}
        ${UI.field('Estimated hours', `<input class="input" type="number" name="estHours" min="0.5" step="0.5" required value="${t.estHours || 4}">`, { required: true, tip: 'Used as the task weight when calculating project progress.' })}
        ${task ? UI.field('Status', `<select class="select" name="status">${UI.options(C.TASK_STATUS.filter((s) => !['Approved'].includes(s) || t.status === 'Approved'), t.status)}</select>`, { help: 'Use the Approve button on the task to approve work.' }) : ''}
        ${task ? '' : UI.field('Subtasks (optional)', `<textarea class="textarea" name="subtasks" rows="3" placeholder="One subtask per line"></textarea>`)}
        ${UI.field('Attachments (optional)', `<input class="input" type="file" name="files" multiple>`, { span: !!task })}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('check')}${task ? 'Save changes' : 'Create task'}</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#tkf');
        const clientHelp = root.querySelector('[data-client]');
        let asPk;
        const pPk = UI.picker(root.querySelector('[data-pk=project]'), {
          name: 'projectId', options: pOpts, value: t.projectId || projectId, placeholder: 'Search projects…',
          onChange: (v) => {
            const p = Calc.project(v); if (!p) return;
            clientHelp.innerHTML = `Client: <b>${esc(Calc.clientName(p.clientId))}</b>`;
            if (!mPk.get()) mPk.set(p.managerId);
            asPk.setOptions(assigneeOptions(v));
          },
        });
        const mPk = UI.picker(root.querySelector('[data-pk=manager]'), { name: 'managerId', options: mOpts, value: t.managerId || (Calc.project(t.projectId || projectId) || {}).managerId || (Auth.is('manager') ? Auth.empId : ''), placeholder: 'Choose manager…' });
        asPk = UI.picker(root.querySelector('[data-pk=assignees]'), { name: 'assignees', multiple: true, options: assigneeOptions(t.projectId || projectId), value: t.assignees || [], placeholder: 'Search employees…' });
        if (pPk.get()) clientHelp.innerHTML = `Client: <b>${esc(Calc.clientName(Calc.project(pPk.get()).clientId))}</b>`;
        root.querySelector('[data-ok]').onclick = async () => {
          if (!UI.validate(f)) return;
          const v = UI.formValues(f);
          if (v.deadline < v.startDate) { f.deadline.setCustomValidity('Deadline must be on or after the start date.'); f.deadline.reportValidity(); f.deadline.oninput = () => f.deadline.setCustomValidity(''); return; }
          const p = Calc.project(pPk.get());
          const assignees = asPk.get();
          const files = [];
          for (const file of f.files.files) { const r = await UI.readFile(file); if (r) files.push(Object.assign({ id: U.uid('at'), by: Auth.actorId(), ts: now() }, r)); }
          const data = { title: v.title, description: v.description, projectId: p.id, clientId: p.clientId, managerId: mPk.get(), assignees, startDate: U.combine(v.startDate, '09:00'), deadline: U.combine(v.deadline, '18:00'), priority: v.priority, estHours: Number(v.estHours) || 1 };
          let rec;
          if (task) {
            const added = assignees.filter((x) => !(task.assignees || []).includes(x));
            rec = S.update('tasks', task.id, (r) => {
              Object.assign(r, data); r.attachments = (r.attachments || []).concat(files);
              if (v.status && v.status !== r.status) { r.status = v.status; history(r, v.status, 'Status changed in edit'); }
              if (r.status === 'Created' && assignees.length) { r.status = 'Assigned'; history(r, 'Assigned'); }
            }, { noSave: true });
            if (added.length) { logTask(rec, `assigned "${rec.title}" to ${added.map(Calc.empName).join(', ')}`); S.notify(added.map(S.userIdForEmployee), `New task assigned: "${rec.title}"`, 'tasks/' + rec.id, 'clipboard-list'); }
            else S.save();
            UI.toast('Task updated.');
          } else {
            const status = assignees.length ? 'Assigned' : 'Created';
            rec = S.insert('tasks', Object.assign(data, {
              status, actualHours: 0, attachments: files, comments: [], submission: null, completedAt: null, reworkCount: 0,
              subtasks: String(v.subtasks || '').split('\n').map((s) => s.trim()).filter(Boolean).map((title, i) => ({ id: 'st' + i + U.uid(''), title, done: false })),
              history: [{ ts: now(), by: Auth.actorId(), status: 'Created' }].concat(assignees.length ? [{ ts: now(), by: Auth.actorId(), status: 'Assigned', note: 'Assigned to ' + assignees.map(Calc.empName).join(', ') }] : []),
            }), { noSave: true });
            if (assignees.length) {
              logTask(rec, `assigned "${rec.title}" to ${assignees.map(Calc.empName).join(', ')}`);
              S.notify(assignees.filter((x) => x !== Auth.empId).map(S.userIdForEmployee), `New task assigned: "${rec.title}" (due ${U.dateShort(rec.deadline)})`, 'tasks/' + rec.id, 'clipboard-list');
            } else { logTask(rec, `created task "${rec.title}"`); S.save(); }
            UI.toast(`Task <b>${esc(rec.title)}</b> created${assignees.length ? ' and assigned' : ''}.`);
          }
          close();
          if (onSave) onSave(rec); else AOS.Router.reload();
        };
      },
    });
  }

  /* ---------------- list (table + kanban) ---------------- */
  const QUICK = [
    { id: 'all', label: 'All', test: () => true },
    { id: 'mine', label: 'My tasks', test: (t) => isAssignee(t) || t.managerId === Auth.empId },
    { id: 'awaiting', label: 'Awaiting approval', test: (t) => ['Submitted', 'Under Review'].includes(t.status) },
    { id: 'overdue', label: 'Overdue', test: (t) => Calc.taskFlags(t).includes('overdue') },
    { id: 'soon', label: 'Due soon', test: (t) => Calc.taskFlags(t).some((f) => f === 'due-today' || f === 'due-soon') },
  ];

  function board(host, opts = {}) {
    const st = { view: lsGet('aos.taskView', 'table'), quick: opts.quick || 'all', q: '', projectId: '', emp: '', manager: '', clientId: '', priority: '', status: '' };
    const base = () => Scope.tasks().filter((t) => (!opts.projectId || t.projectId === opts.projectId) && (!opts.clientId || t.clientId === opts.clientId) && (!opts.empId || (t.assignees || []).includes(opts.empId)));
    const all = base();
    const sel = (key, label, list) => `<select class="select" data-f="${key}" aria-label="${label}">${UI.options(list, '', 'All ' + label.toLowerCase())}</select>`;
    const ids = (fn) => U.uniq(all.flatMap(fn)).filter(Boolean);
    host.innerHTML = `${opts.compact ? '' : `<div class="row wrap" style="gap:6px;margin-bottom:12px" role="group" aria-label="Quick filters">${QUICK.map((q) => `<button class="chip chip-btn" data-quick="${q.id}">${q.label} <b data-qc="${q.id}"></b></button>`).join('')}</div>`}
      <div class="card"><div class="table-toolbar">
        <div class="grow input-icon">${UI.icon('search')}<input class="input" type="search" data-f="q" placeholder="Search tasks…" aria-label="Search tasks"></div>
        ${opts.projectId ? '' : sel('projectId', 'Projects', ids((t) => [t.projectId]).map((id) => ({ value: id, label: Calc.projectName(id) })))}
        ${opts.clientId || opts.projectId || opts.compact ? '' : sel('clientId', 'Clients', ids((t) => [t.clientId]).map((id) => ({ value: id, label: Calc.clientName(id) })))}
        ${opts.empId || Auth.is('employee') ? '' : sel('emp', 'Employees', ids((t) => t.assignees || []).map((id) => ({ value: id, label: Calc.empName(id) })))}
        ${opts.compact || Auth.is('employee') ? '' : sel('manager', 'Managers', ids((t) => [t.managerId]).map((id) => ({ value: id, label: Calc.empName(id) })))}
        ${sel('priority', 'Priorities', C.PRIORITY)}
        ${sel('status', 'Statuses', C.TASK_STATUS)}
        <div class="row" style="margin-left:auto;gap:8px">
          ${opts.addButton && Auth.can('task.create') ? `<button class="btn btn-primary btn-sm" data-new>${UI.icon('plus')}New task</button>` : ''}
          <div class="seg" role="group" aria-label="View"><button data-view="table" aria-label="Table view">${UI.icon('table-2')}</button><button data-view="kanban" aria-label="Kanban view">${UI.icon('kanban')}</button></div>
        </div></div><div data-body></div></div>`;
    const body = host.querySelector('[data-body]');
    const rows = () => {
      const qt = QUICK.find((x) => x.id === st.quick).test;
      return base().filter((t) => qt(t)
        && (!st.q || (t.title + ' ' + t.id + ' ' + Calc.projectName(t.projectId)).toLowerCase().includes(st.q.toLowerCase()))
        && (!st.projectId || t.projectId === st.projectId) && (!st.clientId || t.clientId === st.clientId)
        && (!st.emp || (t.assignees || []).includes(st.emp)) && (!st.manager || t.managerId === st.manager)
        && (!st.priority || t.priority === st.priority) && (!st.status || t.status === st.status));
    };
    const draw = () => {
      host.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === st.view));
      host.querySelectorAll('[data-quick]').forEach((b) => b.classList.toggle('active', b.dataset.quick === st.quick));
      const b = base();
      host.querySelectorAll('[data-qc]').forEach((x) => { x.textContent = b.filter(QUICK.find((q) => q.id === x.dataset.qc).test).length; });
      const list = rows();
      if (st.view === 'table') {
        UI.table(body, {
          rows: list, pageSize: opts.compact ? 8 : 12, sort: { key: 'deadline', dir: 'asc' }, onRowClick: (t) => AOS.Router.go('tasks/' + t.id),
          empty: { icon: 'list-checks', title: 'No tasks yet', text: Auth.can('task.create') ? 'Create a task and assign it to your team.' : 'Tasks assigned to you will appear here.' },
          columns: [
            { key: 'title', label: 'Task', sortable: true, render: (t) => `<a href="tasks/${t.id}" class="fw-6" style="color:var(--text)">${esc(t.title)}</a><div class="muted" style="font-size:12px">${t.id}${t.subtasks && t.subtasks.length ? ` · ${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length} subtasks` : ''}${t.comments && t.comments.length ? ` · ${t.comments.length} ${UI.icon('message-square', 'ico-xs')}` : ''}</div>` },
            opts.projectId ? null : { key: 'projectId', label: 'Project', sortable: true, hideSm: true, sortValue: (t) => Calc.projectName(t.projectId), render: (t) => `<div class="truncate" style="max-width:200px">${esc(Calc.projectName(t.projectId))}</div><div class="muted" style="font-size:12px">${esc(Calc.clientName(t.clientId))}</div>` },
            { key: 'assignees', label: 'Assignees', hideSm: true, render: (t) => t.assignees && t.assignees.length ? UI.avatarStack(t.assignees) : '<span class="muted">Unassigned</span>' },
            { key: 'deadline', label: 'Deadline', sortable: true, sortValue: (t) => new Date(t.deadline).getTime(), render: (t) => `<div class="nowrap">${U.dateShort(t.deadline)}</div><div class="row wrap" style="gap:4px;margin-top:3px">${UI.flags(t)}</div>` },
            { key: 'priority', label: 'Priority', sortable: true, hideSm: true, sortValue: (t) => C.PRIORITY.indexOf(t.priority), render: (t) => UI.badge(t.priority) },
            { key: 'status', label: 'Status', sortable: true, sortValue: (t) => C.TASK_STATUS.indexOf(t.status), render: (t) => UI.badge(t.status) },
            { key: 'a', label: '', render: (t) => `<button class="btn btn-ghost btn-icon btn-sm" data-tmenu="${t.id}" aria-label="Actions for ${esc(t.title)}">${UI.icon('ellipsis')}</button>` },
          ].filter(Boolean),
        });
      } else {
        const cols = C.TASK_STATUS.filter((s) => s !== 'Cancelled' || list.some((t) => t.status === 'Cancelled'));
        body.innerHTML = `<div class="kanban" style="padding:14px;grid-auto-columns:minmax(240px,1fr)">${cols.map((s) => {
          const items = list.filter((t) => t.status === s);
          return `<div class="kb-col" data-col="${s}"><div class="kb-col-h">${UI.badge(s)}<span class="muted">${items.length}</span></div><div class="kb-cards">${items.map((t) => `
            <div class="kb-card" data-open="${t.id}" tabindex="0" ${allowedTargets(t).length ? `draggable="true" data-drag="${t.id}"` : ''}>
              <div class="row between" style="align-items:flex-start"><div class="t">${esc(t.title)}</div>${allowedTargets(t).length ? `<button class="btn btn-ghost btn-icon btn-xs" data-move="${t.id}" aria-label="Move task">${UI.icon('move-horizontal')}</button>` : ''}</div>
              <div class="muted truncate" style="font-size:12px;margin:3px 0 8px">${esc(Calc.projectName(t.projectId))}</div>
              <div class="row wrap" style="gap:4px;margin-bottom:8px">${UI.flags(t)}</div>
              <div class="row between">${UI.avatarStack(t.assignees)}<span class="row" style="gap:6px">${UI.badge(t.priority)}<span class="muted" style="font-size:11.5px">${U.dateShort(t.deadline)}</span></span></div></div>`).join('') || '<div class="muted" style="font-size:12px;padding:8px;text-align:center">No tasks</div>'}</div></div>`;
        }).join('')}</div>`;
        body.querySelectorAll('[draggable=true]').forEach((c) => {
          c.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', c.dataset.drag); c.classList.add('dragging'); });
          c.addEventListener('dragend', () => c.classList.remove('dragging'));
        });
        body.querySelectorAll('.kb-col').forEach((col) => {
          col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
          col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
          col.addEventListener('drop', (e) => { e.preventDefault(); col.classList.remove('drag-over'); moveTo(e.dataTransfer.getData('text/plain'), col.dataset.col); });
        });
      }
    };
    function moveTo(id, status) {
      const t = S.get('tasks', id);
      if (!t || t.status === status) return;
      if (!allowedTargets(t).includes(status)) { UI.toast(`You can't move this task to ${esc(status)}.`, 'warning'); return; }
      if (status === 'Submitted' && isAssignee(t)) return openSubmit(id);
      if (status === 'Approved') return approve(id);
      if (status === 'Rework') return requestRework(id);
      if (status === 'Cancelled') return cancel(id);
      setStatus(id, status); draw();
    }
    U.on(host, 'input', '[data-f=q]', U.debounce((e, el) => { st.q = el.value; draw(); }, 150));
    U.on(host, 'change', 'select[data-f]', (e, el) => { st[el.dataset.f] = el.value; draw(); });
    U.on(host, 'click', '[data-quick]', (e, el) => { st.quick = el.dataset.quick; draw(); });
    U.on(host, 'click', '[data-view]', (e, el) => { st.view = el.dataset.view; lsSet('aos.taskView', st.view); draw(); });
    U.on(host, 'click', '.kb-card[data-open]', (e, el) => { if (!e.target.closest('button')) AOS.Router.go('tasks/' + el.dataset.open); });
    U.on(host, 'keydown', '.kb-card[data-open]', (e, el) => { if (e.key === 'Enter') AOS.Router.go('tasks/' + el.dataset.open); });
    U.on(host, 'click', '[data-move]', (e, el) => {
      e.stopPropagation();
      const t = S.get('tasks', el.dataset.move);
      UI.menu(el, [{ header: 'Move to…' }].concat(allowedTargets(t).map((s) => ({ label: s, icon: 'arrow-right', onClick: () => moveTo(t.id, s) }))));
    });
    U.on(host, 'click', '[data-tmenu]', (e, el) => { e.stopPropagation(); taskMenu(el, S.get('tasks', el.dataset.tmenu)); });
    const nb = host.querySelector('[data-new]');
    if (nb) nb.onclick = () => openForm({ projectId: opts.projectId, onSave: () => AOS.Router.reload() });
    draw();
    return { refresh: draw };
  }

  function taskMenu(anchor, t) {
    const rv = canReview(t), as = isAssignee(t);
    UI.menu(anchor, [
      { label: 'Open task', icon: 'external-link', href: 'tasks/' + t.id },
      as && ['Created', 'Assigned', 'Rework'].includes(t.status) && { label: 'Start work', icon: 'play', onClick: () => { setStatus(t.id, 'In Progress'); AOS.Router.reload(); } },
      as && ['Assigned', 'In Progress', 'Rework'].includes(t.status) && { label: 'Submit work', icon: 'send', onClick: () => openSubmit(t.id) },
      rv && ['Submitted', 'Under Review'].includes(t.status) && { label: 'Approve', icon: 'check-circle-2', onClick: () => approve(t.id) },
      rv && ['Submitted', 'Under Review'].includes(t.status) && { label: 'Request rework', icon: 'rotate-ccw', onClick: () => requestRework(t.id) },
      rv && isOpen(t) && { label: 'Edit', icon: 'pencil', onClick: () => openForm({ task: t }) },
      rv && isOpen(t) && { label: 'Reassign', icon: 'users', onClick: () => openReassign(t.id) },
      rv && isOpen(t) && { sep: true },
      rv && isOpen(t) && { label: 'Cancel task', icon: 'x-circle', danger: true, onClick: () => cancel(t.id) },
    ]);
  }

  /** Embeddable list. opts: { projectId, clientId, empId, compact } */
  function renderList(el, opts = {}) {
    board(el, Object.assign({ compact: true, addButton: !!opts.projectId || !!opts.clientId }, opts));
  }

  /* ---------------- list page ---------------- */
  function listPage(el) {
    const all = Scope.tasks();
    const emp = Auth.is('employee');
    const open = all.filter(isOpen);
    el.innerHTML = UI.pageHeader({
      title: emp ? 'My tasks' : 'Tasks',
      desc: emp ? 'Everything assigned to you. Start a task, then submit your work for your manager to approve.' : 'Assign work, review submissions and approve tasks. Approvals update project progress automatically.',
      actions: Auth.can('task.create') ? `<button class="btn btn-primary" data-new>${UI.icon('plus')}Create task</button>` : '',
    }) + `<div class="stats" style="margin-bottom:16px">
        ${UI.stat({ label: 'Open tasks', value: open.length, icon: 'list-todo', tone: 'primary' })}
        ${UI.stat({ label: 'Awaiting approval', value: all.filter((t) => ['Submitted', 'Under Review'].includes(t.status)).length, icon: 'user-check', tone: 'purple' })}
        ${UI.stat({ label: 'Overdue', value: open.filter((t) => Calc.taskFlags(t).includes('overdue')).length, icon: 'alarm-clock-off', tone: 'danger' })}
        ${UI.stat({ label: 'In rework', value: all.filter((t) => t.status === 'Rework').length, icon: 'rotate-ccw', tone: 'warning' })}
        ${UI.stat({ label: 'Approved', value: all.filter((t) => t.status === 'Approved').length, icon: 'check-circle-2', tone: 'success' })}
      </div><div data-board></div>`;
    board(el.querySelector('[data-board]'), { quick: emp ? 'all' : (AOS.Router.query().get('filter') || 'all') });
    const nb = el.querySelector('[data-new]');
    if (nb) nb.onclick = () => openForm({});
  }

  /* ---------------- detail ---------------- */
  function detailPage(el, params) {
    const t = Scope.tasks().find((x) => x.id === params.id);
    if (!t) {
      const exists = S.get('tasks', params.id);
      el.innerHTML = UI.empty({ icon: exists ? 'lock' : 'search-x', title: exists ? 'You don\'t have access to this task' : 'Task not found', text: exists ? 'Only the assignees and the managers of this project can open it.' : `No task with ID ${esc(params.id)}.`, action: '<a class="btn btn-primary" href="tasks">Back to tasks</a>' });
      return;
    }
    const rv = canReview(t), as = isAssignee(t);
    const p = Calc.project(t.projectId);
    const rerender = () => AOS.Router.reload();
    const actions = [
      as && ['Created', 'Assigned', 'Rework'].includes(t.status) ? `<button class="btn" data-act="start">${UI.icon('play')}Start work</button>` : '',
      as && ['Assigned', 'In Progress', 'Rework'].includes(t.status) ? `<button class="btn btn-primary" data-act="submit">${UI.icon('send')}Submit work</button>` : '',
      rv && t.status === 'Submitted' ? `<button class="btn" data-act="review">${UI.icon('eye')}Mark under review</button>` : '',
      rv && ['Submitted', 'Under Review'].includes(t.status) ? `<button class="btn" data-act="rework">${UI.icon('rotate-ccw')}Request rework</button><button class="btn btn-success" data-act="approve">${UI.icon('check-circle-2')}Approve</button>` : '',
      rv && isOpen(t) ? `<button class="btn btn-ghost btn-icon" data-act="more" aria-label="More actions">${UI.icon('ellipsis-vertical')}</button>` : '',
    ].join('');
    const subs = t.subtasks || [];
    const canTick = as || rv;
    el.innerHTML = UI.pageHeader({
      crumbs: [{ label: 'Tasks', href: 'tasks' }, { label: Calc.projectName(t.projectId), href: 'projects/' + t.projectId }, { label: t.id }],
      title: t.title, desc: `${UI.badge(t.status)} ${UI.badge(t.priority)} ${UI.flags(t)}`, actions,
    }) + `<div class="grid grid-12">
      <div class="col-8 stack">
        ${t.status === 'Rework' ? UI.callout(`<b>Rework requested.</b> ${esc((t.history || []).filter((h) => h.status === 'Rework').slice(-1)[0]?.note || 'See comments below.')}`, 'warning') : ''}
        ${['Submitted', 'Under Review'].includes(t.status) && rv ? UI.callout('<b>This task is waiting for your review.</b> Approve it to update project progress, or request corrections.', 'info') : ''}
        <div class="card card-pad"><div class="section-title">Description</div><p class="text-2" style="white-space:pre-wrap">${esc(t.description || 'No description.')}</p></div>
        <div class="card"><div class="card-h"><h3>${UI.icon('list-checks')}Subtasks <span class="muted" style="font-weight:500">${subs.filter((s) => s.done).length}/${subs.length}</span></h3></div><div class="card-b">
          ${subs.length ? `<div class="list">${subs.map((s) => `<div class="list-item"><label class="check grow"><input type="checkbox" data-sub="${esc(s.id)}" ${s.done ? 'checked' : ''} ${canTick ? '' : 'disabled'}><span style="${s.done ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(s.title)}</span></label>${rv ? `<button class="btn btn-ghost btn-icon btn-xs" data-subrm="${esc(s.id)}" aria-label="Remove subtask">${UI.icon('x')}</button>` : ''}</div>`).join('')}</div>` : '<p class="muted" style="font-size:13px">No subtasks.</p>'}
          ${canTick ? `<form class="row" style="margin-top:10px" data-subadd><input class="input input-sm" name="title" placeholder="Add a subtask…" required aria-label="New subtask"><button class="btn btn-sm" type="submit">${UI.icon('plus')}Add</button></form>` : ''}</div></div>
        ${t.submission ? `<div class="card card-pad"><div class="section-title">${UI.icon('send')}Latest submission</div><p style="white-space:pre-wrap">${esc(t.submission.note)}</p>${t.submission.link ? `<p style="margin-top:6px"><a href="${esc(t.submission.link)}" target="_blank" rel="noopener">${UI.icon('external-link', 'ico-xs')} ${esc(t.submission.link)}</a></p>` : ''}<div class="muted" style="font-size:12px;margin-top:6px">Submitted ${U.dateTime(t.submission.ts)}${t.submission.by ? ' by ' + esc(Calc.person(t.submission.by).name) : ''}</div></div>` : ''}
        <div class="card"><div class="card-h"><h3>${UI.icon('message-square')}Comments <span class="chip">Internal</span></h3></div><div class="card-b">
          <div class="stack" style="gap:14px">${(t.comments || []).length ? t.comments.map((c) => `<div class="row" style="align-items:flex-start;gap:10px">${UI.avatarOf(c.by, 'sm')}<div class="grow"><div style="font-size:12.5px"><b>${esc(Calc.person(c.by).name)}</b> <span class="muted">${U.ago(c.ts)}</span></div><div class="text-2" style="white-space:pre-wrap">${esc(c.text)}</div></div></div>`).join('') : '<p class="muted" style="font-size:13px">No comments yet.</p>'}</div>
          <form class="stack" style="gap:8px;margin-top:14px" data-comment><textarea class="textarea" name="text" rows="2" style="min-height:60px" required placeholder="Write a comment… (Ctrl+Enter to send)" aria-label="Comment"></textarea><div class="row" style="justify-content:flex-end"><button class="btn btn-primary btn-sm" type="submit">${UI.icon('send')}Comment</button></div></form></div></div>
      </div>
      <div class="col-4 stack">
        <div class="card card-pad"><div class="section-title">Details</div><dl class="kv" style="grid-template-columns:110px 1fr;font-size:13px">
          <dt>Project</dt><dd><a href="projects/${t.projectId}">${esc(Calc.projectName(t.projectId))}</a></dd>
          <dt>Client</dt><dd>${esc(Calc.clientName(t.clientId))}</dd>
          <dt>Manager</dt><dd>${UI.person(t.managerId, false, 'xs')}</dd>
          <dt>Assignees</dt><dd class="stack" style="gap:6px">${(t.assignees || []).length ? t.assignees.map((a) => UI.person(a, false, 'xs')).join('') : '<span class="muted">Unassigned</span>'}</dd>
          <dt>Start</dt><dd>${U.date(t.startDate)}</dd><dt>Deadline</dt><dd>${U.date(t.deadline)}</dd>
          ${t.completedAt ? `<dt>Completed</dt><dd>${U.dateTime(t.completedAt)}</dd>` : ''}
          <dt>Rework count</dt><dd>${t.reworkCount || 0}</dd></dl></div>
        <div class="card card-pad"><div class="section-title">${UI.icon('timer')}Time tracking</div>
          <div class="row between" style="font-size:13px;margin-bottom:6px"><span>${t.actualHours || 0}h spent</span><span class="muted">of ${t.estHours || 0}h estimated</span></div>
          ${UI.progress(t.estHours ? (t.actualHours || 0) / t.estHours * 100 : 0, { tone: (t.actualHours || 0) > (t.estHours || 0) ? 'warning' : '', label: false })}
          ${as || rv ? `<button class="btn btn-sm btn-block" style="margin-top:12px" data-act="logtime">${UI.icon('plus')}Log time</button>` : ''}</div>
        <div class="card card-pad"><div class="section-title">${UI.icon('paperclip')}Attachments</div>
          <div class="list">${(t.attachments || []).length ? t.attachments.map((a) => { const [ic, tone] = UI.fileIcon(a.mime || ''); return `<div class="list-item"><span class="file-ic tone-${tone}" style="width:32px;height:32px">${UI.icon(ic)}</span><div class="grow"><div class="truncate fw-6" style="font-size:13px">${esc(a.name)}</div><div class="muted" style="font-size:11.5px">${U.fileSize(a.size || 0)}${a.tooLarge ? ' · metadata only (demo)' : ''}</div></div>${a.dataUrl ? `<a class="btn btn-ghost btn-icon btn-xs" href="${esc(a.dataUrl)}" download="${esc(a.name)}" aria-label="Download ${esc(a.name)}">${UI.icon('download')}</a>` : ''}${rv || a.by === Auth.actorId() ? `<button class="btn btn-ghost btn-icon btn-xs" data-attrm="${esc(a.id)}" aria-label="Remove attachment">${UI.icon('trash-2')}</button>` : ''}</div>`; }).join('') : '<p class="muted" style="font-size:13px">No attachments.</p>'}</div>
          <label class="dropzone" style="margin-top:10px;padding:12px">${UI.icon('upload')} <span style="font-size:13px">Upload file</span><input type="file" data-upload multiple></label></div>
        <div class="card card-pad"><div class="section-title">${UI.icon('history')}History</div>
          <div class="stack" style="gap:10px">${(t.history || []).slice().reverse().map((h) => `<div class="row" style="align-items:flex-start;gap:10px;font-size:12.5px"><span class="feed-ic tone-${UI.toneOf(h.status)}">${UI.icon('circle-dot')}</span><div class="grow"><b>${esc(h.status)}</b> · ${esc(Calc.person(h.by).name)}<div class="muted">${U.dateTime(h.ts)}</div>${h.note ? `<div class="text-2">${esc(h.note)}</div>` : ''}</div></div>`).join('')}</div></div>
      </div></div>`;

    U.on(el, 'click', '[data-act]', (e, b) => {
      const a = b.dataset.act;
      if (a === 'start') { setStatus(t.id, 'In Progress'); rerender(); }
      else if (a === 'submit') openSubmit(t.id);
      else if (a === 'review') { setStatus(t.id, 'Under Review'); rerender(); }
      else if (a === 'approve') approve(t.id);
      else if (a === 'rework') requestRework(t.id);
      else if (a === 'more') taskMenu(b, t);
      else if (a === 'logtime') {
        UI.prompt({ title: 'Log time', label: 'Hours worked', placeholder: 'e.g. 1.5', confirm: 'Log time' }).then((v) => {
          const h = parseFloat(v);
          if (v === null) return;
          if (!(h > 0 && h <= 24)) { UI.toast('Enter hours between 0 and 24.', 'error'); return; }
          S.update('tasks', t.id, (r) => { r.actualHours = Math.round(((r.actualHours || 0) + h) * 10) / 10; history(r, r.status, `Logged ${h}h`); });
          UI.toast(`Logged ${h}h.`); rerender();
        });
      }
    });
    el.querySelectorAll('[data-sub]').forEach((cb) => cb.addEventListener('change', () => {
      S.update('tasks', t.id, (r) => { const s = r.subtasks.find((x) => x.id === cb.dataset.sub); if (s) s.done = cb.checked; });
      rerender();
    }));
    U.on(el, 'click', '[data-subrm]', (e, b) => { S.update('tasks', t.id, (r) => { r.subtasks = r.subtasks.filter((x) => x.id !== b.dataset.subrm); }); rerender(); });
    const sa = el.querySelector('[data-subadd]');
    if (sa) sa.onsubmit = (e) => { e.preventDefault(); const v = sa.title.value.trim(); if (!v) return; S.update('tasks', t.id, (r) => { r.subtasks = r.subtasks || []; r.subtasks.push({ id: U.uid('st'), title: v, done: false }); }); UI.toast('Subtask added.'); rerender(); };
    const cf = el.querySelector('[data-comment]');
    cf.text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); cf.requestSubmit(); } });
    cf.onsubmit = (e) => {
      e.preventDefault();
      const text = cf.text.value.trim(); if (!text) return;
      S.update('tasks', t.id, (r) => { r.comments.push({ id: U.uid('c'), by: Auth.actorId(), text, ts: now(), internal: true }); }, { noSave: true });
      const others = U.uniq((t.assignees || []).concat(t.managerId)).filter((x) => x !== Auth.empId);
      S.notify(others.map(S.userIdForEmployee), `${Auth.user.name} commented on "${t.title}"`, 'tasks/' + t.id, 'message-square');
      rerender();
    };
    el.querySelector('[data-upload]').addEventListener('change', async (e) => {
      const files = [...e.target.files];
      for (const f of files) { const r = await UI.readFile(f); if (r) S.update('tasks', t.id, (x) => { x.attachments.push(Object.assign({ id: U.uid('at'), by: Auth.actorId(), ts: now() }, r)); }, { noSave: true }); }
      S.save(); UI.toast(`${files.length} file(s) attached.`); rerender();
    });
    U.on(el, 'click', '[data-attrm]', async (e, b) => {
      if (!await UI.confirm({ title: 'Remove attachment?', message: 'The file will be removed from this task.', confirm: 'Remove' })) return;
      S.update('tasks', t.id, (r) => { r.attachments = r.attachments.filter((a) => a.id !== b.dataset.attrm); });
      rerender();
    });
    void p;
  }

  AOS.Router.register('tasks', { title: 'Tasks', roles: ['admin', 'manager', 'employee'], render: listPage });
  AOS.Router.register('tasks/:id', { title: (pr) => (S.get('tasks', pr.id) || {}).title || 'Task', roles: ['admin', 'manager', 'employee'], render: detailPage });

  AOS.Tasks = { renderList, openForm, openSubmit, approve, requestRework, cancel, setStatus, canReview, isAssignee };
})(window.AOS);
