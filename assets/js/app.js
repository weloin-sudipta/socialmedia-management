/* AgencyOS — application shell: role navigation, topbar, theme, search, notifications, boot. */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, UI = AOS.UI, Auth = AOS.Auth, esc = U.esc;

  /* ---------------- role navigation ----------------
   * Each item: [route, label, icon, countFn?]. Groups are { group: 'Label' }.
   */
  const pendingReq = () => S.where('subRequests', (r) => r.status === 'Pending').length;
  const awaitingReview = () => AOS.Scope.tasks().filter((t) => ['Submitted', 'Under Review'].includes(t.status)).length;
  const myOpenTasks = () => AOS.Scope.tasks().filter((t) => ['Assigned', 'Rework', 'Created'].includes(t.status)).length;
  const postsAwaiting = () => AOS.Scope.posts().filter((p) => p.status === 'Awaiting Approval').length;
  const clientApprovals = () => AOS.Scope.posts().filter((p) => p.requireClientApproval && p.approvals.client.status === 'Pending').length;
  const pendingPayments = () => S.where('payments', (p) => p.status === 'Pending').length;

  const NAV = {
    super: [
      { group: 'Platform' },
      ['home', 'Overview', 'layout-dashboard'], ['agencies', 'Agencies', 'building-2'], ['admins', 'Agency Admins', 'user-cog'],
      ['plans', 'Subscription Plans', 'layers'], ['requests', 'Subscription Requests', 'inbox', pendingReq],
      ['users', 'Platform Users', 'users'], ['payments', 'Payments', 'credit-card'],
      { group: 'Insights' }, ['reports', 'Reports', 'bar-chart-3'], ['settings', 'Settings', 'settings'],
    ],
    admin: [
      { group: 'Workspace' },
      ['home', 'Overview', 'layout-dashboard'], ['clients', 'Clients', 'users-round'], ['leads', 'Leads', 'magnet'],
      ['projects', 'Projects', 'folder-kanban'], ['tasks', 'Tasks', 'list-checks', awaitingReview],
      { group: 'Team' }, ['employees', 'Employees', 'id-card'], ['teams', 'Teams', 'users'],
      { group: 'Marketing' }, ['social', 'Social Studio', 'send', postsAwaiting], ['calendar', 'Content Calendar', 'calendar-days'],
      { group: 'Collaboration' }, ['activity', 'Activity Hub', 'activity'], ['messages', 'Communication', 'messages-square'],
      { group: 'Business' }, ['reports', 'Reports', 'bar-chart-3'], ['subscriptions', 'Subscriptions', 'indian-rupee', pendingPayments], ['settings', 'Settings', 'settings'],
    ],
    manager: [
      { group: 'Workspace' },
      ['home', 'Overview', 'layout-dashboard'], ['projects', 'Projects', 'folder-kanban'], ['tasks', 'Tasks', 'list-checks', awaitingReview],
      ['clients', 'Clients', 'users-round'], ['leads', 'Leads', 'magnet'], ['employees', 'My Team', 'id-card'],
      { group: 'Marketing' }, ['social', 'Social Studio', 'send', postsAwaiting], ['calendar', 'Content Calendar', 'calendar-days'],
      { group: 'Collaboration' }, ['activity', 'Activity Hub', 'activity'], ['messages', 'Communication', 'messages-square'], ['worklogs', 'Work Logs', 'notebook-pen'],
      { group: 'Insights' }, ['reports', 'Reports', 'bar-chart-3'], ['settings', 'Settings', 'settings'],
    ],
    employee: [
      { group: 'My Work' },
      ['home', 'My Dashboard', 'layout-dashboard'], ['tasks', 'My Tasks', 'list-checks', myOpenTasks], ['projects', 'My Projects', 'folder-kanban'],
      ['worklogs', 'Daily Work Log', 'notebook-pen'], ['leads', 'My Leads', 'magnet'],
      { group: 'Marketing' }, ['social', 'Social Studio', 'send'], ['calendar', 'Content Calendar', 'calendar-days'],
      { group: 'Collaboration' }, ['activity', 'Activity Hub', 'activity'], ['messages', 'Communication', 'messages-square'],
      { group: 'Account' }, ['settings', 'Profile & Settings', 'settings'],
    ],
    client: [
      { group: 'Your Business' },
      ['home', 'Overview', 'layout-dashboard'], ['social', 'Social Performance', 'trending-up', clientApprovals], ['leads', 'Leads', 'magnet'],
      ['projects', 'Projects', 'folder-kanban'], ['reports', 'Monthly Reports', 'file-bar-chart'],
      { group: 'Work With Us' }, ['messages', 'Messages', 'messages-square'], ['files', 'Files & Deliverables', 'folder-open'], ['subscriptions', 'Billing', 'receipt-indian-rupee'],
      ['activity', 'Updates', 'activity'], ['settings', 'Settings', 'settings'],
    ],
  };

  const App = {
    NAV,

    /* ---------------- theme ---------------- */
    theme() { return document.documentElement.getAttribute('data-theme') || 'light'; },
    setTheme(t) {
      document.documentElement.setAttribute('data-theme', t);
      try { localStorage.setItem('aos.theme', t); } catch (e) { /* private mode */ }
      document.querySelectorAll('[data-theme-toggle]').forEach((b) => { b.innerHTML = UI.icon(t === 'dark' ? 'sun' : 'moon'); b.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); b.dataset.tip = t === 'dark' ? 'Light mode' : 'Dark mode'; });
      if (Auth.user && document.getElementById('page')) AOS.Router.reload(); // recolour charts
    },

    /* ---------------- boot ---------------- */
    boot(path) {
      const root = document.getElementById('root');
      if (!Auth.user) { App.showLogin(); return; }
      root.innerHTML = App.shellHtml();
      App.bindShell();
      App.setTheme(App.theme());
      if (App._after) { path = App._after; App._after = null; }
      if (path) AOS.Router.setUrl(path, true);
      AOS.Router.resolve();
      App.refreshBadges();
    },

    showLogin() {
      const p = AOS.Router.path();
      if (p && p !== 'login' && p !== 'home') App._after = p + AOS.Router.search();
      if (p !== 'login') AOS.Router.setUrl('login', true);
      document.title = 'Sign in · AgencyOS';
      AOS.renderLogin(document.getElementById('root'));
      App.setTheme(App.theme());
    },

    logout() {
      Auth.logout();
      UI.toast('You have been signed out.', 'info');
      App.showLogin();
      App._after = null; // fresh sign-in starts at the dashboard
    },

    switchAccount(email) {
      Auth.logout();
      const res = Auth.login(email, '123456');
      if (res.error) { UI.toast(res.error, 'error'); App.showLogin(); return; }
      UI.toast(`Switched to <b>${esc(res.user.name)}</b> · ${Auth.ROLE_META[res.user.role].label}`);
      App.boot('home');
    },

    /* ---------------- shell markup ---------------- */
    shellHtml() {
      const u = Auth.user, meta = Auth.ROLE_META[u.role];
      const collapsed = localStorage.getItem('aos.sidebar') === 'collapsed';
      const org = u.role === 'super' ? 'Platform Console' : u.role === 'client' ? (AOS.Calc.clientName(u.clientId) + ' · Portal') : (S.db.settings.agencyName || 'Agency');
      const nav = NAV[u.role].map((it) => it.group ? `<div class="sb-group">${esc(it.group)}</div>`
        : `<a class="sb-link" href="${it[0]}" data-nav="${it[0]}" ${collapsed ? `data-tip="${esc(it[1])}" data-tip-pos="right"` : ''}>${UI.icon(it[2])}<span>${esc(it[1])}</span>${it[3] ? `<span class="cnt hidden" data-count="${it[0]}"></span>` : ''}</a>`).join('');
      const person = u.employeeId ? AOS.Calc.person(u.employeeId) : { name: u.name, photo: u.photo };
      return `<div class="shell ${collapsed ? 'collapsed' : ''}" id="shell">
        <aside class="sidebar" aria-label="Main navigation">
          <a class="sb-brand" href="home"><span class="sb-logo">${UI.icon('orbit')}</span><span class="sb-name">AgencyOS<small class="truncate">${esc(org)}</small></span></a>
          <nav class="sb-nav">${nav}</nav>
          <div class="sb-foot">
            <div class="sb-user">${UI.avatar(person, 'md')}<div class="info"><div class="fw-6 truncate" style="font-size:13px">${esc(u.name)}</div><span class="role-pill tone-${meta.tone}">${meta.label}</span></div>
              <button class="btn btn-ghost btn-icon btn-sm" data-user-menu aria-label="Account menu">${UI.icon('ellipsis-vertical')}</button></div>
          </div>
        </aside>
        <div class="overlay" data-close-sidebar></div>
        <div class="main">
          <header class="topbar">
            <button class="icon-btn menu-toggle" data-open-sidebar aria-label="Open menu">${UI.icon('menu')}</button>
            <button class="icon-btn collapse-toggle" data-collapse aria-label="Collapse sidebar" data-tip="${collapsed ? 'Expand' : 'Collapse'} sidebar" data-tip-pos="bottom">${UI.icon(collapsed ? 'panel-left-open' : 'panel-left-close')}</button>
            <div class="tb-search">${UI.icon('search')}<input class="input" placeholder="${u.role === 'client' ? 'Search projects, posts, pages…' : 'Search clients, projects, tasks, leads…'}" data-open-search readonly aria-label="Open search"><span class="kbd">Ctrl K</span></div>
            <div class="tb-right">
              ${u.role !== 'super' && u.role !== 'client' && Auth.can('post.create') ? `<a class="btn btn-primary btn-sm hide-sm" href="social/compose">${UI.icon('plus')}Create post</a>` : ''}
              <button class="icon-btn" data-switch aria-label="Switch demo account" data-tip="Switch demo role" data-tip-pos="bottom">${UI.icon('repeat-2')}</button>
              <button class="icon-btn" data-theme-toggle aria-label="Toggle dark mode" data-tip-pos="bottom">${UI.icon('moon')}</button>
              <button class="icon-btn" data-notifs aria-label="Notifications" data-tip="Notifications" data-tip-pos="bottom">${UI.icon('bell')}<span class="dot hidden" data-notif-count></span></button>
            </div>
          </header>
          <main id="page" tabindex="-1"></main>
        </div>
      </div>`;
    },

    bindShell() {
      const shell = document.getElementById('shell');
      U.on(shell, 'click', '[data-collapse]', () => {
        const c = shell.classList.toggle('collapsed');
        localStorage.setItem('aos.sidebar', c ? 'collapsed' : 'open');
        const b = shell.querySelector('[data-collapse]');
        b.innerHTML = UI.icon(c ? 'panel-left-open' : 'panel-left-close'); b.dataset.tip = (c ? 'Expand' : 'Collapse') + ' sidebar';
        shell.querySelectorAll('.sb-link').forEach((a) => { if (c) { a.dataset.tip = a.querySelector('span').textContent; a.dataset.tipPos = 'right'; } else { delete a.dataset.tip; } });
      });
      U.on(shell, 'click', '[data-open-sidebar]', () => shell.classList.add('mobile-open'));
      U.on(shell, 'click', '[data-close-sidebar]', () => shell.classList.remove('mobile-open'));
      U.on(shell, 'click', '.sb-link, .sb-brand', () => shell.classList.remove('mobile-open'));
      U.on(shell, 'click', '[data-open-search]', () => App.openSearch());
      U.on(shell, 'keydown', '[data-open-search]', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key.length === 1) { e.preventDefault(); App.openSearch(); } });
      U.on(shell, 'click', '[data-notifs]', (e, el) => App.openNotifications(el));
      U.on(shell, 'click', '[data-switch]', (e, el) => App.openSwitcher(el));
      U.on(shell, 'click', '[data-user-menu]', (e, el) => UI.menu(el, [
        { header: Auth.user.email },
        { label: 'Profile & settings', icon: 'settings', href: 'settings' },
        { label: App.theme() === 'dark' ? 'Light mode' : 'Dark mode', icon: App.theme() === 'dark' ? 'sun' : 'moon', onClick: () => App.setTheme(App.theme() === 'dark' ? 'light' : 'dark') },
        { label: 'Switch demo account', icon: 'repeat-2', onClick: () => App.openSwitcher(el) },
        { sep: true },
        { label: 'Sign out', icon: 'log-out', danger: true, onClick: () => App.logout() },
      ], { align: 'left' }));
    },

    setActiveNav(path) {
      const seg = path.split('/')[0];
      let key = seg;
      if (seg === 'social' && path.startsWith('social/calendar')) key = 'calendar';
      document.querySelectorAll('.sb-link').forEach((a) => {
        const on = a.dataset.nav === key;
        a.classList.toggle('active', on);
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
    },

    refreshBadges() {
      if (!Auth.user || !document.getElementById('shell')) return;
      NAV[Auth.user.role].forEach((it) => {
        if (it.group || !it[3]) return;
        const el = document.querySelector(`[data-count="${it[0]}"]`);
        if (!el) return;
        let n = 0; try { n = it[3](); } catch (e) { n = 0; }
        el.textContent = n; el.classList.toggle('hidden', !n);
      });
      const n = S.where('notifications', (x) => x.userId === Auth.user.id && !x.read).length;
      const dot = document.querySelector('[data-notif-count]');
      if (dot) { dot.textContent = n > 9 ? '9+' : n; dot.classList.toggle('hidden', !n); }
    },

    /* ---------------- notifications ---------------- */
    openNotifications(anchor) {
      UI.closePopovers();
      const list = S.where('notifications', (x) => x.userId === Auth.user.id).sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 25);
      const pop = document.createElement('div');
      pop.className = 'popover';
      pop.style.width = 'min(380px, calc(100vw - 16px))';
      pop.innerHTML = `<div class="row between" style="padding:8px 10px"><b>Notifications</b>${list.some((n) => !n.read) ? '<button class="btn btn-ghost btn-xs" data-readall>Mark all as read</button>' : ''}</div>
        <div>${list.length ? list.map((n) => `<button class="menu-item" data-n="${n.id}" style="align-items:flex-start;${n.read ? '' : 'background:var(--primary-soft)'}">
          <span class="feed-ic tone-${n.read ? 'neutral' : 'primary'}" style="margin-top:2px">${UI.icon(n.icon || 'bell')}</span>
          <span class="grow" style="white-space:normal"><span style="display:block;font-weight:${n.read ? 500 : 600}">${esc(n.text)}</span><span class="muted" style="font-size:11.5px">${U.ago(n.ts)}</span></span></button>`).join('')
          : UI.empty({ icon: 'bell-off', title: 'You\'re all caught up', text: 'New approvals, assignments and payments will show up here.' })}</div>`;
      UI.placePopover(pop, anchor, 'right');
      const close = () => { pop.remove(); document.removeEventListener('mousedown', out, true); };
      pop._close = close;
      const out = (e) => { if (!pop.contains(e.target) && !anchor.contains(e.target)) close(); };
      setTimeout(() => document.addEventListener('mousedown', out, true));
      U.on(pop, 'click', '[data-readall]', () => { list.forEach((n) => { n.read = true; }); S.save(); close(); UI.toast('All notifications marked as read.'); });
      U.on(pop, 'click', '[data-n]', (e, el) => {
        const n = S.get('notifications', el.dataset.n); n.read = true; S.save(); close();
        if (n.link) AOS.Router.go(n.link);
      });
    },

    openSwitcher(anchor) {
      const demos = [['super@demo.com', 'super'], ['admin@demo.com', 'admin'], ['manager@demo.com', 'manager'], ['employee@demo.com', 'employee'], ['client@demo.com', 'client']];
      UI.menu(anchor, [{ header: 'Switch demo account' }].concat(demos.map(([email, role]) => ({
        label: Auth.ROLE_META[role].label + (Auth.user.email === email ? ' (current)' : ''), icon: Auth.ROLE_META[role].icon, onClick: () => { if (Auth.user.email !== email) App.switchAccount(email); },
      }))).concat([{ sep: true }, { label: 'Sign out', icon: 'log-out', danger: true, onClick: () => App.logout() }]), { align: 'right' });
    },

    /* ---------------- global search (Ctrl+K) ---------------- */
    searchIndex() {
      const out = [];
      const role = Auth.role;
      NAV[role].forEach((it) => { if (!it.group) out.push({ type: 'Page', label: it[1], sub: 'Go to ' + it[1], icon: it[2], link: it[0] }); });
      if (role === 'super') {
        S.all('agencies').forEach((a) => out.push({ type: 'Agency', label: a.name, sub: a.city + ' · ' + a.status, icon: 'building-2', link: 'agencies/' + a.id }));
        return out;
      }
      AOS.Scope.projects().forEach((p) => out.push({ type: 'Project', label: p.name, sub: AOS.Calc.clientName(p.clientId) + ' · ' + p.status, icon: 'folder-kanban', link: 'projects/' + p.id }));
      AOS.Scope.posts().forEach((p) => out.push({ type: 'Post', label: p.caption.slice(0, 70), sub: AOS.Calc.clientName(p.clientId) + ' · ' + AOS.Calc.postStatus(p), icon: 'image', link: 'social/post/' + p.id }));
      AOS.Scope.leads().forEach((l) => out.push({ type: 'Lead', label: l.name, sub: l.source + ' · ' + l.status + ' · ' + l.id, icon: 'magnet', link: 'leads/' + l.id }));
      if (role !== 'client') {
        AOS.Scope.clients().forEach((c) => out.push({ type: 'Client', label: c.name, sub: c.id + ' · ' + c.contact.name, icon: 'users-round', link: 'clients/' + c.id }));
        AOS.Scope.tasks().forEach((t) => out.push({ type: 'Task', label: t.title, sub: AOS.Calc.projectName(t.projectId) + ' · ' + t.status, icon: 'list-checks', link: 'tasks/' + t.id }));
        AOS.Scope.employees().forEach((e) => out.push({ type: 'Person', label: e.name, sub: e.designation, icon: 'user-round', link: 'employees/' + e.id }));
      }
      return out;
    },
    openSearch() {
      const idx = App.searchIndex();
      UI.modal({
        size: 'md', cls: 'cmdk',
        body: `<input class="input cmdk-input" placeholder="Type to search… (↑ ↓ to move, Enter to open)" aria-label="Search" autofocus><div class="cmdk-results" role="listbox"></div>`,
        onOpen(root, close) {
          const inp = root.querySelector('input'), res = root.querySelector('.cmdk-results');
          let hl = 0, shown = [];
          const draw = () => {
            const q = inp.value.trim().toLowerCase();
            shown = (q ? idx.filter((x) => (x.label + ' ' + x.sub + ' ' + x.type).toLowerCase().includes(q)) : idx.filter((x) => x.type === 'Page')).slice(0, 40);
            hl = Math.min(hl, Math.max(0, shown.length - 1));
            res.innerHTML = shown.length ? shown.map((x, i) => `<a class="cmdk-item ${i === hl ? 'hl' : ''}" href="${esc(x.link)}" data-i="${i}">${UI.icon(x.icon)}<span class="grow"><span class="truncate" style="display:block;font-weight:550">${esc(x.label)}</span><span class="muted truncate" style="display:block;font-size:12px">${esc(x.sub)}</span></span><span class="ty">${x.type}</span></a>`).join('')
              : UI.empty({ icon: 'search-x', title: 'No results', text: 'Try a client name, project, task or lead ID.' });
          };
          inp.addEventListener('input', () => { hl = 0; draw(); });
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); hl = Math.min(hl + 1, shown.length - 1); draw(); res.querySelector('.hl') && res.querySelector('.hl').scrollIntoView({ block: 'nearest' }); }
            if (e.key === 'ArrowUp') { e.preventDefault(); hl = Math.max(hl - 1, 0); draw(); res.querySelector('.hl') && res.querySelector('.hl').scrollIntoView({ block: 'nearest' }); }
            if (e.key === 'Enter' && shown[hl]) { e.preventDefault(); close(); AOS.Router.go(shown[hl].link); }
          });
          U.on(res, 'click', 'a', () => close());
          draw();
        },
      });
    },
  };

  /* ---------------- global keyboard + store hooks ---------------- */
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && Auth.user) { e.preventDefault(); if (!document.querySelector('.cmdk')) App.openSearch(); }
  });
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-theme-toggle]');
    if (t) App.setTheme(App.theme() === 'dark' ? 'light' : 'dark');
  });

  AOS.App = App;

  /* ---------------- start ---------------- */
  document.addEventListener('DOMContentLoaded', () => {
    S.load();
    S.onChange(() => App.refreshBadges());
    try { localStorage.setItem('aos.base', AOS.Router.base); } catch (e) { /* ignore */ }
    AOS.Router.init();
    Auth.restore();
    // Restore deep link handed over by 404.html (GitHub Pages SPA fallback)
    const redirect = sessionStorage.getItem('aos.redirect');
    if (redirect) { sessionStorage.removeItem('aos.redirect'); history.replaceState({}, '', redirect); }
    if (Auth.user) App.boot(); else App.showLogin();
    // Simulated publishing worker: publishes due scheduled posts.
    setInterval(() => { if (Auth.user && AOS.Social && AOS.Social.runWorker) AOS.Social.runWorker({ silent: false, auto: true }); }, Math.max(10, (S.db.settings.workerIntervalSec || 20)) * 1000);
    setTimeout(() => { if (Auth.user && AOS.Social && AOS.Social.runWorker) AOS.Social.runWorker({ silent: true, auto: true }); }, 1500);
  });
})(window.AOS);
