/* Maxagency OS — LocalStorage-backed data store.
 * Single JSON document: { meta, settings, <collection>: [] ... }
 * Collections are arrays of plain objects with an `id`.
 */
(function (AOS) {
  'use strict';
  const U = AOS.U;
  const KEY = 'aos.db.v1';

  /** Readable ID prefixes per collection (sequential counters live in db.meta.counters). */
  const PREFIX = {
    agencies: ['AG', 100], plans: ['PL', 10], subRequests: ['RQ', 500], platformPayments: ['PP', 900],
    users: ['US', 10], employees: ['EM', 10], teams: ['TM', 10], clients: ['CL', 1000],
    socialAccounts: ['SA', 100], projects: ['PR', 200], milestones: ['MS', 300], tasks: ['TK', 400],
    bugs: ['BG', 600], posts: ['PO', 700], leads: ['LD', 800], subscriptions: ['SB', 1000],
    payments: ['PY', 2000], activities: ['AC', 5000], threads: ['TH', 100], notifications: ['NT', 100],
    files: ['FL', 100], worklogs: ['WL', 100], announcements: ['AN', 10],
    releases: ['RL', 100], contracts: ['CT', 3000],
  };

  const listeners = [];
  let db = null;

  const Store = {
    get db() { return db; },

    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) { db = JSON.parse(raw); }
      } catch (e) { db = null; }
      if (!db || !db.meta || db.meta.version !== 2) {
        db = AOS.Seed.build();
        Store.save(true);
      }
      // make sure every collection exists (forward-compatible)
      Object.keys(PREFIX).forEach((c) => { if (!Array.isArray(db[c])) db[c] = []; });
      db.settings = db.settings || {};
      return db;
    },

    save(silent) {
      try {
        localStorage.setItem(KEY, JSON.stringify(db));
      } catch (e) {
        if (AOS.UI && AOS.UI.toast) AOS.UI.toast('Browser storage is full. Remove large uploads or reset demo data in Settings.', 'error');
        console.error(e);
      }
      if (!silent) listeners.forEach((fn) => { try { fn(); } catch (err) { console.error(err); } });
    },

    reset() {
      localStorage.removeItem(KEY);
      db = AOS.Seed.build();
      Store.save(true);
    },

    onChange(fn) { listeners.push(fn); },

    /* ---------- generic CRUD ---------- */
    all(col) { return db[col] || (db[col] = []); },
    get(col, id) { return Store.all(col).find((x) => x.id === id) || null; },
    where(col, fn) { return Store.all(col).filter(fn); },

    nextId(col) {
      const [p, start] = PREFIX[col] || ['ID', 1];
      db.meta.counters = db.meta.counters || {};
      const n = (db.meta.counters[col] || start) + 1;
      db.meta.counters[col] = n;
      return p + '-' + n;
    },

    insert(col, obj, opts = {}) {
      const rec = Object.assign({ id: Store.nextId(col), createdAt: new Date().toISOString() }, obj);
      if (opts.prepend) Store.all(col).unshift(rec); else Store.all(col).push(rec);
      if (!opts.noSave) Store.save();
      return rec;
    },

    /** patch can be an object or a function(record) that mutates it. */
    update(col, id, patch, opts = {}) {
      const rec = Store.get(col, id);
      if (!rec) return null;
      if (typeof patch === 'function') patch(rec); else Object.assign(rec, patch);
      rec.updatedAt = new Date().toISOString();
      if (!opts.noSave) Store.save();
      return rec;
    },

    remove(col, id) {
      const arr = Store.all(col);
      const i = arr.findIndex((x) => x.id === id);
      if (i >= 0) arr.splice(i, 1);
      Store.save();
    },

    /* ---------- activity + notifications ---------- */
    /**
     * Record an activity (feeds are generated from these).
     * a = { type, text, actorId, clientId?, projectId?, taskId?, postId?, link?, preview?,
     *       company?: bool (show in company feed), clientVisible?: bool (show in client feed) }
     * type ∈ task | project | milestone | social | client | lead | payment | report | bug | announcement | campaign
     */
    log(a, opts = {}) {
      const actor = a.actorId || (AOS.Auth && AOS.Auth.actorId && AOS.Auth.actorId()) || null;
      const rec = Store.insert('activities', Object.assign({ ts: new Date().toISOString(), actorId: actor, company: false, clientVisible: false }, a), { prepend: true, noSave: true });
      if (!opts.noSave) Store.save();
      return rec;
    },

    /** Notify users (by users.id). link = app route (e.g. 'tasks/TK-401'). */
    notify(userIds, text, link, icon = 'bell') {
      U.uniq([].concat(userIds || [])).filter(Boolean).forEach((uid) => {
        Store.insert('notifications', { userId: uid, text, link: link || '', icon, read: false, ts: new Date().toISOString() }, { prepend: true, noSave: true });
      });
      Store.save();
    },

    /** users.id for an employee id */
    userIdForEmployee(empId) { const u = Store.all('users').find((x) => x.employeeId === empId); return u ? u.id : null; },
    userIdsForClient(clientId) { return Store.all('users').filter((x) => x.clientId === clientId).map((x) => x.id); },
  };

  AOS.Store = Store;
})(window.AOS);
