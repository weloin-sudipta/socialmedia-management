/* Maxagency OS — application shell: role navigation, topbar, theme, search, notifications, boot. */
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
  const openTickets = () => AOS.Scope.bugs().filter((t) => ['Open', 'Requested'].includes(t.status)).length;
  const toSign = () => AOS.Scope.contracts().filter((c) => AOS.Contracts && AOS.Contracts.awaiting(c)).length;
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
      ['projects', 'Projects', 'folder-kanban'], ['tasks', 'Tasks', 'list-checks', awaitingReview], ['tickets', 'Tickets', 'ticket', openTickets],
      { group: 'Team' }, ['employees', 'Employees', 'id-card'], ['teams', 'Teams', 'users'],
      { group: 'Marketing' }, ['social', 'Social Studio', 'send', postsAwaiting], ['calendar', 'Content Calendar', 'calendar-days'],
      { group: 'Collaboration' }, ['activity', 'Activity Hub', 'activity'], ['messages', 'Communication', 'messages-square'],
      { group: 'Business' }, ['contracts', 'Contracts', 'file-signature', toSign], ['reports', 'Reports', 'bar-chart-3'], ['subscriptions', 'Subscriptions', 'indian-rupee', pendingPayments], ['settings', 'Settings', 'settings'],
    ],
    manager: [
      { group: 'Workspace' },
      ['home', 'Overview', 'layout-dashboard'], ['projects', 'Projects', 'folder-kanban'], ['tasks', 'Tasks', 'list-checks', awaitingReview], ['tickets', 'Tickets', 'ticket', openTickets],
      ['clients', 'Clients', 'users-round'], ['leads', 'Leads', 'magnet'], ['employees', 'My Team', 'id-card'],
      { group: 'Marketing' }, ['social', 'Social Studio', 'send', postsAwaiting], ['calendar', 'Content Calendar', 'calendar-days'],
      { group: 'Collaboration' }, ['activity', 'Activity Hub', 'activity'], ['messages', 'Communication', 'messages-square'], ['worklogs', 'Work Logs', 'notebook-pen'],
      { group: 'Insights' }, ['reports', 'Reports', 'bar-chart-3'], ['settings', 'Settings', 'settings'],
    ],
    employee: [
      { group: 'My Work' },
      ['home', 'My Dashboard', 'layout-dashboard'], ['tasks', 'My Tasks', 'list-checks', myOpenTasks], ['projects', 'My Projects', 'folder-kanban'], ['tickets', 'Tickets', 'ticket'],
      ['worklogs', 'Daily Work Log', 'notebook-pen'], ['leads', 'My Leads', 'magnet'],
      { group: 'Marketing' }, ['social', 'Social Studio', 'send'], ['calendar', 'Content Calendar', 'calendar-days'],
      { group: 'Collaboration' }, ['activity', 'Activity Hub', 'activity'], ['messages', 'Communication', 'messages-square'],
      { group: 'Account' }, ['settings', 'Profile & Settings', 'settings'],
    ],
    client: [
      { group: 'Your Business' },
      ['home', 'Overview', 'layout-dashboard'], ['social', 'Social Performance', 'trending-up', clientApprovals], ['leads', 'Leads', 'magnet'],
      ['projects', 'Projects', 'folder-kanban'], ['tickets', 'Tickets', 'ticket'], ['reports', 'Monthly Reports', 'file-bar-chart'],
      { group: 'Work With Us' }, ['messages', 'Messages', 'messages-square'], ['files', 'Files & Deliverables', 'folder-open'], ['contracts', 'Contracts', 'file-signature', toSign], ['subscriptions', 'Billing', 'receipt-indian-rupee'],
      ['activity', 'Updates', 'activity'], ['settings', 'Settings', 'settings'],
    ],
  };

  /* Language: translates navigation + top bar chrome (demo scope — page content stays English). */
  const LANGS = { en: 'English', hi: 'हिन्दी (Hindi)', bn: 'বাংলা (Bengali)' };
  const TR = {
    hi: { Workspace: 'वर्कस्पेस', Team: 'टीम', Marketing: 'मार्केटिंग', Collaboration: 'सहयोग', Business: 'व्यवसाय', Insights: 'इनसाइट्स', 'My Work': 'मेरा काम', Account: 'खाता', 'Your Business': 'आपका व्यवसाय', 'Work With Us': 'हमारे साथ काम', Platform: 'प्लेटफ़ॉर्म',
      Overview: 'ओवरव्यू', Clients: 'क्लाइंट', Leads: 'लीड्स', Projects: 'प्रोजेक्ट्स', Tasks: 'टास्क', Employees: 'कर्मचारी', Teams: 'टीमें', 'Social Studio': 'सोशल स्टूडियो', 'Content Calendar': 'कंटेंट कैलेंडर', 'Activity Hub': 'एक्टिविटी हब', Communication: 'संचार', Reports: 'रिपोर्ट्स', Subscriptions: 'सब्सक्रिप्शन', Settings: 'सेटिंग्स',
      'My Team': 'मेरी टीम', 'Work Logs': 'वर्क लॉग', 'My Dashboard': 'मेरा डैशबोर्ड', 'My Tasks': 'मेरे टास्क', 'My Projects': 'मेरे प्रोजेक्ट्स', 'Daily Work Log': 'दैनिक वर्क लॉग', 'My Leads': 'मेरी लीड्स', 'Profile & Settings': 'प्रोफ़ाइल और सेटिंग्स', 'Social Performance': 'सोशल परफॉर्मेंस', 'Monthly Reports': 'मासिक रिपोर्ट', Messages: 'संदेश', 'Files & Deliverables': 'फ़ाइलें और डिलीवरेबल्स', Billing: 'बिलिंग', Updates: 'अपडेट्स',
      Agencies: 'एजेंसियाँ', 'Agency Admins': 'एजेंसी एडमिन', 'Subscription Plans': 'सब्सक्रिप्शन प्लान', 'Subscription Requests': 'सब्सक्रिप्शन अनुरोध', 'Platform Users': 'प्लेटफ़ॉर्म यूज़र्स', Payments: 'भुगतान',
      'Quick Create': 'जल्दी बनाएँ', Search: 'खोजें…', Home: 'होम' },
    bn: { Workspace: 'ওয়ার্কস্পেস', Team: 'টিম', Marketing: 'মার্কেটিং', Collaboration: 'সহযোগিতা', Business: 'ব্যবসা', Insights: 'ইনসাইটস', 'My Work': 'আমার কাজ', Account: 'অ্যাকাউন্ট', 'Your Business': 'আপনার ব্যবসা', 'Work With Us': 'আমাদের সাথে কাজ', Platform: 'প্ল্যাটফর্ম',
      Overview: 'ওভারভিউ', Clients: 'ক্লায়েন্ট', Leads: 'লিড', Projects: 'প্রজেক্ট', Tasks: 'টাস্ক', Employees: 'কর্মী', Teams: 'টিমগুলি', 'Social Studio': 'সোশ্যাল স্টুডিও', 'Content Calendar': 'কনটেন্ট ক্যালেন্ডার', 'Activity Hub': 'অ্যাক্টিভিটি হাব', Communication: 'যোগাযোগ', Reports: 'রিপোর্ট', Subscriptions: 'সাবস্ক্রিপশন', Settings: 'সেটিংস',
      'My Team': 'আমার টিম', 'Work Logs': 'কাজের লগ', 'My Dashboard': 'আমার ড্যাশবোর্ড', 'My Tasks': 'আমার টাস্ক', 'My Projects': 'আমার প্রজেক্ট', 'Daily Work Log': 'দৈনিক কাজের লগ', 'My Leads': 'আমার লিড', 'Profile & Settings': 'প্রোফাইল ও সেটিংস', 'Social Performance': 'সোশ্যাল পারফরম্যান্স', 'Monthly Reports': 'মাসিক রিপোর্ট', Messages: 'বার্তা', 'Files & Deliverables': 'ফাইল ও ডেলিভারেবল', Billing: 'বিলিং', Updates: 'আপডেট',
      Agencies: 'এজেন্সি', 'Agency Admins': 'এজেন্সি অ্যাডমিন', 'Subscription Plans': 'সাবস্ক্রিপশন প্ল্যান', 'Subscription Requests': 'সাবস্ক্রিপশন অনুরোধ', 'Platform Users': 'প্ল্যাটফর্ম ইউজার', Payments: 'পেমেন্ট',
      'Quick Create': 'দ্রুত তৈরি', Search: 'খুঁজুন…', Home: 'হোম' },
  };
  const lang = () => { try { return localStorage.getItem('aos.lang') || 'en'; } catch (e) { return 'en'; } };
  const t = (str) => (TR[lang()] || {})[str] || str;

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
      document.documentElement.lang = lang();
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
      document.title = 'Sign in · Maxagency OS';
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
      const nav = NAV[u.role].map((it) => it.group ? `<div class="sb-group">${esc(t(it.group))}</div>`
        : `<a class="sb-link" href="${it[0]}" data-nav="${it[0]}" ${collapsed ? `data-tip="${esc(t(it[1]))}" data-tip-pos="right"` : ''}>${UI.icon(it[2])}<span>${esc(t(it[1]))}</span>${it[3] ? `<span class="cnt hidden" data-count="${it[0]}"></span>` : ''}</a>`).join('');
      const person = u.employeeId ? AOS.Calc.person(u.employeeId) : { name: u.name, photo: u.photo };
      const quick = App.quickItems();
      const hasChat = NAV[u.role].some((it) => it[0] === 'messages');
      return `<div class="shell ${collapsed ? 'collapsed' : ''}" id="shell">
        <aside class="sidebar" aria-label="Main navigation">
          <div class="sb-brand"><a class="sb-home" href="home"><span class="sb-logo">${UI.icon('orbit')}</span><span class="sb-name">Maxagency <em>OS</em><small class="truncate">${esc(org)}</small></span></a>
            <button class="sb-collapse collapse-toggle" data-collapse aria-label="Collapse sidebar">${UI.icon(collapsed ? 'panel-left-open' : 'panel-left-close')}</button></div>
          <nav class="sb-nav">${nav}</nav>
          <div class="sb-foot">
            <div class="sb-user">${UI.avatar(person, 'md')}<div class="info"><div class="nm truncate">${esc(u.name)}</div><span class="role-pill">${meta.label}</span></div>
              <button class="sb-out" data-logout aria-label="Sign out" data-tip="Sign out" data-tip-pos="top">${UI.icon('log-out')}</button></div>
          </div>
        </aside>
        <div class="overlay" data-close-sidebar></div>
        <div class="main">
          <header class="topbar">
            <button class="icon-btn menu-toggle" data-open-sidebar aria-label="Open menu">${UI.icon('menu')}</button>
            <div class="tb-search"><span class="tb-search-ic">${UI.icon('search')}</span><input class="input" placeholder="${lang() !== 'en' ? esc(t('Search')) : u.role === 'client' ? 'Search projects, posts, pages…' : 'Search clients, projects, tasks, leads…'}" data-open-search readonly aria-label="Open search"><span class="kbd">Ctrl K</span></div>
            <div class="tb-right">
              ${quick.length ? `<button class="btn btn-primary tb-quick" data-quick aria-haspopup="menu">${UI.icon('plus')}<span class="hide-sm">${esc(t('Quick Create'))}</span>${UI.icon('chevron-down', 'ico-sm')}</button>` : ''}
              <button class="tb-theme" data-theme-toggle aria-label="Toggle dark mode" data-tip-pos="bottom">${UI.icon('sun')}</button>
              <div class="tb-tools">
                <button class="tb-tool t-lang" data-lang aria-label="Change language" data-tip="Language" data-tip-pos="bottom">${UI.icon('languages')}</button>
                <button class="tb-tool t-full hide-sm" data-fullscreen aria-label="Toggle full screen" data-tip="Full screen" data-tip-pos="bottom">${UI.icon('maximize')}</button>
                ${hasChat ? `<a class="tb-tool t-chat" href="messages" aria-label="Chats" data-tip="Chats" data-tip-pos="bottom">${UI.icon('messages-square')}</a>` : ''}
                <button class="tb-tool t-bell" data-notifs aria-label="Notifications" data-tip="Notifications" data-tip-pos="bottom">${UI.icon('bell')}<span class="dot hidden" data-notif-count></span></button>
              </div>
              <button class="tb-user" data-user-menu aria-label="Account menu">${UI.avatar(person, 'sm')}<span class="hide-sm"><b>${esc((u.name || '').split(' ')[0])}</b><small>${meta.label}</small></span>${UI.icon('chevron-down', 'ico-sm')}</button>
            </div>
          </header>
          <div class="page-strip"><h2 data-strip-title></h2><nav class="strip-crumbs" aria-label="Breadcrumb" data-strip-crumbs></nav></div>
          <main id="page" tabindex="-1"></main>
        </div>
      </div>`;
    },

    /** Quick Create menu entries the current role is allowed to use */
    quickItems() {
      const can = (a) => Auth.can(a), go = (p) => () => AOS.Router.go(p);
      return [
        can('client.create') && { label: 'New client', icon: 'user-plus', onClick: go('clients/new') },
        can('project.create') && AOS.Projects && { label: 'New project', icon: 'folder-plus', onClick: () => AOS.Projects.openForm({}) },
        can('task.create') && AOS.Tasks && { label: 'New task', icon: 'list-plus', onClick: () => AOS.Tasks.openForm({}) },
        can('post.create') && !Auth.is('client') && { label: 'New social post', icon: 'send', onClick: go('social/compose') },
        can('bug.create') && AOS.Projects && { label: 'New ticket', icon: 'ticket', onClick: () => AOS.Projects.openTicket({}) },
        can('contract.manage') && AOS.Contracts && { label: 'New contract', icon: 'file-signature', onClick: () => AOS.Contracts.openForm({}) },
        can('lead.create') && AOS.Leads && { label: 'New lead', icon: 'magnet', onClick: () => AOS.Leads.openForm({}) },
        can('sub.manage') && AOS.Subs && { label: 'New subscription', icon: 'receipt', onClick: () => AOS.Subs.openForm({}) },
      ].filter(Boolean);
    },

    toggleFullscreen() {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => UI.toast('Full screen is not available in this browser.', 'error'));
    },

    setLang(code) {
      try { localStorage.setItem('aos.lang', code); } catch (e) { /* private mode */ }
      App.boot(AOS.Router.path() + AOS.Router.search());
      if (code !== 'en') UI.toast(`Menu language set to ${LANGS[code]}. Page content stays in English in this demo.`, 'info');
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
      U.on(shell, 'click', '[data-quick]', (e, el) => UI.menu(el, App.quickItems(), { align: 'right' }));
      U.on(shell, 'click', '[data-fullscreen]', () => App.toggleFullscreen());
      U.on(shell, 'click', '[data-logout]', () => App.logout());
      U.on(shell, 'click', '[data-lang]', (e, el) => UI.menu(el, [{ header: 'Menu language' }, ...Object.entries(LANGS).map(([code, label]) => ({ label: (lang() === code ? '✓ ' : '') + label, icon: 'languages', onClick: () => App.setLang(code) }))], { align: 'right' }));
      U.on(shell, 'click', '[data-user-menu]', (e, el) => UI.menu(el, [
        { header: `${Auth.user.name} · ${Auth.user.email}` },
        { label: 'Profile & settings', icon: 'settings', href: 'settings' },
        { label: App.theme() === 'dark' ? 'Light mode' : 'Dark mode', icon: App.theme() === 'dark' ? 'sun' : 'moon', onClick: () => App.setTheme(App.theme() === 'dark' ? 'light' : 'dark') },
        { label: 'Language', icon: 'languages', onClick: () => UI.menu(el, Object.entries(LANGS).map(([code, label]) => ({ label: (lang() === code ? '✓ ' : '') + label, onClick: () => App.setLang(code) })), { align: 'right' }) },
        { label: 'Switch demo account', icon: 'repeat-2', onClick: () => App.openSwitcher(el) },
        { sep: true },
        { label: 'Sign out', icon: 'log-out', danger: true, onClick: () => App.logout() },
      ], { align: 'right' }));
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
      // page strip: section title + "Group / Page" crumb from the role's nav
      let group = '', label = '';
      for (const it of NAV[Auth.user.role]) { if (it.group) group = it.group; else if (it[0] === key) { label = it[1]; break; } }
      if (!label) { const r = AOS.Router.current && AOS.Router.current.route; label = r && typeof r.title === 'string' ? r.title : ''; group = ''; }
      App.setStrip(label || 'Home', [group && { label: group }, label && { label }].filter(Boolean));
    },

    /** Top strip: title + "Home / …" breadcrumb. crumbs = [{label, href?}]; record pages call this via UI.pageHeader. */
    setStrip(title, crumbs) {
      const st = document.querySelector('[data-strip-title]'), sc = document.querySelector('[data-strip-crumbs]');
      if (st) st.textContent = t(title);
      if (sc) sc.innerHTML = [{ label: 'Home', href: 'home' }].concat(crumbs).map((c, i, a) => (i ? '<span>/</span>' : '')
        + (c.href ? `<a href="${esc(c.href)}">${esc(t(c.label))}</a>` : i === a.length - 1 ? `<b>${esc(t(c.label))}</b>` : `<span>${esc(t(c.label))}</span>`)).join('');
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

  document.addEventListener('fullscreenchange', () => {
    const b = document.querySelector('[data-fullscreen]');
    if (b) b.innerHTML = UI.icon(document.fullscreenElement ? 'minimize' : 'maximize');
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
