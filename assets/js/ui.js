/* Maxagency OS — UI component kit (HTML-string builders + imperative widgets).
 * Conventions:
 *  - Builders return HTML strings. Always escape user data with U.esc().
 *  - Icons: UI.icon('name') → <i data-lucide>. A MutationObserver converts them automatically.
 *  - Widgets (modal, table, tabs, picker, chart) are imperative and return handles.
 */
(function (AOS) {
  'use strict';
  const U = AOS.U;
  const esc = U.esc;

  /* ---------- status → tone map (used by UI.badge) ---------- */
  const TONES = {
    success: ['Active', 'Approved', 'Published', 'Completed', 'Verified', 'Converted', 'Connected', 'Paid', 'Fixed', 'Closed', 'Genuine', 'Done', 'Released', 'Signed'],
    info: ['In Progress', 'Scheduled', 'Qualified', 'Assigned', 'Planning', 'Trial', 'Onboarding', 'Upgrade', 'New', 'Planned', 'Requested'],
    warning: ['Pending', 'Under Review', 'Submitted', 'Awaiting Approval', 'Verification Pending', 'On Hold', 'Rework', 'Changes Requested', 'Invited', 'Partially Published', 'Renewal', 'Medium', 'On Leave', 'Sent', 'Important'],
    danger: ['Failed', 'Rejected', 'Cancelled', 'Expired', 'Overdue', 'Spam', 'Suspended', 'Open', 'Critical', 'Urgent', 'Token expired', 'Disabled', 'Disconnected', 'High', 'Declined', 'Must have'],
    neutral: ['Draft', 'Created', 'Inactive', 'Archived', 'Low', 'Not required', 'Paused', 'Nice to have'],
  };
  const toneOf = (s) => { for (const [t, list] of Object.entries(TONES)) if (list.includes(s)) return t; return 'neutral'; };

  const AVATAR_COLORS = ['#0f6b4f', '#0ea5a3', '#e8489a', '#f59e0b', '#2e7cf6', '#12a370', '#8b5cf6', '#ef4444', '#0891b2', '#d946ef'];

  /* simple platform glyphs (brand icons aren't reliable in icon sets) */
  const PF_SVG = {
    facebook: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v8h4v-8h3l.5-4h-3.5V8.8c0-.5.3-.8.5-.8Z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 7.5v9l8-4.5-8-4.5Z"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 9h3v11H5zM6.5 3.8a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6ZM10 9h2.9v1.5c.5-.9 1.7-1.8 3.4-1.8 3.2 0 3.7 2 3.7 4.7V20h-3v-5.8c0-1.4 0-3-1.9-3s-2.1 1.4-2.1 2.9V20h-3Z"/></svg>',
  };

  const charts = new Set();

  const UI = {
    TONES, toneOf,

    icon(name, cls = '') { return `<i data-lucide="${name}" class="${cls}"></i>`; },

    /** Convert any pending <i data-lucide> in the document. Called automatically by an observer. */
    refreshIcons() { if (window.lucide) window.lucide.createIcons({ attrs: {} }); },

    badge(text, tone, opts = {}) {
      if (!text) return '';
      const t = tone || toneOf(text);
      return `<span class="badge tone-${t} ${opts.noDot ? 'no-dot' : ''}">${opts.icon ? UI.icon(opts.icon) : ''}${esc(text)}</span>`;
    },
    chip(text, icon) { return `<span class="chip">${icon ? UI.icon(icon) : ''}${esc(text)}</span>`; },
    demoTag(text = 'Demo data') { return `<span class="demo-tag" data-tip="Illustrative sample values — not from a live platform API">${UI.icon('flask-conical')}${esc(text)}</span>`; },
    simTag(text = 'Simulated') { return `<span class="demo-tag" data-tip="This integration is simulated in the demo — no real API call is made">${UI.icon('plug-zap')}${esc(text)}</span>`; },
    tip(text) { return `<span class="tip-ico" tabindex="0" data-tip="${esc(text)}">${UI.icon('info')}</span>`; },

    avatar(p, size = 'sm', opts = {}) {
      if (typeof p === 'string') p = { name: p };
      p = p || { name: '?' };
      const bg = AVATAR_COLORS[U.hash(p.name || '') % AVATAR_COLORS.length];
      const inner = p.photo || p.logo ? `<img src="${esc(p.photo || p.logo)}" alt="">` : esc(U.initials(p.name));
      return `<span class="avatar avatar-${size} ${opts.square ? 'sq' : ''}" style="background:${bg}" title="${esc(p.name)}">${inner}</span>`;
    },
    /** avatar for an employee id / 'client:x' / user id */
    avatarOf(id, size = 'sm') { return UI.avatar(AOS.Calc.person(id), size); },
    avatarStack(ids, size = 'xs', max = 4) {
      const list = (ids || []).slice(0, max).map((id) => UI.avatarOf(id, size)).join('');
      const more = (ids || []).length > max ? `<span class="avatar avatar-${size}" style="background:var(--surface-3);color:var(--text-2)">+${ids.length - max}</span>` : '';
      return `<span class="avatar-stack">${list}${more}</span>`;
    },
    person(id, sub, size = 'sm') {
      const p = AOS.Calc.person(id);
      return `<div class="person">${UI.avatar(p, size)}<div class="grow" style="min-width:0"><div class="nm truncate">${esc(p.name)}</div>${sub !== false ? `<div class="sb truncate">${esc(sub || p.title || '')}</div>` : ''}</div></div>`;
    },

    platform(pf, size = '') { return `<span class="pf pf-${pf} ${size}" title="${esc((AOS.C.PLATFORMS[pf] || {}).name || pf)}">${PF_SVG[pf] || ''}</span>`; },

    progress(pct, opts = {}) {
      const p = U.clamp(Math.round(pct || 0), 0, 100);
      const tone = opts.tone || (p >= 100 ? 'success' : '');
      const bar = `<div class="progress ${tone}" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><span style="width:${p}%"></span></div>`;
      return opts.label === false ? bar : `<div class="progress-row">${bar}<span style="min-width:34px;text-align:right">${p}%</span></div>`;
    },

    /** Page header. The top page-strip already shows the section name, so list pages render only their actions.
     *  Record pages (crumbs given) push their own title + crumbs into the strip and keep desc as a meta line. */
    pageHeader({ title, desc = '', actions = '', crumbs = null }) {
      if (crumbs && AOS.App) AOS.App.setStrip(title, crumbs);
      const meta = crumbs && desc ? `<p class="desc">${desc}</p>` : '';
      if (!meta && !actions) return '';
      return `<div class="page-h"><div style="min-width:0">${meta}</div>${actions ? `<div class="btn-group">${actions}</div>` : ''}</div>`;
    },

    /** Dashboard welcome banner (dark green hero). stats: [{ label, value, dot? }] */
    welcome({ title, desc = '', actions = '', stats = [], tag = 'Live workspace', date = '' }) {
      return `<section class="welcome anim-in"><div class="welcome-top"><div style="min-width:0">
          <div class="welcome-tags"><span class="wtag">${UI.icon('sparkles', 'ico-xs')}${esc(tag)}</span><span class="wtag live">Live</span></div>
          <h1>${title}</h1>${desc ? `<p>${desc}</p>` : ''}</div>
          <div class="welcome-side">${actions ? `<div class="btn-group">${actions}</div>` : ''}${date ? `<div class="welcome-date">${esc(date)}</div>` : ''}</div></div>
        ${stats.length ? `<div class="welcome-stats">${stats.map((x) => `<div><span>${esc(x.label)}</span><b>${x.dot ? '<i class="dot"></i>' : ''}${x.value}</b></div>`).join('')}</div>` : ''}</section>`;
    },

    /** Stat tile. tone: primary|success|warning|danger|info|purple|pink|neutral */
    stat({ label, value, icon = 'activity', tone = 'primary', foot = '', delta = null, href = null, tip = null }) {
      const d = delta === null || delta === undefined ? '' : `<span class="delta ${delta >= 0 ? 'up' : 'down'}">${UI.icon(delta >= 0 ? 'arrow-up-right' : 'arrow-down-right', 'ico-xs')}${Math.abs(delta)}%</span>`;
      const inner = `<div class="card stat ${href ? 'hover' : ''}"><div class="top"><span class="ic tone-${tone}">${UI.icon(icon)}</span>${d}</div><div><span class="lbl">${esc(label)}${tip ? UI.tip(tip) : ''}</span><div class="val">${value}</div></div>${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;
      return href ? `<a class="stat-link" href="${esc(href)}">${inner}</a>` : inner;
    },

    empty({ icon = 'inbox', title = 'Nothing here yet', text = '', action = '' } = {}) {
      return `<div class="empty"><div class="ic">${UI.icon(icon)}</div><h4>${esc(title)}</h4>${text ? `<p>${text}</p>` : ''}${action ? `<div style="margin-top:8px">${action}</div>` : ''}</div>`;
    },

    callout(text, tone = 'info', icon) {
      const ic = icon || { info: 'info', warning: 'alert-triangle', success: 'check-circle-2', danger: 'octagon-alert' }[tone];
      return `<div class="callout ${tone}">${UI.icon(ic)}<div>${text}</div></div>`;
    },

    skeleton() {
      const blk = (h, w = '100%') => `<div class="skel" style="height:${h}px;width:${w}"></div>`;
      return `<div class="page"><div style="margin-bottom:22px">${blk(26, '240px')}<div style="height:8px"></div>${blk(14, '380px')}</div>
        <div class="stats" style="margin-bottom:16px">${Array(4).fill(`<div class="card stat">${blk(14, '60%')}${blk(26, '40%')}</div>`).join('')}</div>
        <div class="grid grid-12"><div class="card card-pad col-8">${blk(220)}</div><div class="card card-pad col-4">${blk(220)}</div></div></div>`;
    },

    /** Task warning flag badges */
    flags(task) {
      return AOS.Calc.taskFlags(task).map((f) => { const m = AOS.Calc.FLAG_META[f]; return `<span class="badge tone-${m.tone} no-dot">${UI.icon(m.icon)}${m.label}</span>`; }).join(' ');
    },

    /* ================= toast ================= */
    toast(msg, type = 'success', ms = 3600) {
      let host = document.getElementById('toasts');
      if (!host) { host = document.createElement('div'); host.id = 'toasts'; host.className = 'toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
      const ic = { success: ['check', 'success'], error: ['x', 'danger'], info: ['info', 'info'], warning: ['alert-triangle', 'warning'] }[type] || ['info', 'info'];
      const el = document.createElement('div');
      el.className = 'toast';
      el.innerHTML = `<span class="ic tone-${ic[1]}">${UI.icon(ic[0])}</span><div class="msg">${msg}</div><button class="close" aria-label="Dismiss">${UI.icon('x', 'ico-sm')}</button>`;
      host.appendChild(el);
      const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 250); };
      el.querySelector('.close').onclick = kill;
      setTimeout(kill, ms);
    },

    /* ================= modal ================= */
    /**
     * UI.modal({ title, desc, body, size:'sm'|'md'|'lg'|'xl', footer, onOpen(root, close), onClose, dismissible })
     * footer: HTML string; buttons with data-close close the modal.
     * returns { el, close }
     */
    modal({ title = '', desc = '', body = '', size = 'md', footer = null, onOpen, onClose, dismissible = true, cls = '' }) {
      const prevFocus = document.activeElement;
      const bd = document.createElement('div');
      bd.className = 'modal-backdrop';
      bd.innerHTML = `<div class="modal ${size} ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        ${title ? `<div class="modal-h"><div class="grow"><h3>${esc(title)}</h3>${desc ? `<div class="desc">${desc}</div>` : ''}</div><button class="btn btn-ghost btn-icon btn-sm x" data-close aria-label="Close">${UI.icon('x')}</button></div>` : ''}
        <div class="modal-b">${body}</div>
        ${footer !== null && footer !== '' ? `<div class="modal-f">${footer}</div>` : ''}</div>`;
      document.body.appendChild(bd);
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(() => bd.classList.add('open'));
      let closed = false;
      const close = () => {
        if (closed) return; closed = true;
        bd.classList.remove('open');
        document.removeEventListener('keydown', onKey);
        setTimeout(() => { bd.remove(); if (!document.querySelector('.modal-backdrop')) document.body.style.overflow = ''; }, 200);
        if (prevFocus && prevFocus.focus) prevFocus.focus();
        if (onClose) onClose();
      };
      const onKey = (e) => {
        if (e.key === 'Escape' && dismissible && bd === [...document.querySelectorAll('.modal-backdrop')].pop() && !document.querySelector('.popover')) close();
        if (e.key === 'Tab') { // focus trap
          const f = [...bd.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
          if (!f.length) return;
          if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        }
      };
      document.addEventListener('keydown', onKey);
      bd.addEventListener('mousedown', (e) => { if (e.target === bd && dismissible) close(); });
      U.on(bd, 'click', '[data-close]', () => close());
      const root = bd.querySelector('.modal');
      if (onOpen) onOpen(root, close);
      setTimeout(() => { const f = root.querySelector('[autofocus], .modal-b input:not([type=hidden]):not([type=file]), .modal-b select, .modal-b textarea'); (f || root.querySelector('.x') || root).focus && (f || root.querySelector('.x') || root).focus(); }, 60);
      return { el: root, close };
    },

    confirm({ title = 'Are you sure?', message = '', confirm = 'Confirm', tone = 'danger', icon } = {}) {
      return new Promise((resolve) => {
        let done = false;
        const m = UI.modal({
          title, size: 'sm',
          body: `<div class="row" style="align-items:flex-start;gap:14px"><span class="stat"><span class="ic tone-${tone === 'danger' ? 'danger' : 'primary'}" style="width:40px;height:40px;border-radius:12px;display:grid;place-items:center">${UI.icon(icon || (tone === 'danger' ? 'alert-triangle' : 'help-circle'))}</span></span><p class="text-2" style="padding-top:8px">${message}</p></div>`,
          footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-${tone === 'danger' ? 'danger' : 'primary'}" data-ok>${esc(confirm)}</button>`,
          onOpen: (root, close) => { root.querySelector('[data-ok]').onclick = () => { done = true; resolve(true); close(); }; setTimeout(() => root.querySelector('[data-ok]').focus(), 80); },
          onClose: () => { if (!done) resolve(false); },
        });
        return m;
      });
    },

    /** Simple single-field prompt → Promise<string|null> */
    prompt({ title, label = '', placeholder = '', value = '', required = true, multiline = false, confirm = 'Save', help = '' }) {
      return new Promise((resolve) => {
        let done = false;
        const input = multiline ? `<textarea class="textarea" name="v" placeholder="${esc(placeholder)}" ${required ? 'required' : ''}>${esc(value)}</textarea>` : `<input class="input" name="v" value="${esc(value)}" placeholder="${esc(placeholder)}" ${required ? 'required' : ''}>`;
        UI.modal({
          title, size: 'sm',
          body: `<form class="field" id="pf">${label ? `<label class="label">${esc(label)}</label>` : ''}${input}${help ? `<span class="help">${help}</span>` : ''}</form>`,
          footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-ok>${esc(confirm)}</button>`,
          onOpen: (root, close) => {
            const f = root.querySelector('#pf');
            const ok = () => { if (!f.reportValidity()) return; done = true; resolve(f.v.value.trim()); close(); };
            root.querySelector('[data-ok]').onclick = ok;
            f.onsubmit = (e) => { e.preventDefault(); ok(); };
          },
          onClose: () => { if (!done) resolve(null); },
        });
      });
    },

    /* ================= popover menus ================= */
    /** Position a popover element under an anchor. */
    placePopover(pop, anchor, align = 'left') {
      const r = anchor.getBoundingClientRect();
      pop.style.minWidth = Math.max(180, align === 'match' ? r.width : 0) + 'px';
      document.body.appendChild(pop);
      const pw = pop.offsetWidth, ph = pop.offsetHeight;
      let left = align === 'right' ? r.right - pw : r.left;
      left = U.clamp(left, 8, window.innerWidth - pw - 8);
      let top = r.bottom + 6;
      if (top + ph > window.innerHeight - 8 && r.top - ph - 6 > 8) top = r.top - ph - 6;
      pop.style.left = left + 'px'; pop.style.top = top + 'px';
    },
    closePopovers() { document.querySelectorAll('.popover').forEach((p) => p._close ? p._close() : p.remove()); },
    /**
     * Action menu: UI.menu(anchorEl, [{label, icon, onClick, danger, href, sep, header}], {align})
     */
    menu(anchor, items, opts = {}) {
      UI.closePopovers();
      const pop = document.createElement('div');
      pop.className = 'popover'; pop.setAttribute('role', 'menu');
      pop.innerHTML = items.filter(Boolean).map((it, i) => it.sep ? '<div class="menu-sep"></div>' : it.header ? `<div class="menu-label">${esc(it.header)}</div>` :
        (it.href ? `<a class="menu-item ${it.danger ? 'danger' : ''}" role="menuitem" href="${esc(it.href)}" data-i="${i}">${it.icon ? UI.icon(it.icon) : ''}${esc(it.label)}</a>`
          : `<button class="menu-item ${it.danger ? 'danger' : ''}" role="menuitem" data-i="${i}">${it.icon ? UI.icon(it.icon) : ''}${esc(it.label)}</button>`)).join('');
      UI.placePopover(pop, anchor, opts.align || 'right');
      const close = () => { pop.remove(); document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', key); };
      pop._close = close;
      const outside = (e) => { if (!pop.contains(e.target) && !anchor.contains(e.target)) close(); };
      const key = (e) => {
        const btns = [...pop.querySelectorAll('.menu-item')]; const i = btns.indexOf(document.activeElement);
        if (e.key === 'Escape') { close(); anchor.focus(); }
        if (e.key === 'ArrowDown') { e.preventDefault(); (btns[i + 1] || btns[0]).focus(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); (btns[i - 1] || btns[btns.length - 1]).focus(); }
      };
      setTimeout(() => { document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', key); const f = pop.querySelector('.menu-item'); if (f) f.focus(); });
      U.on(pop, 'click', '[data-i]', (e, el) => { const it = items.filter(Boolean)[+el.dataset.i]; close(); if (it.onClick) { e.preventDefault(); it.onClick(); } });
      return { el: pop, close };
    },

    /* ================= searchable picker ================= */
    /**
     * UI.picker(hostEl, { name, options:[{value,label,sub,avatar(id)|icon}], value (string|array), multiple, placeholder, onChange(value), required })
     * Renders a button + hidden input (name) holding the value (comma-joined if multiple).
     * returns { get(), set(v), setOptions(opts) }
     */
    picker(host, cfg) {
      let options = cfg.options || [];
      let value = cfg.multiple ? [].concat(cfg.value || []).filter(Boolean) : (cfg.value || '');
      host.classList.add('picker');
      host.innerHTML = `<button type="button" class="picker-btn" aria-haspopup="listbox"></button><input type="hidden" name="${esc(cfg.name || '')}">`;
      const btn = host.querySelector('.picker-btn'); const hidden = host.querySelector('input');
      if (cfg.id) btn.id = cfg.id;
      const optHtml = (o) => `${o.avatar ? UI.avatarOf(o.avatar, 'xs') : o.icon ? o.icon : ''}<span class="grow" style="min-width:0"><span class="truncate" style="display:block">${esc(o.label)}</span>${o.sub ? `<span class="sub truncate" style="display:block">${esc(o.sub)}</span>` : ''}</span>`;
      const paint = () => {
        hidden.value = cfg.multiple ? value.join(',') : value;
        if (cfg.multiple) {
          const sel = options.filter((o) => value.includes(o.value));
          btn.innerHTML = sel.length ? sel.map((o) => `<span class="tag">${esc(o.label)}<span class="rm" role="button" aria-label="Remove ${esc(o.label)}" data-rm="${esc(o.value)}">×</span></span>`).join('') : `<span class="ph">${esc(cfg.placeholder || 'Select…')}</span>`;
        } else {
          const o = options.find((x) => x.value === value);
          btn.innerHTML = o ? `<span class="single">${optHtml(o)}</span>` : `<span class="ph">${esc(cfg.placeholder || 'Select…')}</span>`;
        }
      };
      const set = (v, fire) => { value = cfg.multiple ? [].concat(v || []).filter(Boolean) : (v || ''); paint(); if (fire && cfg.onChange) cfg.onChange(value); };
      btn.addEventListener('click', (e) => {
        const rm = e.target.closest('[data-rm]');
        if (rm) { e.stopPropagation(); set(value.filter((x) => x !== rm.dataset.rm), true); return; }
        open();
      });
      btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || (e.key.length === 1 && /\w/.test(e.key))) { e.preventDefault(); open(e.key.length === 1 ? e.key : ''); } });
      function open(initial = '') {
        UI.closePopovers();
        const pop = document.createElement('div');
        pop.className = 'popover picker-pop'; pop.setAttribute('role', 'listbox');
        pop.innerHTML = `<div class="pp-search"><input class="input input-sm" placeholder="Search…" aria-label="Search options" value="${esc(initial)}"></div><div class="pp-list"></div>`;
        UI.placePopover(pop, btn, 'match');
        const inp = pop.querySelector('input'); const list = pop.querySelector('.pp-list');
        let hl = 0; let shown = [];
        const render = () => {
          const q = inp.value.toLowerCase();
          shown = options.filter((o) => !q || (o.label + ' ' + (o.sub || '')).toLowerCase().includes(q));
          hl = Math.min(hl, Math.max(0, shown.length - 1));
          list.innerHTML = shown.length ? shown.map((o, i) => {
            const sel = cfg.multiple ? value.includes(o.value) : value === o.value;
            return `<div class="pp-opt ${sel ? 'sel' : ''} ${i === hl ? 'hl' : ''}" data-v="${esc(o.value)}" role="option" aria-selected="${sel}">${optHtml(o)}${sel ? `<span class="ck">${UI.icon('check', 'ico-sm')}</span>` : ''}</div>`;
          }).join('') : `<div class="muted" style="padding:10px;font-size:13px">No matches</div>`;
          UI.refreshIcons();
        };
        const choose = (v) => {
          if (cfg.multiple) { set(value.includes(v) ? value.filter((x) => x !== v) : value.concat(v), true); render(); }
          else { set(v, true); close(); btn.focus(); }
        };
        const close = () => { pop.remove(); document.removeEventListener('mousedown', outside, true); };
        pop._close = close;
        const outside = (e) => { if (!pop.contains(e.target) && !host.contains(e.target)) close(); };
        setTimeout(() => document.addEventListener('mousedown', outside, true));
        inp.addEventListener('input', () => { hl = 0; render(); });
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); hl = Math.min(hl + 1, shown.length - 1); render(); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); hl = Math.max(hl - 1, 0); render(); }
          else if (e.key === 'Enter') { e.preventDefault(); if (shown[hl]) choose(shown[hl].value); }
          else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); btn.focus(); }
          else if (e.key === 'Tab') close();
        });
        U.on(list, 'mousedown', '[data-v]', (e, el) => { e.preventDefault(); choose(el.dataset.v); });
        render(); inp.focus();
      }
      paint();
      return { get: () => value, set: (v) => set(v, false), setOptions: (o) => { options = o; if (!cfg.multiple && !o.find((x) => x.value === value)) value = ''; if (cfg.multiple) value = value.filter((v) => o.find((x) => x.value === v)); paint(); }, el: host };
    },
    /** Options helpers for pickers */
    empOptions(list) { return (list || AOS.Calc.staff()).map((e) => ({ value: e.id, label: e.name, sub: e.designation, avatar: e.id })); },
    clientOptions(list) { return (list || AOS.Scope.clients()).filter((c) => c.status !== 'Archived').map((c) => ({ value: c.id, label: c.name, sub: c.industry + ' · ' + c.id })); },

    /* ================= forms ================= */
    /** Serialize a form: numbers for type=number, booleans for checkboxes (single), arrays for name[] */
    formValues(form) {
      const out = {};
      [...form.elements].forEach((el) => {
        if (!el.name || el.disabled) return;
        const n = el.name;
        if (n.endsWith('[]')) { const k = n.slice(0, -2); out[k] = out[k] || []; if ((el.type === 'checkbox' || el.type === 'radio') ? el.checked : el.value) out[k].push(el.value); return; }
        if (el.type === 'checkbox') out[n] = el.checked;
        else if (el.type === 'radio') { if (el.checked) out[n] = el.value; else if (!(n in out)) out[n] = ''; }
        else if (el.type === 'number' || el.dataset.type === 'number') out[n] = el.value === '' ? '' : Number(el.value);
        else if (el.type === 'file') { /* handled separately */ }
        else out[n] = el.value.trim ? el.value.trim() : el.value;
      });
      return out;
    },
    /** Native validation + highlight first invalid. Returns boolean. */
    validate(form) {
      // hidden picker inputs can't be validated natively → check data-required pickers
      let ok = true;
      form.querySelectorAll('.picker[data-required]').forEach((p) => {
        const v = p.querySelector('input[type=hidden]').value;
        p.querySelector('.picker-btn').style.borderColor = v ? '' : 'var(--danger)';
        let err = p.parentElement.querySelector('.error-text');
        if (!v) { if (!err) { err = document.createElement('span'); err.className = 'error-text'; p.after(err); } err.textContent = p.dataset.required || 'Please select an option.'; if (ok) p.querySelector('.picker-btn').focus(); ok = false; }
        else if (err) err.remove();
      });
      if (!ok) return false;
      return form.reportValidity();
    },
    /** label + control wrapper */
    field(label, control, opts = {}) {
      return `<div class="field ${opts.span ? 'span-2' : ''} ${opts.cls || ''}">${label ? `<label class="label" ${opts.for ? `for="${opts.for}"` : ''}>${esc(label)}${opts.required ? '<span class="req">*</span>' : ''}${opts.tip ? UI.tip(opts.tip) : ''}</label>` : ''}${control}${opts.help ? `<span class="help">${opts.help}</span>` : ''}</div>`;
    },
    options(list, selected, placeholder) {
      const ph = placeholder ? `<option value="">${esc(placeholder)}</option>` : '';
      return ph + list.map((o) => { const v = typeof o === 'object' ? o.value : o; const l = typeof o === 'object' ? o.label : o; return `<option value="${esc(v)}" ${String(v) === String(selected) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
    },

    /** Read a File → data URL. Images are downscaled to keep LocalStorage small. */
    readFile(file, { maxDim = 900, maxBytes = 350000 } = {}) {
      return new Promise((resolve) => {
        if (!file) return resolve(null);
        const meta = { name: file.name, size: file.size, mime: file.type || 'application/octet-stream' };
        if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
          const img = new Image(); const url = URL.createObjectURL(file);
          img.onload = () => {
            const s = Math.min(1, maxDim / Math.max(img.width, img.height));
            const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url);
            resolve(Object.assign(meta, { dataUrl: c.toDataURL('image/jpeg', 0.82), type: 'image' }));
          };
          img.onerror = () => resolve(meta);
          img.src = url;
        } else if (file.size <= maxBytes) {
          const fr = new FileReader(); fr.onload = () => resolve(Object.assign(meta, { dataUrl: fr.result, type: file.type.startsWith('video/') ? 'video' : 'file' })); fr.readAsDataURL(file);
        } else {
          // ponytail: large files keep metadata only (LocalStorage ~5MB). Real backend would upload to object storage.
          resolve(Object.assign(meta, { dataUrl: null, type: file.type.startsWith('video/') ? 'video' : 'file', tooLarge: true }));
        }
      });
    },
    fileIcon(mime = '') {
      if (mime.startsWith('image/')) return ['image', 'pink'];
      if (mime.includes('pdf')) return ['file-text', 'danger'];
      if (mime.includes('sheet') || mime.includes('excel')) return ['sheet', 'success'];
      if (mime.includes('zip')) return ['file-archive', 'warning'];
      if (mime.startsWith('video/')) return ['film', 'purple'];
      return ['file', 'info'];
    },

    /* ================= data table ================= */
    /**
     * UI.table(host, {
     *   columns: [{ key, label, sortable, render(row)→html, sortValue(row), cls, hideSm }],
     *   rows, pageSize=10, search: (row)→string (enables search box), searchPlaceholder,
     *   filters: [{ key, label, options:[...], value, test(row, value) }],
     *   toolbar: html (right side), onRowClick(row), empty: {icon,title,text,action}, sort: {key, dir}
     * })
     * returns { refresh(rows) }
     */
    table(host, cfg) {
      const st = { q: '', page: 1, sort: cfg.sort || null, filters: {} };
      (cfg.filters || []).forEach((f) => { st.filters[f.key] = f.value || ''; });
      let rows = cfg.rows || [];
      const pageSize = cfg.pageSize || 10;
      host.innerHTML = `${cfg.search || cfg.filters || cfg.toolbar ? `<div class="table-toolbar">
          ${cfg.search ? `<div class="grow input-icon">${UI.icon('search')}<input class="input" type="search" placeholder="${esc(cfg.searchPlaceholder || 'Search…')}" aria-label="Search table" data-q></div>` : ''}
          ${(cfg.filters || []).map((f) => `<select class="select" data-f="${esc(f.key)}" aria-label="${esc(f.label)}">${UI.options(f.options, st.filters[f.key], 'All ' + f.label.toLowerCase())}</select>`).join('')}
          ${cfg.toolbar ? `<div style="margin-left:auto" class="btn-group">${cfg.toolbar}</div>` : ''}
        </div>` : ''}<div class="table-wrap"><table class="table"><thead></thead><tbody></tbody></table></div><div class="table-foot"></div>`;
      const thead = host.querySelector('thead'), tbody = host.querySelector('tbody'), foot = host.querySelector('.table-foot');
      const filtered = () => {
        let out = rows;
        if (st.q && cfg.search) { const q = st.q.toLowerCase(); out = out.filter((r) => cfg.search(r).toLowerCase().includes(q)); }
        (cfg.filters || []).forEach((f) => { const v = st.filters[f.key]; if (v) out = out.filter((r) => (f.test ? f.test(r, v) : String(r[f.key]) === v)); });
        if (st.sort) {
          const col = cfg.columns.find((c) => c.key === st.sort.key);
          const sv = (col && col.sortValue) || ((r) => r[st.sort.key]);
          out = out.slice().sort((a, b) => { const x = sv(a), y = sv(b); const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'en', { numeric: true }); return st.sort.dir === 'desc' ? -c : c; });
        }
        return out;
      };
      const draw = () => {
        thead.innerHTML = '<tr>' + cfg.columns.map((c) => {
          const sorted = st.sort && st.sort.key === c.key;
          return `<th class="${c.sortable ? 'sortable' : ''} ${sorted ? 'sorted' : ''} ${c.cls || ''} ${c.hideSm ? 'hide-sm' : ''}" ${c.sortable ? `data-sort="${esc(c.key)}" tabindex="0" aria-sort="${sorted ? (st.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"` : ''}>${esc(c.label)}${c.sortable ? `<span class="sort-ind">${sorted ? (st.sort.dir === 'asc' ? '↑' : '↓') : '↕'}</span>` : ''}</th>`;
        }).join('') + '</tr>';
        const all = filtered();
        const pages = Math.max(1, Math.ceil(all.length / pageSize));
        st.page = Math.min(st.page, pages);
        const slice = all.slice((st.page - 1) * pageSize, st.page * pageSize);
        tbody.innerHTML = slice.length ? slice.map((r, i) => `<tr data-ri="${i}" class="${cfg.onRowClick ? 'clickable' : ''}">${cfg.columns.map((c) => `<td class="${c.cls || ''} ${c.hideSm ? 'hide-sm' : ''}">${c.render ? c.render(r) : esc(r[c.key])}</td>`).join('')}</tr>`).join('')
          : `<tr><td colspan="${cfg.columns.length}">${UI.empty(Object.assign({ icon: 'search-x', title: rows.length ? 'No matching results' : 'Nothing here yet', text: rows.length ? 'Try a different search term or clear the filters.' : '' }, rows.length ? {} : (cfg.empty || {})))}</td></tr>`;
        const from = all.length ? (st.page - 1) * pageSize + 1 : 0;
        let pg = '';
        if (pages > 1) {
          const nums = []; for (let p = 1; p <= pages; p++) if (p === 1 || p === pages || Math.abs(p - st.page) <= 1) nums.push(p); else if (nums[nums.length - 1] !== '…') nums.push('…');
          pg = `<div class="pager"><button data-pg="${st.page - 1}" ${st.page === 1 ? 'disabled' : ''} aria-label="Previous page">‹</button>${nums.map((p) => p === '…' ? '<span class="muted">…</span>' : `<button data-pg="${p}" class="${p === st.page ? 'active' : ''}">${p}</button>`).join('')}<button data-pg="${st.page + 1}" ${st.page === pages ? 'disabled' : ''} aria-label="Next page">›</button></div>`;
        }
        foot.innerHTML = `<span>Showing ${from}–${from ? from + slice.length - 1 : 0} of ${all.length}${all.length !== rows.length ? ` (filtered from ${rows.length})` : ''}</span>${pg}`;
        tbody._slice = slice;
      };
      const q = host.querySelector('[data-q]');
      if (q) q.addEventListener('input', U.debounce(() => { st.q = q.value; st.page = 1; draw(); }, 150));
      U.on(host, 'change', '[data-f]', (e, el) => { st.filters[el.dataset.f] = el.value; st.page = 1; draw(); });
      const sortBy = (k) => { st.sort = st.sort && st.sort.key === k ? { key: k, dir: st.sort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'asc' }; draw(); };
      U.on(host, 'click', '[data-sort]', (e, el) => sortBy(el.dataset.sort));
      U.on(host, 'keydown', '[data-sort]', (e, el) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sortBy(el.dataset.sort); } });
      U.on(host, 'click', '[data-pg]', (e, el) => { st.page = +el.dataset.pg; draw(); });
      if (cfg.onRowClick) U.on(host, 'click', 'tbody tr[data-ri]', (e, tr) => { if (e.target.closest('a,button,input,select,label,.picker')) return; cfg.onRowClick(tbody._slice[+tr.dataset.ri]); });
      draw();
      return { refresh(newRows) { if (newRows) rows = newRows; draw(); }, state: st };
    },

    /* ================= tabs ================= */
    /**
     * UI.tabs(host, { tabs:[{id,label,icon,count,render(panelEl)}], active, onChange(id), key })
     * `key` remembers the active tab in the URL query (?tab=) so refresh/back keeps it.
     */
    tabs(host, cfg) {
      const fromUrl = cfg.key ? AOS.Router.query().get(cfg.key) : null;
      let active = (fromUrl && cfg.tabs.find((t) => t.id === fromUrl) ? fromUrl : null) || cfg.active || cfg.tabs[0].id;
      host.innerHTML = `<div class="tabs" role="tablist">${cfg.tabs.map((t) => `<button class="tab" role="tab" data-tab="${t.id}">${t.icon ? UI.icon(t.icon) : ''}${esc(t.label)}${t.count !== undefined && t.count !== null ? `<span class="count">${t.count}</span>` : ''}</button>`).join('')}</div><div class="tab-panel" role="tabpanel"></div>`;
      const panel = host.querySelector('.tab-panel');
      const show = (id, push) => {
        active = id;
        host.querySelectorAll('.tab').forEach((b) => { b.classList.toggle('active', b.dataset.tab === id); b.setAttribute('aria-selected', b.dataset.tab === id); });
        UI.destroyCharts(panel);
        panel.innerHTML = '';
        panel.style.animation = 'none'; void panel.offsetWidth; panel.style.animation = '';
        const t = cfg.tabs.find((x) => x.id === id);
        t.render(panel);
        if (push && cfg.key) { const q = AOS.Router.query(); q.set(cfg.key, id); AOS.Router.setUrl(AOS.Router.path() + '?' + q.toString(), true); }
        if (cfg.onChange) cfg.onChange(id);
      };
      U.on(host.querySelector('.tabs'), 'click', '[data-tab]', (e, el) => show(el.dataset.tab, true));
      host.querySelector('.tabs').addEventListener('keydown', (e) => {
        if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
        const btns = [...host.querySelectorAll('.tab')]; const i = btns.findIndex((b) => b.dataset.tab === active);
        const n = btns[(i + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]; n.focus(); show(n.dataset.tab, true);
      });
      show(active);
      return { show: (id) => show(id, true), get active() { return active; }, rerender: () => show(active) };
    },

    /* ================= charts ================= */
    css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); },
    palette() { return ['#0f6b4f', '#d9a43b', '#2563a8', '#c2562e', '#0891b2', '#7c4dcc', '#d23d84', '#64748b'].map((c, i) => i === 0 ? UI.css('--primary') || c : c); },
    /** Create a Chart.js chart with theme-aware defaults. Destroyed automatically on navigation. */
    chart(canvas, config) {
      if (!window.Chart) return null;
      if (typeof canvas === 'string') canvas = document.querySelector(canvas);
      if (!canvas) return null;
      const text2 = UI.css('--text-2'), grid = UI.css('--border'), font = { family: 'Inter, sans-serif', size: 11.5 };
      Chart.defaults.color = text2; Chart.defaults.font = font; Chart.defaults.borderColor = grid;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const base = {
        responsive: true, maintainAspectRatio: false, animation: reduce ? false : { duration: 800, easing: 'easeOutQuart' },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 7, boxHeight: 7, padding: 14 } },
          tooltip: { backgroundColor: '#151826', titleColor: '#fff', bodyColor: '#e5e7ef', padding: 10, cornerRadius: 8, boxPadding: 4, usePointStyle: true },
        },
      };
      const type = config.type;
      if (!['doughnut', 'pie', 'polarArea', 'radar'].includes(type)) {
        base.scales = {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: UI.css('--muted') } },
          y: { grid: { color: grid }, border: { display: false }, ticks: { color: UI.css('--muted'), maxTicksLimit: 6 }, beginAtZero: true },
        };
      } else if (type === 'doughnut') { base.cutout = '68%'; base.plugins.legend.position = 'right'; }
      const merge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else a[k] = b[k]; } return a; };
      const opts = merge(base, config.options || {});
      // dataset style defaults
      const pal = UI.palette();
      (config.data.datasets || []).forEach((ds, i) => {
        const c = ds.color || pal[i % pal.length];
        if (type === 'line') Object.assign(ds, Object.assign({ borderColor: c, backgroundColor: c + '22', tension: .38, borderWidth: 2.2, pointRadius: 0, pointHoverRadius: 4, fill: i === 0 }, ds));
        else if (type === 'bar') Object.assign(ds, Object.assign({ backgroundColor: c, borderRadius: 6, borderSkipped: false, maxBarThickness: 28 }, ds));
        else if (['doughnut', 'pie', 'polarArea'].includes(type)) Object.assign(ds, Object.assign({ backgroundColor: pal, borderWidth: 0, hoverOffset: 4 }, ds));
      });
      const ch = new Chart(canvas, { type, data: config.data, options: opts, plugins: config.plugins || [] });
      charts.add(ch);
      return ch;
    },
    /** destroy charts (inside root, or all) */
    destroyCharts(root) {
      charts.forEach((c) => { if (!root || (c.canvas && root.contains(c.canvas)) || !document.body.contains(c.canvas)) { c.destroy(); charts.delete(c); } });
    },
  };

  /* Auto-convert lucide placeholders whenever DOM changes (batched per frame). */
  let pending = false;
  const mo = new MutationObserver(() => {
    if (pending) return; pending = true;
    requestAnimationFrame(() => { pending = false; if (document.querySelector('i[data-lucide]')) UI.refreshIcons(); });
  });
  document.addEventListener('DOMContentLoaded', () => mo.observe(document.body, { childList: true, subtree: true }));

  AOS.UI = UI;
})(window.AOS);
