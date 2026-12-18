# Maxagency OS — Agency Management Platform (Demo)

A frontend-only, fully interactive SaaS prototype for marketing agencies. It covers clients, projects, tasks, Social Studio publishing, leads, subscriptions with partial payments, activity feeds, communication and a client portal. There are five role-based workspaces in one app.

**Stack:** HTML5 · Tailwind CSS (CDN) · custom CSS design system · Vanilla JS · Chart.js · Lucide icons · LocalStorage.
There is no backend. Every integration (social APIs, payments, OAuth) is **simulated** and labelled as such in the UI.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Super Admin | super@demo.com | 123456 |
| Agency Admin | admin@demo.com | 123456 |
| Project Manager | manager@demo.com | 123456 |
| Employee | employee@demo.com | 123456 |
| Client | client@demo.com | 123456 |

The login page has one-click demo buttons. You can also switch roles at any time with the ⟳ button in the top bar.

## Clean URLs (no `index.html`, no `#`)

The app uses the History API, so addresses look like `/home`, `/clients/CL-1001` and `/social/calendar`.

- `index.html` works out its own base path at runtime, so the same build runs at a domain root **or** under `/<repo>/` on GitHub Pages without any configuration.
- `404.html` handles GitHub Pages deep links. A refresh on `/<repo>/projects/PR-201` is sent back to the app root, and the app then restores the original path with `history.replaceState`. Visitors only ever see the clean path.
- If someone opens `/index.html` directly, it is rewritten to `/`, and then to `/home` or `/login`.

## Deploy on GitHub Pages

1. Push this folder to the root of a repository.
2. Go to **Settings → Pages → Deploy from branch** and choose `main` with `/ (root)`.
3. Open `https://<user>.github.io/<repo>/`. It redirects to `/<repo>/login`, and then to `/<repo>/home` after sign-in.

`.nojekyll` is included so Pages serves the files exactly as they are.

## Run locally

```bash
npx serve -s .          # -s = SPA fallback so deep-link refreshes work
# or
python3 -m http.server  # works too; refreshing a deep link will 404 (no SPA fallback)
```

Double-clicking `index.html` also works. Browsers don't let pages opened from disk (`file://`) rewrite their URL, so in that case only the app falls back to `index.html#/home` style addresses. Hosted copies always use clean paths.

## Structure

```
index.html            app entry (base-path + theme bootstrap)
404.html              GitHub Pages deep-link fallback
assets/css/
  style.css           design tokens (light/dark), base
  components.css      buttons, inputs, tables, modals, badges, tabs, toasts…
  dashboard.css       shell, sidebar, bento grids, kanban, calendar, chat
  responsive.css      tablet / mobile rules
assets/js/
  utils.js            formatting (₹, dates), helpers
  domain.js           constants + business rules (progress, finance, performance, metrics)
  seed.js             realistic demo data (dates relative to today)
  storage.js          LocalStorage store, activity log, notifications
  ui.js               component kit (modal, table, picker, tabs, charts, toast…)
  auth.js             simulated login, permission matrix, role data scoping
  router.js           History-API router
  app.js              shell: role navigation, search (Ctrl K), notifications, theme
  dashboard.js        role dashboards
  superadmin.js       agencies, plans, requests, platform payments
  clients.js          client list, 5-step wizard, client workspace
  subscriptions.js    subscriptions, manual/partial payments, verification
  projects.js         projects (table/kanban), milestones, bugs, team
  tasks.js            tasks, approval workflow, flags
  employees.js        employees, teams, work logs, performance
  social-studio.js    composer, approvals, calendar, publishing worker, analytics
  leads.js            CRM leads, duplicates, follow-ups
  activity-feed.js    company / employee / client feeds
  communication.js    internal & client messaging, files
  reports.js          Chart.js reporting
  settings.js         profile, theme, workspace, reset demo data
```

## Key rules implemented

- **Project progress** = 70% approved-task weight (estimated hours) + 30% approved milestones. It is never random.
- **Employee performance** blends on-time rate, rework rate, reporting consistency and throughput, not task count alone.
- **Subscriptions** support negotiated prices, advance percentages, partial payments, payment verification and adjustments. Example: ₹30,000 with a 50% advance gives ₹15,000 paid and ₹15,000 outstanding.
- **Social analytics** show only the metrics each platform actually provides, and every figure is tagged as demo data.
- **Client isolation:** every list goes through `AOS.Scope`, so a client never sees other clients, internal notes, employee rankings or agency finances.
- **Super Admin** sees platform data only, never any agency's private conversations or client records.

To reset everything, go to **Settings → Demo data → Reset demo data**.
