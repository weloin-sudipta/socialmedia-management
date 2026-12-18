/* Maxagency OS — Activity Hub: company feed, employee feed, client feed. */
(function (AOS) {
  'use strict';
  const U = AOS.U, esc = U.esc;

  const TYPES = {
    task: ['list-checks', 'primary', 'Task'], project: ['folder', 'info', 'Project'], milestone: ['flag', 'success', 'Milestone'],
    social: ['send', 'pink', 'Social post'], client: ['user-plus', 'purple', 'Client'], lead: ['magnet', 'warning', 'Lead'],
    payment: ['indian-rupee', 'success', 'Payment'], report: ['notebook-pen', 'info', 'Work report'], bug: ['bug', 'danger', 'Bug'],
    announcement: ['megaphone', 'warning', 'Announcement'], campaign: ['rocket', 'pink', 'Campaign'],
  };
  /** Company feed filter → activity types */
  const FILTERS = {
    all: { label: 'All', types: null },
    projects: { label: 'Projects', types: ['project', 'milestone'] },
    social: { label: 'Social Posts', types: ['social', 'campaign'] },
    employees: { label: 'Employees', types: ['task', 'report', 'bug'] },
    clients: { label: 'Clients', types: ['client', 'lead'] },
    announcements: { label: 'Announcements', types: ['announcement'] },
  };

  /** Links a client must never follow (internal pages). */
  const clientSafe = (link) => !link || !/^(clients|tasks|employees|leads\/)/.test(link);

  const Feed = {
    TYPES, FILTERS,

    item(a) {
      const UI = AOS.UI, Auth = AOS.Auth, S = AOS.Store, Calc = AOS.Calc;
      const t = TYPES[a.type] || ['activity', 'neutral', 'Update'];
      const p = Calc.person(a.actorId);
      const isClient = Auth.is('client');
      const link = a.link && (!isClient || clientSafe(a.link)) ? a.link : '';
      const chips = [];
      if (a.clientId && !isClient) chips.push(`<a class="chip" href="clients/${esc(a.clientId)}">${UI.icon('building-2')}${esc(Calc.clientName(a.clientId))}</a>`);
      if (a.projectId && Calc.project(a.projectId)) chips.push(`<a class="chip" href="projects/${esc(a.projectId)}">${UI.icon('folder-kanban')}${esc(Calc.projectName(a.projectId))}</a>`);
      let preview = '';
      if (a.postId) {
        const post = S.get('posts', a.postId);
        if (post) {
          const m = post.media && post.media[0];
          preview = `<a class="preview" href="social/post/${esc(post.id)}" style="text-decoration:none;color:inherit">${m && m.url ? `<img src="${esc(m.url)}" alt="">` : `<span class="file-ic tone-pink">${UI.icon('image')}</span>`}<span class="grow" style="min-width:0"><span class="truncate" style="display:block">${esc(post.caption)}</span><span class="row" style="gap:4px;margin-top:4px">${U.uniq((post.targets || []).map((x) => x.platform)).map((pf) => UI.platform(pf, 'sm')).join('')}</span></span></a>`;
        }
      } else if (a.preview) preview = `<div class="preview">${esc(a.preview)}</div>`;
      const body = a.type === 'announcement'
        ? `<div><b>${esc(p.name)}</b> <span class="muted">posted an announcement</span></div><div style="margin-top:6px;padding:10px 12px;border-radius:10px;background:var(--warning-soft);font-size:13.5px">${esc(a.text)}</div>`
        : `<div><b>${esc(p.name)}</b> ${esc(a.text)}</div>`;
      return `<div class="feed-item">${UI.avatar(p, 'md')}<div class="body">${body}
        <div class="meta"><span class="feed-ic tone-${t[1]}" title="${t[2]}">${UI.icon(t[0])}</span><span title="${esc(U.dateTime(a.ts))}">${U.ago(a.ts)}</span>${p.title ? `<span>· ${esc(p.title)}</span>` : ''}${a.clientVisible && !isClient ? '<span class="badge tone-success no-dot" data-tip="Visible to the client in their portal">Client-visible</span>' : ''}</div>
        ${chips.length ? `<div class="row wrap" style="gap:6px;margin-top:8px">${chips.join('')}</div>` : ''}
        ${preview}
        ${link ? `<a href="${esc(link)}" class="row" style="gap:4px;font-size:12.5px;font-weight:600;margin-top:8px;width:fit-content">View details ${UI.icon('arrow-right', 'ico-xs')}</a>` : ''}
      </div></div>`;
    },

    /** Activities for a feed, newest first. feed 'clientAll' = every activity for a client (staff only). */
    list(feed, clientId) {
      const S = AOS.Store, Auth = AOS.Auth;
      let rows = feed === 'clientAll' && !Auth.is('client') ? S.where('activities', (a) => a.clientId === clientId) : AOS.Scope.activities(feed, clientId);
      return rows.slice().sort((a, b) => new Date(b.ts) - new Date(a.ts));
    },

    /**
     * Render a feed into el.
     * opts: { feed, clientId, limit=10, filters:bool (company filter chips), empFilter:bool }
     */
    render(el, opts = {}) {
      const UI = AOS.UI;
      const st = { filter: 'all', emp: '', shown: opts.limit || 10 };
      const draw = () => {
        let rows = Feed.list(opts.feed || 'company', opts.clientId);
        const f = FILTERS[st.filter];
        if (f && f.types) rows = rows.filter((a) => f.types.includes(a.type));
        if (st.emp) rows = rows.filter((a) => a.actorId === st.emp);
        const empIds = opts.empFilter ? U.uniq(Feed.list(opts.feed, opts.clientId).map((a) => a.actorId)).filter((id) => AOS.Store.get('employees', id)) : [];
        el.innerHTML = `${opts.filters || opts.empFilter ? `<div class="row wrap" style="gap:6px;margin-bottom:6px">
            ${opts.filters ? Object.entries(FILTERS).map(([k, v]) => `<button class="chip chip-btn ${st.filter === k ? 'active' : ''}" data-ff="${k}" aria-pressed="${st.filter === k}">${esc(v.label)}</button>`).join('') : ''}
            ${opts.empFilter ? `<select class="select input-sm" data-emp aria-label="Filter by employee" style="width:auto;margin-left:auto">${UI.options(empIds.map((id) => ({ value: id, label: AOS.Calc.empName(id) })), st.emp, 'All employees')}</select>` : ''}
          </div>` : ''}
          <div class="feed-list">${rows.length ? rows.slice(0, st.shown).map(Feed.item).join('') : UI.empty({ icon: 'activity', title: 'No activity yet', text: 'Updates appear here automatically as work happens — tasks, posts, milestones and more.' })}</div>
          ${rows.length > st.shown ? `<div style="text-align:center;margin-top:10px"><button class="btn btn-sm" data-more>${UI.icon('chevrons-down')}Load more (${rows.length - st.shown} more)</button></div>` : ''}`;
      };
      U.on(el, 'click', '[data-ff]', (e, b) => { st.filter = b.dataset.ff; st.shown = opts.limit || 10; draw(); });
      U.on(el, 'change', '[data-emp]', (e, s) => { st.emp = s.value; draw(); });
      U.on(el, 'click', '[data-more]', () => { st.shown += 10; draw(); });
      draw();
      return { refresh: draw };
    },

    openAnnouncement(onDone) {
      const UI = AOS.UI, S = AOS.Store, Auth = AOS.Auth;
      UI.modal({
        title: 'Post an announcement', desc: 'Shared with everyone in the company feed and sent as a notification to all staff.',
        body: `<form id="annF" class="stack" style="gap:12px">${UI.field('Announcement', '<textarea class="textarea" name="text" required minlength="5" maxlength="500" placeholder="e.g. Quarterly town hall on Friday at 4 PM in the main conference room."></textarea>', { required: true, help: 'Keep it short and clear. Max 500 characters.' })}</form>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('megaphone')}Publish announcement</button>`,
        onOpen(root, close) {
          const f = root.querySelector('#annF');
          const ok = () => {
            if (!UI.validate(f)) return;
            S.log({ type: 'announcement', text: f.text.value.trim(), company: true });
            const staff = S.where('users', (u) => u.employeeId && u.id !== Auth.user.id).map((u) => u.id);
            S.notify(staff, 'New announcement from ' + Auth.user.name, 'activity', 'megaphone');
            close(); UI.toast('Announcement published to the company feed.');
            if (onDone) onDone();
          };
          root.querySelector('[data-ok]').onclick = ok;
          f.onsubmit = (e) => { e.preventDefault(); ok(); };
        },
      });
    },
  };

  function weekSummary(rows) {
    const UI = AOS.UI;
    const week = rows.filter((a) => Date.now() - new Date(a.ts) <= 7 * U.DAY);
    const by = U.countBy(week, (a) => a.type);
    const items = Object.entries(by).sort((a, b) => b[1] - a[1]);
    return `<div class="card"><div class="card-h"><h3>${UI.icon('calendar-range')}This week</h3></div><div class="card-b">
      <div style="font-size:26px;font-weight:700">${week.length}</div><div class="muted" style="font-size:12.5px;margin-bottom:10px">activities in the last 7 days</div>
      <div class="list">${items.length ? items.map(([k, n]) => { const t = TYPES[k] || ['activity', 'neutral', k]; return `<div class="list-item"><span class="feed-ic tone-${t[1]}">${UI.icon(t[0])}</span><span class="grow">${esc(t[2])}</span><b>${n}</b></div>`; }).join('') : '<p class="muted">Quiet week so far.</p>'}</div></div></div>`;
  }

  AOS.Router.register('activity', {
    title: 'Activity Hub', roles: ['admin', 'manager', 'employee', 'client'],
    render(el) {
      const UI = AOS.UI, Auth = AOS.Auth;
      if (Auth.is('client')) {
        el.innerHTML = UI.pageHeader({ title: 'Updates', desc: 'Progress on your projects, posts and campaigns — shared by your agency team.' }) +
          `<div class="grid grid-12"><div class="card col-8"><div class="card-b" id="cf"></div></div><div class="col-4 stack" id="cs"></div></div>`;
        Feed.render(el.querySelector('#cf'), { feed: 'client', limit: 12 });
        el.querySelector('#cs').innerHTML = weekSummary(Feed.list('client'));
        return;
      }
      el.innerHTML = UI.pageHeader({
        title: 'Activity Hub', desc: 'A live feed of everything happening across the agency — generated automatically from real actions in Maxagency OS.',
        actions: Auth.can('announce') ? `<button class="btn btn-primary" data-ann>${UI.icon('megaphone')}Post announcement</button>` : '',
      }) + `<div class="grid grid-12"><div class="card col-8"><div class="card-b" id="tabs"></div></div><div class="col-4 stack" id="side"></div></div>`;
      const side = () => { el.querySelector('#side').innerHTML = weekSummary(Feed.list('company')) + `<div class="card"><div class="card-h"><h3>${UI.icon('info')}Who sees what</h3></div><div class="card-b text-2" style="font-size:13px;line-height:1.6">
        <p><b>Company feed</b> — everyone in the agency.</p><p><b>Employee feed</b> — ${Auth.is('admin') ? 'you see all employees' : Auth.is('manager') ? 'you see your team' : 'you see your own work'}.</p><p><b>Client feed</b> — clients only see entries marked <span class="badge tone-success no-dot">Client-visible</span>. Internal notes are never shared.</p></div></div>`; };
      const tabs = UI.tabs(el.querySelector('#tabs'), {
        key: 'tab',
        tabs: [
          { id: 'company', label: 'Company Feed', icon: 'building-2', render: (p) => Feed.render(p, { feed: 'company', filters: true, limit: 12 }) },
          { id: 'employee', label: Auth.is('employee') ? 'My Work Feed' : 'Employee Feed', icon: 'users', render: (p) => Feed.render(p, { feed: 'employee', empFilter: Auth.can('feed.employees'), limit: 12 }) },
          { id: 'mine', label: 'My Activity', icon: 'user-round', render: (p) => Feed.render(p, { feed: 'mine', limit: 12 }) },
        ],
      });
      side();
      AOS.U.on(el, 'click', '[data-ann]', () => Feed.openAnnouncement(() => { tabs.show('company'); side(); }));
    },
  });

  AOS.Feed = Feed;
})(window.AOS);
