/* Maxagency OS — demo seed data. Dates are relative to "today" so the demo always looks fresh.
 * Built once on first load (or Reset Demo Data) then persisted to LocalStorage.
 */
(function (AOS) {
  'use strict';
  const U = AOS.U;
  const r = U.rel;

  /** Generated SVG artwork (no external images). */
  function art(label, hue = 200, sub = '') {
    const h2 = (hue + 40) % 360;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,55%)"/><stop offset="1" stop-color="hsl(${h2},75%,40%)"/></linearGradient></defs>
<rect width="800" height="800" fill="url(#g)"/>
<circle cx="640" cy="160" r="180" fill="rgba(255,255,255,.12)"/><circle cx="120" cy="700" r="220" fill="rgba(255,255,255,.08)"/>
<text x="60" y="420" font-family="Inter,Arial,sans-serif" font-size="64" font-weight="800" fill="#fff">${U.esc(label)}</text>
<text x="60" y="490" font-family="Inter,Arial,sans-serif" font-size="30" fill="rgba(255,255,255,.85)">${U.esc(sub)}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function logo(letters, hue) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="22" fill="hsl(${hue},65%,48%)"/><text x="48" y="60" text-anchor="middle" font-family="Inter,Arial" font-size="36" font-weight="800" fill="#fff">${letters}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function build() {
    const db = { meta: { version: 2, seededAt: new Date().toISOString(), counters: {} }, settings: {} };

    db.settings = {
      agencyName: 'Pixelnest Digital', agencyId: 'AG-101', clientApprovalDefault: true,
      workerIntervalSec: 20, timezone: 'Asia/Kolkata',
    };

    /* ================= PLATFORM (Super Admin) ================= */
    db.plans = [
      { id: 'PL-11', name: 'Starter', priceMonthly: 2999, priceYearly: 29990, maxClients: 10, maxUsers: 5, storageGb: 20, features: ['Client CRM', 'Projects & Tasks', 'Social Studio (2 platforms)', 'Email support'], active: true },
      { id: 'PL-12', name: 'Growth', priceMonthly: 7999, priceYearly: 79990, maxClients: 40, maxUsers: 20, storageGb: 100, features: ['Everything in Starter', 'All 4 social platforms', 'Lead CRM', 'Client portal', 'Reports'], active: true, popular: true },
      { id: 'PL-13', name: 'Agency Pro', priceMonthly: 14999, priceYearly: 149990, maxClients: 150, maxUsers: 60, storageGb: 500, features: ['Everything in Growth', 'Approval workflows', 'Employee performance', 'Priority support'], active: true },
      { id: 'PL-14', name: 'Enterprise', priceMonthly: 29999, priceYearly: 299990, maxClients: 1000, maxUsers: 300, storageGb: 2000, features: ['Everything in Agency Pro', 'Dedicated success manager', 'Custom roles', 'SLA'], active: true },
    ];

    db.agencies = [
      { id: 'AG-101', name: 'Pixelnest Digital', city: 'Bengaluru', state: 'Karnataka', ownerName: 'Ananya Rao', email: 'admin@demo.com', phone: '+91 98450 12345', gstin: '29AAKCP4521M1Z6', website: 'pixelnest.in', planId: 'PL-13', billingCycle: 'Yearly', status: 'Active', adminUserId: 'US-2', clients: 5, users: 8, joinedAt: r(-420), renewalDate: r(310) },
      { id: 'AG-102', name: 'BrandCraft Media', city: 'New Delhi', state: 'Delhi', ownerName: 'Siddharth Bansal', email: 'sid@brandcraft.in', phone: '+91 98110 45678', gstin: '07AAGCB7788K1Z2', website: 'brandcraft.in', planId: 'PL-12', billingCycle: 'Monthly', status: 'Active', adminUserId: 'US-20', clients: 18, users: 12, joinedAt: r(-300), renewalDate: r(12) },
      { id: 'AG-103', name: 'Growthwave Labs', city: 'Chennai', state: 'Tamil Nadu', ownerName: 'Lakshmi Narayanan', email: 'lakshmi@growthwave.in', phone: '+91 94440 22331', gstin: '33AAHCG1290Q1Z9', website: 'growthwave.in', planId: 'PL-14', billingCycle: 'Yearly', status: 'Active', adminUserId: 'US-21', clients: 64, users: 41, joinedAt: r(-610), renewalDate: r(120) },
      { id: 'AG-104', name: 'Kolkata Creative House', city: 'Kolkata', state: 'West Bengal', ownerName: 'Debjani Sen', email: 'debjani@kch.in', phone: '+91 98300 67788', gstin: '19AAJCK5643L1Z1', website: 'kch.in', planId: 'PL-11', billingCycle: 'Monthly', status: 'Trial', adminUserId: 'US-22', clients: 3, users: 4, joinedAt: r(-9), renewalDate: r(5) },
      { id: 'AG-105', name: 'AdSutra Marketing', city: 'Ahmedabad', state: 'Gujarat', ownerName: 'Harsh Patel', email: 'harsh@adsutra.in', phone: '+91 98250 33445', gstin: '24AAMCA9087R1Z4', website: 'adsutra.in', planId: 'PL-12', billingCycle: 'Yearly', status: 'Active', adminUserId: 'US-23', clients: 27, users: 15, joinedAt: r(-200), renewalDate: r(165) },
      { id: 'AG-106', name: 'NextGen Socials', city: 'Kochi', state: 'Kerala', ownerName: 'Joseph Mathew', email: 'joseph@nextgensocials.in', phone: '+91 94470 88990', gstin: '32AAPCN3321D1Z7', website: 'nextgensocials.in', planId: 'PL-11', billingCycle: 'Monthly', status: 'Inactive', adminUserId: 'US-24', clients: 6, users: 3, joinedAt: r(-380), renewalDate: r(-40) },
    ];

    db.subRequests = [
      { id: 'RQ-501', type: 'Upgrade', agencyId: 'AG-102', agencyName: 'BrandCraft Media', contactName: 'Siddharth Bansal', email: 'sid@brandcraft.in', planId: 'PL-13', cycle: 'Yearly', amount: 149990, status: 'Pending', requestedAt: r(-1, 15), note: 'Team grew to 18 people; need approval workflows.' },
      { id: 'RQ-502', type: 'New', agencyId: null, agencyName: 'Mumbai Pixel Co.', contactName: 'Nikhil Desai', email: 'nikhil@mumbaipixel.in', city: 'Mumbai', planId: 'PL-12', cycle: 'Monthly', amount: 7999, status: 'Pending', requestedAt: r(-2, 11), note: 'Signed up from pricing page. Wants a demo call.' },
      { id: 'RQ-503', type: 'Renewal', agencyId: 'AG-104', agencyName: 'Kolkata Creative House', contactName: 'Debjani Sen', email: 'debjani@kch.in', planId: 'PL-11', cycle: 'Monthly', amount: 2999, status: 'Pending', requestedAt: r(-0.3, 9), note: 'Trial ends in 5 days — converting to paid.' },
      { id: 'RQ-504', type: 'New', agencyId: 'AG-105', agencyName: 'AdSutra Marketing', contactName: 'Harsh Patel', email: 'harsh@adsutra.in', planId: 'PL-12', cycle: 'Yearly', amount: 79990, status: 'Approved', requestedAt: r(-200), reviewedAt: r(-199), reviewNote: 'Payment verified.' },
      { id: 'RQ-505', type: 'Upgrade', agencyId: 'AG-106', agencyName: 'NextGen Socials', contactName: 'Joseph Mathew', email: 'joseph@nextgensocials.in', planId: 'PL-12', cycle: 'Monthly', amount: 7999, status: 'Rejected', requestedAt: r(-60), reviewedAt: r(-58), reviewNote: 'Outstanding dues from previous cycle.' },
    ];

    db.platformPayments = [];
    const pp = (agencyId, planId, amount, days, mode, status = 'Paid') => db.platformPayments.push({
      id: 'PP-' + (901 + db.platformPayments.length), agencyId, planId, amount, date: r(days), mode, reference: (mode === 'UPI' ? 'UPI' : 'UTR') + U.randInt(agencyId + days, 100000000, 999999999), status, invoiceNo: 'AOS/INV/' + (2400 + db.platformPayments.length),
    });
    pp('AG-101', 'PL-13', 149990, -55, 'NEFT / RTGS');
    pp('AG-103', 'PL-14', 299990, -245, 'NEFT / RTGS');
    pp('AG-105', 'PL-12', 79990, -199, 'UPI');
    for (let m = 5; m >= 0; m--) pp('AG-102', 'PL-12', 7999, -m * 30 - 18, 'UPI');
    pp('AG-106', 'PL-11', 2999, -70, 'Card');
    pp('AG-106', 'PL-11', 2999, -40, 'Card', 'Failed');
    db.meta.counters.platformPayments = 900 + db.platformPayments.length;

    /* ================= USERS (logins) ================= */
    db.users = [
      { id: 'US-1', name: 'Vikram Mehta', email: 'super@demo.com', password: '123456', role: 'super', title: 'Platform Owner, Maxagency OS', status: 'Active', demo: true, lastLogin: r(-0.2) },
      { id: 'US-2', name: 'Ananya Rao', email: 'admin@demo.com', password: '123456', role: 'admin', employeeId: 'EM-11', agencyId: 'AG-101', title: 'Agency Director', status: 'Active', demo: true, lastLogin: r(-0.1) },
      { id: 'US-3', name: 'Karan Malhotra', email: 'manager@demo.com', password: '123456', role: 'manager', employeeId: 'EM-12', agencyId: 'AG-101', title: 'Project Manager', status: 'Active', demo: true, lastLogin: r(-0.3) },
      { id: 'US-4', name: 'Arjun Nair', email: 'employee@demo.com', password: '123456', role: 'employee', employeeId: 'EM-14', agencyId: 'AG-101', title: 'Social Media Executive', status: 'Active', demo: true, lastLogin: r(-0.05) },
      { id: 'US-5', name: 'Rajesh Gupta', email: 'client@demo.com', password: '123456', role: 'client', clientId: 'CL-1001', agencyId: 'AG-101', title: 'Founder, Spice Route Kitchens', status: 'Active', demo: true, lastLogin: r(-1) },
      { id: 'US-6', name: 'Sneha Iyer', email: 'sneha@pixelnest.in', password: '123456', role: 'manager', employeeId: 'EM-13', agencyId: 'AG-101', title: 'Project Manager', status: 'Active', lastLogin: r(-0.5) },
      { id: 'US-7', name: 'Priya Sharma', email: 'priya@pixelnest.in', password: '123456', role: 'employee', employeeId: 'EM-15', agencyId: 'AG-101', title: 'Graphic Designer', status: 'Active', lastLogin: r(-0.4) },
      { id: 'US-8', name: 'Rahul Verma', email: 'rahul@pixelnest.in', password: '123456', role: 'employee', employeeId: 'EM-16', agencyId: 'AG-101', title: 'Full-Stack Developer', status: 'Active', lastLogin: r(-0.6) },
      { id: 'US-9', name: 'Meera Joshi', email: 'meera@pixelnest.in', password: '123456', role: 'employee', employeeId: 'EM-17', agencyId: 'AG-101', title: 'Content Writer', status: 'Active', lastLogin: r(-1.2) },
      { id: 'US-10', name: 'Aditya Kulkarni', email: 'aditya@pixelnest.in', password: '123456', role: 'employee', employeeId: 'EM-18', agencyId: 'AG-101', title: 'Sales Executive', status: 'Active', lastLogin: r(-2) },
      { id: 'US-20', name: 'Siddharth Bansal', email: 'sid@brandcraft.in', role: 'admin', agencyId: 'AG-102', title: 'Founder', status: 'Active', loginDisabled: true, lastLogin: r(-0.4) },
      { id: 'US-21', name: 'Lakshmi Narayanan', email: 'lakshmi@growthwave.in', role: 'admin', agencyId: 'AG-103', title: 'CEO', status: 'Active', loginDisabled: true, lastLogin: r(-1) },
      { id: 'US-22', name: 'Debjani Sen', email: 'debjani@kch.in', role: 'admin', agencyId: 'AG-104', title: 'Creative Director', status: 'Invited', loginDisabled: true, lastLogin: null },
      { id: 'US-23', name: 'Harsh Patel', email: 'harsh@adsutra.in', role: 'admin', agencyId: 'AG-105', title: 'Managing Partner', status: 'Active', loginDisabled: true, lastLogin: r(-3) },
      { id: 'US-24', name: 'Joseph Mathew', email: 'joseph@nextgensocials.in', role: 'admin', agencyId: 'AG-106', title: 'Owner', status: 'Disabled', loginDisabled: true, lastLogin: r(-45) },
      { id: 'US-30', name: 'Neha Agarwal', email: 'neha@greenleaforganics.in', password: '123456', role: 'client', clientId: 'CL-1002', agencyId: 'AG-101', title: 'Marketing Head, GreenLeaf', status: 'Active', lastLogin: r(-4) },
    ];
    db.meta.counters.users = 40;

    /* ================= AGENCY STAFF ================= */
    const E = (id, name, designation, department, role, email, phone, join, managerId, skills, status = 'Active') =>
      ({ id, name, designation, department, role, email, phone, joinDate: r(join), managerId, skills, status, photo: null, createdAt: r(join) });
    db.employees = [
      E('EM-11', 'Ananya Rao', 'Agency Director', 'Management', 'admin', 'admin@demo.com', '+91 98450 12345', -1460, null, ['Strategy', 'Client Relations', 'Sales']),
      E('EM-12', 'Karan Malhotra', 'Project Manager', 'Delivery', 'manager', 'manager@demo.com', '+91 98861 23456', -900, 'EM-11', ['Agile', 'Performance Marketing', 'Client Communication']),
      E('EM-13', 'Sneha Iyer', 'Project Manager – Social & Content', 'Delivery', 'manager', 'sneha@pixelnest.in', '+91 99000 34567', -700, 'EM-11', ['Content Strategy', 'Social Media', 'Team Leadership']),
      E('EM-14', 'Arjun Nair', 'Social Media Executive', 'Marketing', 'employee', 'employee@demo.com', '+91 97400 45678', -420, 'EM-12', ['Instagram', 'Meta Ads', 'Reels', 'Analytics']),
      E('EM-15', 'Priya Sharma', 'Graphic Designer', 'Creative', 'employee', 'priya@pixelnest.in', '+91 96320 56789', -560, 'EM-13', ['Figma', 'Photoshop', 'Illustrator', 'Motion']),
      E('EM-16', 'Rahul Verma', 'Full-Stack Developer', 'Technology', 'employee', 'rahul@pixelnest.in', '+91 98800 67890', -640, 'EM-12', ['JavaScript', 'Node.js', 'Flutter', 'Razorpay']),
      E('EM-17', 'Meera Joshi', 'Content Writer', 'Content', 'employee', 'meera@pixelnest.in', '+91 99860 78901', -300, 'EM-13', ['Copywriting', 'SEO', 'Hindi & English']),
      E('EM-18', 'Aditya Kulkarni', 'Sales Executive', 'Sales', 'employee', 'aditya@pixelnest.in', '+91 90080 89012', -250, 'EM-12', ['Lead Qualification', 'CRM', 'Negotiation']),
    ];
    db.meta.counters.employees = 30;

    db.teams = [
      { id: 'TM-11', name: 'Delivery & Tech', leadId: 'EM-12', memberIds: ['EM-14', 'EM-16', 'EM-18'], description: 'Performance marketing, software delivery and sales support.' },
      { id: 'TM-12', name: 'Creative & Content', leadId: 'EM-13', memberIds: ['EM-15', 'EM-17'], description: 'Design, copywriting and content strategy.' },
    ];
    db.meta.counters.teams = 20;

    /* ================= CLIENTS ================= */
    const CL = (id, name, industry, location, website, description, contact, acq, am, pm, status, created, hue, letters) => ({
      id, name, industry, location, website, description, contact, acquisition: acq, accountManagerId: am, projectManagerId: pm,
      portalAccess: true, portalEmail: contact.email, notes: '', status, createdAt: r(created), createdBy: 'EM-11', logo: logo(letters, hue),
    });
    db.clients = [
      CL('CL-1001', 'Spice Route Kitchens', 'Restaurant & Food', 'Andheri West, Mumbai', 'spiceroutekitchens.in', 'Chain of 6 coastal & North-Indian restaurants with cloud kitchen delivery across Mumbai.',
        { name: 'Rajesh Gupta', designation: 'Founder', email: 'client@demo.com', phone: '+91 98201 11223', altPhone: '+91 22 2634 5566', altEmail: 'accounts@spiceroutekitchens.in' },
        { source: 'Instagram', leadGeneratedBy: 'EM-18', referredBy: '', salesEmployee: 'EM-18', enquiryDate: r(-210), originalSource: 'Instagram DM after Diwali campaign ad', notes: 'Decision maker is Rajesh; prefers WhatsApp updates.', onboardedBy: 'EM-11' },
        'EM-12', 'EM-12', 'Active', -190, 18, 'SR'),
      CL('CL-1002', 'GreenLeaf Organics', 'FMCG / Organic Foods', 'Baner, Pune', 'greenleaforganics.in', 'D2C organic staples brand — millets, cold-pressed oils and pulses.',
        { name: 'Neha Agarwal', designation: 'Marketing Head', email: 'neha@greenleaforganics.in', phone: '+91 98220 33445', altPhone: '', altEmail: '' },
        { source: 'Employee Referral', leadGeneratedBy: 'EM-17', referredBy: 'Meera Joshi (ex-colleague of Neha)', salesEmployee: 'EM-18', enquiryDate: r(-160), originalSource: 'Personal referral', notes: 'Budget-conscious; values monthly reports.', onboardedBy: 'EM-18' },
        'EM-13', 'EM-13', 'Active', -150, 130, 'GL'),
      CL('CL-1003', 'Shree Krishna Jewellers', 'Jewellery & Retail', 'Johari Bazaar, Jaipur', 'shreekrishnajewellers.com', 'Third-generation family jewellers — bridal gold and kundan collections.',
        { name: 'Mohit Agarwal', designation: 'Director', email: 'mohit@skjewellers.com', phone: '+91 94140 55667', altPhone: '+91 141 256 7788', altEmail: '' },
        { source: 'Existing Client Referral', leadGeneratedBy: 'EM-11', referredBy: 'Rajesh Gupta (Spice Route Kitchens)', salesEmployee: 'EM-11', enquiryDate: r(-75), originalSource: 'Client referral', notes: 'Festive season is critical (Oct–Dec).', onboardedBy: 'EM-11' },
        'EM-13', 'EM-13', 'Active', -60, 42, 'SK'),
      CL('CL-1004', 'UrbanFit Gyms', 'Fitness & Wellness', 'Indiranagar, Bengaluru', 'urbanfit.in', '12 premium gyms across Bengaluru & Hyderabad; launching a member app.',
        { name: 'Vivek Reddy', designation: 'COO', email: 'vivek@urbanfit.in', phone: '+91 99001 77889', altPhone: '', altEmail: 'tech@urbanfit.in' },
        { source: 'Google Ads', leadGeneratedBy: 'EM-14', referredBy: '', salesEmployee: 'EM-18', enquiryDate: r(-120), originalSource: 'Google Search ad – "gym marketing agency bangalore"', notes: 'Two decision makers: Vivek (COO) and tech lead.', onboardedBy: 'EM-18' },
        'EM-12', 'EM-12', 'Active', -110, 280, 'UF'),
      CL('CL-1005', 'MediCare Plus Clinics', 'Healthcare', 'Banjara Hills, Hyderabad', 'medicareplus.in', 'Multi-speciality clinic network with 4 branches and diagnostics.',
        { name: 'Dr. Kavitha Rao', designation: 'Managing Director', email: 'kavitha@medicareplus.in', phone: '+91 98490 99001', altPhone: '+91 40 2335 1122', altEmail: '' },
        { source: 'Website Enquiry', leadGeneratedBy: 'EM-18', referredBy: '', salesEmployee: 'EM-18', enquiryDate: r(-45), originalSource: 'Contact form on pixelnest.in', notes: 'Healthcare ad policies apply — no before/after claims.', onboardedBy: 'EM-12' },
        'EM-12', 'EM-12', 'Onboarding', -30, 190, 'MC'),
    ];
    db.meta.counters.clients = 1005;

    /* ================= SOCIAL ACCOUNTS (simulated) ================= */
    const SA = (id, clientId, platform, name, handle, followers, status = 'Connected') => ({ id, clientId, platform, name, handle, followers, status, connectedAt: r(-100), simulated: true });
    db.socialAccounts = [
      SA('SA-101', 'CL-1001', 'instagram', 'Spice Route Kitchens', '@spiceroute.kitchens', 48200),
      SA('SA-102', 'CL-1001', 'facebook', 'Spice Route Kitchens', 'fb.com/spiceroutekitchens', 31500),
      SA('SA-103', 'CL-1001', 'youtube', 'Spice Route TV', '@SpiceRouteTV', 12800),
      SA('SA-104', 'CL-1002', 'instagram', 'GreenLeaf Organics', '@greenleaf.organics', 22600),
      SA('SA-105', 'CL-1002', 'facebook', 'GreenLeaf Organics', 'fb.com/greenleaforganics', 15400),
      SA('SA-106', 'CL-1002', 'linkedin', 'GreenLeaf Organics Pvt Ltd', 'linkedin.com/company/greenleaf-organics', 6100),
      SA('SA-107', 'CL-1003', 'instagram', 'Shree Krishna Jewellers', '@shreekrishnajewellers', 36900),
      SA('SA-108', 'CL-1003', 'facebook', 'Shree Krishna Jewellers Jaipur', 'fb.com/skjewellersjaipur', 54200),
      SA('SA-109', 'CL-1003', 'youtube', 'SK Jewellers', '@SKJewellersJaipur', 8700),
      SA('SA-110', 'CL-1004', 'instagram', 'UrbanFit Gyms', '@urbanfit.gyms', 61300),
      SA('SA-111', 'CL-1004', 'youtube', 'UrbanFit India', '@UrbanFitIndia', 19400),
      SA('SA-112', 'CL-1004', 'facebook', 'UrbanFit Gyms', 'fb.com/urbanfitgyms', 27800),
      SA('SA-113', 'CL-1005', 'facebook', 'MediCare Plus Clinics', 'fb.com/medicareplusclinics', 9800),
      SA('SA-114', 'CL-1005', 'linkedin', 'MediCare Plus Healthcare', 'linkedin.com/company/medicareplus', 3400),
      SA('SA-115', 'CL-1005', 'instagram', 'MediCare Plus', '@medicareplus.clinics', 7200, 'Token expired'),
    ];
    db.meta.counters.socialAccounts = 115;

    /* ================= PROJECTS ================= */
    const P = (id, clientId, name, category, managerId, team, start, deadline, priority, status, budget, description) =>
      ({ id, clientId, name, category, managerId, team, startDate: r(start), deadline: r(deadline), priority, status, budget, description, createdAt: r(start - 2), createdBy: 'EM-11' });
    db.projects = [
      P('PR-201', 'CL-1001', 'Monsoon Menu Social Campaign', 'Social Media Marketing', 'EM-12', ['EM-14', 'EM-15', 'EM-17'], -22, 18, 'High', 'Active', 120000, 'Instagram + Facebook + YouTube campaign promoting the new monsoon menu across 6 outlets.'),
      P('PR-202', 'CL-1001', 'Online Ordering Web App', 'Software Development', 'EM-12', ['EM-16', 'EM-15'], -32, 35, 'High', 'Active', 240000, 'Direct online ordering with Razorpay payments to reduce aggregator commissions.'),
      P('PR-203', 'CL-1002', 'Brand Awareness Campaign', 'Social Media Marketing', 'EM-13', ['EM-14', 'EM-17', 'EM-15'], -14, 30, 'Medium', 'Active', 90000, 'Awareness campaign around farm-to-table sourcing for millets and cold-pressed oils.'),
      P('PR-204', 'CL-1002', 'SEO & Blog Content', 'SEO', 'EM-13', ['EM-17'], -4, 60, 'Low', 'Planning', 45000, 'Keyword strategy and 6 long-form SEO articles per month.'),
      P('PR-205', 'CL-1003', 'Festive Collection Launch', 'Performance Marketing', 'EM-13', ['EM-15', 'EM-14'], -20, 10, 'Urgent', 'Active', 150000, 'Dhanteras & wedding-season launch — catalogue, Meta ads and YouTube teaser.'),
      P('PR-206', 'CL-1004', 'UrbanFit Member App', 'Mobile App', 'EM-12', ['EM-16'], -28, 45, 'High', 'Active', 380000, 'Flutter member app — OTP login, class booking and push notifications.'),
      P('PR-207', 'CL-1004', 'Lead Generation Ads', 'Performance Marketing', 'EM-12', ['EM-14', 'EM-18'], -48, -22, 'Medium', 'Completed', 80000, 'Google + Meta lead campaign for new Hyderabad branches.'),
      P('PR-208', 'CL-1005', 'Clinic Website Revamp', 'Web Development', 'EM-12', ['EM-16', 'EM-15'], -42, 40, 'Medium', 'On Hold', 160000, 'New website with doctor directory and appointment booking. On hold pending content from client.'),
    ];
    db.meta.counters.projects = 208;
    // software delivery: web apps open by link, applications are downloaded (.example = reserved demo domains)
    Object.assign(db.projects.find((p) => p.id === 'PR-202'), { delivery: 'web', liveUrl: 'https://order.spiceroute.example', stagingUrl: 'https://staging.order.spiceroute.example' });
    Object.assign(db.projects.find((p) => p.id === 'PR-206'), { delivery: 'app' });
    Object.assign(db.projects.find((p) => p.id === 'PR-208'), { delivery: 'web', liveUrl: '', stagingUrl: 'https://staging.medicareplus.example' });

    /* ================= RELEASES ================= */
    const RL = (id, projectId, version, platform, date, notes, extra = {}) => Object.assign({ id, projectId, version, platform, date: r(date), notes, url: '', size: 0, createdBy: 'EM-16', createdAt: r(date) }, extra);
    db.releases = [
      RL('RL-101', 'PR-202', 'v1.0.0', 'Web', -20, 'First public launch — full menu, cart and Razorpay checkout.'),
      RL('RL-102', 'PR-202', 'v1.1.0', 'Web', -9, 'Live order tracking and saved delivery addresses.'),
      RL('RL-103', 'PR-202', 'v1.2.0', 'Web', -2, 'Coupon codes, WebP menu images (3× faster on 4G), cart rounding fix.'),
      RL('RL-104', 'PR-208', 'v0.3.0', 'Web', -25, 'Staging build: doctor directory and appointment form (content pending).'),
      RL('RL-105', 'PR-206', 'v0.9.0', 'Android', -21, 'Beta for internal testing — OTP login and class list.', { size: 38400000 }),
      RL('RL-106', 'PR-206', 'v1.0.0', 'Android', -12, 'Class booking, push notifications, OTP fix for Jio numbers.', { size: 41200000 }),
      RL('RL-107', 'PR-206', 'v1.0.0', 'iOS', -11, 'First TestFlight build for the UrbanFit team.', { url: 'https://testflight.example/urbanfit', size: 52800000 }),
      RL('RL-108', 'PR-206', 'v1.1.0', 'Android', -3, 'Apple-style quick sign-in, booking reminders, faster class search.', { size: 42100000 }),
      RL('RL-109', 'PR-206', 'v1.1.0', 'iOS', -3, 'Sign in with Apple, booking reminders, faster class search.', { url: 'https://testflight.example/urbanfit', size: 54100000 }),
    ];
    db.meta.counters.releases = 109;

    /* ================= MILESTONES ================= */
    const M = (projectId, title, due, status, approvedDays) => ({ id: 'MS-' + (301 + (db.milestones || []).length), projectId, title, due: r(due), status, approvedAt: approvedDays !== undefined ? r(approvedDays) : null, approvedBy: approvedDays !== undefined ? 'EM-12' : null, clientVisible: true });
    db.milestones = [];
    [
      ['PR-201', 'Content calendar approved', -14, 'Approved', -14], ['PR-201', 'Week 1–2 posts live', -5, 'Approved', -5], ['PR-201', 'Reels campaign live', 5, 'Pending'],
      ['PR-202', 'UI design sign-off', -20, 'Approved', -20], ['PR-202', 'Payments live on staging', 6, 'Pending'], ['PR-202', 'Production launch', 33, 'Pending'],
      ['PR-203', 'Campaign strategy approved', -10, 'Approved', -10], ['PR-203', 'Farm video launch', 7, 'Pending'],
      ['PR-204', 'Keyword strategy approved', 6, 'Pending'],
      ['PR-205', 'Catalogue live', -4, 'Approved', -4], ['PR-205', 'Dhanteras campaign live', 1, 'Submitted'],
      ['PR-206', 'Authentication module', -14, 'Approved', -14], ['PR-206', 'Booking beta release', 10, 'Pending'],
      ['PR-207', 'Campaign live', -35, 'Approved', -35], ['PR-207', '500 qualified leads delivered', -22, 'Approved', -22],
      ['PR-208', 'Wireframes approved', -32, 'Approved', -32], ['PR-208', 'Design system', 20, 'Pending'],
    ].forEach((m) => db.milestones.push(M(...m)));
    db.meta.counters.milestones = 300 + db.milestones.length;

    /* ================= TASKS ================= */
    const proj = (id) => db.projects.find((p) => p.id === id);
    db.tasks = [];
    const T = (projectId, title, assignees, status, start, deadline, estHours, priority, extra = {}) => {
      const p = proj(projectId);
      const id = 'TK-' + (401 + db.tasks.length);
      const t = Object.assign({
        id, title, description: extra.description || `${title} for ${p.name}.`, clientId: p.clientId, projectId, managerId: p.managerId, assignees,
        startDate: r(start), deadline: r(deadline, 18), priority, estHours, actualHours: extra.actualHours || 0, status,
        subtasks: [], comments: [], attachments: [], submission: null, completedAt: extra.completed !== undefined ? r(extra.completed, 17) : null,
        reworkCount: extra.rework || 0, history: [], createdAt: r(start - 1), updatedAt: r(extra.updated !== undefined ? extra.updated : Math.min(0, start + 1)),
      }, extra.fields || {});
      t.history.push({ ts: t.createdAt, by: p.managerId, status: 'Created' });
      if (status !== 'Created') t.history.push({ ts: t.startDate, by: p.managerId, status: 'Assigned' });
      if (['Submitted', 'Under Review', 'Approved', 'Rework'].includes(status)) t.submission = { note: 'Work completed — please review.', ts: r(Math.min(0, deadline - 1), 16), link: '' };
      if (status === 'Approved') t.history.push({ ts: t.completedAt, by: p.managerId, status: 'Approved' });
      db.tasks.push(t);
      return t;
    };
    const sub = (titles, doneCount) => titles.map((title, i) => ({ id: 'st' + i, title, done: i < doneCount }));
    T('PR-201', 'Monsoon menu content calendar (30 days)', ['EM-17'], 'Approved', -20, -14, 12, 'Medium', { actualHours: 11, completed: -15 });
    T('PR-201', 'Design 12 Instagram carousel creatives', ['EM-15'], 'Approved', -16, -9, 20, 'High', { actualHours: 24, completed: -8, rework: 1 });
    T('PR-201', 'Shoot & edit 4 dish reels', ['EM-14', 'EM-15'], 'In Progress', -6, 2, 16, 'High', { fields: { subtasks: sub(['Shot list', 'Outlet shoot – Andheri', 'Outlet shoot – Bandra', 'Edit & captions'], 2) }, updated: -1 });
    T('PR-201', 'Schedule week-3 posts in Social Studio', ['EM-14'], 'Submitted', -3, 0, 4, 'Medium', { actualHours: 3.5, updated: -0.2 });
    T('PR-201', 'Influencer outreach list – Mumbai food bloggers', ['EM-14'], 'Rework', -8, -1, 6, 'Medium', { rework: 1, actualHours: 5, updated: -2 });
    T('PR-202', 'UI design – menu & cart screens', ['EM-15'], 'Approved', -30, -20, 24, 'High', { actualHours: 22, completed: -21 });
    T('PR-202', 'Razorpay payment integration (sandbox)', ['EM-16'], 'In Progress', -10, 4, 20, 'High', { fields: { subtasks: sub(['Create order API', 'Checkout widget', 'Webhook verification', 'Refund flow'], 2) }, updated: -1 });
    T('PR-202', 'Order tracking API', ['EM-16'], 'Assigned', -2, 9, 16, 'Medium');
    T('PR-202', 'Fix cart total rounding bug', ['EM-16'], 'Under Review', -4, -1, 3, 'Urgent', { actualHours: 2, updated: -0.5 });
    T('PR-203', 'Write 8 blog-to-social captions', ['EM-17'], 'Approved', -12, -6, 8, 'Medium', { actualHours: 7, completed: -7 });
    T('PR-203', 'Organic farm video storyboard', ['EM-15', 'EM-17'], 'In Progress', -5, 1, 10, 'High', { updated: -1 });
    T('PR-203', 'LinkedIn thought-leadership post series', ['EM-17'], 'Assigned', -1, 6, 6, 'Medium');
    T('PR-203', 'Monthly performance report – GreenLeaf', ['EM-14'], 'Created', 0, 5, 4, 'Medium');
    T('PR-204', 'Keyword research – organic staples', ['EM-17'], 'In Progress', -3, 3, 10, 'Medium', { updated: -6 });
    T('PR-204', 'Content brief for 6 SEO articles', ['EM-17'], 'Created', 1, 10, 6, 'Low');
    T('PR-205', 'Festive photoshoot moodboard', ['EM-15'], 'Approved', -18, -12, 6, 'Medium', { actualHours: 5, completed: -13 });
    T('PR-205', 'Product catalogue carousel (24 SKUs)', ['EM-15'], 'Approved', -11, -4, 18, 'High', { actualHours: 20, completed: -4 });
    T('PR-205', 'Meta ads campaign setup – Dhanteras', ['EM-14'], 'Submitted', -4, 1, 8, 'Urgent', { actualHours: 7, updated: -0.3 });
    T('PR-205', 'YouTube festive teaser upload', ['EM-14'], 'In Progress', -2, 3, 5, 'High', { updated: -0.5 });
    T('PR-206', 'Member login & OTP flow', ['EM-16'], 'Approved', -25, -15, 30, 'High', { actualHours: 34, completed: -14, rework: 1 });
    T('PR-206', 'Class booking module', ['EM-16'], 'In Progress', -12, -2, 40, 'Urgent', { fields: { subtasks: sub(['Schedule API', 'Booking UI', 'Waitlist', 'Cancellation rules'], 2) }, updated: -5 });
    T('PR-206', 'Push notifications (Firebase)', ['EM-16'], 'Created', 2, 12, 12, 'Medium');
    T('PR-207', 'Google Ads lead form campaign', ['EM-14'], 'Approved', -45, -35, 14, 'High', { actualHours: 13, completed: -36 });
    T('PR-207', 'Lead qualification calls – first 100 leads', ['EM-18'], 'Approved', -35, -25, 20, 'Medium', { actualHours: 18, completed: -26 });
    T('PR-208', 'Homepage wireframes', ['EM-15'], 'Approved', -40, -32, 10, 'Medium', { actualHours: 9, completed: -33 });
    db.meta.counters.tasks = 400 + db.tasks.length;

    // a few comments
    const tk = (id) => db.tasks.find((t) => t.id === id);
    tk('TK-405').comments.push(
      { id: 'c1', by: 'EM-12', text: 'List needs follower counts and average engagement for each blogger. Please also remove accounts under 10K.', ts: r(-2, 12), internal: true },
      { id: 'c2', by: 'EM-14', text: 'On it — adding engagement data from the last 10 posts.', ts: r(-2, 14), internal: true });
    tk('TK-405').history.push({ ts: r(-2, 12), by: 'EM-12', status: 'Rework', note: 'Add follower counts & engagement.' });
    tk('TK-404').comments.push({ id: 'c3', by: 'EM-14', text: 'All 9 posts for week 3 are scheduled. Reels go out Tue/Thu 7 PM.', ts: r(-0.2), internal: true });
    tk('TK-407').comments.push({ id: 'c4', by: 'EM-16', text: 'Order API done. Working on the webhook signature check now.', ts: r(-1, 18), internal: true });
    tk('TK-421').comments.push({ id: 'c5', by: 'EM-12', text: 'This is now overdue — can we ship booking without waitlist first?', ts: r(-1, 11), internal: true });

    /* ================= BUGS ================= */
    db.bugs = [
      { id: 'BG-601', projectId: 'PR-202', title: 'Cart total off by ₹0.01 on discounted items', description: 'Rounding happens per item instead of on total.', severity: 'High', status: 'In Progress', reportedBy: 'client:CL-1001', assigneeId: 'EM-16', clientVisible: true, createdAt: r(-4) },
      { id: 'BG-602', projectId: 'PR-202', title: 'Menu images load slowly on 4G', description: 'Images are 2–3 MB each; need WebP + lazy loading.', severity: 'Medium', status: 'Open', reportedBy: 'EM-12', assigneeId: 'EM-16', clientVisible: true, createdAt: r(-2) },
      { id: 'BG-603', projectId: 'PR-206', title: 'OTP not received on some Jio numbers', description: 'SMS provider route issue.', severity: 'Critical', status: 'Fixed', reportedBy: 'client:CL-1004', assigneeId: 'EM-16', clientVisible: true, createdAt: r(-18), fixedAt: r(-15) },
      { id: 'BG-604', projectId: 'PR-206', title: 'App crashes when cancelling a booking (Android 11)', description: 'Null state in booking provider. Internal only until reproduced.', severity: 'High', status: 'Open', reportedBy: 'EM-16', assigneeId: 'EM-16', clientVisible: false, createdAt: r(-1) },
      { id: 'BG-605', projectId: 'PR-208', title: 'Contact form receiving spam', description: 'Add reCAPTCHA / honeypot.', severity: 'Low', status: 'Open', reportedBy: 'EM-12', assigneeId: 'EM-16', clientVisible: true, createdAt: r(-20) },
    ];
    // feature requests share the tickets collection (kind: 'Feature'); everything else is a bug
    db.bugs.push(
      { id: 'BG-605', kind: 'Feature', projectId: 'PR-202', title: 'Table reservations from the ordering site', description: 'Guests should be able to book a table for dine-in, not just order delivery.', priority: 'Important', status: 'Planned', reply: 'Scoped for v1.3 — designs are in progress.', targetVersion: 'v1.3.0', reportedBy: 'client:CL-1001', assigneeId: 'EM-16', clientVisible: true, createdAt: r(-6) },
      { id: 'BG-606', kind: 'Feature', projectId: 'PR-206', title: 'Sign in with Apple on iPhone', description: 'Many members use iPhones and do not want to type OTPs every time.', priority: 'Must have', status: 'Released', reply: 'Shipped in v1.1.0.', releaseId: 'RL-109', reportedBy: 'client:CL-1004', assigneeId: 'EM-16', clientVisible: true, createdAt: r(-14) },
      { id: 'BG-607', kind: 'Feature', projectId: 'PR-206', title: 'Dark mode for the member app', description: 'Members asked for a dark theme for late-night workouts.', priority: 'Nice to have', status: 'Declined', reply: 'Outside the agreed scope for launch. We can quote it as a change order after go-live.', reportedBy: 'client:CL-1004', assigneeId: null, clientVisible: true, createdAt: r(-10) },
      { id: 'BG-608', kind: 'Feature', projectId: 'PR-202', title: 'WhatsApp order status updates', description: 'Send "order confirmed / out for delivery" messages on WhatsApp.', priority: 'Important', status: 'Requested', reply: '', reportedBy: 'client:CL-1001', assigneeId: null, clientVisible: true, createdAt: r(-1) },
    );
    db.meta.counters.bugs = 608;

    /* ================= CONTRACTS ================= */
    const CT = (id, clientId, projectId, title, type, value, start, end, status, extra = {}) => Object.assign({
      id, clientId, projectId, title, type, value, startDate: r(start), endDate: r(end), status, fileName: title.replace(/[^a-z0-9]+/gi, '-') + '.pdf',
      terms: 'Scope, deliverables and timelines as described in the attached document. Payment: 50% advance, balance on delivery. Either party may terminate with 30 days written notice. Work product IP transfers to the client on full payment.',
      sentAt: status === 'Draft' ? null : r(start - 2), createdBy: 'EM-11', createdAt: r(start - 3),
    }, extra);
    const signed = (name, days, extra = {}) => Object.assign({ signerName: name, signedAt: r(days), signedVia: 'portal', signature: null }, extra);
    db.contracts = [
      CT('CT-3001', 'CL-1001', null, 'Master Services Agreement — Spice Route Kitchens', 'Master agreement', 0, -200, 165, 'Signed', signed('Rajesh Gupta', -199)),
      CT('CT-3002', 'CL-1001', 'PR-202', 'SOW — Online Ordering Web App', 'Statement of work', 240000, -34, 40, 'Signed', signed('Rajesh Gupta', -33)),
      CT('CT-3003', 'CL-1001', 'PR-202', 'Change Order — Table reservations module', 'Change order', 45000, -1, 60, 'Sent', { terms: 'Adds table reservations (requested ticket BG-605) to the ordering web app. Delivery with v1.3.0. Fee ₹45,000, invoiced on release.' }),
      CT('CT-3004', 'CL-1002', null, 'Master Services Agreement — GreenLeaf Organics', 'Master agreement', 0, -150, 215, 'Signed', signed('Neha Agarwal', -149, { signedVia: 'offline' })),
      CT('CT-3005', 'CL-1003', null, 'Festive Season Retainer', 'Retainer', 150000, -62, 30, 'Signed', signed('Mohit Agarwal', -61)),
      CT('CT-3006', 'CL-1004', null, 'Mutual NDA — UrbanFit Gyms', 'NDA', 0, -112, 253, 'Signed', signed('Vivek Reddy', -111)),
      CT('CT-3007', 'CL-1004', 'PR-206', 'SOW — UrbanFit Member App (Phase 2)', 'Statement of work', 180000, -2, 90, 'Sent', { terms: 'Phase 2: trainer chat, diet plans and in-app payments for personal training. 6 weeks after sign-off. Fee ₹1,80,000 in three milestones.' }),
      CT('CT-3008', 'CL-1005', 'PR-208', 'SOW — Clinic Website Revamp', 'Statement of work', 160000, 0, 120, 'Draft'),
    ];
    db.meta.counters.contracts = 3008;

    /* ================= SOCIAL POSTS ================= */
    db.posts = [];
    const acc = (id) => db.socialAccounts.find((a) => a.id === id);
    const Post = (clientId, projectId, createdBy, caption, hashtags, mediaSpec, accountIds, status, when, extra = {}) => {
      const id = 'PO-' + (701 + db.posts.length);
      const media = mediaSpec ? [{ type: mediaSpec.type || 'image', name: mediaSpec.label + (mediaSpec.type === 'video' ? '.mp4' : '.png'), url: art(mediaSpec.label, mediaSpec.hue, mediaSpec.sub || '') }] : [];
      const targets = accountIds.map((aid) => {
        const a = acc(aid);
        const t = { accountId: aid, platform: a.platform, caption: '', status: 'Draft', scheduledAt: null, publishedAt: null, error: null, metrics: null };
        if (status === 'Published') {
          t.status = 'Published'; t.publishedAt = r(when, 19); t.scheduledAt = t.publishedAt;
          t.metrics = AOS.Calc.genMetrics(a.platform, id + aid, media[0] && media[0].type === 'video', a.followers);
        } else if (status === 'Scheduled') { t.status = 'Scheduled'; t.scheduledAt = r(when, 19); }
        else if (status === 'Failed') {
          if (a.status !== 'Connected') { t.status = 'Failed'; t.error = 'Access token expired — reconnect the account.'; t.scheduledAt = r(when, 19); }
          else { t.status = 'Published'; t.publishedAt = r(when, 19); t.scheduledAt = t.publishedAt; t.metrics = AOS.Calc.genMetrics(a.platform, id + aid, false, a.followers); }
        } else if (status === 'Awaiting Approval') { t.status = 'Awaiting Approval'; t.scheduledAt = r(when, 19); }
        return t;
      });
      if (extra.overrides) Object.entries(extra.overrides).forEach(([aid, cap]) => { const t = targets.find((x) => x.accountId === aid); if (t) t.caption = cap; });
      const approved = ['Published', 'Scheduled', 'Failed'].includes(status);
      db.posts.push({
        id, clientId, projectId, createdBy, caption, hashtags, link: extra.link || '', media, targets, status,
        scheduledAt: when !== null ? r(when, 19) : null, requireClientApproval: !!extra.clientApproval,
        approvals: {
          manager: approved ? { status: 'Approved', by: proj(projectId).managerId, ts: r(when - 1) } : (status === 'Changes Requested' ? { status: 'Changes Requested', by: proj(projectId).managerId, ts: r(-1), note: extra.note } : { status: 'Pending' }),
          client: extra.clientApproval ? (approved ? { status: 'Approved', ts: r(when - 0.5) } : { status: 'Pending' }) : { status: 'Not required' },
        },
        notes: [], createdAt: r((when || 0) - 3),
      });
    };
    // Spice Route
    Post('CL-1001', 'PR-201', 'EM-14', 'Monsoon is here — and so is our Kolambi Masala! 🌧️🦐 Hot, spicy and served with neer dosa at all 6 outlets.', '#MonsoonMenu #MumbaiFood #SpiceRoute', { label: 'Kolambi Masala', hue: 18, sub: 'Monsoon Menu' }, ['SA-101', 'SA-102'], 'Published', -12, { clientApproval: true, overrides: { 'SA-102': 'Monsoon special: Kolambi Masala with neer dosa 🦐 Now at all 6 Spice Route outlets. Order online or walk in!' } });
    Post('CL-1001', 'PR-201', 'EM-14', 'Rainy evenings call for bhajji platters ☔ Tag your chai partner!', '#Monsoon #Bhajji #MumbaiRains', { label: 'Bhajji Platter', hue: 32, sub: 'Rainy Day Combo' }, ['SA-101'], 'Published', -9);
    Post('CL-1001', 'PR-201', 'EM-15', 'Behind the scenes: how our chefs make the perfect Malvani curry (full video).', '#BehindTheScenes #MalvaniCurry', { label: 'Malvani Curry', hue: 8, sub: 'Chef Special — Video', type: 'video' }, ['SA-103', 'SA-102'], 'Published', -6);
    Post('CL-1001', 'PR-201', 'EM-14', 'Weekend offer: Flat 20% off on online orders above ₹999. Use code RAIN20.', '#Offer #FoodDelivery', { label: 'Flat 20% OFF', hue: 350, sub: 'Code RAIN20' }, ['SA-101', 'SA-102'], 'Published', -3, { link: 'https://spiceroutekitchens.in/order' });
    Post('CL-1001', 'PR-201', 'EM-14', 'New reel: 60 seconds inside our Bandra kitchen during Friday rush 🔥', '#Reels #KitchenLife', { label: 'Friday Rush', hue: 25, sub: 'Reel', type: 'video' }, ['SA-101', 'SA-103'], 'Scheduled', 1, { clientApproval: true });
    Post('CL-1001', 'PR-201', 'EM-14', 'Customer love ❤️ "Best prawns koliwada in Andheri!" — thank you, Mumbai.', '#CustomerLove', { label: 'Customer Love', hue: 330, sub: '4.6★ on Google' }, ['SA-101', 'SA-102'], 'Awaiting Approval', 2, { clientApproval: true });
    // GreenLeaf
    Post('CL-1002', 'PR-203', 'EM-17', 'From our farms in Satara to your kitchen — meet the farmers behind our foxtail millet. 🌾', '#Millets #FarmToTable #GreenLeaf', { label: 'Farm to Table', hue: 120, sub: 'Satara farms' }, ['SA-104', 'SA-105', 'SA-106'], 'Published', -10, { overrides: { 'SA-106': 'Traceable sourcing is at the heart of GreenLeaf. This quarter we partnered with 42 smallholder farmers in Satara to bring foxtail millet directly to urban kitchens.' } });
    Post('CL-1002', 'PR-203', 'EM-14', '3 easy millet breakfast recipes under 15 minutes 🥣 Save this for later!', '#MilletRecipes #HealthyBreakfast', { label: '3 Millet Recipes', hue: 95, sub: 'Under 15 minutes' }, ['SA-104'], 'Published', -5);
    Post('CL-1002', 'PR-203', 'EM-17', 'Why cold-pressed oils? A quick guide to smoke points and nutrition.', '#ColdPressed #Wellness', { label: 'Cold-Pressed Oils', hue: 60, sub: 'A quick guide' }, ['SA-104', 'SA-105'], 'Scheduled', 3);
    Post('CL-1002', 'PR-203', 'EM-17', 'Hiring: we are looking for a supply-chain lead in Pune. DM us or apply via link.', '#Hiring #PuneJobs', null, ['SA-106'], 'Draft', null);
    // Shree Krishna
    Post('CL-1003', 'PR-205', 'EM-15', 'The Rajwada Kundan collection — handcrafted in Jaipur for the bride who carries tradition with grace. ✨', '#BridalJewellery #Kundan #Jaipur', { label: 'Rajwada Kundan', hue: 42, sub: 'Bridal Collection' }, ['SA-107', 'SA-108'], 'Published', -4, { clientApproval: true });
    Post('CL-1003', 'PR-205', 'EM-14', 'Dhanteras gold coins & lightweight jewellery — making charges flat 50% off till Sunday.', '#Dhanteras #GoldJewellery', { label: 'Dhanteras Offer', hue: 45, sub: '50% off making charges' }, ['SA-107', 'SA-108', 'SA-109'], 'Scheduled', 1, { clientApproval: true });
    Post('CL-1003', 'PR-205', 'EM-14', 'Teaser: Our festive film drops this Friday. 🎬', '#ComingSoon', { label: 'Festive Film', hue: 38, sub: 'Teaser', type: 'video' }, ['SA-109'], 'Changes Requested', 4, { note: 'Use the new logo lockup and add a release date in the thumbnail.' });
    // UrbanFit
    Post('CL-1004', 'PR-207', 'EM-14', 'New branch alert 🏋️ UrbanFit Gachibowli is now open. First week free for early sign-ups!', '#UrbanFit #Hyderabad #GymLife', { label: 'Now Open', hue: 270, sub: 'Gachibowli, Hyderabad' }, ['SA-110', 'SA-112', 'SA-111'], 'Published', -26);
    // MediCare — fails on IG (token expired), publishes on FB
    Post('CL-1005', 'PR-208', 'EM-14', 'World Heart Day: free ECG & BP check at all MediCare Plus branches this Sunday.', '#WorldHeartDay #Hyderabad', { label: 'Free Heart Check', hue: 200, sub: 'This Sunday' }, ['SA-113', 'SA-115'], 'Failed', -2);
    db.meta.counters.posts = 700 + db.posts.length;
    // status of failed post: one target published, one failed
    db.posts[db.posts.length - 1].status = 'Failed';

    /* ================= LEADS ================= */
    const L = (clientId, name, email, phone, source, campaign, enq, assignedTo, status, follow, expected, conv = 0, extra = {}) => ({
      id: 'LD-' + (801 + (db.leads || []).length), clientId, name, email, phone, source, campaign, enquiryDate: r(enq), assignedTo, status,
      followUpDate: follow !== null ? r(follow) : null, expectedRevenue: expected, conversionValue: conv, notes: extra.notes || '',
      followUps: extra.followUps || [], duplicateOf: extra.duplicateOf || null, sample: true, verifiedBy: ['Genuine', 'Qualified', 'Converted'].includes(status) ? assignedTo : null, createdAt: r(enq),
    });
    db.leads = [];
    [
      ['CL-1001', 'Sameer Khan', 'sameer.k@gmail.com', '+91 98190 22113', 'Instagram', 'Monsoon Menu – Lead Ads', -9, 'EM-18', 'Converted', null, 45000, 52000, { notes: 'Corporate catering for 120 pax — booked.' }],
      ['CL-1001', 'Pooja Deshmukh', 'pooja.d@outlook.com', '+91 99670 33445', 'Facebook', 'Monsoon Menu – Lead Ads', -6, 'EM-18', 'Qualified', 2, 30000],
      ['CL-1001', 'Rakesh Shetty', '', '+91 98330 55667', 'WhatsApp', 'Click-to-WhatsApp', -3, 'EM-18', 'Genuine', 1, 15000],
      ['CL-1001', 'Test User', 'test@test.com', '+91 90000 00000', 'Website', 'Website – Contact form', -2, 'EM-18', 'Spam', null, 0],
      ['CL-1003', 'Ankita Mathur', 'ankita.m@gmail.com', '+91 94141 77889', 'Instagram', 'Dhanteras – Lead Ads', -4, 'EM-18', 'Qualified', 1, 180000],
      ['CL-1003', 'Gaurav Saini', 'gaurav.saini@yahoo.in', '+91 98290 11002', 'Facebook', 'Bridal Collection', -2, 'EM-18', 'Verification Pending', 0, 250000],
      ['CL-1003', 'Ankita Mathur', 'ankita.m@gmail.com', '+91 94141 77889', 'Facebook', 'Dhanteras – Lead Ads', -1, 'EM-18', 'New', 0, 0, 0, { duplicateOf: 'LD-805', notes: 'Same person enquired again via Facebook.' }],
      ['CL-1004', 'Kiran Rao', 'kiran.rao@gmail.com', '+91 99000 44556', 'Google Ads', 'Gachibowli Launch', -20, 'EM-18', 'Converted', null, 24000, 28800, { notes: 'Annual membership + PT pack.' }],
      ['CL-1004', 'Farhan Ali', 'farhan.ali@gmail.com', '+91 98490 66778', 'YouTube', 'Transformation Stories', -7, 'EM-14', 'Rejected', null, 18000, 0, { notes: 'Outside service area (Vizag).' }],
      ['CL-1002', 'Ritu Malhotra', 'ritu@healthbasket.in', '+91 98110 99887', 'Manual Entry', 'Retail partnerships', -5, 'EM-18', 'Genuine', 3, 75000, 0, { notes: 'Health store chain — wants distributor pricing.' }],
    ].forEach((x) => db.leads.push(L(...x)));
    db.leads[0].followUps.push({ ts: r(-8, 12), by: 'EM-18', note: 'Called — needs menu for 120 pax with Jain options.', next: r(-7) }, { ts: r(-7, 16), by: 'EM-18', note: 'Quote sent ₹52,000. Accepted.', next: null });
    db.leads[1].followUps.push({ ts: r(-5, 11), by: 'EM-18', note: 'Birthday party for 40 — wants private dining room.', next: r(2) });
    db.meta.counters.leads = 800 + db.leads.length;

    /* ================= CLIENT SUBSCRIPTIONS & PAYMENTS ================= */
    const SB = (id, clientId, pkg, services, listPrice, agreedPrice, billing, advancePct, start, end, status, extra = {}) => ({
      id, clientId, package: pkg, services, listPrice, agreedPrice, billing, advancePct, startDate: r(start), endDate: r(end), renewalDate: r(end - 7),
      status, servicesActive: ['Active'].includes(status), partialActivationApproved: !!extra.partial, adjustments: extra.adjustments || [], notes: extra.notes || '', createdBy: 'EM-11', createdAt: r(start - 3),
    });
    db.subscriptions = [
      SB('SB-1001', 'CL-1001', 'Marketing + Software', ['Social media management', 'Paid ads', 'Online ordering web app'], 420000, 360000, 'Quarterly', 25, -185, 180, 'Active', { notes: 'Negotiated 14% discount for 12-month commitment.' }),
      SB('SB-1002', 'CL-1002', 'Marketing', ['Social media management', 'SEO content'], 165000, 150000, 'Monthly', 40, -150, 32, 'Active', { adjustments: [{ id: 'adj1', date: r(-40), amount: -5000, reason: 'Goodwill credit for delayed July report', by: 'EM-11' }] }),
      SB('SB-1003', 'CL-1003', 'Custom Package', ['Festive campaign', 'Product photoshoot', 'Meta ads management'], 35000, 30000, 'One-time', 50, -60, 30, 'Active', { partial: true, notes: 'Services activated on 50% advance as per agreement — balance due before Dhanteras.' }),
      SB('SB-1004', 'CL-1004', 'IT Services', ['Member mobile app', 'Admin dashboard', '3 months support'], 260000, 240000, 'One-time', 30, -110, 90, 'Active', { partial: true }),
      SB('SB-1005', 'CL-1005', 'Marketing', ['Social media management', 'Website revamp'], 240000, 216000, 'Monthly', 20, -30, 335, 'Under Review', { notes: 'Advance payment proof uploaded — verify with accounts.' }),
    ];
    db.meta.counters.subscriptions = 1005;

    const PY = (subscriptionId, amount, days, mode, status, note, extra = {}) => {
      const s = db.subscriptions.find((x) => x.id === subscriptionId);
      return Object.assign({
        id: 'PY-' + (2001 + db.payments.length), subscriptionId, clientId: s.clientId, amount, date: r(days), mode,
        reference: mode === 'Cheque' ? 'CHQ ' + U.randInt(subscriptionId + days, 100000, 999999) : (mode === 'UPI' ? 'UPI/' : 'UTR') + U.randInt(subscriptionId + days, 100000000, 999999999),
        proof: null, status, note, recordedBy: 'EM-11', verifiedBy: status === 'Verified' ? 'EM-11' : null, verifiedAt: status === 'Verified' ? r(days + 1) : null, createdAt: r(days),
      }, extra);
    };
    db.payments = [];
    [
      ['SB-1001', 90000, -184, 'NEFT / RTGS', 'Verified', 'Advance (25%)'],
      ['SB-1001', 90000, -95, 'NEFT / RTGS', 'Verified', 'Quarter 2'],
      ['SB-1001', 45000, -2, 'UPI', 'Pending', 'Part payment – Quarter 3'],
      ['SB-1002', 60000, -149, 'IMPS', 'Verified', 'Advance (40%)'],
      ['SB-1002', 25000, -60, 'UPI', 'Verified', 'Instalment'],
      ['SB-1003', 15000, -60, 'UPI', 'Verified', 'Advance (50%)'],
      ['SB-1004', 72000, -109, 'NEFT / RTGS', 'Verified', 'Advance (30%)'],
      ['SB-1004', 50000, -30, 'Cheque', 'Rejected', 'Milestone 1', { rejectReason: 'Cheque returned — insufficient funds.' }],
      ['SB-1004', 50000, -20, 'NEFT / RTGS', 'Verified', 'Milestone 1 (re-paid)'],
      ['SB-1005', 43200, -1, 'NEFT / RTGS', 'Pending', 'Advance (20%)', { proof: { name: 'medicare-advance-utr.png', dataUrl: art('UTR Receipt', 210, '₹43,200 • NEFT') } }],
    ].forEach((x) => db.payments.push(PY(...x)));
    db.meta.counters.payments = 2000 + db.payments.length;

    /* ================= WORK LOGS ================= */
    db.worklogs = [];
    const logPlan = { 'EM-14': 10, 'EM-15': 9, 'EM-16': 8, 'EM-17': 7, 'EM-18': 5, 'EM-12': 6, 'EM-13': 6 };
    const logText = {
      'EM-14': ['Scheduled week posts, replied to comments', 'Reels shoot at Andheri outlet', 'Meta ads audience setup', 'Influencer research + DMs', 'Reporting dashboard update'],
      'EM-15': ['Carousel creatives v2', 'Moodboard + colour palette', 'Catalogue retouching (12 SKUs)', 'App UI polish'],
      'EM-16': ['Razorpay order API', 'Booking module — schedule API', 'Bug triage & fixes', 'Code review + deployment'],
      'EM-17': ['Captions for GreenLeaf', 'Keyword research', 'Blog outline drafts', 'LinkedIn series drafts'],
      'EM-18': ['Lead follow-up calls', 'Proposal for health-store chain', 'CRM clean-up'],
      'EM-12': ['Client sync — Spice Route', 'Sprint planning', 'Task reviews & approvals'],
      'EM-13': ['Content review', 'GreenLeaf monthly call', 'Festive campaign QA'],
    };
    Object.entries(logPlan).forEach(([emp, days]) => {
      let made = 0;
      for (let d = -1; d >= -14 && made < days; d--) {
        const dow = new Date(r(d)).getDay();
        if (dow === 0) continue;
        const texts = logText[emp];
        db.worklogs.push({ id: 'WL-' + (101 + db.worklogs.length), employeeId: emp, date: r(d, 19), hours: 6 + U.randInt(emp + d, 0, 3), summary: texts[made % texts.length], blockers: '', taskIds: [], createdAt: r(d, 19) });
        made++;
      }
    });
    db.meta.counters.worklogs = 100 + db.worklogs.length;

    /* ================= FILES ================= */
    db.files = [
      { id: 'FL-101', name: 'Spice Route – Brand Guidelines.pdf', size: 2480000, mime: 'application/pdf', clientId: 'CL-1001', projectId: 'PR-201', uploadedBy: 'EM-12', ts: r(-20), clientVisible: true },
      { id: 'FL-102', name: 'Monsoon Content Calendar.xlsx', size: 84000, mime: 'application/vnd.ms-excel', clientId: 'CL-1001', projectId: 'PR-201', uploadedBy: 'EM-17', ts: r(-15), clientVisible: true },
      { id: 'FL-103', name: 'Ordering App – UI v3.fig', size: 5600000, mime: 'application/octet-stream', clientId: 'CL-1001', projectId: 'PR-202', uploadedBy: 'EM-15', ts: r(-21), clientVisible: true },
      { id: 'FL-104', name: 'Internal – Pricing worksheet.xlsx', size: 42000, mime: 'application/vnd.ms-excel', clientId: 'CL-1001', projectId: null, uploadedBy: 'EM-11', ts: r(-180), clientVisible: false },
      { id: 'FL-105', name: 'GreenLeaf – Campaign Strategy.pdf', size: 1320000, mime: 'application/pdf', clientId: 'CL-1002', projectId: 'PR-203', uploadedBy: 'EM-13', ts: r(-10), clientVisible: true },
      { id: 'FL-106', name: 'SK Jewellers – Catalogue Shoot (selects).zip', size: 18400000, mime: 'application/zip', clientId: 'CL-1003', projectId: 'PR-205', uploadedBy: 'EM-15', ts: r(-5), clientVisible: true },
      { id: 'FL-107', name: 'UrbanFit App – API Spec.pdf', size: 640000, mime: 'application/pdf', clientId: 'CL-1004', projectId: 'PR-206', uploadedBy: 'EM-16', ts: r(-26), clientVisible: false },
      { id: 'FL-108', name: 'Rajwada Kundan – hero.png', size: 820000, mime: 'image/png', clientId: 'CL-1003', projectId: 'PR-205', uploadedBy: 'EM-15', ts: r(-6), clientVisible: true, library: true, dataUrl: art('Rajwada', 42, 'Hero shot') },
      { id: 'FL-109', name: 'Spice Route – logo lockup.png', size: 120000, mime: 'image/png', clientId: 'CL-1001', projectId: null, uploadedBy: 'EM-15', ts: r(-60), clientVisible: true, library: true, dataUrl: art('Spice Route', 18, 'Logo lockup') },
    ];
    db.meta.counters.files = 109;

    /* ================= MESSAGES ================= */
    const msg = (from, text, days, extra = {}) => Object.assign({ id: U.uid('m'), from, text, ts: r(days, 10 + Math.floor(U.rand(text) * 8), Math.floor(U.rand(from + text) * 59)), kind: 'text' }, extra);
    db.threads = [
      { id: 'TH-101', kind: 'internal', type: 'project', title: 'Monsoon Menu Social Campaign', projectId: 'PR-201', clientId: 'CL-1001', participants: ['EM-12', 'EM-14', 'EM-15', 'EM-17', 'EM-11'], messages: [
        msg('EM-12', 'Team — client loved the carousel set. Let\'s push the reels to Tue/Thu 7 PM slots.', -3),
        msg('EM-15', 'Reels edit is 60% done. Need the Bandra outlet footage by tomorrow.', -2),
        msg('EM-14', 'Shooting Bandra tomorrow 11 AM. Will upload raw files to the project folder.', -2),
        msg('EM-12', 'Perfect. Also, influencer list needs engagement data — sent it back for rework.', -1),
      ] },
      { id: 'TH-102', kind: 'internal', type: 'direct', title: 'Karan Malhotra ↔ Arjun Nair', participants: ['EM-12', 'EM-14'], messages: [
        msg('EM-14', 'Hi Karan, week-3 posts are scheduled. Can you review before EOD?', -0.3),
        msg('EM-12', 'Will do by 5 PM.', -0.25),
      ] },
      { id: 'TH-103', kind: 'internal', type: 'project', title: 'UrbanFit Member App', projectId: 'PR-206', clientId: 'CL-1004', participants: ['EM-12', 'EM-16', 'EM-11'], messages: [
        msg('EM-16', 'Booking module is blocked on the class schedule API from UrbanFit\'s old system.', -4),
        msg('EM-12', 'Spoke to Vivek — they\'ll share CSV exports for now. Let\'s build an importer.', -3),
      ] },
      { id: 'TH-104', kind: 'internal', type: 'note', title: 'Internal note – Shree Krishna balance payment', clientId: 'CL-1003', participants: ['EM-11', 'EM-13'], messages: [
        msg('EM-11', 'Balance ₹15,000 due before Dhanteras. Services stay active per agreement. Do NOT pause ads.', -6),
      ] },
      { id: 'TH-201', kind: 'client', type: 'project', title: 'Monsoon campaign updates', clientId: 'CL-1001', projectId: 'PR-201', participants: ['EM-12', 'client:CL-1001'], messages: [
        msg('EM-12', 'Hi Rajesh ji, week 1–2 posts are live. Reach is up 38% vs last month. Sharing the report shortly.', -5, { kind: 'update' }),
        msg('client:CL-1001', 'Great work! Can we promote the prawns koliwada more? It\'s our best seller.', -5),
        msg('EM-12', 'Absolutely — we\'ve added a customer-review post for it. Please approve it from your dashboard.', -1, { kind: 'approval', approvalStatus: 'Pending', postId: 'PO-706' }),
      ] },
      { id: 'TH-202', kind: 'client', type: 'query', title: 'Online ordering – payment gateway', clientId: 'CL-1001', projectId: 'PR-202', participants: ['EM-12', 'EM-16', 'client:CL-1001'], messages: [
        msg('client:CL-1001', 'Will customers be able to pay via UPI on the new ordering app?', -7),
        msg('EM-16', 'Yes — Razorpay supports UPI, cards and netbanking. UPI intent works on mobile.', -7),
        msg('EM-12', 'Sharing the checkout design for your review.', -6, { kind: 'deliverable', attachment: { name: 'Checkout-flow-v2.pdf', size: 840000 } }),
      ] },
      { id: 'TH-203', kind: 'client', type: 'query', title: 'Monthly report request', clientId: 'CL-1002', projectId: 'PR-203', participants: ['EM-13', 'client:CL-1002'], messages: [
        msg('client:CL-1002', 'Hi Sneha, can we get the LinkedIn numbers separately in this month\'s report?', -2),
        msg('EM-13', 'Sure Neha — adding a LinkedIn section with impressions and clicks.', -2),
      ] },
    ];
    db.threads.forEach((t) => { t.updatedAt = t.messages[t.messages.length - 1].ts; });
    db.meta.counters.threads = 210;

    /* ================= ACTIVITIES ================= */
    db.activities = [];
    const A = (days, type, actorId, text, extra = {}) => db.activities.push(Object.assign({ id: 'AC-' + (5001 + db.activities.length), ts: r(days, 9 + Math.floor(U.rand(text) * 9), Math.floor(U.rand(text + 'm') * 59)), type, actorId, text, company: false, clientVisible: false }, extra));
    A(-0.1, 'task', 'EM-14', 'submitted "Schedule week-3 posts in Social Studio" for review', { taskId: 'TK-404', projectId: 'PR-201', clientId: 'CL-1001', link: 'tasks/TK-404' });
    A(-0.3, 'task', 'EM-14', 'submitted "Meta ads campaign setup – Dhanteras" for review', { taskId: 'TK-418', projectId: 'PR-205', clientId: 'CL-1003', link: 'tasks/TK-418' });
    A(-0.5, 'task', 'EM-16', 'submitted fix for "Fix cart total rounding bug"', { taskId: 'TK-409', projectId: 'PR-202', clientId: 'CL-1001', link: 'tasks/TK-409' });
    A(-1, 'report', 'EM-15', 'posted a daily work report — "Catalogue retouching (12 SKUs)"', {});
    A(-1, 'bug', 'EM-16', 'reported bug "App crashes when cancelling a booking (Android 11)"', { projectId: 'PR-206', clientId: 'CL-1004', link: 'projects/PR-206' });
    A(-2, 'announcement', 'EM-11', 'Office closed on Friday for Diwali 🪔 — Social Studio posts are pre-scheduled. Happy Diwali, team!', { company: true });
    A(-2, 'task', 'EM-12', 'requested rework on "Influencer outreach list – Mumbai food bloggers"', { taskId: 'TK-405', projectId: 'PR-201', clientId: 'CL-1001', link: 'tasks/TK-405' });
    A(-2, 'campaign', 'EM-14', 'started campaign "Dhanteras – Lead Ads" for Shree Krishna Jewellers', { clientId: 'CL-1003', projectId: 'PR-205', company: true, clientVisible: true });
    A(-3, 'social', 'EM-14', 'published "Weekend offer: Flat 20% off…" to Instagram & Facebook', { postId: 'PO-704', clientId: 'CL-1001', projectId: 'PR-201', company: true, clientVisible: true, link: 'social/post/PO-704' });
    A(-4, 'social', 'EM-15', 'published "The Rajwada Kundan collection" to Instagram & Facebook', { postId: 'PO-711', clientId: 'CL-1003', projectId: 'PR-205', company: true, clientVisible: true, link: 'social/post/PO-711' });
    A(-4, 'milestone', 'EM-13', 'completed milestone "Catalogue live" on Festive Collection Launch', { projectId: 'PR-205', clientId: 'CL-1003', company: true, clientVisible: true, link: 'projects/PR-205' });
    A(-4, 'task', 'EM-13', 'approved "Product catalogue carousel (24 SKUs)"', { taskId: 'TK-417', projectId: 'PR-205', clientId: 'CL-1003', link: 'tasks/TK-417', company: true });
    A(-5, 'milestone', 'EM-12', 'completed milestone "Week 1–2 posts live" on Monsoon Menu Social Campaign', { projectId: 'PR-201', clientId: 'CL-1001', company: true, clientVisible: true, link: 'projects/PR-201' });
    A(-5, 'social', 'EM-14', 'published "3 easy millet breakfast recipes" to Instagram', { postId: 'PO-708', clientId: 'CL-1002', projectId: 'PR-203', company: true, clientVisible: true, link: 'social/post/PO-708' });
    A(-6, 'social', 'EM-15', 'published video "Behind the scenes: Malvani curry" to YouTube & Facebook', { postId: 'PO-703', clientId: 'CL-1001', projectId: 'PR-201', company: true, clientVisible: true, link: 'social/post/PO-703' });
    A(-7, 'task', 'EM-13', 'approved "Write 8 blog-to-social captions"', { taskId: 'TK-410', projectId: 'PR-203', clientId: 'CL-1002', link: 'tasks/TK-410' });
    A(-8, 'task', 'EM-12', 'approved "Design 12 Instagram carousel creatives"', { taskId: 'TK-402', projectId: 'PR-201', clientId: 'CL-1001', link: 'tasks/TK-402', company: true });
    A(-9, 'lead', 'EM-18', 'converted lead Sameer Khan — corporate catering worth ₹52,000', { clientId: 'CL-1001', link: 'leads', clientVisible: true });
    A(-10, 'social', 'EM-17', 'published "From our farms in Satara…" to Instagram, Facebook & LinkedIn', { postId: 'PO-707', clientId: 'CL-1002', projectId: 'PR-203', company: true, clientVisible: true, link: 'social/post/PO-707' });
    A(-10, 'milestone', 'EM-13', 'completed milestone "Campaign strategy approved" on Brand Awareness Campaign', { projectId: 'PR-203', clientId: 'CL-1002', company: true, clientVisible: true, link: 'projects/PR-203' });
    A(-14, 'milestone', 'EM-12', 'completed milestone "Authentication module" on UrbanFit Member App', { projectId: 'PR-206', clientId: 'CL-1004', company: true, clientVisible: true, link: 'projects/PR-206' });
    A(-15, 'bug', 'EM-16', 'fixed bug "OTP not received on some Jio numbers"', { projectId: 'PR-206', clientId: 'CL-1004', clientVisible: true, link: 'projects/PR-206' });
    A(-20, 'milestone', 'EM-12', 'completed milestone "UI design sign-off" on Online Ordering Web App', { projectId: 'PR-202', clientId: 'CL-1001', company: true, clientVisible: true, link: 'projects/PR-202' });
    A(-22, 'project', 'EM-12', 'marked "Lead Generation Ads" as completed — 500+ qualified leads delivered 🎉', { projectId: 'PR-207', clientId: 'CL-1004', company: true, clientVisible: true, link: 'projects/PR-207' });
    A(-30, 'client', 'EM-12', 'onboarded new client MediCare Plus Clinics', { clientId: 'CL-1005', company: true, link: 'clients/CL-1005' });
    A(-32, 'project', 'EM-12', 'created project "Online Ordering Web App" for Spice Route Kitchens', { projectId: 'PR-202', clientId: 'CL-1001', company: true, clientVisible: true, link: 'projects/PR-202' });
    A(-60, 'client', 'EM-11', 'onboarded new client Shree Krishna Jewellers (referred by Spice Route Kitchens)', { clientId: 'CL-1003', company: true, link: 'clients/CL-1003' });
    db.meta.counters.activities = 5000 + db.activities.length;

    /* ================= NOTIFICATIONS ================= */
    const N = (userId, text, link, icon, days, read = false) => ({ id: U.uid('NT'), userId, text, link, icon, read, ts: r(days) });
    db.notifications = [
      N('US-1', '3 subscription requests are waiting for review', 'requests', 'inbox', -0.3),
      N('US-1', 'Kolkata Creative House trial ends in 5 days', 'agencies/AG-104', 'clock', -1),
      N('US-2', 'Payment of ₹43,200 from MediCare Plus needs verification', 'subscriptions/SB-1005', 'indian-rupee', -1),
      N('US-2', 'Task "Class booking module" is overdue', 'tasks/TK-421', 'alarm-clock-off', -0.5),
      N('US-2', 'Instagram token expired for MediCare Plus — post failed', 'social/post/PO-715', 'alert-triangle', -2),
      N('US-3', 'Arjun submitted "Schedule week-3 posts" for review', 'tasks/TK-404', 'user-check', -0.1),
      N('US-3', 'Rahul submitted "Fix cart total rounding bug"', 'tasks/TK-409', 'user-check', -0.5),
      N('US-3', 'Post "Customer love ❤️" is awaiting your approval', 'social/post/PO-706', 'image', -1),
      N('US-4', 'Rework requested on "Influencer outreach list"', 'tasks/TK-405', 'rotate-ccw', -2),
      N('US-4', 'New task assigned: "Monthly performance report – GreenLeaf"', 'tasks/TK-413', 'clipboard-list', -0.4),
      N('US-5', 'New post awaiting your approval: "Customer love ❤️"', 'social/post/PO-706', 'image', -1),
      N('US-5', 'Milestone completed: Week 1–2 posts live', 'projects/PR-201', 'flag', -5, true),
    ];

    db.announcements = [];
    return db;
  }

  AOS.Seed = { build, art, logo };
})(window.AOS);
