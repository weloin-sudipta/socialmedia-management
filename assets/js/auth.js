/* Maxagency OS — simulated authentication, role permissions and data scoping.
 * NOTE: demo-only. Passwords live in LocalStorage in plain text; never do this in production.
 */
(function (AOS) {
  'use strict';
  const U = AOS.U;
  const S = AOS.Store;
  const SESSION = 'aos.session';

  const ROLE_META = {
    super: { label: 'Super Admin', tone: 'pink', icon: 'crown', desc: 'Platform owner — agencies, plans & billing' },
    admin: { label: 'Agency Admin', tone: 'primary', icon: 'building-2', desc: 'Runs the agency — clients, team, finance' },
    manager: { label: 'Project Manager', tone: 'info', icon: 'kanban-square', desc: 'Plans projects, reviews & approves work' },
    employee: { label: 'Employee', tone: 'success', icon: 'user-round', desc: 'Works on tasks, posts & daily reports' },
    client: { label: 'Client', tone: 'warning', icon: 'briefcase-business', desc: 'Sees own growth, projects & approvals' },
  };

  /** Permission matrix: action → roles allowed */
  const PERMS = {
    'agency.manage': ['super'], 'plan.manage': ['super'], 'request.review': ['super'],
    'client.create': ['admin'], 'client.edit': ['admin'], 'client.archive': ['admin'], 'client.view': ['admin', 'manager'],
    'project.create': ['admin', 'manager'], 'project.edit': ['admin', 'manager'],
    'task.create': ['admin', 'manager'], 'task.edit': ['admin', 'manager'], 'task.approve': ['admin', 'manager'], 'task.submit': ['admin', 'manager', 'employee'],
    'milestone.approve': ['admin', 'manager'],
    'post.create': ['admin', 'manager', 'employee'], 'post.approve': ['admin', 'manager'], 'post.publish': ['admin', 'manager'], 'post.clientApprove': ['client'],
    'account.connect': ['admin', 'manager'],
    'lead.create': ['admin', 'manager', 'employee'], 'lead.edit': ['admin', 'manager', 'employee'], 'lead.assign': ['admin', 'manager'],
    'sub.manage': ['admin'], 'payment.record': ['admin'], 'payment.verify': ['admin'], 'finance.view': ['admin'],
    'employee.manage': ['admin'], 'team.manage': ['admin'], 'perf.view': ['admin', 'manager'],
    'announce': ['admin'], 'bug.create': ['admin', 'manager', 'employee', 'client'], 'file.upload': ['admin', 'manager', 'employee', 'client'],
    'release.manage': ['admin', 'manager'], 'contract.manage': ['admin'], 'contract.sign': ['client'],
    'feed.employees': ['admin', 'manager'], 'internal.chat': ['admin', 'manager', 'employee'],
  };

  const Auth = {
    ROLE_META, PERMS,
    user: null,
    get role() { return Auth.user ? Auth.user.role : null; },
    /** employee record for staff roles */
    get emp() { return Auth.user && Auth.user.employeeId ? S.get('employees', Auth.user.employeeId) : null; },
    get clientId() { return Auth.user ? Auth.user.clientId || null : null; },
    get empId() { return Auth.user ? Auth.user.employeeId || null : null; },

    restore() {
      const id = localStorage.getItem(SESSION);
      Auth.user = id ? S.get('users', id) : null;
      return Auth.user;
    },
    login(email, password) {
      const u = S.all('users').find((x) => x.email.toLowerCase() === String(email).trim().toLowerCase());
      if (!u) return { error: 'No account found with this email. Try one of the demo accounts below.' };
      if (u.loginDisabled) return { error: 'This agency workspace is not part of the demo. Use one of the demo accounts below.' };
      if (u.status === 'Disabled') return { error: 'This account has been disabled by an administrator.' };
      if (u.password !== password) return { error: 'Incorrect password. All demo accounts use 123456.' };
      u.lastLogin = new Date().toISOString();
      S.save(true);
      localStorage.setItem(SESSION, u.id);
      Auth.user = u;
      return { user: u };
    },
    logout() { localStorage.removeItem(SESSION); Auth.user = null; },

    is(...roles) { return !!Auth.user && roles.includes(Auth.user.role); },
    can(action) { return !!Auth.user && (PERMS[action] || []).includes(Auth.user.role); },

    /** id to stamp on activities/comments: employee id, 'client:CL-x', or user id */
    actorId() {
      if (!Auth.user) return null;
      if (Auth.user.employeeId) return Auth.user.employeeId;
      if (Auth.user.clientId) return 'client:' + Auth.user.clientId;
      return Auth.user.id;
    },
    /** ids of employees the current manager leads (team members + project team members) */
    managedEmpIds() {
      if (!Auth.is('manager')) return [];
      const me = Auth.empId;
      const fromTeams = S.where('teams', (t) => t.leadId === me).flatMap((t) => t.memberIds);
      const fromReports = S.where('employees', (e) => e.managerId === me).map((e) => e.id);
      const fromProjects = S.where('projects', (p) => p.managerId === me).flatMap((p) => p.team);
      return U.uniq([...fromTeams, ...fromReports, ...fromProjects]).filter((id) => id !== me);
    },
  };

  /* ------------------------------------------------------------------
   * Scope: every list a page shows must come through here so each role
   * only ever sees records it is entitled to (client isolation!).
   * ------------------------------------------------------------------ */
  const Scope = {
    projects() {
      const all = S.all('projects');
      switch (Auth.role) {
        case 'admin': return all;
        case 'manager': return all.filter((p) => p.managerId === Auth.empId || p.team.includes(Auth.empId));
        case 'employee': return all.filter((p) => p.team.includes(Auth.empId) || S.all('tasks').some((t) => t.projectId === p.id && (t.assignees || []).includes(Auth.empId)));
        case 'client': return all.filter((p) => p.clientId === Auth.clientId && p.status !== 'Cancelled');
        default: return [];
      }
    },
    projectIds() { return Scope.projects().map((p) => p.id); },
    clients() {
      const all = S.all('clients');
      if (Auth.is('admin')) return all;
      if (Auth.is('manager', 'employee')) { const ids = U.uniq(Scope.projects().map((p) => p.clientId)); return all.filter((c) => ids.includes(c.id) || c.accountManagerId === Auth.empId); }
      if (Auth.is('client')) return all.filter((c) => c.id === Auth.clientId);
      return [];
    },
    clientIds() { return Scope.clients().map((c) => c.id); },
    tasks() {
      const all = S.all('tasks');
      if (Auth.is('admin')) return all;
      if (Auth.is('manager')) { const pids = Scope.projectIds(); return all.filter((t) => t.managerId === Auth.empId || pids.includes(t.projectId)); }
      if (Auth.is('employee')) return all.filter((t) => (t.assignees || []).includes(Auth.empId));
      return []; // clients never see raw tasks (internal notes) — use Scope.clientTasks()
    },
    /** Client-safe task summary (no comments/internal notes). */
    clientTasks() {
      if (!Auth.is('client')) return [];
      return S.all('tasks').filter((t) => t.clientId === Auth.clientId && t.status !== 'Cancelled')
        .map((t) => ({ id: t.id, title: t.title, projectId: t.projectId, status: t.status, deadline: t.deadline, completedAt: t.completedAt }));
    },
    milestones() { const pids = Scope.projectIds(); return S.all('milestones').filter((m) => pids.includes(m.projectId) && (!Auth.is('client') || m.clientVisible)); },
    bugs() { const pids = Scope.projectIds(); return S.all('bugs').filter((b) => pids.includes(b.projectId) && (!Auth.is('client') || b.clientVisible)); },
    releases() { const pids = Scope.projectIds(); return S.all('releases').filter((r) => pids.includes(r.projectId)); },
    /** Clients never see drafts; managers/employees don't handle contracts. */
    contracts() {
      if (Auth.is('admin')) return S.all('contracts');
      if (Auth.is('client')) return S.all('contracts').filter((c) => c.clientId === Auth.clientId && c.status !== 'Draft');
      return [];
    },
    accounts() { const cids = Auth.is('admin') ? null : Scope.clientIds(); return S.all('socialAccounts').filter((a) => !cids || cids.includes(a.clientId)); },
    posts() {
      const all = S.all('posts');
      if (Auth.is('admin')) return all;
      if (Auth.is('client')) return all.filter((p) => p.clientId === Auth.clientId && p.status !== 'Draft');
      const cids = Scope.clientIds();
      return all.filter((p) => cids.includes(p.clientId) || p.createdBy === Auth.empId);
    },
    leads() {
      const all = S.all('leads');
      if (Auth.is('admin')) return all;
      if (Auth.is('client')) return all.filter((l) => l.clientId === Auth.clientId);
      if (Auth.is('manager')) { const cids = Scope.clientIds(); return all.filter((l) => cids.includes(l.clientId) || l.assignedTo === Auth.empId); }
      if (Auth.is('employee')) return all.filter((l) => l.assignedTo === Auth.empId);
      return [];
    },
    subscriptions() {
      if (Auth.is('admin')) return S.all('subscriptions');
      if (Auth.is('client')) return S.all('subscriptions').filter((s) => s.clientId === Auth.clientId);
      return [];
    },
    payments() {
      if (Auth.is('admin')) return S.all('payments');
      if (Auth.is('client')) return S.all('payments').filter((p) => p.clientId === Auth.clientId && p.status !== 'Rejected');
      return [];
    },
    employees() {
      const all = S.all('employees');
      if (Auth.is('admin')) return all;
      if (Auth.is('manager')) { const ids = Auth.managedEmpIds().concat(Auth.empId); return all.filter((e) => ids.includes(e.id)); }
      if (Auth.is('employee')) return all.filter((e) => e.id === Auth.empId);
      return [];
    },
    files() {
      const all = S.all('files');
      if (Auth.is('admin')) return all;
      if (Auth.is('client')) return all.filter((f) => f.clientId === Auth.clientId && f.clientVisible);
      const cids = Scope.clientIds(); return all.filter((f) => cids.includes(f.clientId) || f.uploadedBy === Auth.empId);
    },
    /** kind: 'internal' | 'client' */
    threads(kind) {
      let all = S.all('threads');
      if (kind) all = all.filter((t) => t.kind === kind);
      if (Auth.is('admin')) return all;
      if (Auth.is('client')) return all.filter((t) => t.kind === 'client' && t.clientId === Auth.clientId);
      if (Auth.is('manager', 'employee')) return all.filter((t) => t.participants.includes(Auth.empId) || (t.kind === 'internal' && t.type === 'project' && Scope.projectIds().includes(t.projectId)));
      return [];
    },
    /**
     * Activities by feed:
     *  'company' → company-wide entries
     *  'employee' → entries by staff (own for employee, team for manager, all for admin)
     *  'client' → only clientVisible entries for the logged-in client (or given clientId)
     *  'mine' → entries authored by current actor
     */
    activities(feed = 'company', clientId) {
      const all = S.all('activities');
      if (feed === 'client') { const cid = Auth.is('client') ? Auth.clientId : clientId; return all.filter((a) => a.clientId === cid && a.clientVisible); }
      if (Auth.is('client')) return all.filter((a) => a.clientId === Auth.clientId && a.clientVisible);
      if (feed === 'company') return all.filter((a) => a.company);
      if (feed === 'mine') return all.filter((a) => a.actorId === Auth.actorId());
      if (feed === 'employee') {
        const isStaff = (id) => !!S.get('employees', id);
        if (Auth.is('admin')) return all.filter((a) => isStaff(a.actorId));
        if (Auth.is('manager')) { const ids = Auth.managedEmpIds().concat(Auth.empId); return all.filter((a) => ids.includes(a.actorId)); }
        return all.filter((a) => a.actorId === Auth.empId);
      }
      return [];
    },
  };

  /* ------------------------------------------------------------------ login page */
  function renderLogin(root) {
    const demos = [['super', 'super@demo.com', 'Vikram Mehta'], ['admin', 'admin@demo.com', 'Ananya Rao'], ['manager', 'manager@demo.com', 'Karan Malhotra'], ['employee', 'employee@demo.com', 'Arjun Nair'], ['client', 'client@demo.com', 'Rajesh Gupta · Spice Route']];
    const UI = AOS.UI;
    root.innerHTML = `<div class="login">
      <aside class="login-art">
        <div class="row" style="gap:10px"><span class="sb-logo">${UI.icon('orbit')}</span><span style="font-weight:750;font-size:18px">Maxagency OS</span></div>
        <div style="position:relative;z-index:1">
          <h2>Run your entire marketing agency from one calm workspace.</h2>
          <p>Clients, projects, social publishing, leads, subscriptions and team performance — with a dedicated portal for every client.</p>
        </div>
        <div class="login-feats">
          <div class="login-feat">${UI.icon('users-round')}<div><b>5 role-based workspaces</b><br>Super Admin to Client</div></div>
          <div class="login-feat">${UI.icon('calendar-clock')}<div><b>Social Studio</b><br>Compose, approve, schedule</div></div>
          <div class="login-feat">${UI.icon('indian-rupee')}<div><b>Partial payments</b><br>Advance & balance tracking</div></div>
          <div class="login-feat">${UI.icon('shield-check')}<div><b>Client isolation</b><br>Each client sees only their data</div></div>
        </div>
      </aside>
      <main class="login-form">
        <div class="login-card anim-in">
          <div class="row between" style="margin-bottom:22px">
            <div class="row" style="gap:10px"><span class="sb-logo">${UI.icon('orbit')}</span><b style="font-size:17px">Maxagency OS</b></div>
            <button class="icon-btn" data-theme-toggle aria-label="Toggle dark mode">${UI.icon('moon')}</button>
          </div>
          <h1 style="font-size:24px;letter-spacing:-.03em">Welcome back</h1>
          <p class="text-2" style="margin:4px 0 20px">Sign in to your workspace, or pick a demo account below.</p>
          <form id="loginForm" class="stack" style="gap:12px" novalidate>
            ${UI.field('Email address', `<input class="input" id="lg-email" type="email" name="email" autocomplete="username" placeholder="you@agency.com" required>`, { for: 'lg-email' })}
            ${UI.field('Password', `<input class="input" id="lg-pass" type="password" name="password" autocomplete="current-password" placeholder="••••••" required minlength="4">`, { for: 'lg-pass' })}
            <div id="lg-err" class="hidden"></div>
            <button class="btn btn-primary btn-lg btn-block" type="submit">${UI.icon('log-in')}Sign in</button>
          </form>
          <div class="row" style="margin:22px 0 12px;gap:10px"><hr style="flex:1;margin:0"><span class="muted" style="font-size:12px;font-weight:600">ONE-CLICK DEMO ACCOUNTS</span><hr style="flex:1;margin:0"></div>
          <div class="demo-accounts">
            ${demos.map(([role, email, name]) => { const m = ROLE_META[role]; return `<button class="demo-acc" data-demo="${email}"><span class="ic tone-${m.tone}">${UI.icon(m.icon)}</span><span style="min-width:0"><span class="t">${m.label}</span><span class="d" style="display:block">${U.esc(name)} — ${m.desc}</span></span><span class="go">${UI.icon('arrow-right')}</span></button>`; }).join('')}
          </div>
          <p class="muted" style="font-size:12px;margin-top:16px;text-align:center">${UI.icon('info', 'ico-xs')} Simulated login for demonstration. All demo passwords are <b>123456</b>.</p>
        </div>
      </main></div>`;
    const form = root.querySelector('#loginForm');
    const err = root.querySelector('#lg-err');
    const go = (email, pw) => {
      const res = Auth.login(email, pw);
      if (res.error) { err.className = ''; err.innerHTML = UI.callout(U.esc(res.error), 'danger'); return; }
      UI.toast(`Signed in as <b>${U.esc(res.user.name)}</b> · ${ROLE_META[res.user.role].label}`);
      AOS.App.boot('home');
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      go(form.email.value, form.password.value);
    });
    U.on(root, 'click', '[data-demo]', (e, el) => { form.email.value = el.dataset.demo; form.password.value = '123456'; go(el.dataset.demo, '123456'); });
  }

  AOS.Auth = Auth;
  AOS.Scope = Scope;
  AOS.renderLogin = renderLogin;
})(window.AOS);
