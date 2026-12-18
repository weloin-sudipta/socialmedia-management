/* Maxagency OS — shared utilities. Everything hangs off window.AOS. */
window.AOS = window.AOS || {};

(function (AOS) {
  'use strict';

  const DAY = 86400000;

  const U = {
    DAY,

    /** HTML-escape any value for safe interpolation into templates. */
    esc(v) {
      if (v === null || v === undefined) return '';
      return String(v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    uid(prefix = 'ID') {
      return prefix + '-' + Date.now().toString(36).toUpperCase().slice(-4) + Math.random().toString(36).slice(2, 6).toUpperCase();
    },

    /* ---------- money / numbers ---------- */
    money(n, opts = {}) {
      const v = Number(n) || 0;
      if (opts.compact && Math.abs(v) >= 100000) {
        if (Math.abs(v) >= 10000000) return '₹' + (v / 10000000).toFixed(2).replace(/\.00$/, '') + ' Cr';
        return '₹' + (v / 100000).toFixed(2).replace(/\.00$/, '') + ' L';
      }
      return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
    },
    num(n) { return (Number(n) || 0).toLocaleString('en-IN'); },
    compact(n) {
      const v = Number(n) || 0;
      if (v >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
      if (v >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
      return String(v);
    },
    pct(n, digits = 0) { return (Number(n) || 0).toFixed(digits) + '%'; },
    clamp(n, a, b) { return Math.max(a, Math.min(b, n)); },
    sum(arr, fn = (x) => x) { return arr.reduce((s, x) => s + (Number(fn(x)) || 0), 0); },

    /* ---------- dates ---------- */
    now() { return new Date(); },
    /** ISO string offset from today by `days`, at given hour/min. */
    rel(days = 0, h = 10, m = 0) {
      const d = new Date(); d.setHours(h, m, 0, 0); d.setTime(d.getTime() + days * DAY); return d.toISOString();
    },
    /** yyyy-mm-dd for <input type=date> */
    ymd(d) {
      if (!d) return '';
      const x = new Date(d); if (isNaN(x)) return '';
      return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    },
    /** HH:MM for <input type=time> */
    hm(d) { const x = new Date(d); return String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); },
    /** Combine date (yyyy-mm-dd) + time (HH:MM) into ISO */
    combine(date, time = '10:00') { const d = new Date(date + 'T' + (time || '10:00')); return isNaN(d) ? null : d.toISOString(); },
    date(d) { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? '—' : x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); },
    dateShort(d) { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? '—' : x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }); },
    dateTime(d) { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? '—' : x.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); },
    time(d) { return new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); },
    ago(d) {
      const s = (Date.now() - new Date(d).getTime()) / 1000;
      if (s < 0) { const f = -s; if (f < 3600) return 'in ' + Math.max(1, Math.round(f / 60)) + 'm'; if (f < DAY / 1000) return 'in ' + Math.round(f / 3600) + 'h'; return 'in ' + Math.round(f / 86400) + 'd'; }
      if (s < 60) return 'just now';
      if (s < 3600) return Math.floor(s / 60) + 'm ago';
      if (s < 86400) return Math.floor(s / 3600) + 'h ago';
      if (s < 86400 * 7) return Math.floor(s / 86400) + 'd ago';
      return U.dateShort(d);
    },
    daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / DAY); },
    /** whole days from today to d (negative = past). */
    daysFromToday(d) {
      const t = new Date(); t.setHours(0, 0, 0, 0);
      const x = new Date(d); x.setHours(0, 0, 0, 0);
      return Math.round((x - t) / DAY);
    },
    isToday(d) { return U.daysFromToday(d) === 0; },
    sameDay(a, b) { return U.ymd(a) === U.ymd(b); },
    monthKey(d) { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); },
    monthLabel(key) { const [y, m] = key.split('-'); return new Date(+y, +m - 1, 1).toLocaleDateString('en-IN', { month: 'short' }); },
    /** last n month keys, oldest first */
    lastMonths(n = 6) {
      const out = []; const d = new Date(); d.setDate(1);
      for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(U.monthKey(x)); }
      return out;
    },
    addMonths(d, n) { const x = new Date(d); x.setMonth(x.getMonth() + n); return x.toISOString(); },

    /* ---------- misc ---------- */
    initials(name = '') { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'; },
    hash(str = '') { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h); },
    /** deterministic pseudo-random in [0,1) from a string seed */
    rand(seed) { const x = Math.sin(U.hash(String(seed)) + 1) * 10000; return x - Math.floor(x); },
    randInt(seed, a, b) { return Math.floor(a + U.rand(seed) * (b - a + 1)); },
    groupBy(arr, fn) { return arr.reduce((m, x) => { const k = fn(x); (m[k] = m[k] || []).push(x); return m; }, {}); },
    countBy(arr, fn) { return arr.reduce((m, x) => { const k = fn(x); m[k] = (m[k] || 0) + 1; return m; }, {}); },
    uniq(arr) { return [...new Set(arr)]; },
    debounce(fn, ms = 200) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; },
    titleCase(s = '') { return s.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()); },
    fileSize(b) { if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(0) + ' KB'; return (b / 1048576).toFixed(1) + ' MB'; },

    /** Event delegation: on(root, 'click', '[data-act]', (e, el) => ...) */
    on(root, type, selector, fn) {
      root.addEventListener(type, (e) => {
        const el = e.target.closest(selector);
        if (el && root.contains(el)) fn(e, el);
      });
    },
    qs(sel, root = document) { return root.querySelector(sel); },
    qsa(sel, root = document) { return Array.from(root.querySelectorAll(sel)); },
  };

  AOS.U = U;
})(window.AOS);
