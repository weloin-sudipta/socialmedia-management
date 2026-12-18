/* Maxagency OS — Communication (internal + client threads) and Files & deliverables. */
(function (AOS) {
  'use strict';
  const U = AOS.U, esc = U.esc;
  const S = () => AOS.Store;

  const TYPE_META = {
    project: ['Project discussion', 'folder-kanban'], direct: ['Direct message', 'message-circle'], note: ['Internal note', 'sticky-note'],
    query: ['Client query', 'help-circle'], approval: ['Approval request', 'check-circle-2'], update: ['Project update', 'megaphone'],
  };
  const MSG_KINDS = [['text', 'Message'], ['update', 'Project update'], ['approval', 'Approval request'], ['deliverable', 'Deliverable']];

  /** users.id list for thread participants other than me */
  function recipients(thread) {
    const me = AOS.Auth.actorId();
    return thread.participants.filter((p) => p !== me).flatMap((p) => String(p).startsWith('client:') ? S().userIdsForClient(p.slice(7)) : [S().userIdForEmployee(p)]).filter(Boolean);
  }

  function threadIcon(t) {
    const UI = AOS.UI;
    if (t.kind === 'client' && t.clientId) { const c = AOS.Calc.client(t.clientId); return UI.avatar({ name: c ? c.name : 'Client', logo: c && c.logo }, 'md', { square: true }); }
    const other = t.participants.find((p) => p !== AOS.Auth.actorId()) || t.participants[0];
    return t.type === 'direct' ? UI.avatarOf(other, 'md') : `<span class="file-ic tone-${t.type === 'note' ? 'warning' : 'primary'}">${UI.icon((TYPE_META[t.type] || TYPE_META.project)[1])}</span>`;
  }

  function msgHtml(m, thread) {
    const UI = AOS.UI, Auth = AOS.Auth;
    const me = m.from === Auth.actorId();
    const p = AOS.Calc.person(m.from);
    let extra = '';
    if (m.kind === 'update') extra = `<div style="margin-bottom:4px"><span class="badge tone-info no-dot">${UI.icon('megaphone')}Project update</span></div>`;
    let card = '';
    if (m.attachment) {
      const [ic, tone] = UI.fileIcon(m.attachment.mime || '');
      card = `<div class="row" style="gap:10px;margin-top:8px;padding:8px;border-radius:10px;background:${me ? 'rgba(255,255,255,.15)' : 'var(--surface-2)'};border:1px solid ${me ? 'rgba(255,255,255,.25)' : 'var(--border)'}">
        <span class="file-ic tone-${tone}">${UI.icon(ic)}</span><span class="grow" style="min-width:0"><span class="truncate fw-6" style="display:block">${esc(m.attachment.name)}</span><span style="font-size:11.5px;opacity:.8">${m.attachment.size ? U.fileSize(m.attachment.size) : ''}${m.kind === 'deliverable' ? ' · Deliverable' : ''}</span></span>
        <button class="btn btn-xs" data-dl="${esc(m.id)}" aria-label="Download ${esc(m.attachment.name)}">${UI.icon('download')}</button></div>`;
    }
    if (m.kind === 'approval') {
      const st = m.approvalStatus || 'Pending';
      const post = m.postId ? S().get('posts', m.postId) : null;
      card += `<div style="margin-top:8px;padding:10px;border-radius:10px;background:${me ? 'rgba(255,255,255,.15)' : 'var(--warning-soft)'}">
        <div class="row" style="gap:6px;font-weight:600">${UI.icon('check-circle-2', 'ico-sm')}Approval request ${UI.badge(st)}</div>
        ${post ? `<a href="social/post/${esc(post.id)}" style="color:inherit;font-size:12.5px;text-decoration:underline">View post: ${esc(post.caption.slice(0, 60))}…</a>` : ''}
        ${st === 'Pending' && Auth.is('client') ? `<div class="row wrap" style="gap:6px;margin-top:8px"><button class="btn btn-success btn-xs" data-appr="${esc(m.id)}" data-v="Approved">${UI.icon('check')}Approve</button><button class="btn btn-xs" data-appr="${esc(m.id)}" data-v="Changes Requested">${UI.icon('pencil')}Request changes</button></div>` : ''}
      </div>`;
    }
    card = card.replace(/\n\s*/g, ''); // bubble is white-space:pre-wrap
    return `<div class="msg ${me ? 'me' : ''}">${me ? '' : UI.avatar(p, 'sm')}<div style="min-width:0">${!me ? `<div style="font-size:11.5px;font-weight:600;margin-bottom:2px">${esc(p.name)} <span class="muted" style="font-weight:450">${esc(p.isClient ? 'Client' : p.title || '')}</span></div>` : ''}<div class="bubble">${extra}${esc(m.text)}${card}</div><div class="when" title="${esc(U.dateTime(m.ts))}">${U.ago(m.ts)}</div></div></div>`;
  }

  /**
   * Chat widget: thread list + conversation.
   * opts: { kind, clientId, projectId, activeId, height, onOpen(threadId) }
   */
  function chat(el, opts = {}) {
    const UI = AOS.UI, Auth = AOS.Auth;
    const st = { q: '', active: opts.activeId || null, att: null };
    const list = () => AOS.Scope.threads(opts.kind).filter((t) => (!opts.clientId || t.clientId === opts.clientId) && (!opts.projectId || t.projectId === opts.projectId)).sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
    el.innerHTML = `<div class="card card-flush chat" ${opts.height ? `style="height:${opts.height}"` : ''}><div class="chat-list"><div style="padding:10px;border-bottom:1px solid var(--border);position:sticky;top:0;background:var(--surface);z-index:1" class="row"><div class="input-icon grow">${UI.icon('search')}<input class="input input-sm" type="search" placeholder="Search conversations" data-q aria-label="Search conversations"></div><button class="btn btn-primary btn-sm btn-icon" data-new aria-label="New conversation" data-tip="New conversation" data-tip-pos="bottom">${UI.icon('plus')}</button></div><div data-threads></div></div><div class="chat-main" data-main></div></div>`;
    const tEl = el.querySelector('[data-threads]'), main = el.querySelector('[data-main]');
    const drawList = () => {
      const q = st.q.toLowerCase();
      const rows = list().filter((t) => !q || (t.title + ' ' + t.messages.map((m) => m.text).join(' ')).toLowerCase().includes(q));
      if (!st.active && rows[0] && window.innerWidth > 720) st.active = rows[0].id;
      tEl.innerHTML = rows.length ? rows.map((t) => {
        const last = t.messages[t.messages.length - 1];
        return `<button class="chat-thread ${t.id === st.active ? 'active' : ''}" data-t="${esc(t.id)}">${threadIcon(t)}<span class="grow" style="min-width:0"><span class="row between" style="gap:6px"><span class="fw-6 truncate" style="font-size:13px">${esc(t.title)}</span><span class="muted nowrap" style="font-size:11px">${last ? U.ago(last.ts) : ''}</span></span><span class="muted truncate" style="display:block;font-size:12px">${last ? esc((last.from === Auth.actorId() ? 'You: ' : AOS.Calc.person(last.from).name.split(' ')[0] + ': ') + last.text) : 'No messages yet'}</span></span></button>`;
      }).join('') : UI.empty({ icon: 'messages-square', title: q ? 'No matches' : 'No conversations', text: q ? 'Try another search.' : 'Start a conversation with the + button.' });
    };
    const drawMain = () => {
      const t = st.active && list().find((x) => x.id === st.active);
      if (!t) { main.innerHTML = UI.empty({ icon: 'message-square-dashed', title: 'Select a conversation', text: 'Pick a thread on the left or start a new one.' }); return; }
      const canType = t.kind === 'client' && !Auth.is('client');
      const tm = TYPE_META[t.type] || TYPE_META.project;
      main.innerHTML = `<div class="row between" style="padding:12px 16px;border-bottom:1px solid var(--border);gap:10px;flex-wrap:wrap">
          <div style="min-width:0"><div class="fw-6 truncate">${esc(t.title)}</div><div class="row wrap" style="gap:6px;margin-top:4px"><span class="chip">${UI.icon(tm[1])}${tm[0]}</span>${t.kind === 'internal' ? '<span class="badge tone-neutral no-dot" data-tip="Never visible to clients">' + UI.icon('lock') + 'Internal</span>' : '<span class="badge tone-success no-dot">' + UI.icon('users-round') + 'Shared with client</span>'}${t.clientId && !Auth.is('client') ? `<a class="chip" href="clients/${esc(t.clientId)}">${esc(AOS.Calc.clientName(t.clientId))}</a>` : ''}${t.projectId ? `<a class="chip" href="projects/${esc(t.projectId)}">${UI.icon('folder-kanban')}${esc(AOS.Calc.projectName(t.projectId))}</a>` : ''}</div></div>
          ${UI.avatarStack(t.participants, 'sm', 5)}</div>
        <div class="chat-msgs" data-msgs aria-live="polite">${t.messages.length ? t.messages.map((m) => msgHtml(m, t)).join('') : UI.empty({ icon: 'message-circle', title: 'Say hello 👋', text: 'Messages here are saved and shared with every participant.' })}</div>
        <form class="chat-compose" data-compose style="flex-wrap:wrap">
          ${canType ? `<select class="select input-sm" name="kind" aria-label="Message type" style="width:auto">${UI.options(MSG_KINDS.map(([v, l]) => ({ value: v, label: l })), 'text')}</select>` : ''}
          <div data-att class="row" style="gap:6px;width:100%;${st.att ? '' : 'display:none'}"></div>
          <textarea class="textarea grow" name="text" placeholder="Write a message… (Enter to send, Shift+Enter for a new line)" aria-label="Message" rows="1"></textarea>
          <label class="btn btn-icon" data-tip="Attach a file" aria-label="Attach a file" tabindex="0">${UI.icon('paperclip')}<input type="file" hidden data-file></label>
          <button class="btn btn-primary btn-icon" type="submit" aria-label="Send" data-tip="Send">${UI.icon('send-horizontal')}</button>
        </form>`;
      const box = main.querySelector('[data-msgs]'); box.scrollTop = box.scrollHeight;
      drawAtt();
    };
    const drawAtt = () => {
      const a = main.querySelector('[data-att]'); if (!a) return;
      a.style.display = st.att ? '' : 'none';
      a.innerHTML = st.att ? `<span class="chip">${UI.icon('paperclip')}${esc(st.att.name)} · ${U.fileSize(st.att.size)}${st.att.tooLarge ? ' (metadata only)' : ''}</span><button type="button" class="btn btn-ghost btn-xs" data-rmatt>Remove</button>` : '';
    };
    const send = (form) => {
      const t = S().get('threads', st.active);
      const text = form.text.value.trim();
      const kind = form.kind ? form.kind.value : 'text';
      if (!text && !st.att) { UI.toast('Type a message or attach a file first.', 'warning'); form.text.focus(); return; }
      if (kind === 'deliverable' && !st.att) { UI.toast('Attach the deliverable file before sending.', 'warning'); return; }
      const m = { id: U.uid('m'), from: Auth.actorId(), text: text || (st.att ? 'Shared a file' : ''), ts: new Date().toISOString(), kind };
      if (st.att) m.attachment = { name: st.att.name, size: st.att.size, mime: st.att.mime, dataUrl: st.att.dataUrl || null };
      if (kind === 'approval') m.approvalStatus = 'Pending';
      t.messages.push(m); t.updatedAt = m.ts;
      if (kind === 'update' && t.clientId) S().log({ type: 'project', text: `shared a project update with ${AOS.Calc.clientName(t.clientId)}: "${text.slice(0, 80)}"`, clientId: t.clientId, projectId: t.projectId || null, clientVisible: true, link: 'messages/' + t.id }, { noSave: true });
      if (kind === 'deliverable' && t.clientId) {
        S().insert('files', { name: m.attachment.name, size: m.attachment.size, mime: m.attachment.mime, dataUrl: m.attachment.dataUrl, clientId: t.clientId, projectId: t.projectId || null, uploadedBy: Auth.actorId(), ts: m.ts, clientVisible: true }, { noSave: true });
      }
      const who = Auth.user.name.split(' ')[0];
      S().notify(recipients(t), `${who} ${kind === 'approval' ? 'requested your approval' : kind === 'deliverable' ? 'shared a deliverable' : 'sent a message'} in "${t.title}"`, 'messages/' + t.id, kind === 'approval' ? 'check-circle-2' : 'message-square');
      st.att = null;
      drawMain(); drawList();
      main.querySelector('textarea').focus();
    };
    const decide = (msgId, decision) => {
      const t = S().get('threads', st.active);
      const m = t.messages.find((x) => x.id === msgId);
      m.approvalStatus = decision;
      if (m.postId) {
        const post = S().get('posts', m.postId);
        if (post) {
          post.approvals.client = { status: decision, ts: new Date().toISOString() };
          if (decision === 'Changes Requested') post.status = 'Changes Requested';
          else if (post.approvals.manager.status === 'Approved' && post.status === 'Awaiting Approval') {
            post.status = 'Scheduled';
            post.targets.forEach((x) => { if (x.status === 'Awaiting Approval') x.status = 'Scheduled'; });
          }
        }
      }
      const reply = { id: U.uid('m'), from: Auth.actorId(), text: decision === 'Approved' ? 'Approved ✅ — please go ahead.' : 'Requested changes — details to follow.', ts: new Date().toISOString(), kind: 'text' };
      t.messages.push(reply); t.updatedAt = reply.ts;
      S().log({ type: m.postId ? 'social' : 'project', text: `${decision === 'Approved' ? 'approved' : 'requested changes on'} ${m.postId ? 'a social post' : 'an approval request'} in "${t.title}"`, clientId: t.clientId, projectId: t.projectId || null, postId: m.postId || null, clientVisible: true, link: m.postId ? 'social/post/' + m.postId : 'messages/' + t.id }, { noSave: true });
      S().notify(recipients(t), `${Auth.user.name} ${decision === 'Approved' ? 'approved' : 'requested changes'} in "${t.title}"`, 'messages/' + t.id, decision === 'Approved' ? 'check' : 'pencil');
      UI.toast(decision === 'Approved' ? 'Approved. Your agency team has been notified.' : 'Change request sent to your agency team.');
      drawMain(); drawList();
    };

    el.querySelector('[data-q]').addEventListener('input', U.debounce((e) => { st.q = e.target.value; drawList(); }, 150));
    U.on(el, 'click', '[data-t]', (e, b) => { st.active = b.dataset.t; st.att = null; drawList(); drawMain(); if (opts.onOpen) opts.onOpen(st.active); if (window.innerWidth <= 720) main.scrollIntoView({ behavior: 'smooth' }); });
    U.on(el, 'click', '[data-new]', () => newThread({ kind: opts.kind, clientId: opts.clientId, projectId: opts.projectId }, (t) => { st.active = t.id; drawList(); drawMain(); if (opts.onOpen) opts.onOpen(t.id); }));
    U.on(el, 'submit', '[data-compose]', (e, f) => { e.preventDefault(); send(f); });
    U.on(el, 'keydown', '[data-compose] textarea', (e, ta) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(ta.form); } });
    U.on(el, 'keydown', 'label[data-tip]', (e, l) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); l.querySelector('input').click(); } });
    U.on(el, 'change', '[data-file]', async (e, inp) => { st.att = await UI.readFile(inp.files[0]); inp.value = ''; drawAtt(); });
    U.on(el, 'click', '[data-rmatt]', () => { st.att = null; drawAtt(); });
    U.on(el, 'click', '[data-appr]', (e, b) => decide(b.dataset.appr, b.dataset.v));
    U.on(el, 'click', '[data-dl]', (e, b) => {
      const t = S().get('threads', st.active); const m = t.messages.find((x) => x.id === b.dataset.dl);
      download(m.attachment);
    });
    drawList(); drawMain();
    return { refresh: () => { drawList(); drawMain(); } };
  }

  function download(f) {
    if (f && f.dataUrl) { const a = document.createElement('a'); a.href = f.dataUrl; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }
    else AOS.UI.toast('File contents aren\'t stored in this demo — only the file details are kept.', 'info');
  }

  /** New conversation modal. defaults: { kind, clientId, projectId } */
  function newThread(defaults = {}, onDone) {
    const UI = AOS.UI, Auth = AOS.Auth, Calc = AOS.Calc;
    const isClient = Auth.is('client');
    const canClient = Auth.is('admin', 'manager');
    let kind = isClient ? 'client' : (defaults.kind === 'client' && canClient ? 'client' : 'internal');
    UI.modal({
      title: isClient ? 'Ask your agency a question' : 'Start a conversation', size: 'md',
      desc: isClient ? 'Your account manager will be notified right away.' : 'Internal conversations are never visible to clients.',
      body: `<form id="ntF" class="form-grid" novalidate>
        ${!isClient ? UI.field('Visibility', `<div class="seg" role="radiogroup"><button type="button" data-k="internal" class="${kind === 'internal' ? 'active' : ''}">${UI.icon('lock')}Internal</button>${canClient ? `<button type="button" data-k="client" class="${kind === 'client' ? 'active' : ''}">${UI.icon('users-round')}With client</button>` : ''}</div>`, { span: true }) : ''}
        ${!isClient ? UI.field('Type', '<select class="select" name="type"></select>') : ''}
        ${UI.field(isClient ? 'Subject' : 'Title', `<input class="input" name="title" ${isClient ? 'required' : ''} placeholder="${isClient ? 'e.g. Question about this month\'s report' : 'e.g. Festive campaign — design review'}">`, { required: isClient, help: isClient ? '' : 'Optional for direct messages.', span: isClient })}
        ${!isClient ? UI.field('Client', '<div data-p="client"></div>', { help: 'Required for client conversations.' }) : ''}
        ${UI.field('Project (optional)', '<select class="select" name="projectId"></select>', { span: isClient })}
        ${!isClient ? UI.field('Participants', '<div data-p="people"></div>', { span: true, help: 'You are added automatically.' }) : ''}
        ${UI.field(isClient ? 'Your message' : 'First message', '<textarea class="textarea" name="text" required placeholder="Write your message…"></textarea>', { required: true, span: true })}
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('send-horizontal')}Start conversation</button>`,
      onOpen(root, close) {
        const f = root.querySelector('#ntF');
        let clientP = null, peopleP = null;
        const projOpts = () => {
          const cid = isClient ? Auth.clientId : clientP && clientP.get();
          const ps = AOS.Scope.projects().filter((p) => !cid || p.clientId === cid);
          f.projectId.innerHTML = UI.options(ps.map((p) => ({ value: p.id, label: p.name })), defaults.projectId, 'No specific project');
        };
        const typeOpts = () => { if (f.type) f.type.innerHTML = UI.options(kind === 'internal' ? [{ value: 'project', label: 'Project discussion' }, { value: 'direct', label: 'Direct message' }, { value: 'note', label: 'Internal note' }] : [{ value: 'query', label: 'Client query' }, { value: 'project', label: 'Project updates' }, { value: 'approval', label: 'Approval request' }], kind === 'internal' ? (defaults.projectId ? 'project' : 'direct') : 'project'); };
        if (!isClient) {
          clientP = UI.picker(f.querySelector('[data-p=client]'), { name: 'clientId', options: UI.clientOptions(), value: defaults.clientId || '', placeholder: 'Search clients…', onChange: projOpts });
          peopleP = UI.picker(f.querySelector('[data-p=people]'), { name: 'people', multiple: true, options: UI.empOptions(AOS.Calc.staff().filter((e) => e.id !== Auth.empId)), value: [], placeholder: 'Add teammates…' });
          U.on(f, 'click', '[data-k]', (e, b) => { kind = b.dataset.k; f.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('active', x === b)); typeOpts(); });
        }
        typeOpts(); projOpts();
        const ok = () => {
          if (!UI.validate(f)) return;
          const d = UI.formValues(f);
          const clientId = isClient ? Auth.clientId : d.clientId || null;
          if (kind === 'client' && !clientId) { UI.toast('Choose the client for this conversation.', 'error'); return; }
          let participants = [Auth.actorId()];
          if (isClient) {
            const c = Calc.client(clientId);
            participants.push(c.accountManagerId);
            const p = d.projectId && Calc.project(d.projectId); if (p) participants.push(p.managerId);
          } else {
            participants = participants.concat(d.people ? d.people.split(',') : []);
            if (kind === 'client') participants.push('client:' + clientId);
          }
          participants = U.uniq(participants.filter(Boolean));
          if (participants.length < 2) { UI.toast('Add at least one participant.', 'error'); return; }
          const type = isClient ? 'query' : d.type;
          const title = d.title || (type === 'direct' ? participants.filter((x) => !x.startsWith('client:')).map((x) => Calc.person(x).name).join(' ↔ ') : (d.projectId ? Calc.projectName(d.projectId) : 'Conversation'));
          const now = new Date().toISOString();
          const t = S().insert('threads', { kind, type, title, clientId, projectId: d.projectId || null, participants, messages: [{ id: U.uid('m'), from: Auth.actorId(), text: d.text, ts: now, kind: 'text' }], updatedAt: now }, { noSave: true });
          S().notify(recipients(t), `${Auth.user.name} started a conversation: "${title}"`, 'messages/' + t.id, 'message-square');
          close(); UI.toast('Conversation started.');
          if (onDone) onDone(t);
        };
        root.querySelector('[data-ok]').onclick = ok;
      },
    });
  }

  /** Recent task comments (internal, read-only digest). */
  function taskComments(el) {
    const UI = AOS.UI;
    const rows = AOS.Scope.tasks().flatMap((t) => (t.comments || []).map((c) => ({ c, t }))).sort((a, b) => new Date(b.c.ts) - new Date(a.c.ts)).slice(0, 30);
    el.innerHTML = `<div class="card"><div class="card-h"><h3>${UI.icon('message-square-text')}Recent task comments</h3><span class="sub">Reply from the task page</span></div><div class="card-b">
      ${rows.length ? `<div class="list">${rows.map(({ c, t }) => `<a class="list-item" href="tasks/${esc(t.id)}" style="text-decoration:none;align-items:flex-start">${UI.avatarOf(c.by, 'sm')}<div class="grow"><div style="font-size:13px"><b>${esc(AOS.Calc.person(c.by).name)}</b> <span class="muted">on</span> <span class="fw-6">${esc(t.title)}</span></div><div class="text-2" style="font-size:13px;margin-top:2px">${esc(c.text)}</div><div class="muted" style="font-size:11.5px;margin-top:2px">${esc(AOS.Calc.projectName(t.projectId))} · ${U.ago(c.ts)}</div></div>${UI.icon('chevron-right', 'ico-sm')}</a>`).join('')}</div>`
        : UI.empty({ icon: 'message-square-text', title: 'No task comments yet', text: 'Comments added on tasks appear here.' })}</div></div>`;
  }

  /* ------------------------------------------------------------------ files */
  function renderFiles(el, opts = {}) {
    const UI = AOS.UI, Auth = AOS.Auth, Calc = AOS.Calc;
    const isClient = Auth.is('client');
    const rows = () => AOS.Scope.files().filter((f) => (!opts.clientId || f.clientId === opts.clientId) && (!opts.projectId || f.projectId === opts.projectId)).sort((a, b) => new Date(b.ts) - new Date(a.ts));
    const canDelete = (f) => Auth.is('admin') || f.uploadedBy === Auth.actorId();
    const projOptions = AOS.Scope.projects().filter((p) => !opts.clientId || p.clientId === opts.clientId).map((p) => ({ value: p.id, label: p.name }));
    el.innerHTML = '<div class="card card-flush" data-ft></div>';
    const t = UI.table(el.querySelector('[data-ft]'), {
      rows: rows(), pageSize: 10,
      columns: [
        { key: 'name', label: 'File', sortable: true, render: (f) => { const [ic, tone] = UI.fileIcon(f.mime); return `<div class="row" style="gap:10px;min-width:0"><span class="file-ic tone-${tone}">${f.dataUrl && (f.mime || '').startsWith('image/') ? `<img src="${esc(f.dataUrl)}" alt="" style="width:38px;height:38px;border-radius:10px;object-fit:cover">` : UI.icon(ic)}</span><div style="min-width:0"><div class="fw-6 truncate" style="max-width:320px">${esc(f.name)}</div><div class="muted" style="font-size:12px">${U.fileSize(f.size || 0)}</div></div></div>`; } },
        !opts.clientId && !isClient ? { key: 'clientId', label: 'Client', sortable: true, hideSm: true, sortValue: (f) => Calc.clientName(f.clientId), render: (f) => esc(Calc.clientName(f.clientId)) } : null,
        !opts.projectId ? { key: 'projectId', label: 'Project', hideSm: true, render: (f) => f.projectId ? `<a href="projects/${esc(f.projectId)}">${esc(Calc.projectName(f.projectId))}</a>` : '<span class="muted">General</span>' } : null,
        { key: 'uploadedBy', label: 'Shared by', hideSm: true, render: (f) => UI.person(f.uploadedBy, false, 'xs') },
        { key: 'ts', label: 'Date', sortable: true, sortValue: (f) => new Date(f.ts).getTime(), render: (f) => `<span class="nowrap">${U.date(f.ts)}</span>` },
        !isClient ? { key: 'clientVisible', label: 'Visibility', render: (f) => f.clientVisible ? '<span class="badge tone-success no-dot">Client can see</span>' : '<span class="badge tone-neutral no-dot">' + UI.icon('lock') + 'Internal</span>' } : null,
        { key: 'act', label: '', cls: 'num', render: (f) => `<div class="btn-group" style="justify-content:flex-end;flex-wrap:nowrap"><button class="btn btn-ghost btn-xs" data-fdl="${esc(f.id)}" aria-label="Download ${esc(f.name)}" data-tip="Download">${UI.icon('download')}</button>${!isClient && Auth.is('admin', 'manager') ? `<button class="btn btn-ghost btn-xs" data-fvis="${esc(f.id)}" data-tip="${f.clientVisible ? 'Hide from client' : 'Share with client'}" aria-label="Toggle client visibility">${UI.icon(f.clientVisible ? 'eye-off' : 'eye')}</button>` : ''}${canDelete(f) ? `<button class="btn btn-ghost btn-xs" data-fdel="${esc(f.id)}" aria-label="Delete ${esc(f.name)}" data-tip="Delete">${UI.icon('trash-2')}</button>` : ''}</div>` },
      ].filter(Boolean),
      search: (f) => f.name + ' ' + Calc.projectName(f.projectId) + ' ' + Calc.clientName(f.clientId),
      searchPlaceholder: 'Search files…',
      filters: !opts.projectId && projOptions.length ? [{ key: 'projectId', label: 'Projects', options: projOptions }] : [],
      toolbar: Auth.can('file.upload') ? `<button class="btn btn-primary btn-sm" data-fup>${UI.icon('upload')}Upload files</button>` : '',
      empty: { icon: 'folder-open', title: 'No files yet', text: isClient ? 'Deliverables shared by your agency will appear here. You can upload files for the team too.' : 'Upload briefs, creatives and deliverables.' },
    });
    const refresh = () => t.refresh(rows());
    U.on(el, 'click', '[data-fdl]', (e, b) => download(S().get('files', b.dataset.fdl)));
    U.on(el, 'click', '[data-fvis]', (e, b) => {
      const f = S().update('files', b.dataset.fvis, (x) => { x.clientVisible = !x.clientVisible; });
      if (f.clientVisible) { S().log({ type: 'project', text: `shared file "${f.name}" with the client`, clientId: f.clientId, projectId: f.projectId, clientVisible: true, link: 'files' }); S().notify(S().userIdsForClient(f.clientId), `New file shared: ${f.name}`, 'files', 'folder-open'); }
      UI.toast(f.clientVisible ? 'File shared with the client.' : 'File is now internal only.'); refresh();
    });
    U.on(el, 'click', '[data-fdel]', async (e, b) => {
      const f = S().get('files', b.dataset.fdel);
      if (!(await UI.confirm({ title: 'Delete file?', message: `<b>${esc(f.name)}</b> will be permanently removed for everyone.`, confirm: 'Delete file' }))) return;
      S().remove('files', f.id); UI.toast('File deleted.'); refresh();
    });
    U.on(el, 'click', '[data-fup]', () => {
      UI.modal({
        title: 'Upload files', desc: isClient ? 'Share files with your agency team.' : 'Images are compressed; large files keep their details only (demo storage limit).',
        body: `<form id="upF" class="form-grid" novalidate>
          <label class="dropzone span-2" data-dz>${UI.icon('upload-cloud', 'ico-lg')}<div style="margin-top:6px"><b>Click to choose files</b> or drag them here</div><div class="help" data-names>No files selected</div><input type="file" name="files" multiple></label>
          ${!isClient && !opts.clientId ? UI.field('Client', '<div data-p="client" data-required="Choose a client."></div>', { required: true }) : ''}
          ${UI.field('Project', `<select class="select" name="projectId">${UI.options(projOptions, opts.projectId, 'General (no project)')}</select>`, { span: isClient || !!opts.clientId })}
          ${!isClient ? `<label class="switch span-2"><input type="checkbox" name="clientVisible"> Share with the client (shows in their portal)</label>` : ''}
        </form>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${UI.icon('upload')}Upload</button>`,
        onOpen(root, close) {
          const f = root.querySelector('#upF'), dz = f.querySelector('[data-dz]'), inp = f.files;
          let files = [];
          const setFiles = (list) => { files = [...list]; f.querySelector('[data-names]').textContent = files.length ? files.map((x) => x.name).join(', ') : 'No files selected'; };
          inp.addEventListener('change', () => setFiles(inp.files));
          ['dragover', 'dragenter'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
          ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove('over')));
          dz.addEventListener('drop', (e) => { e.preventDefault(); setFiles(e.dataTransfer.files); });
          const cp = f.querySelector('[data-p=client]');
          if (cp) UI.picker(cp, { name: 'clientId', options: UI.clientOptions(), placeholder: 'Search clients…', onChange: (cid) => { f.projectId.innerHTML = UI.options(AOS.Scope.projects().filter((p) => p.clientId === cid).map((p) => ({ value: p.id, label: p.name })), '', 'General (no project)'); } });
          root.querySelector('[data-ok]').onclick = async () => {
            if (!files.length) { UI.toast('Choose at least one file to upload.', 'warning'); return; }
            if (!UI.validate(f)) return;
            const d = UI.formValues(f);
            const clientId = isClient ? Auth.clientId : opts.clientId || d.clientId;
            const vis = isClient ? true : !!d.clientVisible;
            const btn = root.querySelector('[data-ok]'); btn.classList.add('loading');
            for (const file of files) {
              const r = await UI.readFile(file);
              S().insert('files', { name: r.name, size: r.size, mime: r.mime, dataUrl: r.dataUrl || null, clientId, projectId: d.projectId || null, uploadedBy: Auth.actorId(), ts: new Date().toISOString(), clientVisible: vis }, { noSave: true });
            }
            const label = files.length === 1 ? `"${files[0].name}"` : `${files.length} files`;
            if (vis) S().log({ type: 'project', text: `shared ${label}${isClient ? ' with the agency' : ''}`, clientId, projectId: d.projectId || null, clientVisible: true, link: 'files' }, { noSave: true });
            if (isClient) { const c = Calc.client(clientId); S().notify(S().userIdForEmployee(c.accountManagerId), `${Calc.clientName(clientId)} uploaded ${label}`, 'clients/' + clientId, 'upload'); }
            else if (vis) S().notify(S().userIdsForClient(clientId), `New file${files.length > 1 ? 's' : ''} shared: ${label}`, 'files', 'folder-open');
            S().save();
            close(); UI.toast(`Uploaded ${label}.`); refresh();
          };
        },
      });
    });
    return { refresh };
  }

  /* ------------------------------------------------------------------ routes */
  function messagesPage(el, params) {
    const UI = AOS.UI, Auth = AOS.Auth;
    const isClient = Auth.is('client');
    const active = params.id ? AOS.Scope.threads().find((t) => t.id === params.id) : null;
    if (params.id && !active) { el.innerHTML = UI.empty({ icon: 'lock', title: 'Conversation not available', text: 'It doesn\'t exist or you\'re not a participant.', action: '<a class="btn btn-primary" href="messages">Back to messages</a>' }); return; }
    const onOpen = (id) => AOS.Router.setUrl('messages/' + id, true);
    if (isClient) {
      const c = AOS.Calc.client(Auth.clientId), am = c && AOS.Calc.emp(c.accountManagerId);
      el.innerHTML = UI.pageHeader({ title: 'Messages', desc: 'Talk to your agency team — ask questions, review updates and approve work.' })
        + (am ? `<div class="card card-pad row wrap" style="gap:14px;margin-bottom:16px">${UI.avatar(am, 'lg')}<div class="grow"><div class="muted" style="font-size:12px;font-weight:600">YOUR ACCOUNT MANAGER</div><div class="fw-7">${esc(am.name)}</div><div class="text-2" style="font-size:13px">${esc(am.designation)}</div></div><a class="btn" href="mailto:${esc(am.email)}">${UI.icon('mail')}${esc(am.email)}</a><a class="btn" href="tel:${esc(am.phone.replace(/\s/g, ''))}">${UI.icon('phone')}${esc(am.phone)}</a></div>` : '')
        + '<div data-chat></div>';
      chat(el.querySelector('[data-chat]'), { kind: 'client', activeId: active && active.id, onOpen });
      return;
    }
    el.innerHTML = UI.pageHeader({ title: 'Communication', desc: 'Internal conversations stay inside the agency. Client conversations are shared with the client in their portal.' }) + '<div data-tabs></div>';
    const internal = AOS.Scope.threads('internal'), client = AOS.Scope.threads('client');
    UI.tabs(el.querySelector('[data-tabs]'), {
      key: 'tab', active: active ? active.kind : 'internal',
      tabs: [
        { id: 'internal', label: 'Internal', icon: 'lock', count: internal.length, render: (p) => chat(p, { kind: 'internal', activeId: active && active.kind === 'internal' ? active.id : null, onOpen }) },
        { id: 'client', label: 'Client communication', icon: 'users-round', count: client.length, render: (p) => chat(p, { kind: 'client', activeId: active && active.kind === 'client' ? active.id : null, onOpen }) },
        { id: 'comments', label: 'Task comments', icon: 'message-square-text', render: taskComments },
      ],
    });
  }

  AOS.Router.register('messages', { title: 'Communication', roles: ['admin', 'manager', 'employee', 'client'], render: (el, p) => messagesPage(el, p) });
  AOS.Router.register('messages/:id', { title: 'Conversation', roles: ['admin', 'manager', 'employee', 'client'], render: (el, p) => messagesPage(el, p) });
  AOS.Router.register('files', {
    title: 'Files & Deliverables', roles: ['admin', 'manager', 'employee', 'client'],
    render(el) {
      const UI = AOS.UI;
      el.innerHTML = UI.pageHeader({ title: 'Files & Deliverables', desc: AOS.Auth.is('client') ? 'Everything your agency has shared with you, plus files you\'ve sent them.' : 'Briefs, creatives and deliverables across your clients. Toggle the eye icon to share a file with the client.' }) + '<div data-files></div>';
      renderFiles(el.querySelector('[data-files]'));
    },
  });

  AOS.Comm = {
    renderThreads(el, opts = {}) { return chat(el, Object.assign({ height: '560px' }, opts)); },
    renderFiles,
    newThread,
  };
})(window.AOS);
