/* Maxagency OS — Settings (all roles): profile, appearance, workspace, notifications, demo data. */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, UI = AOS.UI, Auth = AOS.Auth, esc = U.esc, R = AOS.Router;

  const NOTIF_TYPES = {
    super: [['requests', 'New subscription requests'], ['payments', 'Failed platform payments'], ['trials', 'Trials ending soon']],
    admin: [['payments', 'Payments needing verification'], ['overdue', 'Overdue tasks'], ['clients', 'New clients & leads'], ['social', 'Failed social posts']],
    manager: [['review', 'Work submitted for review'], ['overdue', 'Overdue tasks on my projects'], ['posts', 'Posts awaiting approval']],
    employee: [['assigned', 'New task assignments'], ['rework', 'Rework requests'], ['approved', 'Approvals of my work']],
    client: [['approvals', 'Posts awaiting my approval'], ['milestones', 'Milestones completed'], ['reports', 'Monthly reports']],
  };

  function profileTab(el) {
    const u = Auth.user, e = Auth.emp;
    const photo = (e && e.photo) || u.photo || null;
    el.innerHTML = `<div class="card" style="max-width:760px"><div class="card-h"><h3>${UI.icon('user-round')}Your profile</h3></div><div class="card-b">
      <form id="pf" class="form-grid">
        <div class="span-2 row" style="gap:14px"><span id="av">${UI.avatar({ name: u.name, photo }, 'xl')}</span>
          <div><label class="btn btn-sm" style="cursor:pointer">${UI.icon('upload')}Upload photo<input type="file" accept="image/*" id="ph" class="sr-only"></label>
          ${photo ? `<button type="button" class="btn btn-sm btn-ghost" data-rmphoto>Remove</button>` : ''}<div class="help" style="margin-top:6px">JPG or PNG. Resized automatically.</div></div></div>
        ${UI.field('Full name', `<input class="input" name="name" required value="${esc(u.name)}">`, { required: true })}
        ${UI.field('Email', `<input class="input" value="${esc(u.email)}" readonly>`, { help: 'Login email can only be changed by an administrator.' })}
        ${UI.field('Phone', `<input class="input" name="phone" value="${esc((e && e.phone) || u.phone || '')}" placeholder="+91 98xxx xxxxx" pattern="[+0-9 ]{8,16}">`)}
        ${UI.field('Title', `<input class="input" name="title" value="${esc((e && e.designation) || u.title || '')}" ${e && !Auth.is('admin') ? 'readonly' : ''}>`, { help: e && !Auth.is('admin') ? 'Designation is managed by your agency admin.' : '' })}
        <div class="span-2 row" style="justify-content:flex-end"><button class="btn btn-primary" type="submit">${UI.icon('check')}Save profile</button></div>
      </form></div></div>
      <div class="card" style="max-width:760px;margin-top:16px"><div class="card-h"><h3>${UI.icon('key-round')}Password</h3>${UI.simTag()}</div><div class="card-b">
      <form id="pw" class="form-grid">
        ${UI.field('Current password', '<input class="input" type="password" name="cur" required autocomplete="current-password">', { required: true })}
        ${UI.field('New password', '<input class="input" type="password" name="nw" required minlength="6" autocomplete="new-password">', { required: true, help: 'At least 6 characters.' })}
        <div class="span-2 row" style="justify-content:flex-end"><button class="btn" type="submit">${UI.icon('lock')}Update password</button></div>
      </form></div></div>`;
    let newPhoto;
    el.querySelector('#ph').onchange = async (ev) => {
      const f = await UI.readFile(ev.target.files[0], { maxDim: 256 });
      if (!f || !f.dataUrl) { UI.toast('Could not read that image.', 'error'); return; }
      newPhoto = f.dataUrl;
      el.querySelector('#av').innerHTML = UI.avatar({ name: u.name, photo: newPhoto }, 'xl');
    };
    U.on(el, 'click', '[data-rmphoto]', () => { newPhoto = null; el.querySelector('#av').innerHTML = UI.avatar({ name: u.name }, 'xl'); });
    el.querySelector('#pf').onsubmit = (ev) => {
      ev.preventDefault();
      const f = ev.target; if (!UI.validate(f)) return;
      const v = UI.formValues(f);
      u.name = v.name; u.phone = v.phone; u.title = v.title;
      if (newPhoto !== undefined) u.photo = newPhoto;
      if (e) { e.name = v.name; e.phone = v.phone; if (Auth.is('admin')) e.designation = v.title; if (newPhoto !== undefined) e.photo = newPhoto; }
      if (Auth.is('client')) { const c = S.get('clients', Auth.clientId); if (c) { c.contact.name = v.name; c.contact.phone = v.phone; } }
      S.save();
      UI.toast('Profile saved.');
      AOS.App.boot('settings');
    };
    el.querySelector('#pw').onsubmit = (ev) => {
      ev.preventDefault();
      const f = ev.target; if (!UI.validate(f)) return;
      if (f.cur.value !== u.password) { UI.toast('Current password is incorrect.', 'error'); f.cur.focus(); return; }
      u.password = f.nw.value; S.save(); f.reset();
      UI.toast('Password updated. (Demo: stored locally in your browser.)');
    };
  }

  function appearanceTab(el) {
    const theme = AOS.App.theme();
    const collapsed = localStorage.getItem('aos.sidebar') === 'collapsed';
    el.innerHTML = `<div class="card" style="max-width:760px"><div class="card-h"><h3>${UI.icon('palette')}Appearance</h3></div><div class="card-b stack">
      <div><div class="label" style="margin-bottom:8px">Theme</div><div class="choice-grid">
        ${[['light', 'Light', 'sun', 'Bright and clean'], ['dark', 'Dark', 'moon', 'Easy on the eyes at night']].map(([v, l, i, d]) => `<label class="choice"><input type="radio" name="theme" value="${v}" ${theme === v ? 'checked' : ''}>${UI.icon(i)}<span><span class="t">${l}</span><span class="d" style="display:block">${d}</span></span></label>`).join('')}
      </div></div>
      <label class="switch"><input type="checkbox" id="col" ${collapsed ? 'checked' : ''}> Compact sidebar (icons only) on desktop</label>
    </div></div>`;
    U.on(el, 'change', 'input[name=theme]', (e, i) => { AOS.App.setTheme(i.value); UI.toast(`${i.value === 'dark' ? 'Dark' : 'Light'} mode on.`); });
    el.querySelector('#col').onchange = (e) => {
      const want = e.target.checked; const shell = document.getElementById('shell');
      if (shell && shell.classList.contains('collapsed') !== want) shell.querySelector('[data-collapse]').click();
      else localStorage.setItem('aos.sidebar', want ? 'collapsed' : 'open');
      UI.toast(want ? 'Sidebar collapsed.' : 'Sidebar expanded.');
    };
  }

  function workspaceTab(el) {
    const st = S.db.settings, ro = !Auth.is('admin');
    el.innerHTML = `<div class="card" style="max-width:760px"><div class="card-h"><h3>${UI.icon('building-2')}Workspace</h3>${ro ? UI.badge('Read only', 'neutral', { noDot: true }) : ''}</div><div class="card-b">
      ${ro ? `<div style="margin-bottom:14px">${UI.callout('Only the Agency Admin can change workspace settings.', 'info')}</div>` : ''}
      <form id="wf" class="form-grid">
        ${UI.field('Agency name', `<input class="input" name="agencyName" required value="${esc(st.agencyName)}" ${ro ? 'disabled' : ''}>`, { required: true, span: true })}
        <label class="switch span-2"><input type="checkbox" name="clientApprovalDefault" ${st.clientApprovalDefault ? 'checked' : ''} ${ro ? 'disabled' : ''}> Require client approval on new social posts by default</label>
        ${UI.field('Publishing worker interval (seconds)', `<input class="input" type="number" min="10" max="300" name="workerIntervalSec" value="${esc(st.workerIntervalSec || 20)}" ${ro ? 'disabled' : ''}>`, { tip: 'How often the simulated publisher checks for scheduled posts that are due. Applies after reload.', help: 'Simulated background job — between 10 and 300 seconds.' })}
        ${UI.field('Timezone', `<input class="input" value="${esc(st.timezone || 'Asia/Kolkata')}" disabled>`)}
        ${ro ? '' : `<div class="span-2 row" style="justify-content:flex-end"><button class="btn btn-primary" type="submit">${UI.icon('check')}Save workspace</button></div>`}
      </form></div></div>`;
    el.querySelector('#wf').onsubmit = (ev) => {
      ev.preventDefault();
      if (!UI.validate(ev.target)) return;
      Object.assign(st, UI.formValues(ev.target));
      S.save(); UI.toast('Workspace settings saved.');
      AOS.App.boot('settings?tab=workspace');
    };
  }

  function platformTab(el) {
    const st = S.db.settings.platform = Object.assign({ name: 'Maxagency OS', gst: 18, trialDays: 14, supportEmail: 'support@maxagencyos.in' }, S.db.settings.platform || {});
    el.innerHTML = `<div class="card" style="max-width:760px"><div class="card-h"><h3>${UI.icon('globe')}Platform settings</h3></div><div class="card-b">
      <form id="plf" class="form-grid">
        ${UI.field('Platform name', `<input class="input" name="name" required value="${esc(st.name)}">`, { required: true })}
        ${UI.field('Support email', `<input class="input" type="email" name="supportEmail" required value="${esc(st.supportEmail)}">`, { required: true })}
        ${UI.field('GST rate (%)', `<input class="input" type="number" min="0" max="28" step="0.5" name="gst" required value="${esc(st.gst)}">`, { required: true, help: 'Applied on agency invoices.' })}
        ${UI.field('Free trial (days)', `<input class="input" type="number" min="0" max="90" name="trialDays" required value="${esc(st.trialDays)}">`, { required: true })}
        <div class="span-2 row" style="justify-content:flex-end"><button class="btn btn-primary" type="submit">${UI.icon('check')}Save platform settings</button></div>
      </form></div></div>`;
    el.querySelector('#plf').onsubmit = (ev) => {
      ev.preventDefault(); if (!UI.validate(ev.target)) return;
      Object.assign(st, UI.formValues(ev.target)); S.save(); UI.toast('Platform settings saved.');
    };
  }

  function notifTab(el) {
    const all = S.db.settings.notifPrefs = S.db.settings.notifPrefs || {};
    const prefs = all[Auth.user.id] = all[Auth.user.id] || {};
    const types = NOTIF_TYPES[Auth.role] || [];
    el.innerHTML = `<div class="card" style="max-width:760px"><div class="card-h"><h3>${UI.icon('bell')}Notification preferences</h3></div><div class="card-b">
      <div class="list">${types.map(([k, l]) => `<div class="list-item"><div class="grow"><div class="fw-6">${esc(l)}</div></div>
        <label class="switch" data-tip="In-app"><input type="checkbox" data-k="${k}.app" ${prefs[k + '.app'] !== false ? 'checked' : ''} aria-label="${esc(l)} in-app"> In-app</label>
        <label class="switch"><input type="checkbox" data-k="${k}.email" ${prefs[k + '.email'] ? 'checked' : ''} aria-label="${esc(l)} by email"> Email</label></div>`).join('')}</div>
      <p class="help" style="margin-top:10px">${UI.icon('info', 'ico-xs')} Email delivery is simulated in this demo.</p></div></div>`;
    U.on(el, 'change', '[data-k]', (e, i) => { prefs[i.dataset.k] = i.checked; S.save(); UI.toast('Preference saved.'); });
  }

  function demoTab(el) {
    const size = (() => { try { return (localStorage.getItem('aos.db.v1') || '').length; } catch (e) { return 0; } })();
    const counts = ['clients', 'projects', 'tasks', 'posts', 'leads', 'subscriptions', 'payments', 'activities'].map((c) => `${UI.chip(U.titleCase(c) + ': ' + S.all(c).length)}`).join(' ');
    el.innerHTML = `<div class="card" style="max-width:760px"><div class="card-h"><h3>${UI.icon('database')}Demo data</h3></div><div class="card-b stack">
      ${UI.callout('All data in this demo lives in your browser (LocalStorage). Nothing is sent to a server.', 'info', 'hard-drive')}
      <div class="row wrap" style="gap:6px">${counts}</div>
      <div class="muted" style="font-size:12.5px">Storage used: ${U.fileSize(size * 2)} of ~5 MB</div>
      <div class="btn-group">
        <button class="btn" data-export>${UI.icon('download')}Export data (JSON)</button>
        <button class="btn btn-danger" data-reset>${UI.icon('rotate-ccw')}Reset demo data</button>
      </div></div></div>`;
    U.on(el, 'click', '[data-export]', () => {
      const blob = new Blob([JSON.stringify(S.db, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'agencyos-demo-' + U.ymd(new Date()) + '.json'; a.dataset.external = '';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      UI.toast('Export downloaded.');
    });
    U.on(el, 'click', '[data-reset]', async () => {
      const ok = await UI.confirm({ title: 'Reset all demo data?', message: 'Every client, project, post, payment and message you created will be replaced with the original sample data. This cannot be undone.', confirm: 'Reset demo data' });
      if (!ok) return;
      S.reset();
      Auth.restore();
      UI.toast('Demo data has been reset.');
      if (Auth.user) AOS.App.boot('home'); else AOS.App.showLogin();
    });
  }

  R.register('settings', {
    title: 'Settings',
    render(el) {
      const tabs = [{ id: 'profile', label: 'Profile', icon: 'user-round', render: profileTab }, { id: 'appearance', label: 'Appearance', icon: 'palette', render: appearanceTab }];
      if (Auth.is('super')) tabs.push({ id: 'platform', label: 'Platform', icon: 'globe', render: platformTab });
      if (Auth.is('admin', 'manager')) tabs.push({ id: 'workspace', label: 'Workspace', icon: 'building-2', render: workspaceTab });
      tabs.push({ id: 'notifications', label: 'Notifications', icon: 'bell', render: notifTab }, { id: 'demo', label: 'Demo data', icon: 'database', render: demoTab });
      el.innerHTML = UI.pageHeader({ title: 'Settings', desc: 'Manage your profile, appearance and notifications. Reset the demo at any time.' }) + '<div id="tabs"></div>';
      UI.tabs(el.querySelector('#tabs'), { tabs, key: 'tab' });
    },
  });
})(window.AOS);
