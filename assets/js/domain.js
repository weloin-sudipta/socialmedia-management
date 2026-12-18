/* Maxagency OS — domain constants, lookups and business calculations.
 * Pure-ish functions over Store data. No DOM here.
 */
(function (AOS) {
  'use strict';
  const U = AOS.U;
  const S = () => AOS.Store;

  const C = {
    ACQ_SOURCES: ['Company Owner', 'Agency Admin', 'Employee Referral', 'Sales Team', 'Website Enquiry', 'Facebook', 'Instagram', 'Google Ads', 'Existing Client Referral', 'Direct Contact', 'Other'],
    INDUSTRIES: ['Restaurant & Food', 'FMCG / Organic Foods', 'Jewellery & Retail', 'Fitness & Wellness', 'Healthcare', 'Real Estate', 'Education', 'Fashion & Apparel', 'Automobile', 'Hospitality & Travel', 'Technology', 'Other'],
    PACKAGES: ['Marketing', 'Marketing + Software', 'IT Services', 'Custom Package'],
    BILLING: ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly', 'One-time'],
    BILLING_MONTHS: { Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Yearly: 12, 'One-time': 0 },
    SUB_STATUS: ['Pending', 'Under Review', 'Approved', 'Active', 'Expired', 'Cancelled'],
    PAY_MODES: ['UPI', 'NEFT / RTGS', 'IMPS', 'Cheque', 'Cash', 'Card'],
    PROJECT_STATUS: ['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'],
    PROJECT_CATEGORIES: ['Social Media Marketing', 'Performance Marketing', 'Content Marketing', 'SEO', 'Branding & Design', 'Web Development', 'Software Development', 'Mobile App', 'IT Services', 'Video Production'],
    PRIORITY: ['Low', 'Medium', 'High', 'Urgent'],
    TASK_STATUS: ['Created', 'Assigned', 'In Progress', 'Submitted', 'Under Review', 'Approved', 'Rework', 'Cancelled'],
    LEAD_SOURCES: ['Facebook', 'Instagram', 'YouTube', 'Google Ads', 'Website', 'WhatsApp', 'Manual Entry'],
    LEAD_STATUS: ['New', 'Verification Pending', 'Genuine', 'Qualified', 'Converted', 'Rejected', 'Spam'],
    BUG_STATUS: ['Open', 'In Progress', 'Fixed', 'Closed'],
    FEATURE_STATUS: ['Requested', 'Under Review', 'Planned', 'In Progress', 'Released', 'Declined'],
    FEATURE_PRIORITY: ['Nice to have', 'Important', 'Must have'],
    SOFTWARE_CATEGORIES: ['Web Development', 'Software Development', 'Mobile App', 'IT Services'],
    DELIVERY: [{ value: 'web', label: 'Web-based (opened by link)' }, { value: 'app', label: 'Application (downloaded & installed)' }],
    APP_PLATFORMS: ['Android', 'iOS', 'Windows', 'macOS', 'Linux'],
    CONTRACT_TYPES: ['Master agreement', 'Statement of work', 'NDA', 'Retainer', 'Change order'],
    CONTRACT_STATUS: ['Draft', 'Sent', 'Signed', 'Declined', 'Expired'],
    BUG_SEVERITY: ['Low', 'Medium', 'High', 'Critical'],
    POST_STATUS: ['Draft', 'Awaiting Approval', 'Changes Requested', 'Scheduled', 'Published', 'Failed'],
    AGENCY_STATUS: ['Active', 'Trial', 'Suspended', 'Inactive'],
    DEPARTMENTS: ['Management', 'Delivery', 'Marketing', 'Creative', 'Content', 'Technology', 'Sales'],

    PLATFORMS: {
      facebook: { name: 'Facebook', icon: 'facebook', color: '#1877F2', captionLimit: 63206 },
      instagram: { name: 'Instagram', icon: 'instagram', color: '#E1306C', captionLimit: 2200 },
      youtube: { name: 'YouTube', icon: 'youtube', color: '#FF0000', captionLimit: 5000 },
      linkedin: { name: 'LinkedIn', icon: 'linkedin', color: '#0A66C2', captionLimit: 3000 },
    },

    /** Which metrics each platform API actually exposes (we never invent the rest). */
    PLATFORM_METRICS: {
      facebook: ['reach', 'impressions', 'likes', 'comments', 'shares', 'videoViews', 'linkClicks'],
      instagram: ['reach', 'impressions', 'likes', 'comments', 'shares', 'saves', 'videoViews'],
      youtube: ['impressions', 'videoViews', 'likes', 'comments', 'shares'],
      linkedin: ['impressions', 'reach', 'likes', 'comments', 'shares', 'videoViews', 'linkClicks'],
    },
    METRIC_LABELS: { reach: 'Reach', impressions: 'Impressions', likes: 'Likes', comments: 'Comments', shares: 'Shares', saves: 'Saves', videoViews: 'Video views', linkClicks: 'Link clicks', engagementRate: 'Engagement rate' },
  };

  /* ------------------------------------------------------------------ */
  const Calc = {
    /* ---------- people lookups ---------- */
    emp(id) { return S().get('employees', id); },
    empName(id) { const e = S().get('employees', id); return e ? e.name : '—'; },
    client(id) { return S().get('clients', id); },
    clientName(id) { const c = S().get('clients', id); return c ? c.name : '—'; },
    project(id) { return S().get('projects', id); },
    projectName(id) { const p = S().get('projects', id); return p ? p.name : '—'; },
    isSoftware(p) { return !!p && C.SOFTWARE_CATEGORIES.includes(p.category); },
    /** Releases newest first. */
    releases(projectId) { return S().where('releases', (r) => r.projectId === projectId).sort((a, b) => new Date(b.date) - new Date(a.date)); },
    isFeature(t) { return t.kind === 'Feature'; },
    managers() { return S().where('employees', (e) => e.role === 'manager' && e.status !== 'Inactive'); },
    staff() { return S().where('employees', (e) => e.status !== 'Inactive'); },

    /** Resolve any actor id (employee id, user id, or 'client:CL-x') to {name, title, photo}. */
    person(id) {
      if (!id) return { name: 'System', title: 'Maxagency OS', photo: null };
      if (String(id).startsWith('client:')) {
        const c = S().get('clients', id.slice(7));
        return c ? { name: c.contact.name, title: c.name, photo: c.logo || null, isClient: true } : { name: 'Client', title: '' };
      }
      const e = S().get('employees', id);
      if (e) return { name: e.name, title: e.designation, photo: e.photo || null };
      const u = S().get('users', id);
      if (u) return { name: u.name, title: u.title || U.titleCase(u.role), photo: u.photo || null };
      return { name: 'System', title: 'Maxagency OS', photo: null };
    },

    /* ---------- projects ---------- */
    projectTasks(pid) { return S().where('tasks', (t) => t.projectId === pid); },
    projectMilestones(pid) { return S().where('milestones', (m) => m.projectId === pid); },

    /**
     * Progress = 70% weighted by approved task estimated hours + 30% approved milestones.
     * If no milestones, tasks carry 100%. Cancelled tasks are excluded.
     */
    progress(p) {
      if (typeof p === 'string') p = S().get('projects', p);
      if (!p) return 0;
      if (p.status === 'Completed') return 100;
      const tasks = Calc.projectTasks(p.id).filter((t) => t.status !== 'Cancelled');
      const ms = Calc.projectMilestones(p.id);
      const tw = U.sum(tasks, (t) => t.estHours || 1);
      const done = U.sum(tasks.filter((t) => t.status === 'Approved'), (t) => t.estHours || 1);
      const taskPct = tw ? done / tw : 0;
      const msPct = ms.length ? ms.filter((m) => m.status === 'Approved').length / ms.length : null;
      const pct = msPct === null ? taskPct : taskPct * 0.7 + msPct * 0.3;
      return Math.round(pct * 100);
    },

    /* ---------- tasks ---------- */
    /** Warning flags for a task: overdue | due-today | due-soon | stale | awaiting */
    taskFlags(t) {
      const flags = [];
      const closed = ['Approved', 'Cancelled'].includes(t.status);
      if (!closed && t.deadline) {
        const d = U.daysFromToday(t.deadline);
        if (d < 0) flags.push('overdue');
        else if (d === 0) flags.push('due-today');
        else if (d <= 2) flags.push('due-soon');
      }
      if (['Submitted', 'Under Review'].includes(t.status)) flags.push('awaiting');
      if (!closed && !['Submitted', 'Under Review'].includes(t.status)) {
        const last = t.updatedAt || t.createdAt;
        if (last && (Date.now() - new Date(last)) / U.DAY > 4 && t.status !== 'Created') flags.push('stale');
      }
      return flags;
    },
    isOverdue(t) { return Calc.taskFlags(t).includes('overdue'); },
    FLAG_META: {
      overdue: { label: 'Overdue', tone: 'danger', icon: 'alarm-clock-off' },
      'due-today': { label: 'Due today', tone: 'warning', icon: 'clock-alert' },
      'due-soon': { label: 'Due soon', tone: 'info', icon: 'clock' },
      stale: { label: 'No recent updates', tone: 'neutral', icon: 'hourglass' },
      awaiting: { label: 'Awaiting approval', tone: 'purple', icon: 'user-check' },
    },

    /* ---------- subscriptions & payments ---------- */
    subPayments(subId) { return S().where('payments', (p) => p.subscriptionId === subId).sort((a, b) => new Date(b.date) - new Date(a.date)); },
    termMonths(sub) {
      const m = Math.max(1, Math.round(U.daysBetween(sub.startDate, sub.endDate) / 30.4));
      return m;
    },
    /** Normalised monthly value (MRR). One-time contracts don't recur → 0. */
    monthlyValue(sub) {
      if (!['Active', 'Approved'].includes(sub.status)) return 0;
      if (sub.billing === 'One-time') return 0;
      return Math.round(Calc.adjustedPrice(sub) / Calc.termMonths(sub));
    },
    adjustedPrice(sub) { return (Number(sub.agreedPrice) || 0) + U.sum(sub.adjustments || [], (a) => a.amount); },
    subFinance(sub) {
      const pays = Calc.subPayments(sub.id);
      const agreed = Calc.adjustedPrice(sub);
      const collected = U.sum(pays.filter((p) => p.status === 'Verified'), (p) => p.amount);
      const pending = U.sum(pays.filter((p) => p.status === 'Pending'), (p) => p.amount);
      const advance = Math.round(agreed * (Number(sub.advancePct) || 0) / 100);
      return {
        agreed, advance, collected, pending,
        outstanding: Math.max(0, agreed - collected),
        paidPct: agreed ? Math.round((collected / agreed) * 100) : 0,
        advancePaid: collected >= advance,
      };
    },
    /** Aggregate finance across subscriptions (cancelled excluded). */
    finance(subs) {
      subs = subs || S().all('subscriptions');
      const live = subs.filter((s) => s.status !== 'Cancelled');
      const fin = live.map(Calc.subFinance);
      return {
        agreed: U.sum(fin, (f) => f.agreed),
        collected: U.sum(fin, (f) => f.collected),
        pending: U.sum(fin, (f) => f.pending),
        outstanding: U.sum(live.filter((s) => s.status !== 'Expired'), (s) => Calc.subFinance(s).outstanding),
        mrr: U.sum(live, Calc.monthlyValue),
      };
    },
    clientSub(clientId) {
      const subs = S().where('subscriptions', (s) => s.clientId === clientId);
      return subs.find((s) => s.status === 'Active') || subs.find((s) => ['Approved', 'Under Review', 'Pending'].includes(s.status)) || subs[0] || null;
    },

    /* ---------- employees ---------- */
    /**
     * Performance blends several signals — never raw task count alone.
     * score = 35% on-time + 25% quality (1 - rework) + 20% reporting consistency + 20% throughput (capped).
     */
    employeePerf(empId) {
      const tasks = S().where('tasks', (t) => (t.assignees || []).includes(empId));
      const approved = tasks.filter((t) => t.status === 'Approved' && t.completedAt);
      const onTime = approved.filter((t) => !t.deadline || new Date(t.completedAt).getTime() <= new Date(t.deadline).getTime() + U.DAY);
      const avgDays = approved.length ? U.sum(approved, (t) => Math.max(0.5, U.daysBetween(t.startDate || t.createdAt, t.completedAt))) / approved.length : 0;
      const reworked = tasks.filter((t) => (t.reworkCount || 0) > 0).length;
      const judged = tasks.filter((t) => ['Approved', 'Rework', 'Submitted', 'Under Review'].includes(t.status) || t.reworkCount);
      const logs = S().where('worklogs', (w) => w.employeeId === empId && (Date.now() - new Date(w.date)) / U.DAY <= 14);
      const workdays = 10;
      const consistency = Math.min(100, Math.round((U.uniq(logs.map((l) => U.ymd(l.date))).length / workdays) * 100));
      const onTimeRate = approved.length ? Math.round((onTime.length / approved.length) * 100) : 0;
      const reworkRate = judged.length ? Math.round((reworked / judged.length) * 100) : 0;
      const projects = U.uniq(tasks.map((t) => t.projectId)).length;
      const hours = U.sum(approved, (t) => t.actualHours || 0);
      const est = U.sum(approved, (t) => t.estHours || 0);
      const throughput = Math.min(100, approved.length * 20);
      const quality = Math.max(0, 100 - reworkRate);
      const score = approved.length || logs.length ? Math.round(onTimeRate * 0.35 + quality * 0.25 + consistency * 0.2 + throughput * 0.2) : 0;
      return {
        total: tasks.length, completed: approved.length, projects, onTimeRate, avgDays: Math.round(avgDays * 10) / 10,
        reworkRate, consistency, quality, score, hours, efficiency: hours ? Math.round((est / hours) * 100) : 0,
        open: tasks.filter((t) => !['Approved', 'Cancelled'].includes(t.status)).length,
      };
    },

    /* ---------- social ---------- */
    accountsFor(clientId) { return S().where('socialAccounts', (a) => a.clientId === clientId); },
    /** Overall post status derived from its per-account targets. */
    postStatus(post) {
      if (post.status === 'Draft' || post.status === 'Awaiting Approval' || post.status === 'Changes Requested') return post.status;
      const st = (post.targets || []).map((t) => t.status);
      if (st.length && st.every((s) => s === 'Published')) return 'Published';
      if (st.some((s) => s === 'Failed') && !st.some((s) => s === 'Scheduled')) return st.some((s) => s === 'Published') ? 'Partially Published' : 'Failed';
      if (st.some((s) => s === 'Scheduled')) return 'Scheduled';
      return post.status;
    },
    /** Deterministic demo metrics, only for metrics the platform provides. */
    genMetrics(platform, seed, isVideo, followers = 5000) {
      const keys = C.PLATFORM_METRICS[platform] || [];
      const r = (k, a, b) => U.randInt(seed + k, a, b);
      const base = Math.round(followers * (0.25 + U.rand(seed + 'base') * 0.9));
      const m = {};
      if (keys.includes('reach')) m.reach = base;
      if (keys.includes('impressions')) m.impressions = Math.round(base * (1.3 + U.rand(seed + 'imp') * 0.8));
      const pool = m.reach || m.impressions;
      if (keys.includes('videoViews') && (isVideo || platform === 'youtube')) m.videoViews = Math.round(pool * (platform === 'youtube' ? 0.55 : 0.4) * (0.8 + U.rand(seed + 'vv') * 0.4));
      if (keys.includes('likes')) m.likes = Math.round(pool * r('l', 30, 75) / 1000);
      if (keys.includes('comments')) m.comments = Math.round(pool * r('c', 2, 9) / 1000);
      if (keys.includes('shares')) m.shares = Math.round(pool * r('s', 2, 12) / 1000);
      if (keys.includes('saves')) m.saves = Math.round(pool * r('sv', 4, 15) / 1000);
      if (keys.includes('linkClicks')) m.linkClicks = Math.round(pool * r('lc', 5, 20) / 1000);
      const eng = (m.likes || 0) + (m.comments || 0) + (m.shares || 0) + (m.saves || 0);
      m.engagementRate = pool ? Math.round((eng / pool) * 1000) / 10 : 0;
      return m;
    },

    /* ---------- leads ---------- */
    leadStats(leads) {
      const by = U.countBy(leads, (l) => l.status);
      const genuine = leads.filter((l) => ['Genuine', 'Qualified', 'Converted'].includes(l.status)).length;
      const qualified = leads.filter((l) => ['Qualified', 'Converted'].includes(l.status)).length;
      const converted = by.Converted || 0;
      return {
        total: leads.length, genuine, qualified, converted,
        rate: leads.length ? Math.round((converted / leads.length) * 1000) / 10 : 0,
        value: U.sum(leads.filter((l) => l.status === 'Converted'), (l) => l.conversionValue),
        pipeline: U.sum(leads.filter((l) => !['Rejected', 'Spam', 'Converted'].includes(l.status)), (l) => l.expectedRevenue),
        by,
      };
    },
    findDuplicateLead(lead, excludeId) {
      const norm = (s) => String(s || '').replace(/\D/g, '').slice(-10);
      return S().all('leads').find((l) => l.id !== excludeId && l.clientId === lead.clientId &&
        ((lead.phone && norm(l.phone) === norm(lead.phone)) || (lead.email && l.email && l.email.toLowerCase() === lead.email.toLowerCase()))) || null;
    },
  };

  AOS.C = C;
  AOS.Calc = Calc;
})(window.AOS);
