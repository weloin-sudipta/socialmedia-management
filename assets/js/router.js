/* Maxagency OS — History-API router with clean URLs (/home, /clients/CL-1001).
 * No hash, no "index.html" in the address bar. Works on GitHub Pages via 404.html redirect.
 *
 * Register pages:  AOS.Router.register('clients/:id', { roles:['admin'], title:'Client', render(el, params, query) {...} })
 * Navigate:        AOS.Router.go('clients/CL-1001')   or plain <a href="clients/CL-1001"> (auto-intercepted)
 *                  <button data-go="tasks">  (auto-intercepted)
 */
(function (AOS) {
  'use strict';
  const BASE = window.AOS_BASE || '/';
  // file:// (double-clicked index.html) forbids History-API URL changes → fall back to #/route there only.
  const HASH = location.protocol === 'file:';
  const routes = [];
  let cleanup = null;

  const Router = {
    base: BASE,
    current: { path: '', params: {}, query: {} },

    register(pattern, def) {
      const keys = [];
      const re = new RegExp('^' + pattern.replace(/\/:(\w+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$');
      routes.push(Object.assign({ pattern, re, keys }, def));
    },

    hashMode: HASH,
    /** Current path relative to base, without leading slash. */
    path() {
      if (HASH) return decodeURIComponent(location.hash.replace(/^#\/?/, '').split('?')[0]).replace(/\/+$/, '');
      let p = decodeURIComponent(location.pathname);
      if (p.startsWith(BASE)) p = p.slice(BASE.length); else p = p.replace(/^\//, '');
      return p.replace(/^index\.html$/, '').replace(/\/+$/, '');
    },

    url(path) { return BASE + String(path || '').replace(/^\//, ''); },

    /** Current query string ('' or '?a=b'). */
    search() {
      if (!HASH) return location.search;
      const q = location.hash.split('?')[1];
      return q ? '?' + q : '';
    },
    query() { return new URLSearchParams(Router.search()); },

    /** Change the address bar without rendering. path may include '?query'. */
    setUrl(path, replace) {
      path = String(path || '').replace(/^\//, '');
      if (HASH) {
        const h = '#/' + path;
        if (location.hash === h) return;
        Router._silent = path; // skip the hashchange this causes
        if (replace) location.replace(location.href.split('#')[0] + h); else location.hash = h;
        return;
      }
      const target = Router.url(path);
      if (location.pathname + location.search === target) return;
      history[replace ? 'replaceState' : 'pushState']({}, '', target);
    },

    go(path, opts = {}) {
      path = String(path || '').replace(/^\//, '');
      Router.setUrl(path, opts.replace);
      Router.resolve();
      if (!opts.keepScroll) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    },

    reload() { Router.resolve(true); },

    match(path) {
      for (const r of routes) {
        const m = path.match(r.re);
        if (m) { const params = {}; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); return { route: r, params }; }
      }
      return null;
    },

    /** Render the route for the current URL into #page */
    resolve(isReload) {
      const UI = AOS.UI;
      const Auth = AOS.Auth;
      let path = Router.path();
      if (!Auth.user) { AOS.App.showLogin(); return; }
      if (path === '' || path === 'login') { Router.setUrl('home', true); path = 'home'; }
      const host = document.getElementById('page');
      if (!host) return;
      if (typeof cleanup === 'function') { try { cleanup(); } catch (e) { /* ignore */ } }
      cleanup = null;
      UI.closePopovers();
      UI.destroyCharts();
      const query = Object.fromEntries(Router.query());
      const m = Router.match(path);
      Router.current = { path, params: m ? m.params : {}, query, route: m ? m.route : null };
      AOS.App.setActiveNav(path);
      if (!m) {
        host.innerHTML = `<div class="page">${UI.empty({ icon: 'map-pin-off', title: 'Page not found', text: `There's no page at <b>/${AOS.U.esc(path)}</b>.`, action: '<a class="btn btn-primary" href="home">Go to dashboard</a>' })}</div>`;
        document.title = 'Not found · Maxagency OS';
        return;
      }
      const r = m.route;
      if (r.roles && !r.roles.includes(Auth.role)) {
        host.innerHTML = `<div class="page">${UI.empty({ icon: 'lock', title: 'Not available for your role', text: `The <b>${AOS.U.esc(r.title || path)}</b> page isn't part of the ${Auth.ROLE_META[Auth.role].label} workspace.`, action: '<a class="btn btn-primary" href="home">Back to my dashboard</a>' })}</div>`;
        document.title = 'Restricted · Maxagency OS';
        return;
      }
      const title = typeof r.title === 'function' ? r.title(m.params) : r.title;
      document.title = (title ? title + ' · ' : '') + 'Maxagency OS';
      const draw = () => {
        host.innerHTML = '';
        const el = document.createElement('div');
        el.className = 'page';
        host.appendChild(el);
        try { cleanup = r.render(el, m.params, query) || null; } catch (e) {
          console.error(e);
          el.innerHTML = UI.callout('Something went wrong rendering this page: ' + AOS.U.esc(e.message), 'danger');
        }
      };
      // Brief skeleton on real navigations (not on in-place reloads) for perceived smoothness.
      if (!isReload && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && Router._navCount++ > 0) {
        host.innerHTML = UI.skeleton();
        clearTimeout(Router._t);
        Router._t = setTimeout(draw, 140);
      } else draw();
    },
    _navCount: 0,

    init() {
      window.addEventListener('popstate', () => { if (!HASH) Router.resolve(); });
      window.addEventListener('hashchange', () => {
        if (!HASH) return;
        const cur = location.hash.replace(/^#\/?/, '');
        if (Router._silent !== undefined && Router._silent === cur) { Router._silent = undefined; return; }
        Router._silent = undefined;
        Router.resolve();
      });
      // Intercept internal links
      document.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const go = e.target.closest('[data-go]');
        if (go) { e.preventDefault(); Router.go(go.dataset.go); return; }
        const a = e.target.closest('a[href]');
        if (!a || a.target === '_blank' || a.hasAttribute('download') || a.dataset.external !== undefined) return;
        const href = a.getAttribute('href');
        if (!href || href.startsWith('#') || /^(mailto|tel|https?|data|javascript):/i.test(href)) return;
        const url = new URL(a.href, location.href);
        if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
        e.preventDefault();
        Router.go(decodeURIComponent(url.pathname).slice(BASE.length) + url.search);
      });
    },
  };

  AOS.Router = Router;
  AOS.go = Router.go;
})(window.AOS);
