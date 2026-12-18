/* Maxagency OS — Social Studio (Buffer-style publishing workspace).
 * Compose → approve (manager, optional client) → schedule → simulated publishing worker → per-platform analytics.
 * All platform connections are SIMULATED; analytics are deterministic demo values (only metrics each platform provides).
 */
(function (AOS) {
  'use strict';
  const U = AOS.U, S = AOS.Store, UI = AOS.UI, C = AOS.C, Calc = AOS.Calc, Auth = AOS.Auth, Scope = AOS.Scope, R = AOS.Router;
  const esc = U.esc;
  const STAFF = ['admin', 'manager', 'employee'];
  const ALL = ['admin', 'manager', 'employee', 'client'];

  /* ------------------------------------------------------------------ styles */
  if (!document.getElementById('css-social')) {
    const st = document.createElement('style');
    st.id = 'css-social';
    st.textContent = `
.ss-nav{margin-bottom:18px}.ss-nav a.tab{text-decoration:none!important}
.ss-compose{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:16px;align-items:start}
.ss-previews{position:sticky;top:calc(var(--topbar-h) + 16px);max-height:calc(100vh - var(--topbar-h) - 32px);overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding-bottom:4px}
.ss-acc{display:inline-flex;align-items:center;gap:8px;padding:6px 12px 6px 6px;border:1px solid var(--border);border-radius:12px;background:var(--surface);cursor:pointer;font:550 13px var(--font);color:var(--text);text-align:left;transition:border-color .15s,background .15s}
.ss-acc:hover{border-color:var(--border-strong)}
.ss-acc[aria-pressed=true]{border-color:var(--primary);background:var(--primary-soft);box-shadow:0 0 0 1px var(--primary) inset}
.ss-acc .h{font-size:11.5px;color:var(--muted);font-weight:500;display:block}
.ss-acc.warn .h{color:var(--danger)}
.ss-thumb{width:44px;height:44px;border-radius:10px;background:var(--surface-3);flex-shrink:0;display:grid;place-items:center;color:var(--muted);overflow:hidden;position:relative}
.ss-thumb img,.ss-thumb video{width:100%;height:100%;object-fit:cover}
.ss-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}
.ss-tile{aspect-ratio:1;border-radius:13px 13px 0 0;overflow:hidden;background:var(--surface-3);position:relative;display:grid;place-items:center;color:var(--muted)}
.ss-tile img,.ss-tile video{width:100%;height:100%;object-fit:cover}
.ss-tile .play,.ss-thumb .play{position:absolute;width:40px;height:40px;border-radius:50%;background:rgba(0,0,0,.55);display:grid;place-items:center;color:#fff}
.ss-thumb .play{width:20px;height:20px}.ss-thumb .play svg{width:11px;height:11px}
.ss-tag{color:var(--primary);font-weight:550}
.ss-legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--text-2)}
.ss-legend .sw{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.ss-cal .cal-day{cursor:pointer}.ss-cal .cal-day:hover{background:var(--surface-2)}
.ss-cal .cal-ev .pf.sm{width:16px;height:16px;border-radius:5px}.ss-cal .cal-ev .pf.sm svg{width:10px;height:10px}
.ss-cal .cal-ev[draggable=true]{cursor:grab}
.ss-more{font:600 11px var(--font);color:var(--primary);background:none;border:0;cursor:pointer;text-align:left;padding:2px 4px}
.ss-media-list{display:flex;gap:10px;flex-wrap:wrap;margin-top:10px}
.ss-media-item{position:relative;width:84px;height:84px;border-radius:12px;overflow:hidden;background:var(--surface-3);border:1px solid var(--border);display:grid;place-items:center}
.ss-media-item img,.ss-media-item video{width:100%;height:100%;object-fit:cover}
.ss-media-item .rm{position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;cursor:pointer;display:grid;place-items:center}
.ss-media-item .rm svg{width:12px;height:12px}
.ss-pick{border:2px solid transparent;border-radius:12px;padding:0;background:none;cursor:pointer;overflow:hidden;aspect-ratio:1;position:relative}
.ss-pick:hover,.ss-pick:focus-visible{border-color:var(--primary)}
.ss-pick img{width:100%;height:100%;object-fit:cover}
.ss-link-card{margin:0 12px 12px;border:1px solid var(--border);border-radius:10px;padding:10px;font-size:12px;background:var(--surface-2)}
.ss-target{border:1px solid var(--border);border-radius:14px;padding:14px;background:var(--surface)}
@media (max-width:1100px){.ss-compose{grid-template-columns:minmax(0,1fr)}.ss-previews{position:static;max-height:none}}
`;
    document.head.appendChild(st);
  }

  /* ------------------------------------------------------------------ helpers */
  const acc = (id) => S.get('socialAccounts', id);
  const pfName = (pf) => (C.PLATFORMS[pf] || {}).name || pf;
  const status = (p) => Calc.postStatus(p);
  const isApprover = () => Auth.can('post.approve');
  const nowIso = () => new Date().toISOString();
  const EV_CLASS = { Published: 'published', Scheduled: 'scheduled', 'Awaiting Approval': 'awaiting', 'Changes Requested': 'awaiting', Failed: 'failed', 'Partially Published': 'failed', Draft: 'draft' };
  const short = (s, n = 40) => { s = String(s || ''); return s.length > n ? s.slice(0, n).trim() + '…' : s; };
  const postDate = (p) => { const pub = p.targets.map((t) => t.publishedAt).filter(Boolean).sort()[0]; return pub || p.scheduledAt || null; };
  const isVideoPost = (p) => (p.media[0] || {}).type === 'video';
  const glyphs = (p, size = 'sm') => `<span class="row" style="gap:4px">${U.uniq(p.targets.map((t) => t.platform)).map((pf) => UI.platform(pf, size)).join('')}</span>`;
  const inScope = (p) => !!p && Scope.posts().some((x) => x.id === p.id);

  function captionHtml(text, hashtags, link) {
    const fmt = (s) => esc(s).replace(/#[\p{L}\p{N}_]+/gu, (m) => `<span class="ss-tag">${m}</span>`);
    return fmt(text || '') + (hashtags ? '\n' + fmt(hashtags) : '') + (link ? `\n<span class="ss-tag">${esc(link)}</span>` : '');
  }
  function mediaInner(m, emptyLabel) {
    if (!m) return `<div class="muted" style="text-align:center;font-size:12px;padding:10px">${UI.icon('image-off')}<div>${esc(emptyLabel || 'No media')}</div></div>`;
    const vid = m.type === 'video';
    const body = m.url
      ? (vid && /^data:video/.test(m.url) ? `<video src="${esc(m.url)}" muted playsinline preload="metadata"></video>` : `<img src="${esc(m.url)}" alt="${esc(m.name || 'Post media')}" loading="lazy">`)
      : `<div class="muted" style="text-align:center;font-size:12px;padding:8px">${UI.icon(vid ? 'film' : 'image')}<div class="truncate">${esc(m.name || '')}</div></div>`;
    return body + (vid ? `<span class="play">${UI.icon('play')}</span>` : '');
  }
  const thumb = (p) => `<span class="ss-thumb">${p.media[0] ? mediaInner(p.media[0]) : UI.icon('type')}</span>`;

  /* ---------- permissions ---------- */
  const anyPublished = (p) => p.targets.some((t) => t.status === 'Published');
  const isOwnerOrApprover = (p) => isApprover() || p.createdBy === Auth.empId;
  function canEdit(p) { return Auth.is(...STAFF) && !anyPublished(p) && isOwnerOrApprover(p); }
  function canDelete(p) { if (!Auth.is(...STAFF)) return false; if (Auth.is('admin')) return true; return !anyPublished(p) && isOwnerOrApprover(p); }
  function canReschedule(p) { return Auth.is(...STAFF) && isOwnerOrApprover(p) && p.targets.some((t) => t.status !== 'Published') && p.status !== 'Draft'; }
  function managerCanApprove(p) { return isApprover() && p.status === 'Awaiting Approval' && p.approvals.manager.status !== 'Approved'; }
  function clientCanApprove(p) { return Auth.can('post.clientApprove') && p.clientId === Auth.clientId && p.requireClientApproval && p.status === 'Awaiting Approval' && p.approvals.client.status === 'Pending'; }
  function canPublishNow(p) {
    return Auth.can('post.publish') && !['Draft', 'Changes Requested'].includes(p.status) && p.targets.some((t) => t.status !== 'Published') &&
      !(p.requireClientApproval && p.approvals.client.status !== 'Approved');
  }
  function canSubmit(p) { return Auth.is(...STAFF) && ['Draft', 'Changes Requested'].includes(p.status) && isOwnerOrApprover(p); }

  /* ---------- recipients ---------- */
  const me = () => Auth.user && Auth.user.id;
  const notSelf = (ids) => ids.filter((x) => x && x !== me());
  function approverUsers(p) {
    const pr = Calc.project(p.projectId), c = Calc.client(p.clientId);
    return U.uniq([pr && pr.managerId, c && c.accountManagerId].filter(Boolean).map((e) => S.userIdForEmployee(e)).filter(Boolean));
  }
  const adminUsers = () => S.where('users', (u) => u.role === 'admin' && !u.loginDisabled).map((u) => u.id);
  const creatorUser = (p) => S.userIdForEmployee(p.createdBy);

  /* ------------------------------------------------------------------ workflow */
  function setTargets(p, st) { p.targets.forEach((t) => { if (t.status !== 'Published') { t.status = st; t.scheduledAt = p.scheduledAt; t.error = null; } }); }

  function submit(p) {
    p.status = 'Awaiting Approval';
    setTargets(p, 'Awaiting Approval');
    p.approvals = { manager: { status: 'Pending' }, client: p.requireClientApproval ? { status: 'Pending' } : { status: 'Not required' } };
    S.save();
    S.notify(notSelf(approverUsers(p)), `${Calc.person(Auth.actorId()).name} submitted a post for ${Calc.clientName(p.clientId)} — review needed`, 'social/post/' + p.id, 'image');
    if (p.requireClientApproval) S.notify(S.userIdsForClient(p.clientId), `New post awaiting your approval: "${short(p.caption, 40)}"`, 'social/post/' + p.id, 'image');
  }
  function schedule(p) { p.status = 'Scheduled'; setTargets(p, 'Scheduled'); }

  function approve(p) {
    p.approvals.manager = { status: 'Approved', by: Auth.empId, ts: nowIso() };
    const link = 'social/post/' + p.id;
    if (p.requireClientApproval && p.approvals.client.status !== 'Approved') {
      p.status = 'Awaiting Approval';
      setTargets(p, 'Awaiting Approval');
      if (p.approvals.client.status !== 'Pending') {
        p.approvals.client = { status: 'Pending' };
        S.notify(S.userIdsForClient(p.clientId), `New post awaiting your approval: "${short(p.caption, 40)}"`, link, 'image');
      }
      S.notify(notSelf([creatorUser(p)]), `Your post was approved by ${Calc.person(Auth.empId).name} — now waiting for client approval`, link, 'check');
    } else {
      schedule(p);
      S.notify(notSelf([creatorUser(p)]), `Your post was approved and scheduled for ${U.dateTime(p.scheduledAt)}`, link, 'calendar-check');
    }
    S.log({ type: 'social', text: `approved post "${short(p.caption)}" for ${Calc.clientName(p.clientId)}`, postId: p.id, clientId: p.clientId, projectId: p.projectId, link }, { noSave: true });
    S.save();
  }

  function requestChanges(p, note, byClient) {
    p.status = 'Changes Requested';
    setTargets(p, 'Draft');
    if (byClient) p.approvals.client = { status: 'Changes Requested', ts: nowIso(), note };
    else p.approvals.manager = { status: 'Changes Requested', by: Auth.empId, ts: nowIso(), note };
    p.notes = p.notes || [];
    p.notes.push({ by: Auth.actorId(), text: note, ts: nowIso(), kind: byClient ? 'client-feedback' : 'review' });
    S.save();
    const who = Calc.person(Auth.actorId()).name;
    S.notify(notSelf([creatorUser(p)].concat(byClient ? approverUsers(p) : [])), `${who} requested changes on "${short(p.caption, 36)}": ${short(note, 60)}`, 'social/post/' + p.id, 'rotate-ccw');
  }

  function clientApprove(p) {
    p.approvals.client = { status: 'Approved', ts: nowIso() };
    if (p.approvals.manager.status === 'Approved') schedule(p);
    S.log({ type: 'social', text: `approved post "${short(p.caption)}"`, actorId: 'client:' + p.clientId, postId: p.id, clientId: p.clientId, projectId: p.projectId, clientVisible: true, link: 'social/post/' + p.id }, { noSave: true });
    S.save();
    S.notify(approverUsers(p).concat(creatorUser(p)), `${Calc.clientName(p.clientId)} approved "${short(p.caption, 40)}"${p.status === 'Scheduled' ? ' — scheduled' : ''}`, 'social/post/' + p.id, 'check-circle-2');
  }

  function publishTarget(p, t) {
    const a = acc(t.accountId);
    if (!a || a.status !== 'Connected') {
      t.status = 'Failed';
      t.error = !a ? 'Account was removed.' : a.status === 'Disconnected' ? 'Account is disconnected — reconnect it to publish.' : 'Access token expired — reconnect the account.';
      return false;
    }
    t.status = 'Published'; t.publishedAt = nowIso(); t.error = null;
    t.metrics = Calc.genMetrics(a.platform, p.id + a.id + t.publishedAt, isVideoPost(p), a.followers);
    return true;
  }

  /**
   * Publish due targets of a post. opts.force publishes every unpublished target now; opts.accountId limits to one target (retry).
   * Returns { published, failed }.
   */
  function publish(postId, opts = {}) {
    const p = S.get('posts', postId);
    if (!p) return { published: 0, failed: 0 };
    const now = Date.now(); const ok = [], bad = [];
    if (opts.force && p.approvals.manager.status !== 'Approved' && isApprover()) p.approvals.manager = { status: 'Approved', by: Auth.empId, ts: nowIso() };
    p.targets.forEach((t) => {
      if (t.status === 'Published') return;
      if (opts.accountId && t.accountId !== opts.accountId) return;
      const due = opts.force || (t.status === 'Scheduled' && t.scheduledAt && new Date(t.scheduledAt).getTime() <= now);
      if (!due) return;
      (publishTarget(p, t) ? ok : bad).push(t);
    });
    if (!ok.length && !bad.length) return { published: 0, failed: 0 };
    const ts = p.targets.map((t) => t.status);
    p.status = ts.every((s) => s === 'Published') ? 'Published' : ts.includes('Scheduled') ? 'Scheduled' : ts.includes('Failed') ? 'Failed' : p.status;
    const link = 'social/post/' + p.id;
    if (ok.length) {
      const names = U.uniq(ok.map((t) => pfName(t.platform))).join(' & ');
      S.log({ type: 'social', text: `published "${short(p.caption)}" to ${names}`, actorId: p.createdBy, postId: p.id, clientId: p.clientId, projectId: p.projectId, company: true, clientVisible: true, link }, { noSave: true });
      S.notify([creatorUser(p)], `Published to ${names}: "${short(p.caption, 40)}"`, link, 'send');
    }
    if (bad.length) {
      const names = U.uniq(bad.map((t) => pfName(t.platform))).join(' & ');
      S.notify(U.uniq(adminUsers().concat(approverUsers(p), [creatorUser(p)])), `Publishing failed on ${names} for ${Calc.clientName(p.clientId)} — reconnect the account and retry`, link, 'alert-triangle');
    }
    S.save();
    return { published: ok.length, failed: bad.length };
  }

  /** Simulated publishing worker — publishes scheduled targets whose time has come. */
  function runWorker(opts = {}) {
    let n = 0, f = 0;
    S.all('posts').forEach((p) => {
      if (!p.targets.some((t) => t.status === 'Scheduled' && t.scheduledAt && new Date(t.scheduledAt).getTime() <= Date.now())) return;
      const r = publish(p.id); n += r.published; f += r.failed;
    });
    if (!opts.silent) {
      if (n || f) UI.toast(`Publishing worker: ${n} published${f ? `, <b>${f} failed</b>` : ''}. ${UI.simTag()}`, f ? 'warning' : 'success');
      else if (!opts.auto) UI.toast('Publishing worker ran — no posts are due right now.', 'info');
    }
    if ((n || f) && opts.auto) {
      const path = (R.current && R.current.path) || '';
      if ((path.startsWith('social') && !path.startsWith('social/compose')) || path === 'calendar' || path === 'home') R.reload();
    }
    return n;
  }

  function reschedule(p, iso) {
    if (!iso || isNaN(new Date(iso))) { UI.toast('Please enter a valid date and time.', 'error'); return false; }
    if (new Date(iso).getTime() <= Date.now()) { UI.toast('Pick a date and time in the future.', 'error'); return false; }
    p.scheduledAt = iso;
    p.targets.forEach((t) => { if (t.status !== 'Published') t.scheduledAt = iso; });
    S.save();
    return true;
  }

  function duplicate(p) {
    const copy = S.insert('posts', {
      clientId: p.clientId, projectId: p.projectId, createdBy: Auth.empId || p.createdBy, caption: p.caption, hashtags: p.hashtags, link: p.link,
      media: JSON.parse(JSON.stringify(p.media)), status: 'Draft', scheduledAt: null, requireClientApproval: p.requireClientApproval,
      targets: p.targets.map((t) => ({ accountId: t.accountId, platform: t.platform, caption: t.caption, status: 'Draft', scheduledAt: null, publishedAt: null, error: null, metrics: null })),
      approvals: { manager: { status: 'Pending' }, client: { status: p.requireClientApproval ? 'Pending' : 'Not required' } }, notes: [],
    });
    UI.toast('Post duplicated as a new draft.');
    R.go('social/compose/' + copy.id);
  }

  async function deletePost(p, after) {
    const ok = await UI.confirm({ title: 'Delete this post?', message: `"${esc(short(p.caption, 60))}" will be removed for all accounts. ${anyPublished(p) ? 'Already-published versions stay live on the platforms; only the record here is removed.' : ''} This can't be undone.`, confirm: 'Delete post' });
    if (!ok) return;
    S.remove('posts', p.id);
    UI.toast('Post deleted.');
    if (after) after(); else R.go('social');
  }

  async function publishNowFlow(p, after) {
    const ok = await UI.confirm({ title: 'Publish now?', message: `This sends the post to ${p.targets.filter((t) => t.status !== 'Published').length} account(s) immediately. ${UI.simTag()}`, confirm: 'Publish now', tone: 'primary', icon: 'send' });
    if (!ok) return;
    const r = publish(p.id, { force: true });
    UI.toast(`${r.published} published${r.failed ? `, ${r.failed} failed — check the account connection` : ''}.`, r.failed ? 'warning' : 'success');
    if (after) after(); else R.reload();
  }

  function openReschedule(p, after) {
    const d = p.scheduledAt ? new Date(p.scheduledAt) : new Date(Date.now() + U.DAY);
    UI.modal({
      title: 'Change date & time', desc: 'Applies to every account that hasn\'t published yet.', size: 'sm',
      body: `<form class="form-grid" id="rs">${UI.field('Date', `<input class="input" type="date" name="date" required value="${U.ymd(d)}" min="${U.ymd(new Date())}">`)}${UI.field('Time', `<input class="input" type="time" name="time" required value="${p.scheduledAt ? U.hm(d) : '19:00'}">`)}</form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('calendar-check')}Save new time</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#rs');
        const save = () => { if (!f.reportValidity()) return; if (reschedule(p, U.combine(f.date.value, f.time.value))) { UI.toast(`Rescheduled to ${U.dateTime(p.scheduledAt)}.`); close(); if (after) after(); else R.reload(); } };
        root.querySelector('[data-ok]').onclick = save;
        f.onsubmit = (e) => { e.preventDefault(); save(); };
      },
    });
  }

  function postMenu(anchor, p, after) {
    const done = after || (() => R.reload());
    UI.menu(anchor, [
      { label: 'View details', icon: 'eye', href: 'social/post/' + p.id },
      canEdit(p) && { label: 'Edit post', icon: 'pencil', href: 'social/compose/' + p.id },
      Auth.can('post.create') && { label: 'Duplicate', icon: 'copy', onClick: () => duplicate(p) },
      canPublishNow(p) && { label: 'Publish now', icon: 'send', onClick: () => publishNowFlow(p, done) },
      canReschedule(p) && { label: 'Change date & time', icon: 'calendar-clock', onClick: () => openReschedule(p, done) },
      canDelete(p) && { sep: true },
      canDelete(p) && { label: 'Delete', icon: 'trash-2', danger: true, onClick: () => deletePost(p, done) },
    ]);
  }

  /* ------------------------------------------------------------------ previews */
  function previewCard(a, caption, d) {
    const c = Calc.client(a.clientId);
    const av = UI.avatar({ name: a.name, photo: c && c.logo }, 'sm');
    const m = d.media[0];
    const handle = String(a.handle || '').replace(/^@/, '');
    const label = `<div class="row" style="gap:6px;font-size:12px;font-weight:600;color:var(--text-2);margin-bottom:6px">${UI.platform(a.platform, 'sm')}${pfName(a.platform)} · <span class="truncate muted" style="font-weight:500">${esc(a.handle)}</span></div>`;
    let card = '';
    if (a.platform === 'instagram') {
      card = `<div class="sp-card"><div class="sp-head">${av}<div class="grow"><div class="fw-6" style="font-size:13px">${esc(handle)}</div><div class="muted" style="font-size:11px">${esc(c ? c.location : '')}</div></div>${UI.icon('ellipsis', 'muted')}</div>
        <div class="sp-media">${mediaInner(m, 'Instagram needs an image or video')}</div>
        <div class="sp-actions">${UI.icon('heart')}${UI.icon('message-circle')}${UI.icon('send')}<span style="margin-left:auto">${UI.icon('bookmark')}</span></div>
        <div class="sp-body" style="padding-top:0"><b>${esc(handle)}</b> ${captionHtml(caption, d.hashtags, '')}</div></div>`;
    } else if (a.platform === 'facebook') {
      card = `<div class="sp-card"><div class="sp-head">${av}<div class="grow"><div class="fw-6" style="font-size:13px">${esc(a.name)}</div><div class="muted" style="font-size:11px">Just now · ${UI.icon('globe', 'ico-xs')}</div></div></div>
        <div class="sp-body" style="padding-top:0">${captionHtml(caption, d.hashtags, d.link)}</div>
        ${m ? `<div class="sp-media wide">${mediaInner(m)}</div>` : d.link ? `<div class="ss-link-card"><div class="muted" style="font-size:11px;text-transform:uppercase">${esc((d.link.match(/\/\/([^/]+)/) || [])[1] || d.link)}</div><b>${esc(a.name)}</b></div>` : ''}
        <div class="sp-actions" style="justify-content:space-around;border-top:1px solid var(--border);padding-top:10px">${UI.icon('thumbs-up')}${UI.icon('message-square')}${UI.icon('share-2')}</div></div>`;
    } else if (a.platform === 'youtube') {
      const lines = String(caption || '').split('\n');
      const title = short(lines[0] || 'Untitled video', 100);
      card = `<div class="sp-card"><div class="sp-media wide">${m && m.type === 'video' ? mediaInner(m) : mediaInner(null, 'YouTube needs a video')}</div>
        <div class="sp-head" style="align-items:flex-start">${av}<div class="grow"><div class="fw-6" style="font-size:13.5px;line-height:1.35">${esc(title)}</div><div class="muted" style="font-size:11.5px">${esc(a.name)} · 0 views · just now</div></div></div>
        <div class="sp-body muted" style="padding-top:0;font-size:12px">${captionHtml(lines.slice(1).join('\n').trim(), d.hashtags, d.link)}</div></div>`;
    } else {
      card = `<div class="sp-card"><div class="sp-head">${av}<div class="grow"><div class="fw-6" style="font-size:13px">${esc(a.name)}</div><div class="muted" style="font-size:11px">${U.num(a.followers)} followers · now · ${UI.icon('globe', 'ico-xs')}</div></div></div>
        <div class="sp-body" style="padding-top:0">${captionHtml(caption, d.hashtags, d.link)}</div>
        ${m ? `<div class="sp-media wide">${mediaInner(m)}</div>` : ''}
        <div class="sp-actions" style="justify-content:space-around;border-top:1px solid var(--border);padding-top:10px">${UI.icon('thumbs-up')}${UI.icon('message-square')}${UI.icon('repeat-2')}${UI.icon('send')}</div></div>`;
    }
    return `<div>${label}${card}</div>`;
  }

  /* ------------------------------------------------------------------ metrics */
  const ORDER = ['reach', 'impressions', 'likes', 'comments', 'shares', 'saves', 'videoViews', 'linkClicks', 'engagementRate'];
  function metricVal(t, k, isVid) {
    if (t.metrics && t.metrics[k] !== undefined) return k === 'engagementRate' ? t.metrics[k] + '%' : U.num(t.metrics[k]);
    const avail = C.PLATFORM_METRICS[t.platform] || [];
    if (!avail.includes(k) && k !== 'engagementRate') return null; // not provided
    if (k === 'videoViews' && !isVid) return '';
    return '';
  }
  function metricGrid(p, t) {
    const vid = isVideoPost(p);
    return `<div class="metric-grid">${ORDER.map((k) => {
      const v = metricVal(t, k, vid); const lbl = C.METRIC_LABELS[k];
      if (v === null) return `<div class="metric na" title="${pfName(t.platform)} doesn't report this metric"><div class="k">${lbl}</div><div class="v">Not provided by ${pfName(t.platform)}</div></div>`;
      if (v === '') return `<div class="metric na"><div class="k">${lbl}</div><div class="v">${k === 'videoViews' ? 'Not a video post' : '—'}</div></div>`;
      return `<div class="metric"><div class="k">${lbl}</div><div class="v">${v}</div></div>`;
    }).join('')}</div>`;
  }
  const engagements = (m) => (m.likes || 0) + (m.comments || 0) + (m.shares || 0) + (m.saves || 0);
  const audience = (m) => m.reach || m.impressions || 0;
  function publishedRows(posts) {
    return posts.flatMap((p) => p.targets.filter((t) => t.status === 'Published' && t.metrics).map((t) => ({ p, t, a: acc(t.accountId) })));
  }

  /* ------------------------------------------------------------------ studio frame */
  const NAV_ITEMS = [
    ['social', 'Overview', 'layout-grid'], ['social/compose', 'Create Post', 'square-pen'], ['social/calendar', 'Publishing Calendar', 'calendar-days'],
    ['social/drafts', 'Drafts', 'file-pen-line'], ['social/scheduled', 'Scheduled', 'clock'], ['social/published', 'Published', 'circle-check'],
    ['social/library', 'Content Library', 'images'], ['social/analytics', 'Post Analytics', 'bar-chart-3'], ['social/accounts', 'Social Accounts', 'at-sign'],
  ];
  function studio(el, key, { title, desc, actions = '' }) {
    const posts = Scope.posts();
    const counts = {
      'social/drafts': posts.filter((p) => ['Draft', 'Changes Requested'].includes(p.status) && (isApprover() || p.createdBy === Auth.empId)).length,
      'social/scheduled': posts.filter((p) => ['Awaiting Approval', 'Scheduled'].includes(status(p))).length,
    };
    const crumbs = key === 'social' ? null : [{ label: 'Social Studio', href: 'social' }, { label: title }];
    el.innerHTML = UI.pageHeader({ title, desc, actions, crumbs }) +
      `<nav class="tabs ss-nav" aria-label="Social Studio sections">${NAV_ITEMS.map(([r, l, i]) => `<a class="tab ${r === key ? 'active' : ''}" href="${r}" ${r === key ? 'aria-current="page"' : ''}>${UI.icon(i)}${l}${counts[r] ? `<span class="count">${counts[r]}</span>` : ''}</a>`).join('')}</nav><div data-body></div>`;
    return el.querySelector('[data-body]');
  }

  function postRow(p, extra = '') {
    const d = postDate(p);
    return `<a class="list-item" href="social/post/${p.id}" style="color:inherit;text-decoration:none">${thumb(p)}
      <div class="grow"><div class="fw-6 truncate">${esc(p.caption || '(no caption)')}</div><div class="muted truncate" style="font-size:12px">${esc(Calc.clientName(p.clientId))} · ${d ? U.dateTime(d) : 'No date'}</div></div>
      ${glyphs(p)}${extra || UI.badge(status(p))}</a>`;
  }

  /* ------------------------------------------------------------------ overview (staff) */
  function renderOverview(el) {
    const posts = Scope.posts();
    const pairs = posts.flatMap((p) => p.targets.map((t) => ({ p, t })));
    const mk = U.monthKey(new Date());
    const scheduled = posts.filter((p) => status(p) === 'Scheduled');
    const pubMonth = pairs.filter((x) => x.t.status === 'Published' && U.monthKey(x.t.publishedAt) === mk);
    const awaiting = posts.filter((p) => p.status === 'Awaiting Approval');
    const failed = pairs.filter((x) => x.t.status === 'Failed');
    const body = studio(el, 'social', {
      title: 'Social Studio', desc: 'Plan, approve, schedule and publish posts for every client account — from one place.',
      actions: `<button class="btn" data-run data-tip="Publishes every approved post whose scheduled time has passed">${UI.icon('play')}Run publishing worker now</button><a class="btn btn-primary" href="social/compose">${UI.icon('plus')}Create post</a>`,
    });
    const upcoming = posts.filter((p) => ['Scheduled', 'Awaiting Approval'].includes(status(p)) && p.scheduledAt).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)).slice(0, 7);
    const attention = [];
    if (isApprover()) posts.filter(managerCanApprove).forEach((p) => attention.push(postRow(p, UI.badge('Needs your review', 'warning'))));
    posts.filter((p) => p.status === 'Changes Requested' && p.createdBy === Auth.empId).forEach((p) => attention.push(postRow(p, UI.badge('Changes requested', 'warning'))));
    posts.filter((p) => p.status === 'Awaiting Approval' && p.approvals.manager.status === 'Approved' && p.approvals.client.status === 'Pending').forEach((p) => attention.push(postRow(p, UI.badge('Waiting on client', 'info'))));
    U.uniq(failed.map((x) => x.p)).forEach((p) => attention.push(postRow(p, UI.badge('Failed', 'danger'))));
    const accounts = Scope.accounts();
    const accBy = U.countBy(accounts, (a) => a.status);
    const recent = publishedRows(posts).sort((a, b) => new Date(b.t.publishedAt) - new Date(a.t.publishedAt)).slice(0, 8).reverse();

    body.innerHTML = `<div class="stats stagger" style="margin-bottom:16px">
        ${UI.stat({ label: 'Scheduled posts', value: scheduled.length, icon: 'clock', tone: 'info', foot: 'Waiting in the queue', href: 'social/scheduled' })}
        ${UI.stat({ label: 'Published this month', value: pubMonth.length, icon: 'send', tone: 'success', foot: 'Platform versions', href: 'social/published' })}
        ${UI.stat({ label: 'Awaiting approval', value: awaiting.length, icon: 'user-check', tone: 'warning', foot: 'Manager or client review', href: 'social/scheduled' })}
        ${UI.stat({ label: 'Failed versions', value: failed.length, icon: 'triangle-alert', tone: 'danger', foot: failed.length ? 'Reconnect account & retry' : 'All good', href: 'social/published' })}
      </div>
      <div class="grid grid-12">
        <div class="card col-7"><div class="card-h"><div><h3>${UI.icon('list-ordered')}Upcoming queue</h3><div class="sub">Next posts going out, in order</div></div><a class="btn btn-sm" href="social/calendar">${UI.icon('calendar-days')}Open calendar</a></div>
          <div class="card-b"><div class="list">${upcoming.length ? upcoming.map((p) => postRow(p)).join('') : UI.empty({ icon: 'calendar-plus', title: 'Queue is empty', text: 'Schedule a post to see it here.', action: '<a class="btn btn-primary btn-sm" href="social/compose">Create post</a>' })}</div></div></div>
        <div class="card col-5"><div class="card-h"><div><h3>${UI.icon('bell-ring')}Needs attention</h3><div class="sub">Approvals, change requests and failures</div></div></div>
          <div class="card-b"><div class="list">${attention.length ? attention.slice(0, 7).join('') : UI.empty({ icon: 'party-popper', title: 'Nothing needs you', text: 'No approvals, changes or failures right now.' })}</div></div></div>
        <div class="card col-8"><div class="card-h"><div><h3>${UI.icon('trending-up')}Recent performance</h3><div class="sub">Engagement rate of the latest published versions</div></div>${UI.demoTag('Demo analytics')}</div>
          <div class="card-b">${recent.length ? '<div class="chart-box"><canvas data-chart-recent></canvas></div>' : UI.empty({ icon: 'bar-chart-3', title: 'No published posts yet' })}</div></div>
        <div class="card col-4"><div class="card-h"><div><h3>${UI.icon('heart-pulse')}Accounts health</h3><div class="sub">${accounts.length} connected profiles</div></div>${UI.simTag()}</div>
          <div class="card-b"><div class="list">
            ${['Connected', 'Token expired', 'Disconnected'].map((s) => `<div class="list-item"><span class="grow">${UI.badge(s)}</span><b>${accBy[s] || 0}</b></div>`).join('')}
            ${C && Object.keys(C.PLATFORMS).map((pf) => `<div class="list-item">${UI.platform(pf, 'sm')}<span class="grow">${pfName(pf)}</span><span class="muted">${accounts.filter((a) => a.platform === pf).length} accounts</span></div>`).join('')}
          </div><a class="btn btn-sm btn-block" style="margin-top:10px" href="social/accounts">Manage accounts</a></div></div>
      </div>`;
    el.querySelector('[data-run]').addEventListener('click', () => { runWorker({}); R.reload(); });
    const cv = body.querySelector('[data-chart-recent]');
    if (cv) UI.chart(cv, { type: 'bar', data: { labels: recent.map((x) => pfName(x.t.platform) + ' · ' + short(x.p.caption, 16)), datasets: [{ label: 'Engagement rate %', data: recent.map((x) => x.t.metrics.engagementRate), backgroundColor: recent.map((x) => C.PLATFORMS[x.t.platform].color) }] }, options: { plugins: { legend: { display: false } } } });
  }

  /* ------------------------------------------------------------------ client social page */
  function renderClientSocial(el) {
    document.title = 'Social Performance · Maxagency OS';
    const posts = Scope.posts();
    const rows = publishedRows(posts);
    const sum = (k) => U.sum(rows, (r) => r.t.metrics[k] || 0);
    const eng = U.sum(rows, (r) => engagements(r.t.metrics));
    const aud = U.sum(rows, (r) => audience(r.t.metrics));
    const awaiting = posts.filter(clientCanApprove);
    const publishedPosts = posts.filter((p) => anyPublished(p)).sort((a, b) => new Date(postDate(b)) - new Date(postDate(a)));
    const upcoming = posts.filter((p) => status(p) === 'Scheduled').sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
    el.innerHTML = UI.pageHeader({ title: 'Social media performance', desc: 'How your posts are doing across every platform we manage for you — plus anything waiting for your approval.', actions: UI.demoTag('Demo analytics') }) +
      `<div class="stats stagger" style="margin-bottom:16px">
        ${UI.stat({ label: 'Reach', value: U.compact(sum('reach')), icon: 'radio-tower', tone: 'primary', foot: 'People who saw your posts', tip: 'YouTube does not report reach; it is excluded here.' })}
        ${UI.stat({ label: 'Impressions', value: U.compact(sum('impressions')), icon: 'eye', tone: 'info', foot: 'Total times shown' })}
        ${UI.stat({ label: 'Engagement rate', value: (aud ? Math.round((eng / aud) * 1000) / 10 : 0) + '%', icon: 'heart', tone: 'pink', foot: U.num(eng) + ' likes, comments, shares & saves' })}
        ${UI.stat({ label: 'Published posts', value: publishedPosts.length, icon: 'send', tone: 'success', foot: upcoming.length + ' more scheduled' })}
      </div>
      ${awaiting.length ? `<div class="card" style="margin-bottom:16px"><div class="card-h"><div><h3>${UI.icon('user-check')}Waiting for your approval</h3><div class="sub">Please review — nothing is published without your OK.</div></div>${UI.badge(awaiting.length + ' pending', 'warning')}</div>
        <div class="card-b"><div class="ss-grid">${awaiting.map((p) => `<div class="card" style="overflow:hidden"><div class="ss-tile">${mediaInner(p.media[0])}</div><div class="card-b stack" style="gap:8px">
          <div class="row between">${glyphs(p)}<span class="muted" style="font-size:12px">${p.scheduledAt ? 'Goes out ' + U.dateTime(p.scheduledAt) : ''}</span></div>
          <p style="font-size:13px">${esc(short(p.caption, 120))}</p>
          <div class="muted" style="font-size:12px">Agency review: ${UI.badge(p.approvals.manager.status === 'Approved' ? 'Approved' : 'Pending')}</div>
          <div class="btn-group"><button class="btn btn-success btn-sm" data-capprove="${p.id}">${UI.icon('check')}Approve</button><button class="btn btn-sm" data-cchanges="${p.id}">${UI.icon('message-square-diff')}Request changes</button><a class="btn btn-ghost btn-sm" href="social/post/${p.id}">Preview</a></div>
        </div></div>`).join('')}</div></div></div>` : ''}
      <div class="grid grid-12" style="margin-bottom:16px">
        <div class="card col-8"><div class="card-h"><div><h3>${UI.icon('line-chart')}Reach over time</h3><div class="sub">By publish date</div></div></div><div class="card-b">${rows.length ? '<div class="chart-box"><canvas data-c-line></canvas></div>' : UI.empty({ icon: 'line-chart', title: 'No published posts yet' })}</div></div>
        <div class="card col-4"><div class="card-h"><div><h3>${UI.icon('pie-chart')}Audience by platform</h3><div class="sub">Reach, or impressions where reach isn't reported</div></div></div><div class="card-b">${rows.length ? '<div class="chart-box"><canvas data-c-pf></canvas></div>' : ''}</div></div>
      </div>
      <div class="card"><div class="card-h"><div><h3>${UI.icon('images')}Published posts</h3><div class="sub">Tap a post to see results for each platform</div></div></div>
        <div class="card-b">${publishedPosts.length ? `<div class="ss-grid">${publishedPosts.map((p) => `<a class="card hover" href="social/post/${p.id}" style="overflow:hidden;color:inherit;text-decoration:none"><div class="ss-tile">${mediaInner(p.media[0])}</div>
          <div class="card-b stack" style="gap:8px"><div class="row between">${glyphs(p)}<span class="muted" style="font-size:12px">${U.dateShort(postDate(p))}</span></div><p class="truncate" style="font-size:13px">${esc(p.caption)}</p>
          ${p.targets.filter((t) => t.metrics).map((t) => `<div class="row between" style="font-size:12px">${UI.platform(t.platform, 'sm')}<span class="muted">${U.compact(audience(t.metrics))} ${t.metrics.reach ? 'reach' : 'impr.'}</span><span class="muted">${U.compact(t.metrics.likes || 0)} likes</span><b>${t.metrics.engagementRate}%</b></div>`).join('')}
          </div></a>`).join('')}</div>` : UI.empty({ icon: 'image', title: 'No published posts yet', text: 'Your first posts will appear here as soon as they go live.' })}</div></div>`;

    U.on(el, 'click', '[data-capprove]', (e, b) => { const p = S.get('posts', b.dataset.capprove); clientApprove(p); UI.toast(p.status === 'Scheduled' ? 'Approved — the post is scheduled.' : 'Approved — waiting on final agency review.'); R.reload(); });
    U.on(el, 'click', '[data-cchanges]', async (e, b) => {
      const p = S.get('posts', b.dataset.cchanges);
      const note = await UI.prompt({ title: 'Request changes', label: 'What should we change?', placeholder: 'e.g. Please use the new menu photo and mention free delivery.', multiline: true, confirm: 'Send feedback' });
      if (!note) return; requestChanges(p, note, true); UI.toast('Feedback sent to your account team.'); R.reload();
    });
    if (rows.length) {
      const byDay = U.groupBy(rows.slice().sort((a, b) => new Date(a.t.publishedAt) - new Date(b.t.publishedAt)), (r) => U.ymd(r.t.publishedAt));
      const days = Object.keys(byDay);
      UI.chart(el.querySelector('[data-c-line]'), { type: 'line', data: { labels: days.map((d) => U.dateShort(d)), datasets: [{ label: 'Audience reached', data: days.map((d) => U.sum(byDay[d], (r) => audience(r.t.metrics))) }, { label: 'Engagements', data: days.map((d) => U.sum(byDay[d], (r) => engagements(r.t.metrics))), fill: false }] } });
      const byPf = U.groupBy(rows, (r) => r.t.platform); const pfs = Object.keys(byPf);
      UI.chart(el.querySelector('[data-c-pf]'), { type: 'doughnut', data: { labels: pfs.map(pfName), datasets: [{ data: pfs.map((pf) => U.sum(byPf[pf], (r) => audience(r.t.metrics))), backgroundColor: pfs.map((pf) => C.PLATFORMS[pf].color) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
    }
  }

  /* ------------------------------------------------------------------ composer */
  function libraryItems() {
    const items = [];
    Scope.posts().forEach((p) => p.media.forEach((m, i) => { if (m.url) items.push({ key: p.id + ':' + i, url: m.url, type: m.type, name: m.name, clientId: p.clientId, source: 'Post ' + p.id, postId: p.id, ts: p.createdAt }); }));
    Scope.files().filter((f) => f.library && f.dataUrl).forEach((f) => items.push({ key: f.id, url: f.dataUrl, type: (f.mime || '').startsWith('video') ? 'video' : 'image', name: f.name, clientId: f.clientId, source: 'Uploaded asset', fileId: f.id, ts: f.ts }));
    return items.sort((a, b) => new Date(b.ts) - new Date(a.ts));
  }

  const PF_TIPS = {
    instagram: 'Needs an image or video. Links in captions aren\'t clickable — put them in bio. Up to 2,200 characters.',
    facebook: 'Text-only posts are fine. Links show a preview card when there\'s no image.',
    youtube: 'Needs a video. The first line of the caption becomes the video title (max 100 characters); the rest is the description.',
    linkedin: 'Professional tone works best. Up to 3,000 characters; first 2 lines show before "see more".',
  };

  function renderCompose(el, params, query) {
    let post = params.id ? S.get('posts', params.id) : null;
    if (params.id && !inScope(post)) { el.innerHTML = UI.empty({ icon: 'search-x', title: 'Post not found', text: 'It may have been deleted, or it belongs to a client you don\'t work with.', action: '<a class="btn btn-primary" href="social">Back to Social Studio</a>' }); return; }
    if (post && !canEdit(post)) {
      el.innerHTML = UI.pageHeader({ title: 'Edit post', crumbs: [{ label: 'Social Studio', href: 'social' }, { label: 'Edit' }] }) + UI.callout(anyPublished(post) ? 'This post has already been published, so it can\'t be edited. Duplicate it to create a new version.' : 'Only the post\'s creator or a manager can edit it.', 'warning') +
        `<div class="btn-group" style="margin-top:14px"><a class="btn" href="social/post/${post.id}">View post</a>${Auth.can('post.create') ? `<button class="btn btn-primary" data-dup>${UI.icon('copy')}Duplicate as new draft</button>` : ''}</div>`;
      const d = el.querySelector('[data-dup]'); if (d) d.onclick = () => duplicate(post);
      return;
    }
    const tomorrow = new Date(Date.now() + U.DAY);
    const st = post ? {
      clientId: post.clientId, projectId: post.projectId || '', accountIds: post.targets.map((t) => t.accountId), media: JSON.parse(JSON.stringify(post.media)),
      caption: post.caption, hashtags: post.hashtags || '', link: post.link || '',
      custom: Object.fromEntries(post.targets.map((t) => [t.accountId, !!t.caption])), overrides: Object.fromEntries(post.targets.map((t) => [t.accountId, t.caption || ''])),
      date: U.ymd(post.scheduledAt && new Date(post.scheduledAt) > new Date() ? post.scheduledAt : tomorrow), time: post.scheduledAt ? U.hm(post.scheduledAt) : '19:00', requireClientApproval: !!post.requireClientApproval,
    } : {
      clientId: query.client || '', projectId: query.project || '', accountIds: [], media: [], caption: '', hashtags: '', link: '', custom: {}, overrides: {},
      date: query.date && query.date >= U.ymd(new Date()) ? query.date : U.ymd(tomorrow), time: '19:00', requireClientApproval: S.db.settings.clientApprovalDefault !== false,
    };
    if (query.asset) {
      const it = libraryItems().find((x) => x.key === query.asset);
      if (it) { st.media = [{ type: it.type, url: it.url, name: it.name }]; if (!st.clientId) st.clientId = it.clientId || ''; }
    }
    if (st.clientId && !Scope.clientIds().includes(st.clientId)) st.clientId = '';
    const approver = isApprover();

    const body = studio(el, 'social/compose', { title: post ? 'Edit post' : 'Create post', desc: 'Write once, customise per platform, preview live — then send for approval or schedule.' });
    body.innerHTML = `<div class="ss-compose">
      <div class="stack">
        ${post && post.status === 'Changes Requested' ? UI.callout(`<b>Changes requested:</b> ${esc((post.approvals.client.status === 'Changes Requested' ? post.approvals.client.note : post.approvals.manager.note) || '')}`, 'warning') : ''}
        <div class="card"><div class="card-h"><h3>${UI.icon('users-round')}1. Client & accounts</h3></div><div class="card-b"><div class="form-grid">
          ${UI.field('Client', '<div data-client data-required="Choose the client this post is for."></div>', { required: true })}
          ${UI.field('Project', '<select class="select" data-project aria-label="Project"></select>', { help: 'Optional — links the post to a campaign.' })}
          ${UI.field('Publish to', '<div class="row wrap" data-accounts style="gap:8px"></div>', { span: true, required: true, tip: 'Pick one or more of this client\'s connected social profiles.' })}
        </div></div></div>
        <div class="card"><div class="card-h"><h3>${UI.icon('image')}2. Content</h3></div><div class="card-b stack" style="gap:14px">
          <div class="field"><span class="label">Media</span>
            <label class="dropzone" data-drop>${UI.icon('upload-cloud', 'ico-lg')}<div style="margin-top:6px"><b>Drop images or a video here</b>, or click to browse</div><div style="font-size:12px">JPG, PNG, MP4 · images are compressed for the demo</div><input type="file" accept="image/*,video/*" multiple data-file></label>
            <div class="row wrap" style="gap:8px;margin-top:8px"><button type="button" class="btn btn-sm" data-lib>${UI.icon('images')}Choose from Content Library</button></div>
            <div class="ss-media-list" data-media></div></div>
          ${UI.field('Caption', '<textarea class="textarea" data-caption rows="5" placeholder="What do you want to say? Emojis welcome 🎉"></textarea><div class="row between"><span class="help">This is the main caption for every account. Customise per platform in step 3.</span><span class="help" data-count></span></div>', { required: true })}
          <div class="form-grid">
            ${UI.field('Hashtags', '<input class="input" data-hashtags placeholder="#MonsoonMenu #MumbaiFood">', { help: 'Separate with spaces.' })}
            ${UI.field('Link', '<input class="input" type="url" data-link placeholder="https://…">', { help: 'Shown on Facebook & LinkedIn; ignored on Instagram.' })}
          </div>
        </div></div>
        <div class="card"><div class="card-h"><div><h3>${UI.icon('sliders-horizontal')}3. Customise per platform</h3><div class="sub">Optional — use a different caption for any account</div></div></div><div class="card-b" data-custom></div></div>
        <div class="card"><div class="card-h"><h3>${UI.icon('calendar-clock')}4. Schedule & approval</h3></div><div class="card-b"><div class="form-grid">
          ${UI.field('Publish date', `<input class="input" type="date" data-date min="${U.ymd(new Date())}">`, { required: true })}
          ${UI.field('Publish time', '<input class="input" type="time" data-time>', { required: true, help: 'India Standard Time (IST)' })}
          <div class="span-2"><label class="switch"><input type="checkbox" data-capprove-toggle> Require client approval before publishing</label><div class="help" style="margin-top:4px">The client sees the post in their portal and must approve it. Configurable per post.</div></div>
        </div></div></div>
        <div data-errors></div>
        <div class="card card-b row wrap between" style="gap:10px">
          <a class="btn btn-ghost" href="${post ? 'social/post/' + post.id : 'social'}">Cancel</a>
          <div class="btn-group">
            <button class="btn" data-act="draft">${UI.icon('save')}Save draft</button>
            ${approver ? `<button class="btn" data-act="now" data-tip="Skips the queue and publishes immediately (simulated)">${UI.icon('zap')}Publish now</button><button class="btn btn-primary" data-act="schedule">${UI.icon('calendar-check')}Approve & schedule</button>`
              : `<button class="btn btn-primary" data-act="submit">${UI.icon('send')}Submit for approval</button>`}
          </div>
        </div>
      </div>
      <aside class="ss-previews" aria-label="Live preview"><div class="row between"><b>${UI.icon('eye', 'ico-sm')} Live preview</b><span class="muted" style="font-size:12px">Updates as you type</span></div><div class="stack" style="gap:14px" data-previews></div></aside>
    </div>`;

    const $ = (s) => body.querySelector(s);
    const capEl = $('[data-caption]'), tagEl = $('[data-hashtags]'), linkEl = $('[data-link]'), dateEl = $('[data-date]'), timeEl = $('[data-time]'), capTgl = $('[data-capprove-toggle]');
    capEl.value = st.caption; tagEl.value = st.hashtags; linkEl.value = st.link; dateEl.value = st.date; timeEl.value = st.time; capTgl.checked = st.requireClientApproval;

    const effCaption = (aid) => (st.custom[aid] && st.overrides[aid] ? st.overrides[aid] : st.caption);
    const selectedAccounts = () => st.accountIds.map(acc).filter(Boolean);

    UI.picker($('[data-client]'), {
      name: 'clientId', options: UI.clientOptions(), value: st.clientId, placeholder: 'Choose a client',
      onChange: (v) => { st.clientId = v; st.accountIds = []; st.projectId = ''; drawProjects(); drawAccounts(); drawCustom(); drawPreviews(); },
    });
    function drawProjects() {
      const list = Scope.projects().filter((p) => p.clientId === st.clientId && p.status !== 'Cancelled');
      $('[data-project]').innerHTML = UI.options(list.map((p) => ({ value: p.id, label: p.name })), st.projectId, st.clientId ? 'No project' : 'Choose a client first');
    }
    function drawAccounts() {
      const host = $('[data-accounts]');
      if (!st.clientId) { host.innerHTML = '<span class="muted" style="font-size:13px">Choose a client first to see their connected accounts.</span>'; return; }
      const list = S.where('socialAccounts', (a) => a.clientId === st.clientId);
      host.innerHTML = list.length ? list.map((a) => {
        const warn = a.status !== 'Connected';
        return `<button type="button" class="ss-acc ${warn ? 'warn' : ''}" data-acc="${a.id}" aria-pressed="${st.accountIds.includes(a.id)}" ${warn ? `data-tip="${esc(a.status)} — publishing to this account will fail until it's reconnected"` : ''}>${UI.platform(a.platform)}<span><span>${esc(a.name)}</span><span class="h">${warn ? UI.icon('triangle-alert', 'ico-xs') + ' ' + esc(a.status) : esc(a.handle)}</span></span></button>`;
      }).join('') : `<span class="muted" style="font-size:13px">This client has no social accounts yet. <a href="social/accounts">Connect one</a>.</span>`;
    }
    U.on($('[data-accounts]'), 'click', '[data-acc]', (e, b) => {
      const id = b.dataset.acc;
      st.accountIds = st.accountIds.includes(id) ? st.accountIds.filter((x) => x !== id) : st.accountIds.concat(id);
      b.setAttribute('aria-pressed', st.accountIds.includes(id));
      drawCustom(); drawPreviews(); drawCount();
    });
    $('[data-project]').addEventListener('change', (e) => { st.projectId = e.target.value; });

    function drawMedia() {
      $('[data-media]').innerHTML = st.media.map((m, i) => `<div class="ss-media-item">${mediaInner(m)}<button type="button" class="rm" data-rm-media="${i}" aria-label="Remove ${esc(m.name || 'media')}">${UI.icon('x')}</button></div>`).join('');
    }
    async function addFiles(files) {
      for (const f of [...files]) {
        if (!/^(image|video)\//.test(f.type)) { UI.toast(`${esc(f.name)} isn't an image or video.`, 'error'); continue; }
        if (st.media.length >= 4) { UI.toast('Up to 4 media items per post.', 'warning'); break; }
        const r = await UI.readFile(f, { maxDim: 1080 });
        if (r.tooLarge) UI.toast(`"${esc(f.name)}" is large — kept as a reference only in this demo.`, 'info');
        st.media.push({ type: f.type.startsWith('video/') ? 'video' : 'image', url: r.dataUrl || null, name: f.name });
      }
      drawMedia(); drawPreviews();
    }
    $('[data-file]').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
    const dz = $('[data-drop]');
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); addFiles(e.dataTransfer.files); });
    U.on($('[data-media]'), 'click', '[data-rm-media]', (e, b) => { st.media.splice(+b.dataset.rmMedia, 1); drawMedia(); drawPreviews(); });
    $('[data-lib]').addEventListener('click', () => {
      const items = libraryItems().filter((x) => !st.clientId || x.clientId === st.clientId);
      UI.modal({
        title: 'Content Library', desc: st.clientId ? 'Assets for ' + esc(Calc.clientName(st.clientId)) : 'All assets you can access', size: 'lg',
        body: items.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px">${items.map((x) => `<button type="button" class="ss-pick" data-pick="${esc(x.key)}" title="${esc(x.name)}">${mediaInner(x).replace('class="play"', 'class="play" style="position:absolute;inset:auto;left:50%;top:50%;transform:translate(-50%,-50%);width:30px;height:30px;border-radius:50%;background:rgba(0,0,0,.55);display:grid;place-items:center;color:#fff"')}</button>`).join('')}</div>`
          : UI.empty({ icon: 'images', title: 'No assets yet', text: 'Upload brand assets in the Content Library.' }),
        onOpen(root, close) {
          U.on(root, 'click', '[data-pick]', (e, b) => {
            const x = items.find((i) => i.key === b.dataset.pick);
            if (st.media.length >= 4) { UI.toast('Up to 4 media items per post.', 'warning'); return; }
            st.media.push({ type: x.type, url: x.url, name: x.name });
            drawMedia(); drawPreviews(); close(); UI.toast('Added from library.');
          });
        },
      });
    });

    function drawCount() {
      const accs = selectedAccounts();
      const len = (st.caption + (st.hashtags ? '\n' + st.hashtags : '')).length;
      if (!accs.length) { $('[data-count]').textContent = len + ' characters'; return; }
      const tight = accs.map((a) => a.platform).reduce((m, pf) => (C.PLATFORMS[pf].captionLimit < C.PLATFORMS[m].captionLimit ? pf : m));
      const lim = C.PLATFORMS[tight].captionLimit;
      $('[data-count]').innerHTML = `<span style="color:${len > lim ? 'var(--danger)' : 'inherit'}">${U.num(len)} / ${U.num(lim)}</span> (${pfName(tight)} limit)`;
    }
    let customTabs = null;
    function drawCustom() {
      const host = $('[data-custom]');
      const accs = selectedAccounts();
      if (!accs.length) { host.innerHTML = '<p class="muted" style="font-size:13px">Select accounts above to customise captions per platform.</p>'; customTabs = null; return; }
      const prev = customTabs && customTabs.active;
      customTabs = UI.tabs(host, {
        active: accs.some((a) => a.id === prev) ? prev : accs[0].id,
        tabs: accs.map((a) => ({
          id: a.id, label: pfName(a.platform) + ' · ' + short(a.name, 18),
          render(panel) {
            panel.innerHTML = `<div class="stack" style="gap:10px">${UI.callout(PF_TIPS[a.platform], 'info', 'lightbulb')}
              <label class="switch"><input type="checkbox" data-custom-toggle="${a.id}" ${st.custom[a.id] ? 'checked' : ''}> Use a different caption for ${esc(a.handle)}</label>
              <div ${st.custom[a.id] ? '' : 'hidden'} data-ov-wrap><textarea class="textarea" rows="4" data-override="${a.id}" placeholder="Custom caption for ${pfName(a.platform)}…" aria-label="Custom caption for ${esc(a.name)}">${esc(st.overrides[a.id] || st.caption)}</textarea>
              <div class="help" data-ov-count></div></div></div>`;
            const ta = panel.querySelector('[data-override]');
            const cnt = () => { const lim = C.PLATFORMS[a.platform].captionLimit; const n = ta.value.length; panel.querySelector('[data-ov-count]').innerHTML = `<span style="color:${n > lim ? 'var(--danger)' : 'inherit'}">${U.num(n)} / ${U.num(lim)}</span>`; };
            cnt();
            panel.querySelector('[data-custom-toggle]').addEventListener('change', (e) => {
              st.custom[a.id] = e.target.checked;
              if (e.target.checked && !st.overrides[a.id]) { st.overrides[a.id] = st.caption; ta.value = st.caption; cnt(); }
              panel.querySelector('[data-ov-wrap]').hidden = !e.target.checked;
              drawPreviews();
            });
            ta.addEventListener('input', () => { st.overrides[a.id] = ta.value; cnt(); drawPreviews(); });
          },
        })),
      });
    }
    function drawPreviews() {
      const accs = selectedAccounts();
      const d = { media: st.media, hashtags: st.hashtags, link: st.link };
      $('[data-previews]').innerHTML = accs.length ? accs.map((a) => previewCard(a, effCaption(a.id), d)).join('')
        : `<div class="card">${UI.empty({ icon: 'smartphone', title: 'Preview appears here', text: 'Choose a client and at least one account to see how the post will look on each platform.' })}</div>`;
    }
    capEl.addEventListener('input', () => { st.caption = capEl.value; drawCount(); drawPreviews(); });
    tagEl.addEventListener('input', () => { st.hashtags = tagEl.value; drawCount(); drawPreviews(); });
    linkEl.addEventListener('input', () => { st.link = linkEl.value; drawPreviews(); });
    dateEl.addEventListener('change', () => { st.date = dateEl.value; });
    timeEl.addEventListener('change', () => { st.time = timeEl.value; });
    capTgl.addEventListener('change', () => { st.requireClientApproval = capTgl.checked; });

    drawProjects(); drawAccounts(); drawMedia(); drawCustom(); drawPreviews(); drawCount();

    /* ---------- validation + save ---------- */
    function validate(mode) {
      const errs = [];
      if (!st.clientId) errs.push('Choose the <b>client</b> this post is for.');
      if (mode !== 'draft') {
        const accs = selectedAccounts();
        if (!accs.length) errs.push('Select at least one <b>social account</b> to publish to.');
        if (!st.caption.trim() && !st.media.length) errs.push('Add a <b>caption</b> or some <b>media</b>.');
        accs.forEach((a) => {
          if (a.platform === 'instagram' && !st.media.length) errs.push(`<b>Instagram</b> (${esc(a.handle)}) needs an image or video.`);
          if (a.platform === 'youtube' && !st.media.some((m) => m.type === 'video')) errs.push(`<b>YouTube</b> (${esc(a.handle)}) needs a video.`);
          const len = (effCaption(a.id) + (st.hashtags ? '\n' + st.hashtags : '')).length;
          if (len > C.PLATFORMS[a.platform].captionLimit) errs.push(`Caption for <b>${pfName(a.platform)}</b> is ${U.num(len)} characters — the limit is ${U.num(C.PLATFORMS[a.platform].captionLimit)}.`);
          if (st.custom[a.id] && !(st.overrides[a.id] || '').trim()) errs.push(`The custom caption for <b>${pfName(a.platform)}</b> is empty — write one or turn the toggle off.`);
        });
        if (mode !== 'now') {
          const iso = U.combine(st.date, st.time);
          if (!iso) errs.push('Pick a valid <b>publish date and time</b>.');
          else if (new Date(iso).getTime() <= Date.now() + 60000) errs.push('The <b>publish time</b> must be in the future.');
        }
      }
      if (mode === 'now' && st.requireClientApproval) errs.push('This post requires <b>client approval</b>. Turn off the toggle to publish now, or use <b>Approve & schedule</b>.');
      $('[data-errors]').innerHTML = errs.length ? UI.callout(`<b>Please fix the following:</b><ul style="margin:6px 0 0;padding-left:18px">${errs.map((x) => `<li>${x}</li>`).join('')}</ul>`, 'danger') : '';
      if (errs.length) { UI.toast(errs[0], 'error'); $('[data-errors]').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      return !errs.length;
    }
    function build() {
      const scheduledAt = U.combine(st.date, st.time);
      const targets = st.accountIds.map((aid) => { const a = acc(aid); return { accountId: aid, platform: a.platform, caption: st.custom[aid] ? (st.overrides[aid] || '').trim() : '', status: 'Draft', scheduledAt, publishedAt: null, error: null, metrics: null }; });
      const data = { clientId: st.clientId, projectId: st.projectId || null, caption: st.caption.trim(), hashtags: st.hashtags.trim(), link: st.link.trim(), media: st.media, targets, scheduledAt, requireClientApproval: st.requireClientApproval, status: 'Draft' };
      if (post) { Object.assign(post, data); post.updatedAt = nowIso(); S.save(true); }
      else post = S.insert('posts', Object.assign(data, { createdBy: Auth.empId, approvals: { manager: { status: 'Pending' }, client: { status: st.requireClientApproval ? 'Pending' : 'Not required' } }, notes: [] }), { noSave: true });
      return post;
    }
    U.on(body, 'click', '[data-act]', (e, b) => {
      const act = b.dataset.act;
      if (!validate(act)) return;
      const p = build();
      if (act === 'draft') { p.status = 'Draft'; S.save(); UI.toast('Draft saved. Find it under <b>Drafts</b>.'); R.go('social/drafts'); return; }
      if (act === 'submit') { submit(p); UI.toast('Sent for approval. Your manager has been notified.'); R.go('social/post/' + p.id); return; }
      if (act === 'schedule') {
        p.approvals.client = p.requireClientApproval ? { status: p.approvals.client.status === 'Approved' ? 'Approved' : 'Not sent' } : { status: 'Not required' };
        approve(p);
        UI.toast(p.status === 'Scheduled' ? `Scheduled for <b>${U.dateTime(p.scheduledAt)}</b>.` : 'Approved and sent to the client for approval.');
        R.go('social/post/' + p.id); return;
      }
      if (act === 'now') {
        p.scheduledAt = nowIso(); p.status = 'Scheduled'; setTargets(p, 'Scheduled');
        const r = publish(p.id, { force: true });
        UI.toast(`${r.published} published${r.failed ? `, ${r.failed} failed — check the account connection` : ''}. ${UI.simTag()}`, r.failed ? 'warning' : 'success');
        R.go('social/post/' + p.id);
      }
    });
  }

  /* ------------------------------------------------------------------ calendar */
  const cal = { view: 'month', cursor: new Date(), clientId: '' };
  function canDrag(p) { return Auth.is(...STAFF) && !anyPublished(p) && isOwnerOrApprover(p); }
  function renderCalendar(el) {
    const body = studio(el, 'social/calendar', {
      title: 'Publishing Calendar', desc: 'Every scheduled and published post by date. Drag a post to another day to reschedule, or click an empty day to plan a new post.',
      actions: Auth.can('post.create') ? `<a class="btn btn-primary" href="social/compose">${UI.icon('plus')}Create post</a>` : '',
    });
    body.innerHTML = `<div class="card card-b" style="margin-bottom:14px"><div class="row wrap between" style="gap:10px">
        <div class="row wrap" style="gap:8px"><button class="btn btn-sm" data-today>Today</button>
          <button class="btn btn-sm btn-icon" data-nav="-1" aria-label="Previous">${UI.icon('chevron-left')}</button><button class="btn btn-sm btn-icon" data-nav="1" aria-label="Next">${UI.icon('chevron-right')}</button>
          <h3 data-label style="font-size:16px;margin-left:4px"></h3></div>
        <div class="row wrap" style="gap:8px"><select class="select input-sm" data-cf aria-label="Filter by client" style="width:auto">${UI.options(Scope.clients().map((c) => ({ value: c.id, label: c.name })), cal.clientId, 'All clients')}</select>
          <div class="seg" role="group" aria-label="Calendar view"><button data-view="month">${UI.icon('calendar')}Month</button><button data-view="week">${UI.icon('calendar-range')}Week</button></div></div></div>
      <div class="ss-legend" style="margin-top:12px">${[['Published', 'var(--success)'], ['Scheduled', 'var(--info)'], ['Awaiting approval / changes', 'var(--warning)'], ['Failed', 'var(--danger)'], ['Draft', 'var(--muted)']].map(([l, c]) => `<span><i class="sw" style="background:${c}"></i>${l}</span>`).join('')}</div></div>
      <div data-cal class="ss-cal"></div>`;
    const host = body.querySelector('[data-cal]');
    function draw() {
      const c = cal.cursor;
      let start, n;
      if (cal.view === 'month') { const first = new Date(c.getFullYear(), c.getMonth(), 1); start = new Date(first); start.setDate(1 - first.getDay()); n = 42; }
      else { start = new Date(c); start.setDate(c.getDate() - c.getDay()); n = 7; }
      start.setHours(0, 0, 0, 0);
      const days = Array.from({ length: n }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
      body.querySelector('[data-label]').textContent = cal.view === 'month' ? c.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : `${U.dateShort(days[0])} – ${U.date(days[6])}`;
      body.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === cal.view));
      const posts = Scope.posts().filter((p) => postDate(p) && (!cal.clientId || p.clientId === cal.clientId));
      const byDay = U.groupBy(posts, (p) => U.ymd(postDate(p)));
      const todayKey = U.ymd(new Date());
      const ev = (p) => { const s = status(p); return `<button class="cal-ev ${EV_CLASS[s] || 'draft'}" data-ev="${p.id}" draggable="${canDrag(p)}" title="${esc(s + ' · ' + Calc.clientName(p.clientId) + ' · ' + p.caption)}">${glyphs(p)}<span class="truncate">${U.time(postDate(p))} ${esc(p.caption)}</span></button>`; };
      const max = cal.view === 'month' ? 3 : 50;
      host.innerHTML = `<div class="cal ${cal.view === 'week' ? 'cal-week' : ''}" role="grid">${cal.view === 'month' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div class="cal-dow">${d}</div>`).join('') : ''}
        ${days.map((d) => {
          const k = U.ymd(d); const list = (byDay[k] || []).sort((a, b) => new Date(postDate(a)) - new Date(postDate(b)));
          const other = cal.view === 'month' && d.getMonth() !== c.getMonth();
          return `<div class="cal-day ${other ? 'other' : ''} ${k === todayKey ? 'today' : ''}" data-day="${k}" role="gridcell" aria-label="${U.date(d)}, ${list.length} posts">
            <div class="row" style="gap:6px"><span class="dn">${d.getDate()}</span>${cal.view === 'week' ? `<span class="muted" style="font-size:12px;font-weight:600">${d.toLocaleDateString('en-IN', { weekday: 'short' })}</span>` : ''}</div>
            ${list.slice(0, max).map(ev).join('')}${list.length > max ? `<button class="ss-more" data-more="${k}">+${list.length - max} more</button>` : ''}</div>`;
        }).join('')}</div>`;
    }
    body.querySelector('[data-today]').onclick = () => { cal.cursor = new Date(); draw(); };
    U.on(body, 'click', '[data-nav]', (e, b) => { const d = new Date(cal.cursor); if (cal.view === 'month') { d.setDate(1); d.setMonth(d.getMonth() + +b.dataset.nav); } else d.setDate(d.getDate() + 7 * b.dataset.nav); cal.cursor = d; draw(); });
    U.on(body, 'click', '[data-view]', (e, b) => { cal.view = b.dataset.view; draw(); });
    body.querySelector('[data-cf]').addEventListener('change', (e) => { cal.clientId = e.target.value; draw(); });
    U.on(host, 'click', '[data-ev]', (e, b) => { e.stopPropagation(); openPost(b.dataset.ev, draw); });
    U.on(host, 'click', '[data-more]', (e, b) => {
      e.stopPropagation();
      const list = Scope.posts().filter((p) => postDate(p) && U.ymd(postDate(p)) === b.dataset.more && (!cal.clientId || p.clientId === cal.clientId));
      UI.modal({ title: 'Posts on ' + U.date(b.dataset.more), body: `<div class="list">${list.map((p) => postRow(p)).join('')}</div>`, onOpen(root, close) { U.on(root, 'click', 'a', () => close()); } });
    });
    U.on(host, 'click', '[data-day]', (e, d) => {
      if (!Auth.can('post.create')) return;
      if (d.dataset.day < U.ymd(new Date())) { UI.toast('That day is in the past — pick today or a future date to plan a post.', 'info'); return; }
      R.go('social/compose?date=' + d.dataset.day);
    });
    host.addEventListener('dragstart', (e) => { const b = e.target.closest('[data-ev]'); if (!b) return; e.dataTransfer.setData('text/plain', b.dataset.ev); e.dataTransfer.effectAllowed = 'move'; b.classList.add('dragging'); });
    host.addEventListener('dragend', (e) => { const b = e.target.closest('[data-ev]'); if (b) b.classList.remove('dragging'); });
    host.addEventListener('dragover', (e) => { const d = e.target.closest('[data-day]'); if (!d) return; e.preventDefault(); host.querySelectorAll('.drag-over').forEach((x) => x !== d && x.classList.remove('drag-over')); d.classList.add('drag-over'); });
    host.addEventListener('dragleave', (e) => { const d = e.target.closest('[data-day]'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('drag-over'); });
    host.addEventListener('drop', (e) => {
      const d = e.target.closest('[data-day]'); if (!d) return;
      e.preventDefault(); d.classList.remove('drag-over');
      const p = S.get('posts', e.dataTransfer.getData('text/plain'));
      if (!p || !canDrag(p)) return;
      const old = new Date(postDate(p) || Date.now());
      const iso = U.combine(d.dataset.day, U.hm(old));
      if (U.ymd(old) === d.dataset.day) return;
      if (reschedule(p, iso)) UI.toast(`Moved to <b>${U.dateTime(iso)}</b>.`);
      draw();
    });
    draw();
  }

  /* ------------------------------------------------------------------ quick view modal */
  function openPost(id, after) {
    const p = S.get('posts', id);
    if (!inScope(p)) { UI.toast('Post not found.', 'error'); return; }
    const done = () => { if (after) after(); else R.reload(); };
    const first = acc((p.targets[0] || {}).accountId);
    UI.modal({
      title: 'Post ' + p.id, desc: `${esc(Calc.clientName(p.clientId))} · ${UI.badge(status(p))}`, size: 'lg',
      body: `<div class="grid grid-2">${first ? previewCard(first, p.targets[0].caption || p.caption, p) : ''}
        <div class="stack" style="gap:12px"><dl class="kv" style="grid-template-columns:110px 1fr">
          <dt>Client</dt><dd>${esc(Calc.clientName(p.clientId))}</dd><dt>Project</dt><dd>${esc(p.projectId ? Calc.projectName(p.projectId) : '—')}</dd>
          <dt>${anyPublished(p) ? 'Published' : 'Scheduled'}</dt><dd>${postDate(p) ? U.dateTime(postDate(p)) : 'Not set'}</dd>
          ${Auth.is(...STAFF) ? `<dt>Created by</dt><dd>${esc(Calc.empName(p.createdBy))}</dd>` : ''}</dl>
          <div class="list">${p.targets.map((t) => { const a = acc(t.accountId); return `<div class="list-item">${UI.platform(t.platform, 'sm')}<span class="grow truncate">${esc(a ? a.handle : t.accountId)}</span>${UI.badge(t.status)}</div>`; }).join('')}</div></div></div>`,
      footer: `${canReschedule(p) ? `<button class="btn left" data-rs>${UI.icon('calendar-clock')}Change date & time</button>` : ''}${canPublishNow(p) ? `<button class="btn" data-pn>${UI.icon('send')}Publish now</button>` : ''}<button class="btn btn-primary" data-go="social/post/${p.id}" data-close>Open full details</button>`,
      onOpen(root, close) {
        const rs = root.querySelector('[data-rs]'); if (rs) rs.onclick = () => { close(); openReschedule(p, done); };
        const pn = root.querySelector('[data-pn]'); if (pn) pn.onclick = () => { close(); publishNowFlow(p, done); };
      },
    });
  }

  /* ------------------------------------------------------------------ lists */
  function postsTable(host, rows, opts = {}) {
    UI.table(host, {
      rows, pageSize: opts.pageSize || 8,
      columns: [
        { key: 'caption', label: 'Post', render: (p) => `<a class="row" href="social/post/${p.id}" style="color:inherit;text-decoration:none;gap:10px;min-width:220px">${thumb(p)}<span style="min-width:0"><span class="fw-6 truncate" style="display:block;max-width:340px">${esc(p.caption || '(no caption)')}</span><span class="muted" style="font-size:12px">${p.id}${p.projectId ? ' · ' + esc(Calc.projectName(p.projectId)) : ''}</span></span></a>` },
        { key: 'client', label: 'Client', sortable: true, sortValue: (p) => Calc.clientName(p.clientId), render: (p) => esc(Calc.clientName(p.clientId)), hideSm: true },
        { key: 'acc', label: 'Accounts', render: (p) => glyphs(p) },
        { key: 'date', label: opts.dateLabel || 'Date', sortable: true, sortValue: (p) => new Date(postDate(p) || 0).getTime(), render: (p) => (postDate(p) ? `<span class="nowrap">${U.dateTime(postDate(p))}</span>` : '<span class="muted">Not set</span>') },
        { key: 'status', label: 'Status', sortable: true, sortValue: (p) => status(p), render: (p) => UI.badge(status(p)) },
        { key: 'by', label: 'Created by', hideSm: true, render: (p) => UI.person(p.createdBy, false, 'xs') },
        { key: 'act', label: '', cls: 'num', render: (p) => `<button class="btn btn-ghost btn-icon btn-sm" data-pmenu="${p.id}" aria-label="Post actions">${UI.icon('ellipsis')}</button>` },
      ],
      search: (p) => [p.caption, p.hashtags, Calc.clientName(p.clientId), p.id].join(' '), searchPlaceholder: 'Search captions, hashtags, clients…',
      filters: opts.clientFilter === false ? undefined : [{ key: 'clientId', label: 'Clients', options: Scope.clients().map((c) => ({ value: c.id, label: c.name })) }],
      sort: { key: 'date', dir: opts.desc ? 'desc' : 'asc' },
      onRowClick: (p) => R.go('social/post/' + p.id), empty: opts.empty, toolbar: opts.toolbar,
    });
    U.on(host, 'click', '[data-pmenu]', (e, b) => postMenu(b, S.get('posts', b.dataset.pmenu), opts.after));
  }
  const LISTS = {
    drafts: { title: 'Drafts', desc: 'Posts still being written, or sent back with changes requested.', statuses: ['Draft', 'Changes Requested'], dateLabel: 'Planned for', empty: { icon: 'file-pen-line', title: 'No drafts', text: 'Saved drafts and posts with requested changes appear here.', action: '<a class="btn btn-primary btn-sm" href="social/compose">Create post</a>' } },
    scheduled: { title: 'Scheduled', desc: 'Approved posts waiting in the queue, and posts awaiting manager or client approval.', statuses: ['Awaiting Approval', 'Scheduled'], dateLabel: 'Goes out', empty: { icon: 'clock', title: 'Nothing scheduled', text: 'Approved posts with a future date show up here.', action: '<a class="btn btn-primary btn-sm" href="social/compose">Schedule a post</a>' } },
    published: { title: 'Published', desc: 'Posts that went live — including any that failed on one or more accounts.', statuses: ['Published', 'Partially Published', 'Failed'], dateLabel: 'Published', desc2: true, empty: { icon: 'send', title: 'No published posts yet' } },
  };
  function renderList(kind) {
    return (el) => {
      const cfg = LISTS[kind];
      const rows = Scope.posts().filter((p) => cfg.statuses.includes(status(p)) && (kind !== 'drafts' || isApprover() || p.createdBy === Auth.empId));
      const body = studio(el, 'social/' + kind, { title: cfg.title, desc: cfg.desc, actions: `${kind === 'scheduled' ? `<button class="btn" data-run>${UI.icon('play')}Run publishing worker now</button>` : ''}<a class="btn btn-primary" href="social/compose">${UI.icon('plus')}Create post</a>` });
      body.innerHTML = '<div class="card card-flush" data-t></div>';
      postsTable(body.querySelector('[data-t]'), rows, { dateLabel: cfg.dateLabel, desc: kind === 'published', empty: cfg.empty });
      const run = el.querySelector('[data-run]'); if (run) run.onclick = () => { runWorker({}); R.reload(); };
    };
  }
  /** Embeddable: posts for a client (client profile tab). */
  function renderPosts(el, { clientId } = {}) {
    const rows = Scope.posts().filter((p) => !clientId || p.clientId === clientId);
    el.innerHTML = `<div class="row between wrap" style="margin-bottom:12px;gap:10px"><span class="muted">${rows.length} posts · ${rows.filter(anyPublished).length} published</span>${Auth.can('post.create') ? `<a class="btn btn-primary btn-sm" href="social/compose${clientId ? '?client=' + clientId : ''}">${UI.icon('plus')}Create post for this client</a>` : ''}</div><div class="card card-flush" data-t></div>`;
    postsTable(el.querySelector('[data-t]'), rows, { clientFilter: !clientId, desc: true, after: () => renderPosts(el, { clientId }), empty: { icon: 'image', title: 'No posts yet', text: 'Create the first post for this client in Social Studio.' } });
  }

  /* ------------------------------------------------------------------ library */
  const lib = { clientId: '' };
  function renderLibrary(el) {
    const body = studio(el, 'social/library', { title: 'Content Library', desc: 'Every image and video used in posts, plus brand assets you upload. Reuse anything in a new post.', actions: Auth.can('post.create') ? `<button class="btn btn-primary" data-up>${UI.icon('upload')}Upload asset</button>` : '' });
    const draw = () => {
      const items = libraryItems().filter((x) => !lib.clientId || x.clientId === lib.clientId);
      body.innerHTML = `<div class="row wrap between" style="margin-bottom:14px;gap:10px"><select class="select input-sm" data-lf style="width:auto" aria-label="Filter by client">${UI.options(Scope.clients().map((c) => ({ value: c.id, label: c.name })), lib.clientId, 'All clients')}</select><span class="muted">${items.length} assets</span></div>
        ${items.length ? `<div class="ss-grid">${items.map((x) => `<div class="card" style="overflow:hidden"><div class="ss-tile">${mediaInner(x)}</div><div class="card-b stack" style="gap:6px;padding-top:12px">
          <div class="fw-6 truncate" title="${esc(x.name)}">${esc(x.name || 'Untitled')}</div><div class="muted truncate" style="font-size:12px">${esc(Calc.clientName(x.clientId))} · ${esc(x.source)}</div>
          <div class="btn-group">${Auth.can('post.create') ? `<a class="btn btn-soft btn-sm" href="social/compose?asset=${encodeURIComponent(x.key)}">${UI.icon('square-pen')}Use in new post</a>` : ''}${x.postId ? `<a class="btn btn-ghost btn-sm" href="social/post/${x.postId}">View post</a>` : ''}${x.fileId && (Auth.is('admin') || isApprover()) ? `<button class="btn btn-ghost btn-sm btn-icon" data-del="${x.fileId}" aria-label="Delete asset">${UI.icon('trash-2')}</button>` : ''}</div>
        </div></div>`).join('')}</div>` : `<div class="card">${UI.empty({ icon: 'images', title: 'No assets yet', text: 'Upload logos, product shots or videos to reuse them in posts.' })}</div>`}`;
      body.querySelector('[data-lf]').addEventListener('change', (e) => { lib.clientId = e.target.value; draw(); });
    };
    U.on(body, 'click', '[data-del]', async (e, b) => {
      if (!(await UI.confirm({ title: 'Delete asset?', message: 'It will be removed from the library. Posts already using it keep their copy.', confirm: 'Delete' }))) return;
      S.remove('files', b.dataset.del); UI.toast('Asset deleted.'); draw();
    });
    const up = el.querySelector('[data-up]');
    if (up) up.onclick = () => UI.modal({
      title: 'Upload asset', desc: 'Images are compressed automatically to fit browser storage.', size: 'sm',
      body: `<form class="stack" id="upf" style="gap:12px">${UI.field('Client', `<select class="select" name="clientId" required>${UI.options(Scope.clients().map((c) => ({ value: c.id, label: c.name })), lib.clientId, 'Choose a client')}</select>`, { required: true })}
        ${UI.field('File', '<input class="input" type="file" name="file" accept="image/*,video/*" required>', { required: true, help: 'Videos must be under ~350 KB in this demo.' })}</form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('upload')}Upload</button>`,
      onOpen(root, close) {
        root.querySelector('[data-ok]').onclick = async (ev) => {
          const f = root.querySelector('#upf'); if (!f.reportValidity()) return;
          const file = f.file.files[0];
          ev.target.classList.add('loading');
          const r = await UI.readFile(file, { maxDim: 1080 });
          ev.target.classList.remove('loading');
          if (!r || !r.dataUrl) { UI.toast('That file is too large to store in this demo. Try a smaller video or an image.', 'error'); return; }
          S.insert('files', { name: file.name, size: file.size, mime: file.type, clientId: f.clientId.value, projectId: null, uploadedBy: Auth.empId, ts: nowIso(), clientVisible: false, library: true, dataUrl: r.dataUrl });
          UI.toast('Asset uploaded to the library.'); close(); draw();
        };
      },
    });
    draw();
  }

  /* ------------------------------------------------------------------ analytics */
  const an = { clientId: '', platform: '', range: '30' };
  function renderAnalytics(el) {
    const body = studio(el, 'social/analytics', { title: 'Post Analytics', desc: 'Results for every published platform version. Each platform reports different metrics — we only show what it actually provides.', actions: UI.demoTag('Demo analytics') });
    const draw = () => {
      UI.destroyCharts(body);
      const since = an.range === 'all' ? 0 : Date.now() - (+an.range) * U.DAY;
      const rows = publishedRows(Scope.posts()).filter((r) => (!an.clientId || r.p.clientId === an.clientId) && (!an.platform || r.t.platform === an.platform) && new Date(r.t.publishedAt).getTime() >= since)
        .sort((a, b) => new Date(a.t.publishedAt) - new Date(b.t.publishedAt));
      const sum = (k) => U.sum(rows, (r) => r.t.metrics[k] || 0);
      const eng = U.sum(rows, (r) => engagements(r.t.metrics)), aud = U.sum(rows, (r) => audience(r.t.metrics));
      body.innerHTML = `<div class="card card-b row wrap" style="gap:10px;margin-bottom:16px">
          <select class="select input-sm" data-f="clientId" style="width:auto" aria-label="Client">${UI.options(Scope.clients().map((c) => ({ value: c.id, label: c.name })), an.clientId, 'All clients')}</select>
          <select class="select input-sm" data-f="platform" style="width:auto" aria-label="Platform">${UI.options(Object.keys(C.PLATFORMS).map((k) => ({ value: k, label: pfName(k) })), an.platform, 'All platforms')}</select>
          <div class="seg" role="group" aria-label="Date range">${[['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['all', 'All time']].map(([v, l]) => `<button data-range="${v}" class="${an.range === v ? 'active' : ''}">${l}</button>`).join('')}</div></div>
        <div class="stats stagger" style="margin-bottom:16px">
          ${UI.stat({ label: 'Published versions', value: rows.length, icon: 'send', tone: 'primary', foot: U.uniq(rows.map((r) => r.p.id)).length + ' posts' })}
          ${UI.stat({ label: 'Reach', value: U.compact(sum('reach')), icon: 'radio-tower', tone: 'info', tip: 'YouTube doesn\'t report reach.' })}
          ${UI.stat({ label: 'Impressions', value: U.compact(sum('impressions')), icon: 'eye', tone: 'purple' })}
          ${UI.stat({ label: 'Engagements', value: U.compact(eng), icon: 'heart', tone: 'pink', foot: 'Likes + comments + shares + saves' })}
          ${UI.stat({ label: 'Avg. engagement rate', value: (aud ? Math.round((eng / aud) * 1000) / 10 : 0) + '%', icon: 'percent', tone: 'success' })}
          ${UI.stat({ label: 'Link clicks', value: U.compact(sum('linkClicks')), icon: 'mouse-pointer-click', tone: 'warning', tip: 'Only Facebook & LinkedIn report link clicks.' })}
        </div>
        ${rows.length ? `<div class="grid grid-12" style="margin-bottom:16px">
          <div class="card col-8"><div class="card-h"><div><h3>${UI.icon('bar-chart-3')}Post performance comparison</h3><div class="sub">Engagement rate of each platform version (latest 12)</div></div></div><div class="card-b"><div class="chart-box"><canvas data-c1></canvas></div></div></div>
          <div class="card col-4"><div class="card-h"><div><h3>${UI.icon('pie-chart')}Audience by platform</h3><div class="sub">Reach, or impressions where reach isn't reported</div></div></div><div class="card-b"><div class="chart-box"><canvas data-c2></canvas></div></div></div>
          <div class="card col-12"><div class="card-h"><div><h3>${UI.icon('line-chart')}Reach & engagement over time</h3><div class="sub">By publish date</div></div></div><div class="card-b"><div class="chart-box sm"><canvas data-c3></canvas></div></div></div>
        </div>` : ''}
        <div class="card card-flush"><div class="card-h" style="padding-bottom:12px"><div><h3>${UI.icon('table')}Every published version</h3><div class="sub">"—" means the platform doesn't provide that metric</div></div></div><div data-t></div></div>`;
      body.querySelectorAll('[data-f]').forEach((s) => s.addEventListener('change', () => { an[s.dataset.f] = s.value; draw(); }));
      body.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => { an.range = b.dataset.range; draw(); }));
      const mcell = (r, k) => {
        const v = metricVal(r.t, k, isVideoPost(r.p));
        if (v === null) return `<span class="muted" title="Not provided by ${pfName(r.t.platform)}">—</span>`;
        if (v === '') return `<span class="muted" title="${k === 'videoViews' ? 'Not a video post' : ''}">n/a</span>`;
        return v;
      };
      const mcol = (k, label) => ({ key: k, label, cls: 'num', sortable: true, sortValue: (r) => r.t.metrics[k] ?? -1, render: (r) => mcell(r, k) });
      UI.table(body.querySelector('[data-t]'), {
        rows, pageSize: 10, sort: { key: 'date', dir: 'desc' },
        search: (r) => [r.p.caption, Calc.clientName(r.p.clientId), r.a ? r.a.handle : '', Calc.empName(r.p.createdBy)].join(' '),
        columns: [
          { key: 'post', label: 'Post', render: (r) => `<a class="row" href="social/post/${r.p.id}" style="color:inherit;text-decoration:none;gap:10px;min-width:200px">${thumb(r.p)}<span style="min-width:0"><span class="fw-6 truncate" style="display:block;max-width:240px">${esc(r.p.caption)}</span><span class="muted" style="font-size:12px">${esc(Calc.clientName(r.p.clientId))}${r.p.projectId ? ' · ' + esc(Calc.projectName(r.p.projectId)) : ''}</span></span></a>` },
          { key: 'pf', label: 'Account', sortable: true, sortValue: (r) => r.t.platform, render: (r) => `<span class="row" style="gap:6px">${UI.platform(r.t.platform, 'sm')}<span class="truncate" style="max-width:140px">${esc(r.a ? r.a.handle : '')}</span></span>` },
          { key: 'by', label: 'Created by', hideSm: true, render: (r) => UI.person(r.p.createdBy, false, 'xs') },
          { key: 'date', label: 'Published', sortable: true, sortValue: (r) => new Date(r.t.publishedAt).getTime(), render: (r) => `<span class="nowrap">${U.dateShort(r.t.publishedAt)}</span>` },
          mcol('reach', 'Reach'), mcol('impressions', 'Impr.'), mcol('likes', 'Likes'), mcol('comments', 'Comm.'), mcol('shares', 'Shares'), mcol('saves', 'Saves'), mcol('videoViews', 'Views'), mcol('linkClicks', 'Clicks'),
          { key: 'er', label: 'Eng. rate', cls: 'num', sortable: true, sortValue: (r) => r.t.metrics.engagementRate, render: (r) => `<b>${r.t.metrics.engagementRate}%</b>` },
        ],
        onRowClick: (r) => R.go('social/post/' + r.p.id),
        empty: { icon: 'bar-chart-3', title: 'No published posts in this range', text: 'Try a longer date range or another client.' },
      });
      if (!rows.length) return;
      const last = rows.slice(-12);
      UI.chart(body.querySelector('[data-c1]'), { type: 'bar', data: { labels: last.map((r) => pfName(r.t.platform) + ' · ' + short(r.p.caption, 14)), datasets: [{ label: 'Engagement rate %', data: last.map((r) => r.t.metrics.engagementRate), backgroundColor: last.map((r) => C.PLATFORMS[r.t.platform].color) }] }, options: { plugins: { legend: { display: false } } } });
      const byPf = U.groupBy(rows, (r) => r.t.platform); const pfs = Object.keys(byPf);
      UI.chart(body.querySelector('[data-c2]'), { type: 'doughnut', data: { labels: pfs.map(pfName), datasets: [{ data: pfs.map((pf) => U.sum(byPf[pf], (r) => audience(r.t.metrics))), backgroundColor: pfs.map((pf) => C.PLATFORMS[pf].color) }] }, options: { plugins: { legend: { position: 'bottom' } } } });
      const byDay = U.groupBy(rows, (r) => U.ymd(r.t.publishedAt)); const days = Object.keys(byDay);
      UI.chart(body.querySelector('[data-c3]'), { type: 'line', data: { labels: days.map((d) => U.dateShort(d)), datasets: [{ label: 'Audience reached', data: days.map((d) => U.sum(byDay[d], (r) => audience(r.t.metrics))) }, { label: 'Engagements', data: days.map((d) => U.sum(byDay[d], (r) => engagements(r.t.metrics))), fill: false }] } });
    };
    draw();
  }

  /* ------------------------------------------------------------------ accounts */
  function openConnect(clientId, after) {
    UI.modal({
      title: 'Connect a social account', desc: `Simulated OAuth — no real platform login happens in this demo. ${UI.simTag()}`,
      body: `<form class="stack" id="cf" style="gap:14px">
        ${UI.field('Client', `<select class="select" name="clientId" required>${UI.options(Scope.clients().filter((c) => c.status !== 'Archived').map((c) => ({ value: c.id, label: c.name })), clientId, 'Choose a client')}</select>`, { required: true, help: 'Every account belongs to exactly one client.' })}
        <div class="field"><span class="label">Platform<span class="req">*</span></span><div class="choice-grid">${Object.keys(C.PLATFORMS).map((pf, i) => `<label class="choice"><input type="radio" name="platform" value="${pf}" ${i === 0 ? 'checked' : ''}>${UI.platform(pf)}<span><span class="t">${pfName(pf)}</span></span></label>`).join('')}</div></div>
        <div class="form-grid">${UI.field('Account / page name', '<input class="input" name="name" required placeholder="e.g. Spice Route Kitchens">', { required: true })}${UI.field('Handle or URL', '<input class="input" name="handle" required placeholder="@handle">', { required: true })}</div>
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('plug-zap')}Connect account</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#cf');
        root.querySelector('[data-ok]').onclick = (ev) => {
          if (!f.reportValidity()) return;
          const v = UI.formValues(f);
          if (S.all('socialAccounts').some((a) => a.clientId === v.clientId && a.platform === v.platform && a.handle.toLowerCase() === v.handle.toLowerCase())) { UI.toast('That account is already connected for this client.', 'error'); return; }
          ev.target.classList.add('loading'); ev.target.disabled = true;
          setTimeout(() => {
            S.insert('socialAccounts', { clientId: v.clientId, platform: v.platform, name: v.name, handle: v.handle, followers: U.randInt(v.handle, 800, 25000), status: 'Connected', connectedAt: nowIso(), simulated: true });
            UI.toast(`${pfName(v.platform)} account <b>${esc(v.handle)}</b> connected (simulated).`);
            close(); if (after) after();
          }, 1000);
        };
      },
    });
  }
  async function reconnect(a, after) {
    UI.toast(`Re-authorising ${pfName(a.platform)}… ${UI.simTag()}`, 'info', 1500);
    await new Promise((r) => setTimeout(r, 900));
    a.status = 'Connected'; a.connectedAt = nowIso(); S.save();
    UI.toast(`${esc(a.handle)} reconnected.`);
    const failed = Scope.posts().filter((p) => p.targets.some((t) => t.accountId === a.id && t.status === 'Failed'));
    if (failed.length && Auth.can('post.publish') && await UI.confirm({ title: 'Retry failed posts?', message: `${failed.length} post(s) failed on this account while it was disconnected. Publish them now?`, confirm: 'Retry now', tone: 'primary', icon: 'refresh-cw' })) {
      let n = 0; failed.forEach((p) => { n += publish(p.id, { force: true, accountId: a.id }).published; });
      UI.toast(`${n} post(s) published to ${esc(a.handle)}.`);
    }
    if (after) after();
  }
  /** Embeddable: accounts grouped by client (optionally one client). */
  function renderAccounts(el, { clientId } = {}) {
    const redraw = () => renderAccounts(el, { clientId });
    const accounts = Scope.accounts().filter((a) => !clientId || a.clientId === clientId);
    const by = U.groupBy(accounts, (a) => a.clientId);
    const clients = clientId ? [Calc.client(clientId)].filter(Boolean) : Scope.clients().filter((c) => by[c.id] || c.status !== 'Archived');
    const canC = Auth.can('account.connect');
    const row = (a) => `<div class="list-item">${UI.platform(a.platform, 'lg')}<div class="grow"><div class="fw-6 truncate">${esc(a.name)}</div><div class="muted truncate" style="font-size:12px">${esc(a.handle)} · ${U.compact(a.followers)} followers · connected ${U.dateShort(a.connectedAt)}</div></div>
      ${UI.badge(a.status)}${canC ? `<div class="btn-group">${a.status !== 'Connected' ? `<button class="btn btn-sm btn-soft" data-rc="${a.id}">${UI.icon('refresh-cw')}Reconnect</button>` : `<button class="btn btn-sm btn-ghost" data-dc="${a.id}">${UI.icon('unplug')}Disconnect</button>`}</div>` : ''}</div>`;
    el.innerHTML = `${UI.callout(`Accounts are <b>simulated connections</b> for this demo — no real Facebook, Instagram, YouTube or LinkedIn API is called. ${UI.simTag()}`, 'info')}<div style="height:14px"></div>` +
      (clients.length ? clients.map((c) => `<div class="card" style="margin-bottom:14px"><div class="card-h"><h3>${UI.avatar(c, 'sm', { square: true })}${esc(c.name)}</h3><div class="row" style="gap:8px"><span class="muted" style="font-size:12.5px">${(by[c.id] || []).length} accounts</span>${canC ? `<button class="btn btn-sm" data-connect="${c.id}">${UI.icon('plus')}Connect</button>` : ''}</div></div>
        <div class="card-b"><div class="list">${(by[c.id] || []).map(row).join('') || '<p class="muted" style="font-size:13px">No accounts connected yet.</p>'}</div></div></div>`).join('')
        : UI.empty({ icon: 'at-sign', title: 'No clients yet' }));
    U.on(el, 'click', '[data-connect]', (e, b) => openConnect(b.dataset.connect, redraw));
    U.on(el, 'click', '[data-rc]', (e, b) => reconnect(S.get('socialAccounts', b.dataset.rc), redraw));
    U.on(el, 'click', '[data-dc]', async (e, b) => {
      const a = S.get('socialAccounts', b.dataset.dc);
      if (!(await UI.confirm({ title: 'Disconnect account?', message: `Scheduled posts for <b>${esc(a.handle)}</b> will fail until it's reconnected.`, confirm: 'Disconnect' }))) return;
      a.status = 'Disconnected'; S.save(); UI.toast(`${esc(a.handle)} disconnected.`, 'info'); redraw();
    });
  }
  function renderAccountsPage(el) {
    const body = studio(el, 'social/accounts', { title: 'Social Accounts', desc: 'Connected Facebook, Instagram, YouTube and LinkedIn profiles — each belongs to a client.', actions: Auth.can('account.connect') ? `<button class="btn btn-primary" data-new>${UI.icon('plug-zap')}Connect account</button>` : '' });
    const host = document.createElement('div'); body.appendChild(host);
    renderAccounts(host, {});
    const n = el.querySelector('[data-new]'); if (n) n.onclick = () => openConnect('', () => renderAccounts(host, {}));
  }

  /* ------------------------------------------------------------------ post detail */
  function renderPost(el, params) {
    const p = S.get('posts', params.id);
    const isClient = Auth.is('client');
    if (!inScope(p)) { el.innerHTML = UI.empty({ icon: 'search-x', title: 'Post not found', text: 'It may have been deleted, or you don\'t have access to it.', action: `<a class="btn btn-primary" href="social">Back</a>` }); return; }
    const s = status(p);
    const btn = (act, label, icon, cls = '') => `<button class="btn ${cls}" data-act="${act}">${UI.icon(icon)}${label}</button>`;
    const actions = [
      clientCanApprove(p) && btn('cchanges', 'Request changes', 'message-square-diff'),
      clientCanApprove(p) && btn('capprove', 'Approve post', 'check', 'btn-success'),
      !isClient && canDelete(p) && `<button class="btn btn-ghost btn-icon" data-act="delete" aria-label="Delete post" data-tip="Delete">${UI.icon('trash-2')}</button>`,
      !isClient && Auth.can('post.create') && btn('duplicate', 'Duplicate', 'copy', 'btn-ghost'),
      !isClient && canEdit(p) && `<a class="btn" href="social/compose/${p.id}">${UI.icon('pencil')}Edit</a>`,
      !isClient && canReschedule(p) && btn('reschedule', 'Change date & time', 'calendar-clock'),
      !isClient && canSubmit(p) && (isApprover() ? btn('approve', 'Approve & schedule', 'calendar-check', 'btn-primary') : btn('submit', 'Submit for approval', 'send', 'btn-primary')),
      !isClient && managerCanApprove(p) && btn('changes', 'Request changes', 'message-square-diff'),
      !isClient && managerCanApprove(p) && btn('approve', 'Approve', 'check', 'btn-success'),
      !isClient && canPublishNow(p) && btn('publish', 'Publish now', 'send', 'btn-primary'),
    ].filter(Boolean).join('');
    const crumbs = isClient ? [{ label: 'Social Performance', href: 'social' }, { label: 'Post ' + p.id }] : [{ label: 'Social Studio', href: 'social' }, { label: anyPublished(p) ? 'Published' : 'Posts', href: anyPublished(p) ? 'social/published' : 'social/scheduled' }, { label: p.id }];
    const c = Calc.client(p.clientId);
    const appr = p.approvals || { manager: { status: 'Pending' }, client: { status: 'Not required' } };
    const step = (icon, tone, title, sub, note) => `<div class="list-item" style="align-items:flex-start"><span class="feed-ic tone-${tone}" style="margin-top:2px">${UI.icon(icon)}</span><div class="grow"><div class="fw-6" style="font-size:13px">${title}</div><div class="muted" style="font-size:12px">${sub || ''}</div>${note ? `<div style="font-size:12.5px;margin-top:4px;padding:8px 10px;border-radius:8px;background:var(--surface-2)">"${esc(note)}"</div>` : ''}</div></div>`;
    const tone = (st) => ({ Approved: 'success', Pending: 'warning', 'Changes Requested': 'danger' })[st] || 'neutral';
    const timeline = [
      step('square-pen', 'primary', `Created by ${esc(Calc.empName(p.createdBy))}`, U.dateTime(p.createdAt)),
      !isClient && step('user-check', tone(appr.manager.status), `Manager review — ${esc(appr.manager.status)}`, appr.manager.by ? `${esc(Calc.empName(appr.manager.by))} · ${U.dateTime(appr.manager.ts)}` : 'Waiting for a manager', appr.manager.note),
      isClient && step('building-2', tone(appr.manager.status), `Agency review — ${esc(appr.manager.status)}`, appr.manager.ts ? U.dateTime(appr.manager.ts) : ''),
      step('briefcase-business', tone(appr.client.status), `Client approval — ${esc(appr.client.status)}`, appr.client.ts ? U.dateTime(appr.client.ts) : (p.requireClientApproval ? 'Waiting for ' + esc(c ? c.contact.name : 'client') : 'Not required for this post'), appr.client.note),
      p.scheduledAt && step('calendar-clock', 'info', anyPublished(p) ? 'Was scheduled for' : 'Scheduled for', U.dateTime(p.scheduledAt)),
      ...p.targets.filter((t) => t.publishedAt).map((t) => step('send', 'success', `Published to ${pfName(t.platform)}`, U.dateTime(t.publishedAt))),
      ...p.targets.filter((t) => t.status === 'Failed').map((t) => step('triangle-alert', 'danger', `Failed on ${pfName(t.platform)}`, esc(t.error || ''))),
    ].filter(Boolean).join('');
    const pubRows = p.targets.filter((t) => t.metrics);

    el.innerHTML = UI.pageHeader({ title: short(p.caption || 'Untitled post', 70), desc: `${UI.badge(s)} &nbsp;${esc(Calc.clientName(p.clientId))}${p.projectId ? ' · ' + esc(Calc.projectName(p.projectId)) : ''} · ${p.id}`, crumbs, actions }) +
      `<div class="grid grid-12">
        <div class="col-5 stack">
          <div class="card" style="overflow:hidden">${p.media.length ? `<div class="sp-media">${mediaInner(p.media[0])}</div>` : ''}
            <div class="card-b"><div style="white-space:pre-wrap;word-break:break-word;font-size:13.5px">${captionHtml(p.caption, p.hashtags, p.link)}</div>
            ${p.media.length > 1 ? `<div class="ss-media-list">${p.media.slice(1).map((m) => `<div class="ss-media-item">${mediaInner(m)}</div>`).join('')}</div>` : ''}
            <hr><dl class="kv" style="grid-template-columns:120px 1fr">
              <dt>Client</dt><dd>${isClient ? esc(Calc.clientName(p.clientId)) : `<a href="clients/${p.clientId}">${esc(Calc.clientName(p.clientId))}</a>`}</dd>
              <dt>Project</dt><dd>${p.projectId ? `<a href="projects/${p.projectId}">${esc(Calc.projectName(p.projectId))}</a>` : '—'}</dd>
              <dt>Created by</dt><dd>${UI.person(p.createdBy, null, 'xs')}</dd>
              <dt>Client approval</dt><dd>${p.requireClientApproval ? 'Required' : 'Not required'}</dd>
            </dl></div></div>
          <div class="card"><div class="card-h"><h3>${UI.icon('git-commit-vertical')}Approval & publishing timeline</h3></div><div class="card-b"><div class="list ss-timeline">${timeline}</div></div></div>
          ${!isClient ? `<div class="card"><div class="card-h"><div><h3>${UI.icon('sticky-note')}Internal notes</h3><div class="sub">Visible to the agency team only</div></div></div><div class="card-b">
            <div class="list">${(p.notes || []).map((n) => `<div class="list-item" style="align-items:flex-start">${UI.avatarOf(n.by, 'xs')}<div class="grow"><div style="font-size:12px" class="muted"><b style="color:var(--text)">${esc(Calc.person(n.by).name)}</b> · ${U.ago(n.ts)}${n.kind === 'client-feedback' ? ' · ' + UI.badge('Client feedback', 'warning') : ''}</div><div style="font-size:13px;white-space:pre-wrap">${esc(n.text)}</div></div></div>`).join('') || '<p class="muted" style="font-size:13px">No notes yet.</p>'}</div>
            <form class="row" data-note style="margin-top:10px;gap:8px"><input class="input" name="text" placeholder="Add a note for the team…" required aria-label="Note"><button class="btn btn-sm" type="submit">${UI.icon('send')}Add</button></form></div></div>` : ''}
        </div>
        <div class="col-7 stack">
          <div class="card"><div class="card-h"><div><h3>${UI.icon('share-2')}Accounts (${p.targets.length})</h3><div class="sub">Each platform version has its own status and analytics</div></div>${pubRows.length ? UI.demoTag('Demo analytics') : ''}</div>
            <div class="card-b stack" style="gap:12px">${p.targets.map((t) => {
              const a = acc(t.accountId);
              return `<div class="ss-target"><div class="row between wrap" style="gap:8px;margin-bottom:10px"><div class="row" style="gap:10px">${UI.platform(t.platform, 'lg')}<div><div class="fw-6">${esc(a ? a.name : 'Removed account')}</div><div class="muted" style="font-size:12px">${esc(a ? a.handle : t.accountId)} · ${t.publishedAt ? 'Published ' + U.dateTime(t.publishedAt) : t.scheduledAt ? 'Scheduled ' + U.dateTime(t.scheduledAt) : 'Not scheduled'}</div></div></div>${UI.badge(t.status)}</div>
                ${t.caption ? `<div style="font-size:12.5px;margin-bottom:10px;padding:8px 10px;border-radius:8px;background:var(--surface-2)"><span class="muted">Custom caption:</span> ${esc(t.caption)}</div>` : ''}
                ${t.status === 'Failed' ? `<div style="margin-bottom:10px">${UI.callout(`<b>Publishing failed:</b> ${esc(t.error || 'Unknown error')}${!isClient ? ` <div class="btn-group" style="margin-top:8px">${a && a.status !== 'Connected' && Auth.can('account.connect') ? `<button class="btn btn-sm" data-rc="${a.id}">${UI.icon('refresh-cw')}Reconnect account</button>` : ''}${Auth.can('post.publish') || p.createdBy === Auth.empId ? `<button class="btn btn-sm btn-primary" data-retry="${t.accountId}">${UI.icon('rotate-cw')}Retry</button>` : ''}</div>` : ''}`, 'danger')}</div>` : ''}
                ${t.metrics ? metricGrid(p, t) : ''}</div>`;
            }).join('')}</div></div>
          ${pubRows.length > 1 ? `<div class="card"><div class="card-h"><div><h3>${UI.icon('bar-chart-3')}Platform comparison</h3><div class="sub">Same post, different platforms</div></div></div><div class="card-b"><div class="chart-box"><canvas data-cmp></canvas></div></div></div>` : ''}
          <div class="card"><div class="card-h"><h3>${UI.icon('smartphone')}Previews</h3></div><div class="card-b"><div class="grid grid-2">${p.targets.map((t) => { const a = acc(t.accountId); return a ? previewCard(a, t.caption || p.caption, p) : ''; }).join('')}</div></div></div>
        </div>
      </div>`;

    if (pubRows.length > 1) {
      const lbl = pubRows.map((t) => pfName(t.platform));
      UI.chart(el.querySelector('[data-cmp]'), { type: 'bar', data: { labels: lbl, datasets: [{ label: 'Audience (reach / impressions)', data: pubRows.map((t) => audience(t.metrics)) }, { label: 'Engagements', data: pubRows.map((t) => engagements(t.metrics)) }] } });
    }
    const reload = () => R.reload();
    const nf = el.querySelector('[data-note]');
    if (nf) nf.addEventListener('submit', (e) => { e.preventDefault(); const t = nf.text.value.trim(); if (!t) return; p.notes = p.notes || []; p.notes.push({ by: Auth.actorId(), text: t, ts: nowIso() }); S.save(); UI.toast('Note added.'); reload(); });
    U.on(el, 'click', '[data-rc]', (e, b) => reconnect(S.get('socialAccounts', b.dataset.rc), reload));
    U.on(el, 'click', '[data-retry]', (e, b) => {
      const r = publish(p.id, { force: true, accountId: b.dataset.retry });
      UI.toast(r.published ? 'Published successfully.' : 'Still failing — reconnect the account first.', r.published ? 'success' : 'error');
      reload();
    });
    U.on(el, 'click', '[data-act]', async (e, b) => {
      switch (b.dataset.act) {
        case 'approve':
          if (['Draft', 'Changes Requested'].includes(p.status)) {
            if (!p.targets.length || !p.scheduledAt || new Date(p.scheduledAt) <= new Date()) { UI.toast('Open the editor to add accounts and a future publish time first.', 'error'); return R.go('social/compose/' + p.id); }
            p.approvals.client = p.requireClientApproval ? { status: 'Not sent' } : { status: 'Not required' };
          }
          approve(p); UI.toast(p.status === 'Scheduled' ? `Approved and scheduled for <b>${U.dateTime(p.scheduledAt)}</b>.` : 'Approved — sent to the client for approval.'); return reload();
        case 'submit':
          if (!p.targets.length || (!p.caption && !p.media.length) || !p.scheduledAt || new Date(p.scheduledAt) <= new Date()) { UI.toast('Open the editor to complete the post (accounts, content and a future time) before submitting.', 'error'); return R.go('social/compose/' + p.id); }
          submit(p); UI.toast('Sent for approval.'); return reload();
        case 'changes': {
          const note = await UI.prompt({ title: 'Request changes', label: 'What needs to change?', placeholder: 'Be specific so the creator can fix it quickly.', multiline: true, confirm: 'Send back' });
          if (!note) return; requestChanges(p, note, false); UI.toast('Sent back to the creator with your notes.'); return reload();
        }
        case 'capprove': clientApprove(p); UI.toast(p.status === 'Scheduled' ? 'Thanks! The post is approved and scheduled.' : 'Thanks! Waiting on final agency review.'); return reload();
        case 'cchanges': {
          const note = await UI.prompt({ title: 'Request changes', label: 'What should we change?', multiline: true, confirm: 'Send feedback' });
          if (!note) return; requestChanges(p, note, true); UI.toast('Feedback sent to your account team.'); return reload();
        }
        case 'publish': return publishNowFlow(p, reload);
        case 'reschedule': return openReschedule(p, reload);
        case 'duplicate': return duplicate(p);
        case 'delete': return deletePost(p, () => R.go('social'));
        default: return null;
      }
    });
  }

  /* ------------------------------------------------------------------ routes */
  R.register('social', { title: 'Social Studio', roles: ALL, render: (el) => (Auth.is('client') ? renderClientSocial(el) : renderOverview(el)) });
  R.register('social/compose', { title: 'Create post', roles: STAFF, render: renderCompose });
  R.register('social/compose/:id', { title: 'Edit post', roles: STAFF, render: renderCompose });
  R.register('social/calendar', { title: 'Publishing Calendar', roles: STAFF, render: renderCalendar });
  R.register('calendar', { title: 'Content Calendar', roles: STAFF, render: renderCalendar });
  R.register('social/drafts', { title: 'Drafts', roles: STAFF, render: renderList('drafts') });
  R.register('social/scheduled', { title: 'Scheduled posts', roles: STAFF, render: renderList('scheduled') });
  R.register('social/published', { title: 'Published posts', roles: STAFF, render: renderList('published') });
  R.register('social/library', { title: 'Content Library', roles: STAFF, render: renderLibrary });
  R.register('social/analytics', { title: 'Post Analytics', roles: STAFF, render: renderAnalytics });
  R.register('social/accounts', { title: 'Social Accounts', roles: STAFF, render: renderAccountsPage });
  R.register('social/post/:id', { title: 'Post details', roles: ALL, render: renderPost });

  AOS.Social = {
    runWorker, publish, openPost, renderAccounts, renderPosts,
    submit, approve, requestChanges, clientApprove, reschedule, previewCard, libraryItems,
  };
})(window.AOS);
